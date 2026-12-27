import { query, queryOne, withTransaction } from './db';
import type { AuditRecord, CreateAuditParams, Finding, Metrics } from './types';
import { urlHash } from './validation';

interface AuditRow {
  id: string;
  url: string;
  final_url: string | null;
  viewport: 'desktop' | 'mobile';
  status: 'complete' | 'failed';
  score: number | null;
  grade: string | null;
  headline: string | null;
  findings: Finding[];
  finding_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  engine_ms: number | null;
  fetch_ms: number | null;
  total_ms: number | null;
  bytes: number | null;
  cache_hit: boolean;
  error_code: string | null;
  error_message: string | null;
  elements_scanned: number | null;
  rules_run: number | null;
  created_at: string;
}

function toRecord(row: AuditRow): AuditRecord {
  return {
    id: row.id,
    url: row.url,
    finalUrl: row.final_url,
    viewport: row.viewport,
    status: row.status,
    score: row.score,
    grade: row.grade,
    headline: row.headline,
    findings: Array.isArray(row.findings) ? row.findings : [],
    counts: {
      high: row.high_count,
      medium: row.medium_count,
      low: row.low_count,
      total: row.finding_count
    },
    engineMs: row.engine_ms,
    fetchMs: row.fetch_ms,
    totalMs: row.total_ms,
    bytes: row.bytes,
    cacheHit: row.cache_hit,
    errorCode: row.error_code,
    errorMessage: row.error_message,
    elementsScanned: row.elements_scanned,
    rulesRun: row.rules_run,
    createdAt: row.created_at
  };
}

const SELECT_COLUMNS = `id::text, url, final_url, viewport, status, score, grade, headline,
  findings, finding_count, high_count, medium_count, low_count,
  engine_ms, fetch_ms, total_ms, bytes, cache_hit, error_code, error_message,
  elements_scanned, rules_run, created_at::text AS created_at`;

export async function insertAudit(params: CreateAuditParams): Promise<AuditRecord> {
  const hash = urlHash(params.url, params.viewport);
  return withTransaction(async (client) => {
    const inserted = await client.query<AuditRow>(
      `INSERT INTO audits (
         url, url_hash, final_url, viewport, status, score, grade, headline, findings,
         finding_count, high_count, medium_count, low_count,
         engine_ms, fetch_ms, total_ms, bytes, cache_hit, client_hash,
         elements_scanned, rules_run
       ) VALUES ($1,$2,$3,$4,'complete',$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       RETURNING ${SELECT_COLUMNS}`,
      [
        params.url,
        hash,
        params.finalUrl,
        params.viewport,
        params.score,
        params.grade,
        params.headline,
        JSON.stringify(params.findings),
        params.counts.total,
        params.counts.high,
        params.counts.medium,
        params.counts.low,
        params.engineMs,
        params.fetchMs,
        params.totalMs,
        params.bytes,
        params.cacheHit,
        params.clientHash,
        params.elementsScanned,
        params.rulesRun
      ]
    );
    const row = inserted.rows[0];

    if (params.findings.length > 0) {
      const values: unknown[] = [];
      const placeholders = params.findings.map((finding, index) => {
        const base = index * 9;
        values.push(
          row.id,
          finding.ruleId,
          finding.category,
          finding.severity,
          finding.wcag,
          finding.title,
          finding.selector,
          finding.elementCount,
          JSON.stringify(finding.measured ?? {})
        );
        return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9}::jsonb)`;
      });
      await client.query(
        `INSERT INTO audit_findings (audit_id, rule_id, category, severity, wcag, title, selector, element_count, measured)
         VALUES ${placeholders.join(',')}`,
        values
      );
    }

    return toRecord(row);
  });
}

export async function insertFailedAudit(params: {
  url: string;
  viewport: 'desktop' | 'mobile';
  errorCode: string;
  errorMessage: string;
  clientHash: string;
  fetchMs?: number;
}): Promise<AuditRecord> {
  const hash = urlHash(params.url, params.viewport);
  const row = await queryOne<AuditRow>(
    `INSERT INTO audits (url, url_hash, viewport, status, findings, client_hash, error_code, error_message, fetch_ms)
     VALUES ($1,$2,$3,'failed','[]'::jsonb,$4,$5,$6,$7)
     RETURNING ${SELECT_COLUMNS}`,
    [params.url, hash, params.viewport, params.clientHash, params.errorCode, params.errorMessage, params.fetchMs ?? null]
  );
  if (!row) throw new Error('failed to record the audit');
  return toRecord(row);
}

export async function getAudit(id: string): Promise<AuditRecord | null> {
  const row = await queryOne<AuditRow>(`SELECT ${SELECT_COLUMNS} FROM audits WHERE id = $1`, [id]);
  return row ? toRecord(row) : null;
}

export async function findCachedAudit(
  url: string,
  viewport: 'desktop' | 'mobile',
  ttlMinutes: number
): Promise<AuditRecord | null> {
  const hash = urlHash(url, viewport);
  const row = await queryOne<AuditRow>(
    `SELECT ${SELECT_COLUMNS}
       FROM audits
      WHERE url_hash = $1
        AND viewport = $2
        AND status = 'complete'
        AND created_at > now() - make_interval(mins => $3)
      ORDER BY created_at DESC
      LIMIT 1`,
    [hash, viewport, ttlMinutes]
  );
  return row ? toRecord(row) : null;
}

export interface ListOptions {
  limit?: number;
  cursor?: string | null;
  q?: string | null;
  status?: 'complete' | 'failed' | null;
}

export async function listAudits(options: ListOptions = {}): Promise<{
  audits: AuditRecord[];
  nextCursor: string | null;
}> {
  const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);
  const params: unknown[] = [];
  const where: string[] = [];

  if (options.q) {
    params.push(`%${options.q}%`);
    where.push(`url ILIKE $${params.length}`);
  }
  if (options.status) {
    params.push(options.status);
    where.push(`status = $${params.length}`);
  }
  if (options.cursor) {
    params.push(options.cursor);
    where.push(`created_at < $${params.length}::timestamptz`);
  }

  params.push(limit + 1);
  const rows = await query<AuditRow>(
    `SELECT ${SELECT_COLUMNS}
       FROM audits
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY created_at DESC, id DESC
      LIMIT $${params.length}`,
    params
  );

  const hasMore = rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return {
    audits: page.map(toRecord),
    nextCursor: hasMore ? page[page.length - 1].created_at : null
  };
}

export async function getMetrics(): Promise<Metrics> {
  const totals = await queryOne<{
    total: string;
    completed: string;
    failed: string;
    cache_hits: string;
    avg_score: string | null;
    last24: string;
  }>(
    `SELECT count(*)::text AS total,
            count(*) FILTER (WHERE status = 'complete')::text AS completed,
            count(*) FILTER (WHERE status = 'failed')::text AS failed,
            count(*) FILTER (WHERE cache_hit)::text AS cache_hits,
            avg(score)::text AS avg_score,
            count(*) FILTER (WHERE created_at > now() - interval '24 hours')::text AS last24
       FROM audits`
  );

  const latency = await queryOne<{
    p50: string | null;
    p95: string | null;
    max: string | null;
    samples: string;
    engine_p50: string | null;
    engine_p95: string | null;
    fetch_p50: string | null;
    fetch_p95: string | null;
  }>(
    `SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY total_ms)::text AS p50,
            percentile_cont(0.95) WITHIN GROUP (ORDER BY total_ms)::text AS p95,
            max(total_ms)::text AS max,
            count(total_ms)::text AS samples,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY engine_ms)::text AS engine_p50,
            percentile_cont(0.95) WITHIN GROUP (ORDER BY engine_ms)::text AS engine_p95,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY fetch_ms)::text AS fetch_p50,
            percentile_cont(0.95) WITHIN GROUP (ORDER BY fetch_ms)::text AS fetch_p95
       FROM audits
      WHERE total_ms IS NOT NULL`
  );

  const topRules = await query<{ rule_id: string; occurrences: string }>(
    `SELECT rule_id, count(*)::text AS occurrences
       FROM audit_findings
      GROUP BY rule_id
      ORDER BY count(*) DESC
      LIMIT 8`
  );

  const daily = await query<{ day: string; audits: string; average_score: string | null }>(
    `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day,
            count(*)::text AS audits,
            avg(score)::text AS average_score
       FROM audits
      WHERE created_at > now() - interval '14 days'
      GROUP BY 1
      ORDER BY 1 DESC`
  );

  // Cache rate comes from the audit log: every request writes either
  // audit.created or audit.cached, so the ratio is per request, not per row.
  const cacheStats = await queryOne<{ cached: string; total: string }>(
    `SELECT count(*) FILTER (WHERE action = 'audit.cached')::text AS cached,
            count(*) FILTER (WHERE action IN ('audit.created', 'audit.cached'))::text AS total
       FROM audit_events
      WHERE ts > now() - interval '30 days'`
  );

  const num = (value: string | null | undefined, fallback = 0) =>
    value === null || value === undefined ? fallback : Number(value);

  const total = num(totals?.total);
  return {
    totalAudits: total,
    completedAudits: num(totals?.completed),
    failedAudits: num(totals?.failed),
    cacheHitRate:
      num(cacheStats?.total) === 0
        ? 0
        : Math.round((num(cacheStats?.cached) / num(cacheStats?.total)) * 1000) / 10,
    latency: {
      p50: Math.round(num(latency?.p50)),
      p95: Math.round(num(latency?.p95)),
      max: Math.round(num(latency?.max)),
      samples: num(latency?.samples)
    },
    engineLatency: {
      p50: Math.round(num(latency?.engine_p50)),
      p95: Math.round(num(latency?.engine_p95))
    },
    fetchLatency: {
      p50: Math.round(num(latency?.fetch_p50)),
      p95: Math.round(num(latency?.fetch_p95))
    },
    averageScore: Math.round(num(totals?.avg_score) * 10) / 10,
    last24h: num(totals?.last24),
    topRules: topRules.map((row) => ({ ruleId: row.rule_id, occurrences: num(row.occurrences) })),
    daily: daily.map((row) => ({
      day: row.day,
      audits: num(row.audits),
      averageScore: row.average_score === null ? null : Math.round(num(row.average_score) * 10) / 10
    }))
  };
}

export async function getOperatorSnapshot(): Promise<{
  errors: { ts: string; source: string; code: string | null; message: string }[];
  auditEvents: { ts: string; actor: string; action: string; subject: string | null }[];
  rateLimitedLastHour: number;
}> {
  const errors = await query<{ ts: string; source: string; code: string | null; message: string }>(
    `SELECT ts::text, source, code, message FROM errors ORDER BY ts DESC LIMIT 20`
  );
  const auditEvents = await query<{ ts: string; actor: string; action: string; subject: string | null }>(
    `SELECT ts::text, actor, action, subject FROM audit_events ORDER BY ts DESC LIMIT 20`
  );
  const limited = await queryOne<{ count: string }>(
    `SELECT count(*)::text AS count FROM audit_events
      WHERE action = 'audit.rate_limited' AND ts > now() - interval '1 hour'`
  );
  return {
    errors,
    auditEvents,
    rateLimitedLastHour: Number(limited?.count ?? '0')
  };
}
