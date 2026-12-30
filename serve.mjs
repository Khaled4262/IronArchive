// Serves the built app on this computer only. Needs Node and nothing else.
import { exec } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(
  process.argv.slice(2).find((a) => !a.startsWith('--')) ??
    (existsSync(join(here, 'app')) ? join(here, 'app') : join(here, 'dist')),
);
// Data belongs to this exact address, so the port must stay the same. Only the tests use another.
const port = Number(process.argv.find((a) => a.startsWith('--port='))?.slice(7) ?? 4173);
/** The set rules, read fresh each time so an edit reaches the app without a new build. */
const RULES = join(here, '.claude', 'gym.md');
const TYPES = {
  '.md': 'text/markdown; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

const server = createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const rules = path === '/gym.md';
  const file = rules ? RULES : resolve(join(root, path === '/' ? 'index.html' : path));
  const missing = () => res.writeHead(404).end('Not found');
  if ((!rules && !file.startsWith(root + sep)) || !isFile(file)) {
    missing();
    return;
  }
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  const zip = /text|json|svg/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  // A build can remove the file at any moment, so nothing is promised before it is open.
  const content = createReadStream(file);
  content.once('error', missing);
  content.once('open', () => {
    content.off('error', missing);
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "frame-ancestors 'none'",
      ...(zip && { 'Content-Encoding': 'gzip' }),
    });
    // Ends both sides if either one breaks off.
    pipeline([content, ...(zip ? [createGzip()] : []), res], () => undefined);
  });
});
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? `Port ${port} is in use. If the old version is still running, close its window and start this again.`
      : e.message,
  );
  process.exitCode = 1;
});
server.listen(port, 'localhost', () => {
  console.log(`Gym tracker: http://localhost:${port}\nClose this window to stop it.`);
  if (process.argv.includes('--open') && process.platform === 'win32')
    exec(`start "" http://localhost:${port}`);
});
