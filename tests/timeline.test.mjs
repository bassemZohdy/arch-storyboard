// FEAT-039: timeline (Gantt-style) diagrams.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = () => JSON.parse(readFileSync(join(root, 'examples/10-project-timeline/spec.json'), 'utf8'));
const bad = (change, pattern) => { const s = spec(); change(s); assert.throws(() => validate(s), pattern); };

test('the timeline example builds with bars placed by their dates and rows', () => {
  const out = mkdtempSync(join(tmpdir(), 'asb-tl-'));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(root, 'examples/10-project-timeline/spec.json'), out]);
  const data = bakedData(readFileSync(join(out, 'index.html'), 'utf8')), n = (id) => data.nodes.find((x) => x.id === id);
  assert.equal(n('build').x - n('design').x, 3 * 56, 'a task starts at its start date');
  assert.equal(n('build').w, 5 * 56, 'a bar is as wide as its duration');
  assert.ok(n('test').y > n('build').y && n('build').y > n('design').y, 'rows run top to bottom');
  assert.ok(data.nodes.filter((x) => x.id.startsWith('_t')).length >= 12, 'the axis cells are drawn');
  assert.equal(data.edges.find((e) => e.id === 'd1').pts.length, 4, 'a back-to-back dependency is routed around');
});
test('the validator names a bad date, row overlap, backward dependency and label', () => {
  bad((s) => { s.nodes[0].end = 0; }, /\$\.nodes\[0\]\.end/);
  bad((s) => { delete s.nodes[0].row; }, /\$\.nodes\[0\]\.row/);
  bad((s) => { s.nodes[1].row = 0; s.nodes[1].start = 1; s.nodes[1].end = 4; }, /overlap in row 0/);
  bad((s) => { s.links[0].from = 'launch'; s.links[0].to = 'design'; }, /starts before/);
  bad((s) => { s.links[0].label = 'x'; }, /no link labels/);
  bad((s) => { s.unit = 5; }, /\$\.unit/);
});
test('a task title too long for its bar fails with the fix', () => {
  bad((s) => { s.nodes[0].title = 'A very long task title'; }, /\$\.nodes\[0\]\.title: needs \d+ px but \d+ px fit/);
});
test('a timeline with no dependencies is valid', () => { const s = spec(); s.links = []; s.steps.forEach((st) => { st.journeys = []; }); assert.doesNotThrow(() => validate(s)); });

test('invalid axis data and unrenderable time spans fail before expansion', () => {
  bad((s) => { s.axis = { labels: [42] }; }, /axis.labels/);
  bad((s) => { s.nodes[0].id = '_t0'; }, /axis cell/);
  bad((s) => { s.nodes[0].start = -1e18; }, /readable width/);
});

// TASK-138: two links never run their vertical hop on one line.
test('vertical hops of different links keep 8 px apart where they overlap in height', async () => {
  const { readFileSync } = await import('node:fs'), { join, dirname } = await import('node:path'), { fileURLToPath } = await import('node:url');
  const { bakedData } = await import('../scripts/export.mjs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const d = bakedData(readFileSync(join(root, 'examples/33-conference-plan/index.html'), 'utf8'));
  const v = d.edges.flatMap((e) => e.pts.slice(1).map((q, i) => [e.id, e.pts[i], q]).filter(([, p, q2]) => p[0] === q2[0] && p[1] !== q2[1]).map(([id, p, q2]) => ({ id, x: p[0], y0: Math.min(p[1], q2[1]), y1: Math.max(p[1], q2[1]) })));
  for (const a of v) for (const b of v) if (a.id < b.id && a.y0 < b.y1 && b.y0 < a.y1) assert.ok(Math.abs(a.x - b.x) >= 8, `${a.id} and ${b.id} run ${Math.abs(a.x - b.x)} px apart`);
});
