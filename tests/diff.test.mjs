// FEAT-069: arch-storyboard diff lists added, removed and changed nodes and links.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { diffSpecs } from '../scripts/diff.mjs';

const root = join(import.meta.dirname, '..');
const ex = (n) => JSON.parse(readFileSync(join(root, `examples/${n}/spec.json`), 'utf8'));
test('added, removed and changed parts are listed by id', () => {
  const a = ex('11-shop-data-model'), b = structuredClone(a);
  b.nodes.push({ id: 'tag', kind: a.nodes[0].kind, title: 'Tag', fields: [{ name: 'id' }] });
  b.nodes = b.nodes.filter((n) => n.id !== 'ret'); b.nodes.find((n) => n.id === 'order').title = 'Orders';
  const d = diffSpecs(a, b);
  assert.ok(d.includes('+ node tag (Tag)') && d.includes('- node ret') && d.includes('~ node order: title'), d.join('\n'));
});
test('the command exits 0 for identical specs and 1 for different ones', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-diff-')), a = join(dir, 'a.json'), b = join(dir, 'b.json');
  const s = ex('05-refund-process-flow'); writeFileSync(a, JSON.stringify(s)); writeFileSync(b, JSON.stringify(s));
  const run = () => spawnSync(process.execPath, [join(root, 'bin/arch-storyboard.mjs'), 'diff', a, b], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  s.nodes.pop(); writeFileSync(b, JSON.stringify(s)); assert.equal(run().status, 1);
});
