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
  for (const l of spec.links) {
    const a = geo.nodes[l.from], b = geo.nodes[l.to], ay = a.y + a.h / 2, by = b.y + b.h / 2, x1 = a.x + a.w, x2 = b.x;
    if (x2 - x1 >= 24 || ay === by) { // room to leave the right edge and enter the left edge
      const mx = Math.max(x1 + 6, Math.min((x1 + x2) / 2, x2 - 22)); // keep a straight run for the arrowhead
      geo.edges[l.id] = ay === by ? [[x1, ay], [x2, by]] : [[x1, ay], [mx, ay], [mx, by], [x2, by]];
    } else { // back to back: leave the bottom of the first bar and enter the top of the second
      const down = b.y > a.y, ex = x1 - 12, ix = x2 + 12, y1 = down ? a.y + a.h : a.y, y2 = down ? b.y : b.y + b.h;
      geo.edges[l.id] = [[ex, y1], [ex, y1 + (y2 - y1) * 0.4], [ix, y1 + (y2 - y1) * 0.4], [ix, y2]];
    }
  }
  return geo;
}
export const fits = (n, spec) => textWidth(n.title, 13) <= barSize(n, spec)[0] - 20;
