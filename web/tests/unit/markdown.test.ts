import { auditToMarkdown } from '@/lib/markdown';
import type { AuditRecord } from '@/lib/types';

const audit: AuditRecord = {
  id: '5f0c0000-0000-4000-8000-000000000001',
  url: 'https://communityharvest.org/',
  finalUrl: 'https://communityharvest.org/',
  viewport: 'desktop',
  status: 'complete',
  score: 72,
  grade: 'C',
  headline: 'Workable: accessibility gaps a client would notice',
  findings: [
    {
      ruleId: 'link-purpose',
      title: 'Link text does not say where it goes',
      category: 'ux',
      severity: 'low',
      wcag: '2.4.4',
      summary: 'Repeated read more links read as a list.',
      fix: 'Make each link text describe its destination.',
      selector: 'body > ul > li > a',
      snippet: '<a href="/news/1">read more</a>',
      elementCount: 3,
      measured: { linkText: 'read more', occurrences: 3 }
    },
    {
      ruleId: 'contrast',
      title: 'Text contrast is below WCAG AA',
      category: 'accessibility',
      severity: 'high',
      wcag: '1.4.3',
      summary: 'Text is hard to read.',
      fix: 'Raise the ratio to 4.5:1.',
      docs: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',
      selector: 'body > div.site-nav > a',
      snippet: '<a href="/">Home</a>',
      elementCount: 4,
      measured: { ratio: 3.04, required: 4.5 }
    }
  ],
  counts: { high: 1, medium: 0, low: 1, total: 2 },
  engineMs: 93,
  fetchMs: 610,
  totalMs: 980,
  bytes: 24000,
  cacheHit: false,
  errorCode: null,
  errorMessage: null,
  elementsScanned: 42,
  rulesRun: 11,
  createdAt: '2026-12-27T12:00:00.000Z'
};

describe('markdown export', () => {
  const markdown = auditToMarkdown(audit);

  it('opens with the page and the score', () => {
    expect(markdown).toContain('# Accessibility and UX audit: https://communityharvest.org/');
    expect(markdown).toContain('72/100');
    expect(markdown).toContain('1 high');
  });

  it('orders findings by severity, not by storage order', () => {
    expect(markdown.indexOf('Text contrast is below WCAG AA')).toBeLessThan(
      markdown.indexOf('Link text does not say where it goes')
    );
  });

  it('carries the evidence and the fix for each finding', () => {
    expect(markdown).toContain('ratio=3.04');
    expect(markdown).toContain('`body > div.site-nav > a`');
    expect(markdown).toContain('**Fix.** Raise the ratio to 4.5:1.');
    expect(markdown).toContain('WCAG 1.4.3');
  });

  it('says so plainly when a page is clean', () => {
    const clean = auditToMarkdown({ ...audit, findings: [], counts: { high: 0, medium: 0, low: 0, total: 0 } });
    expect(clean).toContain('No findings: every rule passed on this page.');
  });
});
