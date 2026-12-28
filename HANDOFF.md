# Handoff: what is done, what is left

Written 28 December 2026 by the build lane, an hour before it expired. Read this with
`docs/runbook.md`.

## State

Project 24, the accessibility and UX audit tool, is built, tested, deployed and published.
Eight of the nine production items are done. The ninth is **automatic deploy and a working
staging environment**: production deploys itself on every push to `main` (Vercel is connected
to this repo with the project root pinned to `web/`), and **staging does not exist yet**.

## The one blocker

The audit engine is a Spring Boot service on Java 21 and needs a host that keeps a JVM
running. There is no such host yet: Render requires a payment card and the card form would not
submit, Hugging Face Docker Spaces are paid, and the other free JVM hosts require a card too.
Until a host exists, `AUDIT_ENGINE_URL` in the Vercel project points at a placeholder, so
`/api/v1/health` answers 503 and a brand new submission cannot be measured on the live site.
Stored runs still open and print their full reports.

## Exact next steps, in order

1. Get any JVM host and run `engine/target/ux-audit-engine-1.0.0.jar` (or build it with
   `mvn -B package` in `engine/`). It needs no database. It must answer `GET /health` and
   `POST /audit`.
2. Set the Vercel environment variable `AUDIT_ENGINE_URL` on project `ux-audit-tool`
   (project id `prj_thvWazVHceXUWdPSG45AQVT9XYUb`, team `team_HIE6wZW0Wa1CWX9DLQr3hb7k`) and
   redeploy. Confirm `https://ux-audit-tool-xi.vercel.app/api/v1/health` returns 200.
3. Run one live audit end to end through the deployed site, not locally.
4. Stand up staging: a second Vercel deployment on its own Neon database (`uxaudit_test`),
   with its own `AUDIT_ENGINE_URL`. When it answers, add `STAGING_URL` to the metrics step in
   `.github/workflows/ci.yml`; the deploy row in `scripts/metrics.mjs` only goes green when
   that variable is set, by design.
5. Update the portfolio: `audit-scores.json` entry `ux-audit-tool` (currently 8 of 9, with
   `ci_staging` pending) and `production.json` axis `staging` (currently pending with a note),
   then run `node tools/verify-production.mjs` in the portfolio repo.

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
