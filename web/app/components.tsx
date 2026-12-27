import Link from 'next/link';
import { Fragment } from 'react';
import type { AuditRecord, Finding } from '@/lib/types';

export function ScoreBadge({ score, grade }: { score: number | null; grade: string | null }) {
  if (score === null || grade === null) {
    return <span className="muted">n/a</span>;
  }
  const band = grade.toLowerCase();
  return <span className={`score-pill score-${band}`}>{score}</span>;
}

export function ScoreGauge({ score, grade }: { score: number; grade: string }) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, score)) / 100) * circumference;
  const color = score >= 80 ? '#067647' : score >= 55 ? '#b54708' : '#b42318';
  return (
    <div className="gauge">
      <svg width="112" height="112" viewBox="0 0 112 112" role="img" aria-label={`Score ${score} out of 100, grade ${grade}`}>
        <circle cx="56" cy="56" r={radius} fill="none" stroke="#eaecf0" strokeWidth="10" />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference - filled}`}
          transform="rotate(-90 56 56)"
        />
        <text x="56" y="62" textAnchor="middle" fontSize="26" fontWeight="700" fill="#101828">
          {score}
        </text>
      </svg>
      <div>
        <div className="gauge-caption">Score</div>
        <div className="gauge-value">Grade {grade}</div>
      </div>
    </div>
  );
}

export function SeverityChip({ severity }: { severity: Finding['severity'] }) {
  return <span className={`chip chip-${severity}`}>{severity}</span>;
}

export function FindingCard({ finding }: { finding: Finding }) {
  const measured = Object.entries(finding.measured ?? {});
  return (
    <details className="finding">
      <summary>
        <span className="finding-meta">
          <SeverityChip severity={finding.severity} />
        </span>
        <span className="finding-title">{finding.title}</span>
        <span className="finding-meta">
          {finding.wcag ? <span className="chip chip-plain">WCAG {finding.wcag}</span> : null}
          <span className="chip chip-plain">
            {finding.elementCount} {finding.elementCount === 1 ? 'element' : 'elements'}
          </span>
        </span>
      </summary>
      <div className="finding-body">
        {finding.message ? <p>{finding.message}</p> : null}
        <div className="evidence">
          <dl>
            {finding.selector ? (
              <>
                <dt>Element</dt>
                <dd>{finding.selector}</dd>
              </>
            ) : null}
            {measured.map(([key, value]) => (
              <Fragment key={key}>
                <dt>{key}</dt>
                <dd>{Array.isArray(value) ? value.join(', ') : String(value)}</dd>
              </Fragment>
            ))}
          </dl>
        </div>
        {finding.snippet ? <pre className="code-block">{finding.snippet}</pre> : null}
        <p className="small muted">{finding.summary}</p>
        <div className="fix-label">Fix</div>
        <p style={{ marginBottom: finding.docs ? 10 : 0 }}>{finding.fix}</p>
        {finding.docs ? (
          <p className="small" style={{ marginBottom: 0 }}>
            <a href={finding.docs} rel="noreferrer noopener" target="_blank">
              WCAG guidance
            </a>
          </p>
        ) : null}
      </div>
    </details>
  );
}

export function AuditRow({ audit }: { audit: AuditRecord }) {
  return (
    <tr>
      <td className="url-cell">
        <Link href={`/runs/${audit.id}`}>{audit.url}</Link>
      </td>
      <td>
        <ScoreBadge score={audit.score} grade={audit.grade} />
      </td>
      <td>{audit.counts.total}</td>
      <td className="muted small">{new Date(audit.createdAt).toLocaleString('en-GB')}</td>
    </tr>
  );
}
