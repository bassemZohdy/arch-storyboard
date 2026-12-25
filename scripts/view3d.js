// The 3D view (TASK-185): the flat picture turned by 28 degrees (a left-to-right diagram rises to the right) and tilted by 42, its cards raised as slabs with two visible side
// faces. Inlined into the runtime only when the spec lists "3d" (layered and deployment diagrams). It uses the runtime's scope:
// DATA, HOOK, $, el, html, nodeById, q, showView, cameraNow, dock, openId, shownView. The layers are wrapped once, at load; a
// toggle only changes the class on <html>, the camera and the --vw/--vh sizes, so focus, the clock and the SVG stay as they are.
(() => {
// A card is RAISE high. Its open boundaries' title rows move up TITLE_UP, clear of the raised cards inside them.
const YAW = -28 * Math.PI / 180, TILT = 42 * Math.PI / 180, RAISE = 11, TITLE_UP = 8;
const sy = Math.sin(YAW), cy = Math.cos(YAW), ct = Math.cos(TILT), tn = Math.tan(TILT);
// The screen is M times a flat point. A point raised by RAISE moves by LIFT in flat units, which is RAISE straight up on screen.
const M = [cy, sy * ct, -sy, cy * ct], LIFT = [-RAISE * tn * sy, -RAISE * tn * cy];
const proj = ([x, y]) => [M[0] * x + M[2] * y, M[1] * x + M[3] * y];
const corners = ([x, y, w, h]) => [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
const bbox = (ps) => { const xs = ps.map((p) => p[0]), ys = ps.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys); return [x0, y0, Math.max(...xs) - x0, Math.max(...ys) - y0]; };
// The projected content: raised cards with room for their badge above and their chips below, then boundaries and wires.
const rows = {};
DATA.steps.forEach((st) => { const c = {}; (st.chips || []).forEach((ch) => { c[ch.node] = (c[ch.node] || 0) + 1; }); for (const k in c) rows[k] = Math.max(rows[k] || 0, c[k]); });
const pts = [];
DATA.nodes.forEach((n) => { const r = [n.x, n.y - 14, n.w, n.h + 4 + 21 * (rows[n.id] || 0)]; pts.push(...corners(r), ...corners(r).map((p) => [p[0] + LIFT[0], p[1] + LIFT[1]])); });
DATA.groups.forEach((g) => pts.push(...corners([g.x, g.y, g.w, g.h])));
DATA.edges.forEach((ed) => { pts.push(...ed.pts); if (ed.label) pts.push(...corners([ed.label.x, ed.label.y, ed.label.w, ed.label.h])); });
// The content box, with a margin of 12 on each side. The flat whole picture projects to QD.
const CB = bbox(pts.map(proj)).map((v, i) => (i < 2 ? v - 12 : v + 24));
// A flat view maps to its projected bounding box, cut to the content box. A boundary lies in both, so it stays whole; the cut
// view is never larger than the picture, and it changes continuously with the view, so transitions stay smooth.
const cut = (b) => { const x0 = Math.max(b[0], CB[0]), y0 = Math.max(b[1], CB[1]), x1 = Math.min(b[0] + b[2], CB[0] + CB[2]), y1 = Math.min(b[1] + b[3], CB[1] + CB[3]); return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : CB.slice(); };
// Natural size: one picture unit becomes K pixels, so a card title keeps its flat height on the screen.
const K = Math.hypot(M[0], M[1]) / ct, f = (v) => +v.toFixed(4), root3 = document.documentElement;
const mix = (c, p, b) => `color-mix(in srgb,var(${c}) ${p}%,var(${b}))`;
html('style', {}, document.head, `html.v3 #L-3d{transform:matrix(${[...M.map(f), 0, 0]})}`
  + `html.v3 #L-nodes,html.v3 #L-badges,html.v3 #L-chips{transform:translate(${f(LIFT[0])}px,${f(LIFT[1])}px)}`
  + '.side{display:none}html.v3 .side{display:inline}'
  + `html.v3 .sa{fill:${mix('--c', 55, '--bg')}}html.v3 .sb{fill:${mix('--c', 28, '--bg')}}`
  + [['changed', '--chg'], ['failed', '--fail']].map(([k, c]) => `html.v3 .${k} .sa{fill:${mix(c, 55, '--bg')}}html.v3 .${k} .sb{fill:${mix(c, 28, '--bg')}}`).join('')
  + `html.v3 .sel .sa{fill:${mix('--acc', 55, '--bg')}}html.v3 .sel .sb{fill:${mix('--acc', 28, '--bg')}}`
  + 'html.v3 .sel .side{stroke:var(--acc);stroke-width:1.5}'
  + `html.v3 .group:not(.closed) .head,html.v3 .group:not(.closed) .hit{transform:translateY(-${TITLE_UP}px)}`
  + '@media (forced-colors:active){html.v3 .side{fill:Canvas;stroke:CanvasText}}');
// The card outline in its own units. A rectangle is exact; any other shape is sampled along its path.
const outlineOf = (c) => {
  if (c.tagName === 'rect') { const w = +c.getAttribute('width'), h = +c.getAttribute('height'); return [[0, 0], [w, 0], [w, h], [0, h]]; }
  const len = c.getTotalLength(), out = [];
  for (let i = 0; i < 48; i++) { const p = c.getPointAtLength(len * i / 48); out.push([p.x, p.y]); }
  return out;
};
// An edge faces the viewer when its outward normal points against LIFT. Its face runs from the footprint (the edge moved by -LIFT)
// up to the edge. Faces are split in two groups, one per shade: horizontal-ish faces (a) and upright ones (b).
const facesOf = (poly) => {
  const area = poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area < 0 ? -1 : 1;
  const a = [], b = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length], nx = sg * (q[1] - p[1]), ny = -sg * (q[0] - p[0]);
    if (nx * LIFT[0] + ny * LIFT[1] >= 0) return;
    (Math.abs(ny) > Math.abs(nx) ? a : b).push(`M${p[0] - LIFT[0]} ${p[1] - LIFT[1]}L${q[0] - LIFT[0]} ${q[1] - LIFT[1]}L${q[0]} ${q[1]}L${p[0]} ${p[1]}Z`);
  });
  return [a.join(''), b.join('')];
};
DATA.nodes.forEach((n) => {
  const g = nodeById[n.id].e, [sa, sb] = facesOf(outlineOf(g.querySelector('.card')));
  [['sb', sb], ['sa', sa]].forEach(([k, d]) => g.insertBefore(el('path', { class: 'side ' + k, d }, null), g.firstChild));
});
// The layers move into one group, once. Nothing moves again, so no element loses focus when the view changes.
const svg = $('#svg'), layers = [...svg.children].filter((c) => c.id.startsWith('L-'));
const wrap = el('g', { id: 'L-3d' }, null);
svg.insertBefore(wrap, layers[0]);
layers.forEach((l) => wrap.appendChild(l));
const btn = html('button', { type: 'button', id: 'view3d', 'aria-pressed': 'false', title: 'Show the picture turned and tilted (key 3)' }, null, '3D view');
$('#fit').after(btn);
let on3 = false;
HOOK.view = (v) => (on3 ? cut(bbox(corners(v).map(proj))) : v);
function set3d(v) {
  on3 = !!v;
  root3.classList.toggle('v3', on3);
  root3.style.setProperty('--vw', on3 ? CB[2] * K : DATA.view[2]);
  root3.style.setProperty('--vh', on3 ? CB[3] * K : DATA.view[3]);
  btn.setAttribute('aria-pressed', String(on3));
  btn.textContent = on3 ? '2D view' : '3D view';
  shownView = ''; // the next camera write goes through HOOK.view again
  showView(cameraNow());
  if (openId !== null) dock(openId); // the panel docks to the card as it is now
}
btn.onclick = () => set3d(!on3);
addEventListener('keydown', (e) => { if (e.key === '3' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.matches('input,select')) set3d(!on3); });
window.__storyboard.view3d = () => on3;
window.__storyboard.set3d = set3d;
window.__storyboard.view3dBox = () => CB.slice(); // the projected picture, in the units of the SVG (the checks use it)
if (q.get('view') === '3d') set3d(true);
})();
