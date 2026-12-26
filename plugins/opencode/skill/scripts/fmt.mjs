// `arch-storyboard fmt <spec.json> [--check]`: writes a spec with its top-level keys in reading order, `id` first in
// every item, two-space indent and a final newline. `--check` changes nothing and exits 1 when the file would change.
import { writeFileSync } from 'node:fs';
import { isMain } from './main.mjs';
import { readSpecText, stripBom } from './read-spec.mjs';
import { isCalmText } from './calm.mjs';

const ORDER = ['version', 'calm', 'flows', 'parts', 'diagram', 'title', 'lang', 'features', 'direction', 'side', 'gap', 'unit', 'pacing', 'theme', 'lightTheme', 'kinds', 'edgeKinds', 'traffic', 'legend',
  'lanes', 'groups', 'nodes', 'links', 'frames', 'phases', 'stories', 'steps', 'checklist', 'badgeRules'];
const STORY_FIRST = ['id', 'title', 'group', 'about', 'steps'];
const FIRST = ['id', 'kind', 'title', 'from', 'to'];
const rank = (k, list) => { const i = list.indexOf(k); return i < 0 ? list.length : i; };
const sorted = (o, list) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => rank(a, list) - rank(b, list)));

export function format(text) {
  const input = JSON.parse(text);
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected a spec object');
  const spec = sorted(input, ORDER);
  for (const key of ['lanes', 'groups', 'nodes', 'links', 'frames', 'phases']) if (Array.isArray(spec[key])) spec[key] = spec[key].map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? sorted(x, FIRST) : x));
  if (Array.isArray(spec.stories)) spec.stories = spec.stories.map((x) => (x && typeof x === 'object' && !Array.isArray(x) ? sorted(x, STORY_FIRST) : x));
  return JSON.stringify(spec, null, 2) + '\n';
}

if (isMain(import.meta.url)) {
  const [file, flag, extra] = process.argv.slice(2);
  if (!file || file.startsWith('--') || (flag !== undefined && flag !== '--check') || extra !== undefined) { console.error('Usage: arch-storyboard fmt <spec.json> [--check]'); process.exit(2); }
  // --check compares the raw text, so a byte-order mark counts as unformatted; CRLF and LF count as the same (a Windows checkout).
  let raw, out;
  try { raw = readSpecText(file); } catch (e) { console.error(e.message); process.exit(1); }
  // A CALM file (TASK-186.2) is someone else's document: fmt would rewrite it, so it is refused before it is read as a spec.
  if (isCalmText(raw)) { console.error(`${file} is a CALM file, and fmt would rewrite someone else's document. Fix: keep the CALM file as its author wrote it; fmt formats arch-storyboard specs only`); process.exit(1); }
  try { out = format(stripBom(raw)); } catch (e) { console.error(`${file}: ${e.message}. Fix: make the file valid JSON`); process.exit(1); }
  if (flag === '--check') { if (raw.replace(/\r\n/g, '\n') !== out) { console.error(`${file} is not formatted. Fix: run arch-storyboard fmt ${file}`); process.exit(1); } console.log(`${file} is formatted`); }
  else { writeFileSync(file, out); console.log(`Formatted ${file}`); }
}
