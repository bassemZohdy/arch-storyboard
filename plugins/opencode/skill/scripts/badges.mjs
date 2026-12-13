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
