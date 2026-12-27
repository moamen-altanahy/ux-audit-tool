import { RULES, RULES_BY_ID, RULE_IDS, ruleFor } from '@/lib/rules';

describe('rule catalog', () => {
  it('has unique ids', () => {
    expect(new Set(RULE_IDS).size).toBe(RULES.length);
  });

  it('covers the finding classes of the Community Harvest review', () => {
    for (const id of [
      'contrast',
      'image-alt',
      'form-label',
      'heading-order',
      'tap-target',
      'form-error',
      'keyboard-trap'
    ]) {
      expect(RULES_BY_ID[id]).toBeDefined();
    }
  });

  it('gives every rule a fix, a summary and a category', () => {
    for (const rule of RULES) {
      expect(rule.title.length).toBeGreaterThan(8);
      expect(rule.summary.length).toBeGreaterThan(40);
      expect(rule.fix.length).toBeGreaterThan(40);
      expect(['accessibility', 'ux']).toContain(rule.category);
      expect(['high', 'medium', 'low']).toContain(rule.severity);
    }
  });

  it('points every accessibility rule at a WCAG reference', () => {
    for (const rule of RULES.filter((entry) => entry.category === 'accessibility')) {
      expect(rule.wcag).toMatch(/^\d+\.\d+\.\d+$/);
    }
  });

  it('resolves a rule by id and returns null for an unknown one', () => {
    expect(ruleFor('contrast')?.severity).toBe('high');
    expect(ruleFor('nope')).toBeNull();
  });
});
