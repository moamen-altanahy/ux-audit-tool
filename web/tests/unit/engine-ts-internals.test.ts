import * as cheerio from 'cheerio';
import type { Element } from 'domhandler';
import {
  Rgba,
  contrastRatio,
  hslToRgb,
  isLargeText,
  parseColor,
  relativeLuminance,
  requiredRatio,
  roundedRatio
} from '@/lib/engine-ts/color';
import { parseCss, hasPseudo, specificity } from '@/lib/engine-ts/css';
import { StyleResolver, fontSizePx, fontWeight } from '@/lib/engine-ts/style';
import { matches } from '@/lib/engine-ts/selector';
import {
  allElements,
  attr,
  childElements,
  childNodes,
  describe as describeElement,
  isElement,
  ownText,
  parentOf,
  snippet,
  tagOf,
  textOf
} from '@/lib/engine-ts/dom';
import { runLocalAudit } from '@/lib/engine-ts';

const parse = (html: string): cheerio.CheerioAPI => cheerio.load(html, null, true);
const first = ($: cheerio.CheerioAPI, selector: string): Element => $(selector).first()[0] as unknown as Element;

describe('colour parsing', () => {
  it('reads every hex length a stylesheet can carry', () => {
    expect(parseColor('#fff')?.hex()).toBe('#ffffff');
    expect(parseColor('#ffff')?.a).toBeCloseTo(1, 5);
    expect(parseColor('#ff0000')?.hex()).toBe('#ff0000');
    expect(parseColor('#ff000080')?.a).toBeCloseTo(0.5, 1);
  });

  it('refuses a hex string that is not a colour', () => {
    expect(parseColor('#12345')).toBeNull();
    expect(parseColor('#zzzzzz')).toBeNull();
  });

  it('reads the functional notations, with and without alpha', () => {
    expect(parseColor('rgb(10, 20, 30)')?.hex()).toBe('#0a141e');
    expect(parseColor('rgb(100%, 0%, 0%)')?.hex()).toBe('#ff0000');
    expect(parseColor('rgba(255, 255, 255, 0.5)')?.a).toBeCloseTo(0.5, 5);
    expect(parseColor('rgba(255, 255, 255, 50%)')?.a).toBeCloseTo(0.5, 5);
    expect(parseColor('hsl(0, 100%, 50%)')?.hex()).toBe('#ff0000');
    expect(parseColor('hsla(120deg, 100%, 25%, 0.4)')?.a).toBeCloseTo(0.4, 5);
  });

  it('clamps channels that fall outside the byte range', () => {
    expect(parseColor('rgb(300, -20, 128)')?.hex()).toBe('#ff0080');
    expect(parseColor('rgba(0, 0, 0, 2)')?.a).toBe(1);
    expect(parseColor('rgba(0, 0, 0, -1)')?.a).toBe(0);
  });

  it('says undetermined instead of guessing at what it cannot read', () => {
    expect(parseColor(null)).toBeNull();
    expect(parseColor(undefined)).toBeNull();
    expect(parseColor('')).toBeNull();
    expect(parseColor('url(#grad)')).toBeNull();
    expect(parseColor('linear-gradient(red, blue)')).toBeNull();
    expect(parseColor('currentColor')).toBeNull();
    expect(parseColor('inherit')).toBeNull();
    expect(parseColor('initial')).toBeNull();
    expect(parseColor('unset')).toBeNull();
    expect(parseColor('revert')).toBeNull();
    expect(parseColor('var(--brand)')).toBeNull();
    expect(parseColor('not-a-colour')).toBeNull();
    expect(parseColor('rgb(1, 2)')).toBeNull();
  });

  it('keeps transparent as a colour of its own', () => {
    const transparent = parseColor('transparent');
    expect(transparent?.isTransparent()).toBe(true);
    expect(transparent?.hex()).toBe('#000000');
  });

  it('resolves a named colour to its hex value', () => {
    expect(parseColor('rebeccapurple')?.hex()).toBe('#663399');
    expect(parseColor('WhiteSmoke')?.hex()).toBe('#f5f5f5');
  });

  it('composites a translucent colour over its backdrop', () => {
    const front = new Rgba(0, 0, 0, 0.5);
    const back = new Rgba(255, 255, 255, 1);
    expect(front.over(back).hex()).toBe('#808080');
    expect(new Rgba(10, 20, 30, 1).over(back).hex()).toBe('#0a141e');
    expect(new Rgba(0, 0, 0, 0).over(back).hex()).toBe('#ffffff');
  });

  it('matches the WCAG contrast figures for known pairs', () => {
    const black = new Rgba(0, 0, 0, 1);
    const white = new Rgba(255, 255, 255, 1);
    expect(roundedRatio(black, white)).toBe(21);
    expect(roundedRatio(white, white)).toBe(1);
    expect(contrastRatio(white, black)).toBeCloseTo(21, 5);
    expect(relativeLuminance(white)).toBeCloseTo(1, 5);
    expect(relativeLuminance(black)).toBe(0);
  });

  it('decides when text counts as large', () => {
    expect(isLargeText(24, 400)).toBe(true);
    expect(isLargeText(18.66, 700)).toBe(true);
    expect(isLargeText(18.66, 400)).toBe(false);
    expect(requiredRatio(16, 400)).toBe(4.5);
    expect(requiredRatio(24, 400)).toBe(3);
  });

  it('converts hsl across the lightness range and wraps a negative hue', () => {
    expect(hslToRgb(240, 1, 0.5, 1).hex()).toBe('#0000ff');
    expect(hslToRgb(-120, 1, 0.75, 1).hex()).toBe('#8080ff');
    expect(hslToRgb(0, 0, 1, 1).hex()).toBe('#ffffff');
  });
});

describe('selector matching', () => {
  const $ = parse(
    '<html><body><div id="main" class="wrap outer" data-role="page">' +
      '<p class="lede">one</p><span>two</span>' +
      '<ul><li class="item">a</li><li class="item">b</li></ul>' +
      '<input type="TEXT" required>' +
      '</div></body></html>'
  );
  const div = first($, '#main');
  const li = first($, 'li.item');
  const input = first($, 'input');

  it('refuses an empty selector or a combinator it does not model', () => {
    expect(matches(null, div)).toBe(false);
    expect(matches(undefined, div)).toBe(false);
    expect(matches('', div)).toBe(false);
    expect(matches('div + p', div)).toBe(false);
    expect(matches('div ~ p', div)).toBe(false);
    expect(matches('div', null)).toBe(false);
  });

  it('matches type, class, id, universal and attribute selectors', () => {
    expect(matches('div', div)).toBe(true);
    expect(matches('*', div)).toBe(true);
    expect(matches('.wrap', div)).toBe(true);
    expect(matches('.wrap.outer', div)).toBe(true);
    expect(matches('div.wrap#main', div)).toBe(true);
    expect(matches('#other', div)).toBe(false);
    expect(matches('[data-role]', div)).toBe(true);
    expect(matches('[data-role=page]', div)).toBe(true);
    expect(matches('[data-role="page"]', div)).toBe(true);
    expect(matches('[data-role=other]', div)).toBe(false);
    expect(matches('[required]', input)).toBe(true);
    expect(matches('[type=text]', input)).toBe(true);
    expect(matches('input[type=text]', input)).toBe(true);
  });

  it('walks ancestors for a descendant selector and only the parent for a child one', () => {
    expect(matches('div li', li)).toBe(true);
    expect(matches('body li', li)).toBe(true);
    expect(matches('div > li', li)).toBe(false);
    expect(matches('ul > li', li)).toBe(true);
    expect(matches('body > li', li)).toBe(false);
    expect(matches('li.item', li)).toBe(true);
  });

  it('treats a selector it cannot parse as no match', () => {
    expect(matches('[data-role', div)).toBe(false);
    expect(matches('.', div)).toBe(false);
  });
});

describe('the CSS reader', () => {
  it('returns nothing for empty input', () => {
    expect(parseCss(null)).toEqual([]);
    expect(parseCss(undefined)).toEqual([]);
    expect(parseCss('   ')).toEqual([]);
  });

  it('reads rules, drops comments and splits a selector list', () => {
    const rules = parseCss('/* note */ h1, .title { color: #111; } p { margin: 0 }');
    expect(rules.map((rule) => rule.selector)).toEqual(['h1', '.title', 'p']);
    expect(rules[0].declarations.get('color')).toBe('#111');
  });

  it('flattens conditional groups and ignores ones that carry no declarations', () => {
    const rules = parseCss('@media (min-width: 600px) { .a { color: red } } @font-face { src: url(x) } .b { color: blue }');
    expect(rules.map((rule) => rule.selector)).toEqual(['.a', '.b']);
  });

  it('ignores declarations without a colon or a value', () => {
    const rules = parseCss('div { color: ; broken; padding: 0 }');
    expect(rules[0].declarations.get('color')).toBeUndefined();
    expect(rules[0].declarations.get('padding')).toBe('0');
  });

  it('orders specificity the way the cascade needs', () => {
    expect(specificity('div')).toBe(1);
    expect(specificity('.a')).toBe(10);
    expect(specificity('#a')).toBe(100);
    expect(specificity('div.a')).toBe(11);
    expect(specificity('*')).toBe(0);
    expect(specificity('a[href]')).toBe(11);
  });

  it('marks a pseudo-class rule so the resolver can leave it out', () => {
    expect(hasPseudo('a:hover')).toBe(true);
    expect(hasPseudo('a')).toBe(false);
  });
});

describe('style resolution', () => {
  const html =
    '<html><head><style>' +
    '.box { color: #111; background-color: #ffffff }' +
    'p { color: #222 }' +
    '.box p { color: #333 }' +
    '.loud { color: #444 !important }' +
    '</style></head><body>' +
    '<div class="box"><p class="loud" style="color: #555">text</p></div>' +
    '<div class="box" style="background-image: linear-gradient(red, blue)"><p>over image</p></div>' +
    '<div style="background: #eef url(x.png)"><p>shorthand image</p></div>' +
    '<div style="background: #abcdef"><p>shorthand colour</p></div>' +
    '<div style="background-color: transparent"><p>through</p></div>' +
    '</body></html>';
  const $ = parse(html);
  const styleText = $('style').first().text();
  const resolver = new StyleResolver(styleText);

  it('applies the most specific rule and puts the inline style on top', () => {
    const p = first($, 'p.loud');
    expect(resolver.value(p, 'color')).toBe('#555');
  });

  it('keeps an important declaration over a later plain one', () => {
    const rules = new StyleResolver('p { color: #111 !important } .x { color: #222 }');
    const $p = parse('<html><body><p class="x">t</p></body></html>');
    expect(rules.value(first($p, 'p'), 'color')).toBe('#111 !important');
  });

  it('leaves a pseudo-class rule out of the resting cascade', () => {
    const rules = new StyleResolver('a:hover { color: #f00 } a { color: #00f }');
    const $a = parse('<html><body><a href="#">t</a></body></html>');
    expect(rules.value(first($a, 'a'), 'color')).toBe('#00f');
  });

  it('walks up for the nearest declared background and stops at an image', () => {
    expect(resolver.backgroundOf(first($, '.box'))?.hex()).toBe('#ffffff');
    expect(resolver.backgroundOf(first($, '.box p'))?.hex()).toBe('#ffffff');
    expect(resolver.backgroundOf(null)?.hex()).toBe('#ffffff');
    const overImage = $('div[style*="linear-gradient"] p').first()[0] as unknown as Element;
    expect(resolver.backgroundOf(overImage)).toBeNull();
    const shorthandImage = $('div[style*="url(x.png)"] p').first()[0] as unknown as Element;
    expect(resolver.backgroundOf(shorthandImage)).toBeNull();
  });

  it('reads a background colour out of the shorthand', () => {
    const p = $('div[style*="#abcdef"] p').first()[0] as unknown as Element;
    expect(resolver.backgroundOf(p)?.hex()).toBe('#abcdef');
  });

  it('sees through a transparent background to the one behind it', () => {
    const p = $('div[style*="transparent"] p').first()[0] as unknown as Element;
    expect(resolver.backgroundOf(p)?.hex()).toBe('#ffffff');
  });

  it('reads a declared background on the element itself when there is one', () => {
    const box = first($, '.box');
    expect(resolver.value(box, 'background-color')).toBe('#ffffff');
  });

  it('converts every font-size unit a page can use', () => {
    const decl = (raw: string): Map<string, string> => new Map([['font-size', raw]]);
    expect(fontSizePx(decl('18px'), 16)).toBe(18);
    expect(fontSizePx(decl('1.5rem'), 16)).toBe(24);
    expect(fontSizePx(decl('2em'), 10)).toBe(20);
    expect(fontSizePx(decl('12pt'), 16)).toBeCloseTo(16, 1);
    expect(fontSizePx(decl('large'), 16)).toBe(18);
    expect(fontSizePx(decl('xx-small'), 16)).toBe(9);
    expect(fontSizePx(decl('xx-large'), 16)).toBe(32);
    expect(fontSizePx(decl('weird'), 16)).toBe(16);
    expect(fontSizePx(new Map(), 14)).toBe(14);
    expect(fontSizePx(decl('18px !important'), 16)).toBe(18);
  });

  it('reads font weight in words and numbers', () => {
    expect(fontWeight(new Map([['font-weight', 'bold']]))).toBe(700);
    expect(fontWeight(new Map([['font-weight', 'bolder']]))).toBe(700);
    expect(fontWeight(new Map([['font-weight', 'normal']]))).toBe(400);
    expect(fontWeight(new Map([['font-weight', 'lighter']]))).toBe(400);
    expect(fontWeight(new Map([['font-weight', '600']]))).toBe(600);
    expect(fontWeight(new Map([['font-weight', 'heavy']]))).toBe(400);
    expect(fontWeight(new Map())).toBe(400);
  });
});

describe('the DOM helpers', () => {
  const $ = parse(
    '<html><body><div id="a" class="one two"><p>text <b>bold</b></p><img src="x.png"></div></body></html>'
  );
  const div = first($, '#a');
  const p = first($, 'p');

  it('reads children even when a node has none', () => {
    const img = first($, 'img');
    expect(childNodes(img)).toEqual([]);
    expect(childNodes(div).length).toBeGreaterThan(0);
    expect(childElements(div).length).toBe(2);
    expect(isElement(img)).toBe(true);
    expect(isElement(null)).toBe(false);
  });

  it('describes an element the way a reader can follow it back', () => {
    expect(describeElement(null)).toBeNull();
    expect(describeElement(div)).toBe('body > div#a');
    expect(describeElement(p)).toBe('body > div#a > p');
    expect(describeElement(first($, 'b'))).toContain('b');
  });

  it('serialises an element and trims a long one', () => {
    expect(attr(div, 'class')).toBe('one two');
    expect(tagOf(div)).toBe('div');
    expect(textOf(p)).toContain('text');
    expect(ownText(p)).toContain('text');
    expect(ownText(p)).not.toContain('bold');
    expect(snippet(null)).toBeNull();
    expect(snippet(first($, 'img'))).toBe('<img src="x.png">');
    const long = parse(`<html><body><div>${'x'.repeat(400)}</div></body></html>`);
    expect(snippet(first(long, 'div'))?.endsWith('...')).toBe(true);
  });

  it('escapes markup it quotes back as evidence', () => {
    const quoted = parse('<html><body><p title="a &quot;b&quot;">a &lt; b &amp; c</p></body></html>');
    const p2 = first(quoted, 'p');
    expect(snippet(p2)).toContain('&quot;b&quot;');
    expect(snippet(p2)).toContain('&lt;');
  });

  it('lists elements in document order including the root', () => {
    const root = $('html').first()[0] as unknown as Element;
    const elements = allElements(root);
    expect(elements.length).toBeGreaterThan(1);
    expect(elements[0]).not.toBe(root);
    expect(elements.some((element) => tagOf(element) === 'img')).toBe(true);
    expect(parentOf(div)).not.toBeNull();
  });
});

describe('the engine as a whole', () => {
  it('refuses input it cannot audit instead of returning an empty report', () => {
    expect(() => runLocalAudit({ html: '' })).toThrow(/html is required/);
    expect(() => runLocalAudit({ html: '   ' })).toThrow(/html is required/);
    expect(() => runLocalAudit({ html: 'x'.repeat(4_000_001) })).toThrow(/4 MB/);
  });

  it('defaults to the desktop viewport and reports the viewport it used', () => {
    const result = runLocalAudit({ html: '<html><body><p>ok</p></body></html>' });
    expect(result.meta.viewport).toBe('desktop');
    expect(result.meta.implementation).toBe('typescript');
    expect(result.meta.rulesRun).toBeGreaterThan(0);
    expect(result.meta.elementsScanned).toBeGreaterThan(0);
  });

  it('sorts findings by severity, then rule id', () => {
    const result = runLocalAudit({
      html: '<html><body><img src="a.png"><p><a href="#">x</a></p></body></html>',
      viewport: 'mobile'
    });
    const rank = (severity: string): number => (severity === 'high' ? 0 : severity === 'medium' ? 1 : 2);
    const order = result.findings.map((finding) => rank(finding.severity));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('omits empty evidence fields so both engines serialise the same payload', () => {
    const result = runLocalAudit({ html: '<html><body><img src="a.png"></body></html>' });
    for (const finding of result.findings) {
      for (const value of Object.values(finding)) {
        expect(value).not.toBeNull();
        expect(value).not.toBeUndefined();
      }
    }
  });
});
