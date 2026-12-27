import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { env } from './env';
import { AppError, toAppError } from './errors';
import { logError, newRequestId } from './logger';

export function clientHash(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for') ?? '';
  const ip = forwarded.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown';
  return createHash('sha256').update(`${env.ipHashSalt}:${ip}`).digest('hex').slice(0, 32);
}

export function requestId(request: Request): string {
  return request.headers.get('x-request-id') ?? newRequestId();
}

export function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {}
): NextResponse {
  return NextResponse.json(body, {
    status: init.status ?? 200,
    headers: {
      'Cache-Control': 'no-store',
      ...init.headers
    }
  });
}

export function errorResponse(error: unknown, reqId: string): NextResponse {
  const appError = toAppError(error);
  if (appError.status >= 500) {
    logError('request_failed', { requestId: reqId, code: appError.code, message: appError.message });
  }
  const headers: Record<string, string> = { 'X-Request-Id': reqId };
  if (appError.code === 'RATE_LIMITED' && appError.details?.retryAfterSeconds) {
    headers['Retry-After'] = String(appError.details.retryAfterSeconds);
  }
  // Internal failures keep their detail in the log and the errors table; the
  // client gets a plain sentence, never a stack or an internal message.
  const publicMessage =
    appError.code === 'INTERNAL' ? 'Something went wrong on our side.' : appError.message;
  return NextResponse.json(
    {
      error: {
        code: appError.code,
        message: publicMessage,
        details: appError.details ?? null
      },
      requestId: reqId
    },
    { status: appError.status, headers: { ...headers, 'Cache-Control': 'no-store' } }
  );
}

export function requireAdmin(request: Request): void {
  const token = request.headers.get('x-admin-token') ?? '';
  const expected = env.adminToken;
  if (!expected) {
    throw new AppError('UNAUTHORIZED', 'Admin access is not configured on this deployment.');
  }
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  const same = a.length === b.length && timingSafeEqual(a, b);
  if (!same) {
    throw new AppError('UNAUTHORIZED', 'A valid admin token is required.');
  }
}

export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new AppError('BAD_REQUEST', 'Content-Type must be application/json.');
  }
  const raw = await request.text();
  if (raw.length > 8000) {
    throw new AppError('BAD_REQUEST', 'Request body is too large.');
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError('BAD_REQUEST', 'Request body is not valid JSON.');
  }
}
