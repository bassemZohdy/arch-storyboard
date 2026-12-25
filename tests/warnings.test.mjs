// FEAT-032 / FEAT-033 / FEAT-034: density, orphan and unused-definition warnings; build reports them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { parseSpec } from '../scripts/read-spec.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// The finished spec, as every command reads it (a spec with calm is laid over its CALM file).
const spec = (n = '01-monolith-to-services') => parseSpec(join(root, 'examples', n, 'spec.json'));

test('no example produces a warning', () => {
  for (const d of readdirSync(join(root, 'examples'))) assert.deepEqual(validate(spec(d)), [], d);
});
test('an unused edge kind and an unlinked node each warn with a path', () => {
  const s = spec(); s.edgeKinds.extra = { color: '#112233' };
  s.nodes.push({ ...s.nodes[0], id: 'lonely', ports: [] });
  const w = validate(s);
  assert.ok(w.some((x) => x.path === '$.edgeKinds.extra'));
  assert.ok(w.some((x) => x.path === `$.nodes[${s.nodes.length - 1}]` && /lonely/.test(x.problem)));
});
test('a sequence that is too tall warns, a long but short-enough one does not', () => {
  const s = spec('07-checkout-sequence');
  const plain = spec('07-checkout-sequence'); plain.frames = []; plain.phases = []; plain.steps.forEach((st) => { st.chips = []; }); while (plain.links.length < 12) plain.links.push({ ...plain.links[0], id: `y${plain.links.length}` });
  assert.ok(!validate(plain).some((x) => x.path === '$.links'));
  while (s.links.length <= 16) s.links.push({ ...s.links[0], id: `x${s.links.length}` });
  assert.ok(validate(s).some((x) => x.path === '$.links'));
});
test('build prints the warnings and build --json carries them without failing', () => {
  const s = spec(); s.edgeKinds.extra = { color: '#112233' };
  const dir = mkdtempSync(join(tmpdir(), 'asb-w-')); writeFileSync(join(dir, 's.json'), JSON.stringify(s));
  const run = (...a) => spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 's.json'), dir, ...a], { encoding: 'utf8' });
  const text = run(); assert.equal(text.status, 0); assert.match(text.stdout, /Warning at \$\.edgeKinds\.extra/);
  const j = JSON.parse(run('--json').stdout); assert.equal(j.ok, true); assert.equal(j.warnings[0].path, '$.edgeKinds.extra');
});

test('two links running the same way between one pair warn as overwired; sequence messages do not', () => {
  const s = spec();
  s.edgeKinds.alt = { color: '#334455' };
  s.links.push({ ...s.links[0], id: 'twin', kind: 'alt' });
  const w = validate(s);
  assert.ok(w.some((x) => x.path === `$.links[${s.links.length - 1}]` && /overwired/.test(x.problem) && x.problem.includes(s.links[0].id)), 'the second of the pair warns');
  const q = spec('07-checkout-sequence');
  assert.ok(validate(q).every((x) => !/overwired/.test(x.problem)), 'a sequence may repeat a pair in one direction');
});

test('a caption over 220 characters warns with its step path', async () => {
  const { validate: v } = await import('../scripts/validate.mjs');
  const { readFileSync: r } = await import('node:fs');
  const s = JSON.parse(r(new URL('../examples/01-monolith-to-services/spec.json', import.meta.url), 'utf8'));
  s.steps[0].caption = 'x'.repeat(221);
  const w = v(s).find((x) => x.path === '$.steps[0].caption');
  assert.ok(w && /221 characters/.test(w.problem));
});

test('type warnings: an empty lane, a wrapper-only group and a tree that is too deep', async () => {
  const { validate: v } = await import('../scripts/validate.mjs');
  const { readFileSync: r } = await import('node:fs');
  const load = (d) => JSON.parse(r(new URL(`../examples/${d}/spec.json`, import.meta.url), 'utf8'));
  const sw = load('13-support-handoff'); sw.lanes.push({ id: 'ghost', title: 'Nobody' });
  assert.ok(v(sw).some((w) => w.path === '$.lanes[3]' && /no steps/.test(w.problem)));
  const dp = load('14-deployment-regions'); dp.groups.push({ id: 'outer', title: 'Outer' }); dp.groups[0].parent = 'outer';
  assert.ok(v(dp).some((w) => /only wraps one other group/.test(w.problem)));
  const tr = load('15-product-areas'); tr.nodes.push({ id: 'd4', kind: 'detail', title: 'Deep', parent: 'cards', size: [130, 34], from: 3 }, { id: 'd5', kind: 'detail', title: 'Deeper', parent: 'd4', size: [130, 34], from: 3 });
  assert.ok(v(tr).some((w) => /levels deep/.test(w.problem)));
});

test('TASK-105 a self-loop drawn without ports warns and names the two-N-port fix; with ports it is quiet', () => {
  const s = spec('06-order-state-machine');
  s.nodes.push({ ...s.nodes[0], id: 'idle', ports: [], layer: 9 });
  s.links.push({ id: 'self', from: 'idle', to: 'idle', kind: s.links[0].kind, label: 'retry' });
  const w = validate(s).filter((x) => x.path === `$.links[${s.links.length - 1}]`);
  assert.equal(w.length, 1);
  assert.match(w[0].problem, /loops ".+" back to itself with no ports/);
  assert.match(w[0].fix, /N:loop_out/);
  assert.deepEqual(validate(spec('17-circuit-breaker')), [], 'the ported example is the recipe and stays quiet');
});

test('TASK-110 a sequence taller than the 588 px stage warns with its estimate; the examples that fit stay quiet', () => {
  const s = spec('18-oauth-login');
  assert.deepEqual(validate(s), [], '11 messages, 2 frames and 1 phase are 587 px');
  s.phases.push({ id: 'p2', title: 'Call the API', messages: ['m9', 'm10', 'm11', 'm12'] });
  const w = validate(s).filter((x) => x.path === '$.links');
  assert.equal(w.length, 1);
  assert.match(w[0].problem, /need about 621 px/);
  assert.match(w[0].fix, /drop a phase/);
});

// TASK-134: a swimlane row with nothing above it in the lane is empty height.
test('a swimlane row that skips a row in its lane is warned about; row 1 as a branch row is not', () => {
  const s = spec('20-hospital-triage');
  assert.equal(validate(s).filter((w) => /no step in row/.test(w.problem)).length, 0);
  s.nodes.find((n) => n.id === 'review').row = 3;
  const w = validate(s).filter((x) => /no step in row 2/.test(x.problem));
  assert.equal(w.length, 1); assert.match(w[0].fix, /row 2/);
});

// TASK-138: touching bars of one timeline row leave no room for their link.
test('a timeline link between touching bars of one row is warned about', () => {
  const s = spec('10-project-timeline'), l = s.links[0], a = s.nodes.find((n) => n.id === l.from), b = s.nodes.find((n) => n.id === l.to);
  b.row = a.row; b.start = a.end; b.end = a.end + 2;
  assert.ok(validate(s).some((w) => /no room for its arrow/.test(w.problem)));
});
test('two opposite links between plain cards warn; ports clear it', () => {
  const s = spec('39-download-states');
  assert.ok(!validate(s).some((x) => /opposite directions/.test(x.problem)));
  s.nodes.forEach((n) => { delete n.ports; });
  s.links.forEach((l) => { l.from = l.from.split('.')[0]; l.to = l.to.split('.')[0]; });
  assert.ok(validate(s).some((x) => /opposite directions/.test(x.problem)));
});

// A part that no step shows warns (advice only): a node, link or group that starts after the last step and that no step
// brings in through its own ghost list, a step's appear or a step's ghost. The example set never warns (see above).
test('a node, link or group that starts after the last step and is never shown warns; a shown one does not', () => {
  const N = () => spec().steps.length;
  const unshown = (s, id) => { s.steps.forEach((st) => { st.appear = (st.appear || []).filter((x) => x !== id); st.ghost = (st.ghost || []).filter((x) => x !== id); }); };
  const late = (mutate) => { const s = spec(); s.steps.forEach((st) => { delete st.journeys; delete st.chips; delete st.badges; }); const n = N(); mutate(s, n); return validate(s).filter((w) => /no step shows/.test(w.problem)); };
  const node = (s, n) => { s.nodes[0].from = n + 1; unshown(s, s.nodes[0].id); };
  assert.deepEqual(late((s, n) => node(s, n)).map((w) => w.path), ['$.nodes[0]']);
  assert.deepEqual(late((s, n) => { node(s, n); s.steps[n - 1].appear = [s.nodes[0].id]; }), [], 'a step appear shows it');
  assert.deepEqual(late((s, n) => { node(s, n); s.steps[0].ghost = [s.nodes[0].id]; }), [], 'a step ghost shows it');
  assert.deepEqual(late((s, n) => { node(s, n); s.nodes[0].ghost = [n]; }), [], 'its own ghost within range shows it');
  assert.equal(late((s, n) => { node(s, n); s.nodes[0].ghost = [n + 2]; }).length, 1, 'a ghost past the last step does not');
  const link = (s, n) => { s.links[0].from_step = n + 1; };
  assert.deepEqual(late((s, n) => link(s, n)).map((w) => w.path), ['$.links[0]']);
  assert.deepEqual(late((s, n) => { link(s, n); s.links[0].ghost = [n]; }), [], 'an in-range ghost shows the link');
  const group = (s, n) => { s.groups = [{ id: 'late', title: 'Late', from: n + 1, layer: 0 }]; s.nodes[1].group = 'late'; };
  assert.deepEqual(late((s, n) => group(s, n)).map((w) => w.path), ['$.groups[0]']);
  assert.deepEqual(late((s, n) => { group(s, n); s.groups[0].from = n; }), [], 'a group that starts on the last step is shown');
});
