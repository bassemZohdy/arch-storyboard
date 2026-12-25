// TASK-186.1 part B: "layer" may be left out of a layered diagram with plain steps. Placement reads the plain steps as one story;
// a boundary with neither layer nor spanLayers spans layers by itself. Plain node tests: no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { expandStories } from '../scripts/stories.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const VALIDATE = join(root, 'scripts/validate.mjs');
const tmp = (name) => mkdtempSync(join(tmpdir(), `asb-186-1-${name}-`));

const card = (id, extra = {}) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], ...extra });
const link = (from, to) => ({ id: `${from}_${to}`, from, to, kind: 'wire' });
const hop = (title, route) => ({ title, caption: `${title} runs.`, journeys: [{ id: 'j', kind: 'req', at: 0.2, route }] });
// A layered spec with plain steps and no layers, unless the caller gives other parts.
const plain = ({ ids = ['a', 'b', 'c'], links = [['a', 'b'], ['b', 'c']], steps = [hop('1', ['a', 'b']), hop('2', ['b', 'c'])], ...rest } = {}) => ({
  version: 1, title: 'Plain', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: ids.map((id) => card(id)), links: links.map(([f, t]) => link(f, t)), steps, ...rest,
});
const rowOf = (s) => Object.fromEntries(s.nodes.map((n) => [n.id, n.layer]));
// The validator's answer for a spec: its message, or 'ok'. A TypeError or a message that is not the validator's fails the test.
const outcome = (s) => {
  try { validate(s); return 'ok'; }
  catch (e) {
    assert.ok(!(e instanceof TypeError), `raw TypeError: ${e.message}`);
    assert.match(e.message, /^Invalid spec at /, 'the validator names the path and the fix');
    return e.message;
  }
};

test('TASK-186.1 chain: cards without a layer go left to right in layer order', () => {
  const s = plain();
  validate(s);
  assert.deepEqual(rowOf(s), { a: 0, b: 1, c: 2 });
});

test('TASK-186.1 chain: diagram "layered" written out is the same as leaving it out', () => {
  const s = plain({ diagram: 'layered' });
  validate(s);
  assert.deepEqual(rowOf(s), { a: 0, b: 1, c: 2 });
});

test('TASK-186.1 fork and join: the fork shares a row and the join comes after both branches', () => {
  const s = plain({ ids: ['a', 'b', 'c', 'd'], links: [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd']],
    steps: [hop('1', ['a', 'b']), hop('2', ['a', 'c']), hop('3', ['b', 'd']), hop('4', ['c', 'd'])] });
  validate(s);
  assert.deepEqual(rowOf(s), { a: 0, b: 1, c: 1, d: 2 });
});

test('TASK-186.1 loop back: the link that closes the loop is not counted', () => {
  const s = plain({ links: [['a', 'b'], ['b', 'c'], ['c', 'a']], steps: [hop('1', ['a', 'b']), hop('2', ['b', 'c']), hop('3', ['c', 'a'])] });
  validate(s);
  assert.deepEqual(rowOf(s), { a: 0, b: 1, c: 2 });
});

test('TASK-186.1 boundary: only id and title around some cards, the others outside', () => {
  const s = plain({ ids: ['a', 'b', 'c'], steps: [hop('1', ['a', 'b']), hop('2', ['b', 'c'])], groups: [{ id: 'G', title: 'Group' }] });
  s.nodes[1].group = 'G'; s.nodes[2].group = 'G';
  assert.doesNotThrow(() => validate(s));
  assert.equal(s.groups[0].spanLayers, true, 'the boundary spans layers by itself');
  const r = rowOf(s);
  assert.ok(r.a < r.b && r.b < r.c, `rows ${JSON.stringify(r)} run along the chain`);
});

test('TASK-186.1 boundary: spanLayers is set when every card has a layer', () => {
  const s = plain({ groups: [{ id: 'G', title: 'Group' }] });
  s.nodes.forEach((n, i) => { n.layer = i; });
  s.nodes[1].group = 'G';
  validate(s);
  assert.equal(s.groups[0].spanLayers, true);
  assert.equal(s.groups[0].layer, undefined, 'it gets no layer');
});

test('TASK-186.1 a written layer stays where it is, and the cards without one go after it', () => {
  const s = plain();
  s.nodes[0].layer = 2;
  validate(s);
  assert.equal(s.nodes[0].layer, 2, 'the written layer does not move');
  assert.ok(s.nodes[1].layer > 2 && s.nodes[2].layer > s.nodes[1].layer, `rows ${JSON.stringify(rowOf(s))}`);
});

test('TASK-186.1 a written layer that is not a whole number of 0 or more is still refused', () => {
  for (const [bad, shown] of [['1', '"1"'], [-1, '-1'], [1.5, '1.5']]) {
    const s = plain();
    s.nodes[1].layer = bad;
    assert.throws(() => validate(s), (e) => e.message === 'Invalid spec at $.nodes[1].layer: must be a non-negative integer. Fix: set the layout intent layer (column) as 0, 1, 2, ...', `layer ${shown}`);
  }
});

test('TASK-186.1 a second run of validate gives the same layers', () => {
  const s = plain({ ids: ['a', 'b', 'c', 'd'], links: [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd']],
    steps: [hop('1', ['a', 'b']), hop('2', ['a', 'c']), hop('3', ['b', 'd']), hop('4', ['c', 'd'])] });
  validate(s);
  const first = rowOf(s);
  validate(s);
  assert.deepEqual(rowOf(s), first);
  assert.deepEqual(expandStories(s).nodes.map((n) => n.layer), s.nodes.map((n) => n.layer));
});

test('TASK-186.1 direction: left to right with RIGHT, top to bottom with DOWN', () => {
  const build = (direction) => {
    const dir = tmp(direction), file = join(dir, 'spec.json');
    writeFileSync(file, JSON.stringify(plain({ direction })));
    const r = spawnSync(process.execPath, [BUILD, file, join(dir, 'out')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const nodes = Object.fromEntries(bakedData(readFileSync(join(dir, 'out', 'index.html'), 'utf8')).nodes.map((n) => [n.id, n]));
    return nodes;
  };
  const right = build('RIGHT');
  assert.ok(right.a.x < right.b.x && right.b.x < right.c.x, 'x grows with the layer');
  const down = build('DOWN');
  assert.ok(down.a.y < down.b.y && down.b.y < down.c.y, 'y grows with the layer');
});

test('TASK-186.1 a story-free spec: the links its steps do not use are still placed', () => {
  const s = plain({ ids: ['a', 'b', 'c', 'd'], links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['a', 'd']],
    steps: [hop('1', ['a', 'b']), hop('2', ['b', 'c'])] });
  validate(s);
  const r = rowOf(s);
  assert.ok(Number.isInteger(r.d), 'd is placed');
  assert.ok(r.a < r.b && r.b < r.c, `rows ${JSON.stringify(r)}`);
});

test('TASK-186.1 damaged plain specs: the validator gives the same message as with layers written', () => {
  const written = () => { const s = plain(); s.nodes.forEach((n, i) => { n.layer = i; }); return s; };
  const damage = {
    'nodes null': (s) => { s.nodes = null; }, 'nodes a number': (s) => { s.nodes = 5; }, 'nodes a string': (s) => { s.nodes = 'x'; },
    'nodes missing': (s) => { delete s.nodes; }, 'node null': (s) => { s.nodes[1] = null; }, 'node id a number': (s) => { s.nodes[1].id = 7; },
    'node id missing': (s) => { delete s.nodes[1].id; }, 'node id duplicated': (s) => { s.nodes[2].id = 'a'; },
    'node group unknown': (s) => { s.nodes[1].group = 'nope'; }, 'node group a number': (s) => { s.nodes[1].group = 5; },
    'links null': (s) => { s.links = null; }, 'links a number': (s) => { s.links = 5; }, 'links a string': (s) => { s.links = 'x'; },
    'links missing': (s) => { delete s.links; }, 'link null': (s) => { s.links[0] = null; }, 'link from unknown': (s) => { s.links[0].from = 'zz'; },
    'link to a number': (s) => { s.links[0].to = 3; }, 'link id missing': (s) => { delete s.links[0].id; },
    'groups null': (s) => { s.groups = null; }, 'groups a number': (s) => { s.groups = 5; }, 'groups a string': (s) => { s.groups = 'x'; },
    'group null': (s) => { s.groups = [null]; }, 'group a number': (s) => { s.groups = [5]; },
    'group id missing': (s) => { s.groups = [{ title: 'G' }]; s.nodes[1].group = undefined; }, 'group parent unknown': (s) => { s.groups = [{ id: 'G', title: 'G', parent: 'nope' }]; s.nodes[1].group = 'G'; },
    'steps null': (s) => { s.steps = null; }, 'steps a number': (s) => { s.steps = 5; }, 'steps a string': (s) => { s.steps = 'x'; },
    'steps missing': (s) => { delete s.steps; }, 'step null': (s) => { s.steps[0] = null; }, 'step a number': (s) => { s.steps[0] = 5; },
    'step without journeys': (s) => { delete s.steps[0].journeys; }, 'journeys null': (s) => { s.steps[0].journeys = null; },
    'journeys a number': (s) => { s.steps[0].journeys = 5; }, 'journeys a string': (s) => { s.steps[0].journeys = 'x'; },
    'journey null': (s) => { s.steps[0].journeys = [null]; }, 'route null': (s) => { s.steps[0].journeys[0].route = null; },
    'route a number': (s) => { s.steps[0].journeys[0].route = 5; }, 'route a string': (s) => { s.steps[0].journeys[0].route = 'ab'; },
    'route with a node that is missing': (s) => { s.steps[0].journeys[0].route = ['a', 'zz']; },
    'route with numbers': (s) => { s.steps[0].journeys[0].route = [1, 2]; }, 'route with null ends': (s) => { s.steps[0].journeys[0].route = [null, 'b']; },
    'route with one node': (s) => { s.steps[0].journeys[0].route = ['a']; },
    'route with a missing link': (s) => { s.steps[0].journeys[0].route = ['c', 'a']; },
    'links of a journey missing': (s) => { s.steps[0].journeys[0] = { id: 'j', kind: 'req', at: 0.2, links: ['nope'] }; },
    'links of a journey a string': (s) => { s.steps[0].journeys[0] = { id: 'j', kind: 'req', at: 0.2, links: 'a_b' }; },
  };
  for (const [name, change] of Object.entries(damage)) {
    const withLayers = written(), without = plain();
    change(withLayers); change(without);
    assert.equal(outcome(without), outcome(withLayers), name);
  }
});

test('TASK-186.1 a deployment spec with plain steps is not placed by the layered rule', () => {
  const s = plain({ diagram: 'deployment', groups: [{ id: 'eu', title: 'EU region' }] });
  s.nodes.forEach((n) => { n.group = 'eu'; });
  const before = JSON.stringify(s);
  assert.equal(expandStories(s), s, 'the spec is not copied or changed');
  assert.equal(JSON.stringify(s), before, 'no layer and no spanLayers are written');
  assert.doesNotThrow(() => validate(s));
});

test('TASK-186.1 --json: validate reports a plain spec without layers as ok with its counts', () => {
  const dir = tmp('json'), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(plain()));
  const r = spawnSync(process.execPath, [VALIDATE, file, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const v = JSON.parse(r.stdout);
  assert.equal(v.ok, true);
  assert.deepEqual([v.nodes, v.links, v.steps], [3, 2, 2]);
});
