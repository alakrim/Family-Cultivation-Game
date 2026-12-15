// Build the actual Screens app in an isolated output directory. Both import
// substitutions are confined to this opt-in bundle.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildUiApp } from '../../src/ui/build.mjs';
import { startUiServer } from '../../src/ui/dev-server.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
export function buildMapApp() {
  const out = join(root, 'build/map-app');
  buildUiApp(out);
  const dir = join(out, 'src/map');
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(join(root, 'src/map'))) {
    if (!name.endsWith('.ts') || name.endsWith('.d.ts')) continue;
    const source = readFileSync(join(root, 'src/map', name), 'utf8');
    const js = stripTypeScriptTypes(source).replace(/(from\s*['"]\.\.?\/[^'"]+)\.ts(['"])/g, '$1.js$2');
    writeFileSync(join(dir, name.replace(/\.ts$/, '.js')), js);
  }
  cpSync(join(root, 'vendor/atlas'), join(out, 'vendor/atlas'), { recursive: true });
  const session = join(out, 'src/ui/session.js');
  const original = readFileSync(session, 'utf8');
  const swapped = original.replace(
    /import\s*\{\s*createWorld\s*\}\s*from\s*['"]\.\.\/sim\/world\.js['"]/,
    "import {createMapWorld as createWorld} from '../map/adapter.js'",
  );
  if (swapped === original) throw Error('Screens world factory changed. Check the ATLAS integration.');
  writeFileSync(session, swapped);
  writeFileSync(join(out, 'src/ui/map-view.js'), "export { ScrollMapView } from '../map/map-view.js';\n");
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const buildDir = buildMapApp();
  console.log('Built', buildDir);
  if (process.argv.includes('--serve')) {
    const i = process.argv.indexOf('--port');
    const info = await startUiServer({ buildDir, port: i < 0 ? 4173 : Number(process.argv[i + 1]) });
    console.log('Screens with ATLAS at', info.url);
  }
}
