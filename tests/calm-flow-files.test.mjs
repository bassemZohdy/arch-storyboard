// TASK-196: CALM flows kept in files of their own. A second file lists them under flows, next to calm; each flow file is read the
// same way as a flow inside the architecture. Every test goes through parseSpec, validate and the command line.
import test from 'node:test';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, copyFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseSpec } from '../scripts/read-spec.mjs';
import { validate } from '../scripts/validate.mjs';
import { CALM, flowIdOf } from '../scripts/calm.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = (name) => join(root, 'tests/fixtures/calm', name);
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-flow-files-'));
// Writes a file (JSON, or raw text) in the folder and returns its name, as the second file writes it.
function put(dir, name, json, raw) {
  mkdirSync(dirname(join(dir, name)), { recursive: true });
  writeFileSync(join(dir, name), raw ?? JSON.stringify(json));
  return name;
}
const refused = (fn, re) => assert.throws(fn, (e) => {
  assert.match(e.message, re);
  assert.match(e.message, /\. Fix: /);
  return true;
});

// The shop of the pair fixture: its two flows, and the same architecture without them.
const PAIR = readJson(fixture('pair/shop.architecture.json'));
const FLOWS = PAIR.flows;
const BARE = { ...PAIR, flows: [] };
const flowFile = (flow) => `${flowIdOf(flow['unique-id'])}.flow.json`;
// A second file in a new folder: the architecture and each flow in a file of its own, the flows listed under flows.
function filesCase(extra) {
  const dir = tmp();
  put(dir, 'shop.architecture.json', BARE);
  const names = FLOWS.map((f) => put(dir, flowFile(f), f));
  put(dir, 'spec.json', { version: 1, calm: 'shop.architecture.json', flows: names, ...extra });
  return join(dir, 'spec.json');
}
// The same picture with the flows written inside the architecture.
function inlineCase(extra) {
  const dir = tmp();
  put(dir, 'shop.architecture.json', PAIR);
  put(dir, 'spec.json', { version: 1, calm: 'shop.architecture.json', ...extra });
  return join(dir, 'spec.json');
}
// A folder with the architecture (given), the flow files (name -> json or raw text) and a second file listing the flows.
function folderWith(arch, flowFiles, second = {}) {
  const dir = tmp();
  put(dir, 'shop.architecture.json', arch);
  for (const [name, json] of Object.entries(flowFiles)) put(dir, name, typeof json === 'string' ? null : json, typeof json === 'string' ? json : undefined);
  put(dir, 'spec.json', { version: 1, calm: 'shop.architecture.json', flows: Object.keys(flowFiles), ...second });
  return { dir, file: join(dir, 'spec.json') };
}

const STORIES = { stories: [{ id: 'place-an-order', title: 'An order', steps: [{ transitions: [1, 2, 3], title: 'In' }, { transitions: [4, 5], title: 'Kept' }] }, { id: 'send-the-mail' }] };

test('TASK-196 the flows in files give the same spec as the flows inside the architecture: layered with stories', () => {
  assert.deepStrictEqual(parseSpec(filesCase(STORIES)), parseSpec(inlineCase(STORIES)));
});

test('TASK-196 the flows in files give the same spec as inline: layered without stories, and sequence', () => {
  assert.deepStrictEqual(parseSpec(filesCase({})), parseSpec(inlineCase({})));
  const seq = { diagram: 'sequence', stories: [{ id: 'place-an-order' }] };
  assert.deepStrictEqual(parseSpec(filesCase(seq)), parseSpec(inlineCase(seq)));
});

test('TASK-196 a flow inside the architecture and a flow in a file: the inline one comes first, then the file, with the same spec as all inline', () => {
  const { file } = folderWith({ ...PAIR, flows: [FLOWS[0]] }, { [flowFile(FLOWS[1])]: FLOWS[1] });
  const mixed = parseSpec(file);
  assert.deepStrictEqual(mixed, parseSpec(inlineCase({})));
  assert.deepStrictEqual(mixed.stories.map((s) => s.id), ['place-an-order', 'send-the-mail']);
});

test('TASK-196 two flows whose ids become equal after cleaning get ids of their own, -2 for the second', () => {
  const { file } = folderWith({ ...PAIR, flows: [{ ...FLOWS[1], 'unique-id': 'a.b' }] }, { 'a-b.flow.json': { ...FLOWS[1], 'unique-id': 'a-b' } });
  assert.deepStrictEqual(parseSpec(file).stories.map((s) => s.id), ['a-b', 'a-b-2']);
});

// An architecture where "alpha" moves over a containment and "beta" over another one (a container that holds no part of a wire).
const TWO = () => ({
  name: 'Two',
  nodes: [{ 'unique-id': 'customer', 'node-type': 'actor', name: 'Customer', description: '' }, { 'unique-id': 'web', 'node-type': 'webclient', name: 'Web', description: '' },
    { 'unique-id': 'api', 'node-type': 'service', name: 'API', description: '' }, { 'unique-id': 'pay', 'node-type': 'service', name: 'Payments', description: '' },
    { 'unique-id': 'shop', 'node-type': 'system', name: 'The shop', description: '' }, { 'unique-id': 'empty', 'node-type': 'system', name: 'Empty box', description: '' }],
  relationships: [{ 'unique-id': 'r-web', 'relationship-type': { connects: { source: { node: 'customer' }, destination: { node: 'web' } } } },
    { 'unique-id': 'r-api', 'relationship-type': { connects: { source: { node: 'web' }, destination: { node: 'api' } } } },
    { 'unique-id': 'r-pay', 'relationship-type': { connects: { source: { node: 'api' }, destination: { node: 'pay' } } } },
    { 'unique-id': 'r-in', 'relationship-type': { 'composed-of': { container: 'shop', nodes: ['api'] } } },
    { 'unique-id': 'r-in2', 'relationship-type': { 'deployed-in': { container: 'empty', nodes: ['pay'] } } }],
  flows: [],
});
const flowJson = (id, transitions) => ({ 'unique-id': id, name: id, description: '', transitions });
const step = (rel, n, description = 'It happens.') => ({ 'relationship-unique-id': rel, 'sequence-number': n, description });

test('TASK-196 a flow file note names its own file; a sequence shows only the note of the flow it plays, the layered picture shows both', () => {
  const { dir } = folderWith(TWO(), {
    'alpha.flow.json': flowJson('alpha', [step('r-web', 1, 'Web.'), step('r-in', 2, 'Inside.')]),
    'beta.flow.json': flowJson('beta', [step('r-api', 1, 'Api.'), step('r-in2', 2, 'Deployed.')]),
  });
  const flows = ['alpha.flow.json', 'beta.flow.json'];
  const layered = parseSpec(join(dir, put(dir, 'layered.json', { version: 1, calm: 'shop.architecture.json', flows })));
  const notes = layered[CALM].notes.map((n) => n.problem);
  assert.ok(notes.some((p) => /"r-in".*\(in alpha\.flow\.json\)/.test(p)), notes.join('\n'));
  assert.ok(notes.some((p) => /"r-in2".*\(in beta\.flow\.json\)/.test(p)), notes.join('\n'));
  const seq = parseSpec(join(dir, put(dir, 'seq.json', { version: 1, calm: 'shop.architecture.json', flows, diagram: 'sequence', stories: [{ id: 'alpha' }] })));
  const seqNotes = seq[CALM].notes.map((n) => n.problem);
  assert.ok(seqNotes.some((p) => /\(in alpha\.flow\.json\)/.test(p)), seqNotes.join('\n'));
  assert.equal(seqNotes.some((p) => /beta\.flow\.json|"r-in2"/.test(p)), false, seqNotes.join('\n'));
});

test('TASK-196 the second file refuses a flows list that is not a list, or empty, at $.flows', () => {
  const { dir } = folderWith(BARE, {});
  const with_ = (flows) => parseSpec(join(dir, put(dir, `s${Math.random().toString(36).slice(2)}.json`, { version: 1, calm: 'shop.architecture.json', flows })));
  refused(() => with_('place.flow.json'), /^Invalid spec at \$\.flows: must be a list/);
  refused(() => with_([]), /^Invalid spec at \$\.flows: lists no flow file/);
});

test('TASK-196 each flow path is refused at its place in the list: an address, a missing file, an architecture, not a flow, a file listed twice', () => {
  const { dir } = folderWith(BARE, { 'a.flow.json': FLOWS[0], 'plain.json': { title: 'Plain', nodes: [] } });
  const with_ = (flows) => parseSpec(join(dir, put(dir, `s${Math.random().toString(36).slice(2)}.json`, { version: 1, calm: 'shop.architecture.json', flows })));
  refused(() => with_(['/x.flow.json']), /^Invalid spec at \$\.flows\[0\]: /);
  refused(() => with_(['https://example.test/a.json']), /^Invalid spec at \$\.flows\[0\]: /);
  refused(() => with_(['missing.flow.json']), /^Invalid spec at \$\.flows\[0\]: the file "missing\.flow\.json" does not exist/);
  refused(() => with_(['shop.architecture.json']), /^Invalid spec at \$\.flows\[0\]: "shop\.architecture\.json" is a CALM architecture/);
  refused(() => with_(['plain.json']), /^Invalid spec at \$\.flows\[0\]: "plain\.json" is not a CALM flow/);
  refused(() => with_(['a.flow.json', './a.flow.json']), /^Invalid spec at \$\.flows\[1\]: "\.\/a\.flow\.json" is listed twice/);
});

test('TASK-196 a flow file that is not valid JSON is an error of that file, named at $', () => {
  const { file } = folderWith(BARE, { 'bad.flow.json': '{ "unique-id": ' });
  refused(() => parseSpec(file), /^Invalid CALM file bad\.flow\.json at \$: the file is not valid JSON/);
});

test('TASK-196 two flows with one unique-id are refused at the second file, and the message names both files', () => {
  const { file } = folderWith(BARE, { 'a.flow.json': FLOWS[0], 'b.flow.json': FLOWS[0] });
  refused(() => parseSpec(file), /^Invalid CALM file b\.flow\.json at \$\.unique-id: duplicate unique-id "place-an-order", also in a\.flow\.json/);
});

test('TASK-196 a flow file with the unique-id of a flow inside the architecture is refused, and the message names both', () => {
  const { file } = folderWith({ ...PAIR, flows: [FLOWS[0]] }, { 'copy.flow.json': FLOWS[0] });
  refused(() => parseSpec(file), /^Invalid CALM file copy\.flow\.json at \$\.unique-id: duplicate unique-id "place-an-order", also in shop\.architecture\.json/);
});

test('TASK-196 the fix of a flow written twice says to keep it in one place; a path refused under flows suggests a flow file', () => {
  const two = { ...PAIR, flows: [FLOWS[0]] };
  refused(() => parseSpec(folderWith(two, { 'again.flow.json': FLOWS[0] }).file), /also in shop\.architecture\.json\. Fix: keep the flow in one place/);
  for (const bad of ['', 'C:/x.json', 'a\\b.json', '/x.json']) {
    const { dir, file } = folderWith(BARE, {});
    put(dir, 'spec.json', { version: 1, calm: 'shop.architecture.json', flows: [bad] });
    refused(() => parseSpec(file), /^Invalid spec at \$\.flows\[0\]: .* Fix: .*place-an-order\.flow\.json/);
    assert.throws(() => parseSpec(file), (e) => !e.message.includes('shop.architecture.json'));
  }
});

test('TASK-196 a relationship a flow file names that the architecture lacks is refused at the transition, and the architecture is named', () => {
  const bad = flowJson('bad', [step('r-nope', 1, 'Nope.')]);
  const { file } = folderWith(BARE, { 'bad.flow.json': bad });
  refused(() => parseSpec(file), /^Invalid CALM file bad\.flow\.json at \$\.transitions\[0\]\.relationship-unique-id: unknown relationship "r-nope" in the architecture shop\.architecture\.json/);
});

test('TASK-196 a flow file with no flow in the architecture: plain steps may name its transitions', () => {
  const { file } = folderWith(BARE, { 'place-an-order.flow.json': FLOWS[0] }, { steps: [{ transitions: [1, 2], title: 'Start' }] });
  const spec = parseSpec(file);
  assert.equal(spec.steps.length, 1);
  assert.doesNotThrow(() => validate(spec));
});

test('TASK-196 a flow in another folder, and a flow file with a byte-order mark, are read', () => {
  const dir = tmp();
  put(dir, 'app/shop.architecture.json', BARE);
  put(dir, 'flows/x.json', null, '\uFEFF' + JSON.stringify(FLOWS[0]));
  put(dir, 'app/spec.json', { version: 1, calm: 'shop.architecture.json', flows: ['../flows/x.json'] });
  assert.doesNotThrow(() => validate(parseSpec(join(dir, 'app/spec.json'))));
  assert.equal(parseSpec(join(dir, 'app/spec.json')).steps.length, 8);
});

test('TASK-196 controls, metadata and requirement-url of a flow file never reach the page or a message', (t) => {
  const marked = { ...FLOWS[0], controls: { c: 'CTRL-MARK' }, metadata: { m: 'META-MARK' }, 'requirement-url': 'https://REQ-MARK.example' };
  const { dir, file } = folderWith(BARE, { 'place-an-order.flow.json': marked }, { title: 'Privacy' });
  const out = join(dir, 'out');
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, out]);
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  for (const m of ['CTRL-MARK', 'META-MARK', 'REQ-MARK']) assert.equal(page.includes(m), false, `${m} is in the page`);
  const broken = { ...marked, transitions: [{ ...marked.transitions[0], 'relationship-unique-id': 'nope' }] };
  const bad = folderWith(BARE, { 'place-an-order.flow.json': broken });
  try { parseSpec(bad.file); assert.fail('refused'); } catch (e) {
    for (const m of ['CTRL-MARK', 'META-MARK', 'REQ-MARK']) assert.equal(e.message.includes(m), false, e.message);
  }
});

test('TASK-196 a flow file that is changed at random gives only clear messages: a few seconds', () => {
  const base = FLOWS[1];
  const paths = [];
  const walk = (v, p) => { paths.push(p); if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], [...p, k]); };
  walk(base, []);
  const values = [null, 0, -3, 2.5, 'text', '', 'C:/x.json', 'a\\b.json', '/x.json', [], [1, 'x'], {}, { a: 1 }, true, ['r-web'], [{ id: 'api' }]];
  let seed = 196;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  const { dir, file } = folderWith({ ...PAIR, flows: [] }, { 'flow.json': base }, { stories: [{ id: 'send-the-mail' }] });
  let refusedCount = 0, passed = 0;
  const started = Date.now();
  for (let i = 0; i < 1000; i++) {
    const damaged = structuredClone(base);
    const p = paths[rnd(paths.length)];
    if (p.length) {
      let parent = damaged;
      for (const k of p.slice(0, -1)) parent = parent[k];
      const last = p[p.length - 1];
      const value = values[rnd(values.length + 1)];
      if (value === undefined) delete parent[last]; else parent[last] = structuredClone(value);
    }
    writeFileSync(join(dir, 'flow.json'), JSON.stringify(damaged));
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
  assert.ok(Date.now() - started < 300000, 'the run ends'); // wide on purpose, as in calm-sequence.test.mjs
  rmSync(dir, { recursive: true, force: true });
});

test('TASK-196 validate --json, build and fmt take a second file with flows; fmt keeps the key order with flows after calm', () => {
  const file = filesCase({ title: 'Shop' });
  const dir = dirname(file);
  const v = JSON.parse(execFileSync(process.execPath, [join(root, 'scripts/validate.mjs'), file, '--json'], { encoding: 'utf8' }));
  assert.equal(v.ok, true);
  const out = join(dir, 'out');
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, out]);
  assert.ok(readFileSync(join(out, 'index.html'), 'utf8').includes('Shop'));
  const messy = join(dir, 'messy.json');
  writeFileSync(messy, JSON.stringify({ title: 'Shop', flows: ['place-an-order.flow.json'], calm: 'shop.architecture.json', version: 1 }));
  execFileSync(process.execPath, [join(root, 'scripts/fmt.mjs'), messy]);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(messy, 'utf8'))), ['version', 'calm', 'flows', 'title']);
});

test('TASK-196 the schema takes flows after calm: a list of one or more paths', () => {
  const schema = readJson(join(root, 'assets/spec.schema.json'));
  const conforms = new Ajv({ allErrors: true }).compile(schema);
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', flows: ['a.flow.json'], stories: [{ id: 'a', title: 'A', steps: [{ title: 'S', caption: 'c', transitions: [1] }] }] }), true, JSON.stringify(conforms.errors));
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', flows: [] }), false);
  assert.equal(conforms({ version: 1, calm: 'arch.architecture.json', flows: [1] }), false);
});

// A plain spec (no calm) that validates; flows or parts written in it have no effect, so each is warned about.
const PLAIN = () => readJson(join(root, 'examples/07-checkout-sequence/spec.json'));
const warningsOf = (json) => {
  const dir = tmp();
  put(dir, 'plain.json', json);
  return validate(parseSpec(join(dir, 'plain.json')));
};

test('TASK-196 a plain spec with flows is warned that flows has no effect without calm', () => {
  const warnings = warningsOf({ ...PLAIN(), flows: ['a.flow.json'] });
  const w = warnings.find((x) => x.path === '$.flows');
  assert.ok(w, JSON.stringify(warnings));
  assert.match(w.problem, /"flows" has no effect without calm/);
  assert.match(w.fix, /name the CALM architecture file in calm, or delete flows/);
});

test('TASK-196 a plain spec with parts is warned that parts has no effect without calm', () => {
  const warnings = warningsOf({ ...PLAIN(), parts: 'all' });
  const w = warnings.find((x) => x.path === '$.parts');
  assert.ok(w, JSON.stringify(warnings));
  assert.match(w.problem, /"parts" has no effect without calm/);
  assert.match(w.fix, /name the CALM architecture file in calm, or delete parts/);
});

test('TASK-196 a second file with calm and with flows and parts gets no such warning', () => {
  const file = filesCase({ parts: 'all' });
  const warnings = validate(parseSpec(file));
  assert.equal(warnings.some((w) => w.path === '$.flows' || w.path === '$.parts'), false, JSON.stringify(warnings));
});
