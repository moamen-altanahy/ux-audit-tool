import { expect, test } from '@playwright/test';

/**
 * The walkthrough that becomes the explainer video: one continuous session,
 * real engine, real database, no mocks.
 */
const FIXTURE_URL = `http://127.0.0.1:${process.env.FIXTURE_PORT ?? 4321}/bad-page`;

test('explainer walkthrough', async ({ page }) => {
  // 1. The offer.
  await page.goto('/');
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(2000);
  await page.mouse.wheel(0, -500);

  // 2. Submit a page.
  await page.getByLabel('Page URL').fill(FIXTURE_URL);
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Run audit' }).click();
  await page.waitForURL(/\/runs\/[0-9a-f-]{36}/, { timeout: 45_000 });
  await page.waitForTimeout(2500);

  // 3. The score and the counts.
  await expect(page.getByText('Findings', { exact: false }).first()).toBeVisible();
  await page.waitForTimeout(2000);

  // 4. Open the first finding: evidence and fix.
  const first = page.locator('details.finding').first();
  await first.locator('summary').click();
  await page.waitForTimeout(3000);
  await page.locator('.evidence').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, 420);
  await page.waitForTimeout(2500);

  // 5. A second finding, to show it is a list not a single verdict.
  const second = page.locator('details.finding').nth(1);
  await second.locator('summary').click();
  await page.waitForTimeout(2500);

  // 6. Filter to the blocking findings only.
  await page.getByRole('link', { name: 'High', exact: true }).click();
  await page.waitForURL(/filter=high/);
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(2000);

  // 7. The export a client can attach to a ticket.
  await page.goto('/runs');
  await page.waitForTimeout(2500);

  // 8. Health, so the operational side is visible too.
  await page.goto('/status');
  await page.waitForTimeout(3000);

  // 9. The case study this came from.
  await page.goto('/case-study');
  await page.waitForTimeout(2500);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(2500);
});
