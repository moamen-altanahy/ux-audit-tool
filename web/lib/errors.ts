import { query } from './db';
import { logError } from './logger';

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'INVALID_URL'
  | 'BLOCKED_TARGET'
  | 'RATE_LIMITED'
  | 'NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'UPSTREAM_STATUS'
  | 'UPSTREAM_TOO_LARGE'
  | 'UPSTREAM_UNREACHABLE'
  | 'ENGINE_UNAVAILABLE'
  | 'ENGINE_TIMEOUT'
  | 'INTERNAL';

const STATUS_BY_CODE: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  INVALID_URL: 422,
  BLOCKED_TARGET: 422,
  RATE_LIMITED: 429,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  UPSTREAM_STATUS: 422,
  UPSTREAM_TOO_LARGE: 422,
  UPSTREAM_UNREACHABLE: 422,
  ENGINE_UNAVAILABLE: 503,
  ENGINE_TIMEOUT: 504,
  INTERNAL: 500
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = STATUS_BY_CODE[code] ?? 500;
    this.details = details;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (error instanceof Error) {
    if (error.name === 'AbortError') {
      return new AppError('ENGINE_TIMEOUT', 'The request timed out.');
    }
    return new AppError('INTERNAL', error.message);
  }
  return new AppError('INTERNAL', 'Unexpected error');
}

/**
 * Persist an error for the operator view. Never throws: a broken error sink
 * must not break the request that is already failing.
 */
export async function recordError(
  source: string,
  error: unknown,
  context: Record<string, unknown> = {}
): Promise<void> {
  const appError = toAppError(error);
  const message = appError.message.slice(0, 2000);
  const stack = error instanceof Error ? (error.stack ?? '').slice(0, 8000) : '';
  logError('captured_error', { source, code: appError.code, message, ...context });
  try {
    await query(
      `INSERT INTO errors (source, code, message, stack, context)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [source, appError.code, message, stack, JSON.stringify(context)]
    );
  } catch (sinkError) {
    logError('error_sink_failed', {
      error: sinkError instanceof Error ? sinkError.message : 'unknown'
    });
  }
}
