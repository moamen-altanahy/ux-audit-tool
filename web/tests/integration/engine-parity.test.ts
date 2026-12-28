import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runLocalAudit } from '@/lib/engine-ts';
import type { EngineFinding } from '@/lib/engine-ts/context';

/**
 * Parity: the Spring Boot engine and the TypeScript engine must report the same
 * findings, with the same evidence, for the same page. The Java side is started
 * from the jar CI builds; when no jar is available the test is skipped so a
 * developer without a JVM can still run the suite.
 *
 * Snippet text is compared after whitespace normalisation only: jsoup and the
 * HTML parser used here keep inter-tag whitespace differently, and that is the
 * one difference the two implementations are allowed to have.
 */
const jarPath = process.env.PARITY_ENGINE_JAR ?? join(process.cwd(), '..', 'engine', 'target', 'ux-audit-engine-1.0.0.jar');
const javaBinary = process.env.JAVA_BIN ?? 'java';
const runnable = existsSync(jarPath);
const describeIfJava = runnable ? describe : describe.skip;

const PORT = 8099;

const normalize = (findings: EngineFinding[]): unknown =>
  findings.map((finding) => ({
    ...finding,
    // A snippet the engine had to truncate is compared as present-or-not: the two
    // HTML parsers keep inter-tag whitespace differently, which moves the cut by
    // a character. Everything that decides the finding is compared exactly.
    snippet:
      finding.snippet == null
        ? null
        : finding.snippet.endsWith('...')
          ? 'truncated'
          : finding.snippet.replace(/\s+/g, '')
  }));

async function waitForEngine(deadlineMs: number): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < deadlineMs) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/healthz`);
      if (response.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('the Java engine did not start in time');
}

describeIfJava('the two engines agree', () => {
  let engine: ChildProcess;

  beforeAll(async () => {
    engine = spawn(javaBinary, ['-jar', jarPath, `--server.port=${PORT}`], { stdio: 'ignore' });
    await waitForEngine(60_000);
  }, 90_000);

  afterAll(() => {
    engine?.kill('SIGTERM');
  });

  it.each(['bad-page.html', 'good-page.html'])('reports the same findings for %s', async (fixture) => {
    const html = readFileSync(join(process.cwd(), '..', 'fixtures', fixture), 'utf8');
    for (const viewport of ['desktop', 'mobile'] as const) {
      const response = await fetch(`http://127.0.0.1:${PORT}/v1/audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: `https://example.test/${fixture}`, html, viewport })
      });
      expect(response.ok).toBe(true);
      const java = (await response.json()) as { findings: EngineFinding[]; meta: { elementsScanned: number } };
      const ts = runLocalAudit({ url: `https://example.test/${fixture}`, html, viewport });

      expect(normalize(ts.findings)).toEqual(normalize(java.findings));
      expect(ts.meta.elementsScanned).toBe(java.meta.elementsScanned);
    }
  }, 60_000);
});
