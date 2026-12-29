import { pingDatabase } from '@/lib/db';
import { engineHealth } from '@/lib/engine';
import { env } from '@/lib/env';
import { getMetrics } from '@/lib/audits-repo';
import { getCiMetrics } from '@/lib/ci-metrics';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Status: UX Audit Tool' };

export default async function StatusPage() {
  const [db, engine, ci] = await Promise.all([pingDatabase(), engineHealth(), getCiMetrics()]);
  let metrics: Awaited<ReturnType<typeof getMetrics>> | null = null;
  try {
    metrics = await getMetrics();
  } catch {
    metrics = null;
  }

  const rows = [
    { name: 'Web service', ok: true, detail: `version ${env.version} · ${env.deploymentEnv}`, latency: null as number | null },
    { name: 'Database', ok: db.ok, detail: db.error ?? 'PostgreSQL answering', latency: db.latencyMs },
    {
      name: 'Audit engine',
      ok: engine.ok,
      // Say which engine actually answered: the in-app TypeScript one, or a
      // configured Spring Boot service. Never label one as the other.
      detail: engine.ok
        ? engine.mode === 'local'
          ? `TypeScript engine in this app ${engine.version ?? ''} · the Spring Boot service is not hosted`.trim()
          : `Spring Boot service ${engine.version ?? ''}`.trim()
        : engine.error ?? 'not reachable',
      latency: engine.latencyMs
    }
  ];

  return (
    <div>
      <h1>Status</h1>
      <p className="lede">
        Live health of the three moving parts. The JSON form at <code>/api/v1/health</code> is what a
        monitor should poll: it returns 200 only when both dependencies answer.
      </p>

      <table className="data">
        <thead>
          <tr>
            <th scope="col">Component</th>
            <th scope="col">State</th>
            <th scope="col">Detail</th>
            <th scope="col">Latency</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>{row.name}</td>
              <td>
                <span className={`status-dot ${row.ok ? 'ok' : 'down'}`} aria-hidden="true" />{' '}
                {row.ok ? 'up' : 'down'}
              </td>
              <td className="small muted">{row.detail}</td>
              <td className="small">{row.latency === null ? '-' : `${row.latency} ms`}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {metrics ? (
        <>
          <h2>Measured performance</h2>
          <p className="small muted">
            From {metrics.latency.samples} stored runs. End-to-end means fetch, engine and storage in
            one request.
          </p>
          <div className="grid grid-3">
            <div className="card">
              <div className="stat-label">End to end p50</div>
              <div className="stat-value">{metrics.latency.p50} ms</div>
            </div>
            <div className="card">
              <div className="stat-label">End to end p95</div>
              <div className="stat-value">{metrics.latency.p95} ms</div>
            </div>
            <div className="card">
              <div className="stat-label">Engine p95</div>
              <div className="stat-value">{metrics.engineLatency.p95} ms</div>
            </div>
            <div className="card">
              <div className="stat-label">Fetch p95</div>
              <div className="stat-value">{metrics.fetchLatency.p95} ms</div>
            </div>
            <div className="card">
              <div className="stat-label">Cache hit rate</div>
              <div className="stat-value">{metrics.cacheHitRate}%</div>
            </div>
            <div className="card">
              <div className="stat-label">Runs stored</div>
              <div className="stat-value">{metrics.totalAudits}</div>
            </div>
          </div>
        </>
      ) : (
        <p className="form-error" role="alert">
          Metrics are unavailable because the database is not answering.
        </p>
      )}

      <h2>Production checklist</h2>
      {ci ? (
        <>
          <p className="small muted">
            Read from the file the build publishes, never typed: {ci.tests.total} tests ({ci.tests.web}{' '}
            Jest, {ci.tests.engine} JUnit, {ci.tests.e2e} Playwright), {ci.coverage.webLines}% web line
            coverage and {ci.coverage.engineLines}% engine line coverage on commit{' '}
            <code>{ci.commit.slice(0, 7)}</code>.{' '}
            {ci.runUrl ? (
              <a href={ci.runUrl}>The run that produced these numbers</a>
            ) : (
              'The run that produced these numbers is not linked.'
            )}
          </p>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">State</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {ci.criteria.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td>
                    <span className={`status-dot ${row.ok ? 'ok' : 'down'}`} aria-hidden="true" />{' '}
                    {row.ok ? 'done' : 'pending'}
                  </td>
                  <td className="small muted">{row.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="small muted">
          The published build metrics are not reachable right now, so no test count is shown rather
          than an old one.
        </p>
      )}

      <h2>What a monitor should watch</h2>
      <ul className="small">
        <li>
          <code>/api/v1/health</code>: 200 means the database and the engine both answered.
        </li>
        <li>
          The errors table is the error tracker: every failed request writes a row with its code and
          context, and the operator view at <code>/admin</code> lists them newest first.
        </li>
        <li>
          Every request carries an <code>X-Request-Id</code>, and the same id is in the structured
          JSON log line and in the stored error.
        </li>
      </ul>
    </div>
  );
}
