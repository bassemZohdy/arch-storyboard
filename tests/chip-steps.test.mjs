// TASK-189: a chip is checked against the badges the other cards show in the same step, not against every badge a card can
// carry in any step; its stack is as high as the page draws it (n * 21 - 2 for the step's own n). Builds run as the CLI does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const build = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-chip-')), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(spec));
  return spawnSync(process.execPath, [BUILD, file, join(dir, 'out')], { encoding: 'utf8' });
};

// Left to right: a feeds x and y, which stand one above the other in one layer; both feed z. y may get its own gap.
const card = (id, layer, extra = {}) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], layer, ...extra });
const chip = (node, text, n = 1) => Array.from({ length: n }, () => ({ node, text, at: 0, dur: 1 }));
const picture = ({ steps, y = {} }) => ({
  version: 1, title: 'Chips', direction: 'RIGHT', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: [card('a', 0), card('x', 1), card('y', 1, y), card('z', 2)],
  links: [{ id: 'ax', from: 'a', to: 'x', kind: 'wire' }, { id: 'ay', from: 'a', to: 'y', kind: 'wire' }, { id: 'xz', from: 'x', to: 'z', kind: 'wire' }, { id: 'yz', from: 'y', to: 'z', kind: 'wire' }],
  steps: steps.map((st, i) => ({ title: `Step ${i + 1}`, caption: 'One step.', journeys: [{ id: 'j', kind: 'req', at: 0.2, route: ['a', 'x', 'z'] }], ...st })),
});
const CHIP = 'LONG CHIP TEXT';

test('TASK-189 chips: a chip in one step and a FAILED badge in a later step build together', () => {
  const r = build(picture({ steps: [{ chips: chip('x', CHIP) }, { badges: { y: 'failed' } }] }));
  assert.equal(r.status, 0, r.stderr);
});
test('TASK-189 chips: in the same step, with room between the cards, the chip and the badge build together', () => {
  const r = build(picture({ steps: [{ chips: chip('x', CHIP), badges: { y: 'failed' } }], y: { gap: 60 } }));
  assert.equal(r.status, 0, r.stderr);
});
test('TASK-189 chips: in the same step, a chip really touching the badge of the card below is still refused', () => {
  const r = build(picture({ steps: [{ chips: chip('x', CHIP), badges: { y: 'failed' } }] }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Build check failed: chip "LONG CHIP TEXT" on x touches badge failed on y\. Fix: increase the row gap or shorten the chip text/);
});
test('TASK-189 chips: a stack of two chips is 40 px high, so a badge 44 px under the card is clear of it', () => {
  const r = build(picture({ steps: [{ chips: chip('x', CHIP, 2), badges: { y: 'failed' } }], y: { gap: 56 } }));
  assert.equal(r.status, 0, r.stderr);
});
test('TASK-189 chips: the same stack with the badge 28 px under the card still touches it and is refused', () => {
  const r = build(picture({ steps: [{ chips: chip('x', CHIP, 2), badges: { y: 'failed' } }], y: { gap: 40 } }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Build check failed: .* touches/);
});
