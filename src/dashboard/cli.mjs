// Entry point for `npm run dashboard`.
// Starts the local tuning dashboard on http://127.0.0.1:<port> and prints the address.

import { createDashboardServer } from './server.mjs';

function parsePort(argv) {
  const idx = argv.indexOf('--port');
  if (idx >= 0 && argv[idx + 1] !== undefined) {
    const n = Number(argv[idx + 1]);
    if (!Number.isInteger(n) || n < 0 || n > 65535) {
      throw new Error(`Invalid --port value "${argv[idx + 1]}" (must be 0..65535).`);
    }
    return { port: n, explicit: true };
  }
  if (process.env.PORT !== undefined && process.env.PORT !== '') {
    const n = Number(process.env.PORT);
    if (!Number.isInteger(n) || n < 0 || n > 65535) {
      throw new Error(`Invalid PORT environment variable "${process.env.PORT}".`);
    }
    return { port: n, explicit: true };
  }
  return { port: 4173, explicit: false };
}

async function listenWithFallback(app, requestedPort, explicit) {
  if (explicit || requestedPort === 0) {
    return app.start(requestedPort);
  }
  for (let offset = 0; offset <= 20; offset++) {
    const candidate = requestedPort + offset;
    try {
      return await app.start(candidate);
    } catch (err) {
      if (err.code !== 'EADDRINUSE') throw err;
    }
  }
  return app.start(0);
}

const { port, explicit } = parsePort(process.argv.slice(2));
const app = createDashboardServer({ port });

try {
  const info = await listenWithFallback(app, port, explicit);
  const { maxWorkers } = app.runner.getQueueStats();
  console.log('');
  console.log('============================================================');
  console.log('  Family Cultivation Game — Tuning Dashboard');
  console.log('------------------------------------------------------------');
  console.log(`  Open in your browser:  ${info.url}`);
  console.log(`  Parallel workers:      ${maxWorkers} (cores - 1)`);
  console.log('  Press Ctrl+C to stop.');
  console.log('============================================================');
  console.log('');
} catch (err) {
  console.error(`Failed to start dashboard: ${err.message}`);
  process.exit(1);
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log('\nStopping tuning dashboard...');
  await app.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
