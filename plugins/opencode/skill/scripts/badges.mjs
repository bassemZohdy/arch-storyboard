// A map the spec wrote is read for its own keys only: a card named constructor finds no badge.
const ownOf = (map, key) => (map && typeof map === 'object' && Object.hasOwn(map, key) ? map[key] : undefined);
// Which badges a node can carry at any step: NEW, NOT YET, the rule badges, its own and the steps' badges.
// build.mjs checks them against neighbours and the timeline layout leaves room for them under the axis.
export const badgesOf = (spec, n) => {
  const out = new Set();
  if (n.newAt) out.add('new');
  if (n.ghost?.length) out.add('ghost');
  (spec.badgeRules || []).filter((r) => r.kinds.includes(n.kind)).forEach((r) => out.add(r.badge));
  Object.values(n.badges || {}).forEach((b) => out.add(b));
  spec.steps.forEach((s) => { const b = ownOf(s.badges, n.id); if (b) out.add(b); });
  return out;
};
// The badge a card shows at one step (1-based), or '': the rule runtime.js badgeOf applies on the page. It reads the
// steps, badgeRules and the cards' from, ghost, newAt and badges, which the spec and the baked page data both have, so build
// (checks) and export (drawings) use one rule. A step-level ghost is dimmed without the ghost badge.
export function badgeAt(data, n, step) {
  const st = data.steps[step - 1] || {}, id = n.id;
  const stepGhost = (st.ghost || []).includes(id);
  const state = (st.appear || []).includes(id) ? 'on' : stepGhost ? 'ghost' : (n.ghost || []).includes(step) ? 'ghost' : step >= (n.from || 1) ? 'on' : 'off';
  if (n.newAt === step) return 'new';
  if (state === 'ghost' && !stepGhost) return 'ghost';
  return ownOf(st.badges, id) || ownOf(n.badges, step) || (data.badgeRules || []).find((r) => step >= r.from && r.kinds.includes(n.kind))?.badge || '';
}
// A step's "failed" badge stays on its card in the following steps of the same story (starts: the first step of each story,
// [0] without stories) until a later step gives the card another badge. A badge the node's own map gives that step wins.
// Returns the steps; a step that gets a carried badge is a copy, so the author's steps are not changed.
export function carryFailed(steps, starts, nodes = []) {
  const first = new Set(starts), out = [], cards = Array.isArray(nodes) ? nodes : [];
  let failing = new Set();
  steps.forEach((st, i) => {
    if (!st || typeof st !== 'object') { out.push(st); return; }
    if (first.has(i)) failing = new Set();
    const own = st.badges && typeof st.badges === 'object' ? st.badges : {}, add = {};
    for (const id of failing) if (!Object.hasOwn(own, id) && cards.find((n) => n?.id === id)?.badges?.[i + 1] === undefined) add[id] = 'failed';
    for (const [id, b] of Object.entries(own)) { if (b === 'failed') failing.add(id); else failing.delete(id); }
    out.push(Object.keys(add).length ? { ...st, badges: { ...own, ...add } } : st);
  });
  return out;
}
