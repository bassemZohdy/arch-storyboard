// TASK-197: a CALM timeline (its moments, each the path of one complete CALM architecture) as a spec: one step for each moment, and in
// each step the parts of that moment in their place. Each architecture is read on its own by readCalm, so a problem names that file.
// The results are merged: parts by their raw unique-id, wires by their two raw ends. The diagram ids are given out once, after the
// merge. assemble (calm-spec.mjs) lays out the picture; this module works out the marks of each card, boundary and wire.
import { resolve } from 'node:path';
import { CALM, titleOf, idOf, allocator, flat, kindOf } from './calm.mjs';
import { assemble, obj, text } from './calm-spec.mjs';
import { calmPath, readArch } from './calm-second.mjs';
import { closest } from './unknown-fields.mjs';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
// The seconds a step keeps after its last event (pacing.tail), so that each step can be read as it plays.
const TAIL = 5;

// A date written YYYY-MM-DD that exists in the calendar (2026-02-30 and 2030-13-01 do not). Today's date is never read.
export function isRealDate(s) {
  if (typeof s !== 'string' || !DATE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

// A refusal about the timeline itself: the path in it, the problem and the fix, under the timeline's name.
const reporterOf = (name) => (path, problem, fix) => { throw new Error(`Invalid CALM file ${name} at ${path}: ${problem}. Fix: ${fix}`); };

// A note of the timeline, unless the same one is already there (the same file can be a moment twice).
const dedupe = (notes) => {
  const seen = new Set();
  return notes.filter((n) => { const key = `${n.path}\n${n.problem}\n${n.fix}`; if (seen.has(key)) return false; seen.add(key); return true; });
};

// A moment with no architecture: a pattern in its place is named, since a pattern is not an architecture.
function noArchitecture(m, archAt, report) {
  const keys = [...Object.keys(m), ...(obj(m.details) ? Object.keys(m.details) : [])];
  if (keys.some((k) => /pattern/i.test(k))) report(archAt, 'is missing, and the moment names a pattern: a pattern is not an architecture',
    'write the architecture of this moment as detailed-architecture, the path of a complete CALM architecture file');
  report(archAt, 'is missing', 'write the path of the complete CALM architecture of this moment as detailed-architecture');
}

// A valid-from that is a real date, else undefined, with a note that leaves it out.
function validDate(m, at, notes) {
  if (m['valid-from'] === undefined) return undefined;
  if (isRealDate(m['valid-from'])) return m['valid-from'];
  notes.push({ path: `${at}.valid-from`, problem: `valid-from "${String(m['valid-from'])}" is not a real date, so it is left out`,
    fix: 'write the date as YYYY-MM-DD, such as 2027-01-01, or leave valid-from out' });
  return undefined;
}

// The moments of the timeline, checked. Each: { id, name, description, path (as written), full, at, valid }.
function momentsOf(json, folder, report, notes) {
  if (!Array.isArray(json.moments)) report('$.moments', 'must be a list of moments', 'write moments as a JSON array, one for each version, oldest first');
  if (json.moments.length < 2) report('$.moments', `the timeline has ${json.moments.length} moment${json.moments.length === 1 ? '' : 's'}, and it needs at least two to show a change`,
    'add the other versions as moments, in order');
  const ids = new Set();
  return json.moments.map((m, i) => {
    const at = `$.moments[${i}]`;
    if (!obj(m)) report(at, 'must be an object', 'write a moment with unique-id, name and details');
    if (!text(m['unique-id'])) report(`${at}.unique-id`, 'must be a non-empty string', 'give the moment a unique-id');
    if (ids.has(m['unique-id'])) report(`${at}.unique-id`, `duplicate unique-id "${m['unique-id']}"`, 'give each moment its own unique-id');
    ids.add(m['unique-id']);
    if (!text(m.name)) report(`${at}.name`, 'must be a non-empty string', 'name the moment, such as the release it describes');
    if (m.description !== undefined && typeof m.description !== 'string') report(`${at}.description`, 'must be a string', 'use a string, or "" for none');
    const archAt = `${at}.details.detailed-architecture`, value = obj(m.details) ? m.details['detailed-architecture'] : undefined;
    if (value === undefined) noArchitecture(m, archAt, report);
    calmPath(value, archAt, 'the path of a CALM architecture file', 'versions/v1.architecture.json', report);
    return { id: m['unique-id'], name: m.name, description: typeof m.description === 'string' ? m.description : '', path: value,
      full: resolve(folder, value), at: archAt, valid: validDate(m, at, notes) };
  });
}

// The index of the moment that is true today, or -1 when current-moment is left out. It must be the unique-id of a moment.
function currentOf(json, moments, report) {
  if (json['current-moment'] === undefined) return -1;
  const id = json['current-moment'];
  const i = text(id) ? moments.findIndex((m) => m.id === id) : -1;
  if (i >= 0) return i;
  const near = text(id) ? closest(id, moments.map((m) => m.id)) : null;
  return report('$.current-moment', text(id) ? `"${id}" is not the unique-id of a moment` : 'must be the unique-id of a moment',
    near ? `use "${near}", the closest unique-id of a moment, or leave current-moment out` : 'use the unique-id of the moment that is true today, or leave current-moment out');
}

// The caption of a step: when (now, planned or from a date), then the description with a full stop. Nothing to say gives the name with
// a full stop, as captionOf does. Without current-moment nothing is called now or planned.
function captionOf2(m, k, current, title) {
  const d = m.valid;
  const when = k === current ? (d ? `Now, since ${d}.` : 'Now.')
    : k > current && current >= 0 ? (d ? `Planned, from ${d}.` : 'Planned.')
      : (d ? `From ${d}.` : '');
  const desc = flat(m.description);
  const body = desc ? (/[.!?]$/.test(desc) ? desc : `${desc}.`) : '';
  const all = [when, body].filter(Boolean);
  return all.length ? all.join(' ') : `${title}.`;
}

// The moments a list of version indices names, quoted, for a warning.
const momentsList = (vs, ks) => ks.map((k) => `"${vs[k].moment.id}"`).join(', ');

// The raw unique-ids of the parts of the versions, in order of first appearance, each with its merged texts and place, from the latest
// version that has the part: latest, drawn (a card or a boundary), cards and boundaries (version indices), group (the boundary its card sits
// in: itself for a container that is a card) and holder of the boundary (from the latest version that draws it as a boundary).
function partsOf(vs, warnings) {
  const S = vs.map((v) => v.arch.source), order = [], seen = new Set();
  S.forEach((s) => { for (const raw of s.parts.keys()) if (!seen.has(raw)) { seen.add(raw); order.push(raw); } });
  const idx = (pred) => vs.map((_, k) => k).filter(pred);
  const parts = new Map(), changes = { moved: [], renamed: [], retyped: [] };
  for (const raw of order) {
    const at = (k) => S[k].parts.get(raw);
    const present = idx((k) => at(k) !== undefined);
    const cards = idx((k) => at(k) !== undefined && at(k).card);
    const boundaries = idx((k) => at(k) !== undefined && at(k).boundary);
    const drawn = idx((k) => cards.includes(k) || boundaries.includes(k));
    const latest = present[present.length - 1], last = at(latest);
    const bHolder = boundaries.length ? at(boundaries[boundaries.length - 1]).holder : null;
    parts.set(raw, { raw, name: last.name, type: last.type, description: last.description, holder: last.holder,
      group: last.container && last.card ? raw : last.holder, bHolder, present, cards, boundaries, drawn, card: last.card });
    collectChanges(parts.get(raw), S, changes);
  }
  summarize(changes, warnings);
  return { S, order, parts };
}

// The changes of a part over the versions that draw it (as a card or a boundary): a holder that differs (it moved, a boundary too), a name
// that differs (renamed) and a type that differs (retyped). Each is collected once per part, for summarize.
function collectChanges(p, S, changes) {
  const drawn = p.drawn.map((k) => S[k].parts.get(p.raw));
  if (new Set(drawn.map((d) => d.name)).size > 1) changes.renamed.push({ name: p.name, first: drawn[0].name });
  if (new Set(drawn.map((d) => d.type)).size > 1) changes.retyped.push(p.name);
  if (new Set(drawn.map((d) => d.holder)).size > 1) changes.moved.push(p.name);
}

// One warning for each kind of change, naming every part: "3 parts moved …", "2 parts are shown with their latest name …", and the
// singular for one. The names are the parts' latest names, in the order the parts first appear.
const quoted = (xs) => xs.map((x) => `"${x}"`).join(', ');
function summarize(changes, warnings) {
  const { moved, renamed, retyped } = changes;
  if (moved.length) {
    const head = moved.length === 1 ? '1 part moved to another boundary and stands in its latest one' : `${moved.length} parts moved to another boundary and stand in their latest one`;
    warnings.push({ path: '$.moments', problem: `${head} from the first step: ${quoted(moved)}`,
      fix: 'none needed: the picture places each part in its latest boundary' });
  }
  if (renamed.length) {
    const head = renamed.length === 1 ? '1 part is shown with its latest name' : `${renamed.length} parts are shown with their latest name`;
    warnings.push({ path: '$.moments', problem: `${head} from the first step: ${renamed.map((r) => `"${r.first}" as "${r.name}"`).join(', ')}`,
      fix: 'none needed: a card has one name in the picture' });
  }
  if (retyped.length) {
    const head = retyped.length === 1 ? '1 part is shown with its latest type' : `${retyped.length} parts are shown with their latest type`;
    warnings.push({ path: '$.moments', problem: `${head} from the first step: ${quoted(retyped)}`,
      fix: 'none needed: a card has one type in the picture' });
  }
}

// The boundaries drawn at all: those that hold a card in the picture, directly or through a boundary they hold. One that holds none
// (its parts all stand in another boundary in their latest moment) is left out, with a warning.
function boundariesOf(parts, vs, warnings) {
  const drawnAt = [...parts.values()].filter((p) => p.boundaries.length);
  const cardGroups = new Set(), children = new Map();
  for (const p of parts.values()) if (p.cards.length && p.group !== undefined && p.group !== null) cardGroups.add(p.group);
  for (const p of drawnAt) if (p.bHolder !== null) children.set(p.bHolder, [...(children.get(p.bHolder) ?? []), p.raw]);
  const memo = new Map();
  const holds = (b, path = new Set()) => {
    if (memo.has(b)) return memo.get(b);
    if (path.has(b)) return false;
    path.add(b);
    const r = cardGroups.has(b) || (children.get(b) ?? []).some((c) => holds(c, path));
    path.delete(b);
    memo.set(b, r);
    return r;
  };
  for (const p of drawnAt) {
    if (!holds(p.raw)) warnings.push({ path: '$.moments', problem: `boundary "${p.name}" holds no part in its latest moment, so it is not drawn (in moments ${momentsList(vs, p.boundaries)})`,
      fix: 'none needed: its parts now stand in another boundary; keep one part in it to draw it' });
  }
  return drawnAt.filter((p) => holds(p.raw)).map((p) => p.raw);
}

// The wires of the versions, matched by their two raw ends whatever the direction. Each: the first relationship (for the id), the wire of the
// latest version that draws it (its direction is the one drawn), and the versions that draw it. A warning when versions draw it differently.
function wiresOf(vs, S, parts, warnings) {
  const byEnds = new Map();
  S.forEach((s, k) => {
    for (const w of s.wires) {
      const key = [w.from, w.to].sort().join('\n');
      if (!byEnds.has(key)) byEnds.set(key, { first: w, at: new Map() });
      byEnds.get(key).at.set(k, w);
    }
  });
  return [...byEnds.values()].map((e) => {
    const ks = [...e.at.keys()], latest = e.at.get(ks[ks.length - 1]);
    const dirs = (w) => (w.both ? [`${w.from}>${w.to}`, `${w.to}>${w.from}`] : [`${w.from}>${w.to}`]).sort().join(' ');
    if (new Set(ks.map((k) => dirs(e.at.get(k)))).size > 1) {
      const name = (raw) => parts.get(raw).name;
      warnings.push({ path: '$.moments', problem: `the wire between "${name(latest.from)}" and "${name(latest.to)}" is drawn in the direction of its latest moment; moments ${momentsList(vs, ks)} draw it differently`,
        fix: 'none needed: the picture draws the wire once, in the latest direction; make the moments agree to show one direction' });
    }
    return { rel: e.first.rel, latest, ks };
  });
}

// The marks of one card over the steps: ghost and badges (NEW, CHANGED, GONE) by step index. appear is set by the caller.
// CHANGED: its name, type, description or holder differs from the version before, which must have the part.
const changed = (a, b) => a.name !== b.name || a.type !== b.type || a.description !== b.description || a.holder !== b.holder;
function cardMarks(p, S, n, marks) {
  const at = (k) => S[k].parts.get(p.raw);
  for (let k = 0; k < n; k++) {
    if (p.cards.includes(k)) {
      if (k > 0 && at(k - 1) === undefined) marks.badges[k].set(p.id, 'new');
      else if (k > 0 && changed(at(k - 1), at(k))) marks.badges[k].set(p.id, 'changed');
    } else if (k > 0 && p.cards.includes(k - 1) && at(k) === undefined) {
      marks.ghost[k].push(p.id);
      marks.badges[k].set(p.id, 'gone');
    }
  }
}

// The picture: the cards, boundaries and wires with their diagram ids (given out here, once), and the marks of each step.
function pictureOf(vs, S, parts, order, warnings) {
  const n = vs.length;
  const cardRaws = order.filter((raw) => parts.get(raw).cards.length);
  const boundaryRaws = new Set(boundariesOf(parts, vs, warnings));
  const allocPart = allocator(new Set()), id = new Map();
  for (const raw of order) if (cardRaws.includes(raw) || boundaryRaws.has(raw)) id.set(raw, allocPart(idOf(raw)));
  const marks = { ghost: Array.from({ length: n }, () => []), badges: Array.from({ length: n }, () => new Map()) };
  const cards = cardRaws.map((raw) => {
    const p = parts.get(raw);
    const group = p.group !== undefined && p.group !== null && boundaryRaws.has(p.group) ? id.get(p.group) : undefined;
    const card = { id: id.get(raw), raw, name: p.name, type: p.type, kind: kindOf(p.type), description: p.description, group, cards: p.cards };
    cardMarks(card, S, n, marks);
    return card;
  });
  const boundaries = [...boundaryRaws].map((raw) => {
    const p = parts.get(raw), parent = p.bHolder !== null && boundaryRaws.has(p.bHolder) ? id.get(p.bHolder) : null;
    return { id: id.get(raw), raw, name: p.name, parent, hidden: stepsHidden(n, p.boundaries) };
  });
  const allocWire = allocator(new Set());
  const wires = wiresOf(vs, S, parts, warnings).map((w) => ({
    id: allocWire(idOf(w.rel)), key: [w.latest.from, w.latest.to].sort().join('\n'), from: id.get(w.latest.from), to: id.get(w.latest.to), both: w.latest.both,
    hidden: stepsHidden(n, w.ks),
  }));
  return { cards, boundaries, wires, marks };
}

// The step numbers (1-based, as the spec counts them) of the steps in which a card, boundary or wire is not in the version: ks are its
// 0-based version indices.
const stepsHidden = (n, ks) => Array.from({ length: n }, (_, k) => k).filter((k) => !ks.includes(k)).map((k) => k + 1);

// The steps: one for each moment, with the cards that appear in it (when they are not in every step), the ghosts and the badges.
function stepsOf(vs, cards, marks, current) {
  const n = vs.length;
  return vs.map((v, k) => {
    const m = v.moment, title = flat(m.name), step = { title, caption: captionOf2(m, k, current, title) };
    const appear = cards.filter((c) => c.cards.includes(k) && c.cards.length < n).map((c) => c.id);
    const ghost = marks.ghost[k], badges = Object.fromEntries(marks.badges[k]);
    if (appear.length) step.appear = appear;
    if (ghost.length) step.ghost = ghost;
    if (Object.keys(badges).length) step.badges = badges;
    return step;
  });
}

// The spec of a timeline file. folder: the timeline's folder, the paths of the moments are read from it.
export function specFromTimeline(json, file, folder) {
  const report = reporterOf(file), notes = [], warnings = [];
  const moments = momentsOf(json, folder, report, notes);
  const current = currentOf(json, moments, report);
  const vs = moments.map((moment) => ({ moment, arch: readArch(moment.path, moment.full, [], { at: moment.at, report, withFlows: false }) }));
  if (!vs.some((v) => v.arch.wires.length)) report('$.moments', 'no relationship connects parts in any moment, so there is no wire to draw',
    'add a connects or interacts relationship between two parts to one of the architectures');
  for (const v of vs) notes.push(...v.arch.notes);
  const { S, order, parts } = partsOf(vs, warnings);
  const pic = pictureOf(vs, S, parts, order, warnings);
  const steps = stepsOf(vs, pic.cards, pic.marks, current);
  return drawTimeline({ json, file, vs, pic, steps, notes: dedupe([...notes, ...warnings]) });
}

// The spec from the picture: the architecture for assemble (every part drawn, no flows), and the layer (steps, hidden marks, pacing).
function drawTimeline({ json, file, vs, pic, steps, notes }) {
  const n = vs.length, title = titleOf(json, file, []);
  const arch = {
    file, title, names: new Map(), notes: [], aliases: new Map(), flows: [],
    cards: pic.cards.map(({ id, name, type, kind, description, group }) => ({ id, name, type, kind, description, group })),
    boundaries: pic.boundaries.map(({ id, name, parent }) => ({ id, name, parent })),
    wires: pic.wires.map(({ id, from, to, both }) => ({ id, from, to, both })),
  };
  const layer = {
    timeline: true, parts: 'all', title, notes,
    presentation: { pacing: { tail: TAIL } },
    nodes: pic.cards.map((c) => ({ id: c.id, rest: c.cards.length < n ? { from: n + 1 } : {} })),
    links: pic.wires.map((w) => ({ id: w.id, rest: w.hidden.length ? { hidden: w.hidden } : {} })),
    groups: pic.boundaries.map((b) => ({ id: b.id, rest: b.hidden.length ? { hidden: b.hidden } : {} })),
    steps, legend: [],
  };
  const out = assemble(arch, layer);
  // The merge's own ids, for tests and tools: a raw unique-id (of the file as written) and a wire's two raw ends, each with its diagram id.
  out[CALM].ids = new Map([...pic.cards, ...pic.boundaries].map((c) => [c.raw, c.id]));
  out[CALM].wireIds = new Map(pic.wires.map((w) => [w.key, w.id]));
  return out;
}
