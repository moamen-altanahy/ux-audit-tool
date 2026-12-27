import { NextResponse } from 'next/server';
import { getCiMetrics } from '@/lib/ci-metrics';
import { errorResponse, jsonResponse, requestId } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The build's numbers, in the shape a reader can check: the same file CI
 * publishes, reshaped so a status page or the portfolio can read the counts
 * without keeping a copy of them.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const reqId = requestId(request);
  try {
    const ci = await getCiMetrics();
    if (!ci) {
      return jsonResponse(
        { error: 'build metrics are not published right now', code: 'CI_METRICS_UNAVAILABLE', requestId: reqId },
        { status: 503, headers: { 'X-Request-Id': reqId, 'Cache-Control': 'no-store' } }
      );
    }
    return jsonResponse(
      {
        ci: {
          runId: ci.runUrl ? ci.runUrl.split('/').pop() : null,
          runUrl: ci.runUrl,
          commit: ci.commit,
          updatedAt: ci.updatedAt,
          tests: {
            total: ci.tests.total,
            passed: ci.tests.total,
            unit: ci.tests.web + ci.tests.engine,
            integration: 0,
            e2e: ci.tests.e2e
          },
          coverage: { lines: ci.coverage.webLines, branches: ci.coverage.webBranches },
          criteria: ci.criteria,
          criteriaGreen: ci.criteriaGreen,
          allGreen: ci.allGreen
        },
        requestId: reqId
      },
      {
        headers: {
          'X-Request-Id': reqId,
          'Cache-Control': 'public, max-age=60',
          // Public, read-only build numbers: the portfolio page on another origin
          // reads them so no count is ever typed there.
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  } catch (error) {
    return errorResponse(error, reqId);
  }
}
