process.env.NODE_ENV = 'test';
process.env.APP_VERSION = 'test';
process.env.ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'test-admin-token';
process.env.AUDIT_ENGINE_URL = process.env.AUDIT_ENGINE_URL || 'http://engine.test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL || 'postgres://postgres:postgres@127.0.0.1:5432/uxaudit_test';
process.env.RATE_LIMIT_PER_HOUR = process.env.RATE_LIMIT_PER_HOUR || '10';
process.env.RATE_LIMIT_PER_MINUTE = process.env.RATE_LIMIT_PER_MINUTE || '3';
process.env.CACHE_TTL_MINUTES = process.env.CACHE_TTL_MINUTES || '1440';
