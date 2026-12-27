import { NextResponse } from 'next/server';
import { getMetrics, getOperatorSnapshot } from '@/lib/audits-repo';
import { recentAuditEvents, recordAuditEvent } from '@/lib/audit-log';
import { engineHealth } from '@/lib/engine';
import { pingDatabase } from '@/lib/db';
import { env } from '@/lib/env';
import { clientHash, errorResponse, jsonResponse, requireAdmin, requestId } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const reqId = requestId(request);
  try {
    requireAdmin(request);
    const [metrics, snapshot, events, db, engine] = await Promise.all([
      getMetrics(),
      getOperatorSnapshot(),
      recentAuditEvents(25),
      pingDatabase(),
      engineHealth()
    ]);
    await recordAuditEvent({
      action: 'admin.viewed',
      actor: 'admin',
      ipHash: clientHash(request),
      meta: { requestId: reqId }
    });
    return jsonResponse(
      {
        metrics,
        snapshot,
        events,
        health: { db, engine },
        config: {
          environment: env.deploymentEnv,
          version: env.version,
          rateLimitPerHour: env.rateLimitPerHour,
          rateLimitPerMinute: env.rateLimitPerMinute,
          cacheTtlMinutes: env.cacheTtlMinutes,
          engineUrl: env.engineUrl
        },
        requestId: reqId
      },
      { headers: { 'X-Request-Id': reqId } }
    );
  } catch (error) {
    return errorResponse(error, reqId);
  }
}
