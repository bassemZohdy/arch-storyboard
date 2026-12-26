// TASK-186.3: a second file lays its own spec over a CALM architecture. Every test goes through parseSpec, validate and the
// command line, so the module names of the implementation stay free to change.
import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { parseSpec } from '../scripts/read-spec.mjs';
import { validate } from '../scripts/validate.mjs';
import { CALM } from '../scripts/calm.mjs';
import { tooLargeFix } from '../scripts/stories.mjs';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = (name) => join(root, 'tests/fixtures/calm', name);
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-second-'));

// Architectures written in the test: parts, wires and flows.
const part = (id, type = 'service', name = id, description = '') => ({ 'unique-id': id, 'node-type': type, name, description });
const wire = (id, from, to) => ({ 'unique-id': id, 'relationship-type': { connects: { source: { node: from }, destination: { node: to } } } });
const step = (rel, n, description = 'It happens.', direction) => ({ 'relationship-unique-id': rel, 'sequence-number': n, description, ...(direction ? { direction } : {}) });
const flow = (id, transitions, name = id, description = '') => ({ 'unique-id': id, name, description, transitions });
const arch = (nodes, relationships, flows = []) => ({ name: 'Shop', nodes, relationships, flows });

// The shop: a web app, an orders API that calls payments and writes to the order data. Two flows; the first has a round trip.
const SHOP = () => arch(
  [part('web', 'webclient', 'Web app'), part('api', 'service', 'Orders API', 'Takes orders.'), part('pay', 'service', 'Payments'), part('db', 'database', 'Order data')],
  [wire('r-web', 'web', 'api'), wire('r-pay', 'api', 'pay'), wire('r-db', 'api', 'db')],
  [flow('place-order', [step('r-web', 1, 'Order.'), step('r-pay', 2, 'Charge.'), step('r-pay', 3, 'Charged.', 'destination-to-source'), step('r-db', 4, 'Save.')], 'Place an order', 'The customer orders.'),
    flow('refund', [step('r-db', 1, 'Read.'), step('r-pay', 2, 'Refund.')], 'Refund')],
);
// A shop with one flow only.
const ONE = () => arch(SHOP().nodes, SHOP().relationships, [SHOP().flows[0]]);
const NOFLOW = () => arch(SHOP().nodes, SHOP().relationships, []);

// Writes the CALM file and the second file beside each other and returns the second file's path.
function pair(calm, second, { calmName = 'arch.architecture.json', specName = 'spec.json', folder = '' } = {}) {
  const dir = tmp();
  writeFileSync(join(dir, calmName), JSON.stringify(calm));
  const at = join(dir, folder);
  mkdirSync(at, { recursive: true });
  const file = join(at, specName);
  writeFileSync(file, JSON.stringify(second));
  return file;
}
const load = (calm, second, opts) => parseSpec(pair(calm, second, opts));
const refused = (fn, re) => assert.throws(fn, (e) => {
  assert.match(e.message, re);
  assert.match(e.message, /\. Fix: /);
  return true;
});
const withCalm = (second) => ({ version: 1, calm: 'arch.architecture.json', ...second });
const flowSteps = (spec) => (spec.stories ? spec.stories.flatMap((st) => st.steps) : spec.steps);
const storyOf = (spec, id) => spec.stories.find((st) => st.id === id);
const cardOf = (spec, id) => spec.nodes.find((n) => n.id === id);
const journeyIds = (step) => step.journeys.map((j) => j.id);

test('TASK-186.3 calm is a non-blank text; an address, a drive, a leading slash or a backslash is refused at $.calm', () => {
  for (const bad of ['', '   ', 7, 'file:///x.architecture.json', 'https://example.test/a.json', 'C:/x.architecture.json', '/x.architecture.json',
    '//server/share/x.architecture.json', 'a\\b.architecture.json', '\\\\server\\share\\x.architecture.json']) {
    const file = pair(SHOP(), { version: 1, calm: bad });
    assert.throws(() => parseSpec(file), (e) => {
      assert.match(e.message, /^Invalid spec at \$\.calm: .+\. Fix: .+/, `${JSON.stringify(bad)}: ${e.message}`);
      return true;
    }, JSON.stringify(bad));
  }
});

test('TASK-186.3 a calm file that does not exist is refused at $.calm, naming the file', () => {
  refused(() => load(SHOP(), { version: 1, calm: 'missing.architecture.json' }), /^Invalid spec at \$\.calm: the file "missing\.architecture\.json" does not exist/);
});

test('TASK-186.3 a file that is not a CALM architecture is refused at $.calm by its kind, and its content is never printed', () => {
  const flowDoc = readJson(fixture('flow-document.json'));
  const dir = tmp();
  copyFileSync(fixture('flow-document.json'), join(dir, 'flow.json'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify({ version: 1, calm: 'flow.json' }));
  assert.throws(() => parseSpec(join(dir, 'spec.json')), (e) => {
    assert.match(e.message, /^Invalid spec at \$\.calm: "flow\.json" is a CALM flow document, not an architecture\. Fix: /);
    for (const value of JSON.stringify(flowDoc).match(/"[^"]{6,}"/g) || []) assert.equal(e.message.includes(value.slice(1, -1)), false, value);
    return true;
  });
  refused(() => load(SHOP(), { version: 1, calm: 'spec.json' }, { calmName: 'other.json' }), /^Invalid spec at \$\.calm: "spec\.json" is not a CALM architecture/);
});

test('TASK-186.3 a problem inside the CALM file keeps the form Invalid CALM file <name> at <path>', () => {
  const broken = SHOP();
  broken.nodes.push(part('api', 'service', 'Again'));
  refused(() => load(broken, withCalm({})), /^Invalid CALM file arch\.architecture\.json at \$\.nodes\[4\]\.unique-id: duplicate unique-id "api"/);
});

test('TASK-186.3 a CALM file in another folder is read from the folder of the second file, with .. and subfolders', () => {
  const dir = tmp();
  mkdirSync(join(dir, 'shared'));
  mkdirSync(join(dir, 'specs'));
  writeFileSync(join(dir, 'shared', 'arch.architecture.json'), JSON.stringify(SHOP()));
  writeFileSync(join(dir, 'specs', 'up.json'), JSON.stringify({ version: 1, calm: '../shared/arch.architecture.json', title: 'Up' }));
  writeFileSync(join(dir, 'specs', 'down.json'), JSON.stringify({ version: 1, calm: 'deep/../../shared/arch.architecture.json', title: 'Down' }));
  assert.equal(parseSpec(join(dir, 'specs', 'up.json')).nodes.length, 4);
  assert.equal(parseSpec(join(dir, 'specs', 'down.json')).title, 'Down');
});

test('TASK-186.3 nodes, links and groups are laid over the entry with the same id, field by field; the rest of the CALM part stays', () => {
  const spec = load(SHOP(), withCalm({ title: 'Shop', nodes: [{ id: 'api', title: 'Order API' }], links: [{ id: 'r-web', from_step: 2 }] }));
  assert.equal(cardOf(spec, 'api').title, 'Order API');
  assert.equal(cardOf(spec, 'api').about, 'Takes orders.');
  assert.equal(cardOf(spec, 'pay').title, 'Payments');
  assert.equal(spec.links.find((l) => l.id === 'r-web').from_step, 2);
  assert.equal(spec.links.find((l) => l.id === 'r-web').from, 'web');
});

test('TASK-186.3 an id the CALM file does not have is refused at its path in the second file, with the closest id', () => {
  refused(() => load(SHOP(), withCalm({ nodes: [{ id: 'payy' }] })), /^Invalid spec at \$\.nodes\[0\]\.id: unknown part "payy"; .*\. Fix: use "pay", the closest id/);
  refused(() => load(SHOP(), withCalm({ links: [{ id: 'r-wbe' }] })), /^Invalid spec at \$\.links\[0\]\.id: unknown wire "r-wbe"; .*\. Fix: use "r-web"/);
  refused(() => load(SHOP(), withCalm({ groups: [{ id: 'zz-none', title: 'No' }] })), /^Invalid spec at \$\.groups\[0\]\.id: unknown boundary "zz-none"/);
});

test('TASK-186.3 group, ports on a node, from and to on a link, and parent on a group are refused, with the reason', () => {
  const sys = arch([part('sys', 'system', 'System'), part('api', 'service', 'API'), part('db', 'database', 'DB')],
    [{ 'unique-id': 'c', 'relationship-type': { 'composed-of': { container: 'sys', nodes: ['api', 'db'] } } }, wire('r', 'api', 'db')], [flow('f', [step('r', 1)])]);
  refused(() => load(sys, withCalm({ nodes: [{ id: 'api', group: 'sys' }] })), /^Invalid spec at \$\.nodes\[0\]\.group: /);
  refused(() => load(sys, withCalm({ nodes: [{ id: 'api', ports: ['E:x'] }] })), /^Invalid spec at \$\.nodes\[0\]\.ports: /);
  refused(() => load(sys, withCalm({ links: [{ id: 'r', from: 'db' }] })), /^Invalid spec at \$\.links\[0\]\.from: /);
  refused(() => load(sys, withCalm({ links: [{ id: 'r', to: 'api' }] })), /^Invalid spec at \$\.links\[0\]\.to: /);
  refused(() => load(sys, withCalm({ groups: [{ id: 'sys', parent: 'x' }] })), /^Invalid spec at \$\.groups\[0\]\.parent: /);
});

test('TASK-186.3 a wire made of several relationships answers to the id of any of them', () => {
  const two = arch([part('web', 'webclient', 'Web'), part('api', 'service', 'API')],
    [wire('r-1', 'web', 'api'), wire('r-2', 'web', 'api')], [flow('f', [step('r-1', 1), step('r-2', 2)])]);
  const spec = load(two, withCalm({ links: [{ id: 'r-2', kind: 'both' }] }));
  assert.equal(spec.links.length, 1);
  assert.equal(spec.links[0].id, 'r-1');
  assert.equal(spec.links[0].kind, 'both');
});

test('TASK-186.3 a group is laid over its boundary by id; a boundary is not a part and is refused under nodes with the place to write it', () => {
  const sys = arch([part('sys', 'system', 'System'), part('api', 'service', 'API'), part('db', 'database', 'DB')],
    [{ 'unique-id': 'c', 'relationship-type': { 'composed-of': { container: 'sys', nodes: ['api', 'db'] } } }, wire('r', 'api', 'db')], [flow('f', [step('r', 1)])]);
  const spec = load(sys, withCalm({ groups: [{ id: 'sys', title: 'Our system' }] }));
  assert.equal(spec.groups.find((g) => g.id === 'sys').title, 'Our system');
  refused(() => load(sys, withCalm({ nodes: [{ id: 'sys' }] })), /^Invalid spec at \$\.nodes\[0\]\.id: "sys" is a boundary, not a part\. Fix: write it under groups/);
});

test('TASK-186.3 kinds are laid over the built-in look key by key, a key under the id rule first; an author-only kind is used by a node', () => {
  const odd = arch([part('ag', 'ai:agent', 'Agent'), part('db', 'database', 'DB')], [wire('r', 'ag', 'db')], [flow('f', [step('r', 1)])]);
  const spec = load(odd, withCalm({ kinds: { 'ai:agent': { color: '#112233' }, queue: { color: '#c084fc', shape: 'queue' } }, nodes: [{ id: 'db', kind: 'queue' }] }));
  assert.equal(spec.kinds['ai-agent'].color, '#112233');
  assert.equal(cardOf(spec, 'db').kind, 'queue');
  assert.equal(spec.kinds.queue.shape, 'queue');
  assert.equal(validate(spec).some((w) => /kind/.test(w.problem) && /queue/.test(w.problem)), false);
});

test('TASK-186.3 the second file lays over edge kinds and traffic too; declared traffic is only what the steps use, and the legend follows it', () => {
  const spec = load(SHOP(), withCalm({ traffic: { request: { color: '#ff0000' } }, stories: [{ id: 'place-order' }, { id: 'refund' }] }));
  assert.equal(spec.traffic.request.color, '#ff0000');
  assert.equal(spec.traffic.request.shape, 'circle');
  assert.equal(spec.traffic.request.filled, true);
  assert.equal(spec.traffic.answer.filled, false);
  assert.deepEqual(spec.legend.map((x) => x.kind), ['request', 'answer']);
  assert.deepEqual(Object.keys(spec.edgeKinds), ['link']);
});

test('TASK-186.3 diagram may only be left out or "layered"; parts may only be "all" or "used"', () => {
  refused(() => load(SHOP(), withCalm({ diagram: 'timeline' })), /^Invalid spec at \$\.diagram: must be "layered" or "sequence"/);
  assert.equal(load(SHOP(), withCalm({ diagram: 'layered', stories: [{ id: 'refund' }, { id: 'place-order' }] })).stories.length, 2);
  refused(() => load(SHOP(), withCalm({ parts: 'some' })), /^Invalid spec at \$\.parts: must be "all" or "used"/);
});

test('TASK-186.3 the title of the second file wins; a CALM title that is not text, or blank, is ignored', () => {
  assert.equal(load(SHOP(), withCalm({ title: 'Our shop' })).title, 'Our shop');
  const blankTitle = { ...SHOP(), title: '   ' };
  assert.equal(load(blankTitle, withCalm({})).title, 'Shop');
  const numberTitle = { ...SHOP(), title: 5 };
  assert.equal(load(numberTitle, withCalm({})).title, 'Shop');
});

test('TASK-186.3 a card is as wide as its texts after the second file changes the title, unless size is given', () => {
  const plainWidth = cardOf(load(SHOP(), withCalm({ stories: [{ id: 'place-order' }, { id: 'refund' }] })), 'api').size[0];
  const longer = load(SHOP(), withCalm({ nodes: [{ id: 'api', title: 'An order API with a much longer name for the reader' }], stories: [{ id: 'place-order' }, { id: 'refund' }] }));
  assert.ok(cardOf(longer, 'api').size[0] > plainWidth, `${cardOf(longer, 'api').size[0]} > ${plainWidth}`);
  const fixed = load(SHOP(), withCalm({ nodes: [{ id: 'api', title: 'An order API with a much longer name for the reader', size: [200, 44] }], stories: [{ id: 'place-order' }, { id: 'refund' }] }));
  assert.deepEqual(cardOf(fixed, 'api').size, [200, 44]);
});

test('TASK-186.3 stories name the flows to play, in the order written; a flow keeps its title and about unless the entry writes its own', () => {
  const spec = load(SHOP(), withCalm({ stories: [{ id: 'refund' }, { id: 'place-order', title: 'Buying' }] }));
  assert.deepEqual(spec.stories.map((st) => st.id), ['refund', 'place-order']);
  assert.equal(storyOf(spec, 'refund').title, 'Refund');
  assert.equal(storyOf(spec, 'place-order').title, 'Buying');
  assert.equal(storyOf(spec, 'place-order').about, 'The customer orders.');
});

test('TASK-186.3 a story of its own has its own steps, may use a failed badge and fizzle, and is played next to the flows', () => {
  const spec = load(SHOP(), withCalm({ stories: [{ id: 'payment-fails', title: 'The payment fails', steps: [
    { title: 'No answer', caption: 'Payments stops.', badges: { pay: 'failed' }, journeys: [{ id: 'ask', kind: 'request', at: 0.3, route: ['api', 'pay'], fizzle: true }] },
  ] }, { id: 'refund' }] }));
  const st = storyOf(spec, 'payment-fails');
  assert.equal(st.steps[0].badges.pay, 'failed');
  assert.equal(st.steps[0].journeys[0].fizzle, true);
  assert.equal(validate(spec).length, 0, JSON.stringify(validate(spec)));
});

test('TASK-186.3 a step with transitions takes their moves: one move, then a title from the first and last card and a caption from the descriptions', () => {
  const spec = load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [1] }, { transitions: [1, 4] }] }, { id: 'refund' }] }));
  const [a, b] = storyOf(spec, 'place-order').steps;
  assert.deepEqual(a.journeys.map((j) => [j.id, j.kind, j.route]), [['t1', 'request', ['web', 'api']]]);
  assert.equal(a.title, 'Web app → Orders API');
  assert.equal(a.caption, 'Order.');
  assert.equal(b.title, 'Web app → Order data');
  assert.equal(b.caption, 'Order. Save.');
  assert.equal(b.focus, true);
});

test('TASK-186.3 transitions in order written: each number starts when the one before has ended, with a short pause', () => {
  const spec = load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [1, 4] }] }, { id: 'refund' }] }));
  const [j1, j4] = storyOf(spec, 'place-order').steps[0].journeys;
  assert.equal(j1.id, 't1');
  assert.equal(j1.at, 0.4);
  assert.equal(j4.id, 't4');
  assert.equal(j4.at, 't1.end');
  assert.equal(j4.offset, 0.2);
  const reversed = load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [4, 1] }] }, { id: 'refund' }] }));
  assert.equal(storyOf(reversed, 'place-order').steps[0].journeys[1].at, 't4.end', 'the written order is the played order');
});

test('TASK-186.3 a request directly followed by its answer is one round trip with the id of the request; the answer has no id', () => {
  const spec = load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [2, 3] }] }, { id: 'refund' }] }));
  const [j] = storyOf(spec, 'place-order').steps[0].journeys;
  assert.equal(journeyIds(storyOf(spec, 'place-order').steps[0]).length, 1);
  assert.equal(j.id, 't2');
  assert.equal(j.roundTrip, true);
  assert.equal(j.reply, 'answer');
  assert.deepEqual(j.route, ['api', 'pay']);
});

test('TASK-186.3 equal numbers start together: both moves of one number begin at the same time, with ids t<n> and t<n>-2', () => {
  const same = arch([part('a', 'service', 'A'), part('b', 'service', 'B'), part('c', 'service', 'C')],
    [wire('x', 'a', 'b'), wire('y', 'a', 'c')], [flow('f', [step('x', 2, 'X.'), step('y', 2, 'Y.')], 'Same'), flow('g', [step('x', 1)], 'Other')]);
  const spec = load(same, withCalm({ stories: [{ id: 'f', steps: [{ transitions: [2] }] }, { id: 'g' }] }));
  const [s] = storyOf(spec, 'f').steps;
  assert.deepEqual(journeyIds(s), ['t2', 't2-2']);
  assert.deepEqual(s.journeys.map((j) => j.at), [0.4, 0.4]);
  assert.equal(s.caption, 'X. Y.');
});

test('TASK-186.3 a number the flow does not have is refused at its path, and the message lists the numbers it has', () => {
  refused(() => load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [9] }] }, { id: 'refund' }] })),
    /^Invalid spec at \$\.stories\[0\]\.steps\[0\]\.transitions\[0\]: the flow has no transition 9\. Fix: use one of 1, 2, 3, 4/);
});

test('TASK-186.3 transitions together with journeys in one step are an error', () => {
  refused(() => load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [1], journeys: [] }] }, { id: 'refund' }] })),
    /^Invalid spec at \$\.stories\[0\]\.steps\[0\]\.transitions: /);
});

test('TASK-186.3 transitions in a story of its own are an error, and in plain steps of a file with several flows too', () => {
  refused(() => load(SHOP(), withCalm({ stories: [{ id: 'mine', title: 'Mine', steps: [{ transitions: [1] }] }, { id: 'refund' }] })),
    /^Invalid spec at \$\.stories\[0\]\.steps\[0\]\.transitions: /);
  refused(() => load(SHOP(), withCalm({ steps: [{ transitions: [1] }] })), /^Invalid spec at \$\.steps\[0\]\.transitions: .*there are 2 flows/);
});

test('TASK-186.3 transitions in plain steps are allowed when the CALM file has exactly one flow', () => {
  const spec = load(ONE(), withCalm({ steps: [{ transitions: [1, 2], title: 'The order' }] }));
  assert.equal(spec.stories, undefined);
  assert.equal(spec.steps[0].title, 'The order');
  assert.equal(spec.steps[0].journeys.length, 2);
  assert.equal(spec.steps[0].focus, true);
});

test('TASK-186.3 transitions that no step of a story uses get a warning that names them', () => {
  const spec = load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [1, 2] }] }, { id: 'refund' }] }));
  const found = validate(spec).find((w) => /in no step/.test(w.problem));
  assert.ok(found, JSON.stringify(validate(spec)));
  assert.match(found.problem, /3, 4/);
  assert.match(found.path, /^\$\.stories\["place-order"\]/);
});

test('TASK-186.3 one story in the second file ends as plain steps with focus; with no stories or steps all flows play', () => {
  const one = load(SHOP(), withCalm({ stories: [{ id: 'refund' }] }));
  assert.equal(one.stories, undefined);
  assert.equal(one.steps.every((s) => s.focus === true), true);
  assert.equal(load(SHOP(), withCalm({})).stories.length, 2);
});

test('TASK-186.3 one story of the second file that writes a title, about or group is warned that those are not shown', () => {
  const titled = load(SHOP(), withCalm({ stories: [{ id: 'refund', title: 'Money back', about: 'Returns.', group: 'Back office' }] }));
  assert.equal(titled.stories, undefined, 'the story is played as plain steps');
  const left = validate(titled).find((w) => w.path === '$.stories[0]' && /not shown/.test(w.problem));
  assert.ok(left, JSON.stringify(validate(titled)));
  assert.match(left.problem, /one story is played as the steps of the diagram, so its title, about and group are not shown/);
  assert.match(left.fix, /write the title at the top of this file, or add a second story/);
  const flowOnly = load(SHOP(), withCalm({ stories: [{ id: 'refund' }] }));
  assert.equal(validate(flowOnly).some((w) => /not shown/.test(w.problem)), false, 'a flow with nothing written is not warned');
  const onlyTitle = load(SHOP(), withCalm({ stories: [{ id: 'refund', title: 'Money back' }] }));
  const w = validate(onlyTitle).find((x) => /not shown/.test(x.problem));
  assert.match(w.problem, /its title is not shown/, 'only the fields written are named');
  assert.doesNotMatch(w.problem, /about|group/);
  assert.equal(validate(load(ONE(), { version: 1, calm: 'arch.architecture.json' })).some((x) => /not shown/.test(x.problem)), false, 'a single flow with no second file is not warned');
});

// The title of a CALM file with no title or name, read from the path the second file gives.
function titleFromPath(calmPath) {
  const dir = tmp();
  const target = join(dir, 'specs', calmPath);
  mkdirSync(dirname(target), { recursive: true });
  mkdirSync(join(dir, 'specs'), { recursive: true });
  const noName = JSON.parse(JSON.stringify(SHOP()));
  delete noName.name;
  writeFileSync(target, JSON.stringify(noName));
  const file = join(dir, 'specs', 'spec.json');
  writeFileSync(file, JSON.stringify({ version: 1, calm: calmPath }));
  return parseSpec(file).title;
}

test('TASK-186.3 the title of a CALM file with no title is its base name, whatever folders the second file names', () => {
  assert.equal(titleFromPath('arch.architecture.json'), 'Arch');
  assert.equal(titleFromPath('models/shop.architecture.json'), 'Shop');
  assert.equal(titleFromPath('../shared/shop.architecture.json'), 'Shop');
  assert.equal(titleFromPath('shared/x.architecture.json'), 'X');
});

test('TASK-186.3 plain steps replace all flows; with one flow they are its only story', () => {
  const plain = load(SHOP(), withCalm({ steps: [{ title: 'A', caption: 'a.', journeys: [{ id: 'j', kind: 'request', at: 0.4, route: ['web', 'api'] }] }] }));
  assert.equal(plain.stories, undefined);
  assert.equal(plain.steps.length, 1);
  assert.equal(plain.nodes.length, 4, 'the parts of the CALM file are still drawn');
});

test('TASK-186.3 a file with no flow and no steps is refused, and the message names both ways out', () => {
  const alone = join(tmp(), 'arch.architecture.json');
  writeFileSync(alone, JSON.stringify(NOFLOW()));
  refused(() => parseSpec(alone),
    /^Invalid CALM file arch\.architecture\.json at \$\.flows: .*add a flow to the CALM file, or write steps in a second file that names this one in its calm field \(references\/calm\.md\)/);
  refused(() => load(NOFLOW(), withCalm({})), /^Invalid spec at \$\.stories: .*add a flow to the CALM file, or write steps or stories in this file/);
});

test('TASK-186.3 steps and stories together are refused as in any spec; a story of its own without a title is refused', () => {
  refused(() => load(SHOP(), withCalm({ steps: [{ title: 'A', caption: 'a.', journeys: [] }], stories: [{ id: 'refund' }] })), /^Invalid spec at \$\.stories: a diagram has steps or stories, not both/);
  refused(() => load(SHOP(), withCalm({ stories: [{ id: 'mine' }, { id: 'refund' }] })), /^Invalid spec at \$\.stories\[0\]\.title: /);
});

// A CALM file with n parts in a chain; the last part is in no flow, so it is the one a picture leaves out.
function chain(n) {
  const nodes = Array.from({ length: n }, (_, i) => part(`p${i}`, 'service', `Part ${i}`));
  const rels = Array.from({ length: n - 2 }, (_, i) => wire(`w${i}`, `p${i}`, `p${i + 1}`));
  const steps = rels.map((r, i) => step(r['unique-id'], i + 1, `Step ${i + 1}.`));
  return arch(nodes, rels, [flow('chain', steps, 'The chain')]);
}

test('TASK-186.3 with 24 cards every part is drawn and nothing is warned; with 25 the parts no step plays are left out, with a warning', () => {
  const small = load(chain(24), withCalm({}));
  assert.equal(small.nodes.length, 24);
  assert.equal(validate(small).some((w) => /parts are left out/.test(w.problem)), false);
  const big = load(chain(25), withCalm({}));
  assert.equal(big.nodes.length, 24, 'the part no step plays is left out');
  assert.equal(big.links.length, 23, 'every wire of the chain is drawn');
  const left = validate(big).find((w) => /parts are left out/.test(w.problem));
  assert.match(left.problem, /1 of 25 parts are left out/);
  assert.match(left.fix, /"parts": "all"/);
  assert.match(left.fix, /"parts": "used"/);
});

test('TASK-186.3 parts "all" draws every part with no warning; parts "used" leaves them out with no warning', () => {
  const all = load(chain(25), withCalm({ parts: 'all' }));
  assert.equal(all.nodes.length, 25);
  assert.equal(validate(all).some((w) => /parts are left out/.test(w.problem)), false);
  const used = load(chain(25), withCalm({ parts: 'used' }));
  assert.equal(used.nodes.length, 24);
  assert.equal(validate(used).some((w) => /parts are left out/.test(w.problem)), false);
});

// A CALM file of `total` parts: a chain of the first total - idle parts, then `idle` parts that no step plays.
function withIdle(total, idle) {
  const used = total - idle;
  const nodes = Array.from({ length: total }, (_, i) => part(`p${i}`, 'service', `Part ${i}`));
  const rels = Array.from({ length: used - 1 }, (_, i) => wire(`w${i}`, `p${i}`, `p${i + 1}`));
  const steps = rels.map((r, i) => step(r['unique-id'], i + 1, `Step ${i + 1}.`));
  return arch(nodes, rels, [flow('chain', steps, 'The chain')]);
}

test('TASK-186.3 with 8 parts no step plays among 12 every part is drawn and nothing is warned', () => {
  const spec = load(withIdle(12, 8), withCalm({}));
  assert.equal(spec.nodes.length, 12, 'eight unused parts still fit');
  assert.equal(spec[CALM].unusedDrawn, true);
  assert.equal(validate(spec).some((w) => /parts are left out/.test(w.problem)), false);
});

test('TASK-186.3 with 9 parts no step plays among 13 the parts in use are drawn, with a warning that gives both reasons', () => {
  const spec = load(withIdle(13, 9), withCalm({}));
  assert.equal(spec.nodes.length, 4, 'only the parts in use are drawn');
  const left = validate(spec).find((w) => /parts are left out/.test(w.problem));
  assert.ok(left, 'a warning is given');
  assert.match(left.problem, /9 of 13 parts are left out, since no step plays them; a picture with more than 24 parts, or with more than 8 that no step plays, draws only the parts in use/);
  assert.match(left.fix, /"parts": "all"/);
});

test('TASK-186.3 parts "all" draws the 9 parts no step plays among 13 with no warning', () => {
  const spec = load(withIdle(13, 9), withCalm({ parts: 'all' }));
  assert.equal(spec.nodes.length, 13);
  assert.equal(validate(spec).some((w) => /parts are left out/.test(w.problem)), false);
});

test('TASK-186.3 a typo in a list is reported by the id of its part, and the closest field is named', () => {
  const spec = load(SHOP(), withCalm({ nodes: [{ id: 'api', shpae: 'box' }], links: [{ id: 'r-web', from_stap: 2 }] }));
  const warnings = validate(spec);
  const node = warnings.find((w) => w.path === '$.nodes["api"].shpae');
  assert.ok(node, JSON.stringify(warnings));
  assert.match(node.fix, /"shape"/, 'a field the part does not carry already is named');
  const link = warnings.find((w) => w.path === '$.links["r-web"].from_stap');
  assert.ok(link, JSON.stringify(warnings));
  assert.match(link.fix, /"from_step"/);
  const sys = arch([part('sys', 'system', 'System'), part('api', 'service', 'API'), part('db', 'database', 'DB')],
    [{ 'unique-id': 'c', 'relationship-type': { 'composed-of': { container: 'sys', nodes: ['api', 'db'] } } }, wire('r', 'api', 'db')], [flow('f', [step('r', 1)])]);
  const boundary = validate(load(sys, withCalm({ groups: [{ id: 'sys', subb: 'Our system' }] }))).find((w) => w.path === '$.groups["sys"].subb');
  assert.ok(boundary, 'a typo in groups is named by its boundary id');
  assert.match(boundary.fix, /"sub"/);
});

test('TASK-186.3 fmt puts calm and parts after version, and formats a second file without refusing it', () => {
  const dir = tmp();
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify({ title: 'Late', parts: 'all', calm: 'arch.architecture.json', version: 1 }));
  const r = spawnSync(process.execPath, [join(root, 'scripts/fmt.mjs'), file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, 'utf8'))), ['version', 'calm', 'parts', 'title']);
});

test('TASK-186.3 diff compares what comes out of both second files: the same file is equal, a story left out is a change', () => {
  const both = pair(SHOP(), withCalm({}));
  const one = pair(SHOP(), withCalm({ stories: [{ id: 'refund' }] }));
  const same = spawnSync(process.execPath, [join(root, 'scripts/diff.mjs'), both, both, '--json'], { encoding: 'utf8' });
  assert.equal(JSON.parse(same.stdout).different, false);
  const changed = spawnSync(process.execPath, [join(root, 'scripts/diff.mjs'), both, one, '--json'], { encoding: 'utf8' });
  assert.equal(changed.status, 1, changed.stdout);
  assert.equal(JSON.parse(changed.stdout).different, true);
});

test('TASK-186.3 the schema takes calm and parts, transitions in a step, and a node that needs only its id with calm; without calm it is as strict as before', () => {
  const schema = readJson(join(root, 'assets/spec.schema.json'));
  const conforms = new Ajv({ allErrors: true }).compile(schema);
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', nodes: [{ id: 'api' }], links: [{ id: 'r-web' }] }), true, JSON.stringify(conforms.errors));
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', stories: [{ id: 'a', title: 'A', steps: [{ title: 'S', caption: 'c', transitions: [1, 2] }] }, { id: 'b', title: 'B', steps: [{ title: 'S', caption: 'c' }] }], parts: 'all' }), true, JSON.stringify(conforms.errors));
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', parts: 'some' }), false);
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', steps: [{ title: 'S', caption: 'c', transitions: ['x'] }] }), false);
  assert.equal(conforms({ version: 1, title: 'Plain', nodes: [{ id: 'api' }], steps: [{ title: 'S', caption: 'c' }] }), false, 'without calm a node needs kind and title');
});

test('TASK-186.3 validate --json and build --features voice take a second file and give a verdict and a page', () => {
  const file = pair(SHOP(), withCalm({ stories: [{ id: 'place-order' }, { id: 'refund' }], nodes: [{ id: 'api', title: 'Order API' }] }));
  const v = spawnSync(process.execPath, [join(root, 'scripts/validate.mjs'), file, '--json'], { encoding: 'utf8' });
  assert.equal(v.status, 0, v.stdout);
  assert.equal(JSON.parse(v.stdout).ok, true);
  const dir = tmp();
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir, '--features', 'voice']);
  assert.ok(readFileSync(join(dir, 'index.html'), 'utf8').includes('Order API'));
});

test('TASK-186.3 interfaces, controls and metadata of the CALM file never reach the page, also through a second file', () => {
  const dir = tmp();
  copyFileSync(fixture('secrets.architecture.json'), join(dir, 'secrets.architecture.json'));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify({ version: 1, calm: 'secrets.architecture.json', title: 'Ledger' }));
  const out = join(dir, 'out');
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, out]);
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  for (const secret of ['clerk.intranet.example', '48213', 'svc_zeta_reader', 'ctl-ZETA-77', 'ctl-ZETA-78', 'owner-ZETA', 'ledger-db.corp-zeta.test', '61337', 'details-ZETA-owner', 'src-ZETA', 'dst-ZETA', '50505', 'relay-ZETA-9']) {
    assert.equal(page.includes(secret), false, `"${secret}" is in the page`);
  }
});

test('TASK-186.3 a damaged second file gives only clear messages: 3,000 random changes', () => {
  const base = readJson(fixture('pair/spec.json'));
  const paths = [];
  const walk = (v, p) => { paths.push(p); if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], [...p, k]); };
  walk(base, []);
  const values = [null, 0, -3, 2.5, 'text', '', 'C:/x.json', 'a\\b.json', '/x.json', [], [1, 'x'], {}, { a: 1 }, true, ['r-web'], [{ id: 'api' }]];
  let seed = 363;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const dir = tmp();
  const file = join(dir, 'spec.json');
  copyFileSync(fixture('pair/shop.architecture.json'), join(dir, 'shop.architecture.json'));
  let refusedCount = 0, passed = 0;
  for (let i = 0; i < 3000; i++) {
    const damaged = structuredClone(base);
    const p = paths[rnd(paths.length)];
    if (p.length) {
      let parent = damaged;
      for (const k of p.slice(0, -1)) parent = parent[k];
      const last = p[p.length - 1];
      const value = values[rnd(values.length + 1)];
      if (value === undefined) delete parent[last]; else parent[last] = structuredClone(value);
    }
    writeFileSync(file, JSON.stringify(damaged));
    try {
      validate(parseSpec(file));
      passed++;
    } catch (e) {
      refusedCount++;
      assert.match(e.message, /^(Invalid spec at |Invalid CALM file )/, `${JSON.stringify(p)}: ${e.message}`);
      assert.match(e.message, /\. Fix: /, e.message);
      assert.doesNotMatch(e.message, /TypeError|Cannot read|is not a function|of undefined|of null/, e.message);
    }
  }
  assert.ok(refusedCount > 100 && passed > 0, `refused ${refusedCount}, passed ${passed}`);
  rmSync(dir, { recursive: true, force: true });
});

test('TASK-186.3 a picture from a CALM file that is too large is told what helps: parts used when unused parts are drawn, else fewer stories or transitions', () => {
  const unused = load(chain(25), withCalm({ parts: 'all' }));
  assert.equal(unused[CALM].unusedDrawn, true, 'the part no step plays is drawn');
  assert.match(tooLargeFix(unused), /"parts": "used" in a second file/);
  const plain = load(SHOP(), withCalm({ stories: [{ id: 'place-order' }, { id: 'refund' }] }));
  assert.equal(plain[CALM].unusedDrawn, false, 'every part of the shop is in a step');
  assert.match(tooLargeFix(plain), /fewer stories, or fewer transitions in a second file/);
});

test('TASK-186.3 the marked spec keeps the CALM file name and its notes, not the second file content', () => {
  const spec = load(SHOP(), withCalm({ stories: [{ id: 'place-order', steps: [{ transitions: [1] }] }, { id: 'refund' }] }));
  assert.equal(spec[CALM].file, 'arch.architecture.json');
  assert.equal(JSON.stringify(spec).includes('"calm"'), false);
});

test('TASK-186.3 the shop pair builds from its own folder, its three stories are in two groups, and the FAILED badge stands on the card provider', (t) => {
  const dir = tmp();
  for (const name of ['shop.architecture.json', 'spec.json']) copyFileSync(join(root, 'tests/fixtures/calm/pair', name), join(dir, name));
  const spec = join(dir, 'spec.json');
  assert.doesNotThrow(() => validate(parseSpec(spec)));
  const out = join(dir, 'out');
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), spec, out]);
  const page = join(out, 'index.html');
  const result = runPython(t, {
    modules: ['playwright'],
    args: [page],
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
    assert len(options) == 3, options
    groups = pg.eval_on_selector_all('#story optgroup', 'els => els.map((o) => o.label)')
    assert sorted(groups) == ['A normal day', 'When something fails'], groups
    pg.goto(Path(sys.argv[1]).as_uri() + '?story=place-an-order&step=2', wait_until='load')
    pg.wait_for_timeout(1500)
    body = pg.inner_text('body')
    assert 'The goods are kept' in body, body[:400]
    assert 'for 15 min' in body, body[:400]
    pg.goto(Path(sys.argv[1]).as_uri() + '?story=provider-down&step=1', wait_until='load')
    pg.wait_for_timeout(1500)
    assert 'FAILED' in pg.inner_text('body'), 'the FAILED badge is drawn'
    assert not errors, errors
    print('ok')
`,
  });
  if (result === null) return;
  assert.equal(result.trim(), 'ok');
});

test('TASK-186.3 a card with several sub-lines is as tall as its text needs; the bare CALM card stays 44 px high', () => {
  const spec = load(SHOP(), withCalm({ nodes: [{ id: 'api', sub: ['owns the order', 'from cart to delivery'] }], stories: [{ id: 'place-order' }, { id: 'refund' }] }));
  assert.ok(cardOf(spec, 'api').size[1] >= 54, JSON.stringify(cardOf(spec, 'api').size));
  assert.doesNotThrow(() => validate(spec));
  assert.equal(cardOf(load(SHOP(), withCalm({ stories: [{ id: 'place-order' }, { id: 'refund' }] })), 'web').size[1], 44);
});

test('TASK-186.3 an icon or shape written on the node counts for the width of its card, as validate measures it', () => {
  const iconed = load(SHOP(), withCalm({ nodes: [{ id: 'db', icon: 'shield', title: 'A rather long name for data' }], stories: [{ id: 'place-order' }, { id: 'refund' }] }));
  assert.doesNotThrow(() => validate(iconed));
  const shaped = load(SHOP(), withCalm({ nodes: [{ id: 'api', shape: 'database', title: 'A rather long name for an API that needs width' }], stories: [{ id: 'place-order' }, { id: 'refund' }] }));
  assert.doesNotThrow(() => validate(shaped));
});

test('TASK-186.3 traffic of the author\'s own that the steps use is in the made legend, named with a capital', () => {
  const spec = load(SHOP(), withCalm({ traffic: { query: { color: '#ff8800', shape: 'square', filled: true } }, stories: [{ id: 'refund' }, { id: 'lookup', title: 'Lookup',
    steps: [{ title: 'Ask', caption: 'Ask.', journeys: [{ id: 'q', kind: 'query', at: 0.4, route: ['web', 'api'] }] }] }] }));
  assert.ok(spec.legend.some((x) => x.kind === 'query' && x.label === 'Query'), JSON.stringify(spec.legend));
});

test('TASK-186.3 traffic named by a journey\'s via or replyVia is in the legend too', () => {
  const spec = load(SHOP(), withCalm({ traffic: { query: { color: '#ff8800', shape: 'square', filled: true } }, stories: [{ id: 'refund' }, { id: 'lookup', title: 'Lookup',
    steps: [{ title: 'Ask', caption: 'Ask.', journeys: [{ id: 'q', kind: 'request', at: 0.4, route: ['web', 'api'], via: { link: 'query' } }] }] }] }));
  assert.ok(spec.legend.some((x) => x.kind === 'query'), JSON.stringify(spec.legend));
});

test('TASK-186.3 a story id close to a flow id names that flow in each message', () => {
  refused(() => load(SHOP(), withCalm({ stories: [{ id: 'place-ordr' }, { id: 'refund' }] })), /place-order/);
  refused(() => load(SHOP(), withCalm({ stories: [{ id: 'place-ordr', steps: [{ transitions: [1] }] }, { id: 'refund' }] })), /place-order/);
});

test('TASK-186.3 built-in names are own keys: a kind called constructor is a kind, and a kind called __proto__ is kept', () => {
  const odd = arch([part('c', 'constructor', 'Ctor'), part('d', 'service', 'D')], [wire('r', 'c', 'd')], [flow('f', [step('r', 1)])]);
  const spec = load(odd, withCalm({ kinds: JSON.parse('{"__proto__": {"color": "#112233"}}'), traffic: { constructor: { color: '#445566', shape: 'circle', filled: true } } }));
  assert.equal(Object.hasOwn(spec.kinds, 'constructor'), true);
  assert.equal(Object.hasOwn(spec.kinds, '__proto__'), true, 'the kind is not lost to the prototype');
  assert.equal(Object.getOwnPropertyDescriptor(spec.kinds, '__proto__').value.color, '#112233');
  assert.equal(Object.hasOwn(spec.traffic, 'constructor'), true);
  assert.equal(spec.traffic.constructor.color, '#445566');
});
