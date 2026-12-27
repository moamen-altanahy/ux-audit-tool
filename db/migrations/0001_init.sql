-- 0001_init.sql
-- Core schema for the UX Audit Tool.
-- Run with: npm --prefix web run migrate

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS audits (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url               text        NOT NULL,
  url_hash          text        NOT NULL,
  final_url         text,
  viewport          text        NOT NULL DEFAULT 'desktop' CHECK (viewport IN ('desktop', 'mobile')),
  status            text        NOT NULL CHECK (status IN ('complete', 'failed')),
  score             integer     CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  grade             text,
  headline          text,
  findings          jsonb       NOT NULL DEFAULT '[]'::jsonb,
  finding_count     integer     NOT NULL DEFAULT 0,
  high_count        integer     NOT NULL DEFAULT 0,
  medium_count      integer     NOT NULL DEFAULT 0,
  low_count         integer     NOT NULL DEFAULT 0,
  engine_ms         integer,
  fetch_ms          integer,
  total_ms          integer,
  bytes             integer,
  cache_hit         boolean     NOT NULL DEFAULT false,
  client_hash       text,
  elements_scanned  integer,
  rules_run         integer,
  error_code        text,
  error_message     text,
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- The report list and the cursor pagination both walk newest first.
CREATE INDEX IF NOT EXISTS audits_created_at_idx
  ON audits (created_at DESC, id DESC);

-- Cache lookups: newest complete run for one URL and viewport.
CREATE INDEX IF NOT EXISTS audits_cache_idx
  ON audits (url_hash, viewport, created_at DESC)
  WHERE status = 'complete';

-- Operator search by URL fragment.
CREATE INDEX IF NOT EXISTS audits_url_trgm_idx
  ON audits (lower(url) text_pattern_ops);

CREATE TABLE IF NOT EXISTS audit_findings (
  id            bigserial PRIMARY KEY,
  audit_id      uuid        NOT NULL REFERENCES audits (id) ON DELETE CASCADE,
  rule_id       text        NOT NULL,
  category      text        NOT NULL CHECK (category IN ('accessibility', 'ux')),
  severity      text        NOT NULL CHECK (severity IN ('high', 'medium', 'low')),
  wcag          text,
  title         text        NOT NULL,
  selector      text,
  element_count integer     NOT NULL DEFAULT 1,
  measured      jsonb       NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_findings_audit_idx ON audit_findings (audit_id);
CREATE INDEX IF NOT EXISTS audit_findings_rule_idx ON audit_findings (rule_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_findings_severity_idx ON audit_findings (severity);

CREATE TABLE IF NOT EXISTS audit_events (
  id      bigserial PRIMARY KEY,
  ts      timestamptz NOT NULL DEFAULT now(),
  actor   text        NOT NULL,
  action  text        NOT NULL,
  subject text,
  ip_hash text,
  meta    jsonb       NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS audit_events_ts_idx ON audit_events (ts DESC);
CREATE INDEX IF NOT EXISTS audit_events_action_idx ON audit_events (action, ts DESC);

CREATE TABLE IF NOT EXISTS errors (
  id      bigserial PRIMARY KEY,
  ts      timestamptz NOT NULL DEFAULT now(),
  source  text        NOT NULL,
  code    text,
  message text        NOT NULL,
  stack   text,
  context jsonb       NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS errors_ts_idx ON errors (ts DESC);
CREATE INDEX IF NOT EXISTS errors_source_idx ON errors (source, ts DESC);

CREATE TABLE IF NOT EXISTS rate_limit_hits (
  id         bigserial PRIMARY KEY,
  bucket_key text        NOT NULL,
  ts         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limit_bucket_ts_idx ON rate_limit_hits (bucket_key, ts DESC);
