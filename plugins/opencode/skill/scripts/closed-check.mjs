// Checks for groups[].closed, groups[].sub and steps[].zoom (TASK-177). Errors go through `ok` (they throw), hidden
// hops and chips and unused lines go through `warn`. Ports and link ends read as "node.port", so a node is the part before the dot.
const nodeOfRef = (ref) => (typeof ref === 'string' ? ref.split('.')[0] : undefined);

export function checkClosed(s, ok, warn) {
  const groups = s.groups || [], steps = s.steps || [], byId = new Map(groups.map((g) => [g.id, g]));
  // The group and its parents, innermost first.
  const chain = (id) => { const out = []; for (let g = byId.get(id); g && !out.includes(g.id); g = byId.get(g.parent)) out.push(g.id); return out; };
  const closedAt = (step) => new Set(groups.filter((g) => Array.isArray(g.closed) && g.closed.includes(step)).map((g) => g.id));
  // The outermost closed boundary that holds this group in a step (null when none does).
  const hiddenBy = (id, closed) => chain(id).filter((c) => closed.has(c)).at(-1) ?? null;
  groups.forEach((g, i) => {
    const p = `$.groups[${i}]`;
    if (g.closed !== undefined) {
      ok(Array.isArray(g.closed), `${p}.closed`, 'must be an array of step numbers', 'list the steps where the box is closed, such as [1, 2], or omit it');
      g.closed.forEach((n, k) => ok(Number.isInteger(n) && n >= 1 && n <= steps.length, `${p}.closed[${k}]`,
        `${JSON.stringify(n)} is not a step of this story`, `use a whole step number from 1 to ${steps.length}`));
      g.closed.forEach((n, k) => ok(!(g.hidden || []).includes(n), `${p}.closed[${k}]`, `group "${g.id}" is hidden in step ${n}`,
        `close it in a step where it is shown, or take step ${n} out of its hidden list`));
    }
    if (g.sub !== undefined) { ok(Array.isArray(g.sub), `${p}.sub`, 'must be an array of strings', 'use one short string per line, such as ["[Software system]"], or omit it');
      g.sub.forEach((x, k) => ok(typeof x === 'string', `${p}.sub[${k}]`, 'must be a string', 'use one short string per line, or delete it')); }
    if (g.sub?.length && !g.closed?.length) warn(`${p}.sub`, `the lines show only in steps where group "${g.id}" is closed, and it never is`, 'add closed with the steps, or delete sub');
  });
  steps.forEach((st, i) => {
    const p = `$.steps[${i}]`, step = i + 1, closed = closedAt(step);
    if (st.zoom !== undefined) {
      ok(typeof st.zoom === 'string' && byId.has(st.zoom), `${p}.zoom`, `zoom names no group "${st.zoom}"`, 'name a boundary from groups[], or delete zoom');
      const z = byId.get(st.zoom);
      ok((z.from || 1) <= step, `${p}.zoom`, `group "${z.id}" is not shown until step ${z.from}`, `zoom to a boundary shown in this step, or start "${z.id}" at step ${step}`);
      ok(!(z.hidden || []).includes(step), `${p}.zoom`, `group "${z.id}" is hidden in step ${step}`, `zoom to a boundary shown in this step, or take step ${step} out of its hidden list`);
      const outer = chain(z.id).slice(1).find((c) => closed.has(c));
      ok(!outer, `${p}.zoom`, `group "${z.id}" is inside closed boundary "${outer}" in step ${step}`, 'zoom to the closed boundary instead, or open it in this step');
    }
    // A hop or chip that a closed boundary hides: both ends inside the same closed box, or the chip's card inside one.
    if (!closed.size) return;
    const nodeGroup = new Map((s.nodes || []).map((n) => [n.id, n.group]));
    const boxOf = (node) => (nodeGroup.get(node) ? hiddenBy(nodeGroup.get(node), closed) : null);
    (st.journeys || []).forEach((j, k) => {
      const ends = Array.isArray(j.route) ? j.route.slice(1).map((b, h) => [j.route[h], b]) : Array.isArray(j.links) ? j.links.map((id) => {
        const l = (s.links || []).find((x) => x.id === id); return l ? [nodeOfRef(l.from), nodeOfRef(l.to)] : null; }).filter(Boolean) : [];
      ends.forEach(([a, b]) => {
        const box = boxOf(a);
        if (box && box === boxOf(b)) warn(`${p}.journeys[${k}]`, `journey "${j.id}" hop from "${a}" to "${b}" is hidden in step ${step} by closed boundary "${box}"`,
          'show the hop in a step where the boundary is open, or drop it from this step');
      });
    });
    (st.chips || []).forEach((c, k) => {
      const box = boxOf(c.node);
      if (box) warn(`${p}.chips[${k}]`, `chip "${c.text}" on "${c.node}" is hidden in step ${step} by closed boundary "${box}"`,
        'move the chip to a card this step shows, or open the boundary in this step');
    });
  });
}
