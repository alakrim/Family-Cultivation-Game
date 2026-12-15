// Local-only static server (`127.0.0.1`) for running and testing the built Screens app (`npm run ui`).
// Zero external dependencies; builds `build/app/` first and serves it cleanly with proper MIME types.

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildUiApp, DEFAULT_UI_BUILD_DIR } from './build.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

export function startUiServer({ port = 4173, host = '127.0.0.1', buildDir = DEFAULT_UI_BUILD_DIR } = {}) {
  const root = resolve(buildDir);
  const server = createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    const cleanRel = normalize(rawUrl === '/' ? '/index.html' : rawUrl).replace(/^(\.\.[/\\])+/, '');
    const filePath = resolve(join(root, cleanRel));
    if (!filePath.startsWith(root) || !existsSync(filePath) || !statSync(filePath).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(readFileSync(filePath));
  });

  return new Promise((resolveReady, rejectReady) => {
    server.once('error', rejectReady);
    server.listen(port, host, () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolveReady({ server, host, port: boundPort, url: `http://${host}:${boundPort}/` });
    });
  });
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const portArg = process.argv.indexOf('--port');
  const port = portArg >= 0 ? Number(process.argv[portArg + 1]) || 4173 : 4173;
  const built = buildUiApp();
  console.log(`Built ${built.tsFiles} modules + ${built.assetFiles} app assets -> build/app/ (${built.elapsedMs.toFixed(0)} ms)`);
  const info = await startUiServer({ port });
  console.log(`Screens app running locally at ${info.url} (Ctrl+C to stop)`);
}
