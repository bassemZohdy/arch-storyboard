// Stories (TASK-182.2): a page with "stories" gets a menu of them, the steps of the chosen story in the step buttons and the list,
// and only that story's links drawn; cards of other stories are dimmed, not hidden. Inlined into the runtime at its feature marker,
// only for a page with stories, so it runs after runtime.js has set up DATA, HOOK, go() and the picture. It uses the runtime's
// names and the hooks span, away, start, chrome and panel. Story text goes in as textContent, option text or setAttribute only.
(() => {
const ST = DATA.stories;
const storyAt = (i) => ST.findIndex((st) => i >= st.start && i < st.start + st.count);
// The header keeps one row from 1181 px: the title gives up room (its full text is the tooltip). The footer reserves the
// checkpoint row in a story that has checkpoints, so its height does not change from one of its steps to the next.
// Below 1181 px the header wraps as it always did.
html('style', {}, document.head, '@media(min-width:1181px){h1{min-width:0;flex:0 1 auto;overflow:hidden;text-overflow:ellipsis}}'
  + '#story{max-width:200px;font-weight:700}'
  + '#adds p.about{margin:1px 0 3px;color:var(--sub);font-size:12px;line-height:14px;overflow-wrap:anywhere}'
  + '#addlist.two{grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-auto-flow:column}#addlist li{min-width:0}'
  + '#addlist button span{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '#cps[data-keep]{min-height:22px}#cps[hidden][data-keep]{display:flex;visibility:hidden}'
  // A story of more than 8 steps (TASK-182.4): smaller step buttons above 1181 px, so the title keeps about 150 px.
  + '@media(min-width:1181px) and (pointer:fine){#dots[data-dense]{gap:3px}#dots[data-dense] button{width:24px;height:24px}}');
$('#title').title = DATA.title;

// The menu: stories in spec order, under an optgroup per group (the spec keeps the groups together).
const sel = html('select', { id: 'story', title: 'Choose a story', 'aria-label': 'Story' }, null);
let parent = sel;
ST.forEach((st, i) => {
  if (i === 0 || st.group !== ST[i - 1].group) parent = st.group ? html('optgroup', { label: st.group }, sel) : sel;
  html('option', { value: st.id }, parent, st.title);
});
$('#title').after(sel);
sel.onchange = () => goStory(sel.value);

// The footer lists the steps of the chosen story under the heading "Steps", with the story's about above them.
$('#adds').hidden = false;
$('#adds h3').textContent = 'Steps';
const about = html('p', { className: 'about' }, null);
$('#adds h3').after(about);
let shownStory = -1;
function buildList(st) {
  const two = st.count > 5;
  addlist.replaceChildren();
  addlist.classList.toggle('two', two);
  addlist.style.gridTemplateRows = two ? `repeat(${Math.ceil(st.count / 2)}, auto)` : '';
  for (let j = 0; j < st.count; j++) {
    const i = st.start + j, text = `${j + 1}. ${DATA.steps[i].title}`;
    const bt = html('button', { type: 'button', title: text }, html('li', {}, addlist));
    html('span', {}, bt, text);
    bt.onclick = () => go(i);
  }
  about.textContent = st.about || '';
  about.hidden = !st.about;
}
// The picture's label, the caption's story name (the live region), the menu, the list. Runs after every step is drawn.
HOOK.chrome = (i) => {
  const k = storyAt(i), st = ST[k], n = i - st.start + 1;
  if (k !== shownStory) { shownStory = k; buildList(st); }
  sel.value = st.id;
  dots.toggleAttribute('data-dense', st.count > 8);
  $('#cps').toggleAttribute('data-keep', DATA.steps.slice(st.start, st.start + st.count).some((x) => x.checkpoints?.length));
  $('#capmeta').textContent = `${st.title} \u00b7 step ${n} of ${st.count}`;
  $('#svg').setAttribute('aria-label', `${DATA.title}. ${st.title}, step ${n} of ${st.count}.`);
  [...addlist.children].forEach((li, j) => {
    li.classList.toggle('on', j < n - 1);
    li.classList.toggle('cur', j === n - 1);
    if (j === n - 1) li.firstChild.setAttribute('aria-current', 'step'); else li.firstChild.removeAttribute('aria-current');
  });
};

// Hooks the runtime calls: the story of a step, the cards and links a story does not use, and the step a link opens.
HOOK.span = (i) => { const k = storyAt(i); return k < 0 ? null : [ST[k].start, ST[k].start + ST[k].count - 1]; };
HOOK.away = (item, i) => !(item.in || []).includes(storyAt(i));
HOOK.start = () => {
  if (!q.has('story')) return undefined; // without a story the link counts over all steps, as before
  const k = Math.max(0, ST.findIndex((st) => st.id === q.get('story'))), st = ST[k];
  return st.start + Math.min(st.count - 1, Math.max(0, (parseInt(q.get('step'), 10) || 1) - 1));
};

// Goes to a story by id or index, at its step (1 by default); the clock goes on or stays paused as it was.
function goStory(ref, step = 1) {
  const st = typeof ref === 'number' ? ST[ref] : ST.find((x) => x.id === ref);
  if (st) go(st.start + Math.min(st.count - 1, Math.max(0, (Number(step) || 1) - 1)));
}
Object.assign(window.__storyboard, { stories: () => ST.map(({ id, title, start, count }) => ({ id, title, start, count })), story: () => storyAt(cur), goStory });

// The card panel: "Other stories" lists the stories, other than the chosen one, that use the card (its `in`); each goes to the
// first step there that names the card, or to the story's first step when only its appear, ghost or badge lists name it.
const pother = html('section', { id: 'pother', hidden: true }, null);
html('h3', {}, pother, 'Other stories');
const plist = html('div', { id: 'pstorieslist' }, pother);
$('#psteps').after(pother);
let pcard = '';
HOOK.panel = (id) => {
  const here = storyAt(cur), key = `${id}/${here}`;
  if (pcard !== key) {
    pcard = key;
    plist.replaceChildren();
    ST.forEach((st, k) => {
      if (k === here || !nodeById[id].in.includes(k)) return;
      const at = Math.max(0, usedIn.slice(st.start, st.start + st.count).findIndex((set) => set.has(id)));
      html('button', { type: 'button', className: 'pbtn', onclick: () => { go(st.start + at); ph.focus({ preventScroll: true }); } }, plist, st.title);
    });
  }
  pother.hidden = !plist.children.length;
};
})();
