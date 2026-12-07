// Swimlane flows: a process whose steps sit in named lanes (one band per actor), read left to right.
// Own layout, no ELK: a step's column comes from the links, its row from its lane, so hand-offs are the vertical hops.
import { assignLayers } from './relations.mjs';
import { centredLabel, labelW } from './layout.mjs'; // circular, but only used when a layout runs

export const GAP = 64, LANE_TOP = 36, ROW_GAP = 16, LANE_PAD = 14, X0 = 14;

export const swimlane = {
  noun: 'step', flat: true, flow: true, orphans: true, bands: true, budget: { nodes: 24, links: 36 },
  prep(s) {
    if (!Array.isArray(s.nodes) || !Array.isArray(s.links)) return;
    s.nodes.forEach((n) => { if (n && typeof n === 'object') { n.sub ??= []; n.ports ??= []; n.size ??= [150, 48]; n.row ??= 0; } });
    assignLayers(s);
  },
  spec(s, ok) {
    ok(s.gap === undefined || (typeof s.gap === 'number' && s.gap >= 30), '$.gap', 'must be a number of at least 30', 'give the pixels between columns, or omit it');
    ok(Array.isArray(s.lanes) && s.lanes.length >= 2, '$.lanes', 'a swimlane diagram needs at least two lanes', 'list lanes like [{"id":"agent","title":"Support agent"}]');
    const seen = new Set();
    s.lanes.forEach((l, i) => {
      ok(l && typeof l.id === 'string' && !seen.has(l.id), `$.lanes[${i}].id`, 'missing or duplicate lane id', 'use a unique string id');
      seen.add(l.id);
      ok(l.from === undefined || (Number.isInteger(l.from) && l.from >= 1), `$.lanes[${i}].from`, 'must be a step number', 'use a step number from 1 upward or omit it');
      ok(typeof l.title === 'string' && l.title.length, `$.lanes[${i}].title`, 'must be a non-empty string', 'add the actor or team name');
    });
  },
  after(s, warn) {
    s.lanes.forEach((l, i) => { if (!s.nodes.some((n) => n.lane === l.id)) warn(`$.lanes[${i}]`, `lane "${l.id}" has no steps`, 'add a step to it or delete the lane'); });
  },
  node(n, s, p, ok) {
    ok(typeof n.lane === 'string' && s.lanes.some((l) => l.id === n.lane), `${p}.lane`, `unknown lane "${n.lane}"`, `use one of ${s.lanes.map((l) => l.id).join(', ')}`);
    ok(Number.isInteger(n.row) && n.row >= 0, `${p}.row`, 'must be a non-negative integer', 'use 0, or 1 to stack a second step in the same lane and column');
  },
  nodes(s, ok) {
    s.nodes.forEach((n, i) => s.nodes.slice(i + 1).forEach((m, j) => ok(n.lane !== m.lane || n.layer !== m.layer || n.row !== m.row,
      `$.nodes[${i + 1 + j}].row`, `steps "${n.id}" and "${m.id}" share lane ${n.lane}, column ${n.layer} and row ${n.row}`, 'give one a different row, or another layer')));
  },
  // Lanes become the page's group bands; every step joins its lane's band.
  expand(spec) {
    spec.groups = spec.lanes.map((l) => ({ id: l.id, title: l.title, icon: l.icon, titleTop: true, ...(l.from ? { from: l.from } : {}) }));
    spec.nodes.forEach((n) => { n.group = n.lane; });
    return spec;
  },
};

export function swimlaneLayout(spec) {
  const GAP = spec.gap ?? 64;
  const H = Math.max(...spec.nodes.map((n) => n.size[1])), cols = Math.max(...spec.nodes.map((n) => n.layer)) + 1;
  const colW = Array.from({ length: cols }, (_, c) => Math.max(0, ...spec.nodes.filter((n) => n.layer === c).map((n) => n.size[0])));
  const colX = []; colW.reduce((x, w, c) => { colX[c] = x; return x + w + GAP; }, X0);
  const width = colX[cols - 1] + colW[cols - 1] + X0;
  const rows = Object.fromEntries(spec.lanes.map((l) => [l.id, 1 + Math.max(0, ...spec.nodes.filter((n) => n.lane === l.id).map((n) => n.row))]));
  const laneY = {}, laneH = {}; let y = 0;
  for (const l of spec.lanes) { laneY[l.id] = y; laneH[l.id] = LANE_TOP + rows[l.id] * (H + ROW_GAP) - ROW_GAP + LANE_PAD; y += laneH[l.id] + 6; }
  const geo = { nodes: {}, groups: {}, edges: {}, labels: {} };
  for (const l of spec.lanes) geo.groups[l.id] = { x: 0, y: laneY[l.id], w: width, h: laneH[l.id] };
  for (const n of spec.nodes) geo.nodes[n.id] = { x: colX[n.layer] + (colW[n.layer] - n.size[0]) / 2, y: laneY[n.lane] + LANE_TOP + n.row * (H + ROW_GAP) + (H - n.size[1]) / 2, w: n.size[0], h: n.size[1] };
  const ref = (r) => String(r).split('.')[0], byId = Object.fromEntries(spec.nodes.map((n) => [n.id, n]));
  const into = {}; // links entering each column, so their vertical hops do not share one line
  const afterN = {};
  spec.links.forEach((l) => { const t = byId[ref(l.to)]; (into[t.layer] ||= []).push(l.id); });
  for (const l of spec.links) {
    const f = byId[ref(l.from)], t = byId[ref(l.to)], a = geo.nodes[f.id], b = geo.nodes[t.id], ay = a.y + a.h / 2, by = b.y + b.h / 2;
    if (t.layer > f.layer) {
      // Hop in the gap before the target; if the run along the source's row would cross a card, hop right after the source instead.
      const hit = (y) => spec.nodes.some((m) => m.layer > f.layer && m.layer < t.layer && geo.nodes[m.id].y - 4 < y && y < geo.nodes[m.id].y + geo.nodes[m.id].h + 4);
      const after = ay !== by && t.layer - f.layer > 1 && hit(ay);
      const col = after ? f.layer + 1 : t.layer, k = (after ? (afterN[col] = (afterN[col] || 0) + 1) : into[t.layer].indexOf(l.id) + 1), n = after ? 3 : into[t.layer].length;
      // The hop stays 30 px clear of the target (a straight run for the arrowhead) and 10 px past the source column.
      const lo = colX[col] - GAP + 10, hi = colX[col] - 30, mx = n > 1 ? lo + (hi - lo) * (k - 1) / (n - 1) : hi;
      geo.edges[l.id] = ay === by ? [[a.x + a.w, ay], [b.x, by]] : [[a.x + a.w, ay], [mx, ay], [mx, by], [b.x, by]];
    } else { // back to an earlier column (rework): under the cards of both lanes' rows and back up
      const bottom = Math.max(a.y + a.h, b.y + b.h) + 30, ax = a.x + a.w / 2 + 12, bx = b.x + b.w / 2 - 12;
      geo.edges[l.id] = [[ax, a.y + a.h], [ax, bottom], [bx, bottom], [bx, b.y + b.h]];
    }
  }
  for (const l of spec.links) if (l.label) geo.labels[l.id] = centredLabel(geo.edges[l.id], labelW(l));
  geo.width = width; geo.height = y - 6;
  return geo;
}
