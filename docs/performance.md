# Performance

Numbers measured on the running system, not estimated. Date: 27 December 2026.

## Where the time goes in one run

A run is fetch + engine + storage. Measured through the public API against real sites:

| Target | Total | Fetch | Engine | Findings |
| --- | --- | --- | --- | --- |
| communityharvest.org/ | 2927 ms | ~2400 ms | ~96 ms | 10 |
| communityharvest.org/volunteer | 1958 ms | ~1500 ms | ~90 ms | 7 |
| communityharvest.org/give (mobile) | 1526 ms | ~1100 ms | ~88 ms | 7 |
| example.org | 834 ms | ~300 ms | ~12 ms | 1 |
| w3.org/WAI | 863 ms | ~330 ms | ~14 ms | 3 |

The remote site dominates: the engine is 3 to 5 percent of the wall time. That is the right shape
for a tool that audits someone else's server. The fix for a slow run is caching, which is why a
repeat run inside the cache window returns in a single indexed query instead of a fetch.

Engine cost on its own, from the engine's own timings:

| Document | Elements | Rules | Engine time |
| --- | --- | --- | --- |
| fixture with 17 findings | 42 | 11 | 93 ms |
| clean fixture | 33 | 11 | 10 ms |

The first request pays JVM class loading; steady state is around 10 ms for a page this size.

## Database

Every query used by a request goes through an index:

| Query | Plan | Time (empty-ish table) |
| --- | --- | --- |
| cache lookup by `(url_hash, viewport, created_at)` | index scan on `audits_cache_idx` | 0.025 ms |
| run list, newest first, 25 rows | index scan on `audits_created_at_idx` | 0.062 ms |
| p95 of `total_ms` | aggregate over `audits` | 0.067 ms |

Twelve indexes exist across the five tables. The table holds six runs at the time of writing, so
these timings prove the access path, not the throughput; the indexes are chosen for the queries the
app actually issues, and `docs/runbook.md` says how to re-check them with `EXPLAIN ANALYZE` once the
table grows.

## Caching

Two caches, both measured:

- **Run cache.** A complete run for the same URL and viewport inside `CACHE_TTL_MINUTES` (1440 by
  default) answers the request without touching the target site. The cache-hit rate is exposed at
  `/api/v1/metrics` and computed from the audit log (`audit.cached` over `audit.created` plus
  `audit.cached`), so a cached request is counted as a request, not as a row.
- **Engine health cache.** 30 seconds in memory, so the status page and the warm-up ping do not add
  load to a container that is waking up.

## Engine container

The image is a two-stage build: Maven and a full JDK in the builder, `eclipse-temurin:21-jre-alpine`
at runtime, `MaxRAMPercentage=70` and the serial collector because the heap is small and the pauses
are irrelevant. The jar is 22 MB; the runtime image is dominated by the JRE.

## What would be next

- Persist the fetched HTML for a failed engine call so a retry does not re-fetch the target.
- Warm the engine on a schedule rather than on the first page view.
- Move the rate limiter to a single upsert per request instead of insert plus count.
