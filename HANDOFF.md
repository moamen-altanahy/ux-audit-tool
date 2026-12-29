# Handoff: what is done, what is left

Written 28 December 2026 by the build lane, an hour before it expired. Read this with
`docs/runbook.md`.

## State

Project 24, the accessibility and UX audit tool, is built, tested, deployed and published.
Eight of the nine production items are done. The ninth is **automatic deploy and a working
staging environment**: production deploys itself on every push to `main` (Vercel is connected
to this repo with the project root pinned to `web/`), and **staging does not exist yet**.

## The engine, and why it is no longer a blocker

The audit engine began as a Spring Boot service on Java 21 and needs a host that keeps a JVM
running. There is no such host: Render requires a payment card, Hugging Face Docker Spaces
require a paid plan (PRO for a personal account), and the other free JVM hosts require a card
too.

So the deployed app now runs the same rule set itself, in TypeScript (`web/lib/engine-ts/`).
`AUDIT_ENGINE_URL` is not set on the Vercel project any more, which is what selects the local
engine: when the variable is empty, `engineMode()` returns `local`, `/api/v1/health` reports
`mode: local` with `hosted: false`, and a submitted URL is measured on the live site. Set the
variable to a running Spring Boot service and the app uses that instead, exactly as before.

The Spring Boot service stays in `engine/` as the reference implementation: its Dockerfile,
its 35 JUnit tests, one-command self-host, and a CI parity step that boots the jar and compares
both engines' findings on the same fixtures.

## Exact next steps, in order

1. Stand up staging: a second Vercel deployment on its own Neon database (`uxaudit_test`).
   It needs no `AUDIT_ENGINE_URL`; leave it unset so staging audits with the local engine too.
   When it answers, add `STAGING_URL` to the metrics step in `.github/workflows/ci.yml`; the
   deploy row in `scripts/metrics.mjs` only goes green when that variable is set, by design.
2. Update the portfolio: `audit-scores.json` entry `ux-audit-tool` and `production.json` axis
   `staging`, then run `node tools/verify-production.mjs` in the portfolio repo.
3. If a JVM host ever appears, build with `mvn -B package` in `engine/`, run the jar, and set
   `AUDIT_ENGINE_URL` on the Vercel project. Nothing else changes.

## Where the numbers come from

Nothing is typed. CI publishes `metrics.json` to the `metrics` branch of this repo from the
Jest, Surefire, JaCoCo and Playwright reports. The app serves it at `/api/v1/ci`, `/status`
prints it, and the portfolio reads it live from there.

## Access

- GitHub: repo `moamen-altanahy/ux-audit-tool`, portfolio `moamen-altanahy/moamen-altanahy.github.io`.
- Vercel: project id and team id above.
- Neon: project `ux-audit-tool` (`purple-frost-75776322`), databases `neondb` (production),
  `uxaudit_test`, `uxaudit_restore`.
- Credentials lived in the previous lane's `~/.secrets/` and are not in this repo. Whoever
  continues needs a GitHub token with repo scope, a Vercel token for that team, and the Neon
  connection strings; the owner can re-issue all three.

## Traps worth knowing

- Build in a scratch directory, not on the shared volume: `node_modules` installs are unusably
  slow there.
- Point local test runs at `uxaudit_test`. The Jest and Playwright suites truncate the database
  they are given, and running them against `DATABASE_URL` wipes production.
- The engine jar is committed nowhere; build it.
- The screenshot and recording specs (`e2e/screenshots.spec.ts`, `e2e/demo.spec.ts`) are
  excluded from CI on purpose: they write files and need a real engine.
