// `arch-storyboard fmt <spec.json> [--check]`: writes a spec with its top-level keys in reading order, `id` first in
// every item, two-space indent and a final newline. `--check` changes nothing and exits 1 when the file would change.
import { readFileSync, writeFileSync } from 'node:fs';
import { isMain } from './main.mjs';

const ORDER = ['version', 'diagram', 'title', 'direction', 'side', 'gap', 'unit', 'pacing', 'theme', 'lightTheme', 'kinds', 'edgeKinds', 'traffic', 'legend',
  'lanes', 'groups', 'nodes', 'links', 'frames', 'phases', 'steps', 'checklist', 'badgeRules'];
const FIRST = ['id', 'kind', 'title', 'from', 'to'];
const rank = (k, list) => { const i = list.indexOf(k); return i < 0 ? list.length : i; };
const sorted = (o, list) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => rank(a, list) - rank(b, list)));

export function format(text) {
  const input = JSON.parse(text);
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a spec object');
  const spec = sorted(input, ORDER);
  for (const key of ['lanes', 'groups', 'nodes', 'links', 'frames', 'phases']) if (Array.isArray(spec[key])) spec[key] = spec[key].map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? sorted(x, FIRST) : x));
  return JSON.stringify(spec, null, 2) + '\n';
}

if (isMain(import.meta.url)) {
  const [file, flag, extra] = process.argv.slice(2);
  if (!file || file.startsWith('--') || (flag !== undefined && flag !== '--check') || extra !== undefined) { console.error('Usage: arch-storyboard fmt <spec.json> [--check]'); process.exit(2); }
  let input, out;
  try { input = readFileSync(file, 'utf8'); out = format(input); } catch (e) { console.error(`${file}: ${e.message}. Fix: make the file valid JSON`); process.exit(1); }
  if (flag === '--check') { if (input !== out) { console.error(`${file} is not formatted. Fix: run arch-storyboard fmt ${file}`); process.exit(1); } console.log(`${file} is formatted`); }
  else { writeFileSync(file, out); console.log(`Formatted ${file}`); }
}
