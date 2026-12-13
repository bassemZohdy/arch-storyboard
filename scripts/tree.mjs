// Tree and mind-map diagrams: one root, children named by `parent`, laid out left to right on the layered layout.
// The links are derived from the parents, and each level appears one step after the last unless a node says otherwise.
import { assignLayers, wirePorts } from './relations.mjs';

const linkId = (p, c) => `${p}_${c}`;

export const tree = {
  noun: 'topic', wired: true, flat: true, flow: true, orphans: false, emptyLinks: true, bands: true, budget: { nodes: 30, links: 30 },
  prep(s) {
    if (!Array.isArray(s.nodes)) return;
    s.links ??= [];
    s.edgeKinds ??= {}; s.edgeKinds.branch ??= { color: '#64748b', width: 2 };
    const ids = new Set(s.nodes.map((n) => n && n.id));
    s.nodes.forEach((n) => { if (n && typeof n === 'object') { n.sub ??= []; n.ports ??= []; n.size ??= [150, 40]; } });
    for (const n of s.nodes) if (n && typeof n.parent === 'string' && ids.has(n.parent) && !s.links.some((l) => l.id === linkId(n.parent, n.id)))
      s.links.push({ id: linkId(n.parent, n.id), from: n.parent, to: n.id, kind: 'branch' });
    assignLayers(s);
    const last = Array.isArray(s.steps) ? s.steps.length : 1;
    s.nodes.forEach((n) => { if (n && typeof n === 'object') n.from ??= Math.max(1, Math.min(n.layer + 1, last)); });
    s.links.forEach((l) => { const c = s.nodes.find((n) => n.id === l.to); if (c && l.from_step === undefined && l.id === linkId(l.from, l.to)) l.from_step = c.from; });
  },
  expand(spec) { wirePorts(spec, { down: spec.direction === 'DOWN' }); return spec; }, // one port per link end; DOWN draws a top-down chart
  after(s, warn) {
    const depth = Math.max(...s.nodes.map((n) => n.layer));
    if (depth > 3) warn('$.nodes', `the tree is ${depth + 1} levels deep; past four the text gets small`, 'cut a level, or split the tree in two');
  },
  spec(s, ok) {
    ok(!(s.side === 'both' && s.direction === 'DOWN'), '$.direction', 'a mind map spreads to the left and right of its root, so it cannot run top to bottom', 'delete direction, or delete side to draw a top-down tree');
    ok(s.side === undefined || ['right', 'both'].includes(s.side), '$.side', `unknown side "${s.side}"`, 'use "right" (all branches to the right) or "both" (alternate sides of the root)');
    const byId = Object.fromEntries(s.nodes.map((n) => [n.id, n]));
    s.nodes.forEach((n, i) => {
      const p = `$.nodes[${i}].parent`;
      ok(n.parent === undefined || typeof n.parent === 'string', p, 'must be a node id', 'name the parent topic or omit it for the root');
      ok(n.parent === undefined || n.parent in byId, p, `unknown parent "${n.parent}"`, 'use the id of another node');
      ok(n.parent !== n.id, p, 'a topic cannot be its own parent', 'name another node');
    });
    s.nodes.forEach((n, i) => { // a cycle never reaches the root: report its path
      const seen = [n.id];
      for (let c = byId[n.parent]; c; c = byId[c.parent]) {
        if (c.id === n.id) ok(false, `$.nodes[${i}].parent`, `parents form a cycle: ${[...seen, c.id].join(' > ')}`, 'break the loop so every path ends at the root');
        if (seen.includes(c.id)) break;
        seen.push(c.id);
      }
    });
    const roots = s.nodes.filter((n) => n.parent === undefined);
    ok(roots.length === 1, '$.nodes', roots.length ? `${roots.length} roots (${roots.map((n) => n.id).join(', ')}); a tree has one` : 'no root', 'give every node but one a parent');
  },
};
