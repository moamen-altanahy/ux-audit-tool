import { NextResponse } from 'next/server';
import { getMetrics } from '@/lib/audits-repo';
import { errorResponse, jsonResponse, requestId } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const reqId = requestId(request);
  try {
    const metrics = await getMetrics();
    return jsonResponse(
      { metrics, requestId: reqId },
      { headers: { 'X-Request-Id': reqId, 'Cache-Control': 'public, max-age=30' } }
    );
  } catch (error) {
    return errorResponse(error, reqId);
  }
}
