import { NextResponse } from 'next/server';
import { engineHealth, warmEngine } from '@/lib/engine';
import { jsonResponse } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Called by the browser as soon as the home page loads, so a sleeping audit
 * engine starts its cold boot while the person is still typing the URL.
 */
export async function POST(): Promise<NextResponse> {
  const before = await engineHealth();
  if (!before.ok) {
    void warmEngine();
  }
  return jsonResponse({
    ok: before.ok,
    latencyMs: before.latencyMs,
    version: before.version ?? null,
    warming: !before.ok
  });
}

export async function GET(): Promise<NextResponse> {
  const health = await engineHealth();
  return jsonResponse({
    ok: health.ok,
    latencyMs: health.latencyMs,
    version: health.version ?? null,
    checkedAt: health.checkedAt
  });
}
