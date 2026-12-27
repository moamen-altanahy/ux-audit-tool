---
title: UX Audit Engine
emoji: 🔍
colorFrom: gray
colorTo: teal
sdk: docker
app_port: 7860
pinned: false
license: mit
short_description: Accessibility and UX audit engine (Spring Boot)
---

# UX Audit Engine

Spring Boot service behind the [UX Audit Tool](https://github.com/moamen-altanahy/ux-audit-tool).
It receives an HTML document plus a viewport, parses the markup and its CSS, runs eleven
accessibility and UX rules, and returns findings with the selector, the measured values and a
snippet for each one.

- `POST /v1/audit` with `{"url": "...", "html": "...", "viewport": "desktop|mobile"}`
- `GET /v1/rules` for the rule catalog
- `GET /healthz` for liveness, version and JVM facts

Detection only: the wording of each finding and the fix live in the web application's catalog, so
the same engine can serve another interface without its copy drifting.
