// Deployment and network views: nested boxes (region > cluster > node) with components inside and links between them.
// Reuses groups: a group may name a `parent`, and the layered layout nests the compounds. Three levels at most.
import { assignLayers, wirePorts } from './relations.mjs';

export const MAX_DEPTH = 3;
export const chainOf = (groups, id) => { // the group and its parents, innermost first
  const by = Object.fromEntries(groups.map((g) => [g.id, g])), out = [];
  for (let g = by[id]; g && !out.includes(g.id); g = by[g.parent]) out.push(g.id);
  return out;
};

export const deployment = {
  noun: 'component', flat: true, flow: true, orphans: true, nested: true, wired: true, bands: true, layerGap: 56, budget: { nodes: 24, links: 30 },
  prep(s) {
    if (!Array.isArray(s.nodes) || !Array.isArray(s.links)) return;
    s.nodes.forEach((n) => { if (n && typeof n === 'object') { n.sub ??= []; n.ports ??= []; n.size ??= [140, 44]; } });
    (s.groups || []).forEach((g) => { if (g && typeof g === 'object') g.layer ??= 0; });
    assignLayers(s); // layers come from the links, as in the layered diagrams
  },
  spec(s, ok) {
    const groups = s.groups || [], ids = new Set(groups.map((g) => g.id));
    ok(groups.length, '$.groups', 'a deployment view needs at least one group', 'declare regions or clusters like [{"id":"eu","title":"EU region"}]');
    groups.forEach((g, i) => {
      const p = `$.groups[${i}]`;
      ok(g.parent === undefined || ids.has(g.parent), `${p}.parent`, `unknown parent group "${g.parent}"`, 'name a group from groups[] or omit parent');
      if (g.parent === undefined) return;
      const seen = [g.id];
      for (let c = groups.find((x) => x.id === g.parent); c; c = groups.find((x) => x.id === c.parent)) {
        ok(!seen.includes(c.id), `${p}.parent`, `groups nest in a loop: ${[...seen, c.id].join(' > ')}`, 'remove one parent link');
        seen.push(c.id);
      }
      const depth = chainOf(groups, g.id).length;
      ok(depth <= MAX_DEPTH, `${p}.parent`, `nests ${depth} levels deep (${chainOf(groups, g.id).reverse().join(' > ')}); at most ${MAX_DEPTH} allowed`, 'flatten one level, or split the view in two');
    });
  },
  after(s, warn) {
    s.groups.forEach((g, i) => {
      const cards = s.nodes.filter((n) => n.group === g.id).length, kids = s.groups.filter((c) => c.parent === g.id).length;
      if (!cards && kids === 1) warn(`$.groups[${i}]`, `group "${g.id}" only wraps one other group`, 'drop the wrapper, or put another group or component in it');
    });
  },
  // Outer groups are drawn first, every title sits at the top of its box.
  expand(spec) {
    const depth = (g) => chainOf(spec.groups, g.id).length;
    spec.groups.forEach((g) => { g.titleTop = true; });
    spec.groups.sort((a, b) => depth(a) - depth(b));
    wirePorts(spec, { down: spec.direction === 'DOWN' }); // one port per link end: links never share an attachment point
    return spec;
  },
};
