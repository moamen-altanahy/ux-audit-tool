/**
 * The small slice of DOM behaviour the rules need, over the parsed document.
 *
 * This module is a port of the helpers in the Spring Boot engine's
 * AuditContext so that both implementations describe an element the same way:
 * the selector text, the snippet and the element count a reader sees must match
 * whichever engine produced the finding.
 */
import type { AnyNode, Element, Text } from 'domhandler';

export type El = Element;

export function childNodes(node: AnyNode): AnyNode[] {
  const value = (node as { children?: AnyNode[] }).children;
  return Array.isArray(value) ? value : [];
}

export function isElement(node: AnyNode | null | undefined): node is El {
  return !!node && (node.type === 'tag' || node.type === 'script' || node.type === 'style');
}

export function tagOf(el: El): string {
  return (el.name ?? '').toLowerCase();
}

export function attr(el: El, name: string): string {
  return (el.attribs ?? {})[name] ?? '';
}

export function hasAttr(el: El, name: string): boolean {
  return Object.prototype.hasOwnProperty.call(el.attribs ?? {}, name);
}

export function classNames(el: El): string[] {
  return ((el.attribs ?? {}).class ?? '').split(/\s+/).filter((value) => value.length > 0);
}

export function hasClass(el: El, name: string): boolean {
  return classNames(el).includes(name);
}

export function idOf(el: El): string {
  return (el.attribs ?? {}).id ?? '';
}

export function parentOf(el: El): El | null {
  const parent = el.parent;
  return parent && isElement(parent) ? parent : null;
}

export function childElements(el: El): El[] {
  return el.children.filter((child) => isElement(child)) as El[];
}

/** All elements in document order, the way jsoup's getAllElements() reports them. */
export function allElements(root: AnyNode): El[] {
  const out: El[] = [];
  const walk = (node: AnyNode): void => {
    for (const child of childNodes(node)) {
      if (isElement(child)) {
        out.push(child);
        walk(child);
      } else if (child.type === 'root') {
        walk(child);
      }
    }
  };
  walk(root);
  return out;
}

function collectText(node: AnyNode, parts: string[]): void {
  for (const child of childNodes(node)) {
    if (child.type === 'text') {
      parts.push((child as Text).data);
    } else if (isElement(child) || child.type === 'root') {
      collectText(child, parts);
    }
  }
}

/** jsoup's Element.text(): every descendant text node, whitespace collapsed. */
export function textOf(el: El): string {
  const parts: string[] = [];
  collectText(el, parts);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/** jsoup's ownText(): only the text nodes directly under this element. */
export function ownText(el: El): string {
  const parts: string[] = [];
  for (const child of el.children ?? []) {
    if (child.type === 'text') {
      parts.push((child as Text).data);
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
]);

function escapeText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/** Serialise a subtree the way jsoup's outerHtml() does for the fixture pages. */
export function outerHtml(node: AnyNode): string {
  if (node.type === 'text') {
    return escapeText((node as Text).data);
  }
  if (!isElement(node)) {
    return childNodes(node).map((child: AnyNode) => outerHtml(child)).join('');
  }
  const el = node;
  const tag = tagOf(el);
  let head = `<${tag}`;
  for (const [name, value] of Object.entries(el.attribs)) {
    head += ` ${name}="${escapeAttribute(value)}"`;
  }
  head += '>';
  if (VOID_TAGS.has(tag)) {
    return head;
  }
  const body = childNodes(el).map((child: AnyNode) => outerHtml(child)).join('');
  return `${head}${body}</${tag}>`;
}

/**
 * The selector path a reader can follow back to the element: up to four steps,
 * with the first class of an element or its position among same-tag siblings.
 */
export function describe(el: El | null): string | null {
  if (!el) return null;
  const parts: string[] = [];
  let current: El | null = el;
  while (current && parts.length < 4) {
    const tag = tagOf(current);
    if (tag === '#root' || tag === 'html') break;
    let part = tag;
    if (idOf(current).length > 0) {
      part += `#${idOf(current)}`;
    } else if (classNames(current).length > 0) {
      part += `.${classNames(current)[0]}`;
    } else {
      let position = 0;
      let sameTag = 0;
      const parent = parentOf(current);
      for (const sibling of parent ? childElements(parent) : []) {
        if (tagOf(sibling) === tag) {
          sameTag += 1;
          if (sibling === current) position = sameTag;
        }
      }
      if (sameTag > 1) {
        part += `:nth-of-type(${position})`;
      }
    }
    parts.unshift(part);
    current = parentOf(current);
  }
  return parts.join(' > ');
}

/** The element's own markup, on one line, trimmed to 220 characters. */
export function snippet(el: El | null): string | null {
  if (!el) return null;
  const single = outerHtml(el).replace(/\s+/g, ' ').trim();
  return single.length > 220 ? `${single.slice(0, 217)}...` : single;
}
