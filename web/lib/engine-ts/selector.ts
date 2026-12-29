/**
 * The selector matcher the CSS reader pairs with, ported from the Spring Boot
 * engine: type, class, id, attribute, universal, descendant and child
 * combinators. A selector it cannot understand does not match, which keeps a
 * rule from inventing a colour it never saw.
 */
import { attr, classNames, hasAttr, idOf, parentOf, tagOf, type El } from './dom';

function matchAttribute(attribute: string, element: El): boolean {
  const equals = attribute.indexOf('=');
  if (equals < 0) return hasAttr(element, attribute.trim());
  const name = attribute.slice(0, equals).trim();
  let value = attribute
    .slice(equals + 1)
    .trim()
    .replace(/"/g, '')
    .replace(/'/g, '');
  if (value.endsWith(']')) value = value.slice(0, -1);
  return hasAttr(element, name) && attr(element, name).toLowerCase() === value.toLowerCase();
}

function matchCompound(compound: string, element: El): boolean {
  const remaining = compound;
  if (remaining === '*') return true;
  let index = 0;
  while (index < remaining.length) {
    const character = remaining[index];
    if (character === '.' || character === '#' || character === '[') break;
    index += 1;
  }
  if (index > 0) {
    const type = remaining.slice(0, index).toLowerCase();
    if (type !== '*' && tagOf(element) !== type) return false;
  }
  while (index < remaining.length) {
    const marker = remaining[index];
    if (marker === '.') {
      let end = index + 1;
      while (end < remaining.length && !['.', '#', '['].includes(remaining[end])) end += 1;
      const className = remaining.slice(index + 1, end);
      if (className.length === 0 || !classNames(element).includes(className)) return false;
      index = end;
    } else if (marker === '#') {
      let end = index + 1;
      while (end < remaining.length && !['.', '#', '['].includes(remaining[end])) end += 1;
      const id = remaining.slice(index + 1, end);
      if (id.length === 0 || id !== idOf(element)) return false;
      index = end;
    } else if (marker === '[') {
      const end = remaining.indexOf(']', index);
      if (end < 0) return false;
      if (!matchAttribute(remaining.slice(index + 1, end), element)) return false;
      index = end + 1;
    } else {
      index += 1;
    }
  }
  return true;
}

function matchFrom(compounds: string[], child: boolean[], index: number, element: El | null): boolean {
  if (index < 0) return true;
  if (!element) return false;
  if (!matchCompound(compounds[index], element)) return false;
  if (index === 0) return true;
  if (child[index]) {
    return matchFrom(compounds, child, index - 1, parentOf(element));
  }
  let ancestor = parentOf(element);
  while (ancestor) {
    if (matchFrom(compounds, child, index - 1, ancestor)) return true;
    ancestor = parentOf(ancestor);
  }
  return false;
}

export function matches(selector: string | null | undefined, element: El | null): boolean {
  if (!selector || !element) return false;
  const cleaned = selector.trim();
  if (cleaned.length === 0 || cleaned.includes('+') || cleaned.includes('~')) return false;

  const compounds: string[] = [];
  const child: boolean[] = [];
  let current = '';
  let nextIsChild = false;
  for (const character of cleaned) {
    if (/\s/.test(character)) {
      if (current.length > 0) {
        compounds.push(current);
        current = '';
        child.push(nextIsChild);
        nextIsChild = false;
      }
    } else if (character === '>') {
      if (current.length > 0) {
        compounds.push(current);
        current = '';
        child.push(nextIsChild);
      }
      nextIsChild = true;
    } else {
      current += character;
    }
  }
  if (current.length > 0) {
    compounds.push(current);
    child.push(nextIsChild);
  }
  if (compounds.length === 0) return false;
  return matchFrom(compounds, child, compounds.length - 1, element);
}
