// Spec -> ELK graph -> flat geometry. This file only translates formats; it never invents positions.
import { textWidth } from './metrics.mjs';
import { timeline } from './timeline.mjs';
import { typeOf } from './types.mjs';
import { segs, cross } from './quality.mjs';
import { swimlaneLayout } from './swimlane.mjs';
import { mindLayout } from './mindmap.mjs';
import { endsOf } from './markers.mjs';

const SIDE = { E: 'EAST', W: 'WEST', N: 'NORTH', S: 'SOUTH' };
const o = (k, v) => [`org.eclipse.elk.${k}`, String(v)];
const opts = (...p) => Object.fromEntries(p);
const ordered = (list) => [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

export const labelW = (l) => textWidth(l.label, 12) + 14;
// Width a boundary's title row needs: icon, letter-spaced caps text and the fold caret, plus the side padding.
export const groupTitleW = (g) => { const t = String(g.title ?? '').toUpperCase(); return 10 + (g.icon ? 22 : 0) + textWidth(t, 12) + t.length * 1.5 + 12 + 22; };

// Sequence diagram: participants in a row, one message per row. No ELK; positions follow from order alone.
// Frames and activation bars derive from the same rows: a frame reserves a 22 px tab band above its
// first message; an activation bar spans the activating message's row to the participant's last row.
// ELK sometimes leaves a 1-5 px step in the middle of a route, which draws as a kink just before an arrowhead.
// Replace the step by one straight line: slide the neighbouring bend onto the other line. End points never move.
function dejog(pts) {
  for (let i = 1; i + 2 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const k = a[0] === b[0] ? 1 : a[1] === b[1] ? 0 : -1; // k: the coordinate the step changes
    if (k < 0 || Math.abs(a[k] - b[k]) >= 6) continue;
    if (i - 1 >= 1) { pts[i - 1][k] = b[k]; pts.splice(i, 2); } // earlier bend joins the later line
    else if (i + 2 <= pts.length - 2) { pts[i + 2][k] = a[k]; pts.splice(i, 2); } // later bend joins the earlier line
    else { pts[i + 2][k] = a[k]; pts.splice(i, 2); } // both ends are ports: nudge the last one (under 6 px) so the route is one straight line
    i = 0; // start again: the route changed
  }
  return pts;
}

// An arrowhead needs a straight run of 14 px: when a route's last bend sits closer than that to the card, move the bend back.
function lengthenEnd(pts, min = 24) {
  const n = pts.length; if (n < 3) return pts;
  { // a sub-pixel jog before the end splits one straight run in two: join them, then measure the run
    const [b1, b2, end] = [pts[n - 3], pts[n - 2], pts[n - 1]], j = Math.abs(b2[1] - end[1]) <= 1 ? 0 : 1;
    if (Math.abs(b1[1 - j] - b2[1 - j]) <= 1 && Math.abs(b1[1 - j] - end[1 - j]) <= 1 && b1[j] !== b2[j] && Math.abs(b1[j] - end[j]) > Math.abs(b2[j] - end[j])) {
      b1[1 - j] = end[1 - j]; pts.splice(n - 2, 1); return lengthenEnd(pts, min);
    }
  }
  if (n < 4) return pts;
  const [b1, b2, end] = [pts[n - 3], pts[n - 2], pts[n - 1]], k = Math.abs(b2[1] - end[1]) <= 1 ? 0 : 1; // k: axis the last segment runs along
  if (Math.abs(b2[1 - k] - end[1 - k]) > 1 || b1[k] !== b2[k] || Math.abs(b2[k] - end[k]) >= 20) return pts;
  const dir = Math.sign(end[k] - b2[k]) || 1, to = end[k] - dir * min;
  const keeps = Math.sign(to - pts[n - 4][k]) === (Math.sign(b1[k] - pts[n - 4][k]) || dir); // the earlier segment must not flip direction
  if (keeps || (n === 4 && pts[0][k] === end[k])) { b1[k] = to; b2[k] = to; } // a self-loop (n 4) leaves and returns on one side: its far side moves out
  return pts;
}

// Put a label on the longest segment of its edge. Inline (a gap cut in the line) only when at least 44 px of line
// stays visible on each side; on a shorter segment it sits beside the line, so no stub is left before an arrowhead.
const VISIBLE = 44; // the arrowhead takes about 10 px of it
export function centredLabel(pts, w) {
  let best = [pts[0], pts[1]];
  const len = ([p, q]) => Math.hypot(q[0] - p[0], q[1] - p[1]);
  pts.slice(1).forEach((q, i) => { if (len([pts[i], q]) > len(best)) best = [pts[i], q]; });
  const mx = (best[0][0] + best[1][0]) / 2, my = (best[0][1] + best[1][1]) / 2, horizontal = Math.abs(best[1][1] - best[0][1]) < 1;
  if (len(best) >= w + 2 * VISIBLE) return { x: mx - w / 2, y: my - 8, w, h: 16 };
  return horizontal ? { x: mx - w / 2, y: my - 21, w, h: 16, beside: true } : { x: mx + 6, y: my - 8, w, h: 16, beside: true };
}

export function sequence(spec) {
  const P = ordered(spec.nodes), idx = Object.fromEntries(P.map((n, i) => [n.id, i]));
  const H = Math.max(...P.map((n) => n.size[1])), top = H + (spec.steps.some((s) => (s.chips || []).length) ? 58 : 34);
  const pitch = Math.max(Math.max(...P.map((n) => n.size[0])) + 36,
    ...spec.links.map((l) => l.label && idx[l.from] !== idx[l.to] ? (labelW(l) + 26) / Math.abs(idx[l.from] - idx[l.to]) : 0));
  const cx = (id) => idx[id] * pitch + pitch / 2, geo = { nodes: {}, groups: {}, edges: {}, labels: {}, life: 0 };
  P.forEach((n) => { geo.nodes[n.id] = { x: cx(n.id) - n.size[0] / 2, y: 0, w: n.size[0], h: n.size[1] }; });
  const li = Object.fromEntries(spec.links.map((l, i) => [l.id, i]));
  const band = {}; // link id -> a frame's tab band is reserved above this message row
  for (const f of spec.frames || []) band[spec.links[f.messages.map((id) => li[id]).sort((a, b) => a - b)[0]].id] = f;
  const phaseAt = {}; // link id -> the phase that opens on this message
  for (const f of spec.phases || []) phaseAt[f.messages[0]] = f;
  const PH = 34; // a phase title sits above its first message row
  let y = top;
  const rows = {}, phaseTop = {};
  for (const l of spec.links) {
    if (phaseAt[l.id]) { phaseTop[phaseAt[l.id].id] = y; y += PH; }
    if (band[l.id]) y += 22;
    const a = cx(l.from), b = cx(l.to), self = l.from === l.to, w = l.label ? labelW(l) : 0;
    rows[l.id] = y;
    geo.edges[l.id] = self ? [[a, y], [a + 34, y], [a + 34, y + 18], [a, y + 18]] : [[a, y], [b, y]];
    if (l.label) geo.labels[l.id] = self ? { x: a + 40, y: y + 1, w, h: 16 } : { x: (a + b) / 2 - w / 2, y: y - 19, w, h: 16 };
    y += self ? 52 : 36;
  }
  geo.life = y - 12 - H;
  for (const f of spec.phases || []) { // full-width bands, one per phase, with a gap before the next
    const last = spec.links.find((l) => l.id === f.messages[f.messages.length - 1]);
    geo.groups[f.id] = { x: 0, y: phaseTop[f.id], w: pitch * P.length, h: rows[last.id] + (last.from === last.to ? 24 : 10) - phaseTop[f.id] };
  }
  geo.frames = {};
  for (const f of spec.frames || []) {
    const ms = f.messages.map((id) => spec.links[li[id]]).sort((a, b) => rows[a.id] - rows[b.id]);
    const ps = new Set(ms.flatMap((m) => [m.from, m.to]));
    // A frame nested in another sits 6 px inside it, so the two outlines never run along one line.
    const inside = (a, b) => a.messages.length < b.messages.length && a.messages.every((m) => b.messages.includes(m)), nest = (spec.frames || []).filter((g) => inside(f, g)).length;
    const x1 = Math.min(...[...ps].map(cx)) - pitch / 2 + 12 + 6 * nest, x2 = Math.max(...[...ps].map(cx)) + pitch / 2 - 12 - 6 * nest;
    const last = ms[ms.length - 1], y1 = rows[ms[0].id], y2 = rows[last.id] + (last.from === last.to ? 20 : 6)
      + 6 * (spec.frames || []).filter((g) => inside(g, f) && g.messages.some((m) => m === last.id)).length; // an outer frame closes below an inner one that ends on the same message
    geo.frames[f.id] = { x: x1, y: y1 - 22, w: x2 - x1, h: y2 - y1 + 22, tabW: textWidth(f.kind + (f.label ? ' ' + f.label : ''), 12) + 16 };
  }
  const lastRow = {}; // participant id -> bottom y of its last message row
  for (const l of spec.links) {
    const bot = rows[l.id] + (l.from === l.to ? 20 : 4);
    for (const p of [l.from, l.to]) lastRow[p] = Math.max(lastRow[p] || 0, bot);
  }
  geo.bars = [];
  for (const l of spec.links) for (const p of Array.isArray(l.activate) ? l.activate : l.activate ? [l.activate] : [])
    geo.bars.push({ at: l.id, of: p, x: cx(p) - 4, y: rows[l.id] - 4, w: 8,
      h: Math.max(10, (lastRow[p] ?? rows[l.id] + 6) - rows[l.id] + 4) });
  return geo;
}

// A type with its own geometry (no ELK) is listed here; every other type uses the layered layout below.
const LAYOUTS = { sequence, timeline, swimlane: swimlaneLayout };
// True for a diagram type that draws its own geometry (no ELK layout, so no room is inserted).
export const ownGeometry = (spec) => Boolean(LAYOUTS[spec.diagram]);

// A layered spec usually leaves attachment to ELK: links name plain node ids and nodes carry no ports. Those specs
// draw bundled wires: ELK merges the links that leave one card (or arrive at one) into a trunk that splits near the
// ends, so a fan-out or fan-in reads as one wire, not several parallel ones. A spec with any hand-authored port, a
// port-qualified link end or a spread-aligned node keeps its ports instead: every link end gets its own port, and the
// untangle pass below can swap the two ports of a card whose links cross.
export function bundled(spec) {
  if (LAYOUTS[spec.diagram] || typeOf(spec).wired) return false;
  if (spec.nodes.some((n) => n.spread) || spec.nodes.some((n) => (n.ports || []).length)) return false;
  return !spec.links.some((l) => String(l.from).includes('.') || String(l.to).includes('.'));
}

// Any type that ends up with a port on every link end (the wired types via wirePorts, a layered spec via ports)
// can fix a tangle: when two links of one card cross, swap their two ports and lay out again, so the links
// leave the card in the order of where they go. Tries every tangle of a round, keeps any swap that lowers the total
// crossing count, and stops when a round helps nowhere (at most 40 re-layouts).
export async function layout(spec) {
  const own = LAYOUTS[spec.diagram];
  if (own) return own(spec);
  if (spec.diagram === 'tree' && spec.side === 'both') return mindLayout(spec, layout);
  spec.nodes.forEach((n) => { n.ports ??= []; }); // every card carries the array, linked or not
  // Lay out, then untangle: links of one card that cross swap their ports and are laid out again.
  const settle = async () => {
    let best = await elkLayout(spec), count = tangles(best, spec), tries = 0;
    for (let round = 0; round < 6 && count.length && tries < 40; round++) {
      let improved = false;
      for (const [x, ea, eb] of count) {
        if (tries >= 40) break;
        const n = spec.nodes.find((m) => m.id === x);
        const portOf = (id) => { const l = spec.links.find((k) => k.id === id), end = l.from.split('.')[0] === x ? l.from : l.to; return end.split('.')[1]; };
        const [pa, pb] = [portOf(ea), portOf(eb)], [ia, ib] = [n.ports.findIndex((p) => p.endsWith(':' + pa)), n.ports.findIndex((p) => p.endsWith(':' + pb))];
        if (ia < 0 || ib < 0 || n.ports[ia][0] !== n.ports[ib][0]) continue; // different sides cannot swap: try the next tangle (no re-layout spent)
        tries++; // the budget counts re-layouts, not tangles examined
        [n.ports[ia], n.ports[ib]] = [n.ports[ib], n.ports[ia]];
        const next = await elkLayout(spec);
        if (total(next, spec) < total(best, spec)) { best = next; count = tangles(next, spec); improved = true; break; }
        [n.ports[ia], n.ports[ib]] = [n.ports[ib], n.ports[ia]]; // no better: put the ports back and try the next tangle
      }
      if (!improved) break;
    }
    return best;
  };
  let best = await settle();
  // Crossings left between unrelated links come from the order of cards inside a layer, which the spec order fixes:
  // try swapping two cards of one layer (neither with an authored `order`) and keep a swap that removes crossings.
  if (total(best, spec)) {
    const L = spec.nodes, pairs = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) if (L[i].layer === L[j].layer && L[i].order === undefined && L[j].order === undefined && L[i].group === L[j].group) pairs.push([i, j]);
    // One swap often only moves a crossing: try up to two swaps together, at most 40 layouts, and keep the best result.
    const restore = (snap) => L.forEach((n) => { n.ports = [...snap.get(n.id)]; });
    const snap0 = new Map(L.map((n) => [n.id, [...n.ports]])); let snapBest = snap0;
    let keep = L.map((n) => n), bestOrder = keep, tries = 0;
    const swap = ([i, j]) => { [L[i], L[j]] = [L[j], L[i]]; };
    for (const p1 of pairs) for (const p2 of [null, ...pairs]) {
      if (!total(best, spec) || tries >= 40) break;
      L.splice(0, L.length, ...keep); restore(snap0); swap(p1); if (p2) swap(p2); tries++;
      const next = await settle();
      if (total(next, spec) < total(best, spec)) { best = next; bestOrder = L.map((n) => n); snapBest = new Map(L.map((n) => [n.id, [...n.ports]])); }
    }
    L.splice(0, L.length, ...bestOrder); restore(snapBest);
  }
  return best;
}
const total = (geo, spec) => spec.links.reduce((n, a, i) => n + spec.links.slice(i + 1).filter((b) => segs(geo.edges[a.id]).some((s) => segs(geo.edges[b.id]).some((t) => cross(s, t)))).length, 0);
// Pairs of links that share a card and cross each other: [card id, link id, link id].
// Only a spec where every link end names a port has ports to swap; the own-geometry types have none.
function tangles(geo, spec) {
  if (LAYOUTS[spec.diagram]) return [];
  if (!spec.links.every((l) => String(l.from).includes('.') && String(l.to).includes('.'))) return [];
  const ends = (l) => [l.from.split('.')[0], l.to.split('.')[0]], out = [];
  for (let i = 0; i < spec.links.length; i++) for (let j = i + 1; j < spec.links.length; j++) {
    const [a, b] = [spec.links[i], spec.links[j]], shared = ends(a).find((x) => ends(b).includes(x));
    if (shared && segs(geo.edges[a.id]).some((s) => segs(geo.edges[b.id]).some((t) => cross(s, t)))) out.push([shared, a.id, b.id]);
  }
  return out;
}

async function elkLayout(spec) {
  // elkjs is loaded here, not at the top: validate and types import this module but never lay out, and the engine is big.
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js');
  const mkNode = (n) => {
    const ports = n.ports.map((p) => {
      const [side, name] = p.split(':');
      const idx = n.ports.filter((q) => q.startsWith(side + ':')).indexOf(p);
      return { id: `${n.id}.${name}`, width: 1, height: 1,
        layoutOptions: opts(o('port.side', SIDE[side]), o('port.index', side === 'W' || side === 'S' ? 100 - idx : idx)) };
    });
    return { id: n.id, width: n.size[0], height: n.size[1], ports,
      // FIXED_ORDER only means something with ports to order; a port-free card leaves attachment to ELK so its
      // links can share a bundled trunk (mergeEdges cannot merge edges pinned to their own ports).
      layoutOptions: opts(...(ports.length ? [o('portConstraints', 'FIXED_ORDER')] : []), o('partitioning.partition', n.layer),
        ...(n.gap ? [o('spacing.individual', `org.eclipse.elk.spacing.nodeNode:${n.gap}`)] : []),
        ...(n.spread ? [o('portAlignment.default', 'DISTRIBUTED')] : [])) };
  };
  const compounds = Object.fromEntries((spec.groups || []).filter((g) => !g.spanLayers).map((g) => [g.id,
    { id: 'grp_' + g.id, children: [], edges: [], layoutOptions: opts(o('padding', `[top=26,left=10,bottom=${g.padBottom ?? 28},right=10]`), o('spacing.nodeNode', g.gapNode ?? 42), ['org.eclipse.elk.layered.spacing.nodeNodeBetweenLayers', String(g.gapLayer ?? 36)], o('partitioning.partition', g.layer),
      // The title row (icon, caps text, fold caret) must fit the box: ELK sizes a compound from its children only.
      o('nodeSize.constraints', 'MINIMUM_SIZE'), o('nodeSize.minimum', `(${Math.ceil(groupTitleW(g))}, 0)`)) }]));
  const roots = [], top = [];
  for (const g of spec.groups || []) if (!g.spanLayers) (compounds[g.parent] ? compounds[g.parent].children : top).push(compounds[g.id]); // nested groups sit inside their parent
  for (const n of ordered(spec.nodes)) (compounds[n.group] ? compounds[n.group].children : roots).push(mkNode(n));
  const res = await new ELK().layout({ id: 'root',
    layoutOptions: opts(o('algorithm', 'layered'), o('direction', spec.direction || 'RIGHT'), o('edgeRouting', 'ORTHOGONAL'),
      o('hierarchyHandling', 'INCLUDE_CHILDREN'), o('partitioning.activate', typeOf(spec).nested ? 'false' : 'true'),
      ...(bundled(spec) ? [o('layered.mergeEdges', 'true')] : []),
      o('spacing.nodeNode', 26), o('spacing.edgeNode', 30), o('spacing.edgeNodeBetweenLayers', 16), o('spacing.edgeEdgeBetweenLayers', 10),
      ['org.eclipse.elk.layered.spacing.nodeNodeBetweenLayers', String(typeOf(spec).layerGap ?? 34)],
      ['org.eclipse.elk.layered.crossingMinimization.forceNodeModelOrder', 'true'],
      ['org.eclipse.elk.layered.considerModelOrder.strategy', 'NODES_AND_EDGES'],
      ['org.eclipse.elk.layered.nodePlacement.strategy', 'NETWORK_SIMPLEX'],
      ['org.eclipse.elk.layered.nodePlacement.favorStraightEdges', 'true'],
      o('padding', '[top=10,left=10,bottom=10,right=10]'), o('json.shapeCoords', 'ROOT'), o('json.edgeCoords', 'ROOT')),
    children: [...roots, ...top],
    edges: spec.links.map((l) => ({ id: l.id, sources: [l.from], targets: [l.to],
      labels: l.label ? [{ id: l.id + '.label', text: l.label, width: labelW(l), height: 16, layoutOptions: opts(o('edgeLabels.inline', 'true')) }] : [] })) });

  const geo = { nodes: {}, groups: {}, edges: {}, labels: {}, width: res.width, height: res.height };
  const walk = (list) => list.forEach((c) => {
    if (c.id.startsWith('grp_')) { geo.groups[c.id.slice(4)] = { x: c.x, y: c.y, w: c.width, h: c.height }; walk(c.children); return; }
    geo.nodes[c.id] = { x: c.x, y: c.y, w: c.width, h: c.height };
  });
  walk(res.children);
  for (const c of [res, ...res.children]) for (const e of c.edges || []) {
    const s = e.sections[0];
    let pts = lengthenEnd(dejog([s.startPoint, ...(s.bendPoints || []), s.endPoint].map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10])));
    const link = spec.links.find((l) => l.id === e.id);
    if (link && endsOf(spec.edgeKinds?.[link.kind] || {}).start !== 'none') pts = lengthenEnd(pts.reverse()).reverse(); // a start marker needs its straight run too
    geo.edges[e.id] = pts;
    if (e.labels?.[0]) geo.labels[e.id] = centredLabel(geo.edges[e.id], labelW(spec.links.find((l) => l.id === e.id)));
  }
  return geo;
}
