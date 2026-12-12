// Class diagrams: classes and interfaces with attribute and method blocks, and UML relationships as end markers.
// Built on sectioned nodes, link end markers and the layered layout, top to bottom by default.
import { autoSize } from './sections.mjs';
import { assignLayers, deriveKind, dropUnusedBases, wirePorts } from './relations.mjs';

// `to` is the target of the sentence "from <relation> to". Inheritance and implementation draw the triangle at the
// parent, so the picture runs parent -> child (flip): the link is reversed for layout and the triangle moves to the start.
export const RELATIONS = {
  inherits: { flip: true, start: 'triangle', end: 'none' },
  implements: { flip: true, start: 'triangle', end: 'none', dash: '6 4' },
  association: { start: 'none', end: 'arrow-open' },
  aggregation: { start: 'diamond', end: 'none' },
  composition: { start: 'diamond-filled', end: 'none' },
  dependency: { start: 'none', end: 'arrow-open', dash: '6 4' },
};
export const STEREOTYPES = ['interface', 'abstract', 'enum'];
const flow = (l) => (RELATIONS[l.rel]?.flip ? [l.to, l.from] : [l.from, l.to]);

export const classType = {
  noun: 'class', wired: true, flat: true, flow: true, orphans: true, layerGap: 58, budget: { nodes: 20, links: 30 },
  reversed: (l) => RELATIONS[l.rel].flip,
  prep(s) {
    s.direction ??= 'DOWN';
    if (!Array.isArray(s.nodes) || !Array.isArray(s.links)) return;
    s.edgeKinds ??= {}; s.edgeKinds.rel ??= { color: '#64748b', width: 2 };
    for (const l of s.links) if (l && typeof l === 'object') l.kind ??= 'rel';
    assignLayers(s, flow);
  },
  node(n, s, p, ok) {
    ok(n.stereotype === undefined || STEREOTYPES.includes(n.stereotype), `${p}.stereotype`, `unknown stereotype "${n.stereotype}"`, `use ${STEREOTYPES.join(', ')} or omit it`);
    for (const key of ['attributes', 'methods']) ok(n[key] === undefined || (Array.isArray(n[key]) && n[key].every((t) => typeof t === 'string')), `${p}.${key}`, 'must be an array of strings', 'list short lines such as "- total: money" or "pay(): void"');
    ok((n.attributes || []).length + (n.methods || []).length > 0 || n.stereotype === 'enum', `${p}.methods`, 'a class needs at least one attribute or method', 'list something, or draw it as a node of another type');
    const down = s.direction !== 'RIGHT';
    n.ports ??= down ? ['N:in', 'S:out'] : ['W:in', 'E:out'];
    n.sub = n.stereotype ? [`«${n.stereotype}»`] : n.sub ?? [];
    n.sections = [...(n.attributes?.length ? [{ lines: n.attributes }] : []), ...(n.methods?.length ? [{ lines: n.methods }] : [])];
    n.size ??= autoSize(n, 140);
  },
  link(l, s, p, ok) {
    ok(typeof l.rel === 'string' && Object.hasOwn(RELATIONS, l.rel), `${p}.rel`, `unknown relationship "${l.rel}"`, `use ${Object.keys(RELATIONS).join(', ')}`);
  },
  after(s, warn) {
    s.links.forEach((l, i) => {
      const to = s.nodes.find((x) => x.id === l.to);
      if (l.rel === 'implements' && to.stereotype !== 'interface') warn(`$.links[${i}].to`, `"${l.to}" is implemented but is not an interface`, 'mark it stereotype "interface", or use inherits');
    });
  },
  expand(spec) {
    for (const l of spec.links) {
      const r = RELATIONS[l.rel];
      deriveKind(spec, l, l.rel, { start: r.start, end: r.end, ...(r.dash ? { dash: r.dash } : {}) });
    }
    wirePorts(spec, { down: spec.direction !== 'RIGHT', flow });
    dropUnusedBases(spec);
    return spec;
  },
};
