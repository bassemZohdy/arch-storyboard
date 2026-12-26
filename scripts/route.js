// The route of a step in words (TASK-187) and a link that opens one card (TASK-188). Every page gets it: build.mjs inlines this file at
// the runtime's feature marker, before the other feature files, so it uses the runtime's names and its HOOK object (card, refresh, ready).
// A journey's moves and each chip come in the order buildTimeline timed them (stepStarts). A name is text, a button while its card can
// be opened. The route never pauses or resumes a story, except through a card's own pause (panelPaused), which Close resumes.
(() => {
let on = false, shownAt = -1;
const btn = html('button', { id: 'route', type: 'button', title: 'The route of this step in words (R)', 'aria-expanded': 'false', 'aria-controls': 'panel' }, null, 'Route');
$('#clk').after(btn);
const rtext = html('p', { id: 'rtext', className: 'sr' }, null);
$('#captext').after(rtext);
const sec = html('section', { id: 'proute', hidden: true }, panel), meta = html('p', { id: 'prmeta' }, sec), ol = html('ol', { id: 'prlist' }, sec);
const none = html('p', { id: 'prnone', hidden: true }, sec, 'Nothing moves in this step.');
// A token is {t: text, id: a card to open, m: a muted label}.
const words = (ts) => ts.map((x) => x.t).join('');
// A card is named by its boundary when a fold hides it; it is a button only while it is drawn.
const stop = (id) => ({ t: who(id), id: live(id) ? id : null });
const fold = (id) => foldedIn(DATA.groups, folded, id);
const same = (a, b) => a === b || (!!fold(a) && fold(a) === fold(b));
// Only the hops whose wire is drawn are named. A link that does not start where the last one ended begins a new piece after "; then";
// one hop's label is a colon, more hops' labels are brackets; "itself" is a self link.
function journeyTokens(j) {
  const hops = j.hops.filter(([id]) => !hiddenEdgeOf(edgeById[id]));
  if (!hops.length) return null;
  const out = [];
  let last = null;
  for (const [id, dir] of hops) {
    const ed = edgeById[id], from = dir === 1 ? ed.a : ed.b, to = dir === 1 ? ed.b : ed.a;
    if (last === null) out.push(stop(from));
    else if (!same(last, from)) out.push({ t: '; then ' }, stop(from));
    last = to;
    out.push({ t: ' → ' }, ed.a === ed.b ? { t: 'itself' } : stop(to));
    if (ed.label) out.push({ t: hops.length === 1 ? `: ${ed.label.text}` : ` (${ed.label.text})` });
  }
  // A round trip, an optional branch, a fizzle; then the traffic kind's legend label, muted, before the names.
  if (j.roundTrip) out.push({ t: ', and back' });
  if (j.optional) out.push({ t: ', only sometimes' });
  if (j.fizzle) out.push({ t: ', but it does not arrive' });
  const it = DATA.legend.find((x) => (x.kind || x) === j.kind), k = it && (it.label || cap(it));
  return k ? [{ t: k, m: 1 }, { t: ': ' }, ...out] : out;
}
// A chip reads as its card's name, a colon and its text; a chip on a card that is not drawn is left out.
const chipTokens = (c) => (hiddenNode(c.node) ? null : [stop(c.node), { t: ': ' + c.text }]);
const entries = () => stepStarts.map(({ item }) => (item.hops ? journeyTokens(item) : chipTokens(item))).filter(Boolean);
// The button, the screen reader's copy and, while open, the panel follow the shown step and the folds. A step with no moves
// keeps the panel open and shows the paragraph in place of the list.
function render() {
  const list = entries(), ws = list.map(words);
  rtext.textContent = ws.length ? `Route: ${ws.map((w) => w.replace(/ → /g, ' to ')).join('. ')}.` : '';
  if (!on) return;
  ph.textContent = DATA.steps[cur].title;
  meta.textContent = $('#capmeta').textContent;
  ol.hidden = !ws.length;
  none.hidden = ws.length > 0;
  ol.replaceChildren();
  for (const tokens of list) {
    const li = html('li', {}, ol);
    for (const x of tokens) {
      if (x.m) html('span', { className: 'rk' }, li, x.t);
      else if (x.id) html('button', { type: 'button', className: 'rn', onclick: () => showCard(x.id) }, li, x.t);
      else li.append(x.t);
    }
  }
  if (shownAt !== cur) { shownAt = cur; panel.scrollTop = 0; } // a new step starts the list at its top
}
// Opens the route. An open card gives way; the pause it made stays with the panel, so Close resumes it as before.
function open() {
  if (on) return;
  if (openId !== null) { nodeById[openId].e.classList.remove('sel'); openId = null; syncAccess(); }
  on = true; shownAt = -1;
  for (const s of panel.children) if (s.tagName === 'SECTION') s.hidden = s !== sec;
  panel.hidden = false; document.body.classList.add('sheet'); btn.setAttribute('aria-expanded', 'true');
  // Docked on the side that covers fewer of the cards the shown step uses (right when equal); decided here, not on each step.
  const s = $('#stage').getBoundingClientRect(), w = panel.offsetWidth || 300, cards = [...usedIn[cur]].filter(live).map((id) => nodeById[id].e.querySelector('.card').getBoundingClientRect());
  panel.classList.toggle('left', cards.filter((r) => r.left < s.left + w).length < cards.filter((r) => r.right > s.right - w).length);
  render();
  ph.focus({ preventScroll: true });
}
// Hides the route; a card replaces it this way too.
const hide = () => { on = false; sec.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
// Closes the route, as Close does a card: a pause that a card made and the panel kept goes on.
function close() {
  if (!on) return;
  const resume = panelPaused;
  hide(); panel.hidden = true; document.body.classList.remove('sheet');
  if (resume) setPlaying(true);
  btn.focus({ preventScroll: true });
}
// The step a link opens (TASK-188): the first step of the range (the story's with ?story, else all) that uses the card and draws it,
// else the first that draws it; -1 when none does. Drawn as at load, before any reader's fold.
const drawn = (i, id) => nodeState(DATA.nodes.find((n) => n.id === id), i + 1) !== 'off'
  && !hiddenIds(DATA.groups, shownFolds(DATA.groups, i + 1, new Set(DATA.groups.filter((g) => g.closed?.includes(i + 1)).map((g) => g.id)))).nodes.has(id);
function cardStep(id) {
  const [a, b] = q.has('story') ? range(cur) : [0, N - 1];
  let first = -1;
  for (let i = a; i <= b; i++) if (drawn(i, id)) { if (usedIn[i].has(id)) return i; if (first < 0) first = i; }
  return first;
}
HOOK.card = () => { if (on) hide(); };
HOOK.refresh = render;
// ?card=ID: the card opens as a click would, after the first step is drawn. A step in the link wins; an id that is no card is ignored.
HOOK.ready = () => {
  const id = q.get('card');
  if (!Object.hasOwn(nodeById, id)) return;
  if (!q.has('step')) { const at = cardStep(id); if (at >= 0 && at !== cur) go(at); }
  showCard(id);
};
btn.onclick = () => (on ? close() : open());
$('#pclose').onclick = () => (on ? close() : closeCard()); // the Close of the panel closes whichever it shows
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && on) close();
  else if (e.key === 'r' && !e.target.matches('input,select') && !e.ctrlKey && !e.metaKey && !e.altKey) (on ? close : open)();
});
Object.assign(window.__storyboard, { route: () => entries().map(words), showRoute: open });
})();
