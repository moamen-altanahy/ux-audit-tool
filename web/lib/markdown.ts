import type { AuditRecord } from './types';

const severityOrder = { high: 0, medium: 1, low: 2 } as const;

export function auditToMarkdown(audit: AuditRecord): string {
  const lines: string[] = [];
  lines.push(`# Accessibility and UX audit: ${audit.url}`);
  lines.push('');
  lines.push(`- Score: **${audit.score ?? 'n/a'}/100** (grade ${audit.grade ?? 'n/a'})`);
  lines.push(`- Findings: ${audit.counts.total} (${audit.counts.high} high, ${audit.counts.medium} medium, ${audit.counts.low} low)`);
  lines.push(`- Viewport: ${audit.viewport}`);
  lines.push(`- Run: ${audit.createdAt} (id ${audit.id})`);
  if (audit.finalUrl && audit.finalUrl !== audit.url) {
    lines.push(`- Final URL: ${audit.finalUrl}`);
  }
  lines.push('');

  if (audit.findings.length === 0) {
    lines.push('No findings: every rule passed on this page.');
    return lines.join('\n');
  }

  const sorted = [...audit.findings].sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity] || a.ruleId.localeCompare(b.ruleId)
  );

  for (const finding of sorted) {
    lines.push(`## ${finding.title} (${finding.severity}, ${finding.category}${finding.wcag ? `, WCAG ${finding.wcag}` : ''})`);
    lines.push('');
    if (finding.message) lines.push(`${finding.message}`);
    lines.push('');
    if (finding.selector) lines.push(`- Element: \`${finding.selector}\``);
    if (finding.elementCount > 1) lines.push(`- Affected elements: ${finding.elementCount}`);
    const measured = Object.entries(finding.measured ?? {});
    if (measured.length > 0) {
      lines.push(`- Measured: ${measured.map(([key, value]) => `${key}=${Array.isArray(value) ? value.join(', ') : String(value)}`).join(', ')}`);
    }
    lines.push('');
    lines.push(`**Why it matters.** ${finding.summary}`);
    lines.push('');
    lines.push(`**Fix.** ${finding.fix}`);
    if (finding.docs) lines.push(`\nReference: ${finding.docs}`);
    lines.push('');
  }

  lines.push('---');
  lines.push('Produced by the UX Audit Tool: fetch, rules, scoring, evidence.');
  return lines.join('\n');
}
