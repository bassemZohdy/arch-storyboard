// Resolve against the authored links before type expansion adds ports or reverses UML edges.
// The builder uses these exact hops, so a valid route cannot later pick a different wire.
export function journeyResolver(links, nodeOf, reversed, ok, warn) {
  const byId = new Map(), pairs = new Map();
  const key = (a, b) => JSON.stringify([a, b].sort());
  for (const link of links) {
    const a = nodeOf(link.from), b = nodeOf(link.to), pair = key(a, b);
    const edge = { link, a, b, direction: reversed?.(link) ? -1 : 1 };
    byId.set(link.id, edge);
    if (!pairs.has(pair)) pairs.set(pair, []);
    pairs.get(pair).push(edge);
  }
  return (j, path, step, present) => {
    const visible = ({ link }) => !(link.hidden || []).includes(step) && ((link.from_step ?? 1) <= step || link.ghost?.includes(step));
    const fix = `use a visible link, move the journey later, or show the link at step ${step} using from_step or ghost, and not hidden`;
    if (j.links !== undefined) {
      ok(Array.isArray(j.links) && j.links.length, `${path}.links`, 'needs at least one link id', 'list ordered link ids');
      return j.links.map((id, i) => {
        const p = `${path}.links[${i}]`, edge = byId.get(id);
        ok(edge, p, `unknown link "${id}"`, 'use an id from links[]');
        for (const node of [edge.a, edge.b]) ok(present(node), p, `node "${node}" on link "${id}" does not exist at step ${step}`,
          'move the journey later or show the node with from, appear or ghost');
        ok(visible(edge), p, `link "${id}" is hidden at step ${step}`, fix);
        return [id, edge.direction];
      });
    }
    return j.route.slice(1).map((b, i) => {
      const a = j.route[i], p = `${path}.route[${i + 1}]`, all = pairs.get(key(a, b));
      ok(all, p, `no link between ${a} and ${b}`, 'add the link or fix the route order');
      const candidates = all.filter(visible), forward = candidates.filter((e) => e.a === a);
      ok(candidates.length, p, `no visible link between ${a} and ${b} at step ${step}`, fix);
      const matches = forward.length ? forward : candidates;
      const edge = matches[0];
      if (matches.length > 1) warn(p, `multiple visible links between ${a} and ${b}, using "${edge.link.id}"`,
        'use journey.links to name the intended links explicitly');
      return [edge.link.id, edge.a === a ? edge.direction : -edge.direction];
    });
  };
}
