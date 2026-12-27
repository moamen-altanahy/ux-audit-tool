import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getAudit } from '@/lib/audits-repo';
import { FindingCard, ScoreGauge } from '../../components';

export const dynamic = 'force-dynamic';

type Filter = 'all' | 'high' | 'medium' | 'low' | 'accessibility' | 'ux';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
  { key: 'accessibility', label: 'Accessibility' },
  { key: 'ux', label: 'UX' }
];

export default async function RunPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ filter?: string }>;
}) {
  const { id } = await params;
  const { filter: rawFilter } = await searchParams;
  const filter: Filter = (FILTERS.find((entry) => entry.key === rawFilter)?.key ?? 'all') as Filter;

  const audit = await getAudit(id).catch(() => null);
  if (!audit) {
    notFound();
  }

  const findings = audit.findings
    .filter((finding) => {
      if (filter === 'all') return true;
      if (filter === 'accessibility' || filter === 'ux') return finding.category === filter;
      return finding.severity === filter;
    })
    .sort((a, b) => {
      const order = { high: 0, medium: 1, low: 2 } as const;
      return order[a.severity] - order[b.severity] || a.ruleId.localeCompare(b.ruleId);
    });

  return (
    <div>
      <p className="breadcrumb">
        <Link href="/runs">Runs</Link> / report
      </p>

      <div className="card">
        <div className="report-head">
          <div>
            <h1 style={{ marginBottom: 6, wordBreak: 'break-word' }}>
              {new URL(audit.finalUrl ?? audit.url).hostname}
            </h1>
            <p className="url-cell" style={{ marginBottom: 10 }}>
              {audit.finalUrl ?? audit.url}
            </p>
            <p className="muted small" style={{ marginBottom: 0 }}>
              {audit.viewport === 'mobile' ? 'Mobile viewport, 390 by 844' : 'Desktop viewport, 1280 px'} ·{' '}
              {new Date(audit.createdAt).toLocaleString('en-GB')} · id {audit.id.slice(0, 8)}
            </p>
          </div>
          {audit.score !== null && audit.grade ? (
            <ScoreGauge score={audit.score} grade={audit.grade} />
          ) : null}
        </div>

        <p style={{ marginTop: 18, marginBottom: 0, fontWeight: 600 }}>{audit.headline}</p>

        <div className="stat-row">
          <div className="stat">
            <div className="stat-value">{audit.counts.total}</div>
            <div className="stat-label">Findings</div>
          </div>
          <div className="stat">
            <div className="stat-value">{audit.counts.high}</div>
            <div className="stat-label">High</div>
          </div>
          <div className="stat">
            <div className="stat-value">{audit.counts.medium}</div>
            <div className="stat-label">Medium</div>
          </div>
          <div className="stat">
            <div className="stat-value">{audit.counts.low}</div>
            <div className="stat-label">Low</div>
          </div>
          <div className="stat">
            <div className="stat-value">{audit.totalMs ?? 0} ms</div>
            <div className="stat-label">Total time</div>
          </div>
          <div className="stat">
            <div className="stat-value">{audit.elementsScanned ?? 0}</div>
            <div className="stat-label">Elements scanned</div>
          </div>
        </div>
      </div>

      <div className="filters" role="group" aria-label="Filter findings">
        {FILTERS.map((entry) => {
          const active = entry.key === filter;
          return (
            <Link
              key={entry.key}
              href={entry.key === 'all' ? `/runs/${audit.id}` : `/runs/${audit.id}?filter=${entry.key}`}
              aria-pressed={active}
              scroll={false}
            >
              {entry.label}
            </Link>
          );
        })}
        <span className="small muted" style={{ marginLeft: 'auto' }}>
          Showing {findings.length} of {audit.counts.total}
        </span>
      </div>

      {findings.length === 0 ? (
        <p className="empty">
          {audit.counts.total === 0
            ? 'Every rule passed on this page. Nothing to fix.'
            : 'No finding matches this filter.'}
        </p>
      ) : (
        findings.map((finding) => <FindingCard key={`${finding.ruleId}-${finding.selector ?? ''}`} finding={finding} />)
      )}

      <h2>Run details</h2>
      <div className="card">
        <dl className="kv">
          <dt>Fetch time</dt>
          <dd>{audit.fetchMs ?? 0} ms</dd>
          <dt>Engine time</dt>
          <dd>{audit.engineMs ?? 0} ms</dd>
          <dt>Page size</dt>
          <dd>{audit.bytes ? `${Math.round(audit.bytes / 1024)} KB` : 'n/a'}</dd>
          <dt>Rules run</dt>
          <dd>{audit.rulesRun ?? 0}</dd>
          <dt>Cache</dt>
          <dd>{audit.cacheHit ? 'served from cache' : 'fresh run'}</dd>
          <dt>Export</dt>
          <dd>
            <a href={`/api/v1/audits/${audit.id}/export?format=markdown`}>Markdown</a>{' '}
            <a href={`/api/v1/audits/${audit.id}/export?format=json`}>JSON</a>{' '}
            <a href={`/api/v1/audits/${audit.id}`}>API</a>
          </dd>
        </dl>
      </div>

      <p className="notice" style={{ marginTop: 24 }}>
        Findings come from static analysis of the fetched HTML and its declared CSS. Layout-dependent
        checks such as tap-target size use the declared box, so a rule can report a risk the rendered
        page has fixed with a script. The evidence line on each finding says exactly what was measured.
      </p>
    </div>
  );
}
