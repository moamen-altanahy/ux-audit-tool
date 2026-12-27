import { NextResponse } from 'next/server';
import { jsonResponse } from '@/lib/http';
import { RULES } from '@/lib/rules';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  return jsonResponse(
    {
      count: RULES.length,
      rules: RULES.map((rule) => ({
        id: rule.id,
        title: rule.title,
        category: rule.category,
        severity: rule.severity,
        wcag: rule.wcag,
        summary: rule.summary,
        fix: rule.fix,
        docs: rule.docs ?? null
      }))
    },
    { headers: { 'Cache-Control': 'public, max-age=300' } }
  );
}
