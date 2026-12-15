// Shared by the browser tests: build an example (or a spec object) into a temp folder and open it in headless Chrome.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* the tests skip */ }
export const skip = !chromium && 'playwright not installed';
export const launch = (args = []) => chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args });
export const buildSpec = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-t-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir]);
  return dir;
};
export const buildExample = (name) => buildSpec(JSON.parse(execFileSync('cat', [join(root, 'examples', name, 'spec.json')], { encoding: 'utf8' })));
export const url = (dir, query = '') => pathToFileURL(join(dir, 'index.html')).href + query;
