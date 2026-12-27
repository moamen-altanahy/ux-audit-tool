import Link from 'next/link';
import { RULES } from '@/lib/rules';

export const metadata = { title: 'API reference: UX Audit Tool' };

const endpoints = [
  {
    method: 'POST',
    path: '/api/v1/audits',
    summary: 'Create an audit for one public page.',
    body: `{
  "url": "https://example.org/volunteer",
  "viewport": "desktop"
}`,
    response: `{
  "audit": {
    "id": "5f0c...",
    "url": "https://example.org/volunteer",
    "status": "complete",
    "score": 72,
    "grade": "C",
    "counts": { "high": 2, "medium": 3, "low": 1, "total": 6 },
    "findings": [ { "ruleId": "contrast", "selector": "nav a", "measured": { "ratio": 3.93 } } ],
    "engineMs": 140,
    "fetchMs": 620,
    "totalMs": 980
  },
  "cacheHit": false,
  "requestId": "req_..."
}`,
    notes: '201 on a fresh run, 200 when the stored run is returned from cache. 429 carries Retry-After.'
  },
  {
    method: 'GET',
    path: '/api/v1/audits',
    summary: 'List runs, newest first.',
    body: 'query: limit (1-100), cursor, q, status=complete|failed',
    response: `{ "audits": [ ... ], "nextCursor": "2026-12-27T12:00:00.000Z" }`,
    notes: 'Cursor pagination on created_at. No OFFSET paging.'
  },
  {
    method: 'GET',
    path: '/api/v1/audits/{id}',
    summary: 'One stored run with all findings.',
    body: 'path: id (uuid)',
    response: `{ "audit": { ... }, "requestId": "req_..." }`,
    notes: '404 when the id is unknown, 400 when it is not a uuid.'
  },
  {
    method: 'GET',
    path: '/api/v1/audits/{id}/export',
    summary: 'Download a run as Markdown or JSON.',
    body: 'query: format=markdown|json',
    response: 'text/markdown or application/json attachment',
    notes: 'Each export is written to the audit log.'
  },
  {
    method: 'GET',
    path: '/api/v1/rules',
    summary: 'The rule catalog with fixes and WCAG references.',
    body: 'none',
    response: `{ "count": 11, "rules": [ { "id": "contrast", "severity": "high" } ] }`,
    notes: 'Cached for five minutes.'
  },
  {
    method: 'GET',
    path: '/api/v1/metrics',
    summary: 'Measured latency, cache rate, top rules.',
    body: 'none',
    response: `{ "metrics": { "latency": { "p50": 980, "p95": 2400 }, "cacheHitRate": 42.5 } }`,
    notes: 'Computed in SQL with percentile_cont over stored timings.'
  },
  {
    method: 'GET',
    path: '/api/v1/health',
    summary: 'Health of the web service, database and engine.',
    body: 'none',
    response: `{ "status": "ok", "checks": { "database": { "ok": true }, "engine": { "ok": true } } }`,
    notes: '200 when both dependencies answer, 503 when one is down.'
  },
  {
    method: 'GET',
    path: '/api/v1/admin/overview',
    summary: 'Operator view: metrics, recent errors, audit log.',
    body: 'header: x-admin-token',
    response: `{ "metrics": { ... }, "snapshot": { "errors": [ ... ] } }`,
    notes: '401 without a valid token. Timing-safe comparison.'
  }
];

export default function DocsPage() {
  return (
    <article>
      <h1>API reference</h1>
      <p className="lede">
        Everything the interface does is available as JSON. The base URL is this deployment; no key is
        needed for the public read and create endpoints, which are rate limited per address.
      </p>

      <div className="notice">
        Rate limits: {process.env.RATE_LIMIT_PER_MINUTE ?? '3'} audits per minute and{' '}
        {process.env.RATE_LIMIT_PER_HOUR ?? '10'} per hour for one address. A 429 response carries a{' '}
        <code>Retry-After</code> header. Results are cached for {process.env.CACHE_TTL_MINUTES ?? '1440'}{' '}
        minutes, so re-running a URL inside that window returns the stored report and does not touch
        the target site.
      </div>

      {endpoints.map((endpoint) => (
        <section key={endpoint.method + endpoint.path} className="card" style={{ marginTop: 18 }}>
          <h2 style={{ marginTop: 0, fontSize: '1.1rem' }}>
            <span className="chip chip-plain">{endpoint.method}</span>{' '}
            <code>{endpoint.path}</code>
          </h2>
          <p>{endpoint.summary}</p>
          <p className="small muted" style={{ marginBottom: 6 }}>
            Request
          </p>
          <pre className="code-block">{endpoint.body}</pre>
          <p className="small muted" style={{ marginBottom: 6 }}>
            Response
          </p>
          <pre className="code-block">{endpoint.response}</pre>
          <p className="small muted" style={{ marginBottom: 0 }}>
            {endpoint.notes}
          </p>
        </section>
      ))}

      <h2>Errors</h2>
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Status</th>
            <th scope="col">Code</th>
            <th scope="col">When</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>400</td>
            <td>
              <code>BAD_REQUEST</code>
            </td>
            <td>Malformed JSON, wrong content type, unknown parameter value.</td>
          </tr>
          <tr>
            <td>422</td>
            <td>
              <code>INVALID_URL</code>, <code>BLOCKED_TARGET</code>
            </td>
            <td>Not a public http(s) page, or the host resolves to a private address.</td>
          </tr>
          <tr>
            <td>422</td>
            <td>
              <code>UPSTREAM_STATUS</code>, <code>UPSTREAM_TOO_LARGE</code>
            </td>
            <td>The target returned an error, redirected in a loop, or exceeded the size cap.</td>
          </tr>
          <tr>
            <td>429</td>
            <td>
              <code>RATE_LIMITED</code>
            </td>
            <td>The per-minute or per-hour window for that address is full.</td>
          </tr>
          <tr>
            <td>503 / 504</td>
            <td>
              <code>ENGINE_UNAVAILABLE</code>, <code>ENGINE_TIMEOUT</code>
            </td>
            <td>The audit engine is starting up or did not answer. Retry once it reports healthy.</td>
          </tr>
        </tbody>
      </table>

      <h2>Rules</h2>
      <table className="data">
        <thead>
          <tr>
            <th scope="col">Id</th>
            <th scope="col">Rule</th>
            <th scope="col">Category</th>
            <th scope="col">Severity</th>
            <th scope="col">WCAG</th>
          </tr>
        </thead>
        <tbody>
          {RULES.map((rule) => (
            <tr key={rule.id}>
              <td>
                <code>{rule.id}</code>
              </td>
              <td>{rule.title}</td>
              <td>{rule.category}</td>
              <td>{rule.severity}</td>
              <td>{rule.wcag ?? '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p style={{ marginTop: 24 }}>
        <Link href="/status">Deployment health</Link> · <a href="/api/v1/rules">Rule catalog as JSON</a>
      </p>
    </article>
  );
}
