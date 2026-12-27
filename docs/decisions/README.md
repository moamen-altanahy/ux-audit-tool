# Decisions

Short records of the choices that shaped the project, with what was rejected.

## 0001: A Spring Boot engine beside a TypeScript web app

**Context.** The project has to show a Spring Boot service doing real work, and a TypeScript app
with the API and the UI.

**Decision.** Split by responsibility, not by layer: the engine detects, the web app orchestrates.
The engine takes HTML and returns findings; it holds no data and no session.

**Why.** The rule set becomes testable without a database, the two languages stay honest (Java is
not a wrapper around a JSON passthrough), and the seam is a documented HTTP contract validated with
zod on both ends.

**Rejected.** One Spring Boot app serving the UI too (no TypeScript depth, and a heavier deploy), or
a TypeScript engine with a Java service doing nothing (the four skills would not be real).

## 0002: Static analysis instead of a headless browser

**Context.** Contrast, tap-target size and keyboard traps are easiest to measure in a rendered page.

**Decision.** Parse the HTML and its CSS, resolve the cascade, compute WCAG contrast from declared
colours. Report layout-dependent findings from the declared box and say so.

**Why.** Deterministic, fast (93 ms for 42 elements), cheap to run, and honest about limits. A
headless browser would add hundreds of megabytes and seconds per run to the engine.

**Rejected.** Puppeteer/Playwright inside the engine: too heavy for a free container, and it would
make every run depend on a browser version.

## 0003: Postgres as the cache and the rate limiter

**Context.** Serverless functions do not share memory, and the app must not hammer a target site.

**Decision.** Cache lookups and rate-limit windows live in Postgres. A cache hit is an indexed query
on `(url_hash, viewport, created_at)`. Rate limiting is an insert plus a count inside one
transaction.

**Why.** Correct across instances with no extra service, and the same mechanism in tests and in
production. Redis would be faster but adds a dependency and a failure mode for no measurable gain at
this scale.

## 0004: Copy lives in the web catalog, detection in the engine

**Context.** The engine returns rule ids; the report needs a title, a summary, a fix and a WCAG link.

**Decision.** The engine returns `ruleId`, category, severity, selector, measured values and a short
message. `web/lib/rules.ts` owns the wording.

**Why.** Wording changes far more often than detection, and the catalog is one file a non-engineer
can edit. The cost is a shared id list; a test asserts every rule the engine can emit has a catalog
entry.

## 0005: A guarded test seam for private targets

**Context.** The end-to-end suite has to audit a page it controls.

**Decision.** `ALLOW_PRIVATE_TARGETS=true` disables the private-address checks. It is set only in the
Playwright and CI configuration, never in a deployment, and `/api/v1/health` and the operator console
show the environment.

**Why.** The alternative is auditing a public site in CI, which makes the suite depend on someone
else's uptime and content. The guard itself is covered by unit tests that run with the flag off.

## 0006: Vercel for the app, a container host for the engine

**Context.** The app needs serverless-friendly hosting with preview deployments; the engine needs a
JVM.

**Decision.** The Next.js app deploys to Vercel (production on `main`, a preview alias for
`staging`). The engine ships as a Docker image built from `engine/Dockerfile`.

**Why.** Preview deployments give a real staging environment per branch for free, and the engine
image is the same artifact that runs locally.
