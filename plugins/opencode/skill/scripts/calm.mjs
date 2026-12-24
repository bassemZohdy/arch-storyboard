// TASK-186.2: a CALM architecture (FINOS, schema 1.0 to 1.4) as the source of a diagram. Two stages, two functions:
// readCalm checks the file and names what it describes (parts, boundaries, wires, flows with their moves, notes) under the
// diagram's own ids; specOf makes the spec (sizes, looks, steps or stories, traffic and legend). A second file (TASK-186.3)
// is laid over the result between the two. Nothing of interfaces, controls, metadata or details is read, and no address is followed.
import { textWidth } from './metrics.mjs';
import { textRoom } from './sections.mjs';
import { closest } from './unknown-fields.mjs';
import { RESERVED } from './stories.mjs';

// The mark of a spec made from a CALM file: an enumerable symbol key, so `{...spec}` keeps it while Object.keys and JSON ignore it.
export const CALM = Symbol('calm');

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => isObj(o) && Object.hasOwn(o, k);
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const RELATIONS = ['interacts', 'connects', 'deployed-in', 'composed-of', 'options'];
const CONTAINMENT = ['composed-of', 'deployed-in'];
const DIRECTIONS = ['source-to-destination', 'destination-to-source'];
const OTHER_DOCUMENTS = { flow: 'a CALM flow document', timeline: 'a CALM timeline', pattern: 'a CALM pattern', decorator: 'a CALM decorator' };
// The look of each known node type (the icons are in assets/icons.txt); datastore is what official files call a database.
const LOOKS = new Map([
  ['actor', { color: '#f59e0b', icon: 'user' }], ['webclient', { color: '#38bdf8', icon: 'globe' }], ['service', { color: '#2dd4bf', icon: 'gear' }],
  ['database', { color: '#60a5fa', shape: 'database' }], ['datastore', { color: '#60a5fa', shape: 'database' }], ['data-asset', { color: '#fbbf24', shape: 'document' }],
  ['system', { color: '#a78bfa', icon: 'server' }], ['ecosystem', { color: '#c084fc', icon: 'cloud' }], ['network', { color: '#0ea5e9', icon: 'cloud' }],
  ['ldap', { color: '#f472b6', icon: 'key' }],
]);
const NEUTRAL = { color: '#94a3b8' };
const TRAFFIC = { request: { color: '#38bdf8', shape: 'circle', filled: true }, answer: { color: '#4ade80', shape: 'circle', filled: false } };
const LABELS = { request: 'Request', answer: 'Answer' };
const CARD_H = 44;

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

// The file as a spec, or the error for a CALM document that is not an architecture.
export function specFromCalm(json, file) {
  const kind = calmKind(json);
  if (kind !== 'architecture') throw new Error(`Invalid CALM file ${file} at $: this is ${OTHER_DOCUMENTS[kind]}, not an architecture. Fix: pass the architecture file, the one with nodes and relationships`);
  return specOf(readCalm(json, file));
}

// fmt asks this before it reads a file as a spec: a CALM file is someone else's document.
export function isCalmText(raw) {
  try { return calmKind(JSON.parse(raw.replace(/^\uFEFF/, ''))) !== null; } catch { return false; }
}

// A diagram id: letters, digits, - and _ stay; any other character becomes -. __proto__ is renamed (the page writes objects by id).
const safeName = (raw) => raw.replace(/[^A-Za-z0-9_-]/g, '-');
const idOf = (raw) => (raw === '__proto__' ? 'calm-__proto__' : safeName(raw));
// Hands out ids: the first free candidate, then -2, -3 and so on; `taken` is the set of ids already in use.
const allocator = (taken) => (candidate) => {
  let id = candidate;
  for (let n = 2; taken.has(id); n++) id = `${candidate}-${n}`;
  taken.add(id);
  return id;
};

// Stage 1. Checks the file and returns what it describes: title, names, cards (drawn parts), boundaries, wires, flows with their
// transitions as moves, and notes (warnings the picture still shows). Every problem names the file, the path and the fix.
export function readCalm(json, file) {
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
  const boundaries = [...holding.members.keys()].filter((c) => holding.members.get(c).length || wires.hasEnd.has(c)).map((c) => ({
    id: ids.part.get(c), name: parts.get(c).name, parent: holding.of.has(c) ? ids.part.get(holding.of.get(c).container) : null,
  }));
  for (const c of holding.members.keys()) {
    if (!holding.members.get(c).length && !wires.hasEnd.has(c)) {
      note(holding.first.get(c).path, `container "${parts.get(c).name}" has no parts and no wire, so it is not drawn`, 'none needed; add the parts it holds to nodes of its relationship to draw it');
    }
  }
  const names = new Map([...parts].map(([raw, p]) => [ids.part.get(raw), p.name]));
  const flowList = flowsOf(flows, relations, { ids, fail, note });
  const title = titleOf(json, file, boundaries.filter((b) => b.parent === null), fail);
  return { file, title, names, cards, boundaries, wires: wires.list, flows: flowList, notes };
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
// when they point both ways. Each relationship gets the wires its ends use (r.wires, in the order of r.ends).
function wiresOf(relations, ids) {
  const byPair = new Map(), list = [], hasEnd = new Set(), named = new Set();
  for (const r of relations) {
    r.wires = r.ends.map(([a, b], k) => {
      hasEnd.add(a).add(b);
      const key = [a, b].sort().join('\n');
      let w = byPair.get(key);
      if (!w) {
        const first = ids.rel.get(r.raw);
        const id = k === 0 && !named.has(first) ? first : ids.wire(`${first}-${ids.part.get(b)}`);
        named.add(id);
        w = { id, from: a, to: b, both: false };
        byPair.set(key, w);
        list.push(w);
      }
      if (w.from !== a) w.both = true;
      return w;
    });
  }
  return { list: list.map((w) => ({ id: w.id, from: ids.part.get(w.from), to: ids.part.get(w.to), both: w.both })), hasEnd };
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

// Flows: transitions sorted by sequence-number (stable). Each transition keeps its moves over the wires it uses; a transition whose
// relationship draws no wire keeps none and gets a note. The label names the container and parts (or the relationship id) for a title.
function flowsOf(flows, relations, { ids, fail, note }) {
  const byRaw = new Map(relations.map((r) => [r.raw, r]));
  const takenFlow = new Set(), allocFlow = allocator(takenFlow), raws = new Set();
  return flows.map((f, i) => {
    const p = `$.flows[${i}]`;
    if (!isObj(f)) fail(p, 'must be an object', 'write a flow with unique-id, name and transitions');
    if (!text(f['unique-id'])) fail(`${p}.unique-id`, 'must be a non-empty string', 'give the flow a unique-id');
    if (raws.has(f['unique-id'])) fail(`${p}.unique-id`, `duplicate unique-id "${f['unique-id']}"`, 'give each flow its own unique-id');
    raws.add(f['unique-id']);
    if (!text(f.name)) fail(`${p}.name`, 'must be a non-empty string', 'name the flow in a few words');
    if (f.description !== undefined && typeof f.description !== 'string') fail(`${p}.description`, 'must be a string', 'use a string, or "" for none');
    if (!Array.isArray(f.transitions)) fail(`${p}.transitions`, 'must be a list of transitions', 'write transitions as a JSON array');
    if (!f.transitions.length) fail(`${p}.transitions`, 'needs at least one transition', 'list the moves of the flow, each with its relationship and sequence-number');
    const sorted = f.transitions.map((t, k) => transitionOf(t, `${p}.transitions[${k}]`, byRaw, fail, k)).sort((x, y) => x.n - y.n || x.k - y.k);
    const transitions = sorted.map((t) => {
      const r = byRaw.get(t.rel);
      const moves = r.ends.map(([a, b], j) => ({ from: ids.part.get(t.back ? b : a), to: ids.part.get(t.back ? a : b), wire: r.wires[j].id }));
      if (!moves.length) note(t.path, `the transition over "${t.rel}" has no wire, so its step has no move`, 'none needed; the step keeps its caption');
      const label = CONTAINMENT.includes(r.type) ? { container: ids.part.get(r.container), members: r.members.map((m) => ids.part.get(m)) } : { relId: t.rel };
      return { n: t.n, back: t.back, desc: t.desc, path: t.path, rel: t.rel, moves, label };
    });
    return { id: allocFlow(flowIdOf(f['unique-id'])), name: flat(f.name), about: typeof f.description === 'string' ? flat(f.description) : '', transitions };
  });
}

// A flow id keeps letters, digits and -; a name Windows reserves gets -flow (stories name files, see checkStories).
const flowIdOf = (raw) => { const id = raw.replace(/[^A-Za-z0-9-]/g, '-'); return RESERVED.test(id) ? `${id}-flow` : id; };

function transitionOf(t, q, byRaw, fail, k) {
  if (!isObj(t)) fail(q, 'must be an object', 'write a transition with relationship-unique-id, sequence-number and description');
  const rid = t['relationship-unique-id'];
  if (!text(rid)) fail(`${q}.relationship-unique-id`, 'must be the unique-id of a relationship', 'name a relationship from relationships[]');
  if (!byRaw.has(rid)) {
    const near = closest(rid, [...byRaw.keys()]);
    fail(`${q}.relationship-unique-id`, `unknown relationship "${rid}"`, near ? `use "${near}", the closest unique-id, or add the relationship` : 'use a unique-id from relationships[]');
  }
  if (!Number.isSafeInteger(t['sequence-number'])) fail(`${q}.sequence-number`, 'must be a whole number', 'number the moves 1, 2, 3 in the order they happen');
  const direction = t.direction === undefined ? DIRECTIONS[0] : t.direction;
  if (!DIRECTIONS.includes(direction)) fail(`${q}.direction`, `must be ${DIRECTIONS.join(' or ')}`, 'use one of them, or omit it for source-to-destination');
  if (t.description !== undefined && typeof t.description !== 'string') fail(`${q}.description`, 'must be a string', 'use a string, or "" for none');
  return { rel: rid, n: t['sequence-number'], back: direction === DIRECTIONS[1], desc: typeof t.description === 'string' ? flat(t.description) : '', path: q, k };
}

// The diagram title: the file's title, else its name, else the only outermost boundary, else the file name ("shop.architecture.json" gives "Shop").
function titleOf(json, file, outer, fail) {
  if (has(json, 'title')) { if (!text(json.title)) fail('$.title', 'must be a non-empty string', 'write the title, or delete the field'); return flat(json.title); }
  if (has(json, 'name')) { if (!text(json.name)) fail('$.name', 'must be a non-empty string', 'write the name, or delete the field'); return flat(json.name); }
  if (outer.length === 1) return outer[0].name;
  const base = file.replace(/\..*$/, '');
  return base ? base[0].toUpperCase() + base.slice(1) : 'Architecture';
}

const kindOf = (type) => (type === '__proto__' ? 'calm-__proto__' : safeName(type));
const lookOf = (type) => LOOKS.get(type) ?? NEUTRAL;
// The width that fits the title and the sub-line, at least 130 px and in steps of 10 px; the height is one row of 44 px.
function sizeOf(title, sub, look) {
  const need = Math.max(textWidth(title, 13), textWidth(sub, 12));
  let w = 130;
  while (textRoom(w, look.shape, !!look.icon) < need) w += 10;
  return [w, CARD_H];
}

// Stage 2. The spec of a checked architecture: one flow gives the steps (focus on each); two or more give a story each.
// Carries the mark (the file name and the notes) under CALM.
export function specOf(arch) {
  // 186.3: the steps of a second file go here, in place of this refusal, and lay over the flows of this file.
  if (!arch.flows.length) throw new Error(`Invalid CALM file ${arch.file} at $.flows: the architecture has no flow, so there is nothing to play. Fix: add a flow to the CALM file`);
  if (!arch.wires.length) throw new Error(`Invalid CALM file ${arch.file} at $.relationships: no relationship connects parts, so there is no wire to draw. Fix: add a connects or interacts relationship between two parts`);
  const kinds = new Map(), used = new Set(), edgeKinds = new Set();
  const nodes = arch.cards.map((c) => {
    const look = lookOf(c.type), kind = c.kind;
    if (!kinds.has(kind)) kinds.set(kind, { color: look.color, ...(look.icon ? { icon: look.icon } : {}), ...(look.shape ? { shape: look.shape } : {}) });
    return { id: c.id, kind, title: c.name, sub: [c.type], size: sizeOf(c.name, c.type, look), ...(c.description ? { about: c.description } : {}), ...(c.group ? { group: c.group } : {}) };
  });
  const links = arch.wires.map((w) => {
    const kind = w.both ? 'both' : 'link';
    edgeKinds.add(kind);
    return { id: w.id, from: w.from, to: w.to, kind };
  });
  const groups = arch.boundaries.map((b) => ({ id: b.id, title: b.name, ...(b.parent ? { parent: b.parent } : {}) }));
  const flowSteps = arch.flows.map((f) => stepsOf(f, arch, used));
  const spec = {
    version: 1, title: arch.title, direction: 'DOWN',
    kinds: Object.fromEntries(kinds),
    edgeKinds: Object.fromEntries([...edgeKinds].map((k) => [k, k === 'both' ? { color: '#64748b', start: 'arrow', end: 'arrow' } : { color: '#64748b' }])),
    traffic: Object.fromEntries([...used].map((k) => [k, TRAFFIC[k]])),
    legend: [...used].map((k) => ({ kind: k, label: LABELS[k] })),
    ...(groups.length ? { groups } : {}), nodes, links,
  };
  if (arch.flows.length === 1) spec.steps = flowSteps[0].map((s) => ({ ...s, focus: true }));
  else spec.stories = arch.flows.map((f, i) => ({ id: f.id, title: f.name, ...(f.about ? { about: f.about } : {}), steps: flowSteps[i] }));
  Object.defineProperty(spec, CALM, { value: { file: arch.file, notes: arch.notes }, enumerable: true });
  return spec;
}

// The steps of one flow. Equal numbers share a step; a transition directly after another over the same wire, forward and then back,
// both alone at their number, is one round trip; the reverse order is never one.
function stepsOf(flow, arch, used) {
  const groups = [];
  for (const t of flow.transitions) {
    const g = groups[groups.length - 1];
    if (g && g.n === t.n) g.ts.push(t); else groups.push({ n: t.n, ts: [t] });
  }
  const steps = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i], nx = groups[i + 1];
    if (nx && g.ts.length === 1 && nx.ts.length === 1 && joins(g.ts[0], nx.ts[0])) {
      steps.push(stepFrom([g.ts[0]], [g.ts[0], nx.ts[0]], arch, used, true));
      i++;
    } else steps.push(stepFrom(g.ts, g.ts, arch, used, false));
  }
  return steps;
}
const joins = (x, y) => x.rel === y.rel && !x.back && y.back && x.moves.length === 1 && y.moves.length === 1;

// One step from its transitions: its journeys (t<n>, then t<n>-2 ...), its title (from the moves) and its caption (the descriptions).
function stepFrom(moveTs, descTs, arch, used, joined) {
  const n = moveTs[0].n, moves = moveTs.flatMap((t) => t.moves.map((m) => ({ ...m, back: t.back })));
  const journeys = joined
    ? [{ id: `t${n}`, kind: 'request', reply: 'answer', roundTrip: true, at: 0.4, route: [moves[0].from, moves[0].to] }]
    : moves.map((m, k) => ({ id: k === 0 ? `t${n}` : `t${n}-${k + 1}`, kind: m.back ? 'answer' : 'request', at: 0.4, route: [m.from, m.to] }));
  for (const j of journeys) used.add(j.kind);
  if (joined) used.add('answer');
  const title = titleOf2(moves, moveTs, arch.names);
  const desc = descTs.map((t) => t.desc).filter(Boolean).map((d) => (/[.!?]$/.test(d) ? d : `${d}.`));
  return { title, caption: desc.length ? desc.join(' ') : `${title}.`, journeys };
}

// The step's title: From → To for its first move; several targets of one source read From → To, To; otherwise the first and "and N more".
// A step with no move is named by its container and parts, or by its relationship id.
function titleOf2(moves, ts, names) {
  const name = (id) => names.get(id) ?? id;
  if (!moves.length) {
    const label = ts.map((t) => t.label).find((l) => l.members) ?? null;
    if (label) return `${name(label.container)}: ${label.members.map(name).join(', ')}`;
    return ts[0].rel;
  }
  const sources = [...new Set(moves.map((m) => m.from))];
  if (sources.length === 1 && moves.length > 1) return `${name(sources[0])} → ${moves.map((m) => name(m.to)).join(', ')}`;
  return `${name(moves[0].from)} → ${name(moves[0].to)}${moves.length > 1 ? ` and ${moves.length - 1} more` : ''}`;
}

// Notes and checks that read the mark of a spec: the CALM notes come first, and the warnings that a part or wire is in no
// story or has no link are left out (they are about the architecture, which the CALM file owns).
const ARCH_ONLY = /^(node "[^"]*" has no link|(node|link) "[^"]*" is in no story)$/;
export function calmWarnings(warnings, spec) {
  const mark = spec?.[CALM];
  if (!mark) return warnings;
  return [...mark.notes, ...warnings.filter((w) => !ARCH_ONLY.test(w.problem))];
}

// A path of the made spec with the author's ids: $.nodes[3].title is $.nodes["payments"].title.
export function namedPath(spec, path) {
  return path.replace(/^\$\.(nodes|links|groups|stories)\[(\d+)\]/, (m, list, i) => {
    const id = spec[list]?.[Number(i)]?.id;
    return typeof id === 'string' ? `$.${list}["${id}"]` : m;
  });
}
