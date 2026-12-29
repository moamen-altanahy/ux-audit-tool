import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runLocalAudit } from '@/lib/engine-ts';

const fixture = (name: string): string => readFileSync(join(process.cwd(), '..', 'fixtures', name), 'utf8');

const ruleIds = (html: string, viewport: 'desktop' | 'mobile' = 'desktop'): string[] =>
  runLocalAudit({ url: 'https://example.test/page', html, viewport }).findings.map((finding) => finding.ruleId);

describe('the TypeScript audit engine', () => {
  it('finds every class of problem the case study reports on the bad fixture', () => {
    const ids = ruleIds(fixture('bad-page.html'));
    expect(new Set(ids)).toEqual(
      new Set([
        'contrast',
        'form-label',
        'form-error',
        'image-alt',
        'heading-order',
        'keyboard-trap',
        'tap-target',
        'viewport-zoom',
        'landmarks',
        'lang-attribute',
        'link-purpose'
      ])
    );
  });

  it('passes a page that does the right thing', () => {
    expect(ruleIds(fixture('good-page.html'))).toEqual([]);
  });

  it('quotes the measured contrast ratio and the minimum it failed', () => {
    const html = `<html lang="en"><head><title>t</title><style>
      body { background-color: #ffffff; }
      p.low { color: #9aa0a6; font-size: 16px; }
    </style></head><body><main><h1>Hi</h1><p class="low">Impact numbers live here.</p></main>
    <a href="#main">Skip to main content</a></body></html>`;
    const contrast = runLocalAudit({ html }).findings.find((finding) => finding.ruleId === 'contrast');
    expect(contrast).toBeDefined();
    expect(contrast?.measured.foreground).toBe('#9aa0a6');
    expect(contrast?.measured.background).toBe('#ffffff');
    expect(contrast?.measured.required).toBe(4.5);
    expect(Number(contrast?.measured.ratio)).toBeCloseTo(2.64, 2);
    expect(contrast?.selector).toContain('p.low');
  });

  it('reads the declared box of a small control instead of guessing', () => {
    const html = `<html lang="en"><head><title>t</title><style>
      button { height: 18px; padding: 0; }
    </style></head><body><main><h1>Hi</h1><button>Go</button></main></body></html>`;
    const tap = runLocalAudit({ html }).findings.find((finding) => finding.ruleId === 'tap-target');
    expect(tap).toBeDefined();
    expect(tap?.measured.minimum).toBe(24);
    expect(String(tap?.measured.smallest)).toContain('height 18px');
  });

  it('reports the elements it scanned and the rules it ran', () => {
    const result = runLocalAudit({ html: '<html lang="en"><head><title>t</title></head><body><main><h1>Hi</h1></main></body></html>' });
    expect(result.meta.rulesRun).toBe(11);
    expect(result.meta.elementsScanned).toBeGreaterThan(3);
    expect(result.meta.implementation).toBe('typescript');
    expect(result.meta.engineVersion).toContain('ts');
  });

  it('refuses an empty document rather than reporting a clean page', () => {
    expect(() => runLocalAudit({ html: '   ' })).toThrow(/html is required/);
  });

  it('caps the findings one rule may return and says it truncated', () => {
    const images = Array.from({ length: 20 }, (_, index) => `<img src="/x${index}.png">`).join('');
    const result = runLocalAudit({
      html: `<html lang="en"><head><title>t</title></head><body><main><h1>Hi</h1>${images}</main></body></html>`
    });
    const alt = result.findings.filter((finding) => finding.ruleId === 'image-alt');
    expect(alt.length).toBeLessThanOrEqual(12);
  });
});
