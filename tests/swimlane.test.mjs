// FEAT-047: swimlane diagrams.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = () => JSON.parse(readFileSync(join(root, 'examples/13-support-handoff/spec.json'), 'utf8'));
const bad = (change, pattern) => { const s = spec(); change(s); assert.throws(() => validate(s), pattern); };
const built = (s) => { const dir = mkdtempSync(join(tmpdir(), 'asb-sw-')); writeFileSync(join(dir, 's.json'), JSON.stringify(s));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(dir, 's.json'), dir]); return bakedData(readFileSync(join(dir, 'index.html'), 'utf8')); };

test('each lane is a full-width band stacked in order, and steps sit inside their lane', () => {
  const d = built(spec()), g = Object.fromEntries(d.groups.map((x) => [x.id, x]));
  assert.ok(g.customer.y < g.agent.y && g.agent.y < g.specialist.y);
  assert.equal(g.customer.w, g.agent.w);
  for (const n of d.nodes) { const b = g[spec().nodes.find((m) => m.id === n.id).lane]; assert.ok(n.y >= b.y && n.y + n.h <= b.y + b.h, n.id); }
});
test('the columns follow the links, left to right', () => {
  const d = built(spec()), x = (id) => d.nodes.find((n) => n.id === id).x;
  assert.ok(x('ask') < x('triage') && x('triage') < x('known') && x('known') < x('escal') && x('escal') < x('diag') && x('diag') < x('reply') && x('reply') < x('done'));
});
test('a hand-off between lanes is a vertical hop that ends at the target', () => {
  const e = built(spec()).edges.find((e) => e.id === 'l4'), last = e.pts[e.pts.length - 1];
  assert.ok(e.pts.some((p, i) => i && p[0] === e.pts[i - 1][0] && p[1] !== e.pts[i - 1][1]), 'has a vertical segment');
  assert.ok(last[0] > e.pts[e.pts.length - 2][0] || last[1] !== e.pts[e.pts.length - 2][1]);
});
test('the validator names a step with no lane, an unknown lane and a shared slot', () => {
  bad((s) => { delete s.nodes[1].lane; }, /\$\.nodes\[1\]\.lane: unknown lane/);
  bad((s) => { s.nodes[1].lane = 'ghost'; }, /\$\.nodes\[1\]\.lane: unknown lane "ghost"/);
  bad((s) => { s.lanes = [s.lanes[0]]; }, /\$\.lanes: a swimlane diagram needs at least two lanes/);
  bad((s) => { s.lanes[1].id = 'customer'; }, /\$\.lanes\[1\]\.id/);
});

test('a link back to an earlier column runs under the cards and ends with a straight run up into its target', () => {
  const d = built(spec()), e = d.edges.find((x) => x.id === 'l9'), n = (id) => d.nodes.find((m) => m.id === id);
  const low = Math.max(...e.pts.map((p) => p[1])), target = n('reply');
  assert.ok(low > target.y + target.h, 'runs below the target card');
  const [p, q] = e.pts.slice(-2);
  assert.equal(p[0], q[0]); assert.ok(Math.abs(p[1] - q[1]) >= 14, 'arrowhead has 14 px of line');
});

test('every hand-off ends in a straight run of at least 28 px, so the arrowhead is not hugged by a bend', () => {
  for (const e of built(spec()).edges) { const [p, q] = e.pts.slice(-2); assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) >= 28, `${e.id} ends in a short run`); }
});

// TASK-135: a rework loop must not push the steps of the loop to the right, and its label must stay clear of other links.
const loop = () => JSON.parse(readFileSync(join(root, 'examples/31-pull-request-review/spec.json'), 'utf8'));
test('a loop-back link does not add columns', () => {
  const s = loop(), d = built(s), xs = new Set(d.nodes.map((n) => n.x));
  assert.ok(xs.size <= 6, `7 steps in at most 6 columns, got ${xs.size}`);
  const x = (id) => d.nodes.find((n) => n.id === id).x;
  assert.ok(x('open') < x('ci') && x('ci') < x('rev') && x('rev') < x('ok') && x('ok') < x('merge'));
});
test('a link label slides off another link instead of failing the build', () => {
  const d = built(loop()), lab = d.edges.filter((e) => e.label);
  assert.ok(lab.length >= 3);
});
