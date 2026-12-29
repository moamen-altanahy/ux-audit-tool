import { NextResponse } from 'next/server';
import { engineHealth } from '@/lib/engine';
import { pingDatabase } from '@/lib/db';
import { env } from '@/lib/env';
import { errorResponse, jsonResponse, requestId } from '@/lib/http';
import { logInfo } from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const reqId = requestId(request);
  try {
    const [db, engine] = await Promise.all([pingDatabase(), engineHealth()]);
    const healthy = db.ok && engine.ok;
    logInfo('health_checked', { healthy, dbOk: db.ok, engineOk: engine.ok, requestId: reqId });
    return jsonResponse(
      {
        status: healthy ? 'ok' : 'degraded',
        checks: {
          database: { ok: db.ok, latencyMs: db.latencyMs, error: db.error ?? null },
          engine: {
            ok: engine.ok,
            latencyMs: engine.latencyMs,
            version: engine.version ?? null,
            error: engine.error ?? null,
            // mode 'local' means the app runs the audit itself in TypeScript and
            // no Spring Boot host is configured; hosted is true only for a
            // configured, answering Java service.
            mode: engine.mode,
            hosted: engine.hosted,
            note: engine.note
          }
        },
        version: env.version,
        gitSha: env.gitSha,
        environment: env.deploymentEnv,
        time: new Date().toISOString(),
        requestId: reqId
      },
      {
        status: healthy ? 200 : 503,
        headers: { 'X-Request-Id': reqId, 'Cache-Control': 'no-store' }
      }
    );
  } catch (error) {
    return errorResponse(error, reqId);
  }
}
