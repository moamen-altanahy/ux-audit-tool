import { NextResponse } from 'next/server';
import { getAudit } from '@/lib/audits-repo';
import { recordAuditEvent } from '@/lib/audit-log';
import { AppError } from '@/lib/errors';
import { clientHash, errorResponse, jsonResponse, requestId } from '@/lib/http';
import { auditToMarkdown } from '@/lib/markdown';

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
    const format = new URL(request.url).searchParams.get('format') ?? 'markdown';
    if (format !== 'markdown' && format !== 'json') {
      throw new AppError('BAD_REQUEST', 'format must be markdown or json.');
    }
    const audit = await getAudit(id);
    if (!audit) {
      throw new AppError('NOT_FOUND', 'No audit with that id.');
    }
    await recordAuditEvent({
      action: 'audit.exported',
      ipHash: clientHash(request),
      subject: audit.url,
      meta: { auditId: audit.id, format }
    });

    if (format === 'json') {
      return jsonResponse(audit, {
        headers: {
          'X-Request-Id': reqId,
          'Content-Disposition': `attachment; filename="audit-${audit.id}.json"`
        }
      });
    }

    const markdown = auditToMarkdown(audit);
    return new NextResponse(markdown, {
      status: 200,
      headers: {
        'Content-Type': 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="audit-${audit.id}.md"`,
        'X-Request-Id': reqId,
        'Cache-Control': 'no-store'
      }
    });
  } catch (error) {
    return errorResponse(error, reqId);
  }
}
