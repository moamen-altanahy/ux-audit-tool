import type { Category, Severity } from './rules';

export interface Finding {
  ruleId: string;
  title: string;
  category: Category;
  severity: Severity;
  wcag: string | null;
  summary: string;
  fix: string;
  docs?: string;
  selector: string | null;
  snippet: string | null;
  elementCount: number;
  measured: Record<string, string | number | boolean | null | string[]>;
  message?: string;
}

export interface AuditCounts {
  high: number;
  medium: number;
  low: number;
  total: number;
}

export interface AuditRecord {
  id: string;
  url: string;
  finalUrl: string | null;
  viewport: 'desktop' | 'mobile';
  status: 'complete' | 'failed';
  score: number | null;
  grade: string | null;
  headline: string | null;
  findings: Finding[];
  counts: AuditCounts;
  engineMs: number | null;
  fetchMs: number | null;
  totalMs: number | null;
  bytes: number | null;
  cacheHit: boolean;
  errorCode: string | null;
  errorMessage: string | null;
  elementsScanned: number | null;
  rulesRun: number | null;
  createdAt: string;
}

export interface CreateAuditParams {
  url: string;
  finalUrl: string;
  viewport: 'desktop' | 'mobile';
  findings: Finding[];
  score: number;
  grade: string;
  headline: string;
  counts: AuditCounts;
  engineMs: number;
  fetchMs: number;
  totalMs: number;
  bytes: number;
  cacheHit: boolean;
  clientHash: string;
  elementsScanned: number;
  rulesRun: number;
}

export interface Metrics {
  totalAudits: number;
  completedAudits: number;
  failedAudits: number;
  cacheHitRate: number;
  latency: { p50: number; p95: number; max: number; samples: number };
  engineLatency: { p50: number; p95: number };
  fetchLatency: { p50: number; p95: number };
  averageScore: number;
  last24h: number;
  topRules: { ruleId: string; occurrences: number }[];
  daily: { day: string; audits: number; averageScore: number | null }[];
}
