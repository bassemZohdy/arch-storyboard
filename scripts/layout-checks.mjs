// Layout checks of a built diagram (TASK-186.1): cards, boundaries, links, labels, badges and chips must not overlap or
// touch. A refused layout throws through `die`, the build's check failure. The checks only read the geometry the build has
// made and move nothing.
import { chainOf } from './deployment.mjs';
import { badgeAt } from './badges.mjs';
import { CALM, timelineFix } from './calm.mjs';

// Throws a build check failure: the message says what failed, and the fix says what to change.
export const die = (m, f) => { throw new Error(`Build check failed: ${m}. Fix: ${f}`); };
const hit = (a, b, m = 1) => a.x < b.x + b.w - m && b.x < a.x + a.w - m && a.y < b.y + b.h - m && b.y < a.y + a.h - m;

// Checks the laid-out picture and throws on the first failed check. `geo` is the layout, `edges` the links as the page
// reads them, `type` the diagram type (its fix hints), `badgeW` and `chipW` the widths of badges and chips, and `badgesFor`
// and `badgesOn` the badges a card shows.
export function checkLayout({ spec, geo, edges, type, badgeW, chipW, badgesFor, badgesOn }) {
  // A timeline (TASK-197) gets its own fix texts for these errors; the others are unchanged.
  const dieFor = (m, f) => die(m, spec?.[CALM]?.timeline ? timelineFix(f) : f);
  // Layout sanity: never move things silently; throw on a bad layout.
  const hints = type.fixHints || {}, hintFix = hints.room ?? 'change layer/order hints'; // wording per diagram type comes from the registry
  const ids = spec.nodes.map((n) => n.id);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
    if (hit(geo.nodes[ids[i]], geo.nodes[ids[j]], .5)) dieFor(`cards overlap: ${ids[i]} ${ids[j]}`, `${hintFix}, sizes or group padding in the spec`);
  for (const g of Object.entries(geo.groups)) for (const id of ids)
    if (!chainOf(spec.groups, spec.nodes.find((n) => n.id === id).group).includes(g[0]) && hit(g[1], geo.nodes[id], 1)) dieFor(`group ${g[0]} overlaps card ${id}`, 'change group membership or spacing hints');
  for (const e of edges) for (const id of ids) {
    if (id === e.a || id === e.b) continue;
    const r = geo.nodes[id];
    for (let k = 1; k < e.pts.length; k++) {
      const [p, q] = [e.pts[k - 1], e.pts[k]];
      if (hit({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }, r, 1))
        dieFor(`link ${e.id} crosses card ${id}`, hints.crosses ?? 'change port sides, layer hints or node order in the spec');
    }
  }
  for (const e of edges) if (e.label) for (const id of ids)
    if (hit(e.label, geo.nodes[id], 1)) dieFor(`label "${e.label.text}" on link ${e.id} touches card ${id}`, `shorten the label, or ${hintFix} to give the link more room`);
  // A label must not sit on another link's line (the reader takes it for that link's label).
  for (const e of edges) if (e.label) for (const f of edges) {
    if (f.id === e.id) continue;
    for (let k = 1; k < f.pts.length; k++) {
      const [p, q] = [f.pts[k - 1], f.pts[k]];
      if (hit({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }, e.label, 1))
        dieFor(`label "${e.label.text}" on link ${e.id} sits on link ${f.id}`, `shorten the label, or ${hintFix} so the two links part`);
    }
  }
  // Chips stack only when their time windows overlap: the slots one card's chips in one step need, counting concurrent windows
  // per timing reference. The stack is drawn n * 21 - 2 px high below the card (runtime.js buildTimeline).
  const chipSlots = (chips) => {
    const groups = {};
    chips.forEach((c) => {
      const key = typeof c.at === 'string' ? c.at : 'num';
      const start = (typeof c.at === 'number' ? c.at : 0) + (c.offset || 0);
      (groups[key] ||= []).push([start, start + c.dur]);
    });
    return Math.max(0, ...Object.values(groups).map((ws) => ws.sort((a, b) => a[0] - b[0]).reduce((n, w, i) => Math.max(n, 1 + ws.slice(0, i).filter((p) => p[1] > w[0]).length), 0)));
  };
  for (const n of spec.nodes) {
    const r = geo.nodes[n.id], w = r.w;
    for (const b of badgesFor(n)) {
      const bw = badgeW[b];
      const box = { x: r.x + w - bw - 6, y: r.y - 12, w: bw, h: 16 };
      for (const id of ids) if (id !== n.id && hit(box, geo.nodes[id], 1)) dieFor(`badge ${b} on ${n.id} touches ${id}`, 'increase the row gap or shorten the badge text');
    }
    // A chip is checked within its own step: against the cards, and against the badge each other card shows in that step.
    spec.steps.forEach((st, k) => {
      const mine = (st.chips || []).filter((c) => c.node === n.id), h = chipSlots(mine) * 21 - 2;
      for (const t of new Set(mine.map((c) => c.text))) {
        const cw = chipW[t], box = { x: r.x + w / 2 - cw / 2, y: r.y + r.h + 2, w: cw, h };
        for (const id of ids) if (id !== n.id && hit(box, geo.nodes[id], 1)) dieFor(`chip "${t}" on ${n.id} touches ${id}`, 'increase the row gap or shorten chip text');
        for (const other of spec.nodes) {
          if (other.id === n.id) continue;
          const b = badgeAt(spec, other, k + 1), q = geo.nodes[other.id];
          if (b && hit(box, { x: q.x + q.w - badgeW[b] - 6, y: q.y - 12, w: badgeW[b], h: 16 }, 1)) dieFor(`chip "${t}" on ${n.id} touches badge ${b} on ${other.id}`, 'increase the row gap or shorten the chip text');
        }
      }
    });
  }
}
