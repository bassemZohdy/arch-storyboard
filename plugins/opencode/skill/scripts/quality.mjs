// Layout quality counts for one built diagram. Report only: the build checks in build.mjs still decide pass or fail.
const segs = (pts) => pts.slice(1).map((q, i) => [pts[i], q]);
const cross = ([a, b], [c, d]) => { // proper crossing of two axis-parallel or diagonal segments, shared endpoints excluded
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
const inside = (p, r) => p[0] > r.x + 1 && p[0] < r.x + r.w - 1 && p[1] > r.y + 1 && p[1] < r.y + r.h - 1;
const through = ([p, q], r) => { // segment passes through the box interior (sampled; segments are orthogonal)
  for (let t = 0; t <= 1; t += .05) if (inside([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], r)) return true;
  return false;
};

// edges: [{id, a, b, pts}], nodes: {id: {group}}, groups: {id: box}, dir: ELK direction
export function layoutQuality({ edges, nodeGroup, groups, direction = 'RIGHT', sequence = false }) {
  let crossings = 0;
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const [e, f] = [edges[i], edges[j]];
    if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
    for (const s of segs(e.pts)) for (const t of segs(f.pts)) if (cross(s, t)) crossings++;
  }
  const axis = direction === 'DOWN' || direction === 'UP' ? 1 : 0, sign = direction === 'LEFT' || direction === 'UP' ? -1 : 1;
  const againstFlow = sequence ? 0 : edges.filter((e) => e.a !== e.b && (e.pts.at(-1)[axis] - e.pts[0][axis]) * sign < -1).length;
  const bends = edges.reduce((n, e) => n + Math.max(0, e.pts.length - 2), 0);
  // A link passes through a group box when a segment runs through its interior and neither end card belongs to that group.
  const groupPass = sequence ? 0 : edges.filter((e) => Object.entries(groups).some(([g, box]) =>
    nodeGroup[e.a] !== g && nodeGroup[e.b] !== g && segs(e.pts).some((s) => through(s, box)))).length;
  return { crossings, againstFlow, bends, groupPass };
}
