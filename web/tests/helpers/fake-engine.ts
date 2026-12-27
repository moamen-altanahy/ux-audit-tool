export interface EngineStubOptions {
  findings?: unknown[];
  meta?: Record<string, unknown>;
  engineDown?: boolean;
  pageHtml?: string;
  pageStatus?: number;
}

const DEFAULT_FINDINGS = [
  {
    ruleId: 'contrast',
    category: 'accessibility',
    severity: 'high',
    wcag: '1.4.3',
    selector: 'body > div.site-nav > a:nth-of-type(1)',
    snippet: '<a href="/">Home</a>',
    elementCount: 4,
    measured: { ratio: 3.04, required: 4.5, foreground: '#ffffff', background: '#f26b21' },
    message: '4 text element(s) measure 3.04:1'
  },
  {
    ruleId: 'image-alt',
    category: 'accessibility',
    severity: 'high',
    wcag: '1.1.1',
    selector: 'body > img:nth-of-type(1)',
    snippet: '<img src="/hero.jpg">',
    elementCount: 1,
    measured: { images: 1, kind: 'missing' },
    message: '1 image(s): the alt attribute is missing'
  },
  {
    ruleId: 'link-purpose',
    category: 'ux',
    severity: 'low',
    wcag: '2.4.4',
    selector: 'body > ul > li > a',
    snippet: '<a href="/news/1">read more</a>',
    elementCount: 3,
    measured: { linkText: 'read more', occurrences: 3 },
    message: '3 links read "read more"'
  }
];

const originalFetch = global.fetch;

/**
 * Replaces global fetch with a stub that answers both legs of a run: the
 * engine calls and the fetch of the page under audit.
 */
export function stubEngine(options: EngineStubOptions = {}) {
  const findings = options.findings ?? DEFAULT_FINDINGS;
  const meta = options.meta ?? { elementsScanned: 42, rulesRun: 11, durationMs: 93, engineVersion: '1.0.0' };
  const pageHtml = options.pageHtml ?? '<html lang="en"><body><h1>Fixture</h1></body></html>';

  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.includes('/healthz')) {
      if (options.engineDown) {
        throw new Error('connect ECONNREFUSED');
      }
      return new Response(JSON.stringify({ status: 'UP', version: '1.0.0' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    if (url.includes('/v1/audit')) {
      if (options.engineDown) {
        throw new Error('connect ECONNREFUSED');
      }
      return new Response(JSON.stringify({ findings, meta }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // The page being audited.
    const status = options.pageStatus ?? 200;
    if (status >= 300 && status < 400) {
      return new Response(null, { status, headers: { Location: 'https://example.org/moved' } });
    }
    if (status >= 400) {
      return new Response('not found', { status, headers: { 'Content-Type': 'text/html' } });
    }
    return new Response(pageHtml, {
      status,
      headers: { 'Content-Type': 'text/html; charset=utf-8' }
    });
  });

  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

export function restoreFetch(): void {
  global.fetch = originalFetch;
}

export function jsonRequest(url: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

export function uniqueClient(prefix: string): Record<string, string> {
  return { 'x-forwarded-for': `${prefix}-${Math.random().toString(36).slice(2, 10)}.example.net` };
}
