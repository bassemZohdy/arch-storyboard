// Room for boundaries (TASK-182). A boundary that spans layers is boxed after the layout: 26 px above its cards (38 with a
// badge under its title), 12 px on the other sides, and a boundary inside another adds its own padding to the outer one.
// Where such a box comes closer than ROOM px along the flow to a card or box outside it, the space is made by moving every
// card beyond a line by the missing amount; the straight pieces that cross the line get longer. The line lies just before
// the first card of the next row and cuts no card, so each orthogonal link keeps its ends on its cards. The functions work on
// the geometry in place; build.mjs computes the boxes through the `ctx` it passes in and checks what is left.
import { centredLabel } from './layout.mjs';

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

// Inserts the room the boxes need, pass by pass: the boxes are computed again after each move.
// ctx: { flow: 'x' | 'y', boxes(): recomputes the boxes that span layers into geo.groups, members(id): the cards inside a box,
// related(a, b): one box holds the other }. Returns { overlap: [a, b] | null, exhausted: boolean }.
export function makeRoom(geo, ctx) {
  for (let pass = 0; pass < PASSES; pass++) {
    ctx.boxes();
    const fix = findFix(geo, ctx);
    if (!fix) return { overlap: unrelatedOverlap(geo, ctx), exhausted: false };
    shiftBeyond(geo, ctx, fix.line, fix.amount);
  }
  return { overlap: null, exhausted: true };
}
