import { NextResponse } from 'next/server';
import { getAudit } from '@/lib/audits-repo';
import { AppError } from '@/lib/errors';
import { errorResponse, jsonResponse, requestId } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const reqId = requestId(request);
  try {
    const { id } = await context.params;
    if (!UUID.test(id)) {
      throw new AppError('BAD_REQUEST', 'That is not a valid audit id.');
    }
    const audit = await getAudit(id);
    if (!audit) {
      throw new AppError('NOT_FOUND', 'No audit with that id.');
    }
    return jsonResponse({ audit, requestId: reqId }, { headers: { 'X-Request-Id': reqId } });
  } catch (error) {
    return errorResponse(error, reqId);
  }
}
