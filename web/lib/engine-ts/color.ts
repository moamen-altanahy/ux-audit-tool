/**
 * Colour parsing and WCAG contrast maths, ported from the Spring Boot engine so
 * a page measured by either implementation quotes the same ratio.
 */

export class Rgba {
  constructor(
    readonly r: number,
    readonly g: number,
    readonly b: number,
    readonly a: number
  ) {}

  isTransparent(): boolean {
    return this.a <= 0.01;
  }

  over(backdrop: Rgba): Rgba {
    const alpha = Math.min(1, Math.max(0, this.a));
    if (alpha >= 0.999) {
      return new Rgba(this.r, this.g, this.b, 1);
    }
    const mix = (front: number, back: number): number => Math.round(front * alpha + back * (1 - alpha));
    return new Rgba(mix(this.r, backdrop.r), mix(this.g, backdrop.g), mix(this.b, backdrop.b), 1);
  }

  hex(): string {
    const two = (value: number): string => value.toString(16).padStart(2, '0');
    return `#${two(this.r)}${two(this.g)}${two(this.b)}`;
  }
}

const NAMED: Record<string, string> = {
  black: '#000000',
  white: '#ffffff',
  red: '#ff0000',
  green: '#008000',
  blue: '#0000ff',
  gray: '#808080',
  grey: '#808080',
  silver: '#c0c0c0',
  maroon: '#800000',
  navy: '#000080',
  olive: '#808000',
  purple: '#800080',
  teal: '#008080',
  yellow: '#ffff00',
  orange: '#ffa500',
  darkorange: '#ff8c00',
  darkgreen: '#006400',
  forestgreen: '#228b22',
  seagreen: '#2e8b57',
  whitesmoke: '#f5f5f5',
  gainsboro: '#dcdcdc',
  lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3',
  dimgray: '#696969',
  dimgrey: '#696969',
  slategray: '#708090',
  darkslategray: '#2f4f4f',
  beige: '#f5f5dc',
  ivory: '#fffff0',
  crimson: '#dc143c',
  firebrick: '#b22222',
  goldenrod: '#daa520',
  gold: '#ffd700',
  tomato: '#ff6347',
  salmon: '#fa8072',
  khaki: '#f0e68c',
  midnightblue: '#191970',
  steelblue: '#4682b4',
  skyblue: '#87ceeb',
  royalblue: '#4169e1',
  cornflowerblue: '#6495ed',
  dodgerblue: '#1e90ff',
  rebeccapurple: '#663399'
};

const HEX = /^#([0-9a-f]{3,8})$/i;
const FUNCTIONAL = /^(rgba?|hsla?)\(([^)]*)\)$/i;

const clampChannel = (value: number): number => Math.min(255, Math.max(0, value));

function hueToChannel(p: number, q: number, raw: number): number {
  let t = raw;
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

export function hslToRgb(hue: number, saturation: number, lightness: number, alpha: number): Rgba {
  const h = ((((hue % 360) + 360) % 360) / 360);
  const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  return new Rgba(
    clampChannel(Math.round(hueToChannel(p, q, h + 1 / 3) * 255)),
    clampChannel(Math.round(hueToChannel(p, q, h) * 255)),
    clampChannel(Math.round(hueToChannel(p, q, h - 1 / 3) * 255)),
    alpha
  );
}

function parseHex(digits: string): Rgba | null {
  let hex = digits;
  if (hex.length === 3 || hex.length === 4) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (hex.length !== 6 && hex.length !== 8) return null;
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  if ([r, g, b].some((value) => Number.isNaN(value))) return null;
  const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
  return new Rgba(r, g, b, Number.isNaN(a) ? 1 : a);
}

function channel(token: string): number {
  const value = token.trim();
  if (value.endsWith('%')) {
    return clampChannel(Math.round(Number.parseFloat(value.slice(0, -1)) * 2.55));
  }
  return clampChannel(Math.round(Number.parseFloat(value)));
}

function alphaValue(token: string): number {
  const value = token.trim();
  const alpha = value.endsWith('%')
    ? Number.parseFloat(value.slice(0, -1)) / 100
    : Number.parseFloat(value);
  return Math.min(1, Math.max(0, alpha));
}

function percentValue(token: string): number {
  let value = token.trim();
  if (value.endsWith('%')) value = value.slice(0, -1);
  return Math.min(100, Math.max(0, Number.parseFloat(value))) / 100;
}

/** Parse the colour notations real stylesheets use; anything else is undetermined. */
export function parseColor(raw: string | null | undefined): Rgba | null {
  if (raw == null) return null;
  let value = raw.trim().toLowerCase();
  if (value.length === 0 || value.startsWith('url(') || value.includes('gradient')) return null;
  if (value === 'transparent') return new Rgba(0, 0, 0, 0);
  if (
    value === 'currentcolor' ||
    value === 'inherit' ||
    value === 'initial' ||
    value === 'unset' ||
    value === 'revert' ||
    value.startsWith('var(')
  ) {
    return null;
  }
  if (NAMED[value]) value = NAMED[value];

  const hexMatch = HEX.exec(value);
  if (hexMatch) return parseHex(hexMatch[1]);

  const functional = FUNCTIONAL.exec(value);
  if (!functional) return null;
  const body = functional[2].trim().replace(/[/,]/g, ' ');
  const parts = body.split(/\s+/).filter(Boolean);
  if (parts.length < 3) return null;
  try {
    const alpha = parts.length >= 4 ? alphaValue(parts[3]) : 1;
    if (functional[1].toLowerCase().startsWith('rgb')) {
      return new Rgba(channel(parts[0]), channel(parts[1]), channel(parts[2]), alpha);
    }
    const hue = Number.parseFloat(parts[0].replace('deg', '').trim());
    return hslToRgb(hue, percentValue(parts[1]), percentValue(parts[2]), alpha);
  } catch {
    return null;
  }
}

function srgbChannel(value: number): number {
  const channelValue = value / 255;
  return channelValue <= 0.03928 ? channelValue / 12.92 : Math.pow((channelValue + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(color: Rgba): number {
  return 0.2126 * srgbChannel(color.r) + 0.7152 * srgbChannel(color.g) + 0.0722 * srgbChannel(color.b);
}

export function contrastRatio(foreground: Rgba, background: Rgba): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

export function roundedRatio(foreground: Rgba, background: Rgba): number {
  return Math.round(contrastRatio(foreground, background) * 100) / 100;
}

export function isLargeText(fontSizePx: number, fontWeight: number): boolean {
  if (fontSizePx >= 24) return true;
  return fontSizePx >= 18.66 && fontWeight >= 700;
}

export function requiredRatio(fontSizePx: number, fontWeight: number): number {
  return isLargeText(fontSizePx, fontWeight) ? 3 : 4.5;
}
