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

test('key order is immaterial, including nested objects and ids inherited by ordinary objects', () => {
  const a = { nodes: [{ id: 'constructor', title: 'Store', badges: { a: 1, b: 2 } }] };
  const b = { nodes: [{ title: 'Store', badges: { b: 2, a: 1 }, id: 'constructor' }] };
  assert.deepEqual(diffSpecs(a, b, { full: true }), []);
  assert.deepEqual(diffSpecs({ nodes: [] }, b), ['+ node constructor (Store)']);
  assert.throws(() => diffSpecs(a, { nodes: [...b.nodes, ...b.nodes] }), /nodes\[1\].id/);
});

test('--full catches changes to story content, settings and sequence order without changing the default', () => {
  const a = ex('07-checkout-sequence'), b = structuredClone(a);
  b.steps[0].caption += ' New';
  b.steps[0].journeys[0].at = 90;
  b.links.reverse();
  b.title = 'Payment';
  assert.deepEqual(diffSpecs(a, b), []);
  assert.deepEqual(diffSpecs(a, b, { full: true }), ['~ link order', '~ step 1: caption, journeys', '~ spec: title']);
});

test('diff --json reports identical, changed and invalid inputs with distinct exit codes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-diff-')), a = join(dir, 'a.json'), b = join(dir, 'b.json');
  const s = ex('05-refund-process-flow');
  writeFileSync(a, JSON.stringify(s));
  function run(status, value) {
    writeFileSync(b, value);
    const r = spawnSync(process.execPath, [join(root, 'bin/arch-storyboard.mjs'), 'diff', a, b, '--full', '--json'], { encoding: 'utf8' });
    assert.equal(r.status, status, r.stderr);
    return JSON.parse(r.stdout);
  }
  assert.deepEqual(run(0, JSON.stringify(s)), { different: false, changes: [] });
  s.steps[1].caption += ' changed';
  assert.deepEqual(run(1, JSON.stringify(s)), { different: true, changes: [{ op: 'change', type: 'step', step: 2, fields: ['caption'] }] });
  assert.ok(run(2, '{').error);
});

// TASK-182 review: with stories in both files, each step is counted and compared once, in its story (compareStories).
test('TASK-182 review: with stories in both files the step counts and changes are listed per story only', () => {
  const a = { stories: [{ id: 'x', title: 'X', steps: [{ title: '1' }, { title: '2' }] }, { id: 'y', title: 'Y', steps: [{ title: '3' }] }] };
  const b = structuredClone(a);
  b.stories[0].steps.push({ title: 'new' });
  b.stories[1].steps[0].title = 'Three';
  assert.deepEqual(diffSpecs(a, b, { full: true }), ['~ story x steps: 2 -> 3', '~ step 1 of story y: title']);
});
test('TASK-182 review: when only one file has stories, the flat step count is still compared', () => {
  const a = { steps: [{ title: '1' }, { title: '2' }] };
  const b = { stories: [{ id: 'x', title: 'X', steps: [{ title: '1' }, { title: '2' }, { title: '3' }] }] };
  assert.ok(diffSpecs(a, b).includes('~ steps: 2 -> 3'));
});
