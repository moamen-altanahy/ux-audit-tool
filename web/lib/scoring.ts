import type { Category, Severity } from './rules';

export interface ScorableFinding {
  ruleId: string;
  category: Category;
  severity: Severity;
  elementCount?: number;
}

export interface CategoryScore {
  penalty: number;
  findings: number;
  elements: number;
}

export interface AuditScore {
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  penalty: number;
  counts: { high: number; medium: number; low: number; total: number };
  byCategory: { accessibility: CategoryScore; ux: CategoryScore };
  headline: string;
}

export const SEVERITY_WEIGHT: Record<Severity, number> = {
  high: 10,
  medium: 5,
  low: 2
};

const MAX_IMPACT = 2.5;

/**
 * Each finding costs its severity weight, multiplied by how widely it appears
 * (log scale, capped), so one rule repeated across 40 elements does not bury
 * the rest of the report. Deterministic and unit-tested.
 */
export function impactFactor(elementCount: number): number {
  const count = Math.max(1, Math.round(elementCount || 1));
  return Math.min(1 + Math.log2(count), MAX_IMPACT);
}

export function gradeFor(score: number): AuditScore['grade'] {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 55) return 'D';
  return 'F';
}

export function headlineFor(score: number): string {
  if (score >= 90) return 'Strong: a few small fixes left';
  if (score >= 80) return 'Good: fix the high-priority items';
  if (score >= 70) return 'Workable: accessibility gaps a client would notice';
  if (score >= 55) return 'Weak: several blocking issues';
  return 'Failing: basic access is broken';
}

export function scoreAudit(findings: ScorableFinding[]): AuditScore {
  const byCategory = {
    accessibility: { penalty: 0, findings: 0, elements: 0 } as CategoryScore,
    ux: { penalty: 0, findings: 0, elements: 0 } as CategoryScore
  };
  const counts = { high: 0, medium: 0, low: 0, total: 0 };
  let penalty = 0;

  for (const finding of findings) {
    const weight = SEVERITY_WEIGHT[finding.severity] ?? SEVERITY_WEIGHT.low;
    const impact = impactFactor(finding.elementCount ?? 1);
    const cost = weight * impact;
    penalty += cost;
    counts[finding.severity] += 1;
    counts.total += 1;
    const bucket = byCategory[finding.category] ?? byCategory.ux;
    bucket.penalty += cost;
    bucket.findings += 1;
    bucket.elements += Math.max(1, finding.elementCount ?? 1);
  }

  const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  return {
    score,
    grade: gradeFor(score),
    penalty: Math.round(penalty * 10) / 10,
    counts,
    byCategory: {
      accessibility: {
        penalty: Math.round(byCategory.accessibility.penalty * 10) / 10,
        findings: byCategory.accessibility.findings,
        elements: byCategory.accessibility.elements
      },
      ux: {
        penalty: Math.round(byCategory.ux.penalty * 10) / 10,
        findings: byCategory.ux.findings,
        elements: byCategory.ux.elements
      }
    },
    headline: headlineFor(score)
  };
}
