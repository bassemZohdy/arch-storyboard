// Which badges a node can carry at any step: NEW, NOT YET, the rule badges, its own and the steps' badges.
// build.mjs checks them against neighbours and the timeline layout leaves room for them under the axis.
export const badgesOf = (spec, n) => {
  const out = new Set();
  if (n.newAt) out.add('new');
  if (n.ghost?.length) out.add('ghost');
  (spec.badgeRules || []).filter((r) => r.kinds.includes(n.kind)).forEach((r) => out.add(r.badge));
  Object.values(n.badges || {}).forEach((b) => out.add(b));
  spec.steps.forEach((s) => { if (s.badges?.[n.id]) out.add(s.badges[n.id]); });
  return out;
};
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
