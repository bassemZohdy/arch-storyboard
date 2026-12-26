// TASK-186.3: a second file lays its own spec over a CALM architecture. The second file names the CALM file in its calm field; this
// module reads that file, checks what the second file writes and passes it to assemble (calm-spec.mjs). What is laid over is
// presentation only: the boundary of a part, the ends of a wire and the nesting of boundaries stay in the CALM file.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { calmKind, readCalm, OTHER_DOCUMENTS, safeName } from './calm.mjs';
import { assemble, flowStory, stepsOfFlow, journeysOf, messageJourneysOf, captionOf, titleOf2, fail, ok, obj, text } from './calm-spec.mjs';
import { sequenceSpec } from './calm-sequence.mjs';
import { closest } from './unknown-fields.mjs';

// The fields a second file may not write: they say what the architecture is, and they stay in the CALM file.
const REFUSED = {
  nodes: { group: ['the boundary a part is in comes from the CALM file', 'remove it, and change composed-of or deployed-in in the CALM file to move the part'],
    ports: ['the connection points of a part come from the wires of the CALM file', 'remove it; the wires are drawn from the relationships of the CALM file'] },
  links: { from: ['the ends of a wire come from the CALM file', 'remove it; the ends come from the relationship in the CALM file'],
    to: ['the ends of a wire come from the CALM file', 'remove it; the ends come from the relationship in the CALM file'] },
  groups: { parent: ['the nesting of boundaries comes from the CALM file', 'remove it, and change composed-of or deployed-in in the CALM file'] },
};
// Keys a second file writes for itself; every other key is presentation and is copied to the spec as written.
export const OWN = new Set(['calm', 'flows', 'parts', 'diagram', 'nodes', 'links', 'groups', 'kinds', 'edgeKinds', 'traffic', 'legend', 'stories', 'steps', 'title']);

// The problem with a path a CALM document names (not blank, not an address or a drive, not absolute, no backslash): [problem, fix], or null.
export function pathProblem(value, what = 'the path of a CALM architecture file', example = 'shop.architecture.json') {
  if (!text(value)) return [`must be a non-blank text: ${what}`, `write the file name, such as "${example}", or a path from this file's folder`];
  if (String(value).includes(':')) return [`"${value}" is an address or a drive, not a path in this folder`, `write a path inside this folder, such as "${example}" or "../shared/${example}"`];
  if (String(value).includes('\\')) return [`"${value}" has a backslash`, `write the path with / between folders, such as "shared/${example}"`];
  if (String(value).startsWith('/')) return [`"${value}" starts with /, which is not a path in this folder`, `write a path from this file's folder, such as "${example}"`];
  return null;
}

// The path of the CALM file, from the folder of the second file (pathProblem's rules). report(path, problem, fix) throws: fail by default.
export function calmPath(value, at = '$.calm', what = 'the path of a CALM architecture file', example = 'shop.architecture.json', report = fail) {
  const bad = pathProblem(value, what, example);
  if (bad) report(at, ...bad);
  return value;
}

// A file a CALM document names (the architecture, a flow file or a timeline's moment), as JSON. at: its place in the document; what: its
// kind, for the messages; report: how a missing or unreadable file is refused (fail by default). Its content is never printed.
export function readFileAt(name, full, at, what, report = fail) {
  if (!(existsSync(full) && statSync(full).isFile())) report(at, `the file "${name}" does not exist next to this file`, `write the path of an existing ${what}, from this file's folder`);
  let raw;
  try { raw = readFileSync(full, 'utf8'); } catch { report(at, `"${name}" cannot be read`, 'check the file, then write its path again'); }
  try { return JSON.parse(raw.replace(/^\uFEFF/, '')); } catch { throw new Error(`Invalid CALM file ${name} at $: the file is not valid JSON. Fix: make the file valid JSON, as its author wrote it`); }
}

// The CALM architecture the second file's calm names, with the flow files it lists (each { json, file }) read beside it. A timeline's moment
// is read the same way with report (its own path and messages) and withFlows false: its flows are not played, so they are not read.
export function readArch(calm, full, flowFiles, { at = '$.calm', report = fail, withFlows = true } = {}) {
  const json = readFileAt(calm, full, at, 'CALM architecture file', report);
  const kind = calmKind(json);
  if (kind !== 'architecture') report(at, `"${calm}" is ${kind ? `${OTHER_DOCUMENTS[kind]}, not an architecture` : 'not a CALM architecture'}`,
    kind === 'timeline' ? 'give the moment a CALM architecture: a timeline can only be the input itself or the calm of a second file'
      : 'name the CALM architecture file, the one with nodes and relationships');
  const { flows, ...rest } = json;
  return readCalm(withFlows ? json : rest, calm, flowFiles);
}

// The parsed CALM file a second file names, or null when its path is not valid, the file is missing or it is not JSON: the reader that
// follows names each of those, so this never throws. read-spec.mjs picks the reader of a timeline with it (TASK-197.3).
export function peekCalm(second, folder) {
  if (pathProblem(second.calm)) return null;
  const full = resolve(folder, second.calm);
  try { return existsSync(full) && statSync(full).isFile() ? JSON.parse(readFileSync(full, 'utf8').replace(/^\uFEFF/, '')) : null; } catch { return null; }
}

// One flow file the second file lists: a CALM flow (not an architecture, which goes into calm), read at its place under flows.
function readFlowFile(name, full, at) {
  const json = readFileAt(name, full, at, 'CALM flow file');
  const kind = calmKind(json);
  ok(kind === 'flow', at, kind === 'architecture' ? `"${name}" is a CALM architecture, not a flow`
    : `"${name}" is ${kind ? OTHER_DOCUMENTS[kind] : 'not a CALM flow'}`,
  kind === 'architecture' ? 'write it as calm in the second file, and list only flow files under flows' : 'name a CALM flow file, the one with transitions');
  return { json, file: name };
}

// The flow files the second file lists under flows, in the order written. A path is checked like calm; the same file listed twice
// (compared by its resolved path) is refused.
function readFlowFiles(list, folder) {
  if (list === undefined) return [];
  ok(Array.isArray(list), '$.flows', 'must be a list of paths of CALM flow files', 'write it as a JSON array of paths, such as ["place-an-order.flow.json"]');
  ok(list.length > 0, '$.flows', 'lists no flow file', 'list the flow files, or leave flows out');
  const seen = new Set();
  return list.map((value, i) => {
    const at = `$.flows[${i}]`;
    calmPath(value, at, 'the path of a CALM flow file', 'place-an-order.flow.json');
    const full = resolve(folder, value);
    ok(!seen.has(full), at, `"${value}" is listed twice`, 'list each flow file once');
    seen.add(full);
    return readFlowFile(value, full, at);
  });
}

// A list of entries, or none when the key is left out. Each entry is checked by its own reader.
export const listOf = (v, path) => {
  if (v === undefined) return [];
  ok(Array.isArray(v), path, 'must be a list', 'write it as a JSON array');
  return v;
};

// Kind names (kinds, edgeKinds, traffic, and the kind of a node or link) follow the id rule: ai:agent is ai-agent.
const kindsOf = (v, path) => {
  ok(v === undefined || obj(v), path, 'must be an object', 'map each kind name to its settings');
  const out = new Map();
  for (const [k, entry] of Object.entries(v ?? {})) {
    ok(obj(entry), `${path}.${k}`, 'must be an object', 'give the kind its settings, such as a color');
    const name = safeName(k);
    out.set(name, { ...(out.get(name) ?? {}), ...entry });
  }
  return Object.fromEntries(out);
};

// Entries of nodes, links and groups: each one is laid over the entry with its id, field by field. Structure is refused, and an unknown
// id names the closest one. A wire answers to any name in arch.aliases (its merged id and the relationships that draw it, TASK-197.3).
// words: where the architecture is named in a message, add and addIt say where a missing part goes, table is what the reader refuses.
const ARCH_WORDS = { table: REFUSED, where: 'the CALM file', add: 'the CALM file', addIt: 'it' };
export function overlaysOf(second, arch, words = ARCH_WORDS) {
  const { table, where, add, addIt } = words;
  const cardIds = new Set(arch.cards.map((c) => c.id)), boundaryIds = new Set(arch.boundaries.map((b) => b.id));
  const seen = new Set();
  const refuse = (e, p, fields) => { for (const k of Object.keys(fields)) if (Object.hasOwn(e, k)) fail(`${p}.${k}`, fields[k][0], fields[k][1]); };
  const nodes = listOf(second.nodes, '$.nodes').map((e, i) => {
    const p = `$.nodes[${i}]`;
    ok(obj(e), p, 'must be an object', 'write { "id": "...", ... } with the id of a part');
    ok(text(e.id), `${p}.id`, `must be the id of a part of ${where}`, 'name a part by its id');
    refuse(e, p, table.nodes);
    ok(!seen.has(`n:${e.id}`), `${p}.id`, `"${e.id}" is written twice`, 'keep one entry for each part');
    seen.add(`n:${e.id}`);
    if (!cardIds.has(e.id)) {
      ok(!boundaryIds.has(e.id), `${p}.id`, `"${e.id}" is a boundary, not a part`, 'write it under groups');
      const near = closest(e.id, [...cardIds]);
      fail(`${p}.id`, `unknown part "${e.id}"; ${where} has no part with this id`,
        near ? `use "${near}", the closest id, or add the part to ${add}` : `use an id of a part from ${where}, or add the part to ${addIt}`);
    }
    const { id, ...rest } = e;
    if (rest.kind !== undefined) rest.kind = typeof rest.kind === 'string' ? safeName(rest.kind) : rest.kind;
    return { id, rest };
  });
  const links = listOf(second.links, '$.links').flatMap((e, i) => {
    const p = `$.links[${i}]`;
    ok(obj(e), p, 'must be an object', 'write { "id": "...", ... } with the id of a wire');
    ok(text(e.id), `${p}.id`, `must be the id of a wire or a relationship of ${where}`, 'name a wire by its id');
    refuse(e, p, table.links);
    if (!arch.aliases.has(e.id)) {
      const near = closest(e.id, [...arch.aliases.keys()]);
      fail(`${p}.id`, `unknown wire "${e.id}"; ${where} has no wire or relationship with this id`,
        near ? `use "${near}", the closest id, or add the relationship to ${add}` : `use the id of a wire or relationship of ${where}`);
    }
    const { id, ...rest } = e;
    if (rest.kind !== undefined) rest.kind = typeof rest.kind === 'string' ? safeName(rest.kind) : rest.kind;
    const wires = arch.aliases.get(id);
    for (const w of wires) { ok(!seen.has(`l:${w}`), `${p}.id`, `the wire "${w}" is written twice`, 'keep one entry for each wire'); seen.add(`l:${w}`); }
    return wires.map((w) => ({ id: w, rest }));
  });
  const groups = listOf(second.groups, '$.groups').map((e, i) => {
    const p = `$.groups[${i}]`;
    ok(obj(e), p, 'must be an object', 'write { "id": "...", ... } with the id of a boundary');
    ok(text(e.id), `${p}.id`, `must be the id of a boundary of ${where}`, 'name a boundary by its id');
    refuse(e, p, table.groups);
    if (!boundaryIds.has(e.id)) {
      const near = closest(e.id, [...boundaryIds]);
      fail(`${p}.id`, `unknown boundary "${e.id}"; ${where} has no boundary with this id`,
        near ? `use "${near}", the closest id of a boundary` : 'use the id of a part that holds other parts (composed-of or deployed-in)');
    }
    const { id, ...rest } = e;
    return { id, rest };
  });
  return { nodes, links, groups, kinds: kindsOf(second.kinds, '$.kinds'), edgeKinds: kindsOf(second.edgeKinds, '$.edgeKinds'), traffic: kindsOf(second.traffic, '$.traffic') };
}

// The steps a transitions list makes: every number is a run of the flow's transitions, equal numbers next to each other share a run,
// and the runs play in the order written. Each step takes its moves; its title and caption fall back to the cards and descriptions.
function runsFor(numbers, flow, path) {
  const have = [...new Set(flow.transitions.map((t) => t.n))].sort((a, b) => a - b);
  const runs = [], seen = new Set();
  numbers.forEach((n, k) => {
    const q = `${path}[${k}]`;
    ok(Number.isSafeInteger(n), q, 'must be a sequence number of the flow', `use one of ${have.join(', ')}`);
    const run = flow.transitions.filter((t) => t.n === n);
    ok(run.length > 0, q, `the flow has no transition ${n}`, `use one of ${have.join(', ')}`);
    if (runs.length && runs[runs.length - 1][0].n === n) return;
    ok(!seen.has(n), q, `transition ${n} is listed again, not next to itself`, 'list each number once, or repeat it next to itself');
    seen.add(n);
    runs.push(run);
  });
  return runs;
}

// The steps of a list. A step with transitions is built from the flow; any other step is kept as written. `used` collects the numbers.
function stepsFrom(list, path, flow, ctx, used) {
  return list.map((raw, j) => {
    const p = `${path}[${j}]`;
    ok(obj(raw), p, 'must be an object', 'write a step object with title, caption and journeys, or with transitions');
    if (raw.transitions === undefined) return raw;
    ok(flow !== null, `${p}.transitions`, ctx.noFlow, ctx.noFlowFix);
    ok(raw.journeys === undefined, `${p}.transitions`, 'transitions and journeys are both written in one step', 'keep one of them: transitions take the moves of the flow, journeys write them out');
    ok(Array.isArray(raw.transitions) && raw.transitions.length > 0, `${p}.transitions`, 'must be a non-empty list of sequence numbers', 'list the sequence numbers of the flow, such as [1, 2]');
    const runs = runsFor(raw.transitions, flow, `${p}.transitions`);
    const all = runs.flat();
    all.forEach((t) => used.add(t.n));
    const moves = all.flatMap((t) => t.moves);
    const title = moves.length ? `${ctx.names.get(moves[0].from) ?? moves[0].from} → ${ctx.names.get(moves[moves.length - 1].to) ?? moves[moves.length - 1].to}` : titleOf2([], all, ctx.names);
    const { transitions, ...own } = raw;
    return { title, caption: captionOf(all, title), journeys: (ctx.journeys ?? journeysOf)(runs), focus: true, ...own };
  });
}

// The numbers of a flow that no step names get a note: the warning is about the second file, so it names its story by index.
function leftOver(flow, used, path, notes) {
  const left = [...new Set(flow.transitions.map((t) => t.n))].filter((n) => !used.has(n)).sort((a, b) => a - b);
  if (left.length) notes.push({ path, problem: `transition${left.length > 1 ? 's' : ''} ${left.join(', ')} of "${flow.name}" ${left.length > 1 ? 'are' : 'is'} in no step of this story`,
    fix: 'name them in a step\'s transitions, or leave them out of this story' });
}

// One story of the second file: a flow (by its id, with its own title, about and steps) or a story of its own (title and steps).
function storyFrom(e, i, flowById, names, notes) {
  const p = `$.stories[${i}]`;
  ok(obj(e), p, 'must be an object', 'write { "id": "...", "title": "...", "steps": [...] }, or only { "id": "..." } for a flow');
  ok(text(e.id), `${p}.id`, 'must be the id of a flow, or a new id for a story of its own', 'name a flow, such as "place-an-order", or give the story an id of its own');
  const { id, steps: own, ...rest } = e;
  const flow = flowById.get(id);
  // An id close to a flow's id is most likely that flow, mistyped: the messages of a story of its own name it.
  const near = flow ? null : closest(id, [...flowById.keys()]);
  const hint = near ? ` ("${id}" is close to the flow "${near}")` : '';
  if (flow) {
    const used = new Set();
    const steps = own === undefined ? stepsOfFlow(flow, names)
      : stepsFrom(listOf(own, `${p}.steps`), `${p}.steps`, flow, { names, noFlow: '', noFlowFix: '' }, used);
    if (own !== undefined) leftOver(flow, used, p, notes);
    return { id, title: flow.name, ...(flow.about ? { about: flow.about } : {}), ...rest, steps };
  }
  const fix = near ? `write the id as "${near}" to play that flow, or give this story a title` : 'name the story in a few words, or give the id of a flow';
  ok(text(rest.title), `${p}.title`, `a story of its own needs a title${hint}`, fix);
  ok(Array.isArray(own) && own.length > 0, `${p}.steps`, `a story of its own needs steps${hint}`, near ? `write the id as "${near}" to play that flow, or write its steps` : 'write its steps, or give the id of a flow to play that flow');
  const steps = stepsFrom(own, `${p}.steps`, null, {
    names, noFlow: `a story of its own names no flow, so it has no transitions to take${hint}`,
    noFlowFix: near ? `write journeys in the step, or write the id as "${near}" to play that flow` : 'write journeys in the step, or use the id of a flow as the story id',
  }, new Set());
  return { id, ...rest, steps };
}

// The steps and stories the second file gives, or the flows of the CALM file: all of them, or one as plain steps with focus.
// A story of the second file that is played as plain steps keeps no title, about or group: say so for the ones written.
function unshownNote(e, notes, keys = ['title', 'about', 'group'], fix = 'write the title at the top of this file, or add a second story') {
  const written = keys.filter((k) => obj(e) && Object.hasOwn(e, k));
  if (!written.length) return;
  const list = written.length === 1 ? written[0] : `${written.slice(0, -1).join(', ')} and ${written[written.length - 1]}`;
  notes.push({ path: '$.stories[0]', problem: `one story is played as the steps of the diagram, so its ${list} ${written.length > 1 ? 'are' : 'is'} not shown`, fix });
}

// A sequence diagram's story: its about and group are not drawn, and its title is hidden when the second file has a title of its own.
function sequenceUnshown(e, second, notes) {
  unshownNote(e, notes, ['about', 'group', ...(second.title !== undefined ? ['title'] : [])],
    'remove them: a sequence diagram shows the title of this file, else the title of the story, and no about or group');
}

// The flow a sequence diagram plays, and its steps. A story names the flow (the only story allowed, and its id is the flow's); plain
// steps and no steps at all play the one flow of the CALM file. Returns the flow, its steps, the sequence numbers the steps use, the
// path of the steps and the story (if any); the notes of the second file are added to notes.
function sequencePlay(second, arch, notes) {
  const { flows, names } = arch;
  const ids = flows.map((f) => f.id).join(', ');
  const seqCtx = { names, journeys: messageJourneysOf, noFlow: '', noFlowFix: '' };
  ok(flows.length > 0, '$.diagram', 'the CALM file has no flow, so a sequence diagram has no message to draw', 'add a flow to the CALM file, or list a flow file under flows in the second file');
  const only = (path) => {
    if (flows.length === 1) return flows[0];
    return fail(path, `there are ${flows.length} flows (${ids}), and a sequence diagram plays one`,
      `write "stories": [{ "id": "<flow id>" }] with the flow to play; the ids are ${ids}`);
  };
  if (second.stories !== undefined) {
    const list = listOf(second.stories, '$.stories');
    ok(list.length === 1, '$.stories', list.length ? `a sequence diagram plays one flow, and this file lists ${list.length} stories` : 'lists no story',
      'keep one story, the flow to play, or leave stories out');
    const e = list[0], p = '$.stories[0]';
    ok(obj(e), p, 'must be an object', 'write { "id": "<flow id>", "steps": [...] }');
    ok(text(e.id), `${p}.id`, 'must be the id of a flow', `use one of the flow ids: ${ids}`);
    const flow = flows.find((f) => f.id === e.id);
    if (!flow) {
      const near = closest(e.id, flows.map((f) => f.id));
      fail(`${p}.id`, `"${e.id}" is not a flow of the CALM file or of flows, so a sequence diagram cannot play it`,
        near ? `write the id as "${near}", the closest flow` : `use one of the flow ids: ${ids}`);
    }
    const used = new Set(), path = `${p}.steps`;
    const steps = e.steps === undefined ? stepsOfFlow(flow, names, messageJourneysOf) : stepsFrom(listOf(e.steps, path), path, flow, seqCtx, used);
    if (e.steps !== undefined) leftOver(flow, used, p, notes);
    if (e.steps === undefined) for (const t of flow.transitions) used.add(t.n);
    return { flow, steps, used, path, story: e, storyTitle: text(e.title) ? e.title : null };
  }
  if (second.steps !== undefined) {
    const flow = only('$.steps'), used = new Set();
    const steps = stepsFrom(listOf(second.steps, '$.steps'), '$.steps', flow, seqCtx, used);
    leftOver(flow, used, '$.steps', notes);
    return { flow, steps, used, path: '$.steps', story: null, storyTitle: null };
  }
  const flow = only('$.stories');
  return { flow, steps: stepsOfFlow(flow, names, messageJourneysOf), used: new Set(flow.transitions.map((t) => t.n)), path: '$.steps', story: null, storyTitle: null };
}

// The spec of a sequence diagram (TASK-195): the flow the second file plays, its messages and participants, laid over the CALM file.
// parts and groups do not apply to it; the title is the second file's, else the story's, else the flow's name.
function specFromSequence(second, arch) {
  ok(second.parts === undefined, '$.parts', 'a sequence diagram has no parts setting: its participants are the parts at the ends of its messages',
    'remove parts; a part is drawn when a message reaches it');
  ok(second.groups === undefined, '$.groups', 'a sequence diagram draws no boundaries', 'remove groups; the boundaries stay in the CALM file');
  const notes = [];
  const play = sequencePlay(second, arch, notes);
  if (play.story) sequenceUnshown(play.story, second, notes);
  return sequenceSpec(arch, {
    ...play, notes,
    title: second.title !== undefined ? second.title : (play.storyTitle ?? play.flow.name),
    nodes: listOf(second.nodes, '$.nodes'), links: listOf(second.links, '$.links'),
    kinds: kindsOf(second.kinds, '$.kinds'), edgeKinds: kindsOf(second.edgeKinds, '$.edgeKinds'), traffic: kindsOf(second.traffic, '$.traffic'),
    legend: second.legend,
    presentation: Object.fromEntries(Object.entries(second).filter(([k]) => !OWN.has(k))),
  });
}

function playOf(second, arch, notes) {
  const { flows, names } = arch;
  const flowById = new Map(flows.map((f) => [f.id, f]));
  if (second.steps !== undefined) {
    const flow = flows.length === 1 ? flows[0] : null, used = new Set();
    const steps = stepsFrom(listOf(second.steps, '$.steps'), '$.steps', flow, {
      names, noFlow: flows.length ? `there are ${flows.length} flows, so plain steps cannot name transitions` : 'the CALM file has no flow, so plain steps cannot name transitions',
      noFlowFix: flows.length > 1 ? 'write the steps as stories, one for each flow, and name their transitions there' : 'write journeys in the step, or add a flow to the CALM file, or list a flow file under flows',
    }, used);
    if (flow) leftOver(flow, used, '$.steps', notes);
    return { steps };
  }
  let stories, list = [];
  if (second.stories !== undefined) {
    list = listOf(second.stories, '$.stories');
    ok(list.length > 0, '$.stories', 'lists no story', 'list the stories to play, in order, or leave stories out');
    stories = list.map((e, i) => storyFrom(e, i, flowById, names, notes));
  } else {
    ok(flows.length > 0, '$.stories', 'the CALM file has no flow, so there is nothing to play', 'add a flow to the CALM file, or write steps or stories in this file, or list a flow file under flows');
    stories = flows.map((f) => flowStory(f, names));
  }
  if (stories.length === 1) {
    unshownNote(list[0], notes);
    return { steps: stories[0].steps.map((s) => (s.focus === undefined ? { ...s, focus: true } : s)) };
  }
  return { stories };
}

// Reads the second file: the CALM file it names, and what the second file writes over it. Returns the spec.
export function specFromSecond(second, folder) {
  const calm = calmPath(second.calm);
  const flowFiles = readFlowFiles(second.flows, folder);
  const arch = readArch(calm, resolve(folder, calm), flowFiles);
  ok(second.diagram === undefined || second.diagram === 'layered' || second.diagram === 'sequence', '$.diagram', 'must be "layered" or "sequence", or left out',
    'write "layered" for the architecture picture, "sequence" for a sequence diagram of one flow, or remove diagram');
  ok(second.steps === undefined || second.stories === undefined, '$.stories', 'a diagram has steps or stories, not both', 'move the steps into a story, or delete stories');
  if (second.diagram === 'sequence') return specFromSequence(second, arch);
  ok(second.parts === undefined || second.parts === 'all' || second.parts === 'used', '$.parts', 'must be "all" or "used"',
    'write "all" to draw every part, "used" to draw only the parts the steps play, or leave it out');
  const notes = [];
  const over = overlaysOf(second, arch);
  const play = playOf(second, arch, notes);
  const presentation = Object.fromEntries(Object.entries(second).filter(([k]) => !OWN.has(k)));
  return assemble(arch, {
    presentation, notes, fromSecond: true, parts: second.parts, legend: second.legend,
    ...(second.title !== undefined ? { title: second.title } : {}),
    nodes: over.nodes, links: over.links, groups: over.groups, kinds: over.kinds, edgeKinds: over.edgeKinds, traffic: over.traffic,
    ...play,
  });
}
