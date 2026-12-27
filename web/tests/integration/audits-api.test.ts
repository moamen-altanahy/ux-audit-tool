import { GET as listAuditsRoute, POST as createAuditRoute } from '@/app/api/v1/audits/route';
import { GET as getAuditRoute } from '@/app/api/v1/audits/[id]/route';
import { GET as exportRoute } from '@/app/api/v1/audits/[id]/export/route';
import { GET as healthRoute } from '@/app/api/v1/health/route';
import { GET as metricsRoute } from '@/app/api/v1/metrics/route';
import { GET as adminRoute } from '@/app/api/v1/admin/overview/route';
import { countRows, resetDatabase, closeDatabase } from '../helpers/test-db';
import { resetEngineHealthCache } from '@/lib/engine';
import { jsonRequest, restoreFetch, stubEngine, uniqueClient } from '../helpers/fake-engine';

const VALID_URL = 'https://communityharvest.org/volunteer';
// CI exports its own ADMIN_TOKEN, so the test reads whatever the app will see
// instead of assuming the local default.
const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? 'test-admin-token';

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

describe('audits API', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  beforeEach(async () => {
    await resetDatabase();
    resetEngineHealthCache();
    stubEngine();
  });

  afterEach(() => {
    restoreFetch();
    resetEngineHealthCache();
  });

  afterAll(async () => {
    await closeDatabase();
  });

  it('creates an audit, stores the findings and logs the event', async () => {
    const response = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: VALID_URL }, uniqueClient('create'))
    );
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.cacheHit).toBe(false);
    expect(body.audit.score).toBeGreaterThan(0);
    expect(body.audit.findings).toHaveLength(3);
    expect(body.audit.findings[0].title).toBe('Text contrast is below WCAG AA');
    expect(body.audit.findings[0].fix).toContain('4.5:1');
    expect(response.headers.get('Location')).toBe(`/api/v1/audits/${body.audit.id}`);

    expect(await countRows('audits')).toBe(1);
    expect(await countRows('audit_findings')).toBe(3);
    expect(await countRows('audit_events')).toBe(1);
  });

  it('returns the stored run from cache inside the window', async () => {
    const client = uniqueClient('cache');
    const first = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: VALID_URL }, client)
    );
    const firstBody = await first.json();
    const second = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: VALID_URL }, client)
    );
    const secondBody = await second.json();

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(secondBody.cacheHit).toBe(true);
    expect(secondBody.audit.id).toBe(firstBody.audit.id);
    expect(await countRows('audits')).toBe(1);
  });

  it('rejects a body that is not JSON', async () => {
    const request = new Request('http://localhost/api/v1/audits', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'not json'
    });
    const response = await createAuditRoute(request);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('BAD_REQUEST');
  });

  it('rejects a missing url field with a validation message', async () => {
    const response = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { viewport: 'desktop' }, uniqueClient('missing'))
    );
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe('BAD_REQUEST');
    expect(body.error.details.issues[0].path).toBe('url');
  });

  it('refuses a non-http URL', async () => {
    const response = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: 'ftp://example.org' }, uniqueClient('scheme'))
    );
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('INVALID_URL');
  });

  it('refuses a private address', async () => {
    const response = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: 'http://169.254.169.254/' }, uniqueClient('ssrf'))
    );
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('BLOCKED_TARGET');
  });

  it('enforces the per-minute limit and says when to retry', async () => {
    const client = uniqueClient('limit');
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await createAuditRoute(
        jsonRequest('http://localhost/api/v1/audits', { url: `${VALID_URL}?v=${attempt}` }, client)
      );
      statuses.push(response.status);
      if (response.status === 429) {
        expect(response.headers.get('Retry-After')).toBe('60');
        const body = await response.json();
        expect(body.error.code).toBe('RATE_LIMITED');
      }
    }
    expect(statuses.slice(0, 3)).toEqual([201, 201, 201]);
    expect(statuses.slice(3)).toEqual([429, 429]);
  });

  it('records a failed run when the target answers with an error', async () => {
    restoreFetch();
    stubEngine({ pageStatus: 500 });
    const response = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: 'https://example.org/broken' }, uniqueClient('broken'))
    );
    expect(response.status).toBe(422);
    expect((await response.json()).error.code).toBe('UPSTREAM_STATUS');
    const rows = await listAuditsRoute(new Request('http://localhost/api/v1/audits?status=failed'));
    const body = await rows.json();
    expect(body.audits).toHaveLength(1);
    expect(body.audits[0].errorCode).toBe('UPSTREAM_STATUS');
  });

  it('reports 503 and stores the error when the engine is down', async () => {
    restoreFetch();
    stubEngine({ engineDown: true });
    const response = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: 'https://communityharvest.org/' }, uniqueClient('engine'))
    );
    expect(response.status).toBe(503);
    expect((await response.json()).error.code).toBe('ENGINE_UNAVAILABLE');
    expect(await countRows('errors')).toBe(1);
  });

  it('lists runs newest first with a cursor', async () => {
    for (const path of ['/a', '/b', '/c']) {
      await createAuditRoute(
        jsonRequest('http://localhost/api/v1/audits', { url: `https://example.org${path}` }, uniqueClient('list'))
      );
    }
    const firstPage = await listAuditsRoute(new Request('http://localhost/api/v1/audits?limit=2'));
    const body = await firstPage.json();
    expect(body.audits).toHaveLength(2);
    expect(body.nextCursor).toBeTruthy();

    const secondPage = await listAuditsRoute(
      new Request(`http://localhost/api/v1/audits?limit=2&cursor=${encodeURIComponent(body.nextCursor)}`)
    );
    const secondBody = await secondPage.json();
    expect(secondBody.audits).toHaveLength(1);
    expect(secondBody.audits[0].url).not.toBe(body.audits[0].url);
  });

  it('searches runs by URL fragment', async () => {
    await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: 'https://communityharvest.org/give' }, uniqueClient('search'))
    );
    await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: 'https://example.org/other' }, uniqueClient('search'))
    );
    const response = await listAuditsRoute(new Request('http://localhost/api/v1/audits?q=harvest'));
    const body = await response.json();
    expect(body.audits).toHaveLength(1);
    expect(body.audits[0].url).toContain('communityharvest');
  });

  it('serves one run by id and 404s an unknown id', async () => {
    const created = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: VALID_URL }, uniqueClient('byid'))
    );
    const { audit } = await created.json();

    const found = await getAuditRoute(new Request(`http://localhost/api/v1/audits/${audit.id}`), params(audit.id));
    expect(found.status).toBe(200);
    expect((await found.json()).audit.id).toBe(audit.id);

    const missing = await getAuditRoute(
      new Request('http://localhost/api/v1/audits/11111111-1111-4111-8111-111111111111'),
      params('11111111-1111-4111-8111-111111111111')
    );
    expect(missing.status).toBe(404);

    const malformed = await getAuditRoute(new Request('http://localhost/api/v1/audits/abc'), params('abc'));
    expect(malformed.status).toBe(400);
  });

  it('exports markdown and json and logs the export', async () => {
    const created = await createAuditRoute(
      jsonRequest('http://localhost/api/v1/audits', { url: VALID_URL }, uniqueClient('export'))
    );
    const { audit } = await created.json();

    const markdown = await exportRoute(
      new Request(`http://localhost/api/v1/audits/${audit.id}/export?format=markdown`),
      params(audit.id)
    );
    expect(markdown.status).toBe(200);
    const text = await markdown.text();
    expect(text).toContain('# Accessibility and UX audit');
    expect(markdown.headers.get('Content-Disposition')).toContain('attachment');

    const json = await exportRoute(
      new Request(`http://localhost/api/v1/audits/${audit.id}/export?format=json`),
      params(audit.id)
    );
    expect(json.status).toBe(200);
    expect((await json.json()).id).toBe(audit.id);

    const bad = await exportRoute(
      new Request(`http://localhost/api/v1/audits/${audit.id}/export?format=xml`),
      params(audit.id)
    );
    expect(bad.status).toBe(400);
  });

  it('reports health as ok when the database and the engine answer', async () => {
    const response = await healthRoute(new Request('http://localhost/api/v1/health'));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.status).toBe('ok');
    expect(body.checks.database.ok).toBe(true);
    expect(body.checks.engine.ok).toBe(true);
  });

  it('reports degraded health when the engine is unreachable', async () => {
    restoreFetch();
    stubEngine({ engineDown: true });
    const response = await healthRoute(new Request('http://localhost/api/v1/health'));
    expect(response.status).toBe(503);
    expect((await response.json()).status).toBe('degraded');
  });

  it('computes latency percentiles and the cache hit rate from stored runs', async () => {
    const client = uniqueClient('metrics');
    await createAuditRoute(jsonRequest('http://localhost/api/v1/audits', { url: VALID_URL }, client));
    await createAuditRoute(jsonRequest('http://localhost/api/v1/audits', { url: VALID_URL }, client));

    const response = await metricsRoute(new Request('http://localhost/api/v1/metrics'));
    const body = await response.json();
    expect(body.metrics.totalAudits).toBe(1);
    expect(body.metrics.cacheHitRate).toBe(50);
    expect(body.metrics.latency.p50).toBeGreaterThanOrEqual(0);
    expect(body.metrics.topRules.length).toBeGreaterThan(0);
  });

  it('guards the operator console with a token', async () => {
    const denied = await adminRoute(new Request('http://localhost/api/v1/admin/overview'));
    expect(denied.status).toBe(401);

    const wrong = await adminRoute(
      new Request('http://localhost/api/v1/admin/overview', { headers: { 'x-admin-token': 'nope' } })
    );
    expect(wrong.status).toBe(401);

    const allowed = await adminRoute(
      new Request('http://localhost/api/v1/admin/overview', { headers: { 'x-admin-token': ADMIN_TOKEN } })
    );
    expect(allowed.status).toBe(200);
    const body = await allowed.json();
    expect(body.config.rateLimitPerHour).toBe(10);
    expect(Array.isArray(body.events)).toBe(true);
  });
});
