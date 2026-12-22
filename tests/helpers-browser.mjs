// Shared by the browser tests: build an example (or a spec object) into a temp folder and open it in headless Chrome.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* the tests skip */ }
export const skip = !chromium && 'playwright not installed';
// Launch order: CHROME_PATH, then the installed Chrome (channel "chrome"), then Playwright's own Chromium. A candidate that does not
// start falls through to the next; the first failure is reported when none starts.
export const launch = async (args = []) => {
  const candidates = [...(process.env.CHROME_PATH ? [{ executablePath: process.env.CHROME_PATH }] : []), { channel: 'chrome' }, {}];
  let first;
  for (const options of candidates) {
    try { return await chromium.launch({ ...options, args }); } catch (e) { first ??= e; }
  }
  throw first;
};
export const buildSpec = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-t-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir]);
  return dir;
};
export const buildExample = (name) => buildSpec(JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8')));
export const url = (dir, query = '') => pathToFileURL(join(dir, 'index.html')).href + query;
