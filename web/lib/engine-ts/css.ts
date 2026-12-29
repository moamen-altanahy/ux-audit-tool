/**
 * A deliberately small CSS reader, ported from the Spring Boot engine: it
 * understands the selector forms that decide colour, size and visibility in real
 * pages and flattens conditional groups. Pseudo-class rules are kept out of the
 * cascade because a hover colour is not the resting colour of the element.
 */

export interface CssRule {
  selector: string;
  declarations: Map<string, string>;
  order: number;
  specificity: number;
}

function parseDeclarations(body: string): Map<string, string> {
  const declarations = new Map<string, string>();
  for (const part of body.split(';')) {
    const colon = part.indexOf(':');
    if (colon <= 0) continue;
    const property = part.slice(0, colon).trim().toLowerCase();
    const value = part.slice(colon + 1).trim();
    if (property.length > 0 && value.length > 0) {
      declarations.set(property, value);
    }
  }
  return declarations;
}

/** id count, then class/attribute count, then element count, packed into one int. */
export function specificity(selector: string): number {
  let ids = 0;
  let classes = 0;
  let elements = 0;
  for (const character of selector) {
    if (character === '#') ids += 1;
    else if (character === '.' || character === '[' || character === ':') classes += 1;
  }
  for (const token of selector.split(/[\s>+~]+/)) {
    if (token.length === 0) continue;
    const first = token[0];
    if (first !== '.' && first !== '#' && first !== '[' && first !== ':' && first !== '*') {
      elements += 1;
    }
  }
  return ids * 100 + classes * 10 + elements;
}

export function hasPseudo(selector: string): boolean {
  return selector.includes(':');
}

function parseBlock(css: string, rules: CssRule[]): void {
  let index = 0;
  while (index < css.length) {
    const open = css.indexOf('{', index);
    if (open < 0) break;
    const selectorText = css.slice(index, open).trim();
    let depth = 1;
    let cursor = open + 1;
    while (cursor < css.length && depth > 0) {
      const character = css[cursor];
      if (character === '{') depth += 1;
      else if (character === '}') depth -= 1;
      cursor += 1;
    }
    const body = css.slice(open + 1, Math.max(open + 1, cursor - 1));

    if (selectorText.startsWith('@')) {
      if (
        selectorText.startsWith('@media') ||
        selectorText.startsWith('@supports') ||
        selectorText.startsWith('@layer')
      ) {
        parseBlock(body, rules);
      }
    } else {
      const declarations = parseDeclarations(body);
      if (declarations.size > 0) {
        for (const selector of selectorText.split(',')) {
          const cleaned = selector.trim();
          if (cleaned.length === 0) continue;
          rules.push({
            selector: cleaned,
            declarations,
            order: rules.length,
            specificity: specificity(cleaned)
          });
        }
      }
    }
    index = cursor;
  }
}

export function parseCss(css: string | null | undefined): CssRule[] {
  const rules: CssRule[] = [];
  if (!css || css.trim().length === 0) return rules;
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, ' ');
  parseBlock(withoutComments, rules);
  return rules;
}
