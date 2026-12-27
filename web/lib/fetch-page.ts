import { env } from './env';
import { AppError } from './errors';
import { assertPublicResolution, parseTargetUrl } from './validation';

export interface FetchedPage {
  html: string;
  finalUrl: string;
  status: number;
  bytes: number;
  contentType: string;
  ms: number;
  redirects: number;
}

const MAX_REDIRECTS = 3;

function decodeBody(buffer: Uint8Array, contentType: string): string {
  const charsetMatch = /charset=([a-z0-9-]+)/i.exec(contentType);
  const charset = (charsetMatch?.[1] ?? 'utf-8').toLowerCase();
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared && declared > maxBytes) {
    throw new AppError('UPSTREAM_TOO_LARGE', `The page is larger than ${Math.round(maxBytes / 1000)} KB.`);
  }
  if (!response.body) {
    return new Uint8Array();
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new AppError('UPSTREAM_TOO_LARGE', `The page is larger than ${Math.round(maxBytes / 1000)} KB.`);
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * Fetch the page being audited with the guards a public crawler needs:
 * public hosts only, a small redirect budget re-checked at every hop, a hard
 * byte cap, a timeout, and HTML-only content types.
 */
export async function fetchPage(target: string, timeoutMs = env.fetchTimeoutMs): Promise<FetchedPage> {
  const started = Date.now();
  let current = parseTargetUrl(target);
  let redirects = 0;

  for (;;) {
    await assertPublicResolution(current.hostname);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: Response;
    try {
      response = await fetch(current.url, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': `UxAuditTool/${env.version} (+https://github.com/moamen-altanahy/ux-audit-tool)`,
          Accept: 'text/html,application/xhtml+xml'
        }
      });
    } catch (error) {
      clearTimeout(timer);
      if (error instanceof Error && error.name === 'AbortError') {
        throw new AppError('UPSTREAM_UNREACHABLE', 'The page took too long to respond.');
      }
      throw new AppError('UPSTREAM_UNREACHABLE', 'The page could not be reached.');
    }

    try {
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new AppError('UPSTREAM_STATUS', `The page redirected without a destination (HTTP ${response.status}).`);
        }
        if (redirects >= MAX_REDIRECTS) {
          throw new AppError('UPSTREAM_STATUS', 'The page redirected too many times.');
        }
        redirects += 1;
        current = parseTargetUrl(new URL(location, current.url).toString());
        continue;
      }

      if (response.status < 200 || response.status >= 300) {
        throw new AppError('UPSTREAM_STATUS', `The page returned HTTP ${response.status}.`);
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
        throw new AppError('UPSTREAM_STATUS', `That URL is not an HTML page (${contentType || 'unknown type'}).`);
      }

      const bytes = await readCapped(response, env.maxPageBytes);
      return {
        html: decodeBody(bytes, contentType),
        finalUrl: current.url,
        status: response.status,
        bytes: bytes.byteLength,
        contentType,
        ms: Date.now() - started,
        redirects
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
