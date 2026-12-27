import { env } from './env';
import { AppError, isAppError, recordError } from './errors';
import { runEngineAudit } from './engine';
import { fetchPage } from './fetch-page';
import { logInfo } from './logger';
import { RULES_BY_ID } from './rules';
import { scoreAudit } from './scoring';
import { recordAuditEvent } from './audit-log';
import { checkRateLimit } from './ratelimit';
import { findCachedAudit, insertAudit, insertFailedAudit } from './audits-repo';
import type { AuditRecord, Finding } from './types';
import { parseTargetUrl } from './validation';

export interface CreateAuditRequest {
  rawUrl: string;
  viewport: 'desktop' | 'mobile';
  clientHash: string;
  requestId: string;
}

export interface CreateAuditResponse {
  audit: AuditRecord;
  cacheHit: boolean;
}

function normalizeMeasured(
  input: Record<string, unknown> | undefined
): Finding['measured'] {
  const out: Finding['measured'] = {};
  for (const [key, value] of Object.entries(input ?? {})) {
    if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    } else if (Array.isArray(value)) {
      out[key] = value.map((entry) => String(entry));
    }
  }
  return out;
}

function enrich(
  engineFindings: Awaited<ReturnType<typeof runEngineAudit>>['findings']
): Finding[] {
  return engineFindings.map((raw) => {
    const rule = RULES_BY_ID[raw.ruleId];
    return {
      ruleId: raw.ruleId,
      title: rule?.title ?? raw.message ?? `Rule ${raw.ruleId}`,
      category: raw.category,
      severity: raw.severity,
      wcag: raw.wcag ?? rule?.wcag ?? null,
      summary: rule?.summary ?? '',
      fix: rule?.fix ?? '',
      docs: rule?.docs,
      selector: raw.selector ?? null,
      snippet: raw.snippet ?? null,
      elementCount: Math.max(1, raw.elementCount ?? 1),
      measured: normalizeMeasured(raw.measured),
      message: raw.message
    };
  });
}

export async function createAudit(request: CreateAuditRequest): Promise<CreateAuditResponse> {
  const started = Date.now();
  const target = parseTargetUrl(request.rawUrl);

  const perMinute = await checkRateLimit(`min:${request.clientHash}`, env.rateLimitPerMinute, 60);
  if (!perMinute.allowed) {
    await recordAuditEvent({
      action: 'audit.rate_limited',
      ipHash: request.clientHash,
      subject: target.url,
      meta: { window: 'minute', limit: perMinute.limit, requestId: request.requestId }
    });
    throw new AppError('RATE_LIMITED', 'Too many audits from this address. Try again in a minute.', {
      retryAfterSeconds: perMinute.retryAfterSeconds
    });
  }

  const perHour = await checkRateLimit(`hour:${request.clientHash}`, env.rateLimitPerHour, 3600);
  if (!perHour.allowed) {
    await recordAuditEvent({
      action: 'audit.rate_limited',
      ipHash: request.clientHash,
      subject: target.url,
      meta: { window: 'hour', limit: perHour.limit, requestId: request.requestId }
    });
    throw new AppError('RATE_LIMITED', 'Hourly audit limit reached for this address.', {
      retryAfterSeconds: perHour.retryAfterSeconds
    });
  }

  const cached = await findCachedAudit(target.url, request.viewport, env.cacheTtlMinutes);
  if (cached) {
    await recordAuditEvent({
      action: 'audit.cached',
      ipHash: request.clientHash,
      subject: target.url,
      meta: { auditId: cached.id, ageMinutes: Math.round((Date.now() - Date.parse(cached.createdAt)) / 60000) }
    });
    logInfo('audit_cache_hit', { auditId: cached.id, url: target.url, requestId: request.requestId });
    return { audit: cached, cacheHit: true };
  }

  let page;
  try {
    page = await fetchPage(target.url);
  } catch (error) {
    const appError = isAppError(error) ? error : new AppError('UPSTREAM_UNREACHABLE', 'The page could not be read.');
    await insertFailedAudit({
      url: target.url,
      viewport: request.viewport,
      errorCode: appError.code,
      errorMessage: appError.message,
      clientHash: request.clientHash
    });
    await recordAuditEvent({
      action: 'audit.failed',
      ipHash: request.clientHash,
      subject: target.url,
      meta: { stage: 'fetch', code: appError.code, message: appError.message }
    });
    throw appError;
  }

  let engineResult;
  try {
    engineResult = await runEngineAudit({
      url: page.finalUrl,
      html: page.html,
      viewport: request.viewport
    });
  } catch (error) {
    const appError = isAppError(error) ? error : new AppError('ENGINE_UNAVAILABLE', 'The audit engine failed.');
    await insertFailedAudit({
      url: target.url,
      viewport: request.viewport,
      errorCode: appError.code,
      errorMessage: appError.message,
      clientHash: request.clientHash,
      fetchMs: page.ms
    });
    await recordAuditEvent({
      action: 'audit.failed',
      ipHash: request.clientHash,
      subject: target.url,
      meta: { stage: 'engine', code: appError.code }
    });
    await recordError('audit-service', error, { url: target.url, requestId: request.requestId });
    throw appError;
  }

  const findings = enrich(engineResult.findings);
  const scored = scoreAudit(
    findings.map((finding) => ({
      ruleId: finding.ruleId,
      category: finding.category,
      severity: finding.severity,
      elementCount: finding.elementCount
    }))
  );

  const audit = await insertAudit({
    url: target.url,
    finalUrl: page.finalUrl,
    viewport: request.viewport,
    findings,
    score: scored.score,
    grade: scored.grade,
    headline: scored.headline,
    counts: scored.counts,
    engineMs: engineResult.meta.durationMs,
    fetchMs: page.ms,
    totalMs: Date.now() - started,
    bytes: page.bytes,
    cacheHit: false,
    clientHash: request.clientHash,
    elementsScanned: engineResult.meta.elementsScanned,
    rulesRun: engineResult.meta.rulesRun
  });

  await recordAuditEvent({
    action: 'audit.created',
    ipHash: request.clientHash,
    subject: target.url,
    meta: {
      auditId: audit.id,
      score: audit.score,
      findings: audit.counts.total,
      engineMs: audit.engineMs,
      totalMs: audit.totalMs,
      requestId: request.requestId
    }
  });

  logInfo('audit_created', {
    auditId: audit.id,
    url: target.url,
    score: audit.score,
    findings: audit.counts.total,
    totalMs: audit.totalMs,
    requestId: request.requestId
  });

  return { audit, cacheHit: false };
}
