/**
 * Static fixture server for the end-to-end run: it serves the same pages the
 * unit tests use, so the browser can submit a real URL and get real findings.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.resolve(here, '../fixtures');
const port = Number(process.env.FIXTURE_PORT ?? 4321);

const routes = {
  '/bad-page': 'bad-page.html',
  '/good-page': 'good-page.html',
  '/broken': null
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`);
  const file = routes[url.pathname];

  if (url.pathname === '/broken') {
    response.writeHead(500, { 'Content-Type': 'text/html' });
    response.end('<html><body><h1>Server error</h1></body></html>');
    return;
  }
  if (!file) {
    response.writeHead(404, { 'Content-Type': 'text/html' });
    response.end('<html><body><h1>Not found</h1></body></html>');
    return;
  }
  try {
    const html = await readFile(path.join(fixtures, file), 'utf8');
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(html);
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/html' });
    response.end('<html><body><h1>Fixture missing</h1></body></html>');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`fixture server on http://127.0.0.1:${port}`);
});
