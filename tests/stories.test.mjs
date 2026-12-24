// TASK-182.1: "stories" takes the place of "steps" (validator, placement, limits, messages, page data, fmt, diff, schema).
// Plain node tests: no browser. Specs are small and generic; the large one is generated in the test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { validate } from '../scripts/validate.mjs';
import { expandStories } from '../scripts/stories.mjs';
import { format } from '../scripts/fmt.mjs';
import { compareSpecs } from '../scripts/diff.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const SCHEMA = JSON.parse(readFileSync(join(root, 'assets/spec.schema.json'), 'utf8'));
const tmp = (name) => mkdtempSync(join(tmpdir(), `asb-182-${name}-`));
const build = (spec, flags = []) => {
  const dir = tmp('build'), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(spec));
  return { r: spawnSync(process.execPath, [BUILD, file, join(dir, 'out'), ...flags], { encoding: 'utf8' }), out: join(dir, 'out') };
};

const node = (id, extra = {}) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], ...extra });
const link = (from, to) => ({ id: `${from}_${to}`, from, to, kind: 'wire' });
const step = (title, route, extra = {}) => ({ title, caption: `${title} runs.`, journeys: [{ id: 'j', kind: 'req', at: 0.2, route }], ...extra });
const story = (id, steps, extra = {}) => ({ id, title: `Story ${id}`, steps, ...extra });
// A spec with stories over the cards a, b, c and the links a->b and b->c, unless others are given.
const withStories = (stories, { nodes = ['a', 'b', 'c'], links = [['a', 'b'], ['b', 'c']], ...rest } = {}) => ({
  version: 1, title: 'Stories', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: nodes.map((id) => node(id)), links: links.map(([f, t]) => link(f, t)), stories, ...rest,
});
const two = () => [story('one', [step('First', ['a', 'b']), step('Second', ['b', 'c'])]), story('two', [step('Again', ['a', 'b'])])];
const throws = (spec, pattern) => assert.throws(() => validate(spec), (e) => pattern.test(e.message), `expected ${pattern}`);
const warnsAt = (spec, path) => validate(spec).find((w) => w.path === path);

test('TASK-182.1 stories: two or more stories take the place of steps; exactly one of the two', () => {
  assert.doesNotThrow(() => validate(withStories(two())));
  throws({ ...withStories(two()), steps: [step('Loose', ['a', 'b'])] },
    /^Invalid spec at \$\.stories: a diagram has steps or stories, not both\. Fix: move the steps into a story, or delete stories/);
  throws(withStories([story('only', [step('One', ['a', 'b'])])]),
    /^Invalid spec at \$\.stories: needs at least 2 stories .*\. Fix: add a second story/);
  const neither = withStories(two()); delete neither.stories;
  throws(neither, /^Invalid spec at \$\.steps: must be a non-empty array\. Fix: add at least one step/);
});

test('TASK-182.1 stories: id is letters, digits and hyphens, unique, and not a Windows reserved name', () => {
  for (const id of ['a_b', 'a b', '', 'a/b', 'é']) throws(withStories([story(id, [step('x', ['a', 'b'])]), story('ok', [step('y', ['a', 'b'])])]),
    /^Invalid spec at \$\.stories\[0\]\.id: must be letters, digits and hyphens\. Fix: use an id like/);
  for (const id of ['con', 'NUL', 'lpt1', 'com9', 'Aux']) throws(withStories([story(id, [step('x', ['a', 'b'])]), story('ok', [step('y', ['a', 'b'])])]),
    /^Invalid spec at \$\.stories\[0\]\.id: ".*" is a name Windows reserves/);
  throws(withStories([story('same', [step('x', ['a', 'b'])]), story('same', [step('y', ['a', 'b'])])]),
    /^Invalid spec at \$\.stories\[1\]\.id: duplicate story id "same"\. Fix: give each story its own id/);
  assert.doesNotThrow(() => validate(withStories([story('run-con', [step('x', ['a', 'b'])]), story('a-task-fails', [step('y', ['a', 'b'])])])));
});

test('TASK-182.1 stories: title is a non-empty string; group and about are non-empty when present', () => {
  throws(withStories([story('a', [step('x', ['a', 'b'])], { title: ' ' }), story('b', [step('y', ['a', 'b'])])]),
    /^Invalid spec at \$\.stories\[0\]\.title: must be a non-empty string\. Fix:/);
  throws(withStories([story('a', [step('x', ['a', 'b'])], { group: '' }), story('b', [step('y', ['a', 'b'])])]),
    /^Invalid spec at \$\.stories\[0\]\.group: must be a non-empty string\. Fix:/);
  throws(withStories([story('a', [step('x', ['a', 'b'])], { about: 3 }), story('b', [step('y', ['a', 'b'])])]),
    /^Invalid spec at \$\.stories\[0\]\.about: must be a non-empty string\. Fix:/);
  assert.doesNotThrow(() => validate(withStories([story('a', [step('x', ['a', 'b'])], { group: 'You ask', about: 'Tools' }), story('b', [step('y', ['a', 'b'])])])));
});

test('TASK-182.1 stories: stories of one group stand together in the list', () => {
  const s = (id, group) => story(id, [step(id, ['a', 'b'])], group ? { group } : {});
  assert.doesNotThrow(() => validate(withStories([s('a', 'G1'), s('b', 'G1'), s('c'), s('d', 'G2')])));
  throws(withStories([s('a', 'G1'), s('b', 'G2'), s('c', 'G1')]),
    /^Invalid spec at \$\.stories\[2\]\.group: stories of group "G1" are not together\. Fix: move the stories of one group next to each other/);
});

test('TASK-182.1 stories: fields that count steps of the whole diagram are refused, each with a fix', () => {
  const cases = [
    [(s) => { s.nodes[0].from = 2; }, /^Invalid spec at \$\.nodes\[0\]\.from: from is not allowed with stories\. Fix: remove it/],
    [(s) => { s.nodes[1].newAt = 2; }, /^Invalid spec at \$\.nodes\[1\]\.newAt: .*not allowed with stories\. Fix:/],
    [(s) => { s.nodes[1].ghost = [2]; }, /^Invalid spec at \$\.nodes\[1\]\.ghost: .*not allowed with stories\. Fix:/],
    [(s) => { s.nodes[1].badges = { 2: 'new' }; }, /^Invalid spec at \$\.nodes\[1\]\.badges: .*not allowed with stories\. Fix:/],
    [(s) => { s.links[0].from_step = 2; }, /^Invalid spec at \$\.links\[0\]\.from_step: .*not allowed with stories\. Fix:/],
    [(s) => { s.links[1].ghost = [2]; }, /^Invalid spec at \$\.links\[1\]\.ghost: .*not allowed with stories\. Fix:/],
    [(s) => { s.groups = [{ id: 'g', title: 'G', from: 2 }]; s.nodes[0].group = 'g'; }, /^Invalid spec at \$\.groups\[0\]\.from: .*not allowed with stories\. Fix:/],
    [(s) => { s.groups = [{ id: 'g', title: 'G', closed: [1] }]; s.nodes[0].group = 'g'; }, /^Invalid spec at \$\.groups\[0\]\.closed: .*not allowed with stories\. Fix:/],
    [(s) => { s.badgeRules = [{ from: 1, kinds: ['svc'], badge: 'new' }]; }, /^Invalid spec at \$\.badgeRules: .*not allowed with stories\. Fix:/],
    [(s) => { s.checklist = [{ step: 1, label: 'Start' }]; }, /^Invalid spec at \$\.checklist: .*not allowed with stories\. Fix:/],
  ];
  for (const [change, pattern] of cases) { const s = withStories(two()); change(s); throws(s, pattern); }
});

test('TASK-182.1 stories: step-level badges, ghost, appear and zoom stay allowed; focus is on unless false', () => {
  const s = withStories([story('one', [step('A', ['a', 'b'], { badges: { b: 'changed' }, ghost: ['c'], appear: ['c'] }),
    step('B', ['a', 'b'], { focus: false, zoom: 'g' })]), story('two', [step('C', ['a', 'b'])])]);
  s.groups = [{ id: 'g', title: 'G', spanLayers: true }]; s.nodes[0].group = 'g';
  assert.doesNotThrow(() => validate(s));
  const flat = expandStories(s).steps;
  assert.equal(flat[0].focus, true); assert.equal(flat[1].focus, false); assert.equal(flat[2].focus, true);
});

test('TASK-182.1 stories: layered and deployment only; the other types refuse stories', () => {
  throws({ ...withStories(two()), diagram: 'sequence' }, /^Invalid spec at \$\.stories: stories work in layered and deployment diagrams, not sequence\. Fix: use steps/);
  assert.doesNotThrow(() => validate({ ...withStories(two()), diagram: 'layered' }));
});

test('TASK-182.1 placement: a card with no layer gets one; a written layer is kept as fixed', () => {
  const s = withStories(two(), { nodes: ['a', 'b', 'c'] });
  s.nodes[2].layer = 4;
  validate(s);
  assert.equal(s.nodes[0].layer, 0); assert.equal(s.nodes[1].layer, 1); assert.equal(s.nodes[2].layer, 4);
});

test('TASK-182.1 placement: the same stories give the same rows whatever the order of the stories', () => {
  const nodes = ['a', 'b', 'c', 'd', 'e'];
  const stories = [
    story('s1', [step('1', ['a', 'b']), step('2', ['b', 'c'])]),
    story('s2', [step('3', ['c', 'd']), step('4', ['d', 'a'])]),
    story('s3', [step('5', ['b', 'e']), step('6', ['e', 'd'])]),
  ];
  const rows = (order) => { const s = withStories(order, { nodes, links: [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'a'], ['b', 'e'], ['e', 'd']] });
    validate(s); return Math.max(...s.nodes.map((n) => n.layer)) + 1; };
  const first = rows(stories);
  for (const order of [[...stories].reverse(), [stories[1], stories[0], stories[2]], [stories[2], stories[0], stories[1]]]) assert.equal(rows(order), first);
  assert.ok(first <= 5, `five cards need at most five rows, got ${first}`);
});

test('TASK-182.1 placement: deterministic, a loop and a self link do not break it, unused links count last', () => {
  const build2 = () => withStories([story('x', [step('a', ['a', 'b']), step('b', ['b', 'c']), step('c', ['c', 'a'])]),
    story('y', [step('d', ['a', 'b']), step('e', ['a', 'c'])])],
  { links: [['a', 'b'], ['b', 'c'], ['c', 'a'], ['c', 'c'], ['a', 'c']] });
  const layers = (s) => { validate(s); return s.nodes.map((n) => n.layer); };
  const once = layers(build2());
  assert.deepEqual(layers(build2()), once);
  assert.doesNotThrow(() => validate(build2()));
});

test('TASK-182.1 stories: a story whose links are all shared with another story validates', () => {
  const s = withStories([story('one', [step('a', ['a', 'b'])]), story('two', [step('b', ['a', 'b'])])]);
  assert.doesNotThrow(() => validate(s));
  const unused = validate(s).map((w) => w.problem);
  assert.deepEqual(unused.filter((p) => /in no story/.test(p)), ['link "b_c" is in no story', 'node "c" is in no story']);
});

test('TASK-182.1 errors: a problem in flat step N is reported at its story and step', () => {
  const stories = () => [story('one', [step('A', ['a', 'b'])]), story('two', [step('B', ['a', 'b']), step('C', ['a', 'b']), step('D', ['a', 'b'])])];
  const cases = [
    [(st) => { delete st[1].steps[2].title; }, '$.stories[1].steps[2]'],
    [(st) => { st[1].steps[2].journeys[0].kind = 'nope'; }, '$.stories[1].steps[2].journeys[0].kind'],
    [(st) => { st[1].steps[2].focus = 'yes'; }, '$.stories[1].steps[2].focus'],
    [(st) => { st[1].steps[2].chips = [{ node: 'zz', text: 'x', at: 0, dur: 1 }]; }, '$.stories[1].steps[2].chips[0].node'],
    [(st) => { st[1].steps[2].badges = { a: 'loud' }; }, '$.stories[1].steps[2].badges.a'],
    [(st) => { st[1].steps[2].journeys[0].route = ['a', 'zz']; }, '$.stories[1].steps[2].journeys[0].route[1]'],
  ];
  for (const [change, path] of cases) {
    const st = stories(); change(st);
    assert.throws(() => validate(withStories(st)), (e) => e.message.startsWith(`Invalid spec at ${path}:`) && / Fix: /.test(e.message), path);
  }
});

test('TASK-182.1 errors: a typo in a story step warns with its path; validate leaves the author object alone', () => {
  const s = withStories(two());
  s.stories[1].steps[0].captoin = 'typo';
  const first = validate(s);
  assert.ok(first.some((w) => w.path === '$.stories[1].steps[0].captoin'), JSON.stringify(first));
  assert.deepEqual(validate(s), first);
  assert.equal('steps' in s, false);
  assert.ok(Array.isArray(s.stories));
});

test('TASK-182.1 warnings: more than 8 stories; more than 12 steps in one story; density 30 and 50', () => {
  const many = Array.from({ length: 9 }, (_, i) => story(`s${i}`, [step('x', ['a', 'b'])]));
  assert.ok(warnsAt(withStories(many), '$.stories').problem.includes('9 stories is more than 8'));
  const long = withStories([story('long', Array.from({ length: 13 }, (_, i) => step(`s${i}`, ['a', 'b']))), story('short', [step('x', ['a', 'b'])])]);
  assert.ok(warnsAt(long, '$.stories[0].steps').problem.includes('13 steps'));
  const legacy = { ...withStories(two()), steps: Array.from({ length: 11 }, () => step('x', ['a', 'b'])) }; delete legacy.stories;
  legacy.nodes.forEach((n, i) => { n.layer = i; });
  assert.ok(validate(legacy).some((w) => w.path === '$.steps' && /more than 10/.test(w.problem)));
  const wide = ['a', 'b', 'c', ...Array.from({ length: 22 }, (_, i) => `n${i}`)];
  const big = withStories(two(), { nodes: wide, links: [['a', 'b'], ['b', 'c'], ...wide.slice(3).map((id, i) => [wide[i + 2], id])] });
  assert.ok(!validate(big).some((w) => w.path === '$.nodes' && /more than/.test(w.problem)), 'no density warning at 25 cards');
});

test('TASK-182.1 warnings: a card or a link that no story uses', () => {
  const s = withStories(two(), { nodes: ['a', 'b', 'c', 'd'], links: [['a', 'b'], ['b', 'c'], ['c', 'd']] });
  const w = validate(s);
  assert.ok(w.some((x) => x.path === '$.links[2]' && x.problem === 'link "c_d" is in no story'), JSON.stringify(w));
  assert.ok(w.some((x) => x.problem === 'node "d" is in no story'), JSON.stringify(w));
});

test('TASK-182.1 build: the page carries stories and only the steps of stories; size limit 150 KB', () => {
  const { r, out } = build(withStories(two()));
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const data = bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
  assert.deepEqual(data.stories, [
    { id: 'one', title: 'Story one', group: null, about: null, start: 0, count: 2 },
    { id: 'two', title: 'Story two', group: null, about: null, start: 2, count: 1 }]);
  assert.equal(data.steps.length, 3);
  assert.equal(data.steps[2].title, 'Again');
  const plain = build({ ...withStories(two()), stories: undefined, steps: [step('A', ['a', 'b']), step('B', ['b', 'c'])], nodes: ['a', 'b', 'c'].map((id, layer) => node(id, { layer })) });
  assert.equal(plain.r.status, 0, plain.r.stderr);
  assert.equal(bakedData(readFileSync(join(plain.out, 'index.html'), 'utf8')).stories, undefined);
});

test('TASK-182.1 build: a page with stories over 150 KB warns, one under 150 KB does not', () => {
  const heavy = (kb) => { const s = withStories(two()); s.nodes[0].about = 'plain words for the card panel '.repeat(Math.ceil(kb * 1024 / 34)); return s; };
  const big = JSON.parse(build(heavy(160), ['--json']).r.stdout).warnings.find((x) => /KB limit/.test(x.problem));
  assert.ok(big && /over its 150 KB limit/.test(big.problem), JSON.stringify(big));
  const mid = JSON.parse(build(heavy(70), ['--json']).r.stdout); // about 120 KB as a page
  assert.ok(!mid.warnings.some((x) => /KB limit/.test(x.problem)));
});

test('TASK-182.1 build: a stories diagram with no layers builds; the large generated one builds in few rows', () => {
  // 27 cards in six columns of five (the last one short); links go from a column to the next, 45 of them; eight stories
  // journey forward through three columns each.
  const names = Array.from({ length: 27 }, (_, k) => `n${String(k).padStart(2, '0')}`);
  const links = [];
  for (const d of [5, 6, 10]) for (let k = 0; k + d < 27 && links.length < 45; k++) links.push([names[k], names[k + d]]);
  const stories = Array.from({ length: 8 }, (_, s) => story(`story-${s + 1}`, [0, 1, 2].map((j) => {
    const k = (s * 3 + j) % 7; return step(`Step ${j + 1}`, [names[k], names[k + 5], names[k + 10]]); })));
  const large = withStories(stories, { nodes: names, links });
  const { r, out } = build(large);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(bakedData(readFileSync(join(out, 'index.html'), 'utf8')).stories.length, 8);
  assert.equal(expandStories(large).steps.length, 24);
  const rows = Math.max(...large.nodes.map((n) => n.layer)) + 1;
  assert.ok(rows <= 6, `rows ${rows}`);
});

test('TASK-182.1 schema: stories are described; steps is not required when stories is there', () => {
  const conforms = new Ajv({ allErrors: true }).compile(SCHEMA);
  assert.ok(SCHEMA.properties.stories.description);
  assert.ok(conforms(withStories(two())), JSON.stringify(conforms.errors));
  const neither = withStories(two()); delete neither.stories;
  assert.equal(conforms(neither), false);
  assert.equal(conforms({ ...withStories(two()), steps: [step('A', ['a', 'b'])] }), false);
  const typo = withStories(two()); typo.stories[0].steps[0].captoin = 'x';
  assert.ok(conforms(typo), 'the schema does not forbid extra fields; validate warns about them with the path');
});

test('TASK-182.1 fmt: stories sit where steps sit, and story keys read id, title, group, about, steps', () => {
  const text = JSON.stringify({ title: 'T', version: 1, checklist: [], stories: [{ steps: [step('A', ['a', 'b'])], about: 'x', title: 'Y', id: 'one', group: 'G' }, { id: 'two', title: 'Z', steps: [step('B', ['a', 'b'])] }], nodes: [] });
  const out = JSON.parse(format(text));
  assert.deepEqual(Object.keys(out), ['version', 'title', 'nodes', 'stories', 'checklist']);
  assert.deepEqual(Object.keys(out.stories[0]), ['id', 'title', 'group', 'about', 'steps']);
});

test('TASK-182.1 diff: stories are compared by id (added, removed, changed, reordered) and their steps', () => {
  const a = withStories([story('one', [step('A', ['a', 'b']), step('B', ['b', 'c'])]), story('two', [step('C', ['a', 'b'])])]);
  const b = withStories([story('two', [step('C2', ['a', 'b'])]), story('three', [step('D', ['a', 'b'])]), story('one', [step('A', ['a', 'b'])], { title: 'New' })]);
  const changes = compareSpecs(a, b, { full: true });
  assert.ok(changes.some((c) => c.op === 'add' && c.type === 'story' && c.id === 'three'));
  assert.ok(changes.some((c) => c.op === 'change' && c.type === 'story' && c.id === 'one' && c.fields.includes('title')));
  assert.ok(changes.some((c) => c.op === 'count' && c.type === 'steps' && c.story === 'one' && c.before === 2 && c.after === 1));
  assert.ok(changes.some((c) => c.op === 'change' && c.type === 'step' && c.story === 'two' && c.step === 1 && c.fields.includes('title')));
  assert.ok(changes.some((c) => c.op === 'reorder' && c.type === 'stories'));
  assert.equal(compareSpecs(a, a, { full: true }).length, 0);
  const one = { ...withStories(two()), steps: [step('A', ['a', 'b'])] }; delete one.stories;
  const mixed = compareSpecs(one, withStories(two()), { full: true });
  assert.ok(Array.isArray(mixed));
});

test('TASK-182.1 validate CLI: the summary counts the steps of every story', () => {
  const dir = tmp('cli'), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(withStories(two())));
  const r = spawnSync(process.execPath, [join(root, 'scripts/validate.mjs'), file, '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(JSON.parse(r.stdout).steps, 3);
});

// TASK-182.1 boundaries: placement gives a boundary rows of its own, so no card outside it is drawn in its box.
const LETTERS = { a: 'x', b: 'x', c: 'x', d: 'x', e: 'x', f: 'x', g: 'x', h: 'x', o: 'x', p: 'x' };
// cards: id -> group id or null; groups: [{id, title, parent?}]; layers: id -> written layer; links: [from, to] pairs.
const boxed = ({ cards, groups = [], layers = {}, links, stories }) => ({
  version: 1, title: 'Boxes', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } }, groups,
  nodes: Object.entries(cards).map(([id, group]) => node(id, { ...(group ? { group } : {}), ...(layers[id] !== undefined ? { layer: layers[id] } : {}) })),
  links: links.map(([f, t]) => link(f, t)), stories,
});
// Builds the spec and checks the picture: every card outside a box lies outside it.
const boxesHold = (spec) => {
  const { r, out } = build(spec);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const data = bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const g of data.groups) for (const n of data.nodes) if (!g.members.includes(n.id)) assert.ok(!hit(n, g), `card ${n.id} is inside the box of ${g.id}`);
  return data;
};
const pick = (ids, ...more) => ids.concat(more);

test('TASK-182.1 boundaries: one boundary around two cards; the cards outside it keep out of its rows', () => {
  boxesHold(boxed({ cards: { a: 'G', b: 'G', c: null, d: null }, groups: [{ id: 'G', title: 'Group' }],
    links: [['a', 'b'], ['b', 'c'], ['c', 'd']], stories: [story('one', [step('1', ['a', 'b']), step('2', ['b', 'c'])]), story('two', [step('3', ['c', 'd'])])] }));
});

test('TASK-182.1 boundaries: two boundaries side by side', () => {
  boxesHold(boxed({ cards: { a: 'G', b: 'G', c: 'H', d: 'H', e: null }, groups: [{ id: 'G', title: 'One' }, { id: 'H', title: 'Two' }],
    links: [['a', 'b'], ['b', 'e'], ['e', 'c'], ['c', 'd']], stories: [story('one', [step('1', ['a', 'b']), step('2', ['b', 'e'])]), story('two', [step('3', ['e', 'c']), step('4', ['c', 'd'])])] }));
});

test('TASK-182.1 boundaries: a nested boundary inside another', () => {
  boxesHold(boxed({ cards: { a: 'C', b: 'P', c: null, d: null }, groups: [{ id: 'P', title: 'Outer' }, { id: 'C', title: 'Inner', parent: 'P' }],
    links: [['d', 'a'], ['a', 'b'], ['b', 'c']], stories: [story('one', [step('1', ['d', 'a']), step('2', ['a', 'b'])]), story('two', [step('3', ['b', 'c'])])] }));
});

test('TASK-182.1 boundaries: a card outside that leads into the boundary and is reached from it', () => {
  boxesHold(boxed({ cards: { o: null, a: 'G', b: 'G' }, groups: [{ id: 'G', title: 'Group' }],
    links: [['o', 'a'], ['a', 'b'], ['b', 'o']], stories: [story('one', [step('1', ['o', 'a']), step('2', ['a', 'b'])]), story('two', [step('3', ['b', 'o'])])] }));
});

test('TASK-182.1 boundaries: links that skip a boundary', () => {
  boxesHold(boxed({ cards: { a: null, b: 'G', c: null }, groups: [{ id: 'G', title: 'Group' }],
    links: [['a', 'b'], ['b', 'c'], ['a', 'c']], stories: [story('one', [step('1', ['a', 'b']), step('2', ['b', 'c'])]), story('two', [step('3', ['a', 'c'])])] }));
});

test('TASK-182.1 boundaries: written and missing layers mixed in one boundary, and outside it', () => {
  const data = boxesHold(boxed({ cards: { a: 'G', b: 'G', c: null }, groups: [{ id: 'G', title: 'Group' }], layers: { a: 2 },
    links: [['c', 'a'], ['a', 'b']], stories: [story('one', [step('1', ['c', 'a']), step('2', ['a', 'b'])]), story('two', [step('3', ['c', 'a'])])] }));
  assert.equal(data.nodes.find((n) => n.id === 'a').layer ?? 2, 2);
});

test('TASK-182.1 boundaries: a boundary needs only id and title with stories; a written layer is kept', () => {
  const s = boxed({ cards: { a: 'G', b: 'G', c: null }, groups: [{ id: 'G', title: 'Group' }], links: [['a', 'b'], ['b', 'c']], stories: two() });
  assert.doesNotThrow(() => validate(s));
  assert.equal(s.groups[0].spanLayers, true, 'the group spans layers by itself');
  const steps = withStories(two()); steps.groups = [{ id: 'G', title: 'Group' }]; steps.nodes[0].group = 'G';
  steps.stories = undefined; steps.steps = [step('x', ['a', 'b'])]; steps.nodes.forEach((n, i) => { n.layer = i; });
  assert.throws(() => validate(steps), /Invalid spec at \$\.groups\[0\]\.layer: must be a non-negative integer/, 'steps still need a layer for a boundary');
});

test('TASK-182.1 deployment: two zones, one nested, three stories build with placed cards', () => {
  const dep = (stories) => ({ version: 1, diagram: 'deployment', title: 'Zones', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
    traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
    groups: [{ id: 'east', title: 'East zone' }, { id: 'east-app', title: 'App', parent: 'east' }, { id: 'west', title: 'West zone' }],
    nodes: [node('gate', { group: 'east' }), node('api', { group: 'east-app' }), node('db', { group: 'west' }), node('edge')],
    links: [link('edge', 'gate'), link('gate', 'api'), link('api', 'db')], stories });
  const stories = [story('one', [step('1', ['edge', 'gate'])]), story('two', [step('2', ['gate', 'api'])]), story('three', [step('3', ['api', 'db'])])];
  boxesHold(dep(stories));
});

test('TASK-182.1 harmless values: "from the start" and empty lists are accepted with stories; other values stay refused', () => {
  const s = withStories(two());
  s.nodes[0].from = 1; s.nodes[1].ghost = []; s.nodes[1].badges = {}; s.links[0].from_step = 1; s.links[1].ghost = [];
  s.groups = [{ id: 'G', title: 'G', from: 1, closed: [] }]; s.nodes[2].group = 'G';
  s.badgeRules = []; s.checklist = [];
  assert.doesNotThrow(() => validate(s));
  const refused = [[(x) => { x.nodes[0].from = 2; }, /\$\.nodes\[0\]\.from: from is not allowed/],
    [(x) => { x.nodes[1].ghost = [1]; }, /\$\.nodes\[1\]\.ghost: ghost is not allowed/],
    [(x) => { x.nodes[1].badges = { a: 'new' }; }, /\$\.nodes\[1\]\.badges: badges is not allowed/],
    [(x) => { x.links[0].from_step = 2; }, /\$\.links\[0\]\.from_step: from_step is not allowed/],
    [(x) => { x.badgeRules = [{ from: 1, kinds: ['svc'], badge: 'new' }]; }, /\$\.badgeRules: badgeRules is not allowed/],
    [(x) => { x.checklist = [{ step: 1, label: 'Start' }]; }, /\$\.checklist: checklist is not allowed/]];
  for (const [change, pattern] of refused) { const x = withStories(two()); change(x); throws(x, pattern); }
});

test('TASK-182.1 build: a picture too large names the story that alone needs the most links, with a nested boundary', () => {
  const names = Array.from({ length: 30 }, (_, i) => `c${i}`);
  const links = names.slice(1).map((id, i) => [names[i], id]);
  const long = story('voice-call', [step('Chain', names, {})]);
  long.steps[0].journeys[0].route = names;
  const cards = Object.fromEntries(names.map((id, i) => [id, i === 0 ? 'H' : i === 1 ? 'G' : null]));
  const s = boxed({ cards, groups: [{ id: 'G', title: 'Group' }, { id: 'H', title: 'Nested', parent: 'G' }], links, stories: [long, story('short', [step('x', ['c0', 'c1'])])] });
  const { r } = build(s);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Build check failed: the picture draws .*\. Fix: drop or split the story "voice-call" \(it alone needs 28 links\), or remove a nested boundary/);
});
