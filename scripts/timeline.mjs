// Timeline (Gantt-style) diagrams: a bar per task on a time axis, one row per `row`. No ELK; positions follow from the numbers.
import { textWidth } from './metrics.mjs';
import { badgesOf } from './badges.mjs';

export const UNIT = 44, BAR_H = 36, ROW_GAP = 36, AXIS_H = 24, AXIS_GAP = 10;
export const unitOf = (spec) => spec.unit || UNIT;
export const barSize = (n, spec) => [Math.max(20, Math.round((n.end - n.start) * unitOf(spec))), BAR_H];

// Adds the axis cells as plain nodes so the page draws them with the same code as every other node.
export function expandTimeline(spec) {
  const lo = Math.min(...spec.nodes.map((n) => n.start)), hi = Math.max(...spec.nodes.map((n) => n.end)), u = unitOf(spec);
  spec.kinds = { axis: { color: '#94a3b8' }, ...(spec.kinds || {}) };
  for (let t = Math.floor(lo), i = 0; t < hi; t++, i++) {
    const title = spec.axis?.labels?.[i] ?? String(t);
    spec.nodes.push({ id: `_t${i}`, kind: 'axis', title, sub: [], size: [u - 4, AXIS_H], layer: 0, ports: [], shape: 'terminal', axis: true, start: t + .045, end: t + 1 - .045, row: -1, from: 1 });
  }
  return spec;
}

export function timeline(spec) {
  const lo = Math.floor(Math.min(...spec.nodes.filter((n) => !n.axis).map((n) => n.start))), u = unitOf(spec), geo = { nodes: {}, groups: {}, edges: {}, labels: {} };
  // A badge pokes 12 px above its bar: a bar in the first row with one needs more than the plain gap under the axis.
  const gap = spec.nodes.some((n) => !n.axis && n.row === 0 && badgesOf(spec, n).size) ? AXIS_GAP + 14 : AXIS_GAP;
  for (const n of spec.nodes) {
    const [w, h] = n.size;
    geo.nodes[n.id] = { x: (n.start - lo) * u, y: n.axis ? 0 : AXIS_H + gap + n.row * (BAR_H + ROW_GAP), w, h };
  }
  const verticals = [];
  for (const l of spec.links) {
    const a = geo.nodes[l.from], b = geo.nodes[l.to], ay = a.y + a.h / 2, by = b.y + b.h / 2, x1 = a.x + a.w, x2 = b.x;
    if (x2 - x1 >= 24 || ay === by) { // room to leave the right edge and enter the left edge
      const lo = x1 + 6, hi = Math.max(lo, x2 - 22), mid = Math.max(lo, Math.min((x1 + x2) / 2, hi)); // keep a straight run for the arrowhead
      // Two links must not run their vertical hop on one line: slide this one sideways until no placed hop is within 8 px.
      const [y0, y1] = [Math.min(ay, by), Math.max(ay, by)];
      const clash = (x) => verticals.some((v) => Math.abs(v.x - x) < 8 && v.y0 < y1 && y0 < v.y1);
      const mx = ay === by ? mid : [0, -10, 10, -20, 20, -30, 30].map((d) => mid + d).find((x) => x >= lo && x <= hi && !clash(x)) ?? mid;
      if (ay !== by) verticals.push({ x: mx, y0, y1 });
      geo.edges[l.id] = ay === by ? [[x1, ay], [x2, by]] : [[x1, ay], [mx, ay], [mx, by], [x2, by]];
    } else { // back to back: leave the bottom of the first bar and enter the top of the second
      const down = b.y > a.y, y1 = down ? a.y + a.h : a.y, y2 = down ? b.y : b.y + b.h, ym = y1 + (y2 - y1) * 0.4;
      const span = (u, v) => ({ y0: Math.min(u, v), y1: Math.max(u, v) });
      const clash = (x, s) => verticals.some((v) => Math.abs(v.x - x) < 8 && v.y0 < s.y1 && s.y0 < v.y1);
      // Slide each leg sideways until it is clear of the hops already placed; stay over its own bar.
      const pick = (x0, lo, hi, s) => [0, -10, 10, -20, 20, -30, 30].map((d) => x0 + d).find((x) => x > lo && x < hi && !clash(x, s)) ?? x0;
      const ex = pick(x1 - 12, a.x + 4, x1 - 2, span(y1, ym)), ix = pick(x2 + 12, x2 + 2, b.x + b.w - 4, span(ym, y2));
      verticals.push({ x: ex, ...span(y1, ym) }, { x: ix, ...span(ym, y2) });
      geo.edges[l.id] = [[ex, y1], [ex, ym], [ix, ym], [ix, y2]];
    }
  }
  return geo;
}
export const fits = (n, spec) => textWidth(n.title, 13) <= barSize(n, spec)[0] - 20;
