// Stories (TASK-182): a layered or deployment spec may give "stories" (a list of { id, title, group?, about?, steps }) in place
// of "steps". checkStories checks the author's object; expandStories places the cards that have no layer and joins the steps
// of every story into one list, with the range of each story, which the rest of the code reads. Nothing here changes a step
// the author wrote; the copies it makes are the ones validate and build read.
import { carryFailed } from './badges.mjs';

const LAYERED = ['layered', 'deployment'];
const ID = /^[A-Za-z0-9-]+$/;
// Names Windows will not create as files, so a story id can name its export folder on every system.
const RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonEmpty = (v) => typeof v === 'string' && v.trim().length > 0;
// Fields that count the steps of the whole diagram: with stories each story starts at step 1, so they have no meaning.
const NODE_FIX = { from: 'remove it; a card is drawn in every story from step 1, and a step\'s appear list brings it in later',
  newAt: 'put {"<card id>": "new"} in the badges of the step instead', ghost: 'put the card in a step\'s ghost list instead',
  badges: 'put the badge in the badges of the step instead' };
const LINK_FIX = 'remove it; a link is drawn in the steps whose journeys travel it';
const GROUP_FIX = { from: 'remove it; a boundary is drawn in every story', closed: 'remove it, or use steps for this diagram (closed boundaries count steps)' };
const TOP_FIX = { badgeRules: 'remove it, and set the badges in the steps', checklist: 'remove it; the step titles of a story are its list' };
// Values that say "from the start" or "nothing": an author writes them on every card, so they are accepted; any other value is refused.
const HARMLESS = {
  from: (v) => v === 1, from_step: (v) => v === 1,
  ghost: (v) => Array.isArray(v) && v.length === 0, closed: (v) => Array.isArray(v) && v.length === 0,
  badges: (v) => obj(v) && Object.keys(v).length === 0, badgeRules: (v) => Array.isArray(v) && v.length === 0, checklist: (v) => Array.isArray(v) && v.length === 0,
};
const refusedValue = (k, v) => v !== undefined && !HARMLESS[k]?.(v);

// Errors go through `ok` (they throw with the author's path), so this runs before anything reads the steps.
export function checkStories(s, ok) {
  if (s.stories === undefined) return;
  ok(s.steps === undefined, '$.stories', 'a diagram has steps or stories, not both', 'move the steps into a story, or delete stories');
  ok(LAYERED.includes(s.diagram ?? 'layered'), '$.stories', `stories work in layered and deployment diagrams, not ${s.diagram}`, 'use steps for this diagram type, or set diagram to "layered"');
  ok(Array.isArray(s.stories) && s.stories.length >= 2, '$.stories', 'needs at least 2 stories (a list of {id, title, steps})', 'add a second story, or use steps for one story');
  const seen = new Set(); let prev, closed = new Set();
  s.stories.forEach((st, i) => {
    const p = `$.stories[${i}]`;
    ok(obj(st), p, 'must be an object', 'write { "id", "title", "steps" }');
    ok(typeof st.id === 'string' && ID.test(st.id), `${p}.id`, 'must be letters, digits and hyphens', 'use an id like "a-task-fails"');
    ok(!RESERVED.test(st.id), `${p}.id`, `"${st.id}" is a name Windows reserves for files`, 'choose another id, such as "run-con"');
    ok(!seen.has(st.id), `${p}.id`, `duplicate story id "${st.id}"`, 'give each story its own id');
    seen.add(st.id);
    ok(nonEmpty(st.title), `${p}.title`, 'must be a non-empty string', 'name the story in a few words');
    for (const key of ['group', 'about']) ok(st[key] === undefined || nonEmpty(st[key]), `${p}.${key}`, 'must be a non-empty string', `write a short ${key}, or omit it`);
    if (st.group !== prev) {
      if (prev !== undefined) closed.add(prev);
      ok(st.group === undefined || !closed.has(st.group), `${p}.group`, `stories of group "${st.group}" are not together`, 'move the stories of one group next to each other');
      prev = st.group;
    }
    ok(Array.isArray(st.steps) && st.steps.length > 0, `${p}.steps`, 'must be a non-empty array of steps', 'add at least one step to the story');
    st.steps.forEach((x, j) => ok(obj(x), `${p}.steps[${j}]`, 'must be an object', 'write a step object with title, caption and journeys'));
  });
  const refused = [
    ...(s.nodes || []).flatMap((n, i) => Object.keys(NODE_FIX).filter((k) => refusedValue(k, n?.[k])).map((k) => [`$.nodes[${i}].${k}`, k, NODE_FIX[k]])),
    ...(s.links || []).flatMap((l, i) => ['from_step', 'ghost'].filter((k) => refusedValue(k, l?.[k])).map((k) => [`$.links[${i}].${k}`, k, LINK_FIX])),
    ...(s.groups || []).flatMap((g, i) => Object.keys(GROUP_FIX).filter((k) => refusedValue(k, g?.[k])).map((k) => [`$.groups[${i}].${k}`, k, GROUP_FIX[k]])),
    ...Object.keys(TOP_FIX).filter((k) => refusedValue(k, s[k])).map((k) => [`$.${k}`, k, TOP_FIX[k]]),
  ];
  refused.forEach(([p, k, fix]) => ok(false, p, `${k} is not allowed with stories`, fix));
}

// The ends of a link or a journey step as card ids (a port is written "card.port").
const endOf = (ref) => (typeof ref === 'string' ? ref.split('.')[0] : undefined);
// The card pairs each story's journeys travel, in the order they travel them.
const pairsOf = (st, linkOf) => st.steps.flatMap((x) => (Array.isArray(x?.journeys) ? x.journeys : []).flatMap((j) => {
  if (Array.isArray(j?.links)) return j.links.map((id) => linkOf.get(id)).filter(Boolean).map((l) => [endOf(l.from), endOf(l.to)]);
  return Array.isArray(j?.route) ? j.route.slice(1).map((b, h) => [j.route[h], b]) : [];
}));

// Places the cards that have no layer (layer undefined). The links are read with each ordered pair of stories first, in turn,
// and the placement with the fewest rows wins, then the shortest links; a link no story uses is read last, and a link that
// would close a loop is left out of the count. A boundary is placed as a block of its own rows, below every row used so far,
// and the boundaries inside it the same way, so no card outside a boundary is drawn in its box; a card whose row falls in a
// block moves below it. A written layer is a row that does not move; a boundary that holds one starts no lower than it.
// Writes into the author's cards: a second run gives the same numbers, so validate and build can both call it.
export function placeCards(s) {
  const nodes = (Array.isArray(s.nodes) ? s.nodes : []).filter((n) => obj(n) && typeof n.id === 'string');
  if (!nodes.some((n) => n.layer === undefined) || !Array.isArray(s.stories)) return;
  const ids = nodes.map((n) => n.id), known = new Set(ids);
  const fixed = new Map(nodes.filter((n) => Number.isInteger(n.layer)).map((n) => [n.id, n.layer]));
  const groups = new Map((Array.isArray(s.groups) ? s.groups : []).filter(obj).map((g) => [g.id, g]));
  const groupOf = new Map(nodes.map((n) => [n.id, n.group]));
  // The boundaries a card sits in, outermost first; an unknown id is left out (validation names it).
  const chains = new Map(ids.map((id) => {
    const out = [];
    for (let g = groupOf.get(id); groups.has(g) && !out.includes(g); g = groups.get(g).parent) out.unshift(g);
    return [id, out];
  }));
  // The lowest written layer inside each boundary: its block may not start below it.
  const pinned = new Map();
  for (const [id, row] of fixed) for (const g of chains.get(id)) pinned.set(g, Math.min(pinned.get(g) ?? row, row));
  const linkOf = new Map((Array.isArray(s.links) ? s.links : []).filter(obj).map((l) => [l.id, l]));
  const perStory = s.stories.map((st) => pairsOf(st, linkOf)), n = perStory.length;
  const read = (order) => {
    const seen = new Set(), list = [];
    const add = ([a, b]) => { const key = [a, b].sort().join('\n'); if (a !== undefined && b !== undefined && !seen.has(key)) { seen.add(key); list.push([a, b]); } };
    for (const i of order) perStory[i].forEach(add);
    [...linkOf.values()].forEach((l) => add([endOf(l.from), endOf(l.to)]));
    return list;
  };
  // One frame: the cards and boundaries directly in `box` (null: the whole picture), from row `origin` on. Units are "n:<card>"
  // and "g:<boundary>"; returns the rows of every card inside and the row after the last one used.
  const place = (box, origin, edges) => {
    const inside = (id) => box === null || chains.get(id).includes(box);
    const unitOf = (id) => { const c = chains.get(id), i = box === null ? 0 : c.indexOf(box) + 1; return i < c.length ? `g:${c[i]}` : `n:${id}`; };
    const units = [...new Set(ids.filter(inside).map(unitOf))];
    const adj = new Map(units.map((u) => [u, []])), deg = new Map(units.map((u) => [u, 0]));
    const reach = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), adj.get(a).some((x) => reach(x, b, seen))));
    for (const [a, b] of edges) {
      if (!known.has(a) || !known.has(b) || !inside(a) || !inside(b)) continue;
      const x = unitOf(a), y = unitOf(b);
      if (x !== y && !adj.get(x).includes(y) && !reach(y, x)) { adj.get(x).push(y); deg.set(y, deg.get(y) + 1); }
    }
    const lb = new Map(units.map((u) => [u, origin])), ready = units.filter((u) => deg.get(u) === 0), L = new Map(), blocks = [];
    let used = origin;
    while (ready.length) {
      ready.sort((x, y) => lb.get(x) - lb.get(y) || units.indexOf(x) - units.indexOf(y));
      const u = ready.shift(), id = u.slice(2);
      let tail;
      if (u.startsWith('g:')) {
        const start = Math.min(Math.max(lb.get(u), used), pinned.get(id) ?? Infinity), inner = place(id, start, edges);
        for (const [k, row] of inner.L) L.set(k, row);
        blocks.push([start, inner.end]); tail = inner.end;
      } else {
        let row = fixed.has(id) ? fixed.get(id) : lb.get(u);
        if (!fixed.has(id)) for (const [from, to] of blocks) if (row >= from && row < to) row = to;
        L.set(id, row); tail = row + 1;
      }
      used = Math.max(used, tail);
      for (const v of adj.get(u)) { lb.set(v, Math.max(lb.get(v), tail)); deg.set(v, deg.get(v) - 1); if (deg.get(v) === 0) ready.push(v); }
    }
    return { L, end: used };
  };
  const rest = (q, r) => Array.from({ length: n }, (_, i) => i).filter((i) => i !== q && i !== r);
  const orders = [];
  for (let q = 0; q < n; q++) for (let r = 0; r < n; r++) if (q !== r) orders.push([q, r, ...rest(q, r)]);
  let best = null;
  for (const order of orders.length ? orders : [[]]) {
    const edges = read(order), { L } = place(null, 0, edges);
    const rows = Math.max(...L.values()) + 1;
    const span = edges.reduce((sum, [a, b]) => (L.has(a) && L.has(b) ? sum + Math.abs(L.get(a) - L.get(b)) : sum), 0);
    if (!best || rows < best.rows || (rows === best.rows && span < best.span)) best = { L, rows, span };
  }
  for (const card of nodes) if (card.layer === undefined) card.layer = best.L.get(card.id);
}

// The author's stories and steps as one list of steps. Without stories it is the same steps, with a failed badge carried on.
// Returns the spec itself when nothing changes, so a page without stories or failed badges is built from the author's object.
export function expandStories(s) {
  if (!Array.isArray(s.stories) || !s.stories.every((st) => Array.isArray(st?.steps))) {
    if (!Array.isArray(s.steps)) return s;
    const steps = carryFailed(s.steps, [0], s.nodes);
    return steps.every((x, i) => x === s.steps[i]) ? s : { ...s, steps };
  }
  // A boundary with no layer in the spec spans layers by itself: it needs only its id and title.
  for (const g of Array.isArray(s.groups) ? s.groups : []) if (obj(g) && g.spanLayers === undefined && g.layer === undefined) g.spanLayers = true;
  placeCards(s);
  const steps = [], stories = [];
  for (const st of s.stories) {
    stories.push({ id: st.id, title: st.title, group: st.group ?? null, about: st.about ?? null, start: steps.length, count: st.steps.length });
    for (const x of st.steps) steps.push(x.focus === undefined ? { ...x, focus: true } : x);
  }
  return { ...s, steps: carryFailed(steps, stories.map((m) => m.start), s.nodes), stories };
}

// The stories that use each link and each card (TASK-182.2): a link a journey travels, and the two cards it joins; a card a
// journey, chip, appear, ghost or step badge names. Returns { links, cards }: id -> the indexes of those stories, in spec order.
// The page reads them as `in` on its links and cards; a link no story uses is never drawn. Needs the expanded spec.
export function usedBy(s) {
  const links = {}, cards = {}, linkOf = new Map((s.links || []).map((l) => [l.id, l]));
  const mark = (map, id, i) => { const list = (map[id] ??= []); if (!list.includes(i)) list.push(i); };
  s.stories.forEach((st, i) => {
    for (const x of s.steps.slice(st.start, st.start + st.count)) {
      for (const j of x.journeys || []) for (const [id] of j.hops || []) {
        mark(links, id, i);
        const l = linkOf.get(id);
        if (l) { mark(cards, endOf(l.from), i); mark(cards, endOf(l.to), i); }
      }
      for (const c of x.chips || []) mark(cards, c.node, i);
      for (const id of [...(x.appear || []), ...(x.ghost || []), ...Object.keys(x.badges || {})]) mark(cards, id, i);
    }
  });
  return { links, cards };
}

// The story that alone needs the most links, for the message when a picture is too large: { id, links } or null.
export function storyAlone(s) {
  const stories = s.stories || [], users = new Map();
  stories.forEach((st, i) => { for (const x of s.steps.slice(st.start, st.start + st.count)) for (const j of x.journeys || []) for (const [id] of j.hops || []) users.set(id, new Set([...(users.get(id) || []), i])); });
  const alone = stories.map((st, i) => ({ id: st.id, links: [...users.values()].filter((set) => set.size === 1 && set.has(i)).length }));
  const best = alone.reduce((a, b) => (b.links > a.links ? b : a), { id: null, links: 0 });
  return best.links > 0 ? best : null;
}

// The fix the build gives when a picture with stories is too large: name the story to drop or split.
export function tooLargeFix(s) {
  const alone = storyAlone(s), nested = (s.groups || []).some((g) => g.parent !== undefined);
  return alone ? `drop or split the story "${alone.id}" (it alone needs ${alone.links} links)${nested ? ', or remove a nested boundary' : ''}`
    : 'split the stories into two diagrams, or group nodes into boundaries; never lower font size';
}

// Advice about a diagram with stories, once its journeys resolve (s is the expanded spec: stories hold start and count).
export function storyWarnings(s, warn) {
  if (!Array.isArray(s.stories)) return;
  if (s.stories.length > 8) warn('$.stories', `${s.stories.length} stories is more than 8; the menu gets hard to choose from`, 'group them under headings with group, or split the diagram');
  s.stories.forEach((st, i) => { if (st.count > 12) warn(`$.stories[${i}].steps`, `story "${st.id}" has ${st.count} steps; more than 12 is a long story to play`, 'split it into two stories, or merge steps'); });
  const used = new Set(), cards = new Set();
  for (const st of s.steps) {
    for (const j of st.journeys || []) for (const [id] of j.hops || []) used.add(id);
    for (const c of st.chips || []) cards.add(c.node);
    for (const id of [...(st.appear || []), ...(st.ghost || []), ...Object.keys(st.badges || {})]) cards.add(id);
  }
  for (const l of s.links) if (used.has(l.id)) { cards.add(endOf(l.from)); cards.add(endOf(l.to)); }
  s.links.forEach((l, i) => { if (!used.has(l.id)) warn(`$.links[${i}]`, `link "${l.id}" is in no story`, 'add it to a journey of a story, or delete it'); });
  s.nodes.forEach((n, i) => { if (!cards.has(n.id)) warn(`$.nodes[${i}]`, `node "${n.id}" is in no story`, 'show it in a story with a journey, a chip or appear, or delete it'); });
}

// The steps of a spec as the author wrote it, stories included (diagnostics and the CLI summary use it).
export const stepTotal = (s) => (Array.isArray(s.steps) ? s.steps.length : (s.stories || []).reduce((n, st) => n + (st.steps || []).length, 0));

// Maps a path of the expanded list (`$.steps[i]...`) and the "step N" in its message to the story the author wrote.
export function locate(path, problem, stories) {
  const m = /^\$\.steps\[(\d+)\](.*)$/.exec(path);
  if (!m || !Array.isArray(stories)) return [path, problem];
  const i = Number(m[1]), at = stories.findIndex((st) => i >= st.start && i < st.start + st.count);
  if (at < 0) return [path, problem];
  const k = i - stories[at].start;
  return [`$.stories[${at}].steps[${k}]${m[2]}`, problem.replace(new RegExp(`\\bstep ${i + 1}\\b`, 'g'), `step ${k + 1} of story "${stories[at].id}"`)];
}
