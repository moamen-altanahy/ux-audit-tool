/**
 * The audit engine in TypeScript: parse a fetched document, run the rule set and
 * return findings in the same shape the Spring Boot service returns.
 *
 * Why two implementations: the Spring service is the reference engine (its own
 * Docker image, its own tests, self-hostable anywhere a JVM runs), and this one
 * is what the deployed app uses so that a visitor can audit a real URL without
 * the project having to pay for a JVM host. A parity test in CI boots the Java
 * engine and compares both outputs on the same fixtures.
 */
import * as cheerio from 'cheerio';
import { AuditContext, type EngineFinding, type Viewport } from './context';
import { RULES } from './rules';
import type { Element } from 'domhandler';

const MAX_FINDINGS_PER_RULE = 12;
const MAX_BODY_CHARS = 4_000_000;

export const TS_ENGINE_VERSION = '1.0.0-ts';

export interface LocalAuditResult {
  findings: EngineFinding[];
  meta: {
    elementsScanned: number;
    rulesRun: number;
    durationMs: number;
    engineVersion: string;
    truncated: boolean;
    implementation: 'typescript';
    viewport: Viewport;
  };
}

const severityRank = (severity: string): number => {
  if (severity === 'high') return 0;
  if (severity === 'medium') return 1;
  return 2;
};

export function runLocalAudit(input: { url?: string; html: string; viewport?: Viewport }): LocalAuditResult {
  if (!input.html || input.html.trim().length === 0) {
    throw new Error('html is required');
  }
  if (input.html.length > MAX_BODY_CHARS) {
    throw new Error('html exceeds the 4 MB engine limit');
  }
  const viewport: Viewport = input.viewport === 'mobile' ? 'mobile' : 'desktop';
  const started = Date.now();

  const $ = cheerio.load(input.html, null, true);
  const root = $('html').first()[0] as Element | undefined;
  if (!root) {
    throw new Error('the document has no html element');
  }
  const documentRoot = $.root()[0] as unknown as Element;
  const context = new AuditContext($, root, viewport, documentRoot);

  const findings: EngineFinding[] = [];
  let truncated = false;
  const rules = [...RULES].sort((a, b) => a.id.localeCompare(b.id));
  for (const rule of rules) {
    let produced: EngineFinding[];
    try {
      produced = rule.evaluate(context);
    } catch {
      produced = [];
    }
    if (produced.length > MAX_FINDINGS_PER_RULE) {
      truncated = true;
      produced = produced.slice(0, MAX_FINDINGS_PER_RULE);
    }
    findings.push(...produced);
  }

  findings.sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || a.ruleId.localeCompare(b.ruleId));

  // Jackson omits null fields on the Java side; omit them here too so the two
  // payloads are byte-identical for the parity check.
  const cleaned = findings.map((finding) => {
    const entry: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(finding)) {
      if (value !== null && value !== undefined) entry[key] = value;
    }
    return entry as unknown as EngineFinding;
  });

  return {
    findings: cleaned,
    meta: {
      elementsScanned: context.elementCount(),
      rulesRun: rules.length,
      durationMs: Date.now() - started,
      engineVersion: TS_ENGINE_VERSION,
      truncated,
      implementation: 'typescript',
      viewport
    }
  };
}
