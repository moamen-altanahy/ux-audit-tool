/**
 * Everything a rule needs about the document under audit, ported from the Spring
 * Boot engine's AuditContext: the parsed document, the resolved styles, the
 * viewport and the helpers that describe a finding's evidence.
 */
import type { CheerioAPI } from 'cheerio';
import { allElements, describe, ownText, snippet, tagOf, textOf, type El } from './dom';
import { StyleResolver } from './style';

export type Viewport = 'desktop' | 'mobile';

export class AuditContext {
  readonly styles: StyleResolver;
  readonly viewport: Viewport;
  readonly elements: El[];
  private readonly $: CheerioAPI;
  private readonly root: El;
  private readonly documentRoot: El;

  constructor($: CheerioAPI, root: El, viewport: Viewport, documentRoot: El) {
    this.$ = $;
    this.root = root;
    this.documentRoot = documentRoot;
    this.viewport = viewport;

    let css = '';
    $(this.documentRoot)
      .find('style')
      .each((_, element) => {
        css += `${$(element).html() ?? ''}\n`;
      });
    // A linked sheet is not fetched: the engine analyses the document it was
    // handed, and says so rather than pretending the sheet was applied.
    $(this.documentRoot)
      .find('link[rel=stylesheet]')
      .each(() => {
        css += '\n';
      });
    this.styles = new StyleResolver(css);
    // jsoup's getAllElements() counts the document node itself; mirror that so the
    // elements-scanned figure means the same thing in both implementations.
    this.elements = allElements(this.documentRoot);
  }

  get document(): CheerioAPI {
    return this.$;
  }

  get rootElement(): El {
    return this.root;
  }

  isMobile(): boolean {
    return this.viewport === 'mobile';
  }

  elementCount(): number {
    // jsoup's getAllElements() counts the document node itself, so both engines
    // quote the same figure for the same page.
    return this.elements.length + 1;
  }

  select(query: string): El[] {
    return this.$(this.documentRoot).find(query).toArray() as El[];
  }

  selectWithin(element: El, query: string): El[] {
    return this.$(element).find(query).toArray() as El[];
  }

  selectFirst(query: string): El | null {
    const found = this.select(query);
    return found.length > 0 ? found[0] : null;
  }

  has(query: string): boolean {
    return this.select(query).length > 0;
  }

  describe(element: El | null): string | null {
    return describe(element);
  }

  snippet(element: El | null): string | null {
    return snippet(element);
  }

  ownText(element: El): string {
    return ownText(element);
  }

  text(element: El): string {
    return textOf(element);
  }

  tag(element: El): string {
    return tagOf(element);
  }
}

export interface EngineFinding {
  ruleId: string;
  category: 'accessibility' | 'ux';
  severity: 'high' | 'medium' | 'low';
  wcag: string | null;
  selector: string | null;
  snippet: string | null;
  elementCount: number;
  measured: Record<string, string | number | boolean | null | Array<string | number>>;
  message: string;
}

export class FindingBuilder {
  private selectorValue: string | null = null;
  private snippetValue: string | null = null;
  private count = 1;
  private readonly measuredValues: EngineFinding['measured'] = {};
  private messageValue = '';

  constructor(
    private readonly ruleId: string,
    private readonly category: 'accessibility' | 'ux',
    private readonly severity: 'high' | 'medium' | 'low',
    private readonly wcag: string | null
  ) {}

  selector(value: string | null): this {
    this.selectorValue = value;
    return this;
  }

  snippet(value: string | null): this {
    this.snippetValue = value;
    return this;
  }

  elementCount(value: number): this {
    this.count = value;
    return this;
  }

  measured(key: string, value: string | number | boolean | null | Array<string | number> | undefined): this {
    if (value !== undefined && value !== null) {
      this.measuredValues[key] = value;
    }
    return this;
  }

  message(value: string): this {
    this.messageValue = value;
    return this;
  }

  build(): EngineFinding {
    return {
      ruleId: this.ruleId,
      category: this.category,
      severity: this.severity,
      wcag: this.wcag,
      selector: this.selectorValue,
      snippet: this.snippetValue,
      elementCount: Math.max(1, this.count),
      measured: this.measuredValues,
      message: this.messageValue
    };
  }
}
