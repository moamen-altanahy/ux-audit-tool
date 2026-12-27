/**
 * The build's own numbers, read from the file CI publishes.
 *
 * The status page must never show a test count that a person typed: the metrics
 * job in CI writes metrics.json from the Jest, Surefire, JaCoCo and Playwright
 * reports of one run, publishes it to the `metrics` branch, and this module
 * reads that file. When it cannot be read the page says so instead of guessing.
 */
export type CiCriterion = {
  key: string;
  label: string;
  ok: boolean;
  evidence: string;
};

export type CiMetrics = {
  updatedAt: string;
  commit: string;
  runUrl: string | null;
  tests: { web: number; engine: number; e2e: number; total: number };
  coverage: { webLines: number; engineLines: number; webBranches: number };
  criteria: CiCriterion[];
  criteriaGreen: number;
  allGreen: boolean;
};

const DEFAULT_METRICS_URL =
  'https://raw.githubusercontent.com/moamen-altanahy/ux-audit-tool/metrics/metrics.json';

function metricsUrl(): string {
  return process.env.CI_METRICS_URL ?? DEFAULT_METRICS_URL;
}

function isCriterion(value: unknown): value is CiCriterion {
  if (!value || typeof value !== 'object') return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.key === 'string' &&
    typeof row.label === 'string' &&
    typeof row.ok === 'boolean' &&
    typeof row.evidence === 'string'
  );
}

/**
 * Turns the published JSON into the shape the page prints, or null when the
 * file is missing, malformed, or describes a run with no criteria.
 */
export function parseCiMetrics(payload: unknown): CiMetrics | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as Record<string, any>;
  const tests = raw.tests;
  const coverage = raw.coverage;
  const criteria = raw.criteria;
  if (!tests || !coverage || !Array.isArray(criteria)) return null;
  if (criteria.length === 0 || !criteria.every(isCriterion)) return null;
  if (typeof tests.total !== 'number' || typeof coverage.webLines !== 'number') return null;

  return {
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
    commit: typeof raw.commit === 'string' ? raw.commit : 'unknown',
    runUrl: typeof raw.runUrl === 'string' ? raw.runUrl : null,
    tests: {
      web: Number(tests.web ?? 0),
      engine: Number(tests.engine ?? 0),
      e2e: Number(tests.e2e ?? 0),
      total: Number(tests.total)
    },
    coverage: {
      webLines: Number(coverage.webLines),
      engineLines: Number(coverage.engineLines ?? 0),
      webBranches: Number(coverage.webBranches ?? 0)
    },
    criteria,
    criteriaGreen: Number(raw.criteriaGreen ?? criteria.filter((row) => row.ok).length),
    allGreen: raw.allGreen === true
  };
}

/**
 * Reads the published metrics file. Revalidated every five minutes, and any
 * failure is a null: the page falls back to saying the file is unreachable.
 */
export async function getCiMetrics(): Promise<CiMetrics | null> {
  try {
    const response = await fetch(metricsUrl(), {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5000)
    } as RequestInit);
    if (!response.ok) return null;
    return parseCiMetrics(await response.json());
  } catch {
    return null;
  }
}
