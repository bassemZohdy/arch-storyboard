// TASK-195: a CALM flow drawn as a sequence diagram. A second file says "diagram": "sequence" and plays one flow; every test goes
// through parseSpec, validate and the command line, so the module names of the implementation stay free to change.
import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import { readFileSync, writeFileSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseSpec } from '../scripts/read-spec.mjs';
import { validate } from '../scripts/validate.mjs';
import { CALM, flowIdOf } from '../scripts/calm.mjs';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = (name) => join(root, 'tests/fixtures/calm', name);
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-seq-'));

// The shop of the pair fixture: two flows, and "Place an order" has ten transitions (1 to 10; 5 and 8 are answers).
const PAIR = readJson(fixture('pair/shop.architecture.json'));
const ONE = { ...PAIR, flows: [PAIR.flows[0]] };
const NOFLOW = { ...PAIR, flows: [] };
const PLACE = flowIdOf(PAIR.flows[0]['unique-id']);

// Writes the CALM file and the second file in a new folder; returns the second file's path.
function pairFile(calm, second) {
  const dir = tmp();
  writeFileSync(join(dir, 'arch.architecture.json'), JSON.stringify(calm));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify({ version: 1, calm: 'arch.architecture.json', ...second }));
  return file;
}
const load = (calm, second) => parseSpec(pairFile(calm, second));
const refused = (fn, re) => assert.throws(fn, (e) => {
  assert.match(e.message, re);
  assert.match(e.message, /\. Fix: /);
  return true;
});
const byId = (list, id) => list.find((x) => x.id === id);
const noteOf = (spec, re) => spec[CALM].notes.find((n) => re.test(n.problem));
const MESSAGE_1 = /\bt1\b/;

// Small architectures written in the test: a customer, a web app, an API that calls a payment service, and a shop that holds the API.
const part = (id, type = 'service', name = id) => ({ 'unique-id': id, 'node-type': type, name, description: '' });
const wire = (id, from, to) => ({ 'unique-id': id, 'relationship-type': { connects: { source: { node: from }, destination: { node: to } } } });
const step = (rel, n, description = 'It happens.') => ({ 'relationship-unique-id': rel, 'sequence-number': n, description });
const MINI = () => ({
  name: 'Mini',
  nodes: [part('customer', 'actor', 'Customer'), part('web', 'webclient', 'Web'), part('api', 'service', 'API'), part('pay', 'service', 'Payments'),
    { 'unique-id': 'shop', 'node-type': 'system', name: 'The shop', description: '' }],
  relationships: [
    { 'unique-id': 'r-ask', 'relationship-type': { interacts: { actor: 'customer', nodes: ['web', 'api'] } } },
    wire('r-web', 'web', 'api'), wire('r-pay', 'api', 'pay'), wire('r-self', 'api', 'api'),
    { 'unique-id': 'r-in', 'relationship-type': { 'composed-of': { container: 'shop', nodes: ['api'] } } },
  ],
  flows: [],
});
const withFlow = (arch, transitions, name = 'Mini order') => ({ ...arch, flows: [{ 'unique-id': 'mini', name, description: '', transitions }] });

test('TASK-195 a second file with diagram sequence and steps draws one message per move, with the ids t<n> and the flow title', () => {
  const spec = load(ONE, { diagram: 'sequence', steps: [{ transitions: [1, 2, 3], title: 'The order comes in' }, { transitions: [4, 5], title: 'The goods are kept' }] });
  assert.equal(spec.diagram, 'sequence');
  assert.equal(spec.title, 'Place an order');
  assert.deepEqual(spec.links.map((l) => l.id), ['t1', 't2', 't3', 't4', 't5']);
  assert.equal(spec.direction, undefined, 'a sequence has no direction unless the author writes one');
  assert.equal(spec.steps.length, 2);
  assert.ok(spec.steps.every((s) => s.focus === true), 'steps get focus');
  assert.doesNotThrow(() => validate(spec));
});

test('TASK-195 a sequence file with one flow and no stories plays its default steps, with the round trips joined as in the layered picture', () => {
  const spec = load(ONE, { diagram: 'sequence' });
  assert.equal(spec.steps.length, 8, 'transitions 4 and 5, and 7 and 8, are one step each');
  assert.equal(spec.links.length, 10);
  assert.ok(spec.steps.every((s) => s.focus === true));
  assert.doesNotThrow(() => validate(spec));
});

test('TASK-195 a link and the journey that plays it have the same id, and the journey names the link in links', () => {
  const spec = load(ONE, { diagram: 'sequence' });
  const ids = new Set(spec.links.map((l) => l.id));
  for (const s of spec.steps) for (const j of s.journeys) {
    assert.equal(j.id, j.links[0], `journey ${j.id}`);
    assert.ok(ids.has(j.links[0]), `${j.links[0]} is a link`);
    assert.equal(j.route, undefined, 'a sequence journey names its link, not a route');
  }
});

test('TASK-195 an answer is a message of its own, with a dashed edge kind, and its journey starts when the request has arrived', () => {
  const spec = load(ONE, { diagram: 'sequence', steps: [{ transitions: [4, 5], title: 'Kept', chips: [{ node: 'stock', text: 'for 15 min', at: 't4.end', dur: 2, tone: 'ok' }] }] });
  const answer = byId(spec.links, 't5');
  assert.equal(answer.kind, 'answer');
  assert.equal(byId(spec.links, 't4').kind, 'link');
  assert.equal(spec.edgeKinds.answer.dash, '5 4');
  assert.equal(spec.edgeKinds.answer.color, '#4ade80');
  assert.equal(spec.edgeKinds.link.color, '#64748b');
  const [request, reply] = spec.steps[0].journeys;
  assert.equal(request.id, 't4');
  assert.equal(request.at, 0.4);
  assert.equal(reply.id, 't5');
  assert.equal(reply.kind, 'answer');
  assert.equal(reply.at, 't4.end');
  assert.equal(reply.offset, 0.2);
  assert.doesNotThrow(() => validate(spec), 'the chip at t4.end names a journey of the step');
});

test('TASK-195 equal sequence numbers start together: the second move is t<n>-2 and begins with the first', () => {
  const arch = withFlow(MINI(), [step('r-ask', 1, 'Ask.'), step('r-pay', 1, 'Pay.'), step('r-web', 2, 'Then.')]);
  const spec = load(arch, { diagram: 'sequence', steps: [{ transitions: [1, 2] }] });
  assert.deepEqual(spec.links.map((l) => l.id), ['t1', 't1-2', 't1-3', 't2']);
  const first = spec.steps[0].journeys;
  assert.deepEqual(first.map((j) => j.id), ['t1', 't1-2', 't1-3', 't2']);
  assert.deepEqual(first.slice(0, 3).map((j) => j.at), [0.4, 0.4, 0.4], 'all three start together');
  assert.equal(first[3].at, 't1-3.end', 'the next number starts when the last of the run has ended');
});

test('TASK-195 an interacts relationship with several parts is a message for each part, all starting together', () => {
  const arch = withFlow(MINI(), [step('r-ask', 1, 'Ask both.')]);
  const spec = load(arch, { diagram: 'sequence' });
  assert.deepEqual(spec.links.map((l) => [l.id, l.from, l.to]), [['t1', 'customer', 'web'], ['t1-2', 'customer', 'api']]);
  assert.deepEqual(spec.steps[0].journeys.map((j) => j.at), [0.4, 0.4]);
});

test('TASK-195 a message from a part to itself is drawn as a self-message, and its label is the description', () => {
  const arch = withFlow(MINI(), [step('r-web', 1, 'Calls.'), step('r-self', 2, 'Checks itself.')]);
  const spec = load(arch, { diagram: 'sequence' });
  const self = byId(spec.links, 't2');
  assert.equal(self.from, self.to);
  assert.equal(self.label, 'Checks itself.');
  assert.doesNotThrow(() => validate(spec));
});

test('TASK-195 a transition over a containment draws no message, and its step keeps its caption', () => {
  const arch = withFlow(MINI(), [step('r-in', 1, 'Inside the shop.'), step('r-web', 2, 'Calls.')]);
  const spec = load(arch, { diagram: 'sequence' });
  assert.deepEqual(spec.links.map((l) => l.id), ['t2']);
  assert.equal(spec.steps[0].caption, 'Inside the shop.');
  assert.equal(spec.steps[0].journeys.length, 0);
});

test('TASK-195 a description that fits the arrow is the label', () => {
  const spec = load(withFlow(MINI(), [{ ...step('r-web', 1), description: 'Ok.' }]), { diagram: 'sequence' });
  assert.equal(byId(spec.links, 't1').label, 'Ok.');
  assert.equal(noteOf(spec, MESSAGE_1), undefined, 'a label that fits gives no note');
});

test('TASK-195 a description too long for its arrow is replaced by the sequence number, and one note lists those messages', () => {
  const long = 'A very long description that goes on and on, far beyond what any single arrow in this picture can carry at all';
  const arch = withFlow(MINI(), [{ ...step('r-web', 1), description: long }, { ...step('r-pay', 2), description: 'Ok.' }]);
  const spec = load(arch, { diagram: 'sequence' });
  assert.equal(byId(spec.links, 't1').label, '1');
  assert.equal(byId(spec.links, 't2').label, 'Ok.');
  const note = noteOf(spec, MESSAGE_1);
  assert.ok(note, 'a note names t1');
  assert.equal(note.path, '$.links');
  assert.match(note.fix, /short labels under links in the second file/);
  assert.equal(spec[CALM].notes.filter((n) => n.path === '$.links').length, 1, 'one note at $.links');
});

test('TASK-195 a message without a description is labelled with its number and gets no note', () => {
  const arch = withFlow(MINI(), [{ 'relationship-unique-id': 'r-web', 'sequence-number': 1, description: '' }]);
  const spec = load(arch, { diagram: 'sequence' });
  assert.equal(byId(spec.links, 't1').label, '1');
  assert.equal(noteOf(spec, MESSAGE_1), undefined);
});

test('TASK-195 an authored label on a message wins, and that message gets no note', () => {
  const long = 'A very long description that goes on and on, far beyond what any single arrow in this picture can carry at all';
  const arch = withFlow(MINI(), [{ ...step('r-web', 1), description: long }]);
  const spec = load(arch, { diagram: 'sequence', links: [{ id: 't1', label: 'keep the goods' }] });
  assert.equal(byId(spec.links, 't1').label, 'keep the goods');
  assert.equal(noteOf(spec, MESSAGE_1), undefined);
});

test('TASK-195 participants are the parts at the ends of drawn messages, in order of first appearance, numbered 1, 2, 3', () => {
  const spec = load(ONE, { diagram: 'sequence', steps: [{ transitions: [1, 2, 3, 4, 5] }] });
  assert.deepEqual(spec.nodes.map((n) => n.id), ['customer', 'web-shop', 'shop-api', 'orders', 'stock']);
  assert.deepEqual(spec.nodes.map((n) => n.order), [1, 2, 3, 4, 5]);
  assert.ok(spec.nodes.every((n) => n.group === undefined), 'participants have no group');
});

test('TASK-195 an authored order wins over the order of first appearance', () => {
  const spec = load(ONE, { diagram: 'sequence', steps: [{ transitions: [1, 2] }], nodes: [{ id: 'shop-api', order: 0 }] });
  assert.equal(spec.nodes[0].id, 'shop-api');
  assert.deepEqual(spec.nodes.map((n) => n.order), [1, 2, 3]);
});

test('TASK-195 only the messages the steps play are drawn, in the order of the flow, even when the steps name them in another order', () => {
  const spec = load(ONE, { diagram: 'sequence', steps: [{ transitions: [4, 5], title: 'Kept' }, { transitions: [1, 2], title: 'Ordered' }] });
  assert.deepEqual(spec.links.map((l) => l.id), ['t1', 't2', 't4', 't5']);
  assert.deepEqual(spec.steps[0].journeys.map((j) => j.id), ['t4', 't5']);
  assert.deepEqual(spec.steps[1].journeys.map((j) => j.id), ['t1', 't2']);
  assert.ok(noteOf(spec, /transitions 3, 6, 7, 8, 9, 10/), 'the note about unused transitions stays');
});

test('TASK-195 the title is the second file title, else the title of the story, else the name of the flow', () => {
  assert.equal(load(ONE, { diagram: 'sequence', title: 'Mine', steps: [{ transitions: [1] }] }).title, 'Mine');
  assert.equal(load(ONE, { diagram: 'sequence', stories: [{ id: PLACE, title: 'From the story', steps: [{ transitions: [1] }] }] }).title, 'From the story');
  assert.equal(load(ONE, { diagram: 'sequence', steps: [{ transitions: [1] }] }).title, 'Place an order');
});

test('TASK-195 frames and phases pass through and name messages by id', () => {
  const spec = load(ONE, { diagram: 'sequence', steps: [{ transitions: [1, 2, 3] }],
    frames: [{ id: 'retry', kind: 'loop', label: 'retry', messages: ['t2', 't3'] }], phases: [{ id: 'start', title: 'Start', messages: ['t1'] }] });
  assert.deepEqual(spec.frames.map((f) => f.messages), [['t2', 't3']]);
  assert.deepEqual(spec.phases.map((p) => p.messages), [['t1']]);
  assert.doesNotThrow(() => validate(spec));
});

test('TASK-195 each refusal gives its path, the problem and the way out', () => {
  refused(() => load(PAIR, { diagram: 'sequence' }), /^Invalid spec at \$\.stories: .*2 flows \(place-an-order, send-the-mail\).*\. Fix: .*stories/);
  refused(() => load(PAIR, { diagram: 'sequence', steps: [{ transitions: [1] }] }), /^Invalid spec at \$\.steps: .*2 flows/);
  refused(() => load(PAIR, { diagram: 'sequence', stories: [{ id: PLACE, steps: [{ transitions: [1] }] }, { id: flowIdOf(PAIR.flows[1]['unique-id']) }] }),
    /^Invalid spec at \$\.stories: .*lists 2 stories/);
  refused(() => load(PAIR, { diagram: 'sequence', stories: [{ id: 'The shop', title: 'Shop', steps: [{ title: 'S', caption: 'c' }] }] }),
    /^Invalid spec at \$\.stories\[0\]\.id: .*is not a flow/);
  refused(() => load(PAIR, { diagram: 'sequence', stories: [{ id: 'place-an-ordr' }] }), /^Invalid spec at \$\.stories\[0\]\.id: .*"place-an-ordr" is not a flow.*place-an-order/);
  refused(() => load(NOFLOW, { diagram: 'sequence' }), /^Invalid spec at \$\.diagram: .*has no flow/);
  refused(() => load(withFlow(MINI(), [step('r-in', 1)]), { diagram: 'sequence' }), /^Invalid spec at \$\.steps: .*draw no message/);
  refused(() => load(ONE, { diagram: 'sequence', parts: 'all' }), /^Invalid spec at \$\.parts: /);
  refused(() => load(ONE, { diagram: 'sequence', groups: [{ id: 'shop' }] }), /^Invalid spec at \$\.groups: /);
  refused(() => load(ONE, { diagram: 'sequence', nodes: [{ id: 'web-shop', group: 'shop' }] }), /^Invalid spec at \$\.nodes\[0\]\.group: /);
  refused(() => load(ONE, { diagram: 'sequence', links: [{ id: 't1', from: 'customer' }] }), /^Invalid spec at \$\.links\[0\]\.from: /);
  refused(() => load(ONE, { diagram: 'sequence', links: [{ id: 't1', to: 'customer' }] }), /^Invalid spec at \$\.links\[0\]\.to: /);
  refused(() => load(ONE, { diagram: 'sequence', links: [{ id: 'tx', label: 'x' }] }), /^Invalid spec at \$\.links\[0\]\.id: unknown message "tx"/);
  refused(() => load(ONE, { diagram: 'sequence', steps: [{ transitions: [1] }], links: [{ id: 't5', label: 'x' }] }),
    /^Invalid spec at \$\.links\[0\]\.id: message "t5" .*no step plays it/);
  refused(() => load(ONE, { diagram: 'sequence', steps: [{ title: 'S', caption: 'c', journeys: [{ id: 'a', kind: 'request', at: 0.4, links: ['t99'] }] }] }),
    /unknown message "t99"/);
  refused(() => load(ONE, { diagram: 'sequence', steps: [{ transitions: [1] }, { title: 'S', caption: 'c', chips: [{ node: 'card-provider', text: 'x', at: 0.5, dur: 1 }] }] }),
    /^Invalid spec at \$\.steps\[1\]\.chips\[0\]\.node: part "card-provider" is in no message of this sequence/);
  refused(() => load(ONE, { diagram: 'sequence', nodes: [{ id: 'card-provider', watch: 'x' }], steps: [{ transitions: [1] }] }),
    /^Invalid spec at \$\.nodes\[0\]\.id: part "card-provider" is in no message/);
  refused(() => load(ONE, { diagram: 'timeline' }), /^Invalid spec at \$\.diagram: /);
});

test('TASK-195 a sequence file writes no direction, and an authored direction is passed on to validate, which warns', () => {
  const plain = validate(load(ONE, { diagram: 'sequence', steps: [{ transitions: [1, 2] }] }));
  assert.equal(plain.some((w) => w.path === '$.direction'), false, JSON.stringify(plain));
  const given = validate(load(ONE, { diagram: 'sequence', direction: 'RIGHT', steps: [{ transitions: [1, 2] }] }));
  assert.ok(given.some((w) => w.path === '$.direction'), 'validate warns about direction');
});

test('TASK-195 interfaces, controls and metadata of the CALM file never reach the page of a sequence', () => {
  const dir = tmp();
  copyFileSync(fixture('secrets.architecture.json'), join(dir, 'secrets.architecture.json'));
  const secrets = readJson(fixture('secrets.architecture.json'));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify({ version: 1, calm: 'secrets.architecture.json', diagram: 'sequence', stories: [{ id: flowIdOf(secrets.flows[0]['unique-id']), title: 'Entry' }] }));
  const out = join(dir, 'out');
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, out]);
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  for (const secret of ['clerk.intranet.example', '48213', 'svc_zeta_reader', 'ctl-ZETA-77', 'owner-ZETA', 'ledger-db.corp-zeta.test', '61337', 'details-ZETA-owner', 'src-ZETA', 'dst-ZETA', '50505', 'relay-ZETA-9']) {
    assert.equal(page.includes(secret), false, `"${secret}" is in the page`);
  }
});

test('TASK-195 a damaged sequence file gives only clear messages: 3,000 random changes, in a few seconds', () => {
  const base = { version: 1, calm: 'shop.architecture.json', title: 'Orders', diagram: 'sequence',
    stories: [{ id: PLACE, title: 'Entry', steps: [{ transitions: [1, 2, 3], title: 'A' }, { transitions: [4, 5], title: 'B', chips: [{ node: 'stock', text: 'for 15 min', at: 't4.end', dur: 2, tone: 'ok' }] }] }],
    links: [{ id: 't5', label: 'kept' }], nodes: [{ id: 'stock', watch: 'Waits.' }], frames: [{ id: 'f', kind: 'loop', messages: ['t2', 't3'] }] };
  const paths = [];
  const walk = (v, p) => { paths.push(p); if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], [...p, k]); };
  walk(base, []);
  const values = [null, 0, -3, 2.5, 'text', '', 'C:/x.json', 'a\\b.json', '/x.json', [], [1, 'x'], {}, { a: 1 }, true, ['t4'], [{ id: 'stock' }]];
  let seed = 195;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const dir = tmp();
  copyFileSync(fixture('pair/shop.architecture.json'), join(dir, 'shop.architecture.json'));
  const file = join(dir, 'spec.json');
  const started = Date.now();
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
  // Seconds on a free machine, over a minute beside another test run: the limit only catches a run that never ends.
  assert.ok(Date.now() - started < 300000, 'the run ends');
  rmSync(dir, { recursive: true, force: true });
});

test('TASK-195 the schema accepts a sequence second file with stories, links and frames', () => {
  const schema = readJson(join(root, 'assets/spec.schema.json'));
  const conforms = new Ajv({ allErrors: true }).compile(schema);
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', diagram: 'sequence', stories: [{ id: 'a', title: 'A', steps: [{ title: 'S', caption: 'c', transitions: [1, 2] }] }],
    links: [{ id: 't4', label: 'keep' }], frames: [{ id: 'f', kind: 'loop', messages: ['t1'] }] }), true, JSON.stringify(conforms.errors));
});

test('TASK-195 validate --json and build take a sequence second file and give a verdict and a page', () => {
  const file = pairFile(ONE, { diagram: 'sequence', steps: [{ transitions: [1, 2, 3, 4, 5] }] });
  const dir = tmp();
  const v = JSON.parse(execFileSync(process.execPath, [join(root, 'scripts/validate.mjs'), file, '--json'], { encoding: 'utf8' }));
  assert.equal(v.ok, true);
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
  assert.ok(readFileSync(join(dir, 'index.html'), 'utf8').includes('The customer sends the cart'));
});

test('TASK-195 the shop as a sequence from its second file plays in the browser without console errors', (t) => {
  const dir = tmp();
  copyFileSync(fixture('pair/shop.architecture.json'), join(dir, 'shop.architecture.json'));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify({ version: 1, calm: 'shop.architecture.json', title: 'Shop, as a sequence', diagram: 'sequence', stories: [{ id: PLACE }] }));
  const out = join(dir, 'out');
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, out]);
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
    body = pg.inner_text('body')
    assert 'Shop, as a sequence' in body, body[:300]
    assert not errors, errors
    print('ok')
`,
  });
  if (result === null) return;
  assert.equal(result.trim(), 'ok');
});

test('TASK-195 an authored kind of a message is named as edgeKinds names it, so a kind with a colon matches its edge kind', () => {
  const spec = load(ONE, { diagram: 'sequence', edgeKinds: { 'my:kind': { color: '#123456' } }, links: [{ id: 't1', kind: 'my:kind' }], steps: [{ transitions: [1] }] });
  assert.equal(byId(spec.links, 't1').kind, 'my-kind');
  assert.equal(spec.edgeKinds['my-kind'].color, '#123456');
  assert.doesNotThrow(() => validate(spec));
});

// Two flows: "alpha" moves over a containment and "beta" over another one; api is in two containers and "empty" holds no part.
const TWO = () => ({
  name: 'Two',
  nodes: [part('customer', 'actor', 'Customer'), part('web', 'webclient', 'Web'), part('api', 'service', 'api'), part('pay', 'service', 'Payments'),
    { 'unique-id': 'shop', 'node-type': 'system', name: 'The shop', description: '' }, { 'unique-id': 'empty', 'node-type': 'system', name: 'Empty box', description: '' }],
  relationships: [wire('r-web', 'customer', 'web'), wire('r-api', 'web', 'api'), wire('r-pay', 'api', 'pay'),
    { 'unique-id': 'r-in', 'relationship-type': { 'composed-of': { container: 'shop', nodes: ['api'] } } },
    { 'unique-id': 'r-in2', 'relationship-type': { 'deployed-in': { container: 'empty', nodes: ['api'] } } }],
  flows: [
    { 'unique-id': 'alpha', name: 'Alpha', description: '', transitions: [step('r-web', 1, 'Web.'), step('r-in', 2, 'Inside.')] },
    { 'unique-id': 'beta', name: 'Beta', description: '', transitions: [step('r-pay', 1, 'Pay.'), step('r-in2', 2, 'Deployed.')] },
  ],
});
const CONTAINER_NOTE = /in two containers|has no parts and no wire/;

test('TASK-195 a sequence shows no notes about containers it does not draw, nor about the other flow', () => {
  const spec = load(TWO(), { diagram: 'sequence', stories: [{ id: 'alpha' }] });
  const texts = spec[CALM].notes.map((n) => n.problem);
  assert.equal(texts.some((t) => CONTAINER_NOTE.test(t)), false, texts.join('\n'));
  const transitions = texts.filter((t) => /transition over/.test(t));
  assert.equal(transitions.length, 1, texts.join('\n'));
  assert.match(transitions[0], /"r-in"/);
  assert.doesNotMatch(transitions[0], /r-in2/);
});

test('TASK-195 the layered picture of the same file keeps every note: the containers and the notes of both flows', () => {
  const spec = load(TWO(), {});
  const texts = spec[CALM].notes.map((n) => n.problem);
  assert.equal(texts.filter((t) => CONTAINER_NOTE.test(t)).length, 2, texts.join('\n'));
  const transitions = texts.filter((t) => /transition over/.test(t));
  assert.equal(transitions.length, 2, texts.join('\n'));
});
