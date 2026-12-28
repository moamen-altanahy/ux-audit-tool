/**
 * Declared-style resolution, ported from the Spring Boot engine: matching
 * stylesheet rules ordered by specificity and source order, then the inline
 * style on top, then the nearest declared background up the tree.
 */
import { parseColor, Rgba } from './color';
import { parseCss, hasPseudo, type CssRule } from './css';
import { attr, parentOf, type El } from './dom';
import { matches } from './selector';

export type Declarations = Map<string, string>;

export class StyleResolver {
  private readonly rules: CssRule[];
  private readonly cache = new WeakMap<El, Declarations>();

  constructor(css: string) {
    this.rules = parseCss(css).sort((a, b) => a.specificity - b.specificity || a.order - b.order);
  }

  resolve(element: El): Declarations {
    const cached = this.cache.get(element);
    if (cached) return cached;

    const declarations: Declarations = new Map();
    for (const rule of this.rules) {
      if (hasPseudo(rule.selector)) continue;
      if (!matches(rule.selector, element)) continue;
      for (const [property, raw] of rule.declarations) {
        const important = raw.includes('!important');
        const value = raw.replace('!important', '').trim();
        const existing = declarations.get(property);
        if (existing !== undefined && existing.includes('!important') && !important) continue;
        declarations.set(property, important ? `${value} !important` : value);
      }
    }

    const inline = attr(element, 'style');
    if (inline.length > 0) {
      for (const part of inline.split(';')) {
        const colon = part.indexOf(':');
        if (colon <= 0) continue;
        const property = part.slice(0, colon).trim().toLowerCase();
        const value = part.slice(colon + 1).trim();
        if (property.length > 0 && value.length > 0) {
          declarations.set(property, value);
        }
      }
    }
    this.cache.set(element, declarations);
    return declarations;
  }

  value(element: El, property: string): string | undefined {
    return this.resolve(element).get(property);
  }

  /** The nearest declared background colour at or above this element. */
  backgroundOf(element: El | null): Rgba | null {
    let current = element;
    while (current) {
      const image = this.value(current, 'background-image');
      if (image && (image.includes('gradient') || image.includes('url('))) return null;
      const shorthandAll = this.value(current, 'background');
      if (shorthandAll && (shorthandAll.includes('gradient') || shorthandAll.includes('url('))) return null;

      const declared = this.value(current, 'background-color');
      if (declared === undefined) {
        const shorthand = this.value(current, 'background');
        if (shorthand && !shorthand.includes('gradient') && !shorthand.includes('url(')) {
          for (const token of shorthand.split(/\s+/)) {
            const parsed = parseColor(token);
            if (parsed && !parsed.isTransparent()) return parsed;
          }
        }
      } else {
        const parsed = parseColor(declared);
        if (parsed) {
          if (parsed.isTransparent()) {
            current = parentOf(current);
            continue;
          }
          const underneath = parentOf(current) ? this.backgroundOf(parentOf(current)) : new Rgba(255, 255, 255, 1);
          return underneath ? parsed.over(underneath) : parsed;
        }
        return null;
      }
      current = parentOf(current);
    }
    return new Rgba(255, 255, 255, 1);
  }
}

export function fontSizePx(declarations: Declarations, fallback: number): number {
  const raw = declarations.get('font-size');
  if (raw === undefined) return fallback;
  const value = raw.replace('!important', '').trim().toLowerCase();
  try {
    if (value.endsWith('px')) return Number.parseFloat(value.slice(0, -2));
    if (value.endsWith('rem')) return Number.parseFloat(value.slice(0, -3)) * 16;
    if (value.endsWith('em')) return Number.parseFloat(value.slice(0, -2)) * fallback;
    if (value.endsWith('pt')) return Number.parseFloat(value.slice(0, -2)) * 1.333;
    switch (value) {
      case 'xx-small':
        return 9;
      case 'x-small':
        return 10;
      case 'small':
        return 13;
      case 'medium':
        return 16;
      case 'large':
        return 18;
      case 'x-large':
        return 24;
      case 'xx-large':
        return 32;
      default:
        return fallback;
    }
  } catch {
    return fallback;
  }
}

export function fontWeight(declarations: Declarations): number {
  const raw = declarations.get('font-weight');
  if (raw === undefined) return 400;
  const value = raw.replace('!important', '').trim().toLowerCase();
  if (value === 'bold' || value === 'bolder') return 700;
  if (value === 'normal' || value === 'lighter') return 400;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? 400 : parsed;
}
