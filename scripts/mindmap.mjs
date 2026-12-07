// Two-sided mind map: the first-level branches alternate right and left of the root. Each side is laid out as an
// ordinary left-to-right tree by the layered layout; the left side is mirrored and joined to the root.
export const sideOf = (spec) => { // node id -> 'right' | 'left' for every node but the root
  const kids = {}, side = {}, root = spec.nodes.find((n) => n.parent === undefined);
  for (const n of spec.nodes) (kids[n.parent] ||= []).push(n);
  (kids[root.id] || []).forEach((n, i) => { side[n.id] = n.side ?? (i % 2 ? 'left' : 'right'); });
  const walk = (id) => (kids[id] || []).forEach((c) => { side[c.id] ??= side[id]; walk(c.id); });
  (kids[root.id] || []).forEach((c) => walk(c.id));
  return side;
};

export async function mindLayout(spec, lay) {
  const side = sideOf(spec), root = spec.nodes.find((n) => n.parent === undefined);
  const half = async (which) => {
    const nodes = spec.nodes.filter((n) => n.id === root.id || side[n.id] === which).map((n) => structuredClone(n));
    const ids = new Set(nodes.map((n) => n.id));
    const links = spec.links.filter((l) => ids.has(l.from.split('.')[0]) && ids.has(l.to.split('.')[0]));
    const r = nodes.find((n) => n.id === root.id);
    r.ports = r.ports.filter((p) => links.some((l) => l.from.endsWith('.' + p.split(':')[1])));
    return { ...spec, side: 'right', nodes, links: structuredClone(links), groups: [] };
  };
  const [rs, ls] = [await half('right'), await half('left')];
  if (!ls.links.length) return lay(rs);
  const [R, L] = [await lay(rs), await lay(ls)];
  // mirror the left half, then slide it so both copies of the root coincide
  const mirror = (x, w = 0) => -x - w;
  const rr = R.nodes[root.id], lr = L.nodes[root.id];
  const dx = rr.x - mirror(lr.x, lr.w), dy = rr.y - lr.y;
  const geo = { nodes: {}, groups: {}, edges: {}, labels: {}, width: 0, height: 0 };
  for (const [id, g] of Object.entries(R.nodes)) geo.nodes[id] = { ...g };
  for (const [id, g] of Object.entries(L.nodes)) if (id !== root.id) geo.nodes[id] = { x: mirror(g.x, g.w) + dx, y: g.y + dy, w: g.w, h: g.h };
  Object.assign(geo.edges, R.edges);
  for (const [id, pts] of Object.entries(L.edges)) geo.edges[id] = pts.map(([x, y]) => [mirror(x) + dx, y + dy]);
  for (const [id, g] of Object.entries(R.labels)) geo.labels[id] = g;
  for (const [id, g] of Object.entries(L.labels)) geo.labels[id] = { ...g, x: mirror(g.x, g.w) + dx, y: g.y + dy };
  const all = Object.values(geo.nodes);
  geo.width = Math.max(...all.map((g) => g.x + g.w)); geo.height = Math.max(...all.map((g) => g.y + g.h));
  return geo;
}
