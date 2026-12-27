import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3100);
const FIXTURE_PORT = Number(process.env.FIXTURE_PORT ?? 4321);
const ENGINE_PORT = Number(process.env.ENGINE_PORT ?? 8090);

const databaseUrl = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? '';
const javaBin = process.env.JAVA_BIN ?? 'java';
const engineJar =
  process.env.ENGINE_JAR ?? 'engine/target/ux-audit-engine-1.0.0.jar';

export default defineConfig({
  testDir: './e2e',
  // Recording and screenshot capture run on a developer machine against a real
  // engine and write outside the repo; they are not part of the CI suite.
  testIgnore: ['**/screenshots.spec.ts', '**/demo.spec.ts'],
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/e2e.json' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }
  ],
  webServer: [
    {
      command: 'node e2e/fixture-server.mjs',
      port: FIXTURE_PORT,
      reuseExistingServer: !process.env.CI,
      env: { FIXTURE_PORT: String(FIXTURE_PORT) }
    },
    {
      command: `${javaBin} -jar ${engineJar} --server.port=${ENGINE_PORT}`,
      port: ENGINE_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000
    },
    {
      command: 'npm --prefix web run start',
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        PORT: String(PORT),
        DATABASE_URL: databaseUrl,
        AUDIT_ENGINE_URL: `http://127.0.0.1:${ENGINE_PORT}`,
        ALLOW_PRIVATE_TARGETS: 'true',
        ADMIN_TOKEN: process.env.ADMIN_TOKEN ?? 'e2e-admin-token',
        APP_VERSION: process.env.APP_VERSION ?? 'e2e',
        RATE_LIMIT_PER_MINUTE: '50',
        RATE_LIMIT_PER_HOUR: '200',
        CACHE_TTL_MINUTES: '0'
      }
    }
  ]
});
