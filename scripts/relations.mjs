// Helpers shared by the entity and class types: a column or row for each node from the links, and one edge kind
// per relationship (its colour from a base kind, its two ends and dash from the relationship).

// Nodes without a layer go one step after what points at them (longest path; a cycle stops the climb).
// `flow(link)` gives the [from, to] node ids in the direction the picture runs. Maps, not objects: an id such as
// `constructor` is an ordinary id here, not an inherited member.
export function assignLayers(s, flow = (l) => [l.from, l.to]) {
  const fixed = new Map(s.nodes.filter((n) => Number.isInteger(n.layer)).map((n) => [n.id, n.layer]));
  const lay = new Map(s.nodes.filter((n) => !Number.isInteger(n.layer)).map((n) => [n.id, 0]));
  const all = (s.links || []).map(flow).filter(([a, b]) => typeof a === 'string' && typeof b === 'string' && a !== b);
  // A link that closes a cycle (a rework loop, a retry) points back to a column already placed; left in, it would push
  // every step of the loop one column right on each pass. Depth-first from the steps in order finds those links.
  const out = new Map();
  for (const e of all) out.set(e[0], [...(out.get(e[0]) || []), e]);
  const state = new Map(), back = new Set();
  const dfs = (id) => { state.set(id, 1); for (const e of out.get(id) || []) { if (state.get(e[1]) === 1) back.add(e); else if (!state.get(e[1])) dfs(e[1]); } state.set(id, 2); };
  for (const n of s.nodes) if (!state.get(n.id)) dfs(n.id);
  const edges = all.filter((e) => !back.has(e));
  for (let pass = 0; pass < s.nodes.length; pass++) {
    let moved = false;
    for (const [a, b] of edges) {
      if (!lay.has(b)) continue;
      const from = lay.has(a) ? lay.get(a) : fixed.get(a) ?? 0;
      if (lay.get(b) < from + 1) { lay.set(b, from + 1); moved = true; }
    }
    if (!moved) break;
  }
  for (const n of s.nodes) if (!Number.isInteger(n.layer)) n.layer = lay.get(n.id);
}

// One port per link end, so links that meet a card do not share an attachment point (and their end markers do not
// overlap). `down`: the picture runs top to bottom. `flow(link)` gives [from, to] ids in the direction of the picture.
// The ports a node was validated with are replaced; the links are rewritten to name them.
export function wirePorts(spec, { down = false, flow = (l) => [l.from, l.to] } = {}) {
  const byId = Object.fromEntries(spec.nodes.map((n) => [n.id, n]));
  spec.nodes.forEach((n) => { n.ports = []; });
  for (const l of spec.links) {
    const [a, b] = flow(l);
    byId[a].ports.push(`${down ? 'S' : 'E'}:o_${l.id}`); byId[b].ports.push(`${down ? 'N' : 'W'}:i_${l.id}`);
    l.from = `${a}.o_${l.id}`; l.to = `${b}.i_${l.id}`;
  }
}

// The edge kind for one relationship, made on first use from the link's base kind.
export function deriveKind(spec, link, relation, props) {
  const name = `${link.kind}~${relation}`;
  spec.edgeKinds[name] ??= { ...spec.edgeKinds[link.kind], ...props };
  link.kind = name;
}

// After the links have their own kinds, the plain base kinds nothing uses any more are dropped.
export function dropUnusedBases(spec) {
  for (const k of Object.keys(spec.edgeKinds)) if (!k.includes('~') && !spec.links.some((l) => l.kind.startsWith(k + '~'))) delete spec.edgeKinds[k];
}
