import { query, closePool } from '@/lib/db';

export async function resetDatabase(): Promise<void> {
  await query(
    'TRUNCATE audits, audit_findings, audit_events, errors, rate_limit_hits RESTART IDENTITY CASCADE'
  );
}

export async function countRows(table: 'audits' | 'audit_findings' | 'audit_events' | 'errors'): Promise<number> {
  const rows = await query<{ count: string }>(`SELECT count(*)::text AS count FROM ${table}`);
  return Number(rows[0]?.count ?? '0');
}

export async function closeDatabase(): Promise<void> {
  await closePool();
}
