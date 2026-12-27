'use client';

import { useState } from 'react';

interface Overview {
  metrics: {
    totalAudits: number;
    completedAudits: number;
    failedAudits: number;
    cacheHitRate: number;
    latency: { p50: number; p95: number; max: number; samples: number };
    engineLatency: { p50: number; p95: number };
    averageScore: number;
    last24h: number;
    topRules: { ruleId: string; occurrences: number }[];
    daily: { day: string; audits: number; averageScore: number | null }[];
  };
  snapshot: {
    errors: { ts: string; source: string; code: string | null; message: string }[];
    auditEvents: { ts: string; actor: string; action: string; subject: string | null }[];
    rateLimitedLastHour: number;
  };
  health: {
    db: { ok: boolean; latencyMs: number };
    engine: { ok: boolean; latencyMs: number | null; version?: string };
  };
  config: Record<string, string | number>;
}

export function AdminConsole() {
  const [token, setToken] = useState('');
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function load(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/v1/admin/overview', {
        headers: { 'x-admin-token': token }
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        setError(body?.error?.message ?? `Request failed with ${response.status}.`);
        setData(null);
        return;
      }
      setData((await response.json()) as Overview);
    } catch {
      setError('The request did not reach the server.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={load} className="field-row" style={{ marginBottom: 24 }}>
        <div className="grow">
          <label className="field-label" htmlFor="admin-token">
            Admin token
          </label>
          <input
            id="admin-token"
            type="password"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            autoComplete="off"
            required
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button className="btn" type="submit" disabled={loading}>
            {loading ? 'Loading...' : 'Open console'}
          </button>
        </div>
      </form>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {data ? (
        <div>
          <div className="grid grid-3">
            <div className="card">
              <div className="stat-label">Runs</div>
              <div className="stat-value">{data.metrics.totalAudits}</div>
              <p className="small muted" style={{ margin: 0 }}>
                {data.metrics.completedAudits} complete, {data.metrics.failedAudits} failed,{' '}
                {data.metrics.last24h} in the last day
              </p>
            </div>
            <div className="card">
              <div className="stat-label">Latency</div>
              <div className="stat-value">
                {data.metrics.latency.p50} / {data.metrics.latency.p95} ms
              </div>
              <p className="small muted" style={{ margin: 0 }}>
                p50 / p95 over {data.metrics.latency.samples} runs
              </p>
            </div>
            <div className="card">
              <div className="stat-label">Cache hit rate</div>
              <div className="stat-value">{data.metrics.cacheHitRate}%</div>
              <p className="small muted" style={{ margin: 0 }}>
                rate-limited in the last hour: {data.snapshot.rateLimitedLastHour}
              </p>
            </div>
          </div>

          <h2>Top rules</h2>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">Rule</th>
                <th scope="col">Occurrences</th>
              </tr>
            </thead>
            <tbody>
              {data.metrics.topRules.map((row) => (
                <tr key={row.ruleId}>
                  <td>
                    <code>{row.ruleId}</code>
                  </td>
                  <td>{row.occurrences}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2>Recent errors</h2>
          {data.snapshot.errors.length === 0 ? (
            <p className="muted small">No errors stored.</p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Source</th>
                  <th scope="col">Code</th>
                  <th scope="col">Message</th>
                </tr>
              </thead>
              <tbody>
                {data.snapshot.errors.map((row, index) => (
                  <tr key={`${row.ts}-${index}`}>
                    <td className="small muted">{new Date(row.ts).toLocaleString('en-GB')}</td>
                    <td className="small">{row.source}</td>
                    <td className="small">{row.code ?? '-'}</td>
                    <td className="small">{row.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <h2>Audit log</h2>
          <table className="data">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Actor</th>
                <th scope="col">Action</th>
                <th scope="col">Subject</th>
              </tr>
            </thead>
            <tbody>
              {data.snapshot.auditEvents.map((row, index) => (
                <tr key={`${row.ts}-${index}`}>
                  <td className="small muted">{new Date(row.ts).toLocaleString('en-GB')}</td>
                  <td className="small">{row.actor}</td>
                  <td className="small">
                    <code>{row.action}</code>
                  </td>
                  <td className="small url-cell">{row.subject ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2>Configuration</h2>
          <dl className="kv">
            {Object.entries(data.config).map(([key, value]) => (
              <div key={key} style={{ display: 'contents' }}>
                <dt>{key}</dt>
                <dd>{String(value)}</dd>
              </div>
            ))}
            <dt>database</dt>
            <dd>{data.health.db.ok ? `up, ${data.health.db.latencyMs} ms` : 'down'}</dd>
            <dt>engine</dt>
            <dd>
              {data.health.engine.ok
                ? `up, ${data.health.engine.latencyMs ?? 0} ms, ${data.health.engine.version ?? ''}`
                : 'down'}
            </dd>
          </dl>
        </div>
      ) : null}
    </div>
  );
}
