import { defineConfig, devices } from '@playwright/test';

/**
 * Recording configuration: one browser, one worker, video on, so the whole
 * walkthrough lands in a single file that can be turned into the explainer.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
const FIXTURE_PORT = Number(process.env.FIXTURE_PORT ?? 4321);
const ENGINE_PORT = Number(process.env.ENGINE_PORT ?? 8090);
const javaBin = process.env.JAVA_BIN ?? 'java';

export default defineConfig({
  testDir: './e2e',
  testMatch: /demo\.spec\.ts/,
  timeout: 180_000,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    viewport: { width: 1280, height: 800 },
    video: { mode: 'on', size: { width: 1280, height: 800 } },
    trace: 'off'
  },
  projects: [{ name: 'demo', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  outputDir: 'test-results/demo',
  webServer: [
    {
      command: 'node e2e/fixture-server.mjs',
      port: FIXTURE_PORT,
      reuseExistingServer: true,
      env: { FIXTURE_PORT: String(FIXTURE_PORT) }
    },
    {
      command: `${javaBin} -jar engine/target/ux-audit-engine-1.0.0.jar --server.port=${ENGINE_PORT}`,
      port: ENGINE_PORT,
      reuseExistingServer: true,
      timeout: 120_000
    },
    {
      command: 'npm --prefix web run start',
      port: PORT,
      reuseExistingServer: true,
      timeout: 120_000,
      env: {
        PORT: String(PORT),
        DATABASE_URL: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? '',
        AUDIT_ENGINE_URL: `http://127.0.0.1:${ENGINE_PORT}`,
        ALLOW_PRIVATE_TARGETS: 'true',
        ADMIN_TOKEN: process.env.ADMIN_TOKEN ?? 'demo-admin-token',
        APP_VERSION: '1.0.0',
        RATE_LIMIT_PER_MINUTE: '50',
        RATE_LIMIT_PER_HOUR: '200',
        CACHE_TTL_MINUTES: '0'
      }
    }
  ]
});
