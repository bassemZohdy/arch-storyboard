// Entity-relationship diagrams: entities with typed fields on the layered layout, relationships with crow's-foot ends.
// Built on sectioned nodes (fields are a section) and link end markers (a cardinality picks the two ends).
import { autoSize } from './sections.mjs';
import { assignLayers, deriveKind, dropUnusedBases, wirePorts } from './relations.mjs';

const END = { '1': 'one', '0..1': 'zero-one', N: 'many', '0..N': 'zero-many' };
export const CARDS = Object.keys(END).flatMap((a) => Object.keys(END).map((b) => `${a}:${b}`));
export const KEYS = ['PK', 'FK', 'UK'];
export const fieldLine = (f) => `${f.key ? f.key + ' ' : ''}${f.name}${f.type ? ' : ' + f.type : ''}`;

export const entity = {
  noun: 'entity', wired: true, flat: true, flow: true, orphans: true, layerGap: 70, budget: { nodes: 24, links: 40 },
  // Before any check: defaults the shared checks rely on (a relationship style, a kind per link, a layer per entity).
  prep(s) {
    if (!Array.isArray(s.nodes) || !Array.isArray(s.links)) return;
    s.edgeKinds ??= {}; s.edgeKinds.rel ??= { color: '#64748b', width: 2 };
    for (const l of s.links) if (l && typeof l === 'object') l.kind ??= 'rel';
    assignLayers(s);
  },
  node(n, s, p, ok) {
    ok(Array.isArray(n.fields) && n.fields.length, `${p}.fields`, 'an entity needs a fields array', 'list fields like {"name":"id","type":"uuid","key":"PK"}');
    n.fields.forEach((f, i) => {
      ok(f && typeof f.name === 'string' && f.name.length, `${p}.fields[${i}].name`, 'must be a non-empty string', 'name the field');
      ok(f.type === undefined || typeof f.type === 'string', `${p}.fields[${i}].type`, 'must be a string', 'use a short type name or omit it');
      ok(f.key === undefined || KEYS.includes(f.key), `${p}.fields[${i}].key`, `unknown key "${f.key}"`, `use ${KEYS.join(', ')} or omit it`);
    });
    n.ports ??= ['W:in', 'E:out']; n.sub ??= [];
    n.sections = [{ lines: n.fields.map(fieldLine) }];
    n.size ??= autoSize(n, 150);
  },
  link(l, s, p, ok) {
    ok(typeof l.card === 'string' && CARDS.includes(l.card), `${p}.card`, `unknown cardinality "${l.card}"`, `use <from>:<to> with 1, 0..1, N or 0..N, such as 1:N`);
    if (l.fk !== undefined) {
      const to = s.nodes.find((x) => x.id === l.to);
      ok(to.fields.some((f) => f.name === l.fk), `${p}.fk`, `entity "${l.to}" has no field "${l.fk}"`, 'name a field of the entity the link points at, or omit fk');
    }
  },
  // After validation: pick ports, and turn each cardinality into a kind with its two crow's-foot ends.
  expand(spec) {
    for (const l of spec.links) {
      const [a, b] = l.card.split(':');
      deriveKind(spec, l, l.card, { start: END[a], end: END[b] });
    }
    wirePorts(spec, { down: spec.direction === 'DOWN' });
    dropUnusedBases(spec);
    return spec;
  },
};
