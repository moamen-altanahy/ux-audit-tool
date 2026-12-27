import Link from 'next/link';
import { AuditForm } from './audit-form';
import { listAudits } from '@/lib/audits-repo';
import { RULES } from '@/lib/rules';
import { ScoreBadge } from './components';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let recent: Awaited<ReturnType<typeof listAudits>>['audits'] = [];
  let dbError = false;
  try {
    recent = (await listAudits({ limit: 5 })).audits;
  } catch {
    dbError = true;
  }

  return (
    <div>
      <section className="hero">
        <h1>Submit a URL. Get the audit a client would pay for.</h1>
        <p className="lede">
          The tool fetches the page, runs eleven accessibility and UX rules on the real HTML and
          CSS, and returns a scored report. Every finding carries the element, the measured value
          and the fix, so it can go straight into a sprint.
        </p>
        <AuditForm />
        {dbError ? (
          <p className="form-error" role="alert">
            The database is not reachable right now, so new audits cannot be saved. The health page
            shows which dependency is down.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="recent-heading">
        <h2 id="recent-heading">Recent runs</h2>
        {recent.length === 0 ? (
          <p className="muted">No audits yet. Submit a URL above and the first report appears here.</p>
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
              {recent.map((audit) => (
                <tr key={audit.id}>
                  <td className="url-cell">
                    <Link href={`/runs/${audit.id}`}>{audit.url}</Link>
                  </td>
                  <td>
                    <ScoreBadge score={audit.score} grade={audit.grade} />
                  </td>
                  <td>
                    {audit.counts.total} ({audit.counts.high} high)
                  </td>
                  <td className="muted small">{new Date(audit.createdAt).toLocaleString('en-GB')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="small" style={{ marginTop: 14 }}>
          <Link href="/runs">See every run</Link>
        </p>
      </section>

      <section aria-labelledby="rules-heading">
        <h2 id="rules-heading">What the tool checks</h2>
        <div className="grid grid-3">
          {RULES.map((rule) => (
            <div className="card" key={rule.id}>
              <div className="finding-meta" style={{ marginBottom: 8 }}>
                <span className={`chip chip-${rule.severity}`}>{rule.severity}</span>
                <span className="chip chip-plain">
                  {rule.category === 'accessibility' ? 'Accessibility' : 'UX'}
                  {rule.wcag ? ` · WCAG ${rule.wcag}` : ''}
                </span>
              </div>
              <h3>{rule.title}</h3>
              <p className="small muted" style={{ marginBottom: 0 }}>
                {rule.summary}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="case-heading">
        <h2 id="case-heading">Built from a real review</h2>
        <p className="lede">
          The rule set came out of a manual UX and accessibility review of the Community Harvest
          Project site for Lean Impact Alliance, written by hand in December 2026. The tool now
          reproduces that review automatically: same classes of finding, same measured evidence,
          in seconds instead of a day.
        </p>
        <p>
          <Link className="btn btn-secondary" href="/case-study">
            Read the case study
          </Link>
        </p>
      </section>
    </div>
  );
}
