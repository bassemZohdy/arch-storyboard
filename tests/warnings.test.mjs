// FEAT-032 / FEAT-033 / FEAT-034: density, orphan and unused-definition warnings; build reports them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = (n = '01-monolith-to-services') => JSON.parse(readFileSync(join(root, 'examples', n, 'spec.json'), 'utf8'));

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
test('more than 12 sequence messages warns', () => {
  const s = spec('07-checkout-sequence');
  while (s.links.length <= 12) s.links.push({ ...s.links[0], id: `x${s.links.length}` });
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
