import { drawnPaths } from './closed.mjs';
// The step timeline the page plays, as plain data: when each packet hop starts and how long it takes, when each chip
// shows, where each checkpoint falls. scripts/runtime.js builds the same numbers inside buildTimeline; the animated
// SVG export reads them from here, and tests/timing.test.mjs compares the two in a real browser so they cannot drift.
// Times are seconds from the start of the step; a step lasts `total` (its last event plus the pacing tail).
const len = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
// A wire in a closed box is timed on the part that is drawn (the page does the same); a hidden one keeps its own length.

export function stepTimeline(data, step) {
  const P = { speed: 330, minHop: .34, dwell: .5, tail: 1.2, ...data.pacing };
  const st = data.steps[step], T = Object.create(null), edge = Object.fromEntries(data.edges.map((e) => [e.id, e]));
  const closed = new Set((data.groups || []).filter((g) => (g.closed || []).includes(step + 1)).map((g) => g.id));
  const drawn = drawnPaths(data.groups || [], closed, data.edges);
  const resolve = (ref, off) => {
    let t = 0;
    if (typeof ref === 'number') t = ref;
    else if (typeof ref === 'string') { const [id, k] = ref.split('.'); t = (T[id] || {})[k] || 0; }
    return t + (off || 0);
  };
  const hops = [];
  let end = 0;
  const hop = (h, kind, fizzle, t, optional) => {
    const ed = edge[h[0]], l = len(drawn.get(h[0]) || ed.pts), dur = Math.max(P.minHop, (fizzle ? l * .72 : l) / P.speed);
    hops.push({ edge: h[0], dir: h[1], kind, start: t, dur, fizzle: !!fizzle, optional: !!optional });
    return t + dur + .03;
  };
  for (const j of st.journeys || []) {
    const t0 = resolve(j.at, j.offset);
    let t = t0;
    for (const h of j.hops) t = hop(h, j.via?.[edge[h[0]].kind] || j.kind, j.fizzle, t, j.optional);
    T[j.id] = { start: t0, turn: t, end: t };
    if (j.roundTrip) {
      t += P.dwell;
      for (const h of [...j.hops].reverse()) t = hop([h[0], -h[1]], j.replyVia?.[edge[h[0]].kind] || j.reply || j.kind, false, t, j.optional);
      T[j.id].end = t;
    }
    end = Math.max(end, t);
  }
  const chips = (st.chips || []).map((c) => ({ node: c.node, text: c.text, tone: c.tone || 'def', at: resolve(c.at, c.offset), dur: c.dur }));
  for (const c of chips) end = Math.max(end, c.at + c.dur);
  const checkpoints = (st.checkpoints || []).map((c) => ({ label: c.label, optional: !!c.optional, at: resolve(c.at, c.offset) })).sort((a, b) => a.at - b.at);
  return { hops, chips, checkpoints, total: end + P.tail };
}
