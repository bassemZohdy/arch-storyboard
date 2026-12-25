// TASK-195: a CALM flow drawn as a sequence diagram. calm-second.mjs reads the second file ("diagram": "sequence"), chooses the flow
// and makes its steps; this module makes the picture from them: one message for each move the steps play (its id is shared with
// the journeys that play it), the participants (the parts at the ends of those messages), the labels that fit over each arrow, and
// the overlays by message id. Looks, sizes and the steps come from calm-spec.mjs, as in the layered picture.
import { textWidth } from './metrics.mjs';
import { closest } from './unknown-fields.mjs';
import { CALM, safeName } from './calm.mjs';
import { draftOf, laidMap, sizedNodes, trafficFor, runsOf, messageIdsOf, fail, ok, obj, text } from './calm-spec.mjs';

// The edge kinds a sequence uses: a request is a plain line, an answer a dashed green one (as the layered picture draws them).
const EDGE = { link: { color: '#64748b' }, answer: { color: '#4ade80', dash: '5 4' } };
// Participants are spaced by the widest one plus this gap (layout.mjs); a label needs its own width and padding inside its columns.
const GAP = 36;
const LABEL_MAX = 220;
const LABEL_ROOM = 14 + 26;
// Fields of an overlay entry that say what a sequence diagram does not draw: the message ends and the parts' boundaries and ports.
const REFUSED = {
  nodes: { group: ['a sequence diagram draws no boundaries, so a participant is in none', 'remove group; the participants are the parts at the ends of the messages'],
    ports: ['a sequence diagram has no connection points, a participant is one box', 'remove ports'] },
  links: { from: ['the ends of a message come from its transition in the CALM file', 'remove from; the ends come from the relationship in the CALM file'],
    to: ['the ends of a message come from its transition in the CALM file', 'remove to; the ends come from the relationship in the CALM file'] },
};

const pick = (all, keep, authored) => Object.fromEntries(Object.entries(all).filter(([k]) => keep.has(k) || authored.has(k)));
const refuseKeys = (e, p, table) => { for (const k of Object.keys(table)) if (Object.hasOwn(e, k)) fail(`${p}.${k}`, table[k][0], table[k][1]); };

// Every message of the flow, in its order: its id, sequence number, description, whether it is an answer, and the ends of the move.
export function flowMessages(flow) {
  return runsOf(flow.transitions).flatMap((run) => messageIdsOf(run).map(({ id, t, m }) => ({
    id, n: t.n, back: !!t.back, desc: t.desc, from: m.from, to: m.to,
  })));
}

// The message ids a step's hand-written journeys name in links must be messages of the flow.
function checkJourneyLinks(steps, path, known) {
  steps.forEach((st, i) => {
    const journeys = Array.isArray(st?.journeys) ? st.journeys : [];
    journeys.forEach((j, k) => {
      const list = Array.isArray(j?.links) ? j.links : [];
      list.forEach((id, q) => {
        if (known.has(id)) return;
        const near = closest(String(id), [...known]);
        fail(`${path}[${i}].journeys[${k}].links[${q}]`, `unknown message "${id}"; the flow has no message with this id`,
          near ? `use "${near}", the closest message id` : 'use the id of a message of the flow, such as "t1"');
      });
    });
  });
}

// A step can put a chip, a badge, an appearance or a journey's route on a part only when a message reaches it. A part of the CALM
// file that no message reaches is named; an id that is no part at all is left to validate, which names it as unknown.
function checkPartRefs(steps, path, participants, parts) {
  const named = (id, p, what) => {
    if (participants.has(id) || !parts.has(id)) return;
    fail(p, `part "${id}" is in no message of this sequence, so ${what} cannot stand on it`, 'name a part that a message reaches, or write a message to or from it');
  };
  steps.forEach((st, i) => {
    const at = `${path}[${i}]`;
    (Array.isArray(st?.chips) ? st.chips : []).forEach((c, k) => { if (obj(c)) named(c.node, `${at}.chips[${k}].node`, 'a chip'); });
    if (obj(st?.badges)) Object.keys(st.badges).forEach((id) => named(id, `${at}.badges.${id}`, 'a badge'));
    for (const id of [...(Array.isArray(st?.appear) ? st.appear : []), ...(Array.isArray(st?.ghost) ? st.ghost : [])]) named(id, `${at}.appear`, 'this part');
    (Array.isArray(st?.journeys) ? st.journeys : []).forEach((j, k) => {
      (Array.isArray(j?.route) ? j.route : []).forEach((id, q) => named(id, `${at}.journeys[${k}].route[${q}]`, 'a journey'));
    });
  });
}

// The entries of nodes: each names a part that a message reaches (checked by the caller); structure is refused.
function nodeOverlays(list, parts) {
  const seen = new Set();
  return list.map((e, i) => {
    const p = `$.nodes[${i}]`;
    ok(obj(e), p, 'must be an object', 'write { "id": "...", ... } with the id of a part');
    ok(text(e.id), `${p}.id`, 'must be the id of a part of the CALM file', 'name a part by its id');
    refuseKeys(e, p, REFUSED.nodes);
    ok(!seen.has(e.id), `${p}.id`, `"${e.id}" is written twice`, 'keep one entry for each part');
    seen.add(e.id);
    if (!parts.has(e.id)) {
      const near = closest(e.id, [...parts]);
      fail(`${p}.id`, `unknown part "${e.id}"; the CALM file has no part with this id`, near ? `use "${near}", the closest id, or add the part to the CALM file` : 'use an id of a part from the CALM file');
    }
    const { id, ...rest } = e;
    if (rest.kind !== undefined) rest.kind = typeof rest.kind === 'string' ? safeName(rest.kind) : rest.kind;
    return { id, rest, path: p };
  });
}

// The entries of links address message ids: a message of the flow that a step plays, written once, with its presentation.
function linkOverlays(list, known, drawn) {
  const seen = new Set();
  return list.map((e, i) => {
    const p = `$.links[${i}]`;
    ok(obj(e), p, 'must be an object', 'write { "id": "...", "label": "..." } with the id of a message, such as "t4"');
    ok(text(e.id), `${p}.id`, 'must be the id of a message of the flow, such as "t4"', 'name a message by its id');
    refuseKeys(e, p, REFUSED.links);
    if (!known.has(e.id)) {
      const near = closest(e.id, [...known]);
      fail(`${p}.id`, `unknown message "${e.id}"; the flow has no message with this id`,
        near ? `use "${near}", the closest message id` : 'use the id of a message of the flow, such as "t1"');
    }
    ok(!seen.has(e.id), `${p}.id`, `message "${e.id}" is written twice`, 'keep one entry for each message');
    seen.add(e.id);
    ok(drawn.has(e.id), `${p}.id`, `message "${e.id}" is in the flow but no step plays it, so it is not drawn`,
      'name it in a step\'s transitions, or remove the entry');
    const { id, ...rest } = e;
    if (rest.kind !== undefined) rest.kind = typeof rest.kind === 'string' ? safeName(rest.kind) : rest.kind;
    return { id, rest };
  });
}

// The notes of the CALM file a sequence diagram shows. Boundaries are not drawn, so the notes about containers are left out (ARCH_ONLY
// in calm.mjs is the precedent); a note about a flow is shown only for the flow played, found by identity (each flow keeps its own
// notes, so a flow file's notes follow it), and notes about options and interacts stay.
const NOT_IN_SEQUENCE = /^(part "[^"]*" is in two containers|container "[^"]*" has no parts and no wire)/;
function notesOfPicture(arch, flow) {
  const others = new Set(arch.flows.filter((f) => f !== flow).flatMap((f) => f.notes ?? []));
  return arch.notes.filter((n) => !others.has(n) && !NOT_IN_SEQUENCE.test(n.problem));
}

// The spec of a sequence diagram. arch: the CALM file as read (readCalm). play: the flow, its steps (already made), the sequence
// numbers the steps use, the path of the steps, the notes so far and the second file's entries (nodes, links, kinds, edgeKinds,
// traffic, legend, presentation, title). Returns the spec, marked with the CALM file's name and its notes.
export function sequenceSpec(arch, play) {
  const { flow, used, path, notes, presentation = {} } = play;
  const all = flowMessages(flow);
  const known = new Set(all.map((m) => m.id));
  checkJourneyLinks(play.steps, path, known);
  const handIds = new Set(play.steps.flatMap((st) => (Array.isArray(st?.journeys) ? st.journeys : []).flatMap((j) => (Array.isArray(j?.links) ? j.links : []))));
  const drawn = all.filter((m) => used.has(m.n) || handIds.has(m.id));
  ok(drawn.length > 0, path, `the steps of "${flow.name}" draw no message, so there is no sequence to draw`,
    'name a transition whose relationship joins two parts in a step, or write journeys with links');

  // Participants: the parts at the ends of the drawn messages, in order of first appearance.
  const at = new Map();
  for (const m of drawn) for (const p of [m.from, m.to]) if (!at.has(p)) at.set(p, at.size);
  const parts = new Set(arch.cards.map((c) => c.id));
  checkPartRefs(play.steps, path, at, parts);
  const ov = nodeOverlays(play.nodes, parts);
  for (const o of ov) ok(at.has(o.id), `${o.path}.id`, `part "${o.id}" is in no message of this sequence, so it is no participant`, 'write a message to or from it, or remove the entry');
  const overlay = new Map(ov.map((o) => [o.id, o.rest]));
  const authoredSize = new Set(ov.filter((o) => Object.hasOwn(o.rest, 'size')).map((o) => o.id));

  // The kinds of the nodes are the built-in look with the overlay laid over it; sizes follow from the texts and the look.
  const draft = draftOf(arch);
  const kinds = laidMap(draft.kinds, play.kinds ?? {});
  const laid = draft.nodes.filter((n) => at.has(n.id)).map(({ group, ...n }) => (overlay.has(n.id) ? { ...n, ...overlay.get(n.id) } : n));
  const sized = sizedNodes(laid, authoredSize, kinds);
  const rank = (n) => (typeof n.order === 'number' ? n.order : Infinity);
  const ranked = [...sized].sort((a, b) => (rank(a) === rank(b) ? at.get(a.id) - at.get(b.id) : rank(a) < rank(b) ? -1 : 1));
  const nodes = ranked.map((n, i) => ({ ...n, order: i + 1 }));
  const column = new Map(nodes.map((n, i) => [n.id, i]));
  const pitch = Math.max(...nodes.map((n) => n.size[0])) + GAP;

  // Messages: a label is the description when it fits over the arrow, else the sequence number (listed in one note).
  const entries = linkOverlays(play.links, known, new Set(drawn.map((m) => m.id)));
  const authoredLinks = new Map(entries.map((e) => [e.id, e.rest]));
  const tooLong = [];
  const labelOf = (m) => {
    if (!m.desc) return String(m.n);
    const w = textWidth(m.desc, 12), span = m.from === m.to ? 0 : Math.abs(column.get(m.from) - column.get(m.to));
    const fits = w <= LABEL_MAX && (span === 0 || w + LABEL_ROOM <= span * pitch);
    if (!fits) tooLong.push(m.id);
    return fits ? m.desc : String(m.n);
  };
  const messages = drawn.map((m) => {
    const rest = authoredLinks.get(m.id) ?? {};
    return { id: m.id, from: m.from, to: m.to, kind: m.back ? 'answer' : 'link', ...(rest.label === undefined ? { label: labelOf(m) } : {}), ...rest };
  });
  if (tooLong.length) notes.push({ path: '$.links', problem: `descriptions too long for their arrows: ${tooLong.join(', ')}; those arrows show their sequence numbers`,
    fix: 'write short labels under links in the second file, by message id, such as { "id": "t4", "label": "keep the goods" }' });

  const usedKinds = new Set(messages.map((l) => l.kind));
  const edgeKinds = pick(laidMap(EDGE, play.edgeKinds ?? {}), usedKinds, new Set(Object.keys(play.edgeKinds ?? {})));
  const steps = play.steps.map((s) => (s.focus === undefined ? { ...s, focus: true } : s));
  const { traffic, legend } = trafficFor(steps, play.traffic, play.legend);
  const usedNodeKinds = new Set(nodes.map((n) => n.kind));
  const out = {
    version: 1, ...presentation, diagram: 'sequence',
    title: play.title,
    kinds: pick(kinds, usedNodeKinds, new Set(Object.keys(play.kinds ?? {}))),
    edgeKinds, traffic, legend,
    nodes, links: messages, steps,
  };
  Object.defineProperty(out, CALM, { value: { file: arch.file, notes: [...notesOfPicture(arch, flow), ...notes], unusedDrawn: false }, enumerable: true });
  return out;
}
