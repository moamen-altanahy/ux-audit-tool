import { AppError } from '@/lib/errors';
import {
  assertPublicResolution,
  isPrivateAddress,
  parseTargetUrl,
  urlHash
} from '@/lib/validation';

describe('URL guard', () => {
  it('accepts a normal public page', () => {
    const parsed = parseTargetUrl('https://communityharvest.org/volunteer');
    expect(parsed.hostname).toBe('communityharvest.org');
    expect(parsed.protocol).toBe('https:');
  });

  it('adds a scheme when the person typed a bare host', () => {
    expect(parseTargetUrl('example.org/give').url).toBe('https://example.org/give');
  });

  it('rejects non-http schemes', () => {
    expect(() => parseTargetUrl('ftp://example.org')).toThrow(AppError);
    expect(() => parseTargetUrl('javascript:alert(1)')).toThrow(AppError);
    expect(() => parseTargetUrl('file:///etc/passwd')).toThrow(AppError);
  });

  it('rejects credentials embedded in the URL', () => {
    expect(() => parseTargetUrl('https://user:pass@example.org')).toThrow(/credentials/);
  });

  it('rejects local and internal hosts', () => {
    expect(() => parseTargetUrl('http://localhost:3000')).toThrow(AppError);
    expect(() => parseTargetUrl('http://app.internal')).toThrow(AppError);
    expect(() => parseTargetUrl('http://metadata.google.internal')).toThrow(AppError);
  });

  it('rejects private, loopback and metadata addresses', () => {
    expect(() => parseTargetUrl('http://127.0.0.1/')).toThrow(AppError);
    expect(() => parseTargetUrl('http://10.0.0.5/')).toThrow(AppError);
    expect(() => parseTargetUrl('http://192.168.1.10/')).toThrow(AppError);
    expect(() => parseTargetUrl('http://169.254.169.254/latest/meta-data')).toThrow(AppError);
    expect(() => parseTargetUrl('http://[::1]/')).toThrow(AppError);
  });

  it('rejects unusual ports', () => {
    expect(() => parseTargetUrl('http://example.org:8080/')).toThrow(/standard web ports/);
    expect(() => parseTargetUrl('http://example.org:443/')).not.toThrow();
  });

  it('classifies addresses', () => {
    expect(isPrivateAddress('10.1.2.3')).toBe(true);
    expect(isPrivateAddress('172.16.0.1')).toBe(true);
    expect(isPrivateAddress('172.32.0.1')).toBe(false);
    expect(isPrivateAddress('100.64.0.1')).toBe(true);
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
    expect(isPrivateAddress('::1')).toBe(true);
    expect(isPrivateAddress('fd00::1')).toBe(true);
    expect(isPrivateAddress('::ffff:192.168.0.1')).toBe(true);
    expect(isPrivateAddress('2606:4700::1111')).toBe(false);
  });

  it('refuses a hostname that resolves to a private address', async () => {
    await expect(assertPublicResolution('localhost')).rejects.toThrow(AppError);
  });

  it('hashes the same URL and viewport the same way every time', () => {
    const first = urlHash('https://example.org/a', 'desktop');
    expect(first).toBe(urlHash('https://example.org/a', 'desktop'));
    expect(first).not.toBe(urlHash('https://example.org/a', 'mobile'));
    expect(first).not.toBe(urlHash('https://example.org/b', 'desktop'));
    expect(first).toMatch(/^[0-9a-z]+$/);
  });
});
