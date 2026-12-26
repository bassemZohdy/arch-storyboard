// TASK-197.3: a second file names a CALM timeline in calm and lays its presentation over the timeline's picture. The steps are keyed by
// moment (a title and a caption each), the wires answer to their merged id and to every relationship that draws them, and the marks of
// the picture (appear, ghost, badges, hidden) stay in the CALM files. The main test is the contract: an overlay changes no picture.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CALM, namedPath } from '../scripts/calm.mjs';
import { bakedData, renderStep } from '../scripts/export.mjs';
import { validate } from '../scripts/validate.mjs';
import { unknownFields } from '../scripts/unknown-fields.mjs';
import { test, assert, parseSpec, tmp, part, wire, holds, interacts, arch, link, V, timeline, second, refused, warningsOf } from './helpers-timeline.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = join(root, 'scripts/build.mjs');

// The versions the tests overlay: three moments of two parts and one wire, and a boundary that holds one part.
const THREE = [
  V('v1', arch([part('a'), part('b')], [link('a', 'b')])),
  V('v2', arch([part('a'), part('b'), part('c')], [link('a', 'b'), link('b', 'c')])),
  V('v3', arch([part('a'), part('b'), part('c')], [link('a', 'b'), link('b', 'c')])),
];
const BOUNDARY = [
  V('v1', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
  V('v2', arch([part('a'), part('b')], [link('a', 'b')])),
  V('v3', arch([part('sys', 'system', 'Sys'), part('a'), part('b')], [holds('h1', 'sys', ['a']), link('a', 'b')])),
];

// The step pictures of a file, as the exported page shows them: the data-state of each card, boundary and wire, step by step.
const STATES = [
  [/<g class="node[^"]*" data-id="([^"]+)" data-state="([^"]+)"/g, 'nodes'],
  [/<g class="group[^"]*" data-group="([^"]+)" data-state="([^"]+)"/g, 'groups'],
  [/<g class="edge" data-id="([^"]+)" data-kind="[^"]*" data-state="([^"]+)"/g, 'edges'],
];
function picturesOf(file, steps) {
  const out = tmp();
  execFileSync(process.execPath, [build, file, out], { encoding: 'utf8' });
  const data = bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
  return Array.from({ length: steps }, (_, k) => {
    const svg = renderStep(data, k + 1);
    return Object.fromEntries(STATES.map(([re, name]) => [name, [...svg.matchAll(re)].map((m) => [m[1], m[2]])]));
  });
}

// The spec's marks per step: the parts, wires and boundaries each step shows, and its badges.
const marksOf = (spec) => spec.steps.map((s) => ({ appear: s.appear, ghost: s.ghost, badges: s.badges }));

// The diagram id of a wire between two parts (by their raw ids), as the picture names it.
const wireId = (spec, a, b) => spec[CALM].wireIds.get([a, b].sort().join('\n'));

// ---- A second file with only version and calm -----------------------------------------------------------------------------------------
test('TASK-197.3 a second file with only version and calm is the timeline alone, beside it and in a folder of its own', () => {
  const tl = timeline(THREE, { current: 'v2' });
  const alone = parseSpec(tl);
  const beside = parseSpec(second({ version: 1, calm: 'calm.timeline.json' }, { dir: dirname(tl) }));
  assert.deepStrictEqual(beside, alone);
  assert.deepStrictEqual(beside[CALM].notes, alone[CALM].notes);
  const sub = join(dirname(tl), 'sub');
  mkdirSync(sub);
  const apart = parseSpec(second({ version: 1, calm: '../calm.timeline.json' }, { dir: sub }));
  assert.deepStrictEqual(apart, alone, 'the moments are read from the timeline folder, not from the second file');
});

// ---- The contract: an overlay changes no picture ----------------------------------------------------------------------------------------
test('TASK-197.3 a full overlay keeps every step\'s cards, wires, boundaries and badges as the timeline alone', () => {
  const tl = timeline(BOUNDARY, { current: 'v2', title: 'Shop' });
  const file = second({
    version: 1, calm: 'calm.timeline.json', title: 'Overlaid',
    kinds: { service: { color: '#123456' } }, edgeKinds: { link: { color: '#654321' } },
    nodes: [{ id: 'a', title: 'Alpha', size: [160, 60], kind: 'service', about: 'The first part.' }],
    links: [{ id: 'r-a-b', label: 'calls', kind: 'link' }],
    groups: [{ id: 'sys', title: 'The system' }],
    steps: [{ moment: 'v2', title: 'Second', caption: 'Second caption.' }],
    pacing: { tail: 9 }, legend: [],
  }, { dir: dirname(tl) });
  const alone = parseSpec(tl), lay = parseSpec(file);
  assert.deepStrictEqual(picturesOf(file, 3), picturesOf(tl, 3), 'the exported steps match');
  assert.deepStrictEqual(marksOf(lay), marksOf(alone));
  assert.equal(lay.title, 'Overlaid');
  assert.equal(lay.steps[1].title, 'Second');
  assert.equal(lay.pacing.tail, 9);
  assert.equal(lay.nodes.find((n) => n.id === 'a').title, 'Alpha');
  assert.equal(lay.links.find((l) => l.id === 'r-a-b').label, 'calls');
});

test('TASK-197.3 a label the second file writes is drawn only in the steps that draw its wire', () => {
  const tl = timeline(THREE);
  const file = second({ version: 1, calm: 'calm.timeline.json', links: [{ id: 'r-b-c', label: 'asks' }] }, { dir: dirname(tl) });
  const out = tmp();
  execFileSync(process.execPath, [build, file, out], { encoding: 'utf8' });
  const data = bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
  assert.deepEqual([1, 2, 3].map((k) => renderStep(data, k).includes('>asks<')), [false, true, true]);
});

// ---- Steps keyed by moment ------------------------------------------------------------------------------------------------------------------
test('TASK-197.3 steps land on their moments in any order; a moment not listed keeps its own title and caption', () => {
  const tl = timeline(THREE, { current: 'v2' });
  const file = second({ version: 1, calm: 'calm.timeline.json', steps: [
    { moment: 'v3', title: 'Third', caption: 'Third caption.' }, { moment: 'v1', caption: 'First caption.' },
  ] }, { dir: dirname(tl) });
  const alone = parseSpec(tl);
  const s = parseSpec(file);
  assert.equal(s.steps.length, 3);
  assert.equal(s.steps[0].title, 'v1');
  assert.equal(s.steps[0].caption, 'First caption.');
  assert.equal(s.steps[1].title, alone.steps[1].title);
  assert.equal(s.steps[1].caption, alone.steps[1].caption);
  assert.equal(s.steps[2].title, 'Third');
  assert.equal(s.steps[2].caption, 'Third caption.');
});

test('TASK-197.3 a written caption replaces the whole caption, "Now, since" included', () => {
  const tl = timeline([V('v1', arch([part('a'), part('b')], [link('a', 'b')])), V('v2', arch([part('a'), part('b')], [link('a', 'b')]), { validFrom: '2026-11-10' })], { current: 'v2' });
  assert.equal(parseSpec(tl).steps[1].caption, 'Now, since 2026-11-10.');
  const s = parseSpec(second({ version: 1, calm: 'calm.timeline.json', steps: [{ moment: 'v2', caption: 'Written.' }] }, { dir: dirname(tl) }));
  assert.equal(s.steps[1].caption, 'Written.');
  assert.equal(s.steps[1].title, 'v2');
});

test('TASK-197.3 steps: a moment that is unknown, twice, missing, or has a blank or non-text title or caption is refused', () => {
  const tl = timeline(THREE);
  const at = (steps) => second({ version: 1, calm: 'calm.timeline.json', steps }, { dir: dirname(tl) });
  refused(() => parseSpec(at([{ moment: 'v9', title: 'x' }])), /^Invalid spec at \$\.steps\[0\]\.moment: "v9" is not the unique-id of a moment\. Fix: use "v1", the closest unique-id of a moment/);
  refused(() => parseSpec(at([{ moment: 'v1', title: 'a' }, { moment: 'v1', caption: 'b' }])), /^Invalid spec at \$\.steps\[1\]\.moment: the moment "v1" is written twice/);
  refused(() => parseSpec(at([{ title: 'x' }])), /^Invalid spec at \$\.steps\[0\]\.moment: must be the unique-id of a moment/);
  refused(() => parseSpec(at([{ moment: 'v1', title: '  ' }])), /^Invalid spec at \$\.steps\[0\]\.title: must be text that is not blank/);
  refused(() => parseSpec(at([{ moment: 'v1', caption: 5 }])), /^Invalid spec at \$\.steps\[0\]\.caption: must be text that is not blank/);
  refused(() => parseSpec(at({ moment: 'v1' })), /^Invalid spec at \$\.steps: must be a list/);
  refused(() => parseSpec(at(['v1'])), /^Invalid spec at \$\.steps\[0\]: must be an object/);
});

test('TASK-197.3 a step field the picture owns is refused at its path; any other step key is refused by name', () => {
  const tl = timeline(THREE);
  const cases = [['appear', ['a']], ['ghost', ['a']], ['badges', { a: 'new' }], ['journeys', []], ['chips', []], ['transitions', [1]],
    ['focus', true], ['zoom', 1], ['checkpoints', []]];
  for (const [k, v] of cases) {
    refused(() => parseSpec(second({ version: 1, calm: 'calm.timeline.json', steps: [{ moment: 'v1', [k]: v }] }, { dir: dirname(tl) })),
      new RegExp(`^Invalid spec at \\$\\.steps\\[0\\]\\.${k}: `));
  }
  refused(() => parseSpec(second({ version: 1, calm: 'calm.timeline.json', steps: [{ moment: 'v1', colour: 'red' }] }, { dir: dirname(tl) })),
    /^Invalid spec at \$\.steps\[0\]\.colour: unknown field "colour"/);
});

test('TASK-197.3 nodes, links and groups of a timeline refuse the fields the CALM files own, at their path', () => {
  const tl = timeline(BOUNDARY);
  const at = (extra) => second({ version: 1, calm: 'calm.timeline.json', ...extra }, { dir: dirname(tl) });
  for (const k of ['group', 'ports', 'from', 'ghost', 'newAt', 'badges']) {
    refused(() => parseSpec(at({ nodes: [{ id: 'a', [k]: 1 }] })), new RegExp(`^Invalid spec at \\$\\.nodes\\[0\\]\\.${k}: `));
  }
  for (const k of ['from', 'to', 'from_step', 'ghost', 'hidden']) {
    refused(() => parseSpec(at({ links: [{ id: 'r-a-b', [k]: 1 }] })), new RegExp(`^Invalid spec at \\$\\.links\\[0\\]\\.${k}: `));
  }
  for (const k of ['parent', 'from', 'hidden', 'closed']) {
    refused(() => parseSpec(at({ groups: [{ id: 'sys', [k]: 1 }] })), new RegExp(`^Invalid spec at \\$\\.groups\\[0\\]\\.${k}: `));
  }
});

test('TASK-197.3 top-level fields a timeline does not draw are refused at their path; diagram layered is kept', () => {
  const tl = timeline(THREE);
  const at = (extra) => second({ version: 1, calm: 'calm.timeline.json', ...extra }, { dir: dirname(tl) });
  refused(() => parseSpec(at({ badgeRules: [] })), /^Invalid spec at \$\.badgeRules: /);
  refused(() => parseSpec(at({ stories: [{ id: 'x', title: 'X', steps: [{ title: 's', caption: 'c' }] }] })), /^Invalid spec at \$\.stories: /);
  refused(() => parseSpec(at({ flows: ['f.json'] })), /^Invalid spec at \$\.flows: /);
  refused(() => parseSpec(at({ parts: 'all' })), /^Invalid spec at \$\.parts: /);
  refused(() => parseSpec(at({ traffic: {} })), /^Invalid spec at \$\.traffic: /);
  refused(() => parseSpec(at({ diagram: 'sequence' })), /^Invalid spec at \$\.diagram: /);
  assert.equal(parseSpec(at({ diagram: 'layered' })).title, 'Timeline');
});

// ---- Wire names ---------------------------------------------------------------------------------------------------------------------------------
// v1 draws a-b (two relationships, r-a-b and x-ab), b-c and a-d (w.9); v2 draws a-b, b-d (relationship r-bc, now with other ends), c-d
// (late, new) and a-c and a-d (i1, an interacts with two nodes). The merged id of b-c is r-bc, and v2's relationship r-bc draws b-d.
const WIRES = [
  V('v1', arch([part('a'), part('b'), part('c'), part('d')], [link('a', 'b'), wire('x-ab', 'a', 'b'), wire('r-bc', 'b', 'c'), wire('w.9', 'a', 'd')])),
  V('v2', arch([part('a'), part('b'), part('c'), part('d')], [link('a', 'b'), wire('r-bc', 'b', 'd'), wire('late', 'c', 'd'), interacts('i1', 'a', ['c', 'd'])])),
];

test('TASK-197.3 a wire answers to its merged id, and to a second relationship on its ends', () => {
  const tl = timeline(WIRES);
  const labelled = (links) => parseSpec(second({ version: 1, calm: 'calm.timeline.json', links }, { dir: dirname(tl) }));
  const s = labelled([{ id: 'r-a-b', label: 'merged' }]);
  assert.equal(s.links.find((l) => l.id === wireId(s, 'a', 'b')).label, 'merged');
  const t = labelled([{ id: 'x-ab', label: 'second' }]);
  assert.equal(t.links.find((l) => l.id === wireId(t, 'a', 'b')).label, 'second');
});

test('TASK-197.3 a safeName form and a raw dotted id name the same wire', () => {
  const tl = timeline(WIRES);
  const named = (id) => parseSpec(second({ version: 1, calm: 'calm.timeline.json', links: [{ id, label: 'D' }] }, { dir: dirname(tl) }));
  for (const id of ['w.9', 'w-9']) {
    const s = named(id);
    assert.equal(s.links.find((l) => l.id === wireId(s, 'a', 'd')).label, 'D', id);
  }
});

test('TASK-197.3 a merged id that another version uses for another wire names both wires', () => {
  const tl = timeline(WIRES);
  const s = parseSpec(second({ version: 1, calm: 'calm.timeline.json', links: [{ id: 'r-bc', label: 'both' }] }, { dir: dirname(tl) }));
  assert.equal(s.links.find((l) => l.id === wireId(s, 'b', 'c')).label, 'both', 'the merged id of b-c');
  assert.equal(s.links.find((l) => l.id === wireId(s, 'b', 'd')).label, 'both', 'the relationship r-bc of v2, drawn as b-d');
});

test('TASK-197.3 a relationship whose ends differ between versions, a later relationship and an interacts with two nodes all name their wires', () => {
  const tl = timeline(WIRES);
  const named = (id) => parseSpec(second({ version: 1, calm: 'calm.timeline.json', links: [{ id, label: 'L' }] }, { dir: dirname(tl) }));
  const late = named('late');
  assert.equal(late.links.find((l) => l.id === wireId(late, 'c', 'd')).label, 'L');
  const i1 = named('i1');
  assert.equal(i1.links.find((l) => l.id === wireId(i1, 'a', 'c')).label, 'L', 'a-c');
  assert.equal(i1.links.find((l) => l.id === wireId(i1, 'a', 'd')).label, 'L', 'a-d, which i1 draws in v2');
});

test('TASK-197.3 a per-version id that is no name of the picture is refused as an unknown wire, with the closest one', () => {
  const tl = timeline(WIRES);
  refused(() => parseSpec(second({ version: 1, calm: 'calm.timeline.json', links: [{ id: 'i1-d', label: 'x' }] }, { dir: dirname(tl) })),
    /^Invalid spec at \$\.links\[0\]\.id: unknown wire "i1-d"; the timeline has no wire or relationship with this id\. Fix: use "i1"/);
});

test('TASK-197.3 two entries that name one wire are refused at the second', () => {
  const tl = timeline(WIRES);
  refused(() => parseSpec(second({ version: 1, calm: 'calm.timeline.json', links: [{ id: 'r-a-b', label: 'x' }, { id: 'x-ab', label: 'y' }] }, { dir: dirname(tl) })),
    /^Invalid spec at \$\.links\[1\]\.id: the wire "r-a-b" is written twice/);
});

// ---- Renamed parts: the warning leaves out the parts the second file titles ------------------------------------------------------
const RENAMED = [
  V('v1', arch([part('a', 'service', 'Old A'), part('b', 'service', 'b')], [link('a', 'b')])),
  V('v2', arch([part('a', 'service', 'New A'), part('b', 'service', 'New B')], [link('a', 'b')])),
];

test('TASK-197.3 the renamed-parts warning leaves out a part whose title the second file writes', () => {
  const tl = timeline(RENAMED);
  const renamed = (nodes) => warningsOf(parseSpec(second({ version: 1, calm: 'calm.timeline.json', ...(nodes ? { nodes } : {}) }, { dir: dirname(tl) })), /shown with (their|its) latest name/);
  assert.equal(renamed(undefined)[0].problem, '2 parts are shown with their latest name from the first step: "Old A" as "New A", "b" as "New B"');
  const one = renamed([{ id: 'a', title: 'Alpha' }]);
  assert.equal(one.length, 1);
  assert.equal(one[0].problem, '1 part is shown with its latest name from the first step: "b" as "New B"');
  assert.deepEqual(renamed([{ id: 'a', title: 'Alpha' }, { id: 'b', title: 'Beta' }]), []);
});

// ---- Pacing, legend and the page settings --------------------------------------------------------------------------------------------------------
test('TASK-197.3 pacing is merged over the five seconds of a step; a pacing that is not an object reaches validate', () => {
  const tl = timeline(THREE);
  const file = (pacing) => second({ version: 1, calm: 'calm.timeline.json', pacing }, { dir: dirname(tl) });
  assert.deepEqual(parseSpec(file({ tail: 9 })).pacing, { tail: 9 });
  assert.deepEqual(parseSpec(file({ speed: 2 })).pacing, { tail: 5, speed: 2 });
  assert.deepEqual(parseSpec(file(undefined)).pacing, { tail: 5 });
  assert.throws(() => validate(parseSpec(file('fast'))), /Invalid spec at \$\.pacing: must be an object/);
});

test('TASK-197.3 legend and page settings pass through; a timeline without legend has none', () => {
  const tl = timeline(THREE);
  const s = parseSpec(second({ version: 1, calm: 'calm.timeline.json', lang: 'en', features: ['voice'], legend: [] }, { dir: dirname(tl) }));
  assert.deepEqual(s.legend, []);
  assert.equal(s.lang, 'en');
  assert.deepEqual(s.features, ['voice']);
  assert.deepEqual(parseSpec(second({ version: 1, calm: 'calm.timeline.json', legend: [{ kind: 'request', label: 'Ask' }] }, { dir: dirname(tl) })).legend,
    [{ kind: 'request', label: 'Ask' }]);
});

// ---- Error paths: the timeline's own messages, the second file's, and the paths of the made picture ------------------------------------------
test('TASK-197.3 an error about the timeline keeps its path as calm writes it, and the moments are read from its folder', () => {
  const tl = timeline(THREE);
  const json = JSON.parse(readFileSync(tl, 'utf8'));
  delete json.moments[1].details;
  writeFileSync(tl, JSON.stringify(json));
  const file = second({ version: 1, calm: 'calm.timeline.json' }, { dir: dirname(tl) });
  refused(() => parseSpec(file), /^Invalid CALM file calm\.timeline\.json at \$\.moments\[1\]\.details\.detailed-architecture: is missing/);
});

test('TASK-197.3 a second file that names a timeline with a missing file, a bad path or a bad flows gives the same error as before', () => {
  const dir = tmp();
  refused(() => parseSpec(second({ version: 1, calm: 'nope.timeline.json' }, { dir })), /^Invalid spec at \$\.calm: the file "nope\.timeline\.json" does not exist next to this file/);
  refused(() => parseSpec(second({ version: 1, calm: '/abs.timeline.json' }, { dir })), /^Invalid spec at \$\.calm: "\/abs\.timeline\.json" starts with \//);
  refused(() => parseSpec(second({ version: 1, calm: 'missing.architecture.json', flows: [] }, { dir })), /^Invalid spec at \$\.flows: lists no flow file/);
});

test('TASK-197.3 a moment that names a timeline is refused with the fix that a timeline is the input or the calm of a second file', () => {
  const pointing = V('v2', { 'unique-id': 'x', 'node-type': 'moment', name: 'Other', moments: [] }, { path: 'other.timeline.json' });
  const file = timeline([V('v1', arch([part('a'), part('b')], [link('a', 'b')])), pointing]);
  assert.throws(() => parseSpec(file), (e) => {
    assert.match(e.message, /^Invalid CALM file calm\.timeline\.json at \$\.moments\[1\]\.details\.detailed-architecture: "other\.timeline\.json" is a CALM timeline, not an architecture\. Fix: /);
    assert.match(e.message, /a timeline can only be the input itself or the calm of a second file/);
    return true;
  });
});

test('TASK-197.3 validate names a step by its moment, in its warnings and in namedPath', () => {
  const tl = timeline(THREE);
  const file = second({ version: 1, calm: 'calm.timeline.json', steps: [{ moment: 'v3', caption: 'word '.repeat(60) }] }, { dir: dirname(tl) });
  const spec = parseSpec(file);
  const w = warningsOf(spec, /caption is \d+ characters/);
  assert.equal(w.length, 1);
  assert.equal(w[0].path, '$.steps["v3"].caption');
  assert.match(w[0].fix, /^shorten the caption of this moment in the second file/);
  assert.equal(namedPath(spec, '$.steps[1].title'), '$.steps["v2"].title');
  assert.equal(namedPath(parseSpec(tl), '$.steps[2].caption'), '$.steps["v3"].caption');
  const plain = { version: 1, title: 'Plain', steps: [{ title: 'S', caption: 'c' }] };
  assert.equal(namedPath(plain, '$.steps[0].title'), '$.steps[0].title', 'a spec that is not a timeline keeps its index');
});

test('TASK-197.3 the moment key is a step field of the second file only over a timeline; elsewhere it has no effect and is warned about', () => {
  const tl = timeline(THREE);
  const overlay = parseSpec(second({ version: 1, calm: 'calm.timeline.json', steps: [{ moment: 'v1', title: 'First' }] }, { dir: dirname(tl) }));
  assert.deepEqual(unknownFields(overlay).filter((w) => /moment/.test(w.problem)), []);
  const plain = { version: 1, title: 'Plain', steps: [{ title: 'S', caption: 'c', moment: 'v1' }] };
  const w = unknownFields(plain);
  assert.equal(w.length, 1);
  assert.equal(w[0].path, '$.steps[0].moment');
  assert.equal(w[0].problem, '"moment" has no effect without a CALM timeline');
  const archDir = tmp();
  writeArch(archDir);
  const archSecond = second({ version: 1, calm: 'arch.architecture.json', steps: [{ title: 'S', caption: 'c', moment: 'v1' }] }, { dir: archDir });
  assert.ok(unknownFields(parseSpec(archSecond)).some((x) => x.path === '$.steps[0].moment'), 'an architecture second file warns too');
  const stories = { version: 1, title: 'S', stories: [{ id: 'a', title: 'A', steps: [{ title: 'S', caption: 'c', moment: 'v1' }] }] };
  assert.ok(unknownFields(stories).some((x) => x.path === '$.stories[0].steps[0].moment'));
});

// ---- Ids that are ordinary names, and the command line from another folder ---------------------------------------------------------------------
test('TASK-197.3 __proto__ as a moment id is an ordinary moment, and constructor, which is not one, is refused', () => {
  const tl = timeline([V('__proto__', arch([part('a'), part('b')], [link('a', 'b')])), V('v2', arch([part('a'), part('b')], [link('a', 'b')]))]);
  const s = parseSpec(second({ version: 1, calm: 'calm.timeline.json', steps: [{ moment: '__proto__', title: 'Start' }] }, { dir: dirname(tl) }));
  assert.equal(s.steps[0].title, 'Start');
  assert.equal(s.steps[1].title, 'v2');
  refused(() => parseSpec(second({ version: 1, calm: 'calm.timeline.json', steps: [{ moment: 'constructor' }] }, { dir: dirname(tl) })),
    /^Invalid spec at \$\.steps\[0\]\.moment: "constructor" is not the unique-id of a moment/);
});

test('TASK-197.3 validate, build, export and diff take a second file over a timeline from another folder', () => {
  const tl = timeline(THREE, { current: 'v2' });
  const sub = join(dirname(tl), 'sub');
  mkdirSync(sub);
  const file = second({ version: 1, calm: '../calm.timeline.json', title: 'Overlaid', steps: [{ moment: 'v3', title: 'Third' }] }, { dir: sub });
  const cwd = tmp();
  const v = spawnSync(process.execPath, [join(root, 'scripts/validate.mjs'), file], { encoding: 'utf8', cwd });
  assert.equal(v.status, 0, v.stderr);
  assert.match(v.stdout, /^OK .*spec\.json \(3 nodes, \d+ links, 3 steps\)/m);
  const out = tmp();
  const b = spawnSync(process.execPath, [build, file, out], { encoding: 'utf8', cwd });
  assert.equal(b.status, 0, b.stderr);
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /Third/);
  const d = spawnSync(process.execPath, [join(root, 'scripts/diff.mjs'), file, tl], { encoding: 'utf8', cwd });
  assert.equal(d.status === 0 || d.status === 1, true, d.stderr);
  const pictures = tmp();
  const e = spawnSync(process.execPath, [join(root, 'bin/arch-storyboard.mjs'), 'export', file, pictures], { encoding: 'utf8', cwd });
  assert.equal(e.status, 0, e.stderr);
  assert.equal(readdirSync(pictures, { recursive: true }).filter((f) => String(f).endsWith('.svg')).length, 3, 'one picture for each moment');
});

// Writes a small architecture beside a folder, for the second file that names an architecture.
function writeArch(dir) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'arch.architecture.json'), JSON.stringify(arch([part('a'), part('b')], [link('a', 'b')])));
}
