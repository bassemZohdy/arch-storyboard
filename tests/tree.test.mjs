// FEAT-050: tree and mind-map diagrams.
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
const spec = () => JSON.parse(readFileSync(join(root, 'examples/15-product-areas/spec.json'), 'utf8'));
const bad = (change, pattern) => { const s = spec(); change(s); assert.throws(() => validate(s), pattern); };
const built = (s) => { const dir = mkdtempSync(join(tmpdir(), 'asb-tr-')); writeFileSync(join(dir, 's.json'), JSON.stringify(s));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(dir, 's.json'), dir]); return bakedData(readFileSync(join(dir, 'index.html'), 'utf8')); };

test('links are derived from parents and each child sits one column right of its parent', () => {
  const d = built(spec()), x = (id) => d.nodes.find((n) => n.id === id).x;
  assert.equal(d.edges.length, 15);
  assert.ok(x('root') < x('cat') && x('cat') < x('srch') && x('pay') < x('cards'));
});
test('a child appears with its level and its link appears with it', () => {
  const d = built(spec()), at = (id) => d.nodes.find((n) => n.id === id).from;
  assert.deepEqual([at('root'), at('cat'), at('srch'), at('cards')], [1, 1, 2, 3]);
  assert.equal(d.edges.find((e) => e.id === 'pay_cards').from, 3);
});
test('the validator names an unknown parent, two roots and a cycle with its path', () => {
  bad((s) => { s.nodes[3].parent = 'nowhere'; }, /\$\.nodes\[3\]\.parent: unknown parent "nowhere"/);
  bad((s) => { delete s.nodes[1].parent; }, /2 roots \(root, cat\); a tree has one/);
  bad((s) => { s.nodes[0].parent = 'cards'; }, /parents form a cycle: root > cards > pay > chk > root|parents form a cycle/);
});

test('a two-sided mind map puts branches on both sides of the root, with no link against the picture', () => {
  const s = JSON.parse(readFileSync(join(root, 'examples/16-mind-map/spec.json'), 'utf8')), d = built(s);
  const x = (id) => { const n = d.nodes.find((m) => m.id === id); return n.x + n.w / 2; }, r = x('root');
  assert.ok(x('mk') > r && x('en') < r && x('web') > x('mk') && x('api') < x('en'));
  assert.equal(d.edges.length, 14);
  assert.throws(() => validate({ ...s, side: 'up' }), /\$\.side: unknown side "up"/);
});

// TASK-121: direction DOWN for tree/entity; ignored elsewhere.
test('a top-down tree puts children below their parent', () => {
  const s = spec(); delete s.side; s.direction = 'DOWN';
  const d = built(s), n = (id) => d.nodes.find((q) => q.id === id);
  assert.ok(n('root').y < n('cat').y && n('cat').y < n('srch').y);
});
test('a mind map cannot run top to bottom', () => {
  const s = spec(); s.side = 'both'; s.direction = 'DOWN';
  assert.throws(() => validate(s), /top to bottom/);
});
