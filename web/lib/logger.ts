type Level = 'debug' | 'info' | 'warn' | 'error';

export interface LogFields {
  [key: string]: unknown;
}

/**
 * Structured JSON logs, one object per line, so a log drain can index them.
 */
export function log(level: Level, message: string, fields: LogFields = {}): void {
  const line = {
    ts: new Date().toISOString(),
    level,
    message,
    service: 'ux-audit-web',
    ...fields
  };
  const text = JSON.stringify(line, (_key, value) =>
    value instanceof Error ? { name: value.name, message: value.message } : value
  );
  if (level === 'error') {
    console.error(text);
  } else if (level === 'warn') {
    console.warn(text);
  } else {
    console.log(text);
  }
}

export const logInfo = (message: string, fields?: LogFields) => log('info', message, fields);
export const logWarn = (message: string, fields?: LogFields) => log('warn', message, fields);
export const logError = (message: string, fields?: LogFields) => log('error', message, fields);

export function newRequestId(): string {
  return `req_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}
