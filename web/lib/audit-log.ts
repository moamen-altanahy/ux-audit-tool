import { query } from './db';
import { logWarn } from './logger';

export type AuditAction =
  | 'audit.created'
  | 'audit.cached'
  | 'audit.failed'
  | 'audit.rate_limited'
  | 'audit.exported'
  | 'admin.viewed'
  | 'health.checked';

export interface AuditEventInput {
  action: AuditAction;
  actor?: string;
  subject?: string | null;
  ipHash?: string | null;
  meta?: Record<string, unknown>;
}

/**
 * Append-only record of who did what, used by the operator view and the
 * rate-limit and abuse reviews. A failed insert never breaks the request.
 */
export async function recordAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_events (actor, action, subject, ip_hash, meta)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [
        input.actor ?? 'public',
        input.action,
        input.subject ?? null,
        input.ipHash ?? null,
        JSON.stringify(input.meta ?? {})
      ]
    );
  } catch (error) {
    logWarn('audit_log_failed', {
      action: input.action,
      error: error instanceof Error ? error.message : 'unknown'
    });
  }
}

export async function recentAuditEvents(limit = 50): Promise<
  { id: string; ts: string; actor: string; action: string; subject: string | null; meta: Record<string, unknown> }[]
> {
  return query(
    `SELECT id::text, ts::text, actor, action, subject, meta
       FROM audit_events
      ORDER BY ts DESC, id DESC
      LIMIT $1`,
    [limit]
  );
}
