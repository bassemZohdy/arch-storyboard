// Room for boundaries (TASK-182). A boundary that spans layers is boxed after the layout: 26 px above its cards (38 with a
// badge under its title), 12 px on the other sides, and a boundary inside another adds its own padding to the outer one.
// Where such a box comes closer than ROOM px along the flow to a card or box outside it, the space is made by moving every
// card beyond a line by the missing amount; the straight pieces that cross the line get longer. The line lies just before
// the first card of the next row and cuts no card, so each orthogonal link keeps its ends on its cards. The functions work on
// the geometry in place; build.mjs computes the boxes through the `ctx` it passes in and checks what is left.
import { centredLabel } from './layout.mjs';
import { textWidth } from './metrics.mjs';

const ROOM = 8, EPS = 0.01, PASSES = 60;
// The flow axis: y for a picture that flows down or up, x for one that flows right or left.
export const flowAxis = (direction) => (direction === 'DOWN' || direction === 'UP' ? 'y' : 'x');
const sizeOf = (a) => (a === 'x' ? 'w' : 'h');
const across = (a) => (a === 'x' ? 'y' : 'x');
const span = (r, a) => ({ lo: r[a], hi: r[a] + r[sizeOf(a)] });
const hitBy = (a, b, m) => a.x < b.x + b.w - m && b.x < a.x + a.w - m && a.y < b.y + b.h - m && b.y < a.y + a.h - m;

// How a box B stands against X along the flow. Null when they are not near across the flow, so no space helps.
// inner: the flow extent of the cards B holds (its padding may reach past X while its cards do not).
// { before, gap } when X lies before (before: true) or after the cards of B; the gap is measured from the box.
// { overlap: true } when X shares rows with the cards of B, where no line between them can help.
function nearby(B, X, f, inner) {
  const c = across(f), bc = span(B, c), xc = span(X, c);
  if (!(bc.lo - ROOM < xc.hi && xc.lo < bc.hi + ROOM)) return null;
  const bf = span(B, f), xf = span(X, f);
  if (xf.hi <= inner.lo) return { before: true, gap: bf.lo - xf.hi };
  if (inner.hi <= xf.lo) return { before: false, gap: xf.lo - bf.hi };
  return { overlap: true };
}

// The flow extent of every card, and whether a line would cut one of them.
const cutsCard = (spans, L) => spans.some((s) => s.lo < L - EPS && s.hi > L + EPS);
// The line for a box B and X before it: at or after X's far edge, and at or before B's first card, so B's top moves.
// The line for X after B: after B's last card, and at or before X's first card, so X moves and B stays.
// Returns the first such card edge that cuts no card, or null.
function lineFor(geo, ctx, B, X, near) {
  const f = ctx.flow, spans = Object.keys(geo.nodes).map((id) => span(geo.nodes[id], f));
  const mine = ctx.members(B.id).map((id) => span(geo.nodes[id], f)), theirs = X.cards.map((id) => span(geo.nodes[id], f));
  const edgeOf = (list, pick, fallback) => (list.length ? pick(...list.map((s) => s.lo)) : fallback);
  const within = near.before
    ? (v) => v >= X.r[f] + X.r[sizeOf(f)] - EPS && v <= edgeOf(mine, Math.min, B.r[f]) + EPS
    : (v) => v > edgeOf(mine, Math.max, B.r[f]) + EPS && v <= edgeOf(theirs, Math.min, X.r[f]) + EPS;
  const lines = [...new Set(spans.map((s) => s.lo))].sort((a, b) => a - b).filter(within);
  return lines.find((L) => !cutsCard(spans, L)) ?? null;
}

// The first pair that needs room, in the order of the boxes: { line, amount }, or null when no pair can be helped.
function findFix(geo, ctx) {
  const f = ctx.flow, all = Object.keys(geo.nodes), boxes = Object.keys(geo.groups);
  for (const g of boxes) {
    const B = { id: g, r: geo.groups[g] }, inside = new Set(ctx.members(g));
    const cards = [...inside].map((id) => span(geo.nodes[id], f));
    const inner = cards.length ? { lo: Math.min(...cards.map((s) => s.lo)), hi: Math.max(...cards.map((s) => s.hi)) } : span(B.r, f);
    const partners = [
      ...all.filter((id) => !inside.has(id)).map((id) => ({ id, r: geo.nodes[id], cards: [id] })),
      ...boxes.filter((h) => h !== g && !ctx.related(g, h)).map((h) => ({ id: h, r: geo.groups[h], cards: ctx.members(h) })),
    ];
    for (const X of partners) {
      const near = nearby(B.r, X.r, f, inner);
      if (!near || near.overlap || near.gap >= ROOM - EPS) continue;
      const line = lineFor(geo, ctx, B, X, near);
      if (line !== null) return { line, amount: ROOM - near.gap };
    }
  }
  return null;
}

// Moves every card and link point at or beyond the line by the amount; a box that the line runs through grows instead.
// Labels are placed again on their moved links, as the layout places them.
function shiftBeyond(geo, ctx, line, amount) {
  const f = ctx.flow, i = f === 'x' ? 0 : 1, mv = (v) => (v >= line - EPS ? v + amount : v);
  for (const r of Object.values(geo.nodes)) r[f] = mv(r[f]);
  for (const r of Object.values(geo.groups)) {
    if (r[f] >= line - EPS) r[f] += amount;
    else if (r[f] + r[sizeOf(f)] > line + EPS) r[sizeOf(f)] += amount;
  }
  for (const [id, pts] of Object.entries(geo.edges)) {
    for (const p of pts) p[i] = mv(p[i]);
    if (geo.labels[id]) geo.labels[id] = centredLabel(pts, geo.labels[id].w);
  }
}

// The unrelated boxes that overlap (more than 1 px): [a, b], or null.
function unrelatedOverlap(geo, ctx) {
  const ids = Object.keys(geo.groups);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const [a, b] = [ids[i], ids[j]];
    if (!ctx.related(a, b) && hitBy(geo.groups[a], geo.groups[b], 1)) return [a, b];
  }
  return null;
}

// Inserts the room the boxes need along the flow, pass by pass: the boxes are computed again after each move.
// ctx: { flow: 'x' | 'y', boxes(): recomputes the boxes that span layers into geo.groups, members(id): the cards inside a box,
// related(a, b): one box holds the other }. Returns the first pair of unrelated boxes that still overlap, [a, b], or null.
// Running out of passes is not an error: the pair that is left is reported like any other.
export function makeRoom(geo, ctx) {
  for (let pass = 0; pass < PASSES; pass++) {
    ctx.boxes();
    const fix = findFix(geo, ctx);
    if (!fix) break;
    shiftBeyond(geo, ctx, fix.line, fix.amount);
  }
  ctx.boxes();
  return unrelatedOverlap(geo, ctx);
}

// Room across the flow (TASK-182 review). Two unrelated boxes side by side that overlap across the flow, with cards in the
// layers both use, need the space between those cards. Where the first box's cards come first in each shared layer, the second
// box's cards in those layers get a larger gap by the missing space, and the layout runs again. A try that brings no pair closer
// is undone, with the geometry and every change layout() made to the spec: its card order, and each card's gap and ports.
const TRIES = 5, GAP = 26;
const total = (need) => [...need.values()].reduce((a, b) => a + b, 0);
// The spacing a card asks for: its written gap, or GAP px without one (layout.mjs writes a card's gap as ELK's individual spacing,
// and a card without one is spaced by the default). Between two cards the layout takes the larger of the two.
const gapOf = (n) => n.gap || GAP;

// The space each card lacks: card id -> the gap its box pair needs, for the cards of the second box in the layers both use.
// A card without a layer shares none.
function lacking(geo, ctx) {
  const c = across(ctx.flow), ids = Object.keys(geo.groups), need = new Map();
  const at = (g, l) => ctx.members(g).filter((id) => ctx.layer(id) === l).map((id) => span(geo.nodes[id], c));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    if (ctx.related(ids[i], ids[j]) || !hitBy(geo.groups[ids[i]], geo.groups[ids[j]], 1)) continue;
    const layers = [...new Set(ctx.members(ids[i]).map(ctx.layer))].filter((l) => l !== undefined);
    const shared = layers.filter((l) => at(ids[j], l).length);
    const before = (a, b) => shared.length && shared.every((l) => Math.max(...at(a, l).map((s) => s.hi)) <= Math.min(...at(b, l).map((s) => s.lo)));
    const [a, b] = before(ids[i], ids[j]) ? [ids[i], ids[j]] : before(ids[j], ids[i]) ? [ids[j], ids[i]] : [];
    if (!a) continue;
    const missing = span(geo.groups[a], c).hi - span(geo.groups[b], c).lo + ROOM;
    for (const id of ctx.members(b)) if (shared.includes(ctx.layer(id))) need.set(id, Math.max(missing, need.get(id) ?? 0));
  }
  return need;
}

// The spacing the layout gives a card before its neighbour in the layer, found from the geometry: the larger of the two gaps.
function spacingBefore(geo, ctx, byId, id) {
  const c = across(ctx.flow), layer = ctx.layer(id);
  const peers = Object.keys(geo.nodes).filter((x) => ctx.layer(x) === layer).sort((p, q) => geo.nodes[p][c] - geo.nodes[q][c]);
  const prev = peers[peers.indexOf(id) - 1];
  return Math.max(gapOf(byId.get(id)), prev === undefined ? 0 : gapOf(byId.get(prev)));
}

// What a try may change: the geometry, and in the spec the card order and each card's gap and ports (layout() reorders and
// swaps them in place, so the order is kept as a list and the ports as copies).
function snapshot(geo, nodes) {
  return { geo: { ...geo }, order: [...nodes], cards: nodes.map((n) => ({ n, hasGap: Object.hasOwn(n, 'gap'), gap: n.gap, ports: [...n.ports] })) };
}
function restore(geo, nodes, was) {
  replaceGeo(geo, was.geo);
  nodes.splice(0, nodes.length, ...was.order);
  for (const { n, hasGap, gap, ports } of was.cards) {
    if (hasGap) n.gap = gap; else delete n.gap;
    n.ports = [...ports];
  }
}
// The geometry of a layout replaces the old one key by key, so no key of the old layout stays behind.
function replaceGeo(geo, next) {
  for (const key of Object.keys(geo)) delete geo[key];
  Object.assign(geo, next);
}

// Where a boundary's title stands (TASK-191). A wire that enters the box from above can run through the title at the left of
// its title row. row: { x, hi, top, bottom }: x is today's left edge, hi the limit the title ends before (the fold caret), and
// top and bottom the band of the title row. need: the width of the icon and the title. wires: the pts of each edge. Returns the
// leftmost x from today's place where neither the icon nor the title comes within AIR px of a wire, or today's x when no wire
// runs through today's title or no such place exists before hi.
const AIR = 5;
export function freeTitleX(row, need, wires) {
  const segs = wires.flatMap((pts) => pts.slice(1).map((q, i) => [pts[i], q]));
  const inRow = segs.filter(([p, q]) => Math.min(p[1], q[1]) < row.bottom && Math.max(p[1], q[1]) > row.top)
    .map(([p, q]) => [Math.min(p[0], q[0]), Math.max(p[0], q[0])]);
  if (!inRow.some(([a, b]) => a < row.x + need && b > row.x)) return row.x;
  let x = row.x;
  for (const [a, b] of inRow.map(([a, b]) => [a - AIR, b + AIR]).sort((p, q) => p[0] - q[0])) if (x + need > a && b > x) x = b;
  return x + need <= row.hi ? x : row.x;
}
// The title of a boundary g in its box r, with its title row at titleY and the wires of the geometry (edges: id -> pts): the
// baked titleX, or {} when the title stays where it is today (x + 12). An icon adds 20 px; the capitals are reckoned as layout.mjs does.
export function movedTitle(g, titleY, r, edges) {
  const t = String(g.title ?? '').toUpperCase(), need = (g.icon ? 20 : 0) + textWidth(t, 12) + t.length * 1.5;
  const x = freeTitleX({ x: r.x + 12, hi: r.x + r.w - 30, top: titleY - 13, bottom: titleY + 4 }, need, Object.values(edges));
  return x === r.x + 12 ? {} : { titleX: Math.round(x * 100) / 100 };
}

// relayout(): lays the spec out again with the gaps set on its cards and returns the geometry.
export async function makeRoomAcross(geo, ctx, nodes, relayout) {
  let need = lacking(geo, ctx);
  for (let tries = 0; need.size && tries < TRIES; tries++) {
    const was = snapshot(geo, nodes), byId = new Map(nodes.map((n) => [n.id, n]));
    // All gaps are worked out before any is set, so each one starts from the spacing the layout really gives.
    const gaps = [...need].map(([id, missing]) => [id, spacingBefore(geo, ctx, byId, id) + missing]);
    for (const [id, gap] of gaps) byId.get(id).gap = gap;
    replaceGeo(geo, await relayout());
    ctx.boxes();
    const left = lacking(geo, ctx);
    if (total(left) >= total(need)) { restore(geo, nodes, was); return; }
    need = left;
  }
}
