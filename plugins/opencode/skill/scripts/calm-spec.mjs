// TASK-186.2 and TASK-186.3: the spec of a checked CALM architecture (readCalm in calm.mjs). assemble lays the layer of a second
// file over the architecture (calm-second.mjs reads that file and passes its entries in); with no layer it is the spec of the
// CALM file alone. Looks, sizes, steps, traffic and the rule for large pictures live here, so calm.mjs only reads the file.
import { textWidth } from './metrics.mjs';
import { textRoom } from './sections.mjs';
import { CALM, kindOf, readCalm, calmKind, OTHER_DOCUMENTS } from './calm.mjs';

// The look of each known node type (the icons are in assets/icons.txt); datastore is what official files call a database.
const LOOKS = new Map([
  ['actor', { color: '#f59e0b', icon: 'user' }], ['webclient', { color: '#38bdf8', icon: 'globe' }], ['service', { color: '#2dd4bf', icon: 'gear' }],
  ['database', { color: '#60a5fa', shape: 'database' }], ['datastore', { color: '#60a5fa', shape: 'database' }], ['data-asset', { color: '#fbbf24', shape: 'document' }],
  ['system', { color: '#a78bfa', icon: 'server' }], ['ecosystem', { color: '#c084fc', icon: 'cloud' }], ['network', { color: '#0ea5e9', icon: 'cloud' }],
  ['ldap', { color: '#f472b6', icon: 'key' }],
]);
const NEUTRAL = { color: '#94a3b8' };
export const TRAFFIC = { request: { color: '#38bdf8', shape: 'circle', filled: true }, answer: { color: '#4ade80', shape: 'circle', filled: false } };
export const LABELS = { request: 'Request', answer: 'Answer' };
const CARD_H = 44;
// More cards than this: the picture draws only the parts its steps play, unless the second file says "all" (TASK-186.3).
export const LARGE = 24;

const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const lookOf = (type) => LOOKS.get(type) ?? NEUTRAL;
const endOf = (ref) => (typeof ref === 'string' ? ref.split('.')[0] : ref);

// The file as a spec, or the error for a CALM document that is not an architecture.
export function specFromCalm(json, file) {
  const kind = calmKind(json);
  if (kind !== 'architecture') throw new Error(`Invalid CALM file ${file} at $: this is ${OTHER_DOCUMENTS[kind]}, not an architecture. Fix: pass the architecture file, the one with nodes and relationships`);
  return specOf(readCalm(json, file));
}

// The width that fits the title and the sub-line, at least 130 px and in steps of 10 px; the height is one row of 44 px.
export function sizeOf(title, sub, look) {
  const need = Math.max(textWidth(title, 13), textWidth(sub, 12));
  let w = 130;
  while (textRoom(w, look.shape, !!look.icon) < need) w += 10;
  return [w, CARD_H];
}

// The parts of the architecture before any second file: cards with sizes and looks, wires, boundaries, and the kinds they use.
export function draftOf(arch) {
  const kinds = new Map(), edgeKinds = new Map();
  const nodes = arch.cards.map((c) => {
    const look = lookOf(c.type);
    if (!kinds.has(c.kind)) kinds.set(c.kind, { color: look.color, ...(look.icon ? { icon: look.icon } : {}), ...(look.shape ? { shape: look.shape } : {}) });
    return { id: c.id, kind: c.kind, title: c.name, sub: [c.type], size: sizeOf(c.name, c.type, look), ...(c.description ? { about: c.description } : {}), ...(c.group ? { group: c.group } : {}) };
  });
  const links = arch.wires.map((w) => {
    const kind = w.both ? 'both' : 'link';
    if (!edgeKinds.has(kind)) edgeKinds.set(kind, kind === 'both' ? { color: '#64748b', start: 'arrow', end: 'arrow' } : { color: '#64748b' });
    return { id: w.id, from: w.from, to: w.to, kind };
  });
  const groups = arch.boundaries.map((b) => ({ id: b.id, title: b.name, ...(b.parent ? { parent: b.parent } : {}) }));
  return { title: arch.title, kinds: Object.fromEntries(kinds), edgeKinds: Object.fromEntries(edgeKinds), nodes, links, groups };
}

const joins = (x, y) => x.rel === y.rel && !x.back && y.back && x.moves.length === 1 && y.moves.length === 1;

// The transitions of a flow in runs of one sequence number: equal numbers start together.
export function runsOf(transitions) {
  const runs = [];
  for (const t of transitions) {
    const run = runs[runs.length - 1];
    if (run && run[0].n === t.n) run.push(t); else runs.push([t]);
  }
  return runs;
}

// The journeys of one step from its runs. A run starts when the one before has ended, plus a short pause; the first starts at
// 0.4. A run of one request directly followed by one answer over the same wire is one round trip, with the request's id.
export function journeysOf(runs) {
  const out = [];
  let wait = null;
  for (let gi = 0; gi < runs.length; gi++) {
    const run = runs[gi], next = runs[gi + 1];
    const start = wait === null ? { at: 0.4 } : { at: `${wait}.end`, offset: 0.2 };
    if (run.length === 1 && next && next.length === 1 && joins(run[0], next[0])) {
      const id = `t${run[0].n}`;
      out.push({ id, kind: 'request', reply: 'answer', roundTrip: true, ...start, route: [run[0].moves[0].from, run[0].moves[0].to] });
      wait = id;
      gi++;
      continue;
    }
    let k = 0, last = null;
    for (const t of run) {
      for (const m of t.moves) {
        last = k === 0 ? `t${t.n}` : `t${t.n}-${k + 1}`;
        k++;
        out.push({ id: last, kind: t.back ? 'answer' : 'request', ...start, route: [m.from, m.to] });
      }
    }
    if (last !== null) wait = last;
  }
  return out;
}

// The step's title: From → To for its first move; several targets of one source read From → To, To; otherwise the first and "and N more".
// A step with no move is named by its container and parts, or by its relationship id.
export function titleOf2(moves, ts, names) {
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

// The caption: the descriptions, each ending in a full stop, joined by a space; without any, the title with a full stop.
export function captionOf(ts, title) {
  const desc = ts.map((t) => t.desc).filter(Boolean).map((d) => (/[.!?]$/.test(d) ? d : `${d}.`));
  return desc.length ? desc.join(' ') : `${title}.`;
}

// One step of a flow's own steps: its runs (the default, one step per run, or two runs that are a round trip).
export function stepOf(runs, names) {
  const moves = runs[0].flatMap((t) => t.moves.map((m) => ({ ...m, back: t.back })));
  const title = titleOf2(moves, runs[0], names);
  return { title, caption: captionOf(runs.flat(), title), journeys: journeysOf(runs) };
}

// The steps a flow plays by default: one step for each sequence number, and a round trip joined into one step.
export function stepsOfFlow(flow, names) {
  const runs = runsOf(flow.transitions), out = [];
  for (let i = 0; i < runs.length; i++) {
    const run = runs[i], next = runs[i + 1];
    if (run.length === 1 && next && next.length === 1 && joins(run[0], next[0])) { out.push(stepOf([run, next], names)); i++; } else out.push(stepOf([run], names));
  }
  return out;
}

// A flow as a story: its id, title and about, and its default steps.
export function flowStory(flow, names) {
  return { id: flow.id, title: flow.name, ...(flow.about ? { about: flow.about } : {}), steps: stepsOfFlow(flow, names) };
}

// The traffic kinds that the journeys use, the reply of a round trip included, in the order they first appear.
export function trafficOf(steps) {
  const kinds = [];
  const add = (k) => { if (typeof k === 'string' && !kinds.includes(k)) kinds.push(k); };
  for (const s of steps) for (const j of arr(s?.journeys)) { add(j?.kind); add(j?.reply); }
  return kinds;
}

// The cards a picture draws for: the ends of the moves its steps play, and every card a step names (chips, badges, appear, ghost).
// The ends of the links a journey names count too. The parts of the author's nodes entries do not.
export function usedCards(steps, links) {
  const ends = new Map(links.map((l) => [l.id, [endOf(l.from), endOf(l.to)]]));
  const used = new Set();
  for (const s of steps) {
    for (const j of arr(s?.journeys)) {
      for (const id of arr(j?.route)) used.add(endOf(id));
      for (const id of arr(j?.links)) for (const end of ends.get(id) ?? []) used.add(end);
    }
    for (const c of arr(s?.chips)) if (obj(c)) used.add(endOf(c.node));
    for (const id of [...Object.keys(obj(s?.badges) ? s.badges : {}), ...arr(s?.appear), ...arr(s?.ghost)]) used.add(endOf(id));
  }
  return used;
}

// The parts drawn: all of them, or with more than LARGE cards (or parts "used") only the ones in use, with the boundaries that hold
// one of them and the wires whose ends are both drawn. Returns the lists and the note of the parts left out.
function fitParts({ nodes, links, groups, steps }, mode, fromSecond) {
  const used = usedCards(steps, links);
  const cut = mode === 'used' || (mode === undefined && nodes.length > LARGE);
  if (!cut) return { nodes, links, groups, notes: [], unusedDrawn: nodes.some((n) => !used.has(n.id)) };
  const kept = nodes.filter((n) => used.has(n.id)), drawn = new Set(kept.map((n) => n.id));
  const parent = new Map(groups.map((g) => [g.id, g.parent]));
  const boxes = new Set();
  for (const n of kept) {
    boxes.add(n.id);
    for (let g = n.group, guard = 0; g !== undefined && guard <= groups.length; g = parent.get(g), guard++) boxes.add(g);
  }
  const left = nodes.length - kept.length;
  const notes = left && mode === undefined ? [{ path: '$.nodes', problem: `${left} of ${nodes.length} parts are left out, since no step plays them; a picture of more than ${LARGE} parts draws only the parts in use`,
    fix: fromSecond ? 'write "parts": "all" in the second file to draw every part, or "parts": "used" to keep this choice and hide this warning' : 'add a second file for this CALM file with "parts": "all" to draw every part' }] : [];
  return { nodes: kept, links: links.filter((l) => drawn.has(l.from) && drawn.has(l.to)), groups: groups.filter((g) => boxes.has(g.id)), notes, unusedDrawn: false };
}

// Lays each entry over the item with its id, field by field; an entry for an id the architecture does not have is ignored here
// (the reader refused it already).
const laid = (base, entries) => {
  const out = base.map((x) => ({ ...x }));
  const at = new Map(out.map((x, i) => [x.id, i]));
  for (const { id, rest } of entries) { const i = at.get(id); if (i !== undefined) Object.assign(out[i], rest); }
  return out;
};

// The spec of an architecture, with the layer of a second file (or none). The layer is checked already: presentation (copied as
// written), title, nodes, links (wire ids), groups, kinds, edgeKinds and traffic (overlays), legend, steps or stories, parts, notes.
export function assemble(arch, layer = null) {
  const L = layer ?? {};
  const draft = draftOf(arch);
  const authoredSize = new Set((L.nodes ?? []).filter((e) => Object.hasOwn(e.rest, 'size')).map((e) => e.id));
  const kinds = { ...draft.kinds }, edgeKinds = { ...draft.edgeKinds };
  for (const [k, v] of Object.entries(L.kinds ?? {})) kinds[k] = { ...(kinds[k] ?? {}), ...v };
  for (const [k, v] of Object.entries(L.edgeKinds ?? {})) edgeKinds[k] = { ...(edgeKinds[k] ?? {}), ...v };
  const nodes = laid(draft.nodes, L.nodes ?? []), links = laid(draft.links, L.links ?? []), groups = laid(draft.groups, L.groups ?? []);
  const body = L.steps !== undefined ? { steps: L.steps }
    : L.stories !== undefined ? { stories: L.stories }
      : flowBody(arch);
  const steps = body.steps ?? body.stories.flatMap((st) => st.steps);
  const fit = fitParts({ nodes, links: links, groups, steps }, L.parts, L.fromSecond === true);
  const used = trafficOf(steps);
  const traffic = {};
  for (const k of used) if (TRAFFIC[k]) traffic[k] = { ...TRAFFIC[k] };
  for (const [k, v] of Object.entries(L.traffic ?? {})) traffic[k] = { ...(TRAFFIC[k] ?? {}), ...v };
  const legend = L.legend !== undefined ? L.legend : used.filter((k) => TRAFFIC[k]).map((k) => ({ kind: k, label: LABELS[k] }));
  const authored = (names) => new Set(Object.keys(names));
  const pick = (all, keep, own) => Object.fromEntries(Object.entries(all).filter(([k]) => keep.has(k) || own.has(k)));
  const drawnNodes = fit.nodes.map((n) => (authoredSize.has(n.id) ? n : { ...n, size: sizeOf(String(n.title ?? ''), arr(n.sub).map(String).join(' '), kinds[n.kind] ?? {}) }));
  const out = {
    version: 1, direction: 'DOWN', ...(L.presentation ?? {}),
    title: L.title !== undefined ? L.title : draft.title,
    kinds: pick(kinds, new Set(drawnNodes.map((n) => n.kind)), authored(L.kinds ?? {})),
    edgeKinds: pick(edgeKinds, new Set(fit.links.map((l) => l.kind)), authored(L.edgeKinds ?? {})),
    traffic, legend,
    ...(fit.groups.length ? { groups: fit.groups } : {}),
    nodes: drawnNodes, links: fit.links,
    ...(body.steps ? { steps: body.steps } : { stories: body.stories }),
  };
  const notes = [...arch.notes, ...(L.notes ?? []), ...fit.notes];
  Object.defineProperty(out, CALM, { value: { file: arch.file, notes, unusedDrawn: fit.unusedDrawn }, enumerable: true });
  return out;
}

// Without a second file: one flow gives the steps (each focused); two or more give a story each.
function flowBody(arch) {
  const stories = arch.flows.map((f) => flowStory(f, arch.names));
  if (stories.length === 1) return { steps: stories[0].steps.map((s) => ({ ...s, focus: true })) };
  return { stories };
}

// The spec of the CALM file alone (TASK-186.2). Without a flow there is nothing to play; without a wire there is nothing to draw.
export function specOf(arch) {
  if (!arch.flows.length) throw new Error(`Invalid CALM file ${arch.file} at $.flows: the architecture has no flow, so there is nothing to play. Fix: add a flow to the CALM file, or write steps in a second file that names this one in its calm field (references/calm.md)`);
  if (!arch.wires.length) throw new Error(`Invalid CALM file ${arch.file} at $.relationships: no relationship connects parts, so there is no wire to draw. Fix: add a connects or interacts relationship between two parts`);
  return assemble(arch, null);
}
