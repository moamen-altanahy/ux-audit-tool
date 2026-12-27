# Architecture

## Two services, one job each

**`web/`** is a Next.js 15 app in TypeScript. It does everything that needs a request context:
validating the URL, refusing private targets, fetching the page with a byte cap, calling the engine,
turning findings into a score, storing the run, and rendering the report. It is also the whole public
API surface (`/api/v1/*`).

**`engine/`** is a Spring Boot 3 service. It receives an HTML document plus a viewport and returns
findings. It has no database and no session: given the same document it returns the same findings.
That is what makes the rule set testable in isolation and reusable by another front end.

```
web/lib/audit-service.ts   orchestration: guard → cache → fetch → engine → score → store → log
web/lib/fetch-page.ts      public-host guard, redirect budget, byte cap, HTML-only
web/lib/engine.ts          engine client: timeout, retry, schema validation
web/lib/scoring.ts         severity weights and the impact curve
web/lib/rules.ts           the human catalog: title, summary, fix, WCAG reference
engine/.../core            CSS reader, selector matcher, style resolver, contrast maths
engine/.../rules           eleven rules, each one class
```

## Request flow

1. `POST /api/v1/audits` with `{url, viewport}`.
2. `parseTargetUrl` accepts only http(s), a public host, and ports 80/443.
3. Two rate-limit windows are checked in Postgres (per minute, per hour) for the hashed client.
4. A stored run for the same URL and viewport inside the cache window is returned as-is.
5. `fetchPage` resolves DNS, refuses private addresses, follows at most three redirects (re-checking
   each hop), enforces the byte cap and requires an HTML content type.
6. The document goes to `POST /v1/audit` on the engine with a 45 s timeout and one retry.
7. Findings are enriched from the catalog, scored, written to `audits` and `audit_findings`, and the
   run is recorded in `audit_events`.
8. Failures at any step are stored as a failed run plus an `errors` row, and returned as a typed
   error with a request id.

## Data model

| Table | Purpose | Key indexes |
| --- | --- | --- |
| `audits` | one row per run, findings as JSONB for fast reads | `(created_at desc, id desc)`, `(url_hash, viewport, created_at desc) where status='complete'` |
| `audit_findings` | normalised findings for rule statistics | `(audit_id)`, `(rule_id, created_at desc)`, `(severity)` |
| `audit_events` | append-only log: created, cached, failed, rate limited, exported, admin viewed | `(ts desc)`, `(action, ts desc)` |
| `errors` | the error tracker: source, code, message, stack, context | `(ts desc)`, `(source, ts desc)` |
| `rate_limit_hits` | fixed windows per bucket key | `(bucket_key, ts desc)` |

Findings live twice on purpose: the JSONB copy makes a report one row read, and the normalised rows
make "which rule fires most often across all runs" a single indexed aggregate.

## Why the engine is static analysis

The manual review measured contrast from the declared colours, and that is what the engine does: it
reads `<style>` blocks and inline styles, resolves the cascade with a small selector matcher, and
computes WCAG contrast. It does not run the page's JavaScript. That is a deliberate limit, stated in
the UI and in the case study: layout-dependent rules use the declared box, so a page that fixes sizes
with a script can be flagged wrongly. The alternative, a headless browser inside the engine, would
multiply memory and boot time for a check that a static pass gets right most of the time.

## Failure behaviour

- Engine unreachable: the run is stored as failed, the client gets `503` with a request id, and the
  operator view shows the error. The health endpoint reports `degraded`.
- Target unreachable or not HTML: `422` with the specific code, and the failed run is visible in the
  history so a broken link is not a silent dead end.
- Database unreachable: the API returns `500` with a plain message, `/api/v1/health` returns `503`,
  and the home page tells the person that new audits cannot be saved.
