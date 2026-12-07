// FEAT-046: class diagrams.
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
const spec = () => JSON.parse(readFileSync(join(root, 'examples/12-payment-classes/spec.json'), 'utf8'));
const bad = (change, pattern) => { const s = spec(); change(s); assert.throws(() => validate(s), pattern); };
const built = (s) => { const dir = mkdtempSync(join(tmpdir(), 'asb-cl-')); writeFileSync(join(dir, 's.json'), JSON.stringify(s));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(dir, 's.json'), dir]); return bakedData(readFileSync(join(dir, 'index.html'), 'utf8')); };

test('a class is drawn as a title, a stereotype, an attribute block and a method block', () => {
  const d = built(spec()), p = d.nodes.find((n) => n.id === 'payment');
  assert.deepEqual(p.lines.map((l) => l.text), ['Payment', '«interface»', '+ charge(m: money)', '+ refund(m: money)']);
  assert.equal(p.rules.length, 1, 'an interface with no attributes has only the method block');
  assert.equal(d.nodes.find((n) => n.id === 'checkout').rules.length, 2);
});
test('each relationship gets its UML end markers and dash', () => {
  const d = built(spec()), kind = (id) => d.edgeKinds[d.edges.find((e) => e.id === id).kind];
  assert.deepEqual([kind('k_p').start, kind('k_p').end], ['diamond', 'none']);
  assert.deepEqual([kind('k_r').start, kind('k_r').end], ['diamond-filled', 'none']);
  assert.equal(kind('b_p').start, 'triangle'); assert.equal(kind('b_p').dash, '6 4');
  assert.equal(kind('c_b').start, 'triangle'); assert.equal(kind('c_b').dash, undefined);
  assert.deepEqual([kind('b_a').end, kind('b_a').dash], ['arrow-open', '6 4']);
});
test('the parent sits above its children and links keep one port each', () => {
  const d = built(spec()), y = (id) => d.nodes.find((n) => n.id === id).y;
  assert.ok(y('payment') < y('base') && y('base') < y('card') && y('base') < y('wallet'));
  const ends = d.edges.filter((e) => e.id === 'c_b' || e.id === 'w_b').map((e) => e.pts[0][0]);
  assert.notEqual(ends[0], ends[1], 'two children attach to the parent at different points');
});
test('the validator names an unknown relationship, stereotype and empty class', () => {
  bad((s) => { s.links[0].rel = 'owns'; }, /\$\.links\[0\]\.rel: unknown relationship "owns"/);
  bad((s) => { s.nodes[0].stereotype = 'trait'; }, /\$\.nodes\[0\]\.stereotype: unknown stereotype "trait"/);
  bad((s) => { s.nodes[0].attributes = []; s.nodes[0].methods = []; }, /\$\.nodes\[0\]\.methods/);
  bad((s) => { s.nodes[0].methods = [7]; }, /\$\.nodes\[0\]\.methods: must be an array of strings/);
});
test('implementing something that is not an interface warns', () => {
  const s = spec(); s.nodes.find((n) => n.id === 'payment').stereotype = undefined;
  const w = validate(s).find((x) => /not an interface/.test(x.problem));
  assert.ok(w && w.path === '$.links[2].to');
});
