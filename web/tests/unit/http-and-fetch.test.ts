import { AppError } from '@/lib/errors';
import { errorResponse, readJson, requireAdmin, clientHash, requestId } from '@/lib/http';
import { fetchPage } from '@/lib/fetch-page';
import { runEngineAudit } from '@/lib/engine';
import { stubEngine, restoreFetch } from '../helpers/fake-engine';

describe('http helpers', () => {
  afterEach(() => restoreFetch());

  it('hashes the client address without keeping it', () => {
    const request = new Request('http://localhost/', { headers: { 'x-forwarded-for': '203.0.113.9' } });
    const hash = clientHash(request);
    expect(hash).toHaveLength(32);
    expect(hash).not.toContain('203');
    expect(clientHash(request)).toBe(hash);
  });

  it('reuses an incoming request id', () => {
    const request = new Request('http://localhost/', { headers: { 'x-request-id': 'req_incoming' } });
    expect(requestId(request)).toBe('req_incoming');
    expect(requestId(new Request('http://localhost/'))).toMatch(/^req_/);
  });

  it('rejects a body that is too large', async () => {
    const request = new Request('http://localhost/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'x'.repeat(9000) })
    });
    await expect(readJson(request)).rejects.toThrow(/too large/);
  });

  it('rejects invalid JSON', async () => {
    const request = new Request('http://localhost/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{oops'
    });
    await expect(readJson(request)).rejects.toThrow(/not valid JSON/);
  });

  it('requires a configured admin token before comparing', () => {
    const request = new Request('http://localhost/', { headers: { 'x-admin-token': 'anything' } });
    const original = process.env.ADMIN_TOKEN;
    process.env.ADMIN_TOKEN = '';
    expect(() => requireAdmin(request)).toThrow(/not configured/);
    process.env.ADMIN_TOKEN = original;
  });

  it('sets Retry-After on a rate limited response', async () => {
    const response = errorResponse(
      new AppError('RATE_LIMITED', 'slow down', { retryAfterSeconds: 42 }),
      'req_test'
    );
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('42');
    const body = await response.json();
    expect(body.error.code).toBe('RATE_LIMITED');
    expect(body.requestId).toBe('req_test');
  });

  it('never leaks a stack trace to the client', async () => {
    const response = errorResponse(new Error('database exploded at line 12'), 'req_test');
    const body = await response.json();
    expect(response.status).toBe(500);
    expect(body.error.code).toBe('INTERNAL');
    expect(JSON.stringify(body)).not.toContain('at line 12');
  });
});

describe('page fetch', () => {
  afterEach(() => restoreFetch());

  it('follows one redirect and reports the final URL', async () => {
    const calls: string[] = [];
    global.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      calls.push(url);
      if (url.endsWith('/old')) {
        return new Response(null, { status: 301, headers: { Location: 'https://example.org/new' } });
      }
      return new Response('<html><body><h1>New</h1></body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' }
      });
    }) as unknown as typeof fetch;

    const page = await fetchPage('https://example.org/old');
    expect(page.finalUrl).toBe('https://example.org/new');
    expect(page.redirects).toBe(1);
    expect(page.html).toContain('<h1>New</h1>');
    expect(calls).toHaveLength(2);
  });

  it('refuses a page that is not HTML', async () => {
    global.fetch = (async () =>
      new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })) as unknown as typeof fetch;
    await expect(fetchPage('https://example.org/data.json')).rejects.toThrow(/not an HTML page/);
  });

  it('refuses a page larger than the cap', async () => {
    global.fetch = (async () =>
      new Response('x', {
        status: 200,
        headers: { 'Content-Type': 'text/html', 'Content-Length': '9000000' }
      })) as unknown as typeof fetch;
    await expect(fetchPage('https://example.org/huge')).rejects.toThrow(/larger than/);
  });

  it('reports an upstream error status', async () => {
    global.fetch = (async () =>
      new Response('nope', { status: 503, headers: { 'Content-Type': 'text/html' } })) as unknown as typeof fetch;
    await expect(fetchPage('https://example.org/down')).rejects.toThrow(/HTTP 503/);
  });

  it('reports a redirect loop', async () => {
    global.fetch = (async () =>
      new Response(null, { status: 302, headers: { Location: 'https://example.org/loop' } })) as unknown as typeof fetch;
    await expect(fetchPage('https://example.org/loop')).rejects.toThrow(/too many times/);
  });
});

describe('engine client', () => {
  afterEach(() => restoreFetch());

  it('returns findings from a well formed response', async () => {
    stubEngine();
    const result = await runEngineAudit({ url: 'https://example.org', html: '<html></html>', viewport: 'desktop' });
    expect(result.findings).toHaveLength(3);
    expect(result.meta.rulesRun).toBe(11);
  });

  it('refuses a payload that does not match the contract', async () => {
    global.fetch = (async () =>
      new Response(JSON.stringify({ findings: [{ ruleId: 1 }], meta: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })) as unknown as typeof fetch;
    await expect(
      runEngineAudit({ url: 'https://example.org', html: '<html></html>', viewport: 'desktop' })
    ).rejects.toThrow(/unexpected payload/);
  });

  it('reports a busy engine', async () => {
    global.fetch = (async () =>
      new Response('busy', { status: 429 })) as unknown as typeof fetch;
    await expect(
      runEngineAudit({ url: 'https://example.org', html: '<html></html>', viewport: 'desktop' })
    ).rejects.toThrow(/busy/);
  });

  it('gives up with a clear error when the engine is unreachable', async () => {
    global.fetch = (async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch;
    await expect(
      runEngineAudit({ url: 'https://example.org', html: '<html></html>', viewport: 'desktop' })
    ).rejects.toThrow(/not reachable/);
  });
});
