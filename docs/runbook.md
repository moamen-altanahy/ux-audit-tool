# Runbook

## Health

- `GET /api/v1/health` returns `200` only when the database and the audit engine both answer, and
  `503` with the failing dependency named otherwise. Poll this from a monitor.
- `/status` is the same information for a person, with the measured latency percentiles.
- The engine has its own `/healthz` with version, uptime, rule count and heap used.

## Logs

Every request logs one JSON line with `requestId`, and the same id comes back in `X-Request-Id`. To
follow one request:

```bash
# in the platform log viewer, filter on the id from the response header
requestId=req_abc123
```

Errors are also written to the `errors` table (source, code, message, stack, context) and listed
newest first in the operator console at `/admin`.

## The operator console

`/admin` takes the `ADMIN_TOKEN`. It shows runs, p50/p95 latency, cache hit rate, top rules, the last
twenty errors and the last twenty audit-log events. The token is compared with
`crypto.timingSafeEqual`; an unset token disables the endpoint entirely rather than allowing
everyone.

## Rate limits

Per hashed client address: `RATE_LIMIT_PER_MINUTE` (3) and `RATE_LIMIT_PER_HOUR` (10). A blocked
request returns `429` with `Retry-After`, and the attempt is written to the audit log as
`audit.rate_limited`, which is the number the console shows for the last hour.

To clear a limit for a person, delete their rows:

```sql
DELETE FROM rate_limit_hits WHERE bucket_key = 'hour:' || $1;  -- $1 is the client hash
```

The client hash is `sha256(IP_HASH_SALT + ip)` truncated to 32 characters; the raw address is never
stored.

## Backup and restore

The database is PostgreSQL. A logical dump of the five tables is enough to rebuild a run history.

**The drill, performed on 27 December 2026** against the production database with six real runs:

```bash
SOURCE_DATABASE_URL=... TARGET_DATABASE_URL=... node scripts/restore-drill.mjs
```

```
1. dumping the source
   audits=6 audit_findings=28 audit_events=7 errors=0 rate_limit_hits=12
2. preparing the target (migrations + truncate)
3. loading the dump
4. verifying
   audits: source=6 restored=6 checksum=match
   audit_findings: source=28 restored=28 checksum=match
   audit_events: source=7 restored=7 checksum=match
   errors: source=0 restored=0 checksum=match
   rate_limit_hits: source=12 restored=12 checksum=match
restore took 3090 ms; PASS
```

The script applies the migrations to a fresh database, loads the rows, and compares both row counts
and a SHA-256 checksum of the restored rows against the source. A checksum mismatch fails the run,
so a partial restore cannot pass quietly.

For a managed provider with point-in-time restore (Neon branches, RDS snapshots), use the provider's
restore first; this drill is the fallback that proves the data is portable and the schema is
reproducible.

## Deploying

- **Web app:** push to `main` deploys production on Vercel; push to `staging` gives a preview
  deployment used as staging. CI must be green first (`workflow_run` gate).
- **Engine:** the Deploy workflow rsyncs `engine/` into the container host's repository and pushes;
  the host rebuilds the image from `engine/Dockerfile`.
- **Migrations:** run before the new code serves traffic:
  `DATABASE_URL=... npm --prefix web run migrate`. The runner is forward-only and records each file
  in `schema_migrations`.

## When something is wrong

| Symptom | First check | Then |
| --- | --- | --- |
| `/api/v1/health` says the engine is down | engine `/healthz`, container logs | restart the container; the app already retries once and reports `503` |
| Every audit fails with `UPSTREAM_STATUS` | the target site in a browser | it may block our user agent or return non-HTML; nothing to fix on our side |
| Reports are slow | `/api/v1/metrics` p95 and cache hit rate | if the cache rate is near zero, check `CACHE_TTL_MINUTES` |
| A person reports a 429 | audit log, `audit.rate_limited` | delete their `rate_limit_hits` rows |
| Errors in the console | `errors` rows, newest first | the `requestId` in the row matches the log line |
