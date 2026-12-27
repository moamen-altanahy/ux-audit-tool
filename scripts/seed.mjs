#!/usr/bin/env node
/**
 * Seed script: produces realistic runs so the reports, the metrics endpoint and
 * the operator console have something to show, including error and limit cases.
 *
 * It talks to the public API, exactly like a client would:
 *   BASE_URL=https://ux-audit-tool.vercel.app node scripts/seed.mjs
 */
const baseUrl = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const adminToken = process.env.ADMIN_TOKEN ?? '';

const targets = [
  { url: 'https://communityharvest.org/', viewport: 'desktop' },
  { url: 'https://communityharvest.org/volunteer', viewport: 'desktop' },
  { url: 'https://communityharvest.org/give', viewport: 'mobile' },
  { url: 'https://example.org/', viewport: 'desktop' },
  { url: 'https://www.w3.org/WAI/', viewport: 'desktop' },
  // Error cases, stored as failed runs on purpose.
  { url: 'https://communityharvest.org/this-page-does-not-exist', viewport: 'desktop' },
  { url: 'ftp://example.org/', viewport: 'desktop' }
];

async function createAudit(target) {
  const started = Date.now();
  const response = await fetch(`${baseUrl}/api/v1/audits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(target)
  });
  const body = await response.json().catch(() => null);
  const ms = Date.now() - started;
  const label = `${response.status} ${target.url}`;
  if (response.ok) {
    console.log(
      `ok   ${label} → score ${body.audit.score} (${body.audit.counts.total} findings, cache=${body.cacheHit}) in ${ms} ms`
    );
  } else {
    console.log(`fail ${label} → ${body?.error?.code ?? 'unknown'} in ${ms} ms`);
  }
  return response.status;
}

async function main() {
  console.log(`seeding ${baseUrl}`);
  for (const target of targets) {
    await createAudit(target);
    await new Promise((resolve) => setTimeout(resolve, 400));
  }

  if (adminToken) {
    const overview = await fetch(`${baseUrl}/api/v1/admin/overview`, {
      headers: { 'x-admin-token': adminToken }
    });
    if (overview.ok) {
      const data = await overview.json();
      console.log(
        `metrics: ${data.metrics.totalAudits} runs, p50 ${data.metrics.latency.p50} ms, ` +
          `cache ${data.metrics.cacheHitRate}%, errors ${data.snapshot.errors.length}`
      );
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
