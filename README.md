# UX Audit Tool (portfolio project 24)

Submit a public URL and get a scored accessibility and UX audit: eleven rules over the real HTML
and CSS, every finding carrying the element, the measured value, why it matters and the fix.

This began as a hand-written review of the Community Harvest Project site for Lean Impact Alliance
in December 2026. The review took most of a day and could not be re-run. This is that review turned
into software.

- **Live app:** https://ux-audit-tool.vercel.app
- **Staging:** the `staging` branch deploys to its own preview URL on every push
- **Audit engine:** the Spring Boot service in `engine/`, deployed as a container
- **Case study:** `/case-study` in the app, plus the original written review on the portfolio site
- **Metrics:** `metrics.json` on the `metrics` branch, produced by CI from the test artifacts

## Architecture

```
                ┌──────────────────────────────┐
  browser ────► │  Next.js app (TypeScript)    │
                │  · report UI, run list       │
                │  · /api/v1/* route handlers  │
                │  · rate limit, audit log     │
                │  · scoring and catalog       │
                └───────┬──────────────┬───────┘
                        │              │
              pg (SQL)  │              │  HTTP POST /v1/audit
                        ▼              ▼
                ┌──────────────┐  ┌─────────────────────────┐
                │ PostgreSQL   │  │ Spring Boot audit engine│
                │ audits       │  │ jsoup + CSS cascade     │
                │ findings     │  │ 11 rules, contrast maths│
                │ events       │  └─────────────────────────┘
                │ errors       │
                └──────────────┘
```

The web app owns fetching, validation, rate limiting, scoring, storage and presentation. The engine
owns detection: it parses the document and its stylesheets and returns findings with evidence. The
human wording of each finding and its fix lives in `web/lib/rules.ts`, so the engine can serve
another interface without its copy drifting.

## Run it locally

```bash
# 1. database
export DATABASE_URL=postgres://user:pass@host:5432/uxaudit
npm --prefix web ci
npm --prefix web run migrate

# 2. the audit engine (needs Java 21 and Maven)
cd engine && mvn -DskipTests package && java -jar target/ux-audit-engine-1.0.0.jar
# listens on :8080

# 3. the web app
cd web
export AUDIT_ENGINE_URL=http://127.0.0.1:8080
export ADMIN_TOKEN=dev-token
npm run dev            # http://localhost:3000
```

Environment:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string, required |
| `AUDIT_ENGINE_URL` | base URL of the Spring Boot engine |
| `ADMIN_TOKEN` | token for `/admin` and `/api/v1/admin/overview` |
| `RATE_LIMIT_PER_MINUTE` / `RATE_LIMIT_PER_HOUR` | per-address audit limits (3 / 10 by default) |
| `CACHE_TTL_MINUTES` | how long a stored run answers for the same URL (1440) |
| `MAX_PAGE_BYTES`, `FETCH_TIMEOUT_MS` | fetch guards (2 MB, 12 s) |
| `ALLOW_PRIVATE_TARGETS` | test only: lets the E2E suite audit a localhost fixture |

## Tests

| Suite | Command | What it covers |
| --- | --- | --- |
| Jest (unit + integration) | `npm --prefix web test` | scoring, URL/SSRF guard, rate limiter, API routes against a real Postgres, exports, admin auth, error paths |
| JUnit | `cd engine && mvn verify` | colour parsing, WCAG maths, CSS cascade and specificity, every rule, the HTTP API |
| Playwright | `npx playwright test` | a real browser submitting a real URL to the real engine, filters, exports, cache, 404, admin gate, mobile viewport |

CI runs all three, publishes coverage, and writes `metrics.json` from the artifacts.

## Docs

- [Architecture](docs/architecture.md)
- [Decisions](docs/decisions/)
- [API reference](docs/api.md) (also at `/docs` in the app)
- [Performance](docs/performance.md)
- [Runbook: health, errors, backup and restore](docs/runbook.md)

## Licence

MIT.
