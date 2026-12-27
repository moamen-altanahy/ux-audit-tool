import { GET as ciRoute } from '@/app/api/v1/ci/route';

const published = {
  updatedAt: '2026-12-27T13:00:00.000Z',
  commit: 'abcdef1234567890',
  runUrl: 'https://github.com/moamen-altanahy/ux-audit-tool/actions/runs/52117272281',
  tests: { web: 63, engine: 35, e2e: 26, total: 124 },
  coverage: { webLines: 88.7, engineLines: 84.1, webBranches: 70.2 },
  criteria: [{ key: 'tests', label: 'Tests', ok: true, evidence: '63 Jest' }],
  criteriaGreen: 1,
  allGreen: true
};

describe('ci route', () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('serves the published counts in the shape a status page reads', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => published }) as never;
    const response = await ciRoute(new Request('http://localhost/api/v1/ci'));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ci.tests.total).toBe(124);
    expect(body.ci.tests.unit).toBe(98);
    expect(body.ci.tests.e2e).toBe(26);
    expect(body.ci.runId).toBe('52117272281');
    expect(body.ci.coverage.lines).toBe(88.7);
  });

  it('answers 503 rather than an old number when the file is not published', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, json: async () => ({}) }) as never;
    const response = await ciRoute(new Request('http://localhost/api/v1/ci'));
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.code).toBe('CI_METRICS_UNAVAILABLE');
  });
});
