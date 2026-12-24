// TASK-189: ids and fields that a plain object would answer with an inherited member (constructor, toString) do not crash
// the build or the checks; a card id __proto__ cannot work and is refused with a clear message.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { checkStories } from '../scripts/stories.mjs';
import { assignLayers } from '../scripts/relations.mjs';
import { badgesOf } from '../scripts/badges.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const kinds = { svc: { color: '#38bdf8' } }, edgeKinds = { wire: { color: '#64748b' } }, traffic = { req: { color: '#38bdf8', shape: 'circle', filled: true } };
const card = (id, layer) => ({ id, kind: 'svc', title: id, sub: [], size: [120, 44], layer });
const link = (id, from, to) => ({ id, from, to, kind: 'wire' });
const story = (id, route) => ({ id, title: id, steps: [{ title: id, caption: 'Runs.', journeys: [{ id: 'j', kind: 'req', at: 0.2, route }] }] });
const stories = (ids) => ({ version: 1, title: 'Ids', kinds, edgeKinds, traffic, nodes: [card('constructor', 0), card('toString', 1), card('end', 2)],
  links: [link('l1', 'constructor', 'toString'), link('l2', 'toString', 'end')],
  stories: [story('one', ['constructor', 'toString', 'end']), story('two', ['constructor', 'toString'])], ...ids });
const errorOf = (fn) => { try { fn(); } catch (e) { return e.message; } return null; };

test('TASK-189 ids: stories whose cards, links or boundaries are not lists are refused with a path and a fix', () => {
  for (const key of ['nodes', 'links', 'groups']) {
    const spec = stories({ [key]: { not: 'a list' } });
    const message = errorOf(() => validate(spec));
    assert.match(message ?? '', new RegExp(`Invalid spec at \\$\\.${key}: .+\\. Fix: `), key);
  }
  assert.doesNotThrow(() => checkStories({ stories: [], nodes: [] }, () => {}));
});
test('TASK-189 ids: the layers of cards named like Object.prototype members are assigned as for any other name', () => {
  const s = { nodes: [{ id: 'constructor' }, { id: 'toString' }], links: [{ from: 'constructor', to: 'toString' }] };
  assignLayers(s);
  assert.deepEqual(s.nodes.map((n) => n.layer), [0, 1]);
});
test('TASK-189 ids: a story picture with cards named constructor and toString builds and marks their stories', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-ids-')), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(stories({})));
  const r = spawnSync(process.execPath, [BUILD, file, join(dir, 'out')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const data = bakedData(readFileSync(join(dir, 'out', 'index.html'), 'utf8'));
  assert.deepEqual(data.nodes.find((n) => n.id === 'constructor').in, [0, 1]);
  assert.deepEqual(data.nodes.find((n) => n.id === 'end').in, [0]);
});
test('TASK-189 ids: a card named __proto__ is refused by the validator with a path and a fix', () => {
  const message = errorOf(() => validate({ ...stories({}), nodes: [card('__proto__', 0), card('b', 1)], links: [link('l', '__proto__', 'b')], stories: [story('one', ['__proto__', 'b']), story('two', ['b'])] }));
  assert.match(message ?? '', /Invalid spec at \$\.nodes\[0\]\.id: .+\. Fix: /);
});
test('TASK-189 ids: a badge read for a card named constructor finds no badge, not the inherited function', () => {
  const spec = { steps: [{ badges: {} }] };
  assert.equal(badgesOf(spec, { id: 'constructor', kind: 'svc' }).size, 0);
});
test('TASK-189 ids: a boundary named __proto__ is refused by the validator with a path and a fix', () => {
  const spec = { version: 1, title: 'Boundary', kinds, edgeKinds, traffic, nodes: [card('a', 0), { ...card('b', 1), group: '__proto__' }],
    links: [link('l1', 'a', 'b')], groups: [{ id: '__proto__', title: 'P', spanLayers: true }], steps: [{ title: 'One', caption: 'Runs.', journeys: [{ id: 'j', kind: 'req', at: 0.2, route: ['a', 'b'] }] }] };
  assert.match(errorOf(() => validate(spec)) ?? '', /Invalid spec at \$\.groups\[0\]\.id: .+\. Fix: /);
});
