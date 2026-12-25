// TASK-186.2: a CALM architecture (FINOS) is a source of a diagram. readCalm checks the file and names what it describes under the
// diagram's own ids; specOf makes the spec (sizes, looks, steps or stories). Every command reads a CALM file through parseSpec.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { readCalm, calmKind, CALM } from '../scripts/calm.mjs';
import { specOf } from '../scripts/calm-spec.mjs';
import { parseSpec } from '../scripts/read-spec.mjs';
import { validate } from '../scripts/validate.mjs';
import { expected, problemOf } from '../scripts/verdict.mjs';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = (name) => join(root, 'tests/fixtures/calm', name);
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-calm-'));
const writeArch = (json, name = 'arch.architecture.json') => { const file = join(tmp(), name); writeFileSync(file, JSON.stringify(json)); return file; };
const buildPage = (file) => {
  const dir = tmp();
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
  return readFileSync(join(dir, 'index.html'), 'utf8');
};

// Small architectures written in the test: parts, connections and flows.
const part = (id, type = 'service', name = id, description = '') => ({ 'unique-id': id, 'node-type': type, name, description });
const wire = (id, from, to) => ({ 'unique-id': id, 'relationship-type': { connects: { source: { node: from }, destination: { node: to } } } });
const step = (rel, n, description = 'It happens', direction) => ({ 'relationship-unique-id': rel, 'sequence-number': n, description, ...(direction ? { direction } : {}) });
const flow = (id, transitions, name = id, description = '') => ({ 'unique-id': id, name, description, transitions });
const arch = (nodes, relationships, flows) => ({ name: 'Test', nodes, relationships, flows: flows ?? [flow('f', relationships.map((r, i) => step(r['unique-id'], i + 1)))] });
const built = (json) => specOf(readCalm(json, 'arch.architecture.json'));
const refused = (fn, re) => assert.throws(fn, (e) => {
  assert.match(e.message, /^Invalid CALM file /);
  assert.match(e.message, re);
  assert.match(e.message, /\. Fix: /);
  return true;
});
const flowSteps = (spec) => (spec.stories ? spec.stories.flatMap((st) => st.steps) : spec.steps);
const journeysOf = (spec) => flowSteps(spec).map((s) => s.journeys.map((j) => `${j.id}:${j.kind}${j.reply ? `>${j.reply}` : ''}${j.roundTrip ? '*' : ''}:${j.route.join('>')}`));
const card = (spec, id) => spec.nodes.find((n) => n.id === id);
const plain = () => arch([part('a', 'actor', 'Alice'), part('b', 'service', 'Bee')], [wire('ab', 'a', 'b')]);

test('TASK-186.2 an architecture is recognised by its relationships list or by nodes that hold a unique-id; our own specs are not CALM', () => {
  assert.equal(calmKind(readJson(fixture('shop.architecture.json'))), 'architecture');
  assert.equal(calmKind({ nodes: [{ 'unique-id': 'a', 'node-type': 'actor', name: 'A' }] }), 'architecture');
  assert.equal(calmKind({ relationships: [] }), 'architecture');
  assert.equal(calmKind(readJson(join(root, 'examples/01-monolith-to-services/spec.json'))), null);
  assert.equal(calmKind({ version: 1, title: 'x', nodes: [{ id: 'a', kind: 'k', title: 'A' }], links: [] }), null);
  assert.equal(calmKind(null), null);
  assert.equal(calmKind([{ 'unique-id': 'a' }]), null);
});

test('TASK-186.2 a flow document, a pattern and a decorator are refused by name, with a hint to pass the architecture', () => {
  const cases = { 'flow-document.json': 'flow', 'pattern.json': 'pattern', 'decorator.json': 'decorator' };
  const what = { flow: 'a CALM flow document', pattern: 'a CALM pattern', decorator: 'a CALM decorator' };
  for (const [file, kind] of Object.entries(cases)) {
    assert.equal(calmKind(readJson(fixture(file))), kind, file);
    assert.throws(() => parseSpec(fixture(file)), (e) => {
      assert.equal(e.message.startsWith(`Invalid CALM file ${file} at $: this is ${what[kind]}, not an architecture.`), true, e.message);
      assert.match(e.message, /Fix: pass the architecture file/);
      return true;
    }, file);
  }
});

// TASK-197.2: a timeline is read by parseSpec itself (tests/calm-timeline.test.mjs); a timeline with one moment is refused there.
test('TASK-197.2 a timeline is recognised as a timeline; with one moment it is refused at $.moments', () => {
  assert.equal(calmKind(readJson(fixture('timeline.json'))), 'timeline');
  assert.throws(() => parseSpec(fixture('timeline.json')), (e) => {
    assert.match(e.message, /^Invalid CALM file timeline\.json at \$\.moments: the timeline has 1 moment, and it needs at least two/);
    return true;
  });
});

test('TASK-186.2 parseSpec returns the spec made from a CALM file, marked with its file name; every example spec loads as before', () => {
  const spec = parseSpec(fixture('shop.architecture.json'));
  assert.equal(spec.version, 1);
  assert.equal(spec[CALM].file, 'shop.architecture.json');
  assert.ok(Array.isArray(spec[CALM].notes));
  assert.deepEqual(Object.keys(spec).includes(String(CALM)), false, 'the mark is a symbol key, not a field');
  assert.equal(JSON.stringify(spec).includes('shop.architecture'), false, 'the mark does not reach JSON');
  for (const name of readdirSync(join(root, 'examples'))) {
    const file = join(root, 'examples', name, 'spec.json');
    if (!existsSync(file) || readJson(file).calm !== undefined) continue; // a spec with calm is checked by calm-example.test.mjs
    assert.deepEqual(parseSpec(file), readJson(file), `${name} loads as before`);
  }
});

test('TASK-186.2 a CALM file with a byte-order mark is read; invalid JSON in it is the same error as for a spec', () => {
  const file = join(tmp(), 'broken.architecture.json');
  writeFileSync(file, '\uFEFF{"nodes": [');
  assert.throws(() => parseSpec(file), (e) => /^Invalid JSON in .*broken\.architecture\.json: /.test(e.message), 'a JSON error names the file');
  writeFileSync(file, `\uFEFF${JSON.stringify(plain())}`);
  assert.equal(parseSpec(file)[CALM].file, 'broken.architecture.json');
});

test('TASK-186.2 ids keep letters, digits, - and _; other characters become -, and two that end up the same get -2, -3', () => {
  const nodes = [part('a.b'), part('a b'), part('a:b'), part('café'), part('x-2'), part('x 2'), part('constructor'), part('__proto__')];
  const spec = built(arch(nodes, [wire('r1', 'a.b', 'constructor')], [flow('f', [step('r1', 1)])]));
  const ids = spec.nodes.map((n) => n.id);
  assert.deepEqual(ids, ['a-b', 'a-b-2', 'a-b-3', 'caf-', 'x-2', 'x-2-2', 'constructor', 'calm-__proto__']);
  assert.equal(card(spec, 'a-b').title, 'a.b');
});

test('TASK-186.2 a wire id from a relationship never takes an id another relationship already has', () => {
  const nodes = [part('p'), part('q'), part('s')];
  const rels = [{ 'unique-id': 'r1', 'relationship-type': { interacts: { actor: 'p', nodes: ['q', 's'] } } }, wire('r1-2', 'q', 's')];
  const spec = built(arch(nodes, rels, [flow('f', [step('r1', 1), step('r1-2', 2)])]));
  const links = spec.links.map((l) => l.id);
  assert.equal(new Set(links).size, links.length, links.join(','));
  assert.equal(spec.links.length, 3);
});

test('TASK-186.2 titles and sub-lines are single lines; a multi-line description becomes about; a blank description leaves about out', () => {
  const spec = built(arch([part('a', 'actor', '  Alice\n  Smith  ', ' Buys in\nthe shop. '), part('b', 'service', 'Bee', '   ')], [wire('ab', 'a', 'b')],
    [flow('f', [step('ab', 1, '')], 'Flow')]));
  assert.equal(card(spec, 'a').title, 'Alice Smith');
  assert.deepEqual(card(spec, 'a').sub, ['actor']);
  assert.equal(card(spec, 'a').about, 'Buys in\nthe shop.');
  assert.equal('about' in card(spec, 'b'), false);
  assert.equal(flowSteps(spec)[0].title, 'Alice Smith → Bee');
  assert.equal(flowSteps(spec)[0].caption, 'Alice Smith → Bee.', 'a blank caption is the title with a full stop');
});

test('TASK-186.2 known node types get their look; datastore is drawn as a database; an unknown type is one neutral colour with no icon', () => {
  const types = ['actor', 'webclient', 'service', 'database', 'datastore', 'data-asset', 'system', 'ecosystem', 'network', 'ldap', 'ai:agent'];
  const nodes = types.map((t, i) => part(`n${i}`, t, `Part ${i}`));
  const rels = types.slice(1).map((t, i) => wire(`r${i}`, `n${i}`, `n${i + 1}`));
  const spec = built(arch(nodes, rels));
  const k = spec.kinds;
  assert.deepEqual([k.actor.icon, k.webclient.icon, k.service.icon, k.system.icon, k.ecosystem.icon, k.network.icon, k.ldap.icon],
    ['user', 'globe', 'gear', 'server', 'cloud', 'cloud', 'key']);
  assert.equal(k.database.shape, 'database');
  assert.equal(k.datastore.shape, 'database');
  assert.equal(k['data-asset'].shape, 'document');
  assert.equal(k['ai-agent'].icon, undefined);
  assert.equal(k['ai-agent'].shape, undefined);
  assert.match(k['ai-agent'].color, /^#[0-9a-f]{6}$/);
  assert.equal(card(spec, 'n10').kind, 'ai-agent');
});

test('TASK-186.2 a node type of __proto__ or constructor is an ordinary kind name', () => {
  const spec = built(arch([part('a', '__proto__', 'A'), part('b', 'constructor', 'B')], [wire('ab', 'a', 'b')]));
  assert.equal(Object.hasOwn(spec.kinds, 'calm-__proto__'), true);
  assert.equal(Object.hasOwn(spec.kinds, 'constructor'), true);
  assert.equal(card(spec, 'a').kind, 'calm-__proto__');
});

test('TASK-186.2 only the kinds, edge kinds, traffic and legend entries that the picture uses are declared', () => {
  const spec = built(plain());
  assert.deepEqual(Object.keys(spec.kinds).sort(), ['actor', 'service']);
  assert.deepEqual(Object.keys(spec.edgeKinds), ['link']);
  assert.deepEqual(Object.keys(spec.traffic), ['request']);
  assert.deepEqual(spec.legend, [{ kind: 'request', label: 'Request' }]);
});

test('TASK-186.2 a card is at least 130 px wide, wide enough for its title and sub-line, a round number of pixels, and 44 px high', () => {
  const spec = built(arch([part('a', 'service', 'An order service with a long name for the picture'), part('b', 'service', 'Bee')], [wire('ab', 'a', 'b')]));
  const [w, h] = card(spec, 'a').size;
  assert.ok(w > 130 && w % 10 === 0, `width ${w}`);
  assert.equal(h, 44);
  assert.deepEqual(card(spec, 'b').size, [130, 44]);
});

test('TASK-186.2 a boundary holds its parts, nested as the containers are; a container that has wires also gets a card of its own id inside it', () => {
  const nodes = [part('outer', 'system', 'Outer'), part('inner', 'system', 'Inner'), part('a', 'service', 'Alpha'), part('b', 'service', 'Beta')];
  const rels = [{ 'unique-id': 'c1', 'relationship-type': { 'composed-of': { container: 'outer', nodes: ['inner'] } } },
    { 'unique-id': 'c2', 'relationship-type': { 'composed-of': { container: 'inner', nodes: ['a'] } } }, wire('w', 'a', 'inner')];
  const spec = built(arch(nodes, rels, [flow('f', [step('w', 1)])]));
  assert.deepEqual(spec.groups, [{ id: 'outer', title: 'Outer' }, { id: 'inner', title: 'Inner', parent: 'outer' }]);
  assert.equal(card(spec, 'a').group, 'inner');
  assert.equal(card(spec, 'inner').group, 'inner', 'the container card sits in its own boundary');
  assert.equal(card(spec, 'b').group, undefined);
  assert.equal(spec.nodes.some((n) => n.id === 'outer'), false, 'a container without wires has no card');
});

test('TASK-186.2 a part in two containers is drawn in the one it is composed-of, and a note names the other', () => {
  const nodes = [part('x', 'system', 'Shop'), part('y', 'ecosystem', 'Cloud'), part('p', 'service', 'Payments'), part('q', 'service', 'Queue')];
  const rels = [{ 'unique-id': 'c1', 'relationship-type': { 'composed-of': { container: 'x', nodes: ['p'] } } },
    { 'unique-id': 'c2', 'relationship-type': { 'deployed-in': { container: 'y', nodes: ['p'] } } },
    { 'unique-id': 'c3', 'relationship-type': { 'composed-of': { container: 'y', nodes: ['q'] } } }, wire('w', 'p', 'q')];
  const arch1 = readCalm(arch(nodes, rels, [flow('f', [step('w', 1)])]), 'arch.architecture.json');
  assert.equal(card(specOf(arch1), 'p').group, 'x');
  const note = arch1.notes.find((n) => /two containers/.test(n.problem));
  assert.ok(note, 'a note about the part in two containers');
  assert.equal(note.path, '$.relationships[1]');
  assert.match(note.problem, /Payments/);
  assert.match(note.problem, /Cloud/);
  assert.match(note.problem, /arch\.architecture\.json/);
});

test('TASK-186.2 containers that hold each other in a loop are refused with the path of the relationship', () => {
  const nodes = [part('a', 'system'), part('b', 'system')];
  const rels = [{ 'unique-id': 'c1', 'relationship-type': { 'composed-of': { container: 'a', nodes: ['b'] } } },
    { 'unique-id': 'c2', 'relationship-type': { 'composed-of': { container: 'b', nodes: ['a'] } } }, wire('w', 'a', 'b')];
  refused(() => readCalm(arch(nodes, rels), 'arch.architecture.json'), /loop/);
  refused(() => readCalm(arch(nodes, rels), 'arch.architecture.json'), /\$\.relationships\[\d\]/);
});

test('TASK-186.2 a part that contains itself is refused at the nodes it names', () => {
  const rels = [{ 'unique-id': 'c1', 'relationship-type': { 'composed-of': { container: 'a', nodes: ['a'] } } }];
  refused(() => readCalm(arch([part('a', 'system')], rels, []), 'arch.architecture.json'), /contains itself/);
});

test('TASK-186.2 a container with no parts and no wires is left out, with a note', () => {
  const nodes = [part('x', 'system', 'Empty'), part('a', 'service', 'Alpha'), part('b', 'service', 'Beta')];
  const rels = [{ 'unique-id': 'c1', 'relationship-type': { 'composed-of': { container: 'x', nodes: [] } } }, wire('w', 'a', 'b')];
  const a = readCalm(arch(nodes, rels, [flow('f', [step('w', 1)])]), 'arch.architecture.json');
  assert.equal(specOf(a).groups, undefined);
  assert.ok(a.notes.some((n) => /no parts/.test(n.problem) && n.path === '$.relationships[0]'));
});

test('TASK-186.2 all relationships between the same two parts are one wire, named by the first; one way is a link', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('r1', 'a', 'b'), wire('r2', 'a', 'b')]));
  assert.deepEqual(spec.links.map((l) => [l.id, l.from, l.to, l.kind]), [['r1', 'a', 'b', 'link']]);
  assert.deepEqual(journeysOf(spec)[0], ['t1:request:a>b'], 'the first move of the step');
});

test('TASK-186.2 relationships that point both ways become one wire with an arrowhead at each end', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('ab', 'a', 'b'), wire('ba', 'b', 'a')]));
  assert.equal(spec.links.length, 1);
  assert.equal(spec.links[0].kind, 'both');
  assert.deepEqual(spec.edgeKinds.both, { color: spec.edgeKinds.both.color, start: 'arrow', end: 'arrow' });
});

test('TASK-186.2 a relationship from a part to itself is allowed', () => {
  const spec = built(arch([part('a', 'service', 'Loop')], [wire('self', 'a', 'a')]));
  assert.deepEqual(spec.links.map((l) => [l.from, l.to]), [['a', 'a']]);
});

test('TASK-186.2 an interacts relationship with several parts is one wire per part; a transition over it moves to each of them at once', () => {
  const nodes = [part('a', 'actor', 'Alice'), part('b', 'service', 'Bee'), part('c', 'service', 'Cee')];
  const spec = built(arch(nodes, [{ 'unique-id': 'i', 'relationship-type': { interacts: { actor: 'a', nodes: ['b', 'c'] } } }]));
  assert.deepEqual(spec.links.map((l) => [l.from, l.to]), [['a', 'b'], ['a', 'c']]);
  assert.deepEqual(journeysOf(spec), [['t1:request:a>b', 't1-2:request:a>c']]);
  assert.equal(flowSteps(spec)[0].title, 'Alice → Bee, Cee');
});

test('TASK-186.2 options are not drawn: a note says so, and a transition over them has no move', () => {
  const rels = [{ 'unique-id': 'o', 'relationship-type': { options: ['encrypted'] } }, wire('w', 'a', 'b')];
  const a = readCalm(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], rels, [flow('f', [step('o', 1), step('w', 2)])]), 'arch.architecture.json');
  assert.ok(a.notes.some((n) => /options/.test(n.problem) && n.path === '$.relationships[0]'));
  const spec = specOf(a);
  assert.deepEqual(flowSteps(spec)[0].journeys, []);
  assert.equal(flowSteps(spec)[0].title, 'o', 'the title is the relationship id');
});

test('TASK-186.2 an interacts relationship with no parts draws nothing and says so', () => {
  const rels = [{ 'unique-id': 'i', 'relationship-type': { interacts: { actor: 'a', nodes: [] } } }, wire('w', 'a', 'b')];
  const a = readCalm(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], rels, [flow('f', [step('w', 1)])]), 'arch.architecture.json');
  assert.ok(a.notes.some((n) => n.path === '$.relationships[0]' && /no wire|draws nothing/.test(n.problem)));
});

test('TASK-186.2 transitions are played in sequence-number order; equal numbers share one step, all moves starting together', () => {
  const nodes = [part('a', 'actor', 'A'), part('b', 'service', 'B'), part('c', 'service', 'C')];
  const rels = [wire('r1', 'a', 'b'), wire('r2', 'b', 'c')];
  const spec = built(arch(nodes, rels, [flow('f', [step('r2', 2, 'second'), step('r1', 1, 'first'), step('r2', 1, 'also first')])]));
  assert.deepEqual(journeysOf(spec), [['t1:request:a>b', 't1-2:request:b>c'], ['t2:request:b>c']]);
  assert.equal(flowSteps(spec)[0].caption, 'first. also first.');
  assert.equal(flowSteps(spec).length, 2);
});

test('TASK-186.2 a transition directly after the same relationship, forward and then back, joins it as a round trip', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')],
    [flow('f', [step('w', 1, 'Asks'), step('w', 2, 'Answers', 'destination-to-source')])]));
  assert.deepEqual(journeysOf(spec), [['t1:request>answer*:a>b']]);
  assert.equal(flowSteps(spec)[0].caption, 'Asks. Answers.');
});

test('TASK-186.2 a move back first and a move forward after it do not join; the reverse order is never a round trip', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')],
    [flow('f', [step('w', 1, 'Back', 'destination-to-source'), step('w', 2, 'Forth')])]));
  assert.deepEqual(journeysOf(spec), [['t1:answer:b>a'], ['t2:request:a>b']]);
});

test('TASK-186.2 a round trip is not joined when a second transition shares its number', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b'), wire('v', 'a', 'b')],
    [flow('f', [step('w', 1), step('v', 1), step('w', 2, 'Back', 'destination-to-source')])]));
  assert.equal(flowSteps(spec).length, 2);
  assert.deepEqual(journeysOf(spec), [['t1:request:a>b', 't1-2:request:a>b'], ['t2:answer:b>a']]);
});

test('TASK-186.2 a lone move against its relationship is an answer, drawn from the destination', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')],
    [flow('f', [step('w', 1, 'Back', 'destination-to-source')])]));
  assert.deepEqual(journeysOf(spec), [['t1:answer:b>a']]);
});

test('TASK-186.2 a transition over a containment has a step with its caption and no move, titled by the container and its parts; a note says it', () => {
  const nodes = [part('shop', 'system', 'Shop'), part('api', 'service', 'Shop API'), part('orders', 'service', 'Orders'), part('a', 'actor', 'A'), part('b', 'service', 'B')];
  const rels = [{ 'unique-id': 'c', 'relationship-type': { 'composed-of': { container: 'shop', nodes: ['api', 'orders'] } } }, wire('w', 'a', 'b')];
  const a = readCalm(arch(nodes, rels, [flow('f', [step('c', 1, 'Holds the two'), step('w', 2)])]), 'arch.architecture.json');
  const spec = specOf(a);
  assert.deepEqual(journeysOf(spec), [[], ['t2:request:a>b']]);
  assert.equal(flowSteps(spec)[0].title, 'Shop: Shop API, Orders');
  assert.equal(flowSteps(spec)[0].caption, 'Holds the two.');
  assert.ok(a.notes.some((n) => n.path === '$.flows[0].transitions[0]' && /no wire/.test(n.problem)));
});

test('TASK-186.2 titles name the cards: From → To; several targets of one source From → To, To; otherwise the first and "and N more"', () => {
  const nodes = [part('a', 'actor', 'A'), part('b', 'service', 'B'), part('c', 'service', 'C'), part('d', 'service', 'D')];
  const spec = built(arch(nodes, [wire('ab', 'a', 'b'), wire('cd', 'c', 'd')], [flow('f', [step('ab', 1), step('cd', 2), step('ab', 3)])]));
  assert.deepEqual(flowSteps(spec).map((s) => s.title), ['A → B', 'C → D', 'A → B']);
  const many = built(arch(nodes, [wire('ab', 'a', 'b'), wire('cd', 'c', 'd'), wire('ac', 'a', 'c')], [flow('f', [step('ab', 1), step('cd', 1), step('ac', 1)])]));
  assert.equal(flowSteps(many)[0].title, 'A → B and 2 more');
});

test('TASK-186.2 captions end each text with a full stop, ! or ? (a full stop is added where none is), joined by a space', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')],
    [flow('f', [step('w', 1, 'Opens the door'), step('w', 2, 'Done!'), step('w', 3, 'Why?')])]));
  assert.deepEqual(flowSteps(spec).map((s) => s.caption), ['Opens the door.', 'Done!', 'Why?']);
});

test('TASK-186.2 a flow id keeps letters, digits and -; an _ becomes -; a Windows reserved name gets a suffix', () => {
  const spec = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')],
    [flow('place_order', [step('w', 1)]), flow('con', [step('w', 1)])]));
  assert.deepEqual(spec.stories.map((s) => s.id), ['place-order', 'con-flow']);
});

test('TASK-186.2 a file with one flow plays its steps with focus; a file with two flows has one story per flow, in file order', () => {
  const one = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')], [flow('only', [step('w', 1)], 'The only flow')]));
  assert.equal(one.stories, undefined);
  assert.equal(one.steps[0].focus, true);
  const two = built(arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')],
    [flow('first', [step('w', 1)], 'First', 'About the first'), flow('second', [step('w', 1)], 'Second', '')]));
  assert.deepEqual(two.stories.map((s) => [s.id, s.title]), [['first', 'First'], ['second', 'Second']]);
  assert.equal(two.stories[0].about, 'About the first');
  assert.equal('about' in two.stories[1], false);
});

test('TASK-186.2 a file without a flow is refused in specOf at $.flows, with a fix; reading it is fine', () => {
  const json = arch([part('a', 'actor', 'A'), part('b', 'service', 'B')], [wire('w', 'a', 'b')], []);
  assert.equal(readCalm(json, 'arch.architecture.json').flows.length, 0);
  refused(() => specOf(readCalm(json, 'arch.architecture.json')), /^Invalid CALM file arch\.architecture\.json at \$\.flows: the architecture has no flow, so there is nothing to play\. Fix: add a flow to the CALM file/);
});

test('TASK-186.2 a file whose relationships draw no wire is refused in specOf at $.relationships', () => {
  const json = arch([part('a', 'system', 'A'), part('b', 'service', 'B')], [{ 'unique-id': 'c', 'relationship-type': { 'composed-of': { container: 'a', nodes: ['b'] } } }], [flow('f', [step('c', 1)])]);
  refused(() => specOf(readCalm(json, 'arch.architecture.json')), /at \$\.relationships: no relationship connects/);
});

test('TASK-186.2 a file with no parts is refused at $.nodes', () => {
  refused(() => readCalm({ name: 'Empty', nodes: [], relationships: [], flows: [] }, 'arch.architecture.json'), /at \$\.nodes: the architecture has no part/);
});

test('TASK-186.2 each damaged place names its path in the CALM file, with the fix', () => {
  const at = (json, re) => refused(() => readCalm(json, 'arch.architecture.json'), re);
  const good = plain();
  at({ ...good, nodes: [...good.nodes, part('a', 'actor', 'Again')] }, /at \$\.nodes\[2\]\.unique-id: duplicate unique-id "a"/);
  at({ ...good, nodes: [{ 'unique-id': 'z', name: 'Zed' }] }, /at \$\.nodes\[0\]\.node-type: must be a non-empty string/);
  at({ ...good, nodes: [part('z', 'actor', '   ')] }, /at \$\.nodes\[0\]\.name: must be a non-empty string/);
  at({ ...good, nodes: [{ ...part('z', 'actor', 'Z'), description: 12 }] }, /at \$\.nodes\[0\]\.description: must be a string/);
  at({ ...good, nodes: [7] }, /at \$\.nodes\[0\]: must be an object/);
  at({ ...good, relationships: [{ 'unique-id': 'r', 'relationship-type': { composes: {} } }] }, /at \$\.relationships\[0\]\.relationship-type: has no known relationship type/);
  at({ ...good, relationships: [{ 'unique-id': 'r', 'relationship-type': { interacts: { actor: 'a', nodes: ['b'] }, options: [] } } ] }, /at \$\.relationships\[0\]\.relationship-type: has 2 relationship types/);
  at({ ...good, relationships: [wire('r', 'a', 'ghost')] }, /at \$\.relationships\[0\]\.relationship-type\.connects\.destination\.node: unknown part "ghost"/);
  const named = { ...good, nodes: [part('shop-api'), part('shop-web')] };
  at({ ...named, relationships: [wire('r', 'shop-web', 'shop-apo')] }, /unknown part "shop-apo"\. Fix: use "shop-api"/);
  at({ ...good, flows: [flow('f', [step('ab', 1.5)])] }, /at \$\.flows\[0\]\.transitions\[0\]\.sequence-number: must be a whole number/);
  at({ ...good, flows: [flow('f', [step('ab', '1')])] }, /at \$\.flows\[0\]\.transitions\[0\]\.sequence-number: must be a whole number/);
  at({ ...good, flows: [flow('f', [step('ab', 1, 'x', 'sideways')])] }, /at \$\.flows\[0\]\.transitions\[0\]\.direction: must be source-to-destination or destination-to-source/);
  at({ ...good, flows: [flow('f', [step('nope', 1)])] }, /at \$\.flows\[0\]\.transitions\[0\]\.relationship-unique-id: unknown relationship "nope"/);
  at({ ...good, flows: [flow('f', [])] }, /at \$\.flows\[0\]\.transitions: needs at least one transition/);
  at({ ...good, flows: [flow('f', [step('ab', 1)]), flow('f', [step('ab', 1)])] }, /at \$\.flows\[1\]\.unique-id: duplicate unique-id "f"/);
  at({ ...good, flows: [{ 'unique-id': 'f', name: ' ', transitions: [step('ab', 1)] }] }, /at \$\.flows\[0\]\.name: must be a non-empty string/);
});

test('TASK-186.2 the title is the file title, else the file name, else the one outermost boundary; the file name alone gives "Shop"', () => {
  assert.equal(built(readJson(fixture('shop.architecture.json'))).title, 'Online shop');
  const bare = { nodes: plain().nodes, relationships: plain().relationships, flows: plain().flows };
  assert.equal(specOf(readCalm(bare, 'shop.architecture.json')).title, 'Shop');
  assert.equal(specOf(readCalm({ ...bare, title: '  Two  words ' }, 'x.json')).title, 'Two words');
});

test('TASK-186.2 a clean architecture validates with no warnings at all; the shop fixture only warns with its notes', () => {
  assert.deepEqual(validate(built(plain())), []);
  const shop = parseSpec(fixture('shop.architecture.json'));
  const warnings = validate(shop);
  assert.ok(warnings.length > 0);
  for (const w of warnings) assert.match(w.problem, /no wire|two containers|options|no parts/, w.problem);
});

test('TASK-186.2 validate names a card or story by its id, not by its position in the made spec', () => {
  const spec = parseSpec(fixture('shop.architecture.json'));
  const broken = { ...structuredCopy(spec), [CALM]: spec[CALM] }; // a copy keeps the mark only when it is copied with it
  broken.stories[0].steps[0].journeys[0].route[0] = 'nobody';
  assert.throws(() => validate(broken), (e) => {
    assert.match(e.message, /^Invalid spec at \$\.stories\["place-order"\]\.steps\[0\]\.journeys\[0\]\.route\[0\]: unknown node "nobody"/);
    return true;
  });
});

test('TASK-186.2 a part with no wire is drawn, with no "has no link" warning; a story that uses no part gets no warning either', () => {
  const lonely = arch([part('a', 'actor', 'A'), part('b', 'service', 'B'), part('z', 'service', 'Lonely')], [wire('w', 'a', 'b')]);
  const warnings = validate(built(lonely));
  assert.equal(warnings.some((w) => /has no link|no story/.test(w.problem)), false, JSON.stringify(warnings));
});

test('TASK-186.2 verdict knows the CALM message: expected() accepts it and problemOf() names its file, path, problem and fix', () => {
  const e = new Error('Invalid CALM file shop.architecture.json at $.nodes[3].name: must be a non-empty string. Fix: give the part a name');
  assert.equal(expected(e), true);
  assert.deepEqual(problemOf(e.message), { file: 'shop.architecture.json', path: '$.nodes[3].name', problem: 'must be a non-empty string', fix: 'give the part a name' });
  assert.deepEqual(problemOf('Invalid spec at $.links[0].from: bad. Fix: fix it'), { path: '$.links[0].from', problem: 'bad', fix: 'fix it' });
});

test('TASK-186.2 fmt refuses a CALM file with a clear message and changes nothing', () => {
  const file = fixture('shop.architecture.json');
  const before = readFileSync(file, 'utf8');
  for (const args of [[file], [file, '--check']]) {
    const r = spawnSync(process.execPath, [join(root, 'scripts/fmt.mjs'), ...args], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /is a CALM file/);
    assert.match(r.stderr, /Fix: /);
  }
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('TASK-186.2 interfaces, controls, metadata, details and relationship descriptions never reach the page', () => {
  const page = buildPage(fixture('secrets.architecture.json'));
  for (const secret of ['clerk.intranet.example', '48213', 'svc_zeta_reader', 'ctl-ZETA-77', 'ctl-ZETA-78', 'owner-ZETA', 'ledger-db.corp-zeta.test',
    '61337', 'details-ZETA-owner', 'src-ZETA', 'dst-ZETA', '50505', 'relay-ZETA-9']) {
    assert.equal(page.includes(secret), false, `"${secret}" is in the page`);
  }
  assert.ok(page.includes('Books each entry.'), 'a part description does reach the page as about');
});

test('TASK-186.2 a damaged architecture gives only clear messages: 3,000 random damages, in a few seconds', () => {
  const base = readJson(fixture('shop.architecture.json'));
  const paths = [];
  const walk = (v, p) => {
    paths.push(p);
    if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], [...p, k]);
  };
  walk(base, []);
  const values = [null, 0, -3, 2.5, 'text', '', [], [1, 'x'], {}, { a: 1 }, true, undefined];
  let seed = 186;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const started = Date.now();
  let refusedCount = 0, validated = 0;
  for (let i = 0; i < 3000; i++) {
    const damaged = structuredCopy(base);
    const p = paths[rnd(paths.length)];
    if (p.length) {
      let parent = damaged;
      for (const k of p.slice(0, -1)) parent = parent[k];
      const value = values[rnd(values.length)];
      if (value === undefined) delete parent[p[p.length - 1]];
      else parent[p[p.length - 1]] = structuredCopy(value);
    }
    try {
      const spec = parseSpec('fuzz.architecture.json', JSON.stringify(damaged));
      validate(spec);
      validated++;
    } catch (e) {
      refusedCount++;
      assert.ok(/^(Invalid CALM file fuzz\.architecture\.json at |Invalid spec at )/.test(e.message), `${JSON.stringify(p)}: ${e.message}`);
      assert.doesNotMatch(e.message, /TypeError|Cannot read|undefined|null/, e.message);
    }
  }
  assert.ok(refusedCount > 500, `refused ${refusedCount}, validated ${validated}`);
  assert.ok(Date.now() - started < 20000, `took ${Date.now() - started} ms`);
});

function structuredCopy(value) { return JSON.parse(JSON.stringify(value)); }

test('TASK-186.2 a two-flow CALM file plays without console errors, its story menu names both flows, and a card panel shows its description', (t) => {
  const dir = tmp();
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), fixture('shop.architecture.json'), dir]);
  const out = runPython(t, {
    modules: ['playwright'],
    args: [join(dir, 'index.html')],
    source: `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(Path(sys.argv[1]).as_uri(), wait_until='load')
    pg.wait_for_timeout(1500)
    options = pg.eval_on_selector_all('#story option', 'els => els.map((o) => o.textContent)')
    assert any('Place an order' in o for o in options), options
    assert any('Ask the agent' in o for o in options), options
    pg.locator('g.node[data-id="api"]').click()
    pg.wait_for_timeout(200)
    assert pg.is_visible('#pabout'), 'the panel opens'
    assert 'The one door into the shop.' in pg.inner_text('#pabout'), pg.inner_text('#pabout')
    assert not errors, errors
    print('ok')
`,
  });
  if (out === null) return;
  assert.equal(out.trim(), 'ok');
});
