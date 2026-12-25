// Folded and closed boundaries: the geometry the page and the export share. build.mjs inlines this file into the page
// (its `export` keywords are stripped), so every function must stay self-contained.
// A folded boundary keeps its title strip; a boundary the spec closes in a step keeps its whole box instead.
export const FOLD_H = 28;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// Top of a folded boundary's title strip.
export const stripY = (g) => Math.max(g.y + 1, g.titleY - 17);
// The box a wire is cut at (its whole group box) and the box it is drawn to (the strip, or the whole box when closed).
export function boxesOf(g) {
  const box = { x0: g.x, x1: g.x + g.w, y0: g.y, y1: g.y + g.h }, y0 = stripY(g);
  return { box, strip: g.closed?.length ? box : { ...box, y0, y1: y0 + FOLD_H } };
}
// The part of a polyline outside `box`, cut where it first enters the box. The visible end is kept and the cut point is
// moved onto `strip` (the same as `box` for a closed boundary). Returns null when the line misses the box.
export function cutToBox(pts, box, strip = box) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [p, q] = [pts[i], pts[i + 1]];
    let lo = 0, hi = 1;
    for (const [pv, qv, a, b] of [[p[0], q[0], box.x0, box.x1], [p[1], q[1], box.y0, box.y1]]) {
      const d = qv - pv;
      if (Math.abs(d) < 1e-9) { if (pv < a || pv > b) { lo = 2; break; } continue; }
      let t0 = (a - pv) / d, t1 = (b - pv) / d; if (t0 > t1) [t0, t1] = [t1, t0];
      lo = Math.max(lo, t0); hi = Math.min(hi, t1);
    }
    if (lo > hi || lo > 1 || lo < 0) continue;
    const P = [p[0] + (q[0] - p[0]) * lo, p[1] + (q[1] - p[1]) * lo];
    const Q = [clamp(P[0], strip.x0, strip.x1), clamp(P[1], strip.y0, strip.y1)];
    const out = pts.slice(0, i + 1).map((v) => [...v]);
    const moved = Math.abs(Q[0] - P[0]) > 1e-6 || Math.abs(Q[1] - P[1]) > 1e-6;
    if (Math.abs(p[1] - q[1]) < 1e-9 && Math.abs(Q[1] - P[1]) > 1e-6) {
      if (i > 0 && Math.abs(pts[i - 1][0] - p[0]) < 1e-9) { out[i] = [p[0], Q[1]]; out.push([P[0], Q[1]]); } // slide the last run onto the strip
      else { const mx = (p[0] + P[0]) / 2; out.push([mx, p[1]], [mx, Q[1]], [P[0], Q[1]]); } // no run to slide: jog half way, then enter the side of the strip
    } else { out.push(P); if (moved) out.push(Q); }
    return out;
  }
  return null;
}
// A wire with folded ends: cut where it enters the boundary at each folded end (fa, fb are boundary ids or null).
// `boxes(id)` gives the boxes of a boundary (boxesOf).
export function foldWire(pts, fa, fb, boxes) {
  let out = pts;
  if (fb) { const { box, strip } = boxes(fb); out = cutToBox(out, box, strip); }
  if (out && fa) { const { box, strip } = boxes(fa); const r = cutToBox([...out].reverse(), box, strip); out = r && r.reverse(); }
  return out;
}
// Where a wire's label is drawn, as the centre of its box. A label whose box does not touch a folded or closed box (`boxes`,
// each {x0,x1,y0,y1}) stays where the build put it. One that does is moved onto the longest segment of the cut wire: a
// `beside` label (no background) sits 2 px above a horizontal segment, or right of a vertical one; any other stays centred on it.
export function labelCentre(lb, pts, boxes) {
  const home = [lb.x + lb.w / 2, lb.y + lb.h / 2];
  if (!boxes.some((b) => lb.x < b.x1 && lb.x + lb.w > b.x0 && lb.y < b.y1 && lb.y + lb.h > b.y0)) return home;
  let best = -1, p = pts[0], q = pts[0];
  pts.slice(1).forEach((r, i) => { const l = Math.hypot(r[0] - pts[i][0], r[1] - pts[i][1]); if (l > best) { best = l; p = pts[i]; q = r; } });
  const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  if (!lb.beside) return mid;
  return Math.abs(p[1] - q[1]) < 1e-9 ? [mid[0], mid[1] - 2 - lb.h / 2] : [mid[0] + 4 + lb.w / 2, mid[1]];
}
// A boundary a step shows: its `from` is reached and the step is not in its `hidden` list (TASK-197). A fold or a closed box
// applies only to a shown boundary, so a folded one that a step hides keeps no box to reopen and folds again when it returns.
export const groupShown = (g, step) => step >= (g.from || 1) && !(g.hidden || []).includes(step);
// The folds that apply at a step: the ids in `ids` whose boundary the step shows (groups: the spec's boundaries).
export function shownFolds(groups, step, ids) { return new Set([...ids].filter((id) => { const g = groups.find((x) => x.id === id); return !!g && groupShown(g, step); })); }
// Which cards and boundaries a set of collapsed boundaries hides. groups: [{ id, members, kids }] (kids are nested boundaries).
export function hiddenIds(groups, collapsed) {
  const nodes = new Set(), kids = new Set();
  for (const g of groups) if (collapsed.has(g.id)) { g.members.forEach((m) => nodes.add(m)); g.kids.forEach((k) => kids.add(k)); }
  return { nodes, groups: kids };
}
// The outermost collapsed boundary that holds this card (null when the card shows).
export function foldedIn(groups, collapsed, id) {
  let best = null;
  for (const g of groups) if (collapsed.has(g.id) && g.members.includes(id) && (!best || g.w >= best.w)) best = g;
  return best ? best.id : null;
}
// A wire is hidden only when both ends fold into the same boundary.
export function hiddenEdge(groups, collapsed, a, b) { const f = foldedIn(groups, collapsed, a); return !!f && f === foldedIn(groups, collapsed, b); }
// The path each wire is drawn on when `closed` (a set of boundary ids) is closed: the cut path, or null when the wire is hidden.
// edges: [{ id, a, b, pts }] as the build bakes them.
export function drawnPaths(groups, closed, edges) {
  const boxes = (id) => boxesOf(groups.find((g) => g.id === id));
  return new Map(edges.map((e) => [e.id, hiddenEdge(groups, closed, e.a, e.b) ? null : foldWire(e.pts, foldedIn(groups, closed, e.a), foldedIn(groups, closed, e.b), boxes)]));
}
