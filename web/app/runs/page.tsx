import Link from 'next/link';
import { listAudits } from '@/lib/audits-repo';
import { AuditRow } from '../components';

export const dynamic = 'force-dynamic';

export default async function RunsPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string; cursor?: string; status?: string }>;
}) {
  const params = await searchParams;
  const q = params.q?.trim() || null;
  const status = params.status === 'complete' || params.status === 'failed' ? params.status : null;

  let result: Awaited<ReturnType<typeof listAudits>> = { audits: [], nextCursor: null };
  let error: string | null = null;
  try {
    result = await listAudits({ limit: 25, q, cursor: params.cursor ?? null, status });
  } catch {
    error = 'The run history could not be loaded. Check the status page for the database health.';
  }

  return (
    <div>
      <h1>Every run</h1>
      <p className="lede">
        Each audit is stored with its findings, timings and the engine version that produced it, so a
        report can be reopened and cited months later.
      </p>

      <form method="get" className="filters" role="search">
        <label htmlFor="q" className="small muted">
          Search by URL
        </label>
        <input
          id="q"
          name="q"
          type="text"
          defaultValue={q ?? ''}
          placeholder="communityharvest"
          style={{ maxWidth: 280 }}
        />
        <button className="btn btn-secondary" type="submit">
          Search
        </button>
        {q ? (
          <Link href="/runs" className="small">
            Clear
          </Link>
        ) : null}
      </form>

      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}

      {result.audits.length === 0 && !error ? (
        <p className="empty">No runs match. Submit a page from the home screen to start one.</p>
      ) : (
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Page</th>
              <th scope="col">Score</th>
              <th scope="col">Findings</th>
              <th scope="col">When</th>
            </tr>
          </thead>
          <tbody>
            {result.audits.map((audit) => (
              <AuditRow key={audit.id} audit={audit} />
            ))}
          </tbody>
        </table>
      )}

      {result.nextCursor ? (
        <p style={{ marginTop: 20 }}>
          <Link href={`/runs?cursor=${encodeURIComponent(result.nextCursor)}${q ? `&q=${encodeURIComponent(q)}` : ''}`}>
            Older runs
          </Link>
        </p>
      ) : null}
    </div>
  );
}
