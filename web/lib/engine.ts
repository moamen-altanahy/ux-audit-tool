import { z } from 'zod';
import { env } from './env';
import { AppError } from './errors';
import { logWarn } from './logger';
import { runLocalAudit, TS_ENGINE_VERSION } from './engine-ts';

const engineFindingSchema = z.object({
  ruleId: z.string(),
  category: z.enum(['accessibility', 'ux']),
  severity: z.enum(['high', 'medium', 'low']),
  wcag: z.string().nullable().optional(),
  selector: z.string().nullable().optional(),
  snippet: z.string().nullable().optional(),
  elementCount: z.number().int().nonnegative().optional(),
  measured: z
    .record(z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(z.union([z.string(), z.number()]))]))
    .optional(),
  message: z.string().optional()
});

const engineResponseSchema = z.object({
  findings: z.array(engineFindingSchema),
  meta: z.object({
    elementsScanned: z.number().int().nonnegative(),
    rulesRun: z.number().int().nonnegative(),
    durationMs: z.number().int().nonnegative(),
    engineVersion: z.string().optional(),
    truncated: z.boolean().optional()
  })
});

export type EngineFinding = z.infer<typeof engineFindingSchema>;
export type EngineResult = z.infer<typeof engineResponseSchema>;

export interface EngineHealth {
  ok: boolean;
  latencyMs: number | null;
  version?: string;
  error?: string;
  checkedAt: string;
  /** 'remote' is the Spring Boot service; 'local' is the TypeScript engine in this app. */
  mode: 'remote' | 'local';
  /** True only when a Spring Boot engine URL is configured and answering. */
  hosted: boolean;
  /** Plain statement of where the audit runs, for whoever reads the health page. */
  note: string;
}

export function engineMode(): 'remote' | 'local' {
  return env.engineUrl.length > 0 ? 'remote' : 'local';
}

let healthCache: { value: EngineHealth; expires: number } | null = null;

async function withTimeout<T>(work: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await work(controller.signal);
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AppError('ENGINE_TIMEOUT', 'The audit engine did not answer in time.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function engineHealth(force = false): Promise<EngineHealth> {
  if (engineMode() === 'local') {
    // No Spring Boot host is configured. The audit still runs, here in the app,
    // and this says exactly that rather than reporting a service as down.
    return {
      ok: true,
      latencyMs: 0,
      version: TS_ENGINE_VERSION,
      checkedAt: new Date().toISOString(),
      mode: 'local',
      hosted: false,
      note:
        'No Spring Boot engine host is configured, so audits run in the TypeScript engine inside this app. The Java service is self-hostable from engine/ with Docker.'
    };
  }
  const now = Date.now();
  if (!force && healthCache && healthCache.expires > now) {
    return healthCache.value;
  }
  const started = Date.now();
  let value: EngineHealth;
  try {
    const response = await withTimeout(
      (signal) => fetch(`${env.engineUrl}/healthz`, { signal, cache: 'no-store' }),
      5000
    );
    if (!response.ok) {
      value = {
        ok: false,
        latencyMs: Date.now() - started,
        error: `HTTP ${response.status}`,
        checkedAt: new Date().toISOString(),
        mode: 'remote',
        hosted: false,
        note: 'AUDIT_ENGINE_URL is set but the Spring Boot engine is not answering, so audits are failing.'
      };
    } else {
      const body = (await response.json()) as { version?: string; status?: string };
      value = {
        ok: body.status === 'UP' || body.status === 'ok' || body.status === undefined,
        latencyMs: Date.now() - started,
        version: body.version,
        checkedAt: new Date().toISOString(),
        mode: 'remote',
        hosted: true,
        note: 'Audits run in the Spring Boot engine at AUDIT_ENGINE_URL.'
      };
    }
  } catch (error) {
    value = {
      ok: false,
      latencyMs: null,
      error: error instanceof Error ? error.message : 'unreachable',
      checkedAt: new Date().toISOString(),
      mode: 'remote',
      hosted: false,
      note: 'AUDIT_ENGINE_URL is set but the Spring Boot engine is not answering, so audits are failing.'
    };
  }
  healthCache = { value, expires: now + 30_000 };
  return value;
}

export function resetEngineHealthCache(): void {
  healthCache = null;
}

export async function warmEngine(): Promise<void> {
  try {
    await engineHealth(true);
  } catch (error) {
    logWarn('engine_warm_failed', { error: error instanceof Error ? error.message : 'unknown' });
  }
}

/**
 * Send the fetched document to the Spring Boot audit engine. The engine owns
 * detection; this service owns orchestration, scoring and storage.
 */
export async function runEngineAudit(input: {
  url: string;
  html: string;
  viewport: 'desktop' | 'mobile';
}): Promise<EngineResult> {
  if (engineMode() === 'local') {
    const local = runLocalAudit({ url: input.url, html: input.html, viewport: input.viewport });
    return {
      findings: local.findings,
      meta: {
        elementsScanned: local.meta.elementsScanned,
        rulesRun: local.meta.rulesRun,
        durationMs: local.meta.durationMs,
        engineVersion: local.meta.engineVersion,
        truncated: local.meta.truncated
      }
    };
  }
  const started = Date.now();
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await withTimeout(
        (signal) =>
          fetch(`${env.engineUrl}/v1/audit`, {
            method: 'POST',
            signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              url: input.url,
              html: input.html,
              viewport: input.viewport
            })
          }),
        env.engineTimeoutMs
      );

      if (response.status === 429) {
        throw new AppError('ENGINE_UNAVAILABLE', 'The audit engine is busy. Try again shortly.');
      }
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new AppError('ENGINE_UNAVAILABLE', `The audit engine rejected the page (HTTP ${response.status}).`, {
          engineBody: text.slice(0, 300)
        });
      }

      const parsed = engineResponseSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new AppError('ENGINE_UNAVAILABLE', 'The audit engine returned an unexpected payload.', {
          issues: parsed.error.issues.slice(0, 5)
        });
      }
      return parsed.data;
    } catch (error) {
      lastError = error;
      const retryable =
        error instanceof AppError ? error.code === 'ENGINE_TIMEOUT' || error.code === 'ENGINE_UNAVAILABLE' : true;
      if (attempt === 2 || !retryable) break;
      // A sleeping free-tier container needs a moment to come back up.
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
  }

  if (lastError instanceof AppError) {
    // Keep the specific reason (timeout, busy, bad payload) instead of flattening
    // every failure into "unreachable".
    throw lastError;
  }
  throw new AppError('ENGINE_UNAVAILABLE', 'The audit engine is not reachable right now.', {
    afterMs: Date.now() - started
  });
}
