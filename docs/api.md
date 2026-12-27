# API reference

The full reference, with request and response examples for every endpoint, is rendered by the app at
**`/docs`**. This file is the short version for anyone reading the repository.

Base URL: the deployment origin. All responses are JSON except the Markdown export.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/audits` | create an audit for one public page |
| `GET` | `/api/v1/audits` | list runs (`limit`, `cursor`, `q`, `status`) |
| `GET` | `/api/v1/audits/{id}` | one run with all findings |
| `GET` | `/api/v1/audits/{id}/export` | `format=markdown` or `format=json` |
| `GET` | `/api/v1/rules` | the rule catalog with fixes and WCAG references |
| `GET` | `/api/v1/metrics` | latency percentiles, cache rate, top rules |
| `GET` | `/api/v1/health` | database and engine health, version, environment |
| `POST` | `/api/v1/engine/warm` | wake a sleeping engine before the first run |
| `GET` | `/api/v1/admin/overview` | operator view, requires `x-admin-token` |

### Create an audit

```bash
curl -s -X POST https://ux-audit-tool.vercel.app/api/v1/audits \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://communityharvest.org/volunteer","viewport":"desktop"}'
```

```json
{
  "audit": {
    "id": "9d0f5a1e-...",
    "url": "https://communityharvest.org/volunteer",
    "status": "complete",
    "score": 62,
    "grade": "D",
    "counts": { "high": 3, "medium": 4, "low": 2, "total": 9 },
    "findings": [
      {
        "ruleId": "contrast",
        "title": "Text contrast is below WCAG AA",
        "severity": "high",
        "wcag": "1.4.3",
        "selector": "body > div.site-nav > a:nth-of-type(1)",
        "measured": { "ratio": 3.93, "required": 4.5, "foreground": "#ffffff", "background": "#e27226" },
        "fix": "Darken the text or lighten the background until the ratio is at least 4.5:1 ..."
      }
    ],
    "engineMs": 96,
    "fetchMs": 611,
    "totalMs": 1043
  },
  "cacheHit": false,
  "requestId": "req_..."
}
```

`201` for a fresh run, `200` when a stored run inside the cache window answers instead.

### Errors

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `BAD_REQUEST` | malformed JSON, wrong content type, unknown parameter |
| 422 | `INVALID_URL` | not an http(s) URL, or credentials embedded in it |
| 422 | `BLOCKED_TARGET` | local, private or metadata address, or a non-standard port |
| 422 | `UPSTREAM_STATUS` | the target answered with an error, a loop, or non-HTML |
| 422 | `UPSTREAM_TOO_LARGE` | the page exceeds the byte cap |
| 429 | `RATE_LIMITED` | the per-minute or per-hour window is full, `Retry-After` is set |
| 503 | `ENGINE_UNAVAILABLE` | the engine is down, busy, or returned an unexpected payload |
| 504 | `ENGINE_TIMEOUT` | the engine did not answer in 45 s |
| 500 | `INTERNAL` | anything else; the client gets a plain sentence, the detail goes to the log |

Every response carries `X-Request-Id`, and the same id appears in the JSON log line and in the
`errors` row.
