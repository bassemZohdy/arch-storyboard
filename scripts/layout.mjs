// Spec -> ELK graph -> flat geometry. This file only translates formats; it never invents positions.
import ELK from 'elkjs/lib/elk.bundled.js';
import { textWidth } from './metrics.mjs';

const SIDE = { E: 'EAST', W: 'WEST', N: 'NORTH', S: 'SOUTH' };
const o = (k, v) => [`org.eclipse.elk.${k}`, String(v)];
const opts = (...p) => Object.fromEntries(p);
const ordered = (list) => [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

const labelW = (l) => textWidth(l.label, 12) + 14;

// Sequence diagram: participants in a row, one message per row. No ELK; positions follow from order alone.
export function sequence(spec) {
  const P = ordered(spec.nodes), idx = Object.fromEntries(P.map((n, i) => [n.id, i]));
  const H = Math.max(...P.map((n) => n.size[1])), top = H + (spec.steps.some((s) => (s.chips || []).length) ? 58 : 34);
  const pitch = Math.max(Math.max(...P.map((n) => n.size[0])) + 36,
    ...spec.links.map((l) => l.label && idx[l.from] !== idx[l.to] ? (labelW(l) + 26) / Math.abs(idx[l.from] - idx[l.to]) : 0));
  const cx = (id) => idx[id] * pitch + pitch / 2, geo = { nodes: {}, groups: {}, edges: {}, labels: {}, life: 0 };
  P.forEach((n) => { geo.nodes[n.id] = { x: cx(n.id) - n.size[0] / 2, y: 0, w: n.size[0], h: n.size[1] }; });
  let y = top;
  for (const l of spec.links) {
    const a = cx(l.from), b = cx(l.to), self = l.from === l.to, w = l.label ? labelW(l) : 0;
    geo.edges[l.id] = self ? [[a, y], [a + 34, y], [a + 34, y + 18], [a, y + 18]] : [[a, y], [b, y]];
    if (l.label) geo.labels[l.id] = self ? { x: a + 40, y: y + 1, w, h: 16 } : { x: (a + b) / 2 - w / 2, y: y - 19, w, h: 16 };
    y += self ? 52 : 36;
  }
  geo.life = y - 12 - H;
  return geo;
}

export async function layout(spec) {
  if (spec.diagram === 'sequence') return sequence(spec);
  const mkNode = (n) => {
    const ports = n.ports.map((p) => {
      const [side, name] = p.split(':');
      const idx = n.ports.filter((q) => q.startsWith(side + ':')).indexOf(p);
      return { id: `${n.id}.${name}`, width: 1, height: 1,
        layoutOptions: opts(o('port.side', SIDE[side]), o('port.index', side === 'W' || side === 'S' ? 100 - idx : idx)) };
    });
    return { id: n.id, width: n.size[0], height: n.size[1], ports,
      layoutOptions: opts(o('portConstraints', 'FIXED_ORDER'), o('partitioning.partition', n.layer),
        ...(n.gap ? [o('spacing.individual', `org.eclipse.elk.spacing.nodeNode:${n.gap}`)] : []),
        ...(n.spread ? [o('portAlignment.default', 'DISTRIBUTED')] : [])) };
  };
  const compounds = Object.fromEntries((spec.groups || []).filter((g) => !g.spanLayers).map((g) => [g.id,
    { id: 'grp_' + g.id, children: [], edges: [], layoutOptions: opts(o('padding', `[top=26,left=10,bottom=${g.padBottom ?? 28},right=10]`), o('spacing.nodeNode', g.gapNode ?? 42), o('partitioning.partition', g.layer)) }]));
  const roots = [];
  for (const n of ordered(spec.nodes)) (compounds[n.group] ? compounds[n.group].children : roots).push(mkNode(n));
  const res = await new ELK().layout({ id: 'root',
    layoutOptions: opts(o('algorithm', 'layered'), o('direction', spec.direction || 'RIGHT'), o('edgeRouting', 'ORTHOGONAL'),
      o('hierarchyHandling', 'INCLUDE_CHILDREN'), o('partitioning.activate', 'true'),
      o('spacing.nodeNode', 26), o('spacing.edgeNodeBetweenLayers', 16), o('spacing.edgeEdgeBetweenLayers', 10),
      ['org.eclipse.elk.layered.spacing.nodeNodeBetweenLayers', '34'],
      ['org.eclipse.elk.layered.crossingMinimization.forceNodeModelOrder', 'true'],
      ['org.eclipse.elk.layered.considerModelOrder.strategy', 'NODES_AND_EDGES'],
      ['org.eclipse.elk.layered.nodePlacement.strategy', 'NETWORK_SIMPLEX'],
      ['org.eclipse.elk.layered.nodePlacement.favorStraightEdges', 'true'],
      o('padding', '[top=10,left=10,bottom=10,right=10]'), o('json.shapeCoords', 'ROOT'), o('json.edgeCoords', 'ROOT')),
    children: [...roots, ...Object.values(compounds)],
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
    if (e.labels?.[0]) geo.labels[e.id] = { x: e.labels[0].x, y: e.labels[0].y, w: e.labels[0].width, h: 16 };
    geo.edges[e.id] = [s.startPoint, ...(s.bendPoints || []), s.endPoint].map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10]);
  }
  return geo;
}
