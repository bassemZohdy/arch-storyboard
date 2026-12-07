// Entity-relationship diagrams: entities with typed fields on the layered layout, relationships with crow's-foot ends.
// Built on sectioned nodes (fields are a section) and link end markers (a cardinality picks the two ends).
import { autoSize } from './sections.mjs';

const END = { '1': 'one', '0..1': 'zero-one', N: 'many', '0..N': 'zero-many' };
export const CARDS = Object.keys(END).flatMap((a) => Object.keys(END).map((b) => `${a}:${b}`));
export const KEYS = ['PK', 'FK', 'UK'];
export const fieldLine = (f) => `${f.key ? f.key + ' ' : ''}${f.name}${f.type ? ' : ' + f.type : ''}`;

// Entities without a layer go one column right of what points at them (longest path, cycles ignored).
function assignLayers(s) {
  const at = Object.fromEntries(s.nodes.filter((n) => Number.isInteger(n.layer)).map((n) => [n.id, n.layer]));
  const free = s.nodes.filter((n) => !Number.isInteger(n.layer)).map((n) => n.id), lay = Object.fromEntries(free.map((id) => [id, 0]));
  const edges = (s.links || []).filter((l) => typeof l.from === 'string' && typeof l.to === 'string' && l.from !== l.to);
  for (let pass = 0; pass < s.nodes.length; pass++) {
    let moved = false;
    for (const l of edges) {
      if (!(l.to in lay)) continue;
      const from = l.from in lay ? lay[l.from] : at[l.from] ?? 0;
      if (lay[l.to] < from + 1) { lay[l.to] = from + 1; moved = true; }
    }
    if (!moved) break;
  }
  for (const n of s.nodes) if (!Number.isInteger(n.layer)) n.layer = lay[n.id];
}

export const entity = {
  noun: 'entity', flat: true, flow: true, orphans: true, budget: { nodes: 24, links: 40 },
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
      const [a, b] = l.card.split(':'), base = spec.edgeKinds[l.kind] || spec.edgeKinds.rel, name = `${l.kind || 'rel'}~${l.card}`;
      spec.edgeKinds[name] ??= { ...base, start: END[a], end: END[b] };
      l.kind = name; l.from = `${l.from}.out`; l.to = `${l.to}.in`;
    }
    for (const k of Object.keys(spec.edgeKinds)) if (!k.includes('~') && !spec.links.some((l) => l.kind.startsWith(k + '~'))) delete spec.edgeKinds[k];
    return spec;
  },
};
