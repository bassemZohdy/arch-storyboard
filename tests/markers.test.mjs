// TASK-044: link end markers as data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { MARKERS, MARKER_NAMES } from '../scripts/markers.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const names = Object.keys(MARKERS);
const sheet = () => {
  const nodes = [], links = [], edgeKinds = {};
  names.forEach((n, i) => {
    nodes.push({ id: `a${i}`, kind: 'k', title: 'from', sub: [], size: [140, 30], layer: 0, order: i + 1, ports: ['E:o'] },
      { id: `b${i}`, kind: 'k', title: n, sub: [], size: [140, 30], layer: 1, order: i + 1, ports: ['W:i'] });
    edgeKinds[n] = { color: '#475569', width: 2, end: n, ...(i === 0 ? { start: 'one' } : {}) };
    links.push({ id: `l${i}`, from: `a${i}.o`, to: `b${i}.i`, kind: n });
  });
  return { version: 1, title: 'Marker sheet', kinds: { k: { color: '#a5b4fc' } }, edgeKinds, traffic: { r: { color: '#38bdf8', shape: 'circle', filled: true } },
    nodes, links, steps: [{ title: 's', caption: 'c', journeys: [{ id: 'j', kind: 'r', at: 0.3, route: ['a0', 'b0'] }] }] };
};
test('every marker is listed, has a name the validator accepts, and draws inside its box', () => {
  assert.deepEqual(MARKER_NAMES, [...names, 'none']);
  for (const [n, m] of Object.entries(MARKERS)) {
    const nums = m.draw('#000', '#fff').match(/-?\d+(\.\d+)?/g).map(Number);
    assert.ok(m.ref <= m.w, `${n} tip is outside its box`);
    assert.ok(nums.length > 0);
  }
  assert.doesNotThrow(() => validate(sheet()));
});
test('the validator names an unknown marker with the choices', () => {
  const s = sheet(); s.edgeKinds[names[0]].end = 'star';
  assert.throws(() => validate(s), /\$\.edgeKinds\.arrow\.end: unknown marker "star"\. Fix: use one of arrow/);
});
test('the page and the SVG export both define a marker for every end', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-mk-')); writeFileSync(join(dir, 's.json'), JSON.stringify(sheet()));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(dir, 's.json'), dir]);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.match(html, /markerMarkup\(`m-\$\{k\}-\$\{which\}`/, 'the page draws markers from the shared table');
  execFileSync('node', [join(root, 'scripts/export.mjs'), join(dir, 's.json'), join(dir, 'svg')]);
  const svg = readFileSync(join(dir, 'svg/step-1.svg'), 'utf8');
  for (const n of names) assert.ok(svg.includes(`id="m-${n}-end"`), `${n} has no end marker in the export`);
  assert.ok(svg.includes('id="m-arrow-start"') && svg.includes('marker-start="url(#m-arrow-start)"'), 'a start marker is drawn');
  assert.ok(svg.includes('orient="auto-start-reverse"'));
});
test('the default end is the arrow, so a spec without end or start looks as before', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-mk-'));
  execFileSync('node', [join(root, 'scripts/export.mjs'), join(root, 'examples/01-monolith-to-services/spec.json'), dir]);
  const svg = readFileSync(join(dir, 'step-1.svg'), 'utf8');
  assert.match(svg, /marker-end="url\(#m-front-end\)"/); assert.doesNotMatch(svg, /marker-start/);
});
