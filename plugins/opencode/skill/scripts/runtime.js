// Vanilla Web Animations player. All content and all visual semantics come from DATA; no libraries.
(() => {
const NS = 'http://www.w3.org/2000/svg', N = DATA.steps.length, V = DATA.view;
const P = { speed: 330, minHop: .34, dwell: .5, tail: 1.2, ...DATA.pacing };
const $ = (s) => document.querySelector(s), layer = (n) => $('#L-' + n);
const el = (tag, a, parent, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
const html = (tag, a, parent, text) => { const e = document.createElement(tag);
  for (const k in a) if (k.includes('-')) e.setAttribute(k, a[k]); else e[k] = a[k]; // dashed keys are attributes, not properties
  if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
const rnd = (v) => Math.round(v * 10) / 10, sec = (v) => Math.round(v * 1000);
const cap = (s) => s.replace(/(^|-)(\w)/g, (_, a, c) => a + c.toUpperCase());
$('#title').textContent = DATA.title;
$('#svg').setAttribute('viewBox', V.join(' '));

// Edge markers and packet shapes are drawn from spec data, so new kinds need no code.
for (const [k, v] of Object.entries(DATA.edgeKinds)) {
  const ends = endsOf(v);
  for (const which of ['end', 'start']) if (ends[which] !== 'none') $('#defs').insertAdjacentHTML('beforeend', markerMarkup(`m-${k}-${which}`, ends[which], v.color, 'var(--bg)', which));
}
const markerAttrs = (k) => { const e = endsOf(DATA.edgeKinds[k]); return { ...(e.end !== 'none' ? { 'marker-end': `url(#m-${k}-end)` } : {}), ...(e.start !== 'none' ? { 'marker-start': `url(#m-${k}-start)` } : {}) }; };
function shape(parent, kind, scale = 1) {
  const t = DATA.traffic[kind], r = 6.5 * scale, fill = t.filled ? t.color : 'var(--bg)', a = { fill, stroke: t.color, 'stroke-width': 2 };
  let e;
  if (t.shape === 'circle') e = el('circle', { ...a, r }, parent);
  else if (t.shape === 'square') e = el('rect', { ...a, x: -1.4 * r, y: -1.4 * r, width: 2.8 * r, height: 2.8 * r, rx: 3 * scale }, parent);
  else if (t.shape === 'diamond') e = el('path', { ...a, d: `M0 ${-1.5 * r}L${1.5 * r} 0 0 ${1.5 * r} ${-1.5 * r} 0Z` }, parent);
  else e = el('path', { ...a, d: `M0 ${-1.5 * r}L${1.4 * r} ${1.1 * r}H${-1.4 * r}Z` }, parent);
  if (t.icon) el('use', { href: '#i-' + t.icon, x: -r, y: -r, width: 2 * r, height: 2 * r }, parent);
  return e;
}
const color = (kind) => DATA.traffic[kind].color;
const rounded = (pts, r = 8) => {
  let d = 'M' + pts[0].join(' ');
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, q, s] = [pts[i - 1], pts[i], pts[i + 1]];
    const l1 = Math.hypot(q[0] - p[0], q[1] - p[1]), l2 = Math.hypot(s[0] - q[0], s[1] - q[1]), k = Math.min(r, l1 / 2, l2 / 2);
    d += ` L${q[0] - (q[0] - p[0]) / l1 * k} ${q[1] - (q[1] - p[1]) / l1 * k} Q${q[0]} ${q[1]} ${q[0] + (s[0] - q[0]) / l2 * k} ${q[1] + (s[1] - q[1]) / l2 * k}`;
  }
  return d + ' L' + pts[pts.length - 1].join(' ');
};
const nodeById = {}, edgeById = {}, groupById = {};
// Boundaries fold: a folded boundary keeps its title strip, or, when the spec closes it in this step, its whole box with its
// label (a closed box). Folding hides the cards, badges, chips and wires that end inside; a nested boundary folds with its
// parent. The geometry is shared with the exports (scripts/closed.mjs), so the page and the exports cannot drift.
const collapsed = new Set(), membersOf = {}, boxOf = {}, stripOf = {}, foldOf = {}, countOf = {}, labOf = {};
let folded = new Set(), H = hiddenIds(DATA.groups, folded); // folded: the folds that apply now; applyCollapse refreshes both
const hiddenNode = (id) => H.nodes.has(id), hiddenEdgeOf = (ed) => hiddenEdge(DATA.groups, folded, ed.a, ed.b);
const boxes = (id) => boxesOf(DATA.groups.find((g) => g.id === id));
const closedGroup = (id) => !!DATA.groups.find((g) => g.id === id).closed; // only a boundary the spec closes carries a closed list
const who = (id) => { const f = foldedIn(DATA.groups, folded, id); return f ? (DATA.groups.find((g) => g.id === f).title || f) : nodeById[id].title; }; // a folded card is named by its boundary
DATA.groups.forEach((g) => {
  const e = el('g', { class: 'group', 'data-group': g.id, 'data-closed': 'false' }, layer('groups'));
  boxOf[g.id] = el('rect', { class: 'box', x: g.x, y: g.y, width: g.w, height: g.h, rx: 13 }, e);
  const head = el('g', { class: 'head' }, e); // the title row: hidden while a closed box shows its label instead
  let x = g.titleX ?? g.x + 12;
  if (g.icon) { el('use', { href: '#i-' + g.icon, x, y: g.y + 5, width: 15, height: 15 }, head); x += 20; }
  el('text', { x, y: g.titleY }, head, g.title);
  groupById[g.id] = e;
  membersOf[g.id] = g.members || [];
  if (g.closed) { // the text of a closed box, centred: icon, title, then the sub lines
    const L = g.label, lab = el('g', { class: 'lab' }, e);
    if (g.icon) el('use', { href: '#i-' + g.icon, x: L.x - L.icon / 2, y: L.iconY, width: L.icon, height: L.icon }, lab);
    el('text', { class: 'ct', x: L.x, y: L.titleY }, lab, L.title);
    L.lines.forEach((l) => el('text', { class: 'cs', x: L.x, y: l.y }, lab, l.text));
    labOf[g.id] = lab;
  }
  if (membersOf[g.id].length) {
    stripOf[g.id] = stripY(g);
    foldOf[g.id] = el('path', { class: 'fold', d: 'M-4.5 -3L0 2.5L4.5 -3', transform: `translate(${g.x + g.w - 20} ${stripOf[g.id] + 12})` }, head);
    countOf[g.id] = el('text', { class: 'gcount', x: g.x + g.w - 26, y: g.titleY, 'text-anchor': 'end' }, head, '+' + membersOf[g.id].length);
    countOf[g.id].style.display = 'none';
    const hit = el('rect', { class: 'hit', x: g.x + 2, y: stripOf[g.id], width: g.w - 4, height: 22, rx: 6,
      role: 'button', tabindex: 0, 'aria-expanded': 'true', 'aria-label': `Collapse ${g.title || g.id} boundary` }, e);
    hit.addEventListener('click', () => toggleGroup(g.id));
    hit.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); toggleGroup(g.id); } });
  }
});
// Fold or unfold one boundary: swap the boxes and visibility in place, then rebuild this step's animation
// at the same time position, so packets and chips respect the hidden cards and wires.
function toggleGroup(id) {
  collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id);
  applyCollapse();
  const t = Math.min(master?.currentTime || 0, Math.max(0, dur - 1));
  document.getAnimations().forEach((a) => a.pause()); // hold the frame while the pieces change
  anims.forEach((a) => { a.onfinish = null; a.cancel(); }); anims = [];
  buildTimeline(cur);
  anims.forEach((a) => a.pause());
  seek(t);
  if (S.playing) anims.forEach((a) => { a.updatePlaybackRate(S.rate); a.play(); });
  if (closedGroup(id)) zoomClick(id);
  refresh();
  drawOutline();
}
// A wire with a folded end is cut where it enters that boundary and its label moves to the part of the wire that is left.
function reroute(ed) {
  const x = edgeById[ed.id]; x.orig ??= { d: x.d, len: x.len, pts: ed.pts };
  const fa = foldedIn(DATA.groups, folded, ed.a), fb = foldedIn(DATA.groups, folded, ed.b);
  const moved = !!(fa || fb) && !hiddenEdgeOf(ed);
  const pts = moved ? foldWire(x.orig.pts, fa, fb, boxes) : x.orig.pts;
  if (moved && !pts) { x.e.style.display = 'none'; return; }
  x.d = moved ? [rounded(pts), rounded([...pts].reverse())] : x.orig.d;
  x.len = moved ? pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0) : x.orig.len;
  x.e.querySelector('path').setAttribute('d', x.d[0]);
  const lb = ed.label;
  if (lb) {
    const [mx, my] = labelCentre(lb, moved ? pts : x.orig.pts, moved ? [fa, fb].filter(Boolean).map((id) => boxes(id).box) : []);
    const bg = x.e.querySelector('.lbg'); if (bg) { bg.setAttribute('x', mx - lb.w / 2); bg.setAttribute('y', my - lb.h / 2); }
    const tx = x.e.querySelector('.lb'); tx.setAttribute('x', mx); tx.setAttribute('y', my - lb.h / 2 + 12);
  }
}
function applyCollapse() {
  folded = shownFolds(DATA.groups, cur + 1, collapsed); // a fold waits while its boundary is hidden or not yet shown (TASK-197)
  H = hiddenIds(DATA.groups, folded);
  DATA.nodes.forEach((n) => { const h = hiddenNode(n.id); nodeById[n.id].e.style.display = h ? 'none' : ''; nodeById[n.id].b.style.display = h ? 'none' : ''; });
  DATA.edges.forEach((ed) => { edgeById[ed.id].e.style.display = hiddenEdgeOf(ed) ? 'none' : ''; reroute(ed); }); // always: a hidden wire restores its own path and length
  DATA.groups.forEach((g) => {
    const e = groupById[g.id], on = folded.has(g.id), closed = closedGroup(g.id), shut = on && closed;
    if (stripOf[g.id]) {
      const { strip } = boxes(g.id), fold = on && !closed; // a boundary the spec does not close folds to its title strip
      boxOf[g.id].setAttribute('y', fold ? strip.y0 : g.y);
      boxOf[g.id].setAttribute('height', fold ? strip.y1 - strip.y0 : g.h);
      foldOf[g.id].setAttribute('transform', `translate(${g.x + g.w - 20} ${stripOf[g.id] + 12})` + (fold ? ' rotate(-90)' : ''));
      countOf[g.id].style.display = fold ? '' : 'none';
      const hit = e.querySelector('.hit'); // a closed box is a button over its whole area; an open one closes from its title row
      hit.setAttribute('y', shut ? g.y + 2 : stripOf[g.id]);
      hit.setAttribute('height', shut ? g.h - 4 : 22);
      hit.setAttribute('aria-expanded', String(!on));
      hit.setAttribute('aria-label', closed ? `${on ? 'Open' : 'Close'} ${g.title || g.id}` : `${on ? 'Expand' : 'Collapse'} ${g.title || g.id} boundary`);
    }
    e.dataset.closed = String(shut);
    e.classList.toggle('closed', shut); // the solid outline of a closed box (style.css)
    e.querySelector('.head').style.display = shut ? 'none' : '';
    if (labOf[g.id]) labOf[g.id].style.display = shut ? '' : 'none';
    e.style.display = H.groups.has(g.id) ? 'none' : '';
  });
}
DATA.edges.forEach((ed) => {
  const v = DATA.edgeKinds[ed.kind], e = el('g', { class: 'edge', 'data-kind': ed.kind }, layer('edges'));
  const d = rounded(ed.pts);
  el('path', { d, stroke: v.color, 'stroke-width': v.width || 2, 'stroke-dasharray': v.dash || '', ...markerAttrs(ed.kind) }, e);
  const lb = ed.label;
  if (lb) { if (!lb.beside) el('rect', { class: 'lbg', x: lb.x, y: lb.y, width: lb.w, height: lb.h, rx: 4 }, e); el('text', { class: 'lb', x: lb.x + lb.w / 2, y: lb.y + 12 }, e, lb.text); }
  edgeById[ed.id] = { ...ed, e, d: [d, rounded([...ed.pts].reverse())], len: ed.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - ed.pts[i][0], p[1] - ed.pts[i][1]), 0) };
});
DATA.nodes.forEach((n) => {
  const g = el('g', { class: 'node', 'data-id': n.id, transform: `translate(${n.x} ${n.y})` }, layer('nodes'));
  g.style.setProperty('--c', n.color);
  const d = n.shape && outline(n.shape, n.w, n.h);
  if (n.life) el('path', { class: 'life', d: `M${n.w / 2} ${n.h}v${n.life}` }, g);
  const glow = d ? el('path', { class: 'glow', d }, g) : el('rect', { class: 'glow', x: -3, y: -3, width: n.w + 6, height: n.h + 6, rx: 11 }, g);
  if (d) el('path', { class: 'card', d }, g);
  else { el('rect', { class: 'card', width: n.w, height: n.h, rx: 8 }, g); el('rect', { class: 'bar', x: 0, y: 8, width: 4, height: n.h - 16, rx: 2 }, g); }
  if (n.icon) el('use', { href: '#i-' + n.icon, x: 11, y: n.h / 2 - 9, width: 18, height: 18 }, g);
  (n.rules || []).forEach((y) => el('path', { class: 'rule', d: `M0 ${y}H${n.w}` }, g));
  n.lines.forEach((l) => el('text', { class: l.cls, x: l.x, y: l.y, ...(n.mid ? { 'text-anchor': 'middle' } : {}) }, g, l.text));
  const b = el('g', { class: 'bdg', opacity: 0 }, layer('badges'));
  el('rect', { height: 16, rx: 8, y: -12 }, b); el('text', { y: 0 }, b);
  nodeById[n.id] = { ...n, e: g, glow, b, cx: n.cx };
});
// Sequence frames and activation bars: drawn once from baked geometry, revealed per step in buildTimeline.
const frameById = {}, barById = {};
DATA.frames.forEach((f) => {
  const g = el('g', { class: 'frame', 'data-frame': f.id }, layer('frames'));
  el('rect', { x: f.x, y: f.y, width: f.w, height: f.h, rx: 8 }, g);
  el('rect', { class: 'ftab', x: f.x + 8, y: f.y - 1, width: f.tabW, height: 16, rx: 3 }, g);
  el('text', { class: 'ftx', x: f.x + 8 + f.tabW / 2, y: f.y + 11, 'text-anchor': 'middle' }, g, f.kind + (f.label ? ' ' + f.label : ''));
  frameById[f.id] = g;
});
DATA.bars.forEach((b) => {
  const g = el('g', { class: 'abar', 'data-bar': b.id }, layer('bars'));
  g.style.setProperty('--c', nodeById[b.node]?.color || 'var(--k0)');
  el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 3 }, g);
  barById[b.id] = g;
});

const stateOf = (o, step) => (o.hidden || []).includes(step) ? 'off' : (o.ghost || []).includes(step) ? 'ghost' : step >= (o.from || 1) ? 'on' : 'off'; // hidden wins over ghost and from
// A step's own appear/ghost lists override the node's from/ghost for that step only, then its own rules resume.
const nodeState = (n, step) => { const st = DATA.steps[step - 1];
  return (st?.appear || []).includes(n.id) ? 'on' : (st?.ghost || []).includes(n.id) ? 'ghost' : stateOf(n, step); };
const badgeOf = (n, step) => { const st = DATA.steps[step - 1], s = nodeState(n, step);
  // A ghost badge only for a node-level ghost: a step-level ghost is dimmed without NOT YET.
  return n.newAt === step ? 'new' : s === 'ghost' && !(st?.ghost || []).includes(n.id) ? 'ghost'
  : (Object.hasOwn(st?.badges || {}, n.id) && st.badges[n.id]) || n.badges[step]
  || DATA.badgeRules.find((r) => step >= r.from && r.kinds.includes(n.kind))?.badge || ''; };
const edgeState = (ed, step) => {
  const s = [stateOf(ed, step), nodeState(nodeById[ed.a], step), nodeState(nodeById[ed.b], step)];
  return HOOK.away?.(ed, step - 1) || s.includes('off') ? 'off' : s.includes('ghost') ? 'ghost' : 'on';
};
let openers = [], exactFrame = false; // the opening fades of this step; an explicit t or cp in the URL keeps its frame
let anims = [], master = null, dur = 0, cur = 0, shown = null, stepDurations = [], revealEls = [], cps = [], playedHops = [], stepStarts = [];
const S = { playing: true, loop: true, rate: 1 };
// Feature hooks (TASK-184). A feature file is inlined at the marker near the end of this file, only when the spec lists it, and
// sets these optional functions: step(i) after step i is shown; play(on) after play (true) or pause (false); stop() when the reader
// scrubs or opens a card; hold() returns true to keep a step's end waiting, and release() then lets it go on; view(v) maps the
// camera before it is written to the viewBox. Without a feature none is set, so each call is a no-op.
// route.js (TASK-187, TASK-188) adds card(id) when a card opens, refresh() after a step or a fold, and ready() after the first step.
const HOOK = {};
// Stories (TASK-182.2, stories-page.js): span(i) is the first and last step of the story step i is in; away(item, i) is true when
// a card or link is not in that story; start() is the step to show first (undefined: ?step); chrome(i) runs after the controls
// show step i; panel(id) after the card panel is drawn. Without a story page none of them is set.
const range = (i) => HOOK.span?.(i) || [0, N - 1];
let held = false; // the end of a step waits on HOOK.hold
// The clock of a step has ended: the next step, the loop of its story, or the stop on its last step. A held end waits for release().
function ended() {
  if (!S.playing) return;
  if (HOOK.hold?.()) { held = true; return; }
  const [a, b] = range(cur);
  if (cur < b) go(cur + 1);
  else if (S.loop) go(a);
  else { S.playing = false; syncUI(); }
}
// A paused story keeps its held end: Play then resumes it, and a last step is restarted only when it really finished.
function release() { if (held && S.playing) { held = false; ended(); } }
let openId = null, panelPaused = false; // the card whose panel is open; whether that panel paused a playing story
const resolve = (ref, off, T) => {
  let t = 0;
  if (typeof ref === 'number') t = ref;
  else if (typeof ref === 'string') { const [id, k] = ref.split('.'); t = (T[id] || {})[k] || 0; }
  return t + (off || 0);
};
function buildTimeline(step) {
  const st = DATA.steps[step], tasks = [], T = Object.create(null), starts = []; // starts: each journey and chip with its start time (route.js)
  ['trail', 'packets', 'chips'].forEach((k) => layer(k).replaceChildren());
  const now = { nodes: {}, edges: {} }, fresh = []; // fresh: what this step shows that the last one did not, for revealing it
  DATA.nodes.forEach((n) => { now.nodes[n.id] = [nodeState(n, step + 1), badgeOf(n, step + 1)]; });
  DATA.edges.forEach((e) => { now.edges[e.id] = edgeState(e, step + 1); });
  DATA.nodes.forEach((n) => {
    const o = nodeById[n.id], [s, b] = now.nodes[n.id], p = shown?.nodes[n.id];
    o.e.dataset.state = s; o.e.classList.toggle('changed', b === 'changed'); o.e.classList.toggle('failed', b === 'failed');
    if (s !== 'off' && (!p || p[0] === 'off')) { tasks.push({ el: o.e, kf: [{ opacity: 0 }, { opacity: s === 'ghost' ? .42 : 1 }], delay: 0, dur: 700 }); if (s === 'on' && step > 0 && nodeState(n, step) === 'off') fresh.push(o.e); }
    if (b && (!p || p[1] !== b) && b !== 'unchanged') tasks.push({ el: o.glow, kf: [0, 1, .2, 1, 0].map((v) => ({ opacity: v, stroke: b === 'new' ? 'var(--new)' : b === 'failed' || b === 'gone' ? 'var(--fail)' : 'var(--chg)' })), delay: 200, dur: 1800 });
    o.b.setAttribute('class', 'bdg ' + b); o.b.setAttribute('opacity', b && s !== 'off' ? 1 : 0);
    if (b) {
      const w = DATA.badgeW[b], tx = o.b.lastChild;
      tx.textContent = DATA.badgeLabels[b]; tx.setAttribute('x', w / 2);
      o.b.firstChild.setAttribute('width', w);
      o.b.setAttribute('transform', `translate(${rnd(o.x + o.w - w - 6)} ${o.y})`);
      if (!p || p[1] !== b) tasks.push({ el: o.b, kf: [{ opacity: 0 }, { opacity: 1 }], delay: 0, dur: 600 });
    }
  });
  DATA.edges.forEach((e) => {
    const o = edgeById[e.id], s = now.edges[e.id], p = shown?.edges[e.id];
    o.e.dataset.state = s;
    if (s !== 'off' && (!p || p === 'off')) tasks.push({ el: o.e, kf: [{ opacity: 0 }, { opacity: s === 'ghost' ? .35 : 1 }], delay: 0, dur: 700 });
  });
  DATA.groups.forEach((g) => {
    const e = groupById[g.id], s = groupShown(g, step + 1) ? 'on' : 'off';
    if (s === 'on' && e.dataset.state === 'off') tasks.push({ el: e, kf: [{ opacity: 0 }, { opacity: 1 }], delay: 0, dur: 700 });
    e.dataset.state = s;
    const hit = e.querySelector('.hit');
    if (hit) hit.setAttribute('tabindex', s === 'on' ? '0' : '-1'); // a boundary that has not appeared is not foldable yet
  });
  // A frame shows from its from step; a bar from the from step of the message that activates it.
  DATA.frames.forEach((f) => {
    const e = frameById[f.id], s = step + 1 >= (f.from || 1) ? 'on' : 'off';
    if (s === 'on' && e.dataset.state === 'off') tasks.push({ el: e, kf: [{ opacity: 0 }, { opacity: 1 }], delay: 0, dur: 700 });
    e.dataset.state = s;
  });
  DATA.bars.forEach((b) => {
    const e = barById[b.id], s = step + 1 >= (b.from || 1) ? 'on' : 'off';
    if (s === 'on' && e.dataset.state === 'off') tasks.push({ el: e, kf: [{ opacity: 0 }, { opacity: 1 }], delay: 0, dur: 700 });
    e.dataset.state = s;
  });
  reopened.forEach((e) => { tasks.push({ el: e, kf: [{ opacity: 0 }, { opacity: 1 }], delay: 0, dur: 700 }); fresh.push(e); }); // what a step opens fades in as new
  reopened = [];
  shown = now;
  const h0 = (st.journeys || [])[0]?.hops[0];
  revealEls = st.zoom && groupById[st.zoom] ? [groupById[st.zoom]] : fresh.length ? fresh : h0 ? [edgeById[h0[0]].e] : []; // a zoomed step reveals its boundary
  let end = 0;
  playedHops = [];
  const hop = (h, kind, fizzle, t, optional) => {
    const ed = edgeById[h[0]], d = ed.d[h[1] === 1 ? 0 : 1];
    const hd = Math.max(P.minHop, (fizzle ? ed.len * .72 : ed.len) / P.speed);
    playedHops.push({ edge: h[0], dir: h[1], kind, start: t, dur: hd, fizzle: !!fizzle, optional: !!optional });
    const pk = el('g', { class: 'pk' + (optional ? ' opt' : '') }, layer('packets'));
    pk.style.offsetPath = `path("${d}")`;
    shape(pk, kind);
    if (hiddenEdgeOf(ed)) pk.style.display = 'none'; // the packet travels a wire folded into a collapsed boundary
    const top = optional ? .6 : 1; // an optional branch is drawn lighter: it happens only sometimes
    tasks.push({ el: pk, kf: [{ offsetDistance: '0%', opacity: top, offset: 0 },
      { offsetDistance: fizzle ? '72%' : '100%', opacity: top, offset: .93 },
      { offsetDistance: fizzle ? '72%' : '100%', opacity: 0, offset: 1 }], delay: sec(t), dur: sec(hd) + (fizzle ? 450 : 60) });
    const tr = el('path', { class: 'trail' + (optional ? ' opt' : ''), d, stroke: color(kind), 'stroke-width': DATA.traffic[kind].trail || 4.5 }, layer('trail'));
    if (hiddenEdgeOf(ed)) tr.style.display = 'none';
    tasks.push({ el: tr, kf: [{ opacity: 0, offset: 0 }, { opacity: .5, offset: .12 }, { opacity: .5, offset: .55 }, { opacity: 0, offset: 1 }], delay: sec(t), dur: sec(hd) + 650 });
    const dest = nodeById[h[1] === 1 ? ed.b : ed.a];
    if (dest && !fizzle) tasks.push({ el: dest.glow, kf: [{ opacity: 0, stroke: color(kind) }, { opacity: .9, stroke: color(kind) }, { opacity: 0, stroke: color(kind) }], delay: Math.max(0, sec(t + hd) - 100), dur: 700 });
    return t + hd + .03;
  };
  (st.journeys || []).forEach((j) => {
    const t0 = resolve(j.at, j.offset, T); starts.push({ t: t0, item: j });
    let t = t0;
    j.hops.forEach((h) => { t = hop(h, j.via?.[edgeById[h[0]].kind] || j.kind, j.fizzle, t, j.optional); });
    T[j.id] = { start: t0, turn: t, end: t };
    if (j.roundTrip) {
      t += P.dwell;
      [...j.hops].reverse().forEach((h) => { t = hop([h[0], -h[1]], j.replyVia?.[edgeById[h[0]].kind] || j.reply || j.kind, false, t, j.optional); });
      T[j.id].end = t;
    }
    end = Math.max(end, t);
  });
  // Reuse the first free row, even when an earlier chip ended before a longer neighbour.
  const rows = new Map();
  (st.chips || []).map((c) => ({ c, at: resolve(c.at, c.offset, T) })).sort((a, b) => a.at - b.at).forEach(({ c, at }) => {
    starts.push({ t: at, item: c });
    const n = nodeById[c.node], w = DATA.chipW[c.text];
    if (!rows.has(c.node)) rows.set(c.node, []);
    const ends = rows.get(c.node);
    let slot = ends.findIndex((end) => end <= at);
    if (slot < 0) slot = ends.length;
    ends[slot] = at + c.dur;
    const x = Math.max(V[0] + 4, Math.min(V[0] + V[2] - w - 4, n.cx - w / 2));
    const g = el('g', { class: 'chip t-' + (c.tone || 'def'), transform: `translate(${rnd(x)} ${n.y + n.h + 2 + slot * 21})` }, layer('chips'));
    if (hiddenNode(c.node)) g.style.display = 'none'; // a chip on a card folded into a collapsed boundary
    el('rect', { width: w, height: 19, rx: 9 }, g); el('text', { x: w / 2, y: 13.5 }, g, c.text);
    tasks.push({ el: g, kf: [{ opacity: 0, offset: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .88 }, { opacity: 0, offset: 1 }], delay: sec(at), dur: sec(c.dur) });
    end = Math.max(end, at + c.dur);
  });
  stepStarts = starts.sort((a, b) => a.t - b.t); // the route lists the moves in this order
  // Focus: dim the cards and wires no journey of this step touches. They stay drawn, so the topology is still there.
  const used = { nodes: new Set(), edges: new Set() };
  (st.journeys || []).forEach((j) => j.hops.forEach(([id]) => { used.edges.add(id); used.nodes.add(edgeById[id].a); used.nodes.add(edgeById[id].b); }));
  (st.chips || []).forEach((c) => used.nodes.add(c.node));
  DATA.nodes.forEach((n) => nodeById[n.id].e.classList.toggle('dim', (!!st.focus && !used.nodes.has(n.id) && now.nodes[n.id][1] !== 'failed') || !!HOOK.away?.(n, step)));
  DATA.edges.forEach((e) => edgeById[e.id].e.classList.toggle('dim', !!st.focus && !used.edges.has(e.id)));
  // Checkpoints: named moments the reader can jump to, in time order.
  cps = (st.checkpoints || []).map((c) => ({ label: c.label, optional: !!c.optional, ms: sec(resolve(c.at, c.offset, T)) })).sort((a, b) => a.ms - b.ms);
  drawCheckpoints();
  dur = sec(end + P.tail);
  stepDurations[step] = dur;
  openers = [];
  tasks.forEach((k) => {
    const a = k.el.animate(k.kf, { delay: k.delay, duration: k.dur, endDelay: Math.max(0, dur - k.delay - k.dur), fill: 'forwards', easing: 'linear' });
    anims.push(a);
    if (k.delay === 0 && k.kf.length === 2 && k.kf[0].opacity === 0) openers.push(a); // a fade that opens a card, wire, boundary, frame, bar or badge
  });
  master = $('#clock').animate([{ opacity: 0 }, { opacity: 0 }], { duration: dur, fill: 'forwards' });
  anims.push(master);
  master.onfinish = ended;
}
const seek = (ms) => anims.forEach((a) => { a.currentTime = ms; });
function drawCheckpoints() {
  const ol = $('#cps'); ol.replaceChildren(); ol.hidden = !cps.length;
  cps.forEach((c, i) => {
    const b = html('button', { type: 'button', className: c.optional ? 'opt' : '', title: `Jump to ${c.label} (${(c.ms / 1000).toFixed(1)} s)${c.optional ? ', only sometimes' : ''}`,
      'aria-label': `Jump to ${c.label}${c.optional ? ' (optional)' : ''}` }, html('li', {}, ol), c.label);
    b.onclick = () => seekCheckpoint(i);
  });
}
// Jump to a checkpoint; it keeps playing when it was playing, and stays put when paused.
function seekCheckpoint(i) { if (cps[i]) seek(Math.min(cps[i].ms, dur - 1)); }
function markCheckpoint(t) {
  let on = -1; cps.forEach((c, i) => { if (c.ms <= t + 1) on = i; });
  [...$('#cps').children].forEach((li, i) => { const b = li.firstChild; if (i === on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
}
function setPlaying(p) {
  panelPaused = false; // a play or pause by the reader is their own choice: closing the card panel does not resume
  // With looping off the clock stops on the last frame. Play starts a fresh run.
  if (p && !S.playing && cur === range(cur)[1] && master.currentTime >= dur && !held) { // a held end (a voice still speaking) resumes, it does not restart
    S.playing = true;
    go(range(cur)[0]);
    return;
  }
  S.playing = p;
  if (p) { const t = Math.min(master.currentTime, dur - 1); seek(t); anims.forEach((a) => { a.updatePlaybackRate(S.rate); a.play(); }); }
  else { const t = master.currentTime; document.getAnimations().forEach((a) => a.pause()); seek(t); }
  syncUI();
  HOOK.play?.(p);
}
// The camera is the picture's viewBox. A step zooms to its boundary over ZOOM_MS from its start, from wherever the camera was;
// it is worked out from the step's own clock, so pause, seek and speed hold it. A click on a closed box runs on its own clock.
// Natural size keeps the whole picture (reveal() scrolls to the boundary instead); reduced motion jumps.
const ZOOM_MS = 900, ZOOM_PAD = 24, FULL = DATA.view.slice();
const OPEN_MS = Math.max(ZOOM_MS, 700); // the opening of a step is done by then: its fades (700 ms) and its zoom
let camFrom = FULL, camTo = null, camLast = FULL, shownView = '', click = null, reopened = [], camSettled = false;
const isNatural = () => document.documentElement.classList.contains('natural');
const ease = (p) => (p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// A target is a boundary id, or null / '' for the whole picture. Its viewBox is worked out against the stage as it is now,
// so a resize leaves no stale camera: the boundary keeps its room, and the on-screen scale stays between the whole picture's
// and twice it (grown around the boundary's centre). The picture fits the stage with preserveAspectRatio, so a viewBox w wide
// shows at the stage width over w.
function boxView(id) {
  const g = DATA.groups.find((x) => x.id === id), r = $('#svg').getBoundingClientRect();
  if (!r.width || !r.height) return FULL;
  const s0 = Math.min(r.width / FULL[2], r.height / FULL[3]), ar = r.width / r.height;
  const want = Math.max(g.w + 2 * ZOOM_PAD, (g.h + 2 * ZOOM_PAD) * ar), w = Math.min(r.width / s0, Math.max(r.width / (2 * s0), want)), h = w / ar;
  return [g.x + g.w / 2 - w / 2, g.y + g.h / 2 - h / 2, w, h];
}
const viewOf = (target) => (target ? boxView(target) : FULL);
const stepZoom = (i) => { const z = DATA.steps[i].zoom; return z && groupById[z] ? z : null; };
const stepCam = (t) => (reducedMotion.matches || camSettled ? viewOf(camTo) : mix(camFrom, viewOf(camTo), ease(Math.min(1, Math.max(0, t) / ZOOM_MS))));
// The camera now: the step's own camera, or a click's zoom over it while that runs (and held after it, when it opened a box).
function cameraNow() {
  if (isNatural()) return FULL;
  const step = stepCam((master && master.currentTime) || 0);
  if (!click) return step;
  const p = Math.min(1, (performance.now() - click.t0) / ZOOM_MS);
  if (p < 1) return mix(click.from, click.to === null ? step : viewOf(click.to), ease(p));
  if (click.hold) return viewOf(click.to);
  click = null;
  return step;
}
// A click on a closed box zooms to it, or back out, on the click's own clock, so it runs while the story is paused.
function zoomClick(id) {
  if (isNatural()) return;
  const g = DATA.groups.find((x) => x.id === id), t0 = reducedMotion.matches ? -Infinity : performance.now(), from = camLast.slice();
  if (!collapsed.has(id)) { click = { from, to: id, hold: true, t0 }; return; }
  const c = stepCam((master && master.currentTime) || 0), cx = c[0] + c[2] / 2, cy = c[1] + c[3] / 2;
  // The step's view pointing inside the box that just closed shows the whole picture; otherwise the step's own camera.
  const inside = cx >= g.x && cx <= g.x + g.w && cy >= g.y && cy <= g.y + g.h;
  click = inside ? { from, to: '', hold: true, t0 } : { from, to: null, hold: false, t0 };
}
function showView(v) { camLast = v; const s = (HOOK.view ? HOOK.view(v) : v).map((n) => +n.toFixed(2)).join(' '); if (s !== shownView) { shownView = s; $('#svg').setAttribute('viewBox', s); } }
// A step sets its closed boxes: one it closes here is closed, one it opens is open. The reader's toggles of those boxes last
// until the next step; the folds of other boundaries persist. What a step opens fades in and counts as new.
function syncClosed(step) {
  const wasN = H.nodes, wasG = H.groups, wasE = new Set(DATA.edges.filter(hiddenEdgeOf).map((e) => e.id));
  DATA.groups.forEach((g) => { if (g.closed) (g.closed.includes(step + 1) ? collapsed.add(g.id) : collapsed.delete(g.id)); });
  applyCollapse();
  reopened = [
    ...DATA.nodes.filter((n) => wasN.has(n.id) && !hiddenNode(n.id) && nodeState(n, step + 1) !== 'off').map((n) => nodeById[n.id].e),
    ...DATA.edges.filter((ed) => wasE.has(ed.id) && !hiddenEdgeOf(ed) && edgeState(ed, step + 1) !== 'off').map((ed) => edgeById[ed.id].e),
    ...DATA.groups.filter((g) => wasG.has(g.id) && !H.groups.has(g.id) && groupShown(g, step + 1)).map((g) => groupById[g.id]),
  ];
}
function go(i) {
  cur = Math.max(0, Math.min(N - 1, i));
  held = false;
  manualScroll = false; // a new step re-arms the animation following after a manual scroll
  anims.forEach((a) => { a.onfinish = null; a.cancel(); }); anims = [];
  syncClosed(cur);
  camFrom = camLast.slice(); camTo = stepZoom(cur); click = null; camSettled = false;
  buildTimeline(cur);
  anims.forEach((a) => { a.pause(); a.currentTime = 0; });
  // Paused, a step shows its opening finished at its camera's target: the clock stays at 0, and Play does not replay the opening.
  if (!S.playing && !exactFrame) { openers.forEach((a) => a.cancel()); anims = anims.filter((a) => !openers.includes(a)); camSettled = true; }
  exactFrame = false;
  setPlaying(S.playing);
  drawChrome();
  refresh();
  reveal();
  HOOK.step?.(cur);
}
const dots = $('#dots'), addlist = $('#addlist');
let dotsFrom = -1; // the first step the buttons show, in the chosen story; rebuilt when the story changes (numbered from 1)
function drawDots(a, b) {
  if (dotsFrom === a) return;
  dotsFrom = a; dots.replaceChildren();
  for (let i = a; i <= b; i++) { const k = i - a + 1, bt = html('button', { type: 'button', title: `Step ${k}: ${DATA.steps[i].title}`, 'aria-label': `Go to step ${k}` }, dots, k); bt.onclick = () => go(i); }
}
if (!DATA.checklist.length) $('#adds').hidden = true; // nothing to list: no empty heading
DATA.checklist.forEach((a) => {
  const li = html('li', {}, addlist);
  const button = html('button', { type: 'button', 'aria-label': `Go to step ${a.step}: ${a.label}` }, li);
  button.onclick = () => go(a.step - 1);
  const bx = html('span', { className: 'box', 'aria-hidden': 'true' }, button);
  bx.innerHTML = '<svg viewBox="0 0 24 24"><use href="#i-check"/></svg>';
  html('span', {}, button, a.label);
  a.li = li;
});
// Use the same step states and folded boundaries as the picture.
function drawOutline() {
  const nodes = DATA.nodes.filter((n) => shown.nodes[n.id][0] !== 'off' && !hiddenNode(n.id));
  const links = DATA.edges.filter((e) => shown.edges[e.id] !== 'off' && !hiddenEdgeOf(e));
  const dim = (state) => state === 'ghost' ? ' (dimmed)' : '';
  const parts = nodes.map((n) => n.title + dim(shown.nodes[n.id][0]) + (shown.nodes[n.id][1] === 'failed' ? ' (failed)' : shown.nodes[n.id][1] === 'gone' ? ' (gone)' : ''));
  for (const g of DATA.groups) if (collapsed.has(g.id) && groupById[g.id].dataset.state === 'on' && !groupById[g.id].style.display)
    parts.push((g.title || g.id) + ' (collapsed)');
  const wires = [...new Set(links.map((e) => `${who(e.a)} to ${who(e.b)}${e.label ? ` (${e.label.text})` : ''}${dim(shown.edges[e.id])}`))];
  $('#outline').textContent = `Shows ${parts.join(', ')}.` + (wires.length ? ` Links: ${wires.join('; ')}.` : '');
}
function drawChrome() {
  const [a, b] = range(cur);
  drawDots(a, b);
  [...dots.children].forEach((bt, k) => { const i = a + k; bt.className = i < cur ? 'done' : ''; if (i === cur) bt.setAttribute('aria-current', 'step'); else bt.removeAttribute('aria-current'); });
  $('#capmeta').textContent = `Step ${cur + 1} of ${N}`;
  $('#captitle').textContent = DATA.steps[cur].title;
  $('#captext').textContent = DATA.steps[cur].caption;
  drawOutline();
  $('#svg').setAttribute('aria-label', `${DATA.title}. Step ${cur + 1} of ${N}.`);
  DATA.checklist.forEach(({ li, step }) => {
    li.classList.toggle('on', cur + 1 >= step);
    li.classList.toggle('cur', cur + 1 === step);
    if (cur + 1 === step) li.firstChild.setAttribute('aria-current', 'step');
    else li.firstChild.removeAttribute('aria-current');
  });
  syncUI();
}
function syncUI() {
  $('#pp').textContent = S.playing ? 'Pause' : 'Play';
  $('#loop').textContent = 'Loop: ' + (S.loop ? 'on' : 'off');
  $('#loop').setAttribute('aria-pressed', S.loop);
  HOOK.chrome?.(cur);
}
const rate = (r) => { S.rate = r; anims.forEach((a) => a.updatePlaybackRate(r)); };
$('#back').onclick = () => go(cur - 1);
$('#next').onclick = () => go(cur + 1);
$('#pp').onclick = () => setPlaying(!S.playing);
$('#loop').onclick = () => { S.loop = !S.loop; syncUI(); };
$('#rate').onchange = (e) => rate(+e.target.value);
$('#seek').oninput = (e) => { HOOK.stop?.(); if (S.playing) setPlaying(false); seek(e.target.value / 1000 * (dur - 1)); };
// Swipe the caption or header to change step (the picture itself keeps its own touch panning).
let swipe = null;
for (const area of [$('#cap'), document.querySelector('header')]) {
  area.addEventListener('touchstart', (e) => { swipe = e.touches.length === 1 && !e.target.closest('button,select,input') ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  area.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const dx = e.changedTouches[0].clientX - swipe[0], dy = e.changedTouches[0].clientY - swipe[1]; swipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) go(cur + (dx < 0 ? 1 : -1));
  }, { passive: true });
}
addEventListener('keydown', (e) => {
  // A fold button stops Space/Enter itself before this sees it. Browser shortcuts (Ctrl+L, Cmd+T, Alt+Left) are not ours.
  if (e.target.matches('input,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowRight') go(cur + 1);
  else if (e.key === 'ArrowLeft') go(cur - 1);
  else if (e.key === 'Home') go(range(cur)[0]);
  else if (e.key === 'End') go(range(cur)[1]);
  else if (e.key === 'l') { S.loop = !S.loop; syncUI(); }
  else if (e.key === 't') $('#theme').click();
  // Space plays or pauses, except on a button reached with Tab: there it presses that button, as a keyboard
  // user expects. A button focused by a mouse click or a touch keeps Space as play/pause.
  else if (e.key === ' ' && !(tabbed && e.target.matches('button,[role=button]'))) { e.preventDefault(); setPlaying(!S.playing); }
});
// How focus last moved: Tab sets it, a pointer press clears it. (:focus-visible cannot tell: any key press turns it on.)
let tabbed = false;
addEventListener('keydown', (e) => { if (e.key === 'Tab') tabbed = true; }, true);
addEventListener('pointerdown', () => { tabbed = false; }, true);
$('#legend').hidden = !DATA.legend.length; // no entries, no heading
DATA.legend.forEach((item) => {
  const k = typeof item === 'string' ? item : item.kind, label = typeof item === 'string' ? cap(k) : item.label;
  const d = html('div', {}, $('#legbody'));
  html('span', {}, d, label);
  const g = el('svg', { viewBox: '0 0 26 16' }, d, null);
  if (DATA.traffic[k]) { const inner = el('g', { transform: 'translate(13 8)' }, g); shape(inner, k, .8); }
  else { const v = DATA.edgeKinds[k]; el('path', { d: 'M1 8H25', stroke: v.color, 'stroke-width': v.width || 2, 'stroke-dasharray': v.dash || '', ...(v.end || v.start ? markerAttrs(k) : {}) }, g); }
});
// In natural mode the picture scrolls on both axes: keep the moving packet in view on both. A manual scroll,
// touch or pointer press wins for the rest of the step (a new step re-arms), and reduced motion never
// auto-scrolls. The fit overview shows the whole picture and needs no following.
let lastFollow = 0, manualScroll = false, chased = null;
const stage = $('#stage'), reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
stage.addEventListener('wheel', () => { manualScroll = true; }, { passive: true });
stage.addEventListener('touchmove', () => { manualScroll = true; }, { passive: true });
stage.addEventListener('pointerdown', (e) => { if (!e.target.closest('.hit,.node')) manualScroll = true; }); // a fold or card click is not a scroll intent
// A step that opens in natural mode (a dot, Next, ?step=N) scrolls to what it adds: the cards and boundaries that
// appear, or else the first wire a packet travels. Content that does not fit the stage aligns its top left corner
// instead of centring. A manual scroll or reduced motion leaves the stage alone.
function reveal() {
  if (reducedMotion.matches || manualScroll || !revealEls.length || !document.documentElement.classList.contains('natural')) return;
  if (stage.scrollWidth <= stage.clientWidth + 2 && stage.scrollHeight <= stage.clientHeight + 2) return;
  const s = stage.getBoundingClientRect(), pad = 24;
  const rs = revealEls.map((e) => e.getBoundingClientRect()).filter((r) => r.width || r.height);
  if (!rs.length) return;
  const r = { left: Math.min(...rs.map((b) => b.left)), right: Math.max(...rs.map((b) => b.right)), top: Math.min(...rs.map((b) => b.top)), bottom: Math.max(...rs.map((b) => b.bottom)) };
  const axis = (lo, hi, slo, shi) => {
    if (lo >= slo + pad && hi <= shi - pad) return 0; // already in view
    return hi - lo <= shi - slo - 2 * pad ? (lo + hi) / 2 - (slo + shi) / 2 : lo - slo - pad;
  };
  const dx = axis(r.left, r.right, s.left, s.right), dy = axis(r.top, r.bottom, s.top, s.bottom);
  if (dx || dy) stage.scrollBy({ left: dx, top: dy, behavior: 'instant' });
}
function follow(now) {
  if (reducedMotion.matches || manualScroll || !document.documentElement.classList.contains('natural')) return;
  if (now - lastFollow < 250 || (stage.scrollWidth <= stage.clientWidth + 2 && stage.scrollHeight <= stage.clientHeight + 2)) return;
  lastFollow = now;
  const s = stage.getBoundingClientRect(), pw = s.width * 0.2, ph = s.height * 0.2;
  // Several packets may fly at once. Stay with the one being chased while it is still flying; only then pick
  // the one that sticks out of the stage furthest. Re-picking every tick made the stage swing between two
  // packets at opposite edges.
  const flying = (c) => { if (c.style.display === 'none' || +getComputedStyle(c).opacity <= 0.5) return null; // folded into a collapsed boundary, or faded
    const b = c.getBoundingClientRect(); return b.width || b.height ? b : null; };
  let pk = chased && chased.isConnected && flying(chased) ? chased : null, worst = 0;
  if (!pk) for (const c of document.querySelectorAll('#L-packets .pk')) {
    const b = flying(c); if (!b) continue;
    const out = Math.max(s.top - b.top, b.bottom - s.bottom, s.left - b.left, b.right - s.right);
    if (out > worst) { worst = out; pk = c; }
  }
  chased = pk;
  if (!pk) return;
  const r = pk.getBoundingClientRect();
  // One scrollBy for both axes: a second smooth scroll on the stage would abort the first.
  const dx = r.left < s.left + pw ? r.left - s.left - s.width * 0.4 : r.right > s.right - pw ? r.right - s.right + s.width * 0.4 : 0;
  const dy = r.top < s.top + ph ? r.top - s.top - s.height * 0.4 : r.bottom > s.bottom - ph ? r.bottom - s.bottom + s.height * 0.4 : 0;
  if (dx || dy) stage.scrollBy({ left: dx, top: dy, behavior: 'smooth' });
}
(function tick() {
  if (S.playing) follow(performance.now());
  const t = (master && master.currentTime) || 0;
  $('#seek').value = Math.round(t / Math.max(1, dur - 1) * 1000);
  $('#clk').textContent = (t / 1000).toFixed(1) + ' s';
  if (cps.length) markCheckpoint(t);
  showView(cameraNow());
  requestAnimationFrame(tick);
})();
// Card panel (TASK-181): a card is a button while the reader can reach it. Click, Enter or Space opens its text; opening pauses
// a playing story, and Close resumes only what the panel paused. Text is set with textContent only.
const panel = $('#panel'), ph = $('#ph'), live = (id) => !hiddenNode(id) && nodeById[id].e.dataset.state !== 'off';
const usedIn = DATA.steps.map((st) => new Set([...(st.journeys || []).flatMap((j) => (j.hops || []).flatMap(([h]) => [edgeById[h].a, edgeById[h].b])), ...(st.chips || []).map((c) => c.node)]));
const part = (id, text) => { const s = $('#' + id); s.hidden = !text; s.querySelector('p').textContent = text || ''; };
// The reachable cards this one links to, once each: to, from or both, with the labels of its links.
function linksOf(id) {
  const by = new Map();
  for (const ed of DATA.edges) {
    if (ed.a === ed.b || (ed.a !== id && ed.b !== id) || hiddenEdgeOf(ed) || shown.edges[ed.id] === 'off') continue;
    const o = ed.a === id ? ed.b : ed.a, c = by.get(o) || { to: 0, from: 0, labels: [] };
    c[ed.a === id ? 'to' : 'from'] = 1; if (ed.label) c.labels.push(ed.label.text); by.set(o, c);
  }
  return [...by].filter(([o]) => live(o)).map(([o, c]) => ({ id: o, text: `${c.to && c.from ? 'to and from' : c.to ? 'to' : 'from'} ${nodeById[o].title}${c.labels.length ? ` (${c.labels.join(', ')})` : ''}` }));
}
function renderPanel() {
  const n = nodeById[openId], g = DATA.groups.filter((x) => x.members.includes(openId) && groupShown(x, cur + 1)), b = g.find((x) => !x.kids.some((k) => g.some((y) => y.id === k)));
  ph.textContent = n.title;
  part('pbox', b && `In ${b.title || b.id}`); part('pabout', n.about); part('pwatch', n.watch);
  const items = linksOf(openId), key = JSON.stringify(items), list = $('#plinklist'); // rebuilt only on change, so focus survives a step
  $('#plinks').hidden = !items.length;
  if (list.dataset.key !== key) { list.dataset.key = key; list.replaceChildren(); items.forEach(({ id, text }) => html('button', { type: 'button', className: 'pbtn', onclick: () => showCard(id) }, list, text)); }
  const [lo, hi] = range(cur), steps = usedIn.flatMap((set, i) => (set.has(openId) && i >= lo && i <= hi ? [i] : [])), sl = $('#pstepslist');
  $('#psteps').hidden = !steps.length;
  if (sl.dataset.card !== `${openId}/${lo}`) { sl.dataset.card = `${openId}/${lo}`; sl.replaceChildren(); steps.forEach((i) => html('button', { type: 'button', className: 'pbtn', onclick: () => go(i), 'data-step': i }, sl, `${i - lo + 1}. ${DATA.steps[i].title}`)); }
  for (const bt of sl.children) { if (+bt.dataset.step === cur) bt.setAttribute('aria-current', 'step'); else bt.removeAttribute('aria-current'); }
  const sp = $('#psrc'), p = sp.querySelector('p'), src = n.source || '';
  sp.hidden = !src; p.replaceChildren();
  if (/^https?:\/\//.test(src)) html('a', { href: src, target: '_blank', rel: 'noopener noreferrer' }, p, src); else p.textContent = src; // any other scheme is text
  HOOK.panel?.(openId);
}
// A story paused early in a step runs on to the end of its opening, so no card is caught half faded or the camera mid-zoom.
function settleOpening() {
  seek(Math.min(Math.max(master.currentTime, OPEN_MS), dur - 1));
  showView(cameraNow()); // the view is current before dock measures the card
}
function showCard(id) {
  if (!nodeById[id] || !live(id)) return;
  HOOK.stop?.();
  if (openId !== null) nodeById[openId].e.classList.remove('sel');
  if (S.playing) { setPlaying(false); panelPaused = true; settleOpening(); } // setPlaying clears the flag, so it is set after
  openId = id; HOOK.card?.(id); nodeById[id].e.classList.add('sel'); panel.hidden = false;
  dock(id); renderPanel(); syncAccess(); ph.focus({ preventScroll: true }); lift(id);
}
// Docks the panel on the right, or on the left when the right side would cover the card. Decided when a card is shown only,
// so a step change does not move it.
function dock(id) {
  const s = $('#stage').getBoundingClientRect(), r = nodeById[id].e.querySelector('.card').getBoundingClientRect(), w = panel.offsetWidth || 300;
  const right = r.right > s.right - w, left = r.left < s.left + w;
  panel.classList.toggle('left', right && !left);
}
// On a phone the sheet covers the bottom half: the page moves just enough for the opened card to sit above it (a jump under
// reduced motion), and the body gets room at the bottom while the sheet is open (style.css, body.sheet).
function lift(id) {
  if (!matchMedia('(max-width:900px)').matches) return;
  document.body.classList.add('sheet');
  const over = nodeById[id].e.querySelector('.card').getBoundingClientRect().bottom - panel.getBoundingClientRect().top + 8;
  if (over > 0) scrollBy({ top: over, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}
// Closes the open card. Focus goes back to it when it can still take focus.
function closeCard(back = true) {
  if (openId === null) return;
  const id = openId, resume = panelPaused;
  nodeById[id].e.classList.remove('sel'); openId = null; panel.hidden = true; document.body.classList.remove('sheet');
  if (resume) setPlaying(true); // setPlaying clears the flag
  syncAccess();
  if (back && live(id)) nodeById[id].e.focus({ preventScroll: true });
}
// The reachable cards take focus and a click; the open one reports aria-expanded.
function syncAccess() {
  for (const { id } of DATA.nodes) { const e = nodeById[id].e; if (live(id)) e.setAttribute('tabindex', '0'); else e.removeAttribute('tabindex'); e.setAttribute('aria-expanded', String(openId === id)); }
}
// After a step or a fold: the open panel follows its card, or closes with it.
function refresh() { syncAccess(); if (openId !== null) { if (live(openId)) renderPanel(); else closeCard(false); } HOOK.refresh?.(); }
DATA.nodes.forEach(({ id, title }) => {
  const e = nodeById[id].e, toggle = () => (openId === id ? closeCard() : showCard(id));
  e.setAttribute('role', 'button'); e.setAttribute('aria-label', `About ${title}`);
  e.addEventListener('click', toggle);
  e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); toggle(); } }); // Space here does not play
});
$('#pclose').onclick = () => closeCard();
addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCard(); });
// Printing shows the finished step: stop and jump to the end of this step's animation.
addEventListener('beforeprint', () => { setPlaying(false); seek(dur - 1); });
document.documentElement.style.setProperty('--vw', DATA.view[2]); document.documentElement.style.setProperty('--vh', DATA.view[3]);
window.__storyboard = { total: () => N, step: () => cur + 1, duration: () => dur, durations: () => stepDurations.slice(),
  go, play: () => setPlaying(true), pause: () => setPlaying(false), setPaused: setPlaying, setRate: rate, playing: () => S.playing, view: () => DATA.view, camera: () => camLast.slice(),
  mode: () => document.documentElement.classList.contains('natural') ? 'natural' : 'fit',
  showCard, hideCard: () => closeCard(), card: () => openId, toggleGroup, collapsed: () => [...collapsed], checkpoints: () => cps.map((c) => ({ ...c })), seekCheckpoint, hops: () => playedHops.map((h) => ({ ...h })),
  animations: () => document.getAnimations().filter((a) => a.playState === 'running').length }; // setPaused is the legacy alias of setPlaying: setPaused(false) pauses
const q = new URLSearchParams(location.search);
applyCollapse(); // idempotent with no collapsed ids: it also fixes every box to its baked geometry
// Theme: ?theme=dark|light wins, then the system setting; light when there is no preference.
const root = document.documentElement, tb = $('#theme');
const setTheme = (t) => { root.dataset.theme = t; tb.textContent = t === 'dark' ? 'Light' : 'Dark'; tb.setAttribute('aria-label', `Switch to ${t === 'dark' ? 'light' : 'dark'} mode`); };
setTheme(['dark', 'light'].includes(q.get('theme')) ? q.get('theme') : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
// Picture mode: 'fit' scales the whole view into the stage, 'natural' shows it at readable size with two-axis
// scrolling. A large picture (the build says its scale at 1280x720 is under 1) and a small screen open natural;
// `?fit` forces the overview. The Fit button toggles at every size.
const fitBtn = $('#fit'), setMode = (natural) => {
  document.documentElement.classList.toggle('natural', natural);
  fitBtn.setAttribute('aria-pressed', String(!natural));
  fitBtn.textContent = natural ? 'Fit' : 'Natural size';
  manualScroll = false;
};
fitBtn.onclick = () => setMode(!document.documentElement.classList.contains('natural'));
setMode(!q.has('fit') && ((DATA.scale ?? 1) < 1 || matchMedia('(max-width:900px)').matches));
tb.onclick = () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
S.loop = q.get('loop') !== '0';
S.playing = !q.has('paused') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
// A caption wraps in full. Reserve the height of the longest one at this width so the footer, and with it the
// picture, does not move when the step changes. Re-measured when the width changes or the fonts arrive.
function fitCaption() {
  const p = $('#captext'), keep = p.textContent;
  p.style.minHeight = '0';
  let tall = 0;
  for (const s of DATA.steps) { p.textContent = s.caption; tall = Math.max(tall, p.offsetHeight); }
  p.textContent = keep; p.style.minHeight = tall + 'px';
}
addEventListener('resize', fitCaption);
document.fonts?.ready.then(fitCaption);
/*FEATURES*/
exactFrame = q.has('t') || q.has('cp');
go(HOOK.start?.() ?? (parseInt(q.get('step'), 10) || 1) - 1);
HOOK.ready?.(); // TASK-188: ?card=ID (route.js), after the first step is drawn
fitCaption();
if (q.has('paused')) { setPlaying(false); seek(Math.max(0, Math.min(dur - 1, (parseFloat(q.get('t')) || 0) * 1000))); }
if (q.has('cp')) { const i = (parseInt(q.get('cp'), 10) || 1) - 1; if (q.has('paused')) setPlaying(false); seekCheckpoint(i); } // ?cp=N jumps to the Nth checkpoint of the step
})();
