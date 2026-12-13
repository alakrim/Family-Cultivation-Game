// Local-only HTTP server for the Tuning Dashboard (127.0.0.1 only, zero dependencies).
// Serves the static dashboard web page and JSON/SSE APIs for tuning, experiments and one-world runs.

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectTuningChanges, loadAllTuning, saveTuningChanges } from './tuning-store.mjs';
import { DashboardRunner, defaultMaxWorkers, loadExperimentsManifest } from './runner.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..', '..');
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body, 'utf8'),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function sendError(res, statusCode, message, extra = {}) {
  sendJson(res, statusCode, { ok: false, error: message, ...extra });
}

function readJsonBody(req) {
  return new Promise((resolveBody, rejectBody) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Request body is too large.');
        err.statusCode = 413;
        req.destroy();
        rejectBody(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolveBody({});
        return;
      }
      try {
        resolveBody(JSON.parse(raw));
      } catch {
        const err = new Error('Request body is not valid JSON.');
        err.statusCode = 400;
        rejectBody(err);
      }
    });
    req.on('error', rejectBody);
  });
}

export function createDashboardServer({
  rootDir = DEFAULT_ROOT,
  tuningDir = join(rootDir, 'data', 'tuning'),
  publicDir = join(HERE, 'public'),
  host = '127.0.0.1',
  port = 4173,
  maxWorkers = defaultMaxWorkers(),
} = {}) {
  if (host !== '127.0.0.1') {
    throw new Error(`Dashboard server may only listen on 127.0.0.1 (got "${host}").`);
  }

  const resolvedPublic = resolve(publicDir);
  const runner = new DashboardRunner({ rootDir, tuningDir, maxWorkers });
  const sseClients = new Set();

  function serveStatic(req, res, pathname) {
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const fullPath = resolve(resolvedPublic, rel);
    if (fullPath !== resolvedPublic && !fullPath.startsWith(resolvedPublic + sep)) {
      sendError(res, 403, 'Forbidden.');
      return;
    }
    if (!existsSync(fullPath) || !statSync(fullPath).isFile()) {
      sendError(res, 404, 'Not found.');
      return;
    }
    const content = readFileSync(fullPath);
    const mime = MIME_TYPES[extname(fullPath)] ?? 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': mime,
      'Content-Length': content.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else res.end(content);
  }

  function handleSse(req, res, runId) {
    const initial = runner.getRun(runId);
    if (!initial) {
      sendError(res, 404, `Run "${runId}" not found.`);
      return;
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Content-Type-Options': 'nosniff',
    });

    const writeEvent = (event, data) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const cleanup = () => {
      sseClients.delete(client);
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (unsubscribe) {
        unsubscribe();
        unsubscribe = null;
      }
    };

    let pingTimer = setInterval(() => {
      if (!res.writableEnded && !res.destroyed) res.write(': ping\n\n');
    }, 15000);
    pingTimer.unref();

    let unsubscribe = null;
    const client = {
      close() {
        cleanup();
        try {
          res.end();
        } catch {}
      },
    };
    sseClients.add(client);

    req.on('close', cleanup);
    res.on('close', cleanup);

    // Send initial state snapshot.
    writeEvent('snapshot', {
      run: initial,
      queue: runner.getQueueStats(),
    });

    if (initial.status === 'done' || initial.status === 'error' || initial.status === 'cancelled') {
      writeEvent('complete', { runStatus: initial.status, queue: runner.getQueueStats() });
      client.close();
      return;
    }

    unsubscribe = runner.subscribe(runId, (ev) => {
      writeEvent(ev.type, { ...ev, queue: runner.getQueueStats() });
      if (ev.type === 'complete') {
        client.close();
      }
    });
  }

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', `http://${host}`);
      const { pathname } = url;
      const method = req.method ?? 'GET';

      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          nodeVersion: process.version,
          queue: runner.getQueueStats(),
        });
        return;
      }

      if (pathname === '/api/tuning' && method === 'GET') {
        sendJson(res, 200, { ok: true, ...loadAllTuning(tuningDir) });
        return;
      }

      if (pathname === '/api/tuning/diff' && method === 'POST') {
        const body = await readJsonBody(req);
        const plan = inspectTuningChanges(tuningDir, body, { requireHashes: false });
        sendJson(res, 200, {
          ok: plan.ok,
          diffs: plan.diffs,
          errors: plan.errors,
          staleFiles: plan.staleFiles,
          totalChanged: plan.diffs.length,
        });
        return;
      }

      if (pathname === '/api/tuning/save' && method === 'POST') {
        const body = await readJsonBody(req);
        try {
          const saved = saveTuningChanges(tuningDir, body);
          sendJson(res, 200, { ok: true, ...saved });
        } catch (err) {
          if (err.code === 'STALE_FILE') {
            sendJson(res, 409, {
              ok: false,
              code: 'STALE_FILE',
              error: err.message,
              staleFiles: err.staleFiles ?? [],
              current: loadAllTuning(tuningDir),
            });
            return;
          }
          if (err.code === 'VALIDATION_ERROR') {
            sendJson(res, 400, {
              ok: false,
              code: 'VALIDATION_ERROR',
              error: err.message,
              errors: err.errors ?? [],
            });
            return;
          }
          throw err;
        }
        return;
      }

      if (pathname === '/api/experiments' && method === 'GET') {
        const manifest = loadExperimentsManifest(rootDir);
        sendJson(res, 200, {
          ok: true,
          ...manifest,
          queue: runner.getQueueStats(),
          runs: runner.listRuns(),
        });
        return;
      }

      if (pathname === '/api/experiments/run' && method === 'POST') {
        const body = await readJsonBody(req);
        try {
          const run = runner.startExperiment(body);
          sendJson(res, 202, { ok: true, run, queue: runner.getQueueStats() });
        } catch (err) {
          sendError(res, err.statusCode ?? 400, err.message);
        }
        return;
      }

      if (pathname === '/api/world/run' && method === 'POST') {
        const body = await readJsonBody(req);
        try {
          const run = runner.startWorld(body);
          sendJson(res, 202, { ok: true, run, queue: runner.getQueueStats() });
        } catch (err) {
          sendError(res, err.statusCode ?? 400, err.message);
        }
        return;
      }

      if (pathname === '/api/runs' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          runs: runner.listRuns(),
          queue: runner.getQueueStats(),
        });
        return;
      }

      const streamMatch = /^\/api\/runs\/([^/]+)\/stream$/.exec(pathname);
      if (streamMatch && method === 'GET') {
        handleSse(req, res, decodeURIComponent(streamMatch[1]));
        return;
      }

      const cancelMatch = /^\/api\/runs\/([^/]+)\/cancel$/.exec(pathname);
      if (cancelMatch && method === 'POST') {
        const run = runner.cancel(decodeURIComponent(cancelMatch[1]));
        if (!run) {
          sendError(res, 404, 'Run not found.');
          return;
        }
        sendJson(res, 200, { ok: true, run, queue: runner.getQueueStats() });
        return;
      }

      const runMatch = /^\/api\/runs\/([^/]+)$/.exec(pathname);
      if (runMatch && method === 'GET') {
        const run = runner.getRun(decodeURIComponent(runMatch[1]));
        if (!run) {
          sendError(res, 404, 'Run not found.');
          return;
        }
        sendJson(res, 200, { ok: true, run, queue: runner.getQueueStats() });
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendError(res, 404, `Unknown API endpoint ${method} ${pathname}`);
        return;
      }

      if (pathname === '/favicon.ico' && (method === 'GET' || method === 'HEAD')) {
        res.writeHead(204, { 'Cache-Control': 'no-store' });
        res.end();
        return;
      }

      if (method === 'GET' || method === 'HEAD') {
        serveStatic(req, res, pathname);
        return;
      }

      sendError(res, 405, 'Method not allowed.');
    } catch (err) {
      const code = err.statusCode ?? 500;
      sendError(res, code, err.message || 'Internal server error.');
    }
  });

  return {
    server,
    runner,
    start(listenPort = port) {
      return new Promise((resolveStart, rejectStart) => {
        const onError = (err) => {
          server.off('listening', onListening);
          rejectStart(err);
        };
        const onListening = () => {
          server.off('error', onError);
          const addr = server.address();
          resolveStart({
            host,
            port: typeof addr === 'object' && addr ? addr.port : listenPort,
            url: `http://${host}:${typeof addr === 'object' && addr ? addr.port : listenPort}`,
          });
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(listenPort, host);
      });
    },
    close() {
      runner.cancelAll();
      for (const client of [...sseClients]) client.close();
      return new Promise((resolveClose) => {
        if (!server.listening) {
          resolveClose();
          return;
        }
        server.close(() => resolveClose());
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections();
        }
      });
    },
    address() {
      const addr = server.address();
      if (!addr || typeof addr !== 'object') return null;
      return {
        host,
        port: addr.port,
        url: `http://${host}:${addr.port}`,
      };
    },
  };
}
