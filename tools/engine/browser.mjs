// E2: Run the simulation in headless Chromium and compare yearly hashes with Node
// (docs/11-engine-brief.md §2 E2).
//
//   npm run engine:browser                         (3 default seeds, 100 years)
//   npm run engine:browser -- "Crimson Winter" 100 (one seed, 100 years)
//   npm run engine:browser -- all 100              (3 default seeds, 100 years)
//
// Builds `build/`, serves it locally on 127.0.0.1, runs the exact same seeds in
// headless Chromium and in Node, compares every yearly hash, and reports ms/year
// in both environments. Uses Playwright if installed; otherwise drives a local
// Chromium/Chrome binary directly with zero extra dependencies.

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildForBrowser, DEFAULT_BUILD_DIR } from './build.mjs';
import { runWorldInBrowser } from '../../src/engine/browser.ts';

export const DEFAULT_BROWSER_SEEDS = ['Crimson Winter', 'Jade Moon', 'Ashen Peak'];
export const DEFAULT_BROWSER_YEARS = 100;

const MIME = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function parseArgs(argv) {
  if (argv.length === 0) return { seeds: [...DEFAULT_BROWSER_SEEDS], years: DEFAULT_BROWSER_YEARS };
  let years = DEFAULT_BROWSER_YEARS;
  const seeds = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (i === argv.length - 1 && /^\d+$/.test(a)) {
      years = Number(a);
    } else if (a.toLowerCase() === 'all') {
      seeds.push(...DEFAULT_BROWSER_SEEDS);
    } else {
      seeds.push(a);
    }
  }
  return { seeds: seeds.length > 0 ? seeds : [...DEFAULT_BROWSER_SEEDS], years };
}

function harnessHtml(seeds, years) {
  const payload = JSON.stringify({ seeds, years });
  return `<!doctype html>
<meta charset="utf-8">
<title>Engine E2 Browser Check</title>
<script type="module">
const send = (body) =>
  fetch('/__result', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {});

window.addEventListener('error', (ev) => {
  send({ ok: false, error: ev.message || String(ev.error || 'window error') });
});
window.addEventListener('unhandledrejection', (ev) => {
  send({ ok: false, error: String(ev.reason?.stack || ev.reason || 'unhandledrejection') });
});

try {
  const { seeds, years } = ${payload};
  const { runWorldInBrowser } = await import('/src/engine/browser.js');
  const results = [];
  for (const seed of seeds) {
    results.push(runWorldInBrowser(seed, years));
  }
  await send({ ok: true, userAgent: navigator.userAgent, results });
} catch (err) {
  await send({ ok: false, error: String(err?.stack || err) });
}
</script>
`;
}

function startLocalServer(buildDir, seeds, years) {
  let resolveResult;
  const resultPromise = new Promise((res) => {
    resolveResult = res;
  });
  let settled = false;
  const finish = (val) => {
    if (!settled) {
      settled = true;
      resolveResult(val);
    }
  };

  const html = harnessHtml(seeds, years);
  const absBuild = resolve(buildDir);

  const server = createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (req.method === 'POST' && reqUrl.pathname === '/__result') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          finish(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (e) {
          finish({ ok: false, error: `invalid JSON from browser: ${e}` });
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"received":true}');
      });
      return;
    }

    if (reqUrl.pathname === '/' || reqUrl.pathname === '/index.html') {
      res.writeHead(200, { 'content-type': MIME['.html'], 'cache-control': 'no-store' });
      res.end(html);
      return;
    }

    const filePath = resolve(absBuild, `.${decodeURIComponent(reqUrl.pathname)}`);
    if (!filePath.startsWith(absBuild + '/') || !existsSync(filePath)) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }

    const mime = MIME[extname(filePath)] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-store' });
    res.end(readFileSync(filePath));
  });

  return new Promise((res, rej) => {
    server.once('error', rej);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      res({
        server,
        url: `http://127.0.0.1:${addr.port}/`,
        resultPromise,
      });
    });
  });
}

function findPlaywrightCachedChromium() {
  const bases = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    join(homedir(), '.cache', 'ms-playwright'),
    '/ms-playwright',
  ].filter(Boolean);
  for (const base of bases) {
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base)) {
      if (!entry.startsWith('chromium')) continue;
      for (const rel of ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-linux/headless_shell']) {
        const p = join(base, entry, rel);
        if (existsSync(p)) return p;
      }
    }
  }
  return null;
}

function findChromiumBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    findPlaywrightCachedChromium(),
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

async function withTimeout(promises, timeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, rej) => {
    timer = setTimeout(() => rej(new Error(`browser timed out after ${timeoutMs}ms`)), timeoutMs);
    timer.unref?.();
  });
  try {
    return await Promise.race([...promises, timeoutPromise]);
  } finally {
    clearTimeout(timer);
  }
}

async function runInHeadlessChromium(url, resultPromise, timeoutMs = 180_000) {
  // 1. Try Playwright JS API if installed in the environment.
  let playwright = null;
  try {
    playwright = await import('playwright');
  } catch {
    playwright = null;
  }

  if (playwright?.chromium) {
    const browser = await playwright.chromium.launch({ headless: true });
    try {
      const page = await browser.newPage();
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(String(e)));
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      const payload = await withTimeout([resultPromise], timeoutMs);
      if (!payload.ok && pageErrors.length) payload.error += `\nPage errors: ${pageErrors.join('; ')}`;
      return { launcher: 'playwright', payload };
    } finally {
      await browser.close();
    }
  }

  // 2. Fall back to launching headless Chromium/Chrome directly (zero dependencies).
  const bin = findChromiumBinary();
  if (!bin) {
    return { launcher: null, payload: null };
  }

  const profileDir = mkdtempSync(join(tmpdir(), 'fcg-chrome-'));
  const stderrChunks = [];
  const child = spawn(
    bin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      `--user-data-dir=${profileDir}`,
      url,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'], detached: true },
  );
  child.stderr.on('data', (c) => stderrChunks.push(c));

  const exitPromise = new Promise((_, rej) => {
    child.once('exit', (code, signal) => {
      const stderr = Buffer.concat(stderrChunks).toString('utf8').trim();
      rej(new Error(`Chromium exited before reporting results (code=${code}, signal=${signal})${stderr ? `: ${stderr.slice(0, 400)}` : ''}`));
    });
    child.once('error', rej);
  });

  const killGroup = (sig) => {
    try {
      if (child.pid) process.kill(-child.pid, sig);
    } catch {
      try {
        child.kill(sig);
      } catch {}
    }
  };

  try {
    const payload = await withTimeout([resultPromise, exitPromise], timeoutMs);
    return { launcher: bin, payload };
  } finally {
    killGroup('SIGTERM');
    await new Promise((r) => {
      if (child.exitCode !== null || child.signalCode !== null) return r();
      const timer = setTimeout(() => {
        killGroup('SIGKILL');
        r();
      }, 2000);
      child.once('exit', () => {
        clearTimeout(timer);
        r();
      });
    });
    try {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    } catch {}
  }
}

function firstDiffYear(nodeHashes, browserHashes) {
  const n = Math.max(nodeHashes.length, browserHashes.length);
  for (let i = 0; i < n; i++) {
    if (nodeHashes[i] !== browserHashes[i]) return i + 1;
  }
  return -1;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { seeds, years } = parseArgs(process.argv.slice(2));

  // 1. Build browser bundle into git-ignored `build/`.
  const buildInfo = buildForBrowser(DEFAULT_BUILD_DIR);

  // 2. Run in headless Chromium against `build/` on 127.0.0.1.
  const { server, url, resultPromise } = await startLocalServer(DEFAULT_BUILD_DIR, seeds, years);
  let browserRun;
  try {
    browserRun = await runInHeadlessChromium(url, resultPromise);
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }

  if (!browserRun.launcher) {
    console.error(
      'Playwright and headless Chromium are not installed in this environment. ' +
        'Stopping without installing anything (install Playwright or Chromium to run the browser check).',
    );
    process.exit(1);
  }

  if (!browserRun.payload?.ok) {
    console.error(`Browser run failed (${browserRun.launcher}):\n${browserRun.payload?.error ?? 'unknown error'}`);
    process.exit(1);
  }

  // 3. Run the exact same seeds in Node from source.
  const nodeResults = seeds.map((seed) => runWorldInBrowser(seed, years));
  const browserResults = browserRun.payload.results;

  let allMatch = true;
  console.log(`### Browser vs Node determinism check (${seeds.length} seed${seeds.length === 1 ? '' : 's'}, ${years} years)\n`);
  console.log(`- Build: ${buildInfo.tsFiles} .ts -> .js, ${buildInfo.mjsFiles} tools/*.mjs, ${buildInfo.dataFiles} data files (${buildInfo.elapsedMs.toFixed(0)} ms)`);
  console.log(`- Browser: \`${browserRun.launcher}\` (\`${browserRun.payload.userAgent}\`)`);
  console.log(`- Node: \`${process.version}\`\n`);
  console.log('| Seed | Years | Match | Final hash | Browser ms/yr | Node ms/yr | Browser total | Node total |');
  console.log('|---|---:|---|---|---:|---:|---:|---:|');

  for (let i = 0; i < seeds.length; i++) {
    const n = nodeResults[i];
    const b = browserResults[i];
    const diffY = firstDiffYear(n.hashes, b.hashes);
    const match = diffY < 0;
    if (!match) allMatch = false;
    const status = match ? 'same' : `DIFFERS (yr ${diffY})`;
    console.log(
      `| ${seeds[i]} | ${years} | ${status} | \`${b.finalHash}\` | ${b.msPerYear.toFixed(1)} | ${n.msPerYear.toFixed(1)} | ${(b.totalMs / 1000).toFixed(2)}s | ${(n.totalMs / 1000).toFixed(2)}s |`,
    );
  }

  if (!allMatch) process.exit(1);
}
