/**
 * The rule set, ported one-to-one from the Spring Boot engine so that the two
 * implementations produce the same findings, with the same evidence, on the same
 * page. The wording of a finding's title and its fix lives in the web catalog
 * (lib/rules.ts); these rules only detect and measure.
 */
import { AuditContext, FindingBuilder, type EngineFinding } from './context';
import { parseColor, requiredRatio, roundedRatio, Rgba } from './color';
import { fontSizePx, fontWeight, type Declarations } from './style';
import { attr, hasAttr, tagOf, type El } from './dom';

export interface Rule {
  id: string;
  category: 'accessibility' | 'ux';
  severity: 'high' | 'medium' | 'low';
  wcag: string | null;
  evaluate(context: AuditContext): EngineFinding[];
}

const builder = (rule: Rule): FindingBuilder =>
  new FindingBuilder(rule.id, rule.category, rule.severity, rule.wcag);

const unique = <T,>(values: T[]): T[] => Array.from(new Set(values));

const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'head', 'title', 'meta', 'link', 'template']);

export const contrastRule: Rule = {
  id: 'contrast',
  category: 'accessibility',
  severity: 'high',
  wcag: '1.4.3',
  evaluate(context) {
    interface Group {
      foreground: Rgba;
      background: Rgba;
      required: number;
      fontSize: number;
      weight: number;
      count: number;
      worstRatio: number;
      firstSelector: string | null;
      firstSnippet: string | null;
      sampleText: string;
      selectors: string[];
    }
    const groups = new Map<string, Group>();

    const textColor = (element: El): Rgba => {
      let current: El | null = element;
      while (current) {
        const declared = context.styles.value(current, 'color');
        if (declared !== undefined) {
          const parsed = parseColor(declared);
          if (parsed) return parsed;
        }
        current = current.parent && (current.parent as El).name ? (current.parent as El) : null;
      }
      return new Rgba(0, 0, 0, 1);
    };

    const isHidden = (element: El): boolean => {
      if (attr(element, 'aria-hidden').toLowerCase() === 'true') return true;
      const display = context.styles.value(element, 'display');
      if (display && display.toLowerCase().startsWith('none')) return true;
      const visibility = context.styles.value(element, 'visibility');
      return !!visibility && visibility.toLowerCase().startsWith('hidden');
    };

    for (const element of context.elements) {
      if (SKIP_TAGS.has(tagOf(element))) continue;
      if (isHidden(element)) continue;
      const text = context.ownText(element);
      if (text.trim().length < 2) continue;

      const style = context.styles.resolve(element);
      const declaredForeground = textColor(element);
      const background = context.styles.backgroundOf(element);
      if (!declaredForeground || !background) continue;

      const foreground = declaredForeground.a < 0.999 ? declaredForeground.over(background) : declaredForeground;
      const size = fontSizePx(style, 16);
      const weight = fontWeight(style);
      const required = requiredRatio(size, weight);
      const ratio = roundedRatio(foreground, background);
      if (ratio >= required) continue;

      const key = `${foreground.hex()}|${background.hex()}|${required}`;
      let group = groups.get(key);
      if (!group) {
        group = {
          foreground,
          background,
          required,
          fontSize: size,
          weight,
          count: 0,
          worstRatio: Number.MAX_VALUE,
          firstSelector: null,
          firstSnippet: null,
          sampleText: '',
          selectors: []
        };
        groups.set(key, group);
      }
      group.count += 1;
      if (group.firstSelector === null) {
        group.firstSelector = context.describe(element);
        group.firstSnippet = context.snippet(element);
        group.sampleText = text.length > 60 ? `${text.slice(0, 57)}...` : text;
      }
      if (ratio < group.worstRatio) group.worstRatio = ratio;
      if (group.selectors.length < 5) {
        const selector = context.describe(element);
        if (selector) group.selectors.push(selector);
      }
    }

    return Array.from(groups.values()).map((group) =>
      builder(contrastRule)
        .selector(group.firstSelector)
        .snippet(group.firstSnippet)
        .elementCount(group.count)
        .measured('ratio', group.worstRatio)
        .measured('required', group.required)
        .measured('foreground', group.foreground.hex())
        .measured('background', group.background.hex())
        .measured('fontSize', Math.round(group.fontSize * 10) / 10)
        .measured('fontWeight', group.weight)
        .measured('sample', group.sampleText)
        .measured('selectors', group.selectors)
        .message(
          `${group.count} text element(s) measure ${group.worstRatio.toFixed(2)}:1 against their background, below the ${group.required.toFixed(1)}:1 minimum for this text size.`
        )
        .build()
    );
  }
};

export const formErrorRule: Rule = {
  id: 'form-error',
  category: 'accessibility',
  severity: 'medium',
  wcag: '3.3.1',
  evaluate(context) {
    const withoutWiring: string[] = [];
    const selectors: string[] = [];
    let firstSnippet: string | null = null;

    for (const form of context.select('form')) {
      if (context.selectWithin(form, 'input, select, textarea').length === 0) continue;
      const wired =
        context.selectWithin(
          form,
          '[role=alert], [aria-live], [aria-invalid=true], .error, .error-message, .field-error, .form-error'
        ).length > 0;
      const described =
        context.selectWithin(form, 'input[aria-describedby], select[aria-describedby], textarea[aria-describedby]')
          .length > 0;
      if (wired || described) continue;
      const selector = context.describe(form);
      if (selector) withoutWiring.push(selector);
      if (selectors.length < 5 && selector) selectors.push(selector);
      if (firstSnippet === null) firstSnippet = context.snippet(form);
    }

    if (withoutWiring.length === 0) return [];
    return [
      builder(formErrorRule)
        .selector(withoutWiring[0])
        .snippet(firstSnippet)
        .elementCount(withoutWiring.length)
        .measured('forms', withoutWiring.length)
        .measured('selectors', selectors)
        .message(
          `${withoutWiring.length} form(s) have no alert region, no aria-invalid and no described-by wiring, so a failed submit is silent to a screen reader.`
        )
        .build()
    ];
  }
};

const SKIP_INPUT_TYPES = new Set(['hidden', 'submit', 'button', 'reset', 'image']);

export const formLabelRule: Rule = {
  id: 'form-label',
  category: 'accessibility',
  severity: 'high',
  wcag: '3.3.2',
  evaluate(context) {
    const unlabelled: El[] = [];
    let placeholderOnly = 0;

    const hasLabel = (field: El): boolean => {
      if (attr(field, 'aria-label').trim().length > 0) return true;
      const labelledBy = attr(field, 'aria-labelledby').trim();
      if (labelledBy.length > 0 && context.select(`#${labelledBy.split(/\s+/)[0]}`).length > 0) return true;
      if (attr(field, 'title').trim().length > 0) return true;
      const id = attr(field, 'id');
      if (id.length > 0) {
        for (const label of context.select(`label[for=${id}]`)) {
          if (context.text(label).trim().length > 0) return true;
        }
      }
      let parent = field.parent && (field.parent as El).name ? (field.parent as El) : null;
      let guard = 0;
      while (parent && guard < 3) {
        if (tagOf(parent) === 'label' && context.text(parent).trim().length > 0) return true;
        parent = parent.parent && (parent.parent as El).name ? (parent.parent as El) : null;
        guard += 1;
      }
      return false;
    };

    for (const field of context.select('input, select, textarea')) {
      const type = attr(field, 'type').toLowerCase();
      if (tagOf(field) === 'input' && SKIP_INPUT_TYPES.has(type)) continue;
      if (hasLabel(field)) continue;
      unlabelled.push(field);
      if (attr(field, 'placeholder').trim().length > 0) placeholderOnly += 1;
    }

    if (unlabelled.length === 0) return [];
    const selectors = unlabelled
      .slice(0, 5)
      .map((field) => context.describe(field))
      .filter((value): value is string => value !== null);
    return [
      builder(formLabelRule)
        .selector(context.describe(unlabelled[0]))
        .snippet(context.snippet(unlabelled[0]))
        .elementCount(unlabelled.length)
        .measured('fields', unlabelled.length)
        .measured('placeholderOnly', placeholderOnly)
        .measured('selectors', selectors)
        .message(
          `${unlabelled.length} form field(s) have no accessible name${
            placeholderOnly > 0 ? `, ${placeholderOnly} of them rely on a placeholder alone` : ''
          }.`
        )
        .build()
    ];
  }
};

export const headingOrderRule: Rule = {
  id: 'heading-order',
  category: 'accessibility',
  severity: 'medium',
  wcag: '1.3.1',
  evaluate(context) {
    const headings = context.select('h1, h2, h3, h4, h5, h6');
    const findings: EngineFinding[] = [];
    if (headings.length === 0) return findings;

    const h1Count = headings.filter((heading) => tagOf(heading) === 'h1').length;
    if (h1Count === 0) {
      findings.push(
        builder(headingOrderRule)
          .selector(context.describe(headings[0]))
          .snippet(context.snippet(headings[0]))
          .elementCount(headings.length)
          .measured('h1', 0)
          .measured('headings', headings.length)
          .message(`The page has ${headings.length} headings and no h1, so it never states its own subject.`)
          .build()
      );
    } else if (h1Count > 1) {
      findings.push(
        builder(headingOrderRule)
          .selector(context.describe(headings[0]))
          .snippet(context.snippet(headings[0]))
          .elementCount(h1Count)
          .measured('h1', h1Count)
          .message(`${h1Count} h1 elements compete for the same page subject.`)
          .build()
      );
    }

    let previous = 0;
    let skips = 0;
    let firstSkipSelector: string | null = null;
    let firstSkipSnippet: string | null = null;
    const examples: string[] = [];
    for (const heading of headings) {
      const level = Number.parseInt(tagOf(heading).slice(1), 10);
      if (previous > 0 && level > previous + 1) {
        skips += 1;
        if (firstSkipSelector === null) {
          firstSkipSelector = context.describe(heading);
          firstSkipSnippet = context.snippet(heading);
        }
        if (examples.length < 5) {
          examples.push(`h${previous} to h${level} at ${context.describe(heading)}`);
        }
      }
      previous = level;
    }
    if (skips > 0) {
      findings.push(
        builder(headingOrderRule)
          .selector(firstSkipSelector)
          .snippet(firstSkipSnippet)
          .elementCount(skips)
          .measured('skips', skips)
          .measured('examples', examples)
          .message(`${skips} heading level(s) jump past a level, so the outline reads with gaps.`)
          .build()
      );
    }
    return findings;
  }
};

const looksLikeFilename = (alt: string): boolean => {
  const value = alt.toLowerCase();
  if (/\.(jpe?g|png|gif|webp|svg|avif|bmp)$/.test(value)) return true;
  if (/^(img|image|dsc|photo|screenshot)[-_ ]?\d+.*/.test(value)) return true;
  return value.includes('_') && value.split('_').length > 2 && !value.includes(' ');
};

export const imageAltRule: Rule = {
  id: 'image-alt',
  category: 'accessibility',
  severity: 'high',
  wcag: '1.1.1',
  evaluate(context) {
    const missing: El[] = [];
    const emptyOnContent: El[] = [];
    const filenames: El[] = [];

    for (const image of context.select('img')) {
      if (attr(image, 'aria-hidden').toLowerCase() === 'true') continue;
      const role = attr(image, 'role').toLowerCase();
      const decorativeRole = role === 'presentation' || role === 'none';
      if (!hasAttr(image, 'alt')) {
        missing.push(image);
        continue;
      }
      const alt = attr(image, 'alt').trim();
      if (alt.length === 0) {
        if (!decorativeRole) emptyOnContent.push(image);
        continue;
      }
      if (looksLikeFilename(alt)) filenames.push(image);
    }

    const build = (images: El[], why: string, kind: string): EngineFinding =>
      builder(imageAltRule)
        .selector(context.describe(images[0]))
        .snippet(context.snippet(images[0]))
        .elementCount(images.length)
        .measured('images', images.length)
        .measured('kind', kind)
        .measured(
          'selectors',
          images
            .slice(0, 5)
            .map((image) => context.describe(image))
            .filter((value): value is string => value !== null)
        )
        .message(`${images.length} image(s): ${why}.`)
        .build();

    const findings: EngineFinding[] = [];
    if (missing.length > 0) findings.push(build(missing, 'The alt attribute is missing entirely', 'missing'));
    if (emptyOnContent.length > 0) findings.push(build(emptyOnContent, 'alt is empty on an image that carries content', 'empty'));
    if (filenames.length > 0) findings.push(build(filenames, 'alt repeats the file name instead of describing the image', 'filename'));
    return findings;
  }
};

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex], [contenteditable=true]';

export const keyboardTrapRule: Rule = {
  id: 'keyboard-trap',
  category: 'accessibility',
  severity: 'high',
  wcag: '2.1.2',
  evaluate(context) {
    const findings: EngineFinding[] = [];

    const positiveTabindex: string[] = [];
    for (const element of context.select('[tabindex]')) {
      const raw = attr(element, 'tabindex').trim();
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        positiveTabindex.push(`${context.describe(element)} (tabindex=${raw})`);
      }
    }
    if (positiveTabindex.length > 0) {
      findings.push(
        builder(keyboardTrapRule)
          .selector(positiveTabindex[0])
          .elementCount(positiveTabindex.length)
          .measured('elements', positiveTabindex.length)
          .measured('examples', positiveTabindex.slice(0, 5))
          .message('Positive tabindex values force a custom tab order that almost never matches the visual one.')
          .build()
      );
    }

    const hiddenButFocusable: string[] = [];
    for (const hidden of context.select('[aria-hidden=true]')) {
      for (const focusable of context.selectWithin(hidden, FOCUSABLE)) {
        if (hiddenButFocusable.length < 20) {
          const selector = context.describe(focusable);
          if (selector) hiddenButFocusable.push(selector);
        }
      }
    }
    if (hiddenButFocusable.length > 0) {
      findings.push(
        builder(keyboardTrapRule)
          .selector(hiddenButFocusable[0])
          .elementCount(hiddenButFocusable.length)
          .measured('elements', hiddenButFocusable.length)
          .measured('examples', hiddenButFocusable.slice(0, 5))
          .message(
            'Focusable elements sit inside an aria-hidden region, so the keyboard goes where the screen reader says nothing.'
          )
          .build()
      );
    }

    const nonModalDialogs: string[] = [];
    for (const dialog of context.select('[role=dialog], [role=alertdialog], dialog')) {
      if (attr(dialog, 'aria-modal').toLowerCase() !== 'true') {
        const selector = context.describe(dialog);
        if (selector) nonModalDialogs.push(selector);
      }
    }
    if (nonModalDialogs.length > 0) {
      findings.push(
        builder(keyboardTrapRule)
          .selector(nonModalDialogs[0])
          .elementCount(nonModalDialogs.length)
          .measured('dialogs', nonModalDialogs.length)
          .measured('examples', nonModalDialogs.slice(0, 5))
          .message('Dialogs without aria-modal leave the rest of the page in the tab order.')
          .build()
      );
    }

    const autofocus = context.select('[autofocus]');
    if (autofocus.length > 1) {
      findings.push(
        builder(keyboardTrapRule)
          .selector(context.describe(autofocus[0]))
          .elementCount(autofocus.length)
          .measured('autofocus', autofocus.length)
          .message('More than one element asks for autofocus, so the landing point is unpredictable.')
          .build()
      );
    }

    const removesOutline = context
      .select('style')
      .map((style) => (style.children ?? []).map((child) => ('data' in child ? String(child.data) : '')).join(''))
      .some((css) => {
        const compact = css.replace(/\s+/g, ' ').toLowerCase();
        const removed =
          compact.includes('outline: none') ||
          compact.includes('outline:none') ||
          compact.includes('outline: 0') ||
          compact.includes('outline:0');
        return removed && !compact.includes(':focus-visible');
      });
    if (removesOutline) {
      findings.push(
        builder(keyboardTrapRule)
          .selector('style')
          .measured('outlineRemoved', true)
          .measured('focusVisibleAlternative', false)
          .message('The stylesheet removes the focus outline without providing a visible replacement.')
          .build()
      );
    }
    return findings;
  }
};

export const landmarksRule: Rule = {
  id: 'landmarks',
  category: 'ux',
  severity: 'low',
  wcag: '2.4.1',
  evaluate(context) {
    const hasMain = context.has('main') || context.has('[role=main]');
    const hasSkipLink = context
      .select('a[href^=#]')
      .some((link) => {
        const text = context.text(link).toLowerCase();
        return text.includes('skip') || text.includes('jump to');
      });
    if (hasMain && hasSkipLink) return [];
    return [
      builder(landmarksRule)
        .selector(hasMain ? 'body > a[href^=#]' : 'body')
        .measured('mainLandmark', hasMain)
        .measured('skipLink', hasSkipLink)
        .message(`${hasMain ? '' : 'No main landmark. '}${hasSkipLink ? '' : 'No skip link before the navigation.'}`)
        .build()
    ];
  }
};

export const langRule: Rule = {
  id: 'lang-attribute',
  category: 'accessibility',
  severity: 'low',
  wcag: '3.1.1',
  evaluate(context) {
    const html = context.selectFirst('html');
    if (!html) return [];
    const lang = attr(html, 'lang').trim();
    if (lang.length > 0) return [];
    const compact = context.snippet(html) ?? '';
    const snippet = compact.length > 160 ? `${compact.slice(0, 157)}...` : compact;
    return [
      builder(langRule)
        .selector('html')
        .snippet(snippet)
        .measured('lang', 'missing')
        .message('The html element has no lang attribute, so the reading voice is a guess.')
        .build()
    ];
  }
};

const GENERIC_LINK_TEXT = new Set([
  'read more',
  'more',
  'click here',
  'here',
  'learn more',
  'details',
  'see more',
  'read',
  'continue',
  'link',
  'this link',
  'go'
]);

export const linkPurposeRule: Rule = {
  id: 'link-purpose',
  category: 'ux',
  severity: 'low',
  wcag: '2.4.4',
  evaluate(context) {
    const byText = new Map<string, El[]>();
    const nameless: El[] = [];

    for (const link of context.select('a[href]')) {
      const label = context
        .text(link)
        .trim()
        .toLowerCase()
        .replace(/[.…]+$/, '')
        .trim();
      const hasAccessibleName =
        label.length > 0 ||
        attr(link, 'aria-label').trim().length > 0 ||
        attr(link, 'title').trim().length > 0 ||
        context.selectWithin(link, 'img[alt]').length > 0;
      if (!hasAccessibleName) {
        nameless.push(link);
        continue;
      }
      if (GENERIC_LINK_TEXT.has(label)) {
        const list = byText.get(label) ?? [];
        list.push(link);
        byText.set(label, list);
      }
    }

    const findings: EngineFinding[] = [];
    for (const [text, links] of byText) {
      if (links.length < 2) continue;
      findings.push(
        builder(linkPurposeRule)
          .selector(context.describe(links[0]))
          .snippet(context.snippet(links[0]))
          .elementCount(links.length)
          .measured('linkText', text)
          .measured('occurrences', links.length)
          .measured(
            'selectors',
            links
              .slice(0, 5)
              .map((link) => context.describe(link))
              .filter((value): value is string => value !== null)
          )
          .message(`${links.length} links read "${text}" and say nothing about where each one goes.`)
          .build()
      );
    }
    if (nameless.length > 0) {
      findings.push(
        builder(linkPurposeRule)
          .selector(context.describe(nameless[0]))
          .snippet(context.snippet(nameless[0]))
          .elementCount(nameless.length)
          .measured('links', nameless.length)
          .message(`${nameless.length} link(s) have no accessible name at all.`)
          .build()
      );
    }
    return findings;
  }
};

const MIN_TAP_TARGET = 24;
const TEXT_FLOW_TAGS = new Set(['p', 'li', 'td', 'span', 'div', 'blockquote', 'figcaption']);

const px = (token: string): number => {
  const value = token.replace('!important', '').trim();
  if (value.endsWith('px')) return Number.parseFloat(value.slice(0, -2));
  if (value.endsWith('rem')) return Number.parseFloat(value.slice(0, -3)) * 16;
  if (value === '0') return 0;
  throw new Error(`not a pixel value: ${value}`);
};

const pxOrZero = (token: string | undefined): number => {
  if (token === undefined) return 0;
  try {
    return px(token);
  } catch {
    return 0;
  }
};

const paddingSum = (style: Declarations, vertical: boolean): number => {
  const shorthand = style.get('padding');
  if (shorthand !== undefined) {
    const parts = shorthand.replace('!important', '').trim().split(/\s+/);
    try {
      switch (parts.length) {
        case 1:
          return 2 * px(parts[0]);
        case 2:
          return 2 * px(vertical ? parts[0] : parts[1]);
        case 3:
          return vertical ? px(parts[0]) + px(parts[2]) : 2 * px(parts[1]);
        default:
          return vertical ? px(parts[0]) + px(parts[2]) : px(parts[1]) + px(parts[3]);
      }
    } catch {
      return 0;
    }
  }
  let total = 0;
  total += pxOrZero(style.get(vertical ? 'padding-top' : 'padding-left'));
  total += pxOrZero(style.get(vertical ? 'padding-bottom' : 'padding-right'));
  return total;
};

const borderSum = (style: Declarations, vertical: boolean): number => {
  const shorthand = style.get('border');
  let width = 0;
  if (shorthand !== undefined) {
    for (const token of shorthand.split(/\s+/)) {
      if (token.endsWith('px')) {
        width = pxOrZero(token);
        break;
      }
    }
  }
  const total =
    pxOrZero(style.get(vertical ? 'border-top-width' : 'border-left-width')) +
    pxOrZero(style.get(vertical ? 'border-bottom-width' : 'border-right-width'));
  return total + width * 2;
};

const declaredSize = (style: Declarations, property: string, size: number, vertical: boolean): number => {
  const raw = style.get(property);
  let base = 0;
  if (raw !== undefined) {
    const value = raw.replace('!important', '').trim().toLowerCase();
    if (value.endsWith('px')) {
      const parsed = Number.parseFloat(value.slice(0, -2));
      base = Number.isNaN(parsed) ? 0 : parsed;
    } else if (value.endsWith('rem')) {
      const parsed = Number.parseFloat(value.slice(0, -3));
      base = Number.isNaN(parsed) ? 0 : parsed * 16;
    }
  }
  const padding = paddingSum(style, vertical);
  const border = borderSum(style, vertical);
  if (base > 0) return base + padding + border;
  if (!vertical) return 0;
  const lineHeight = style.get('line-height');
  let line = size * 1.4;
  if (lineHeight !== undefined && lineHeight.endsWith('px')) {
    const parsed = Number.parseFloat(lineHeight.replace('px', '').trim());
    line = Number.isNaN(parsed) ? size * 1.4 : parsed;
  }
  return line + padding + border;
};

export const tapTargetRule: Rule = {
  id: 'tap-target',
  category: 'accessibility',
  severity: 'medium',
  wcag: '2.5.8',
  evaluate(context) {
    const small: string[] = [];
    let smallest = Number.MAX_VALUE;
    let firstSelector: string | null = null;
    let firstSnippet: string | null = null;
    let smallestDetail: string | null = null;

    const isInlineTextLink = (link: El, style: Declarations): boolean => {
      const display = (style.get('display') ?? 'inline').toLowerCase();
      if (['block', 'flex', 'grid', 'inline-block'].some((value) => display.includes(value))) return false;
      const parent = link.parent && (link.parent as El).name ? (link.parent as El) : null;
      if (!parent) return false;
      if (!TEXT_FLOW_TAGS.has(tagOf(parent))) return false;
      return context.text(parent).length > context.text(link).length;
    };

    for (const control of context.select(
      'a[href], button, select, [role=button], [role=link], input[type=submit], input[type=button], input[type=checkbox], input[type=radio]'
    )) {
      const style = context.styles.resolve(control);
      if ((style.get('display') ?? '').toLowerCase() === 'none') continue;
      if (tagOf(control) === 'a' && isInlineTextLink(control, style)) continue;

      const size = fontSizePx(style, 16);
      const height = declaredSize(style, 'height', size, true);
      const width = declaredSize(style, 'width', size, false);

      let measuredValue = Number.MAX_VALUE;
      let dimension: string | null = null;
      if (height > 0 && height < MIN_TAP_TARGET) {
        measuredValue = height;
        dimension = 'height';
      }
      if (width > 0 && width < MIN_TAP_TARGET && width < measuredValue) {
        measuredValue = width;
        dimension = 'width';
      }
      if (dimension === null) continue;

      const selector = context.describe(control);
      if (selector) small.push(selector);
      if (firstSelector === null) {
        firstSelector = selector;
        firstSnippet = context.snippet(control);
      }
      if (measuredValue < smallest) {
        smallest = measuredValue;
        smallestDetail = `${dimension} ${Math.round(measuredValue)}px on ${selector}`;
      }
    }

    if (small.length === 0) return [];
    return [
      builder(tapTargetRule)
        .selector(firstSelector)
        .snippet(firstSnippet)
        .elementCount(small.length)
        .measured('smallest', smallestDetail)
        .measured('minimum', MIN_TAP_TARGET)
        .measured('controls', small.length)
        .measured('selectors', small.slice(0, 5))
        .message(`${small.length} control(s) declare a box smaller than 24 by 24 CSS px.`)
        .build()
    ];
  }
};

export const viewportZoomRule: Rule = {
  id: 'viewport-zoom',
  category: 'accessibility',
  severity: 'medium',
  wcag: '1.4.4',
  evaluate(context) {
    const viewport = context.selectFirst('meta[name=viewport]');
    if (!viewport) {
      return [
        builder(viewportZoomRule)
          .selector('head > meta[name=viewport]')
          .measured('viewport', 'missing')
          .message('No viewport meta tag, so the page has no mobile layout to zoom into.')
          .build()
      ];
    }
    const content = attr(viewport, 'content');
    const compact = content.toLowerCase();
    const userScalableNo = compact.replace(/\s+/g, '').includes('user-scalable=no');
    let maximumScale: number | null = null;
    for (const part of compact.split(',')) {
      const token = part.trim();
      if (token.startsWith('maximum-scale')) {
        const parsed = Number.parseFloat(token.split('=')[1]?.trim() ?? '');
        maximumScale = Number.isNaN(parsed) ? null : parsed;
      }
    }
    const scaleCapped = maximumScale !== null && maximumScale < 5;
    if (!userScalableNo && !scaleCapped) return [];
    return [
      builder(viewportZoomRule)
        .selector('head > meta[name=viewport]')
        .snippet(context.snippet(viewport))
        .measured('content', content)
        .measured('userScalableDisabled', userScalableNo)
        .measured('maximumScale', maximumScale)
        .message(
          userScalableNo
            ? 'The viewport sets user-scalable=no, which blocks pinch zoom.'
            : `maximum-scale caps zoom at ${maximumScale}x.`
        )
        .build()
    ];
  }
};

export const RULES: Rule[] = [
  contrastRule,
  formErrorRule,
  formLabelRule,
  headingOrderRule,
  imageAltRule,
  keyboardTrapRule,
  landmarksRule,
  langRule,
  linkPurposeRule,
  tapTargetRule,
  viewportZoomRule
];

export { unique };
