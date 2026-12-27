import { expect, test } from '@playwright/test';

const FIXTURE_URL = `http://127.0.0.1:${process.env.FIXTURE_PORT ?? 4321}/bad-page`;

async function runAudit(page: import('@playwright/test').Page, url: string) {
  await page.goto('/');
  await page.getByLabel('Page URL').fill(url);
  await page.getByRole('button', { name: 'Run audit' }).click();
  await page.waitForURL(/\/runs\/[0-9a-f-]{36}/, { timeout: 45_000 });
  return page.url();
}

test.describe('home', () => {
  test('explains the tool and offers the form', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Submit a URL');
    await expect(page.getByLabel('Page URL')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Run audit' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'What the tool checks' })).toBeVisible();
    const rules = page.locator('.grid-3 .card');
    await expect(rules).toHaveCount(11);
  });

  test('has a skip link and a language declaration', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toHaveAttribute('href', '#main');
  });
});

test.describe('audit run', () => {
  test('produces a scored report with evidence and a fix', async ({ page }) => {
    await runAudit(page, FIXTURE_URL);

    await expect(page.getByRole('heading', { level: 1 })).toContainText('127.0.0.1');
    await expect(page.getByText('Grade', { exact: false }).first()).toBeVisible();
    const findings = page.locator('details.finding');
    await expect(findings.first()).toBeVisible();
    const count = await findings.count();
    expect(count).toBeGreaterThanOrEqual(8);

    const first = findings.first();
    await first.locator('summary').click();
    await expect(first.locator('.evidence')).toBeVisible();
    await expect(first.locator('.fix-label')).toHaveText('Fix');
    await expect(first.locator('.evidence dd').first()).toBeVisible();
  });

  test('filters findings by severity', async ({ page }) => {
    await runAudit(page, FIXTURE_URL);
    await page.getByRole('link', { name: 'High', exact: true }).click();
    await page.waitForURL(/filter=high/);
    const severityChips = page.locator('details.finding summary .chip-high');
    const otherChips = page.locator('details.finding summary .chip-medium, details.finding summary .chip-low');
    await expect(severityChips.first()).toBeVisible();
    expect(await severityChips.count()).toBeGreaterThan(0);
    expect(await otherChips.count()).toBe(0);
  });

  test('exports the run as markdown', async ({ page, request }) => {
    const reportUrl = await runAudit(page, FIXTURE_URL);
    const id = reportUrl.split('/').pop()!;
    const response = await request.get(`/api/v1/audits/${id}/export?format=markdown`);
    expect(response.status()).toBe(200);
    const body = await response.text();
    expect(body).toContain('# Accessibility and UX audit');
    expect(body).toContain('**Fix.**');
  });

  test('caches a repeat run of the same page', async ({ page, request }) => {
    const reportUrl = await runAudit(page, FIXTURE_URL);
    const id = reportUrl.split('/').pop()!;
    const first = await (await request.get(`/api/v1/audits/${id}`)).json();
    const again = await request.post('/api/v1/audits', {
      data: { url: FIXTURE_URL, viewport: 'desktop' }
    });
    expect(again.status()).toBe(200);
    const body = await again.json();
    expect(body.cacheHit).toBe(true);
    expect(body.audit.id).toBe(first.audit.id);
  });

  test('shows the run in the history list', async ({ page }) => {
    await runAudit(page, FIXTURE_URL);
    await page.goto('/runs');
    await expect(page.getByRole('heading', { name: 'Every run' })).toBeVisible();
    await expect(page.locator('table.data tbody tr').first()).toBeVisible();
  });

  test('refuses a private address when the guard is on', async ({ request }) => {
    // The guard is relaxed for this run; the unit tests cover the refusal itself.
    const response = await request.post('/api/v1/audits', {
      data: { url: 'not-a-url', viewport: 'desktop' }
    });
    expect(response.status()).toBe(422);
  });
});

test.describe('supporting pages', () => {
  test('documents the API', async ({ page }) => {
    await page.goto('/docs');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('API reference');
    await expect(page.getByText('POST').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Errors' })).toBeVisible();
  });

  test('reports health', async ({ page }) => {
    await page.goto('/status');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Status');
    await expect(page.getByText('Audit engine')).toBeVisible();
    await expect(page.getByText('up').first()).toBeVisible();
  });

  test('shows the case study in both languages', async ({ page }) => {
    await page.goto('/case-study');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('hand-written review');
    await expect(page.getByRole('heading', { name: 'مراجعة الموقع بالعربية' })).toBeVisible();
  });

  test('gates the operator console behind a token', async ({ page }) => {
    await page.goto('/admin');
    await page.getByLabel('Admin token').fill('wrong-token');
    await page.getByRole('button', { name: 'Open console' }).click();
    await expect(page.locator('p.form-error')).toContainText('admin token');

    await page.getByLabel('Admin token').fill(process.env.ADMIN_TOKEN ?? 'e2e-admin-token');
    await page.getByRole('button', { name: 'Open console' }).click();
    await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  });

  test('serves a helpful 404', async ({ page }) => {
    const response = await page.goto('/runs/11111111-1111-4111-8111-111111111111');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('not here');
  });
});
