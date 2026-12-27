import { gradeFor, headlineFor, impactFactor, scoreAudit, SEVERITY_WEIGHT } from '@/lib/scoring';

describe('scoring', () => {
  it('gives a clean page a perfect score', () => {
    const result = scoreAudit([]);
    expect(result.score).toBe(100);
    expect(result.grade).toBe('A');
    expect(result.counts.total).toBe(0);
    expect(result.penalty).toBe(0);
  });

  it('weights severities from high to low', () => {
    expect(SEVERITY_WEIGHT.high).toBeGreaterThan(SEVERITY_WEIGHT.medium);
    expect(SEVERITY_WEIGHT.medium).toBeGreaterThan(SEVERITY_WEIGHT.low);
  });

  it('grows the impact of a finding with the number of affected elements, up to a cap', () => {
    expect(impactFactor(1)).toBe(1);
    expect(impactFactor(2)).toBeCloseTo(2, 5);
    expect(impactFactor(4)).toBeCloseTo(2.5, 5);
    expect(impactFactor(1000)).toBe(2.5);
  });

  it('subtracts weighted penalties and never goes below zero', () => {
    const one = scoreAudit([
      { ruleId: 'contrast', category: 'accessibility', severity: 'high', elementCount: 1 }
    ]);
    expect(one.score).toBe(90);
    expect(one.grade).toBe('A');

    const many = scoreAudit(
      Array.from({ length: 20 }, (_, index) => ({
        ruleId: `rule-${index}`,
        category: 'accessibility' as const,
        severity: 'high' as const,
        elementCount: 10
      }))
    );
    expect(many.score).toBe(0);
    expect(many.grade).toBe('F');
  });

  it('splits penalties by category and counts severities', () => {
    const result = scoreAudit([
      { ruleId: 'contrast', category: 'accessibility', severity: 'high', elementCount: 1 },
      { ruleId: 'link-purpose', category: 'ux', severity: 'low', elementCount: 3 }
    ]);
    expect(result.byCategory.accessibility.findings).toBe(1);
    expect(result.byCategory.ux.findings).toBe(1);
    expect(result.byCategory.ux.elements).toBe(3);
    expect(result.counts).toEqual({ high: 1, medium: 0, low: 1, total: 2 });
  });

  it('maps scores to the grade bands', () => {
    expect(gradeFor(100)).toBe('A');
    expect(gradeFor(90)).toBe('A');
    expect(gradeFor(89)).toBe('B');
    expect(gradeFor(80)).toBe('B');
    expect(gradeFor(70)).toBe('C');
    expect(gradeFor(55)).toBe('D');
    expect(gradeFor(54)).toBe('F');
  });

  it('describes each band in one line', () => {
    expect(headlineFor(95)).toMatch(/Strong/);
    expect(headlineFor(85)).toMatch(/Good/);
    expect(headlineFor(72)).toMatch(/Workable/);
    expect(headlineFor(60)).toMatch(/Weak/);
    expect(headlineFor(20)).toMatch(/Failing/);
  });
});
