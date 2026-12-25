// TASK-197.2: a CALM timeline file is the input. Its moments are read on their own (readCalm), merged by raw unique-id and by wire ends,
// and each moment is one step. The main test is the contract: at every step the cards, wires and boundaries on the page are those of
// that moment read alone (plus the cards just leaving), counted from the exported SVG and matched by the raw ids of the files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSpec } from '../scripts/read-spec.mjs';
import { CALM, readCalm, calmKind, TIMELINE_FIXES } from '../scripts/calm.mjs';
import { validate } from '../scripts/validate.mjs';
import { tooLargeFix } from '../scripts/stories.mjs';
import { bakedData, renderStep } from '../scripts/export.mjs';
import { isRealDate } from '../scripts/calm-timeline.mjs';
import { launch, skip, url } from './helpers-browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = join(root, 'scripts/build.mjs');
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-timeline-'));

// ---- Architectures written in the test -----------------------------------------------------------------------------------------
const part = (id, type = 'service', name = id, description = '') => ({ 'unique-id': id, 'node-type': type, name, description });
const wire = (id, from, to) => ({ 'unique-id': id, 'relationship-type': { connects: { source: { node: from }, destination: { node: to } } } });
const holds = (id, container, nodes) => ({ 'unique-id': id, 'relationship-type': { 'composed-of': { container, nodes } } });
const arch = (nodes, relationships) => ({ name: 'Version', nodes, relationships, flows: [] });
// The wire between a and b, as the pair of ends of the file (the relationship's id is built from them).
const link = (a, b) => wire(`r-${a}-${b}`, a, b);

// Writes the timeline and its architectures into a folder; versions: [{ id, name, description?, validFrom?, json?, path? }].
// A version with the same path is the same file twice. Returns the timeline's path.
function timeline(versions, { current, title, name = 'Timeline', extra = {}, file = 'calm.timeline.json' } = {}) {
  const dir = tmp();
  const files = new Map();
  const moments = versions.map((v, i) => {
    const path = v.path ?? `v${i + 1}.architecture.json`;
    if (v.json && !files.has(path)) { files.set(path, true); writeFileSync(join(dir, path), JSON.stringify(v.json)); }
    return { 'unique-id': v.id, 'node-type': 'moment', name: v.name, ...(v.description !== undefined ? { description: v.description } : {}),
      ...(v.validFrom !== undefined ? { 'valid-from': v.validFrom } : {}), details: { 'detailed-architecture': path } };
  });
  const json = { $schema: 'https://calm.finos.org/release/1.2/meta/calm-timeline.json', name, ...(title ? { title } : {}),
    ...(current !== undefined ? { 'current-moment': current } : {}), moments, ...extra };
  const at = join(dir, file);
  writeFileSync(at, JSON.stringify(json));
  return at;
}
const load = (versions, opts) => parseSpec(timeline(versions, opts));

// The page's data for a timeline file: built into a folder of its own (the build reads the file as the page does).
function bakeFile(file) {
  const out = tmp();
  execFileSync(process.execPath, [build, file, out], { encoding: 'utf8' });
  return bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
}

// ---- The contract -------------------------------------------------------------------------------------------------------------
// The expected side comes from readCalm on each moment read alone, by raw ids. The actual side comes from the exported step SVG.
const rawKeyOf = (a, b) => [a, b].sort().join('\n');
const sorted = (xs) => [...xs].sort();

// What each moment's architecture is, read alone: the raw cards, boundaries, wires and parts of each version.
function singles(versions) {
  return versions.map((v) => {
    const json = v.json ?? JSON.parse(readFileSync(join(v.dir, v.path ?? ''), 'utf8'));
    const src = readCalm(structuredClone(json), v.path ?? 'version').source;
    const cards = [...src.parts].filter(([, p]) => p.card).map(([raw]) => raw);
    const boundaries = [...src.parts].filter(([, p]) => p.boundary).map(([raw]) => raw);
    const wires = src.wires.map((w) => rawKeyOf(w.from, w.to));
    const present = new Map([...src.parts].map(([raw, p]) => [raw, p]));
    return { cards, boundaries, wires, present };
  });
}

// Checks the step pictures of a timeline against its moments read alone. emptied: raw ids of boundaries the warning says are not drawn.
function contract(versions, file, { emptied = [] } = {}) {
  const spec = parseSpec(file), data = bakeFile(file);
  const ids = spec[CALM].ids, wireIds = spec[CALM].wireIds;
  const one = singles(versions.map((v) => ({ ...v, dir: dirOf(file) })));
  one.forEach((truth, k) => {
    const svg = renderStep(data, k + 1);
    const nodes = [...svg.matchAll(/<g class="node[^"]*" data-id="([^"]+)" data-state="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    const groups = [...svg.matchAll(/<g class="group[^"]*" data-group="([^"]+)" data-state="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    const edges = [...svg.matchAll(/<g class="edge" data-id="([^"]+)" data-kind="[^"]*" data-state="([^"]+)"/g)].map((m) => [m[1], m[2]]);
    const idOfRaw = (raw) => ids.get(raw);
    const wiresOn = edges.filter(([, s]) => s !== 'off').map(([id]) => [...wireIds].find(([, v]) => v === id)?.[0]).filter(Boolean);
    assert.deepEqual(sorted(nodes.filter(([, s]) => s === 'on').map(([id]) => id)), sorted(truth.cards.map(idOfRaw)), `step ${k + 1} cards on`);
    const leaving = k === 0 ? [] : one[k - 1].cards.filter((raw) => !truth.present.has(raw));
    assert.deepEqual(sorted(nodes.filter(([, s]) => s === 'ghost').map(([id]) => id)), sorted(leaving.map(idOfRaw)), `step ${k + 1} leaving`);
    assert.deepEqual(sorted(wiresOn), sorted(truth.wires), `step ${k + 1} wires`);
    const bounds = truth.boundaries.filter((raw) => !emptied.includes(raw));
    assert.deepEqual(sorted(groups.filter(([, s]) => s !== 'off').map(([id]) => id)), sorted(bounds.map(idOfRaw)), `step ${k + 1} boundaries`);
  });
  return { spec, one };
}
const dirOf = (file) => dirname(file);

// Versions made from architectures written here: each is a moment with its file.
const V = (id, json, extra = {}) => ({ id, name: extra.name ?? id, json, ...extra });

// ---- Fixtures of the contract ---------------------------------------------------------------------------------------------------
const FIXTURES = {
  arrival: [
    V('v1', arch([part('a'), part('b')], [link('a', 'b')])),
    V('v2', arch([part('a'), part('b'), part('c')], [link('a', 'b'), link('b', 'c')])),
    V('v3', arch([part('a'), part('b'), part('c')], [link('a', 'b'), link('b', 'c')])),
  ],
  retirementAndReturn: [
    V('v1', arch([part('a'), part('b'), part('p')], [link('a', 'b'), link('b', 'p')])),
    V('v2', arch([part('a'), part('b')], [link('a', 'b')])),
    V('v3', arch([part('a'), part('b'), part('p')], [link('a', 'b'), link('b', 'p')])),
  ],
  boundaryLeavesAndReturns: [
    V('v1', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
    V('v2', arch([part('a'), part('b')], [link('a', 'b')])),
    V('v3', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
  ],
  wireEndsWhileCardsStay: [
    V('v1', arch([part('a'), part('b')], [link('a', 'b')])),
    V('v2', arch([part('a'), part('b')], [])),
    V('v3', arch([part('a'), part('b')], [link('a', 'b')])),
  ],
  wireEndsChange: [
    V('v1', arch([part('a'), part('b')], [link('a', 'b')])),
    V('v2', arch([part('a'), part('b'), part('c')], [link('a', 'c')])),
  ],
  reversedWire: [
    V('v1', arch([part('a'), part('b')], [wire('r', 'a', 'b')])),
    V('v2', arch([part('a'), part('b')], [wire('r', 'b', 'a')])),
  ],
  dotAndDash: [
    V('v1', arch([part('a.b'), part('a-b'), part('c')], [link('a.b', 'a-b'), link('a-b', 'c')])),
    V('v2', arch([part('a-b'), part('a.b'), part('c')], [link('a-b', 'a.b'), link('a.b', 'c')])),
  ],
  emptiedBoundary: [
    V('v1', arch([part('sys[a]', 'system', 'Old system'), part('p'), part('q')], [holds('h1', 'sys[a]', ['p']), link('p', 'q')])),
    V('v2', arch([part('new-sys[a]', 'system', 'New system'), part('p'), part('q')], [holds('h2', 'new-sys[a]', ['p']), link('p', 'q')])),
  ],
  nestedEmptiedBoundary: [
    V('v1', arch([part('outer', 'system'), part('inner', 'system'), part('x'), part('q')],
      [holds('h1', 'outer', ['inner']), holds('h2', 'inner', ['x']), link('x', 'q')])),
    V('v2', arch([part('outer2', 'system'), part('x'), part('q')], [holds('h3', 'outer2', ['x']), link('x', 'q')])),
  ],
  containerToCardAndBack: [
    V('v1', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
    V('v2', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('sys', 'b')])),
    V('v3', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
  ],
  containerGainsWire: [
    V('v1', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
    V('v2', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('sys', 'b'), link('a', 'b')])),
  ],
  protoIds: [
    V('v1', arch([part('__proto__'), part('constructor')], [link('__proto__', 'constructor')])),
    V('v2', arch([part('__proto__'), part('constructor'), part('toString')], [link('__proto__', 'constructor'), link('constructor', 'toString')])),
  ],
  mutualContainers: [
    V('v1', arch([part('A', 'system'), part('B'), part('C')], [holds('h1', 'A', ['B']), link('B', 'C')])),
    V('v2', arch([part('A', 'system'), part('B', 'system'), part('C')], [holds('h2', 'B', ['A']), link('B', 'C')])),
  ],
  sameFileTwice: [
    V('v1', arch([part('a'), part('b')], [link('a', 'b')]), { path: 'same.architecture.json' }),
    V('v2', arch([part('a'), part('b')], [link('a', 'b')]), { path: 'same.architecture.json' }),
  ],
};

// The raw ids of boundaries that the warnings of a fixture say are not drawn at all.
const EMPTIED = { emptiedBoundary: ['sys[a]'], nestedEmptiedBoundary: ['outer', 'inner'], mutualContainers: ['A'] };

for (const [name, versions] of Object.entries(FIXTURES)) {
  test(`TASK-197.2 the contract: at each step the page shows the parts of that moment read alone (${name})`, () => {
    const dir = tmp();
    const made = versions.map((v) => {
      const path = v.path ?? `v${versions.indexOf(v) + 1}.architecture.json`;
      if (!v.path || !readFileExists(join(dir, path))) writeFileSync(join(dir, path), JSON.stringify(v.json));
      return { ...v, path, dir };
    });
    const file = join(dir, 'calm.timeline.json');
    writeFileSync(file, JSON.stringify({ name: 'Contract', moments: made.map((v) => ({ 'unique-id': v.id, name: v.name, details: { 'detailed-architecture': v.path } })) }));
    contract(made, file, { emptied: EMPTIED[name] ?? [] });
  });
}
const readFileExists = (p) => { try { readFileSync(p); return true; } catch { return false; } };

// ---- Marks: NEW, CHANGED, GONE and the hidden lists -------------------------------------------------------------------------------------
test('TASK-197.2 a part that arrives is NEW in its step, not in the first; a part that goes is GONE and ghosted in that step only', () => {
  const file = timeline(FIXTURES.retirementAndReturn);
  const s = parseSpec(file);
  const p = s[CALM].ids.get('p');
  assert.equal(s.steps[0].badges?.[p], undefined, 'the first step has no badges');
  assert.deepEqual(s.steps[1].ghost, [p], 'GONE: ghost in step 2');
  assert.equal(s.steps[1].badges[p], 'gone');
  assert.equal(s.steps[2].badges[p], 'new', 'a part that returns is NEW');
  assert.equal(s.nodes.find((n) => n.id === p).from, 4, 'a card not in every step leaves after the last one');
  assert.deepEqual(s.steps[2].appear, [p]);
  assert.equal(s.steps[1].appear, undefined, 'a GONE card is not listed in appear of its ghost step');
});

test('TASK-197.2 a part whose name, type, description or holder changed is CHANGED; a container that becomes a card is not NEW', () => {
  const versions = [
    V('v1', arch([part('a', 'service', 'Alpha'), part('b')], [link('a', 'b')])),
    V('v2', arch([part('a', 'service', 'Alpha two'), part('b')], [link('a', 'b')])),
    V('v3', arch([part('a', 'service', 'Alpha two', 'More'), part('b')], [link('a', 'b')])),
    V('v4', arch([part('a', 'database', 'Alpha two', 'More'), part('b')], [link('a', 'b')])),
  ];
  const s = load(versions);
  const a = s[CALM].ids.get('a');
  assert.equal(s.steps[1].badges[a], 'changed');
  assert.equal(s.steps[2].badges[a], 'changed');
  assert.equal(s.steps[3].badges[a], 'changed');
  const boundary = load([
    V('v1', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
    V('v2', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('sys', 'b')])),
  ]);
  assert.equal(boundary.steps[1].badges?.[boundary[CALM].ids.get('sys')], undefined, 'a container that becomes a card is not NEW or CHANGED');
});

test('TASK-197.2 a boundary a step does not draw is hidden there; a wire is hidden where its version has none', () => {
  const s = load(FIXTURES.boundaryLeavesAndReturns);
  const sys = s[CALM].ids.get('sys');
  assert.deepEqual(s.groups.find((g) => g.id === sys).hidden, [2], 'the boundary is not drawn in the version without it');
  const w = load(FIXTURES.wireEndsWhileCardsStay);
  assert.deepEqual(w.links[0].hidden, [2], 'the wire is hidden in the version without it');
  assert.equal(load(FIXTURES.arrival).links.every((l) => l.hidden === undefined), false, 'a wire that arrives is hidden before it');
});

test('TASK-197.2 the picture draws every part: no large-picture cut, no unused-parts note, and no timeline names a second file', () => {
  const s = load(FIXTURES.arrival);
  assert.equal(s.nodes.length, 3);
  assert.equal(s[CALM].unusedDrawn, false);
  assert.equal(s[CALM].timeline, true);
});

test('TASK-197.2 a boundary that holds no part in its latest moment is not drawn, and a warning says so', () => {
  const s = load(FIXTURES.emptiedBoundary);
  assert.equal(s.groups?.length ?? 0, 1, 'only the new system is drawn');
  const warn = validate(s);
  assert.ok(warn.some((w) => /boundary "Old system" holds no part in its latest moment, so it is not drawn/.test(w.problem)), JSON.stringify(warn));
});

// The warnings that are about the picture's changes: one warning for all parts that moved, one for all renamed, one for all retyped.
const warningsOf = (s, re) => validate(s).filter((w) => re.test(w.problem));
const movers = (names) => [
  V('v1', arch([part('x', 'system', 'X'), part('y', 'system', 'Y'), ...names.map(([id, n]) => part(id, 'service', n)), part('d')],
    [holds('h1', 'x', names.map(([id]) => id)), ...names.map(([id]) => link(id, 'd'))])),
  V('v2', arch([part('x', 'system', 'X'), part('y', 'system', 'Y'), ...names.map(([id, n]) => part(id, 'service', n)), part('d')],
    [holds('h2', 'y', names.map(([id]) => id)), ...names.map(([id]) => link(id, 'd'))])),
];

test('TASK-197.2 all parts that moved get one warning, naming each part and no list of moments', () => {
  const s = load(movers([['a', 'Web GUI'], ['b', 'Trade Feed'], ['c', 'Queue']]));
  const w = warningsOf(s, /moved to another boundary/);
  assert.equal(w.length, 1, JSON.stringify(w));
  assert.equal(w[0].problem, '3 parts moved to another boundary and stand in their latest one from the first step: "Web GUI", "Trade Feed", "Queue"');
  assert.equal(w[0].fix, 'none needed: the picture places each part in its latest boundary');
});

test('TASK-197.2 one part that moved gets the singular wording', () => {
  const w = warningsOf(load(movers([['a', 'Web GUI'], ['b', 'Other']])), /moved to another boundary/);
  assert.equal(w.length, 1);
  assert.match(w[0].problem, /^2 parts moved to another boundary/);
  const one = warningsOf(load(movers([['a', 'Web GUI']])), /moved to another boundary/);
  assert.equal(one[0].problem, '1 part moved to another boundary and stands in its latest one from the first step: "Web GUI"');
});

test('TASK-197.2 a boundary that moves into another boundary is in the moved list', () => {
  const s = load([
    V('v1', arch([part('outer', 'system', 'Outer'), part('inner', 'system', 'Inner'), part('a'), part('b')], [holds('h1', 'inner', ['a']), link('a', 'b')])),
    V('v2', arch([part('outer', 'system', 'Outer'), part('inner', 'system', 'Inner'), part('a'), part('b')], [holds('h1', 'inner', ['a']), holds('h2', 'outer', ['inner']), link('a', 'b')])),
  ]);
  const w = warningsOf(s, /moved to another boundary/);
  assert.equal(w.length, 1, JSON.stringify(w));
  assert.equal(w[0].problem, '1 part moved to another boundary and stands in its latest one from the first step: "Inner"');
});

test('TASK-197.2 renamed parts get one warning with the first and the latest name of each, and the fix says so', () => {
  const s = load([
    V('v1', arch([part('a', 'service', 'Old API'), part('b', 'service', 'Queue'), part('c')], [link('a', 'b'), link('b', 'c')])),
    V('v2', arch([part('a', 'service', 'New API'), part('b', 'service', 'Jobs'), part('c')], [link('a', 'b'), link('b', 'c')])),
  ]);
  const w = warningsOf(s, /latest name/);
  assert.equal(w.length, 1, JSON.stringify(w));
  assert.equal(w[0].problem, '2 parts are shown with their latest name from the first step: "Old API" as "New API", "Queue" as "Jobs"');
  assert.equal(w[0].fix, 'none needed: a card has one name in the picture');
});

test('TASK-197.2 a part whose type changes gets one warning with its latest type, and no CHANGED-only silence', () => {
  const s = load([
    V('v1', arch([part('a', 'service', 'Queue'), part('b')], [link('a', 'b')])),
    V('v2', arch([part('a', 'database', 'Queue'), part('b')], [link('a', 'b')])),
  ]);
  const w = warningsOf(s, /latest type/);
  assert.equal(w.length, 1, JSON.stringify(w));
  assert.equal(w[0].problem, '1 part is shown with its latest type from the first step: "Queue"');
  assert.equal(w[0].fix, 'none needed: a card has one type in the picture');
  assert.equal(s.steps[1].badges[s[CALM].ids.get('a')], 'changed', 'the badge still says CHANGED');
});

test('TASK-197.2 a wire drawn in two directions is drawn in the latest one, with a warning', () => {
  const s = load(FIXTURES.reversedWire);
  assert.equal(s.links.length, 1);
  assert.equal(s.links[0].from, s[CALM].ids.get('b'), 'the latest direction: from b to a');
  const warn = validate(s).map((w) => w.problem);
  assert.ok(warn.some((p) => /is drawn in the direction of its latest moment; moments "v1", "v2" draw it differently/.test(p)), warn.join('\n'));
});

test('TASK-197.2 ids are given out once after the merge: a.b and a-b keep their own ids between versions, whatever their order', () => {
  const s = load(FIXTURES.dotAndDash);
  const ab = s[CALM].ids.get('a.b'), dash = s[CALM].ids.get('a-b');
  assert.notEqual(ab, dash);
  assert.equal(new Set(s.nodes.map((n) => n.id)).size, s.nodes.length, 'diagram ids are unique');
  assert.deepEqual(s.nodes.map((n) => n.id).sort(), [ab, dash, s[CALM].ids.get('c')].sort());
});

test('TASK-197.2 the same file as two moments gives two steps with the same picture and no badge', () => {
  const s = load(FIXTURES.sameFileTwice);
  assert.equal(s.steps.length, 2);
  assert.equal(s.steps[1].badges, undefined);
  assert.equal(s.steps[1].appear, undefined);
  assert.equal(s.nodes.every((n) => n.from === undefined), true, 'every part is in both steps');
});

test('TASK-197.2 __proto__ and constructor as ids and the three-step picture work as ordinary names', () => {
  const s = load(FIXTURES.protoIds);
  assert.ok(s[CALM].ids.get('__proto__'));
  assert.ok(s[CALM].ids.get('constructor'));
  assert.doesNotThrow(() => validate(s));
});

// ---- Captions, title and dates --------------------------------------------------------------------------------------------------
test('TASK-197.2 captions: now, planned, from a date, the description with a full stop, and the name with a full stop when nothing is written', () => {
  const v = (id, extra = {}) => V(id, arch([part('a'), part('b')], [link('a', 'b')]), extra);
  const s = load([v('m1', { name: 'One', validFrom: '2025-09-30', description: 'First' }), v('m2', { name: 'Two', description: 'Second.' }),
    v('m3', { name: 'Three', validFrom: '2026-11-10', description: 'Third' }), v('m4', { name: 'Four', validFrom: '2027-01-01' }),
    v('m5', { name: 'Five' })], { current: 'm3' });
  assert.deepEqual(s.steps.map((x) => x.caption), ['From 2025-09-30. First.', 'Second.', 'Now, since 2026-11-10. Third.', 'Planned, from 2027-01-01.', 'Planned.']);
  assert.equal(s.steps[1].title, 'Two');
  const none = load([v('m1', { name: 'One' }), v('m2', { name: 'Two', validFrom: '2026-02-30' })]);
  assert.deepEqual(none.steps.map((x) => x.caption), ['One.', 'Two.'], 'no current moment: nothing is called now or planned; a date that does not exist is left out');
  assert.match(validate(none).map((w) => w.problem).join('\n'), /valid-from "2026-02-30" is not a real date, so it is left out/);
});

test('TASK-197.2 current-moment names a moment, and a date must exist', () => {
  assert.equal(isRealDate('2026-02-28'), true);
  assert.equal(isRealDate('2026-02-30'), false);
  assert.equal(isRealDate('2030-13-01'), false);
  assert.equal(isRealDate('2026-1-01'), false);
});

test('TASK-197.2 the title is the title, else the timeline name, else the file name as titleOf gives it', () => {
  const v = [V('v1', arch([part('a'), part('b')], [link('a', 'b')])), V('v2', arch([part('a'), part('b')], [link('a', 'b')]))];
  assert.equal(load(v, { title: 'Shop history' }).title, 'Shop history');
  assert.equal(load(v, { name: 'Shop', title: undefined }).title, 'Shop');
  assert.equal(load(v, { name: undefined, extra: {} }).title, 'Timeline');
  assert.equal(load(v, { file: 'calm.timeline.json', name: '' }).title, 'Calm');
});

test('TASK-197.2 the pacing gives each step its tail of five seconds', () => {
  const s = load(FIXTURES.arrival);
  assert.deepEqual(s.pacing, { tail: 5 });
  assert.deepEqual(s.legend, [], 'no legend: the empty list, which the picture does not show');
});

// ---- Texts a timeline can reach: none suggests a second file, a story, a journey, "parts": "used" or a spec the user does not have ----------
test('TASK-197.2 the fixes a timeline can reach are about its moments: a 29-card picture is too large, and says so in its own words', () => {
  const big = (n) => arch(Array.from({ length: n }, (_, i) => part(`p${i}`)), Array.from({ length: n - 1 }, (_, i) => link(`p${i}`, `p${i + 1}`)));
  const s = load([V('v1', big(29)), V('v2', big(29))]);
  assert.equal(s[CALM].unusedDrawn, false);
  const fixes = [...validate(s).map((w) => w.fix), tooLargeFix(s)];
  for (const fix of fixes) {
    assert.doesNotMatch(fix, /second file|stories|story|journey|"parts"|diagram|spec the user|\bsplit\b/i, fix);
  }
  assert.match(tooLargeFix(s), /fewer moments/);
});

// ---- Fix texts that a timeline can reach, and the command line -------------------------------------------------------------------------
test('TASK-197.2 a long caption gives the timeline fix for a moment', () => {
  const s = load([V('v1', arch([part('a'), part('b')], [link('a', 'b')]), { description: 'word '.repeat(60) }), V('v2', arch([part('a'), part('b')], [link('a', 'b')]))]);
  const w = warningsOf(s, /caption is \d+ characters/);
  assert.equal(w.length, 1);
  assert.equal(w[0].fix, 'shorten the description of this moment in the timeline file');
});

test('TASK-197.2 every fix text the timeline table maps is still written by validate.mjs or layout-checks.mjs', () => {
  const sources = ['scripts/validate.mjs', 'scripts/layout-checks.mjs', 'scripts/build.mjs'].map((f) => readFileSync(join(root, f), 'utf8'));
  assert.ok(TIMELINE_FIXES.length >= 6);
  for (const { from, to } of TIMELINE_FIXES) {
    assert.ok(sources.some((src) => src.includes(from)), `the source text "${from}" is no longer written; update TIMELINE_FIXES`);
    assert.ok(to.length > 0 && !/second file|stor(y|ies)|journey|"parts"|diagram/.test(to), to);
  }
});

test('TASK-197.2 the command line names timeline.json where it names architecture.json', () => {
  const bin = join(root, 'bin/arch-storyboard.mjs');
  for (const name of ['validate', 'diff', 'build', 'export', 'verify']) {
    const r = spawnSync(process.execPath, [bin, name, '--help'], { encoding: 'utf8' });
    assert.equal(r.status, 0, `${name}: ${r.stderr}`);
    assert.match(r.stdout + r.stderr, /architecture\.json\|timeline\.json|timeline\.json/, name);
  }
});

// ---- Refusals, with their paths -------------------------------------------------------------------------------------------------------
const refused = (fn, re) => assert.throws(fn, (e) => {
  assert.match(e.message, re);
  assert.match(e.message, /\. Fix: /);
  return true;
});

test('TASK-197.2 a timeline with fewer than two moments is refused at $.moments', () => {
  refused(() => load([V('v1', arch([part('a'), part('b')], [link('a', 'b')]))]), /^Invalid CALM file calm\.timeline\.json at \$\.moments: the timeline has 1 moment, and it needs at least two/);
});

test('TASK-197.2 a moment without detailed-architecture is refused there; a pattern in its place is named as a pattern', () => {
  const file = timeline(FIXTURES.arrival);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  delete json.moments[1].details;
  writeFileSync(file, JSON.stringify(json));
  refused(() => parseSpec(file), /^Invalid CALM file calm\.timeline\.json at \$\.moments\[1\]\.details\.detailed-architecture: is missing/);
  json.moments[1].details = { 'required-pattern': 'v2.pattern.json' };
  writeFileSync(file, JSON.stringify(json));
  refused(() => parseSpec(file), /at \$\.moments\[1\]\.details\.detailed-architecture: is missing, and the moment names a pattern: a pattern is not an architecture/);
});

test('TASK-197.2 a web address, a drive or a path outside the rules is refused at the moment; a file that is missing too', () => {
  for (const bad of ['https://example.test/v1.json', 'C:/v1.json', '/v1.json', 'a\\b.json', '']) {
    const file = timeline(FIXTURES.arrival);
    const json = JSON.parse(readFileSync(file, 'utf8'));
    json.moments[0].details['detailed-architecture'] = bad;
    writeFileSync(file, JSON.stringify(json));
    refused(() => parseSpec(file), /^Invalid CALM file calm\.timeline\.json at \$\.moments\[0\]\.details\.detailed-architecture: /);
  }
  const file = timeline(FIXTURES.arrival);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  json.moments[2].details['detailed-architecture'] = 'gone.json';
  writeFileSync(file, JSON.stringify(json));
  refused(() => parseSpec(file), /^Invalid CALM file calm\.timeline\.json at \$\.moments\[2\]\.details\.detailed-architecture: the file "gone\.json" does not exist next to this file/);
});

test('TASK-197.2 two moments with one unique-id are refused at the second; a blank name too', () => {
  const dup = FIXTURES.arrival.map((v, i) => ({ ...v, id: i === 1 ? 'v1' : v.id }));
  refused(() => load(dup), /^Invalid CALM file calm\.timeline\.json at \$\.moments\[1\]\.unique-id: duplicate unique-id "v1"/);
  const blank = timeline(FIXTURES.arrival);
  const json = JSON.parse(readFileSync(blank, 'utf8'));
  json.moments[0].name = '  ';
  writeFileSync(blank, JSON.stringify(json));
  refused(() => parseSpec(blank), /^Invalid CALM file calm\.timeline\.json at \$\.moments\[0\]\.name: must be a non-empty string/);
});

test('TASK-197.2 current-moment that names no moment is refused, with the closest id', () => {
  refused(() => load(FIXTURES.arrival, { current: 'v9' }), /^Invalid CALM file calm\.timeline\.json at \$\.current-moment: "v9" is not the unique-id of a moment\. Fix: use "v1", the closest unique-id/);
});

test('TASK-197.2 a timeline with no wire in any moment is refused at $.moments', () => {
  refused(() => load([V('v1', arch([part('a')], [])), V('v2', arch([part('a')], []))]), /^Invalid CALM file calm\.timeline\.json at \$\.moments: no relationship connects parts/);
});

test('TASK-197.2 a damaged architecture names its own file, the path in it, and the fix; a flow of it is never read', () => {
  const bad = V('v2', { name: 'x', nodes: [part('a'), part('b')], relationships: [link('a', 'zz')], flows: [{ broken: true }] }, { path: 'broken.architecture.json' });
  refused(() => load([FIXTURES.arrival[0], bad]), /^Invalid CALM file broken\.architecture\.json at \$\.relationships\[0\]\.relationship-type\.connects\.destination\.node: unknown part "zz"/);
  const flowy = V('v2', { name: 'x', nodes: [part('a'), part('b')], relationships: [link('a', 'b')], flows: [{ 'unique-id': 'f', name: 'f', transitions: [{ 'relationship-unique-id': 'nope', 'sequence-number': 1 }] }] });
  assert.doesNotThrow(() => load([FIXTURES.arrival[0], flowy]), 'a broken flow that is never played stops nothing');
});

test('TASK-197.2 a moment that is a timeline, a flow or a pattern is refused by name, with the fix to build the timeline file itself', () => {
  const pointing = V('v2', { 'unique-id': 'x', 'node-type': 'moment', name: 'Other', moments: [] }, { path: 'other.timeline.json' });
  refused(() => load([FIXTURES.arrival[0], pointing]), /^Invalid CALM file calm\.timeline\.json at \$\.moments\[1\]\.details\.detailed-architecture: "other\.timeline\.json" is a CALM timeline, not an architecture/);
});

test('TASK-197.2 a second file that names a timeline is refused, with the fix to build the timeline itself', () => {
  const dir = tmp();
  writeFileSync(join(dir, 'history.timeline.json'), JSON.stringify({ name: 'H', moments: [] }));
  const second = join(dir, 'spec.json');
  writeFileSync(second, JSON.stringify({ version: 1, calm: 'history.timeline.json' }));
  refused(() => parseSpec(second), /^Invalid spec at \$\.calm: "history\.timeline\.json" is a CALM timeline, not an architecture\. Fix: build the timeline file itself/);
});

test('TASK-197.2 an invalid JSON moment is named by its own file; a timeline file that is invalid JSON is the same error as a spec', () => {
  const file = timeline([FIXTURES.arrival[0], V('v2', arch([part('a'), part('b')], [link('a', 'b')]))]);
  writeFileSync(join(dirname(file), 'v2.architecture.json'), '{ not json');
  refused(() => parseSpec(file), /^Invalid CALM file v2\.architecture\.json at \$: the file is not valid JSON/);
  const bad = join(tmp(), 'calm.timeline.json');
  writeFileSync(bad, '{ nope');
  assert.throws(() => parseSpec(bad), /Invalid JSON in .*calm\.timeline\.json: /);
});

// ---- Dates are never read; the same files give the same page -----------------------------------------------------------------------
test('TASK-197.2 today is never read: no date function of the clock is called while a timeline is read', () => {
  const RealDate = Date;
  const trap = () => { throw new Error('the clock was read'); };
  class NoClock extends RealDate {
    constructor(...args) { if (args.length === 0) trap(); super(...args); }
    static now() { return trap(); }
  }
  const file = timeline(FIXTURES.arrival, { current: 'v2' });
  globalThis.Date = NoClock;
  try { parseSpec(file); } finally { globalThis.Date = RealDate; }
});

test('TASK-197.2 the same files give the same spec, byte for byte', () => {
  const file = timeline(FIXTURES.arrival, { current: 'v2' });
  assert.equal(JSON.stringify(parseSpec(file)), JSON.stringify(parseSpec(file)));
});

// ---- Commands, diff and the CLI from another folder ------------------------------------------------------------------------------
test('TASK-197.2 validate, build and diff take the timeline file; a timeline is not a second file, and the command line works from another folder', () => {
  const file = timeline(FIXTURES.retirementAndReturn, { current: 'v2' });
  const v = spawnSync(process.execPath, [join(root, 'scripts/validate.mjs'), file], { encoding: 'utf8', cwd: tmp() });
  assert.equal(v.status, 0, v.stderr);
  assert.match(v.stdout, /^OK .*calm\.timeline\.json \(3 nodes, \d+ links, 3 steps\)/m);
  const out = tmp();
  const b = spawnSync(process.execPath, [build, file, out], { encoding: 'utf8', cwd: tmp() });
  assert.equal(b.status, 0, b.stderr);
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /data-state/);
  const other = timeline(FIXTURES.arrival);
  const d = spawnSync(process.execPath, [join(root, 'scripts/diff.mjs'), file, other], { encoding: 'utf8', cwd: tmp() });
  assert.equal(d.status === 0 || d.status === 1, true, d.stderr);
  assert.doesNotThrow(() => calmKind(JSON.parse(readFileSync(file, 'utf8'))));
});

// ---- The page: GONE is shown and nothing fails --------------------------------------------------------------------------------------------
test('TASK-197.2 the page of a timeline shows GONE in its step and no error on any step', async (t) => {
  if (skip) return t.skip(skip);
  const file = timeline(FIXTURES.retirementAndReturn);
  const out = tmp();
  execFileSync(process.execPath, [build, file, out], { encoding: 'utf8' });
  const browser = await launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const step of [1, 2, 3]) {
      await page.goto(`${url(out)}?step=${step}&paused&t=2`);
      await page.waitForTimeout(80);
      const gone = await page.evaluate(() => [...document.querySelectorAll('.bdg')].some((e) => e.getAttribute('class') === 'bdg gone' && e.getAttribute('opacity') === '1'));
      assert.equal(gone, step === 2, `GONE shown in step ${step} only`);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test('TASK-197.2 readCalm still reads one architecture as before, and its source is the raw view of the file', () => {
  const r = readCalm(arch([part('a'), part('b')], [link('a', 'b')]), 'one.architecture.json');
  assert.equal(r.source.parts.get('a').card, true);
  assert.equal(r.source.wires[0].from, 'a');
});
