import { query, withTransaction } from './db';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  used: number;
  retryAfterSeconds: number;
  windowSeconds: number;
}

/**
 * Fixed-window limiter backed by Postgres, so it holds across serverless
 * instances. Counting and inserting happen in one transaction.
 */
export async function checkRateLimit(
  bucketKey: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const { used } = await withTransaction(async (client) => {
    await client.query('INSERT INTO rate_limit_hits (bucket_key) VALUES ($1)', [bucketKey]);
    const result = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM rate_limit_hits
        WHERE bucket_key = $1
          AND ts > now() - make_interval(secs => $2)`,
      [bucketKey, windowSeconds]
    );
    return { used: Number(result.rows[0]?.count ?? '0') };
  });

  // Opportunistic cleanup keeps the table small without a cron job.
  if (Math.random() < 0.05) {
    try {
      await query(`DELETE FROM rate_limit_hits WHERE ts < now() - interval '1 day'`);
    } catch {
      /* cleanup is best effort */
    }
  }

  const allowed = used <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - used),
    limit,
    used,
    retryAfterSeconds: allowed ? 0 : windowSeconds,
    windowSeconds
  };
}
