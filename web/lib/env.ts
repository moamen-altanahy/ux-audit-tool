/**
 * Runtime configuration. Values are read lazily so tests can change them.
 */
function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const env = {
  get databaseUrl(): string {
    return process.env.DATABASE_URL ?? '';
  },
  /**
   * Where the Spring Boot engine runs, when one is configured. Empty means the
   * app audits with its own TypeScript implementation; the health endpoint says
   * so plainly instead of pretending a service is up.
   */
  get engineUrl(): string {
    const raw = (process.env.AUDIT_ENGINE_URL ?? '').trim().replace(/\/+$/, '');
    if (raw.length === 0 || raw.toLowerCase().includes('placeholder')) return '';
    return raw;
  },
  get adminToken(): string {
    return process.env.ADMIN_TOKEN ?? '';
  },
  get ipHashSalt(): string {
    return process.env.IP_HASH_SALT ?? 'ux-audit-salt';
  },
  get rateLimitPerHour(): number {
    return num('RATE_LIMIT_PER_HOUR', 10);
  },
  get rateLimitPerMinute(): number {
    return num('RATE_LIMIT_PER_MINUTE', 3);
  },
  get cacheTtlMinutes(): number {
    return num('CACHE_TTL_MINUTES', 1440);
  },
  get fetchTimeoutMs(): number {
    return num('FETCH_TIMEOUT_MS', 12000);
  },
  get maxPageBytes(): number {
    return num('MAX_PAGE_BYTES', 2_000_000);
  },
  get engineTimeoutMs(): number {
    return num('ENGINE_TIMEOUT_MS', 45000);
  },
  get version(): string {
    return process.env.APP_VERSION ?? 'dev';
  },
  get gitSha(): string {
    return process.env.GIT_SHA ?? 'local';
  },
  /**
   * Test-only seam: end-to-end runs audit a fixture served on localhost, which
   * the SSRF guard would otherwise refuse. Never set this in production.
   */
  get allowPrivateTargets(): boolean {
    return process.env.ALLOW_PRIVATE_TARGETS === 'true';
  },
  get deploymentEnv(): string {
    return process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? 'development';
  }
};

export function assertRuntimeConfig(): void {
  if (!env.databaseUrl) {
    throw new Error('DATABASE_URL is not configured');
  }
}
