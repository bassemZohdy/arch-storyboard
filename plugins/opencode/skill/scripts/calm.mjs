// TASK-186.2: a CALM architecture (FINOS, schema 1.0 to 1.4) read as data. readCalm checks the file and names what it describes
// (parts, boundaries, wires, flows with their moves, notes) under the diagram's own ids. calm-spec.mjs makes the spec from that,
// and calm-second.mjs lays a second file over it (TASK-186.3). Nothing of interfaces, controls, metadata or details is read, and
// no address is followed.
import { closest } from './unknown-fields.mjs';
import { RESERVED } from './stories.mjs';

// The mark of a spec made from a CALM file: an enumerable symbol key, so `{...spec}` keeps it while Object.keys and JSON ignore it.
// Symbol.for, so that stories.mjs can read the mark without importing this module (which imports stories.mjs).
export const CALM = Symbol.for('arch-storyboard.calm');

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => isObj(o) && Object.hasOwn(o, k);
const text = (v) => typeof v === 'string' && v.trim().length > 0;
export const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const RELATIONS = ['interacts', 'connects', 'deployed-in', 'composed-of', 'options'];
const CONTAINMENT = ['composed-of', 'deployed-in'];
const DIRECTIONS = ['source-to-destination', 'destination-to-source'];
export const OTHER_DOCUMENTS = { flow: 'a CALM flow document', timeline: 'a CALM timeline', pattern: 'a CALM pattern', decorator: 'a CALM decorator' };

// What a document is, by its keys: 'architecture', one of the OTHER_DOCUMENTS, or null for anything else (our own specs included).
export function calmKind(json) {
  if (!isObj(json)) return null;
  if (Array.isArray(json.relationships) || (Array.isArray(json.nodes) && json.nodes.some((n) => has(n, 'unique-id')))) return 'architecture';
  // Our own spec (a version, a title and nodes with ids) is never CALM, whatever other keys it carries.
  if (has(json, 'version') && has(json, 'title') && Array.isArray(json.nodes) && json.nodes.every((n) => has(n, 'id'))) return null;
  if (has(json, 'transitions')) return 'flow';
  if (has(json, 'moments')) return 'timeline';
  if (isObj(json.properties) && (has(json.properties, 'nodes') || has(json.properties, 'relationships'))) return 'pattern';
  if (has(json, 'target') && has(json, 'data')) return 'decorator';
  return null;
}

// fmt asks this before it reads a file as a spec: a CALM file is someone else's document.
export function isCalmText(raw) {
  try { return calmKind(JSON.parse(raw.replace(/^\uFEFF/, ''))) !== null; } catch { return false; }
}

// A diagram id: letters, digits, - and _ stay; any other character becomes -. __proto__ is renamed (the page writes objects by id).
export const safeName = (raw) => raw.replace(/[^A-Za-z0-9_-]/g, '-');
export const idOf = (raw) => (raw === '__proto__' ? 'calm-__proto__' : safeName(raw));
// Hands out ids: the first free candidate, then -2, -3 and so on; `taken` is the set of ids already in use.
export const allocator = (taken) => (candidate) => {
  let id = candidate;
  for (let n = 2; taken.has(id); n++) id = `${candidate}-${n}`;
  taken.add(id);
  return id;
};

// Stage 1. Checks the file and returns what it describes: title, names, cards (drawn parts), boundaries, wires, flows with their
// transitions as moves, and notes (warnings the picture still shows). Every problem names the file, the path and the fix.
// flowFiles: the flow files the second file lists (TASK-196), each as { json, file }; they follow the architecture's own flows.
export function readCalm(json, file, flowFiles = []) {
  const fail = (path, problem, fix) => { throw new Error(`Invalid CALM file ${file} at ${path}: ${problem}. Fix: ${fix}`); };
  const notes = [];
  const note = (path, problem, fix) => notes.push({ path, problem: `${problem} (in ${file})`, fix });
  if (!isObj(json)) fail('$', 'expected a JSON object', 'write the architecture as a JSON object');
  const list = (key) => {
    const v = has(json, key) ? json[key] : [];
    if (!Array.isArray(v)) fail(`$.${key}`, 'must be a list', `write ${key} as a JSON array`);
    return v;
  };
  const nodes = list('nodes'), rels = list('relationships'), flows = list('flows');
  if (!nodes.length) fail('$.nodes', 'the architecture has no part', 'add the parts to nodes[]');
  const parts = new Map(); // raw unique-id -> the part as written, with its type, name and description
  nodes.forEach((n, i) => {
    const p = `$.nodes[${i}]`;
    if (!isObj(n)) fail(p, 'must be an object', 'write a part with unique-id, node-type and name');
    if (!text(n['unique-id'])) fail(`${p}.unique-id`, 'must be a non-empty string', 'give the part a unique id');
    if (parts.has(n['unique-id'])) fail(`${p}.unique-id`, `duplicate unique-id "${n['unique-id']}"`, 'give each part its own unique-id');
    if (!text(n['node-type'])) fail(`${p}.node-type`, 'must be a non-empty string', 'name its type, such as actor, service or database');
    if (!text(n.name)) fail(`${p}.name`, 'must be a non-empty string', 'give the part a name');
    if (n.description !== undefined && typeof n.description !== 'string') fail(`${p}.description`, 'must be a string', 'use a string, or "" for none');
    parts.set(n['unique-id'], { raw: n['unique-id'], name: flat(n.name), type: flat(n['node-type']), description: typeof n.description === 'string' ? n.description.trim() : '' });
  });
  const endOf = (ref, path) => {
    if (!text(ref)) fail(path, 'must be the unique-id of a part', 'name a part from nodes[]');
    if (!parts.has(ref)) {
      const near = closest(ref, [...parts.keys()]);
      fail(path, `unknown part "${ref}"`, near ? `use "${near}", the closest unique-id, or add the part to nodes[]` : 'use a unique-id from nodes[], or add the part to nodes[]');
    }
    return ref;
  };
  const relations = relationsOf(rels, endOf, fail, note);
  const holding = containmentOf(relations, parts, fail, note);
  const ids = idsOf(parts, relations);
  const wires = wiresOf(relations, ids);
  const cards = drawnCards(parts, holding, wires, ids);
  const source = sourceOf(parts, holding, wires);
  const boundaries = [...holding.members.keys()].filter((c) => holding.members.get(c).length || wires.hasEnd.has(c)).map((c) => ({
    id: ids.part.get(c), name: parts.get(c).name, parent: holding.of.has(c) ? ids.part.get(holding.of.get(c).container) : null,
  }));
  for (const c of holding.members.keys()) {
    if (!holding.members.get(c).length && !wires.hasEnd.has(c)) {
      note(holding.first.get(c).path, `container "${parts.get(c).name}" has no parts and no wire, so it is not drawn`, 'none needed; add the parts it holds to nodes of its relationship to draw it');
    }
  }
  const names = new Map([...parts].map(([raw, p]) => [ids.part.get(raw), p.name]));
  const entries = [...flows.map((f, i) => ({ f, file, root: `$.flows[${i}]` })), ...flowFiles.map((x) => ({ f: x.json, file: x.file, root: '$', flowFile: true }))];
  const flowList = flowsOf(entries, relations, { ids, archFile: file, noteIn: (name) => (path, problem, fix) => { const n = { path, problem: `${problem} (in ${name})`, fix }; notes.push(n); return n; } });
  const title = titleOf(json, file, boundaries.filter((b) => b.parent === null));
  return { file, title, names, cards, boundaries, wires: wires.list, flows: flowList, notes, aliases: aliasesOf(relations, wires.list), source };
}

// Every name a wire answers to: its own id, and the unique-id of each relationship it is made of (as written and as an id).
// A relationship that draws no wire has no name here, so a second file cannot lay anything over it.
function aliasesOf(relations, wires) {
  const map = new Map();
  const add = (key, id) => { const list = map.get(key) ?? []; if (!list.includes(id)) list.push(id); map.set(key, list); };
  for (const w of wires) add(w.id, w.id);
  for (const r of relations) for (const w of r.wires ?? []) { add(r.raw, w.id); add(safeName(r.raw), w.id); }
  return map;
}

// Relationships as the picture uses them: the ends of a wire, or for containment the container and its parts.
function relationsOf(rels, endOf, fail, note) {
  const out = [], seen = new Set();
  rels.forEach((r, i) => {
    const p = `$.relationships[${i}]`;
    if (!isObj(r)) fail(p, 'must be an object', 'write a relationship with unique-id and relationship-type');
    if (!text(r['unique-id'])) fail(`${p}.unique-id`, 'must be a non-empty string', 'give the relationship a unique-id');
    if (seen.has(r['unique-id'])) fail(`${p}.unique-id`, `duplicate unique-id "${r['unique-id']}"`, 'give each relationship its own unique-id');
    seen.add(r['unique-id']);
    const rt = r['relationship-type'];
    if (!isObj(rt)) fail(`${p}.relationship-type`, 'must be an object with one relationship type', `use one of ${RELATIONS.join(', ')}`);
    const kinds = RELATIONS.filter((k) => has(rt, k));
    if (kinds.length !== 1) fail(`${p}.relationship-type`, kinds.length ? `has ${kinds.length} relationship types` : 'has no known relationship type', `keep exactly one of ${RELATIONS.join(', ')}`);
    const type = kinds[0], body = rt[type], bp = `${p}.relationship-type.${type}`;
    const rel = { raw: r['unique-id'], path: p, type, ends: [], container: null, members: [] };
    if (type === 'connects') {
      if (!isObj(body) || !isObj(body.source) || !isObj(body.destination)) fail(bp, 'must have a source and a destination', 'write it as { "source": { "node": "..." }, "destination": { "node": "..." } }');
      rel.ends = [[endOf(body.source.node, `${bp}.source.node`), endOf(body.destination.node, `${bp}.destination.node`)]];
    } else if (type === 'interacts') {
      if (!isObj(body)) fail(bp, 'must be an object with actor and nodes', 'write it as { "actor": "...", "nodes": ["..."] }');
      const actor = endOf(body.actor, `${bp}.actor`);
      if (!Array.isArray(body.nodes)) fail(`${bp}.nodes`, 'must be a list of part ids', 'list the parts the actor interacts with');
      rel.ends = body.nodes.map((n, j) => [actor, endOf(n, `${bp}.nodes[${j}]`)]);
      if (!rel.ends.length) note(p, `interacts "${rel.raw}" names no part, so it draws no wire`, 'none needed; name the parts it interacts with to draw it');
    } else if (CONTAINMENT.includes(type)) {
      if (!isObj(body)) fail(bp, 'must be an object with container and nodes', 'write it as { "container": "...", "nodes": ["..."] }');
      rel.container = endOf(body.container, `${bp}.container`);
      if (!Array.isArray(body.nodes)) fail(`${bp}.nodes`, 'must be a list of part ids', 'list the parts the container holds');
      rel.members = body.nodes.map((n, j) => {
        const id = endOf(n, `${bp}.nodes[${j}]`);
        if (id === rel.container) fail(`${bp}.nodes[${j}]`, `"${id}" contains itself`, 'remove it from its own container');
        return id;
      });
    } else {
      if (!Array.isArray(body)) fail(bp, 'must be a list of options', 'write options as a list of strings');
      note(p, `options "${rel.raw}" are not drawn`, 'none needed; the picture leaves them out');
    }
    out.push(rel);
  });
  return out;
}

// Which container holds each part: composed-of first, then deployed-in, the first of several. A part held by another container too
// gets a note that names it. Returns the holder of each part, the parts of each container, and the first relationship of each.
function containmentOf(relations, parts, fail, note) {
  const holding = relations.filter((r) => CONTAINMENT.includes(r.type));
  const of = new Map(), members = new Map(), first = new Map();
  for (const r of holding) if (!members.has(r.container)) { members.set(r.container, []); first.set(r.container, r); }
  const name = (id) => parts.get(id).name;
  for (const r of [...holding.filter((x) => x.type === 'composed-of'), ...holding.filter((x) => x.type === 'deployed-in')]) {
    for (const m of r.members) {
      if (!of.has(m)) { of.set(m, { container: r.container, path: r.path }); members.get(r.container).push(m); continue; }
      if (of.get(m).container !== r.container) {
        note(r.path, `part "${name(m)}" is in two containers, "${name(of.get(m).container)}" and "${name(r.container)}"; it is drawn in "${name(of.get(m).container)}"`,
          'none needed; the picture draws the part in one boundary');
      }
    }
  }
  for (const c of members.keys()) {
    const seen = [c];
    for (let cur = c; of.has(cur); cur = of.get(cur).container) {
      const up = of.get(cur).container;
      if (seen.includes(up)) fail(of.get(cur).path, `containers hold each other in a loop: ${[...seen, up].map(name).join(' > ')}`, 'remove one of the links that hold the loop');
      seen.push(up);
    }
  }
  return { of, members, first };
}

// Diagram ids: a part gives its card and, when it is a container, its boundary; a relationship names its wire.
function idsOf(parts, relations) {
  const takenPart = new Set(), takenWire = new Set(), part = new Map(), rel = new Map();
  const allocPart = allocator(takenPart), wire = allocator(takenWire);
  for (const p of parts.keys()) part.set(p, allocPart(idOf(p)));
  for (const r of relations) rel.set(r.raw, wire(idOf(r.raw)));
  return { part, rel, wire };
}

// Wires: all relationships between the same two parts are one wire, named by the first relationship's id, with arrows at both ends
// when they point both ways. Each relationship gets the wires its ends use (r.wires, in the order of r.ends). A wire keeps the raw ids of
// every relationship that draws it (rels), so that a second file can name any of them (TASK-197.3).
function wiresOf(relations, ids) {
  const byPair = new Map(), list = [], made = [], hasEnd = new Set(), named = new Set();
  for (const r of relations) {
    r.wires = r.ends.map(([a, b], k) => {
      hasEnd.add(a).add(b);
      const key = [a, b].sort().join('\n');
      let w = byPair.get(key);
      if (!w) {
        const first = ids.rel.get(r.raw);
        const id = k === 0 && !named.has(first) ? first : ids.wire(`${first}-${ids.part.get(b)}`);
        named.add(id);
        w = { id, from: a, to: b, both: false, rel: r.raw, rels: [] };
        byPair.set(key, w);
        list.push(w);
        made.push(w);
      }
      if (w.from !== a) w.both = true;
      if (!w.rels.includes(r.raw)) w.rels.push(r.raw);
      return w;
    });
  }
  return { list: list.map((w) => ({ id: w.id, from: ids.part.get(w.from), to: ids.part.get(w.to), both: w.both })), hasEnd,
    ends: made.map((w) => ({ id: w.id, from: w.from, to: w.to, both: w.both, rel: w.rel, rels: w.rels })) };
}

// The parts drawn as cards: every part but a container with no wire of its own, whose boundary stands for it.
function drawnCards(parts, holding, wires, ids) {
  const cards = [];
  for (const [raw, p] of parts) {
    const isContainer = holding.members.has(raw);
    if (isContainer && !wires.hasEnd.has(raw)) continue;
    const group = isContainer ? raw : holding.of.get(raw)?.container;
    cards.push({ id: ids.part.get(raw), name: p.name, type: p.type, kind: kindOf(p.type), description: p.description, group: group === undefined ? null : ids.part.get(group) });
  }
  return cards;
}

// What a timeline merges, by raw unique-id (the ids of the file as written, not the diagram's): every part of the file, drawn or not,
// with its texts, whether it is a card, a boundary, and the container that holds it; and each wire with the raw ends of its
// first relationship, in the order of wires. A card that is a container with a wire is placed in its own boundary.
function sourceOf(parts, holding, wires) {
  const out = new Map();
  for (const [raw, p] of parts) {
    const container = holding.members.has(raw), ends = wires.hasEnd.has(raw), count = container ? holding.members.get(raw).length : 0;
    out.set(raw, { name: p.name, type: p.type, description: p.description, container, card: !(container && !ends),
      boundary: container && (count > 0 || ends), holder: holding.of.get(raw)?.container ?? null });
  }
  return { parts: out, wires: wires.ends };
}

// Flows: transitions sorted by sequence-number (stable). Each transition keeps its moves over the wires it uses; a transition whose
// relationship draws no wire keeps none and gets a note. The label names the container and parts (or the relationship id) for a title.
function flowsOf(entries, relations, { ids, archFile, noteIn }) {
  const byRaw = new Map(relations.map((r) => [r.raw, r]));
  const takenFlow = new Set(), allocFlow = allocator(takenFlow), where = new Map();
  return entries.map(({ f, file, root, flowFile }) => {
    const fail = (path, problem, fix) => { throw new Error(`Invalid CALM file ${file} at ${path}: ${problem}. Fix: ${fix}`); };
    const note = noteIn(file), own = [], p = root;
    if (!isObj(f)) fail(p, 'must be an object', 'write a flow with unique-id, name and transitions');
    if (!text(f['unique-id'])) fail(`${p}.unique-id`, 'must be a non-empty string', 'give the flow a unique-id');
    if (where.has(f['unique-id'])) {
      const first = where.get(f['unique-id']);
      fail(`${p}.unique-id`, first === file ? `duplicate unique-id "${f['unique-id']}"` : `duplicate unique-id "${f['unique-id']}", also in ${first}`,
        first === file ? 'give each flow its own unique-id' : 'keep the flow in one place: take it out of one of the two files, or list only one of them; two different flows need a unique-id each');
    }
    where.set(f['unique-id'], file);
    if (!text(f.name)) fail(`${p}.name`, 'must be a non-empty string', 'name the flow in a few words');
    if (f.description !== undefined && typeof f.description !== 'string') fail(`${p}.description`, 'must be a string', 'use a string, or "" for none');
    if (!Array.isArray(f.transitions)) fail(`${p}.transitions`, 'must be a list of transitions', 'write transitions as a JSON array');
    if (!f.transitions.length) fail(`${p}.transitions`, 'needs at least one transition', 'list the moves of the flow, each with its relationship and sequence-number');
    const from = flowFile ? archFile : null; // a flow file's relationships are those of the architecture it is listed beside
    const sorted = f.transitions.map((t, k) => transitionOf(t, `${p}.transitions[${k}]`, byRaw, fail, k, from)).sort((x, y) => x.n - y.n || x.k - y.k);
    const transitions = sorted.map((t) => {
      const r = byRaw.get(t.rel);
      const moves = r.ends.map(([a, b], j) => ({ from: ids.part.get(t.back ? b : a), to: ids.part.get(t.back ? a : b), wire: r.wires[j].id }));
      if (!moves.length) own.push(note(t.path, `the transition over "${t.rel}" has no wire, so its step has no move`, 'none needed; the step keeps its caption'));
      const label = CONTAINMENT.includes(r.type) ? { container: ids.part.get(r.container), members: r.members.map((m) => ids.part.get(m)) } : { relId: t.rel };
      return { n: t.n, back: t.back, desc: t.desc, path: t.path, rel: t.rel, moves, label };
    });
    return { id: allocFlow(flowIdOf(f['unique-id'])), name: flat(f.name), about: typeof f.description === 'string' ? flat(f.description) : '', transitions, notes: own };
  });
}

// A flow id keeps letters, digits and -; a name Windows reserves gets -flow (stories name files, see checkStories).
export const flowIdOf = (raw) => { const id = raw.replace(/[^A-Za-z0-9-]/g, '-'); return RESERVED.test(id) ? `${id}-flow` : id; };

function transitionOf(t, q, byRaw, fail, k, archFile = null) {
  if (!isObj(t)) fail(q, 'must be an object', 'write a transition with relationship-unique-id, sequence-number and description');
  const rid = t['relationship-unique-id'];
  if (!text(rid)) fail(`${q}.relationship-unique-id`, 'must be the unique-id of a relationship', 'name a relationship from relationships[]');
  if (!byRaw.has(rid)) {
    const near = closest(rid, [...byRaw.keys()]);
    if (archFile) fail(`${q}.relationship-unique-id`, `unknown relationship "${rid}" in the architecture ${archFile}`,
      near ? `use "${near}", the closest unique-id of ${archFile}, or list this flow beside the architecture that has the relationship` : `use a unique-id from the relationships of ${archFile}`);
    fail(`${q}.relationship-unique-id`, `unknown relationship "${rid}"`, near ? `use "${near}", the closest unique-id, or add the relationship` : 'use a unique-id from relationships[]');
  }
  if (!Number.isSafeInteger(t['sequence-number'])) fail(`${q}.sequence-number`, 'must be a whole number', 'number the moves 1, 2, 3 in the order they happen');
  const direction = t.direction === undefined ? DIRECTIONS[0] : t.direction;
  if (!DIRECTIONS.includes(direction)) fail(`${q}.direction`, `must be ${DIRECTIONS.join(' or ')}`, 'use one of them, or omit it for source-to-destination');
  if (t.description !== undefined && typeof t.description !== 'string') fail(`${q}.description`, 'must be a string', 'use a string, or "" for none');
  return { rel: rid, n: t['sequence-number'], back: direction === DIRECTIONS[1], desc: typeof t.description === 'string' ? flat(t.description) : '', path: q, k };
}

// The diagram title: the file's title, else its name (a title or name that is blank or not text is ignored), else the only
// outermost boundary, else the file name ("shop.architecture.json" gives "Shop").
export function titleOf(json, file, outer) {
  if (text(json.title)) return flat(json.title);
  if (text(json.name)) return flat(json.name);
  if (outer.length === 1) return outer[0].name;
  // The base name only: a path the second file gives (models/shop.architecture.json) titles the file as shop.
  const base = file.split(/[\\/]/).pop().replace(/\..*$/, '');
  return base ? base[0].toUpperCase() + base.slice(1) : 'Architecture';
}

export const kindOf = (type) => (type === '__proto__' ? 'calm-__proto__' : safeName(type));

// Notes and checks that read the mark of a spec: the CALM notes come first, and the warnings that a part or wire is in no
// story or has no link are left out (they are about the architecture, which the CALM file owns). Paths name parts by id.
const ARCH_ONLY = /^(node "[^"]*" has no link|(node|link) "[^"]*" is in no story)$/;
export function calmWarnings(warnings, spec) {
  const mark = spec?.[CALM];
  if (!mark) return warnings;
  const named = (w) => ({ ...w, path: namedPath(spec, w.path) });
  const fitted = (w) => (mark.timeline ? { ...w, fix: timelineFix(w.fix) } : w);
  return [...mark.notes.map(named), ...warnings.filter((w) => !ARCH_ONLY.test(w.problem)).map(named).map(fitted)];
}

// The generic fixes of validate and of the layout checks that a timeline can reach, written for moments: a timeline has no stories, no
// second diagram, no ports and no layer hints (TASK-197). Each entry matches the text the check writes (`from`, a part of it, as in
// scripts/validate.mjs and scripts/layout-checks.mjs; a test fails when one is no longer written) and gives the fix for a timeline.
export const TIMELINE_FIXES = [
  { from: 'split the story into two diagrams, or group nodes', to: 'use fewer moments, or build the architecture of one version alone' },
  { from: 'split the diagram or drop minor links', to: 'use fewer moments, or build the architecture of one version alone' },
  { from: 'or split the story into two diagrams', to: 'shorten the descriptions in the architectures, or use fewer moments in the timeline file' },
  { from: 'merge steps or split the diagram', to: 'use fewer moments in the timeline file' },
  { from: 'shorten it, or move detail into a later step', to: 'shorten the caption of this moment in the second file, or without one the description of the moment in the timeline file' },
  { from: 'two N ports (or two S ports)', to: 'change the relationship in the architecture of this moment, or accept the loop as drawn' },
  { from: 'sizes or group padding in the spec', to: 'use fewer moments, or build the architecture of one version alone' },
  { from: 'change group membership or spacing hints', to: 'use fewer moments, or build the architecture of one version alone' },
  { from: 'increase the row gap or shorten the badge text', to: 'use fewer moments, or build the architecture of one version alone' },
  { from: 'change port sides, layer hints or node order in the spec', to: 'use fewer moments, or build the architecture of one version alone' },
];
// The fix a timeline gives for a check's fix text: the table's text when the check's text contains the entry, else the text as it is.
export function timelineFix(fix) {
  if (typeof fix !== 'string') return fix;
  const hit = TIMELINE_FIXES.find(({ from }) => fix.includes(from));
  return hit ? hit.to : fix;
}

// A path of the made spec with the author's ids: $.nodes[3].title is $.nodes["payments"].title.
// A timeline's steps are one for each moment, so a step is named by the unique-id of its moment (mark.moments).
export function namedPath(spec, path) {
  const mark = spec?.[CALM];
  return path.replace(/^\$\.(nodes|links|groups|stories|steps)\[(\d+)\]/, (m, list, i) => {
    if (list === 'steps') { const moment = mark?.timeline ? mark.moments?.[Number(i)] : undefined; return typeof moment === 'string' ? `$.steps["${moment}"]` : m; }
    const id = spec[list]?.[Number(i)]?.id;
    return typeof id === 'string' ? `$.${list}["${id}"]` : m;
  });
}
