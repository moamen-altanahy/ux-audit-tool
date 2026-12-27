export type Severity = 'high' | 'medium' | 'low';
export type Category = 'accessibility' | 'ux';

export interface RuleDefinition {
  id: string;
  title: string;
  category: Category;
  severity: Severity;
  wcag: string | null;
  summary: string;
  fix: string;
  docs?: string;
}

/**
 * The rule catalog is the single source of human copy for findings. The audit
 * engine only detects; this catalog explains and prescribes the fix.
 */
export const RULES: RuleDefinition[] = [
  {
    id: 'contrast',
    title: 'Text contrast is below WCAG AA',
    category: 'accessibility',
    severity: 'high',
    wcag: '1.4.3',
    summary:
      'Text and its background do not reach the minimum contrast ratio, so the words are hard to read for anyone with low vision, and for most people in sunlight or on a cheap phone.',
    fix: 'Darken the text or lighten the background until the ratio is at least 4.5:1 for body text and 3:1 for text 24 px or larger (18.66 px when bold). Change the color pair, not the font size, to fix it.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html'
  },
  {
    id: 'image-alt',
    title: 'Images carry no useful alt text',
    category: 'accessibility',
    severity: 'high',
    wcag: '1.1.1',
    summary:
      'Images without alt text are announced as "image" or by their file name. A screen-reader user loses the picture entirely, and search engines lose the description too.',
    fix: 'Give every meaningful image alt text that states what it shows in one short sentence. Mark purely decorative images with alt="" so they are skipped instead of announced.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html'
  },
  {
    id: 'form-label',
    title: 'Form fields have no programmatic label',
    category: 'accessibility',
    severity: 'high',
    wcag: '3.3.2',
    summary:
      'A field with only a placeholder, or with a label that is not connected to it, is announced as an unnamed edit box. Placeholders also disappear as soon as the person types.',
    fix: 'Add a <label for="id"> for every field, or aria-label when a visible label is impossible. Keep the placeholder as a hint, never as the only label.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html'
  },
  {
    id: 'heading-order',
    title: 'Heading levels skip or the page has no h1',
    category: 'accessibility',
    severity: 'medium',
    wcag: '1.3.1',
    summary:
      'Screen-reader users navigate by heading level. A skipped level (h2 to h4) or a missing h1 makes the page structure read as a flat list of unrelated blocks.',
    fix: 'Use exactly one h1 for the page purpose, then h2 for sections and h3 for subsections, in order. Style with CSS classes rather than picking a level for its size.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html'
  },
  {
    id: 'tap-target',
    title: 'Tap targets are smaller than 24 by 24 px',
    category: 'accessibility',
    severity: 'medium',
    wcag: '2.5.8',
    summary:
      'Small clickable areas are hard to hit on a phone, and a mis-tap lands on the wrong link. This is measured from the declared CSS size and padding of each control.',
    fix: 'Give every link, button and input at least 24 by 24 CSS px of target area (44 by 44 is comfortable), using padding rather than a larger font.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html'
  },
  {
    id: 'form-error',
    title: 'Form errors are not announced or described',
    category: 'accessibility',
    severity: 'medium',
    wcag: '3.3.1',
    summary:
      'Forms with no error container, no live region and no described-by wiring leave a screen-reader user with no idea why a submission failed.',
    fix: 'On error, put a message next to the field, connect it with aria-describedby, set aria-invalid="true", and announce the summary in a role="alert" region.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/error-identification.html'
  },
  {
    id: 'keyboard-trap',
    title: 'Keyboard focus can get trapped or misordered',
    category: 'accessibility',
    severity: 'high',
    wcag: '2.1.2',
    summary:
      'Positive tabindex values, focusable elements hidden with aria-hidden, and dialogs that never say they are modal all break the tab order: a keyboard user lands in invisible places and cannot get out.',
    fix: 'Remove positive tabindex values, keep DOM order equal to visual order, take aria-hidden elements out of the tab order, and mark overlays role="dialog" aria-modal="true" with focus moved in and returned on close.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/no-keyboard-trap.html'
  },
  {
    id: 'viewport-zoom',
    title: 'Pinch zoom is blocked on phones',
    category: 'accessibility',
    severity: 'medium',
    wcag: '1.4.4',
    summary:
      'A viewport that sets user-scalable=no or a maximum-scale below 5 stops people from zooming in, which is the first thing anyone with low vision does on a phone.',
    fix: 'Use <meta name="viewport" content="width=device-width, initial-scale=1"> and leave zoom enabled: no user-scalable=no, no maximum-scale below 5.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html'
  },
  {
    id: 'link-purpose',
    title: 'Link text does not say where it goes',
    category: 'ux',
    severity: 'low',
    wcag: '2.4.4',
    summary:
      'Repeated "read more", "click here" and bare "learn more" links read as an undifferentiated list out of context, for a screen reader and for anyone scanning.',
    fix: 'Make each link text describe its destination, for example "Read the 2026 harvest report". If the design needs short text, add a screen-reader-only span or an aria-label with the full purpose.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html'
  },
  {
    id: 'lang-attribute',
    title: 'The page does not declare its language',
    category: 'accessibility',
    severity: 'low',
    wcag: '3.1.1',
    summary:
      'Without a lang attribute the browser guesses the pronunciation, and a screen reader can read the whole page in the wrong voice or the wrong language rules.',
    fix: 'Set <html lang="en"> (or the real language). Mark inline passages in another language with their own lang attribute.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html'
  },
  {
    id: 'landmarks',
    title: 'No main landmark or skip link',
    category: 'ux',
    severity: 'low',
    wcag: '2.4.1',
    summary:
      'Without a <main> landmark or a skip link, a keyboard or screen-reader user walks the whole navigation again on every page before reaching the content.',
    fix: 'Wrap the page content in <main id="main"> and add a "Skip to content" link as the first focusable element, visible on focus.',
    docs: 'https://www.w3.org/WAI/WCAG22/Understanding/bypass-blocks.html'
  }
];

export const RULES_BY_ID: Record<string, RuleDefinition> = Object.fromEntries(
  RULES.map((rule) => [rule.id, rule])
);

export function ruleFor(id: string): RuleDefinition | null {
  return RULES_BY_ID[id] ?? null;
}

export const RULE_IDS = RULES.map((rule) => rule.id);
