import { getCiMetrics, parseCiMetrics } from '@/lib/ci-metrics';

const valid = {
  updatedAt: '2026-12-27T13:00:00.000Z',
  commit: 'abcdef1234567890',
  runUrl: 'https://github.com/moamen-altanahy/ux-audit-tool/actions/runs/1',
  tests: { web: 59, engine: 35, e2e: 26, total: 120 },
  coverage: { webLines: 88.7, engineLines: 84.1, webBranches: 70.2 },
  criteria: [
    { key: 'database-api', label: 'Real database and a real API', ok: true, evidence: '6 migrations' },
    { key: 'media', label: 'Explainer video and a case study', ok: true, evidence: 'case study page' }
  ],
  criteriaGreen: 2,
  allGreen: true
};

describe('ci metrics', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
    delete process.env.CI_METRICS_URL;
  });

  it('reads the published counts', () => {
    const parsed = parseCiMetrics(valid);
    expect(parsed).not.toBeNull();
    expect(parsed!.tests.total).toBe(120);
    expect(parsed!.coverage.webLines).toBe(88.7);
    expect(parsed!.criteria).toHaveLength(2);
    expect(parsed!.commit).toBe('abcdef1234567890');
  });

  it('refuses a file that carries no criteria instead of showing zero', () => {
    expect(parseCiMetrics({ ...valid, criteria: [] })).toBeNull();
    expect(parseCiMetrics({ ...valid, criteria: [{ key: 'x' }] })).toBeNull();
    expect(parseCiMetrics({ tests: valid.tests })).toBeNull();
    expect(parseCiMetrics(null)).toBeNull();
  });

  it('returns null when the file cannot be fetched', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, json: async () => valid }) as never;
    await expect(getCiMetrics()).resolves.toBeNull();

    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as never;
    await expect(getCiMetrics()).resolves.toBeNull();
  });

  it('fetches the configured url and parses it', async () => {
    process.env.CI_METRICS_URL = 'https://example.test/metrics.json';
    const spy = jest.fn().mockResolvedValue({ ok: true, json: async () => valid });
    global.fetch = spy as never;
    const parsed = await getCiMetrics();
    expect(spy).toHaveBeenCalledWith('https://example.test/metrics.json', expect.anything());
    expect(parsed!.allGreen).toBe(true);
  });
});
