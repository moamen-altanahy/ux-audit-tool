import { promises as dns } from 'node:dns';
import { z } from 'zod';
import { env } from './env';
import { AppError } from './errors';

export const viewportSchema = z.enum(['desktop', 'mobile']);

export const createAuditSchema = z.object({
  url: z.string().min(4).max(2048),
  viewport: viewportSchema.optional().default('desktop'),
  label: z.string().max(120).optional()
});

export type CreateAuditInput = z.infer<typeof createAuditSchema>;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'metadata',
  'metadata.google.internal',
  'instance-data'
]);

const ALLOWED_PORTS = new Set(['', '80', '443']);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // carrier-grade NAT
  if (a >= 224) return true; // multicast and reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const value = ip.toLowerCase();
  if (value === '::1' || value === '::') return true;
  if (value.startsWith('fe80')) return true; // link-local
  if (value.startsWith('fc') || value.startsWith('fd')) return true; // unique local
  if (value.startsWith('::ffff:')) return isPrivateIpv4(value.replace('::ffff:', ''));
  return false;
}

export function isPrivateAddress(address: string): boolean {
  if (address.includes(':')) return isPrivateIpv6(address);
  return isPrivateIpv4(address);
}

export interface ParsedTarget {
  url: string;
  hostname: string;
  origin: string;
  protocol: string;
}

/**
 * Accept only plain public web pages: http(s), a public host, a standard port.
 * This is the first half of the SSRF guard; the fetch layer re-checks DNS and
 * every redirect hop.
 */
export function parseTargetUrl(raw: string): ParsedTarget {
  const trimmed = raw.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    throw new AppError('INVALID_URL', 'That is not a valid URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new AppError('INVALID_URL', 'Only http and https URLs can be audited.');
  }
  if (parsed.username || parsed.password) {
    throw new AppError('INVALID_URL', 'URLs with embedded credentials are not accepted.');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname) {
    throw new AppError('INVALID_URL', 'The URL has no hostname.');
  }
  if (env.allowPrivateTargets) {
    return { url: parsed.toString(), hostname, origin: parsed.origin, protocol: parsed.protocol };
  }
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new AppError('BLOCKED_TARGET', 'Local and internal hosts cannot be audited.');
  }
  if (isPrivateAddress(hostname)) {
    throw new AppError('BLOCKED_TARGET', 'Private network addresses cannot be audited.');
  }
  if (!ALLOWED_PORTS.has(parsed.port)) {
    throw new AppError('BLOCKED_TARGET', 'Only the standard web ports (80 and 443) are allowed.');
  }
  return {
    url: parsed.toString(),
    hostname,
    origin: parsed.origin,
    protocol: parsed.protocol
  };
}

/**
 * Second half of the SSRF guard: the hostname must not resolve to a private
 * address, so DNS tricks cannot point a public name at internal infrastructure.
 */
export async function assertPublicResolution(hostname: string): Promise<void> {
  if (env.allowPrivateTargets) {
    return;
  }
  let addresses: { address: string }[];
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new AppError('UPSTREAM_UNREACHABLE', `Could not resolve ${hostname}.`);
  }
  if (addresses.length === 0) {
    throw new AppError('UPSTREAM_UNREACHABLE', `Could not resolve ${hostname}.`);
  }
  for (const entry of addresses) {
    if (isPrivateAddress(entry.address)) {
      throw new AppError('BLOCKED_TARGET', 'That host resolves to a private address.');
    }
  }
}

export function urlHash(url: string, viewport: string): string {
  const normalized = `${url}|${viewport}`;
  // Deterministic, dependency-free hash used for the cache lookup and indexes.
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const value = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return value.toString(36).padStart(11, '0');
}
