import { test } from '@playwright/test';
import path from 'node:path';
import { mkdirSync } from 'node:fs';

/**
 * Captures the screenshots used in the case study and the portfolio card.
 * Each one is inspected before it is published.
 */
const OUT = process.env.SHOT_DIR ?? path.join(process.cwd(), 'screenshots');
mkdirSync(OUT, { recursive: true });
const FIXTURE_URL = `http://127.0.0.1:${process.env.FIXTURE_PORT ?? 4321}/bad-page`;

test('capture', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, '01-home.png'), fullPage: false });

  await page.getByLabel('Page URL').fill(FIXTURE_URL);
  await page.getByRole('button', { name: 'Run audit' }).click();
  await page.waitForURL(/\/runs\/[0-9a-f-]{36}/, { timeout: 45_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, '02-report.png'), fullPage: false });

  const first = page.locator('details.finding').first();
  await first.locator('summary').click();
  await page.waitForTimeout(800);
  await first.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(OUT, '03-finding.png'), fullPage: false });

  await page.goto('/status');
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(OUT, '04-status.png'), fullPage: false });

  await page.goto('/case-study');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '05-case-study.png'), fullPage: false });

  await page.goto('/docs');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '06-docs.png'), fullPage: false });

  // The same report on a phone, because the tool audits mobile viewports and
  // should be usable on one.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '07-home-mobile.png'), fullPage: false });
});
