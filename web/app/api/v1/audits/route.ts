import { NextResponse } from 'next/server';
import { createAudit } from '@/lib/audit-service';
import { listAudits } from '@/lib/audits-repo';
import { AppError } from '@/lib/errors';
import { clientHash, errorResponse, jsonResponse, readJson, requestId } from '@/lib/http';
import { createAuditSchema } from '@/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  const reqId = requestId(request);
  try {
    const body = await readJson(request);
    const parsed = createAuditSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError('BAD_REQUEST', 'The request body is not valid.', {
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message
        }))
      });
    }

    const result = await createAudit({
      rawUrl: parsed.data.url,
      viewport: parsed.data.viewport,
      clientHash: clientHash(request),
      requestId: reqId
    });

    return jsonResponse(
      {
        audit: result.audit,
        cacheHit: result.cacheHit,
        requestId: reqId
      },
      {
        status: result.cacheHit ? 200 : 201,
        headers: {
          'X-Request-Id': reqId,
          Location: `/api/v1/audits/${result.audit.id}`
        }
      }
    );
  } catch (error) {
    return errorResponse(error, reqId);
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  const reqId = requestId(request);
  try {
    const url = new URL(request.url);
    const limit = Number(url.searchParams.get('limit') ?? '20');
    const cursor = url.searchParams.get('cursor');
    const q = url.searchParams.get('q');
    const status = url.searchParams.get('status');
    if (status && status !== 'complete' && status !== 'failed') {
      throw new AppError('BAD_REQUEST', 'status must be complete or failed.');
    }
    const result = await listAudits({
      limit: Number.isFinite(limit) ? limit : 20,
      cursor,
      q,
      status: status as 'complete' | 'failed' | null
    });
    return jsonResponse({ ...result, requestId: reqId }, { headers: { 'X-Request-Id': reqId } });
  } catch (error) {
    return errorResponse(error, reqId);
  }
}
