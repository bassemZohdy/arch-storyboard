// spec -> validate -> ELK once -> bake geometry -> one offline HTML file. ELK is never shipped.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validate, BADGES } from './validate.mjs';
import { textWidth } from './metrics.mjs';
import { layout, groupTitleW, ownGeometry } from './layout.mjs';
import { flowAxis, makeRoom, makeRoomAcross, movedTitle } from './room.mjs';
import { palettes, ref, css as themeCss } from './theme.mjs';
import { NODE_SHAPES } from './shapes.mjs';
import { typeOf } from './types.mjs';
import { layoutNode } from './sections.mjs';
import { badgesOf, badgeAt } from './badges.mjs';
import { layoutQuality } from './quality.mjs';
import { chainOf } from './deployment.mjs';
import { verdict, failure, expected } from './verdict.mjs';
import { parseSpec } from './read-spec.mjs';
import { esc } from './export.mjs';
import { expandStories, tooLargeFix, usedBy, storyFooterHeight } from './stories.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
// --features 3d,voice adds features to the spec for this build only (TASK-184); its value is required.
const argv = process.argv.slice(2), fi = argv.indexOf('--features');
const json = argv.includes('--json'), pos = argv.filter((a, i) => a !== '--json' && (fi < 0 || (i !== fi && i !== fi + 1)));
const badFlag = fi >= 0 && (argv[fi + 1] === undefined || argv[fi + 1].startsWith('--'));
const flags = fi >= 0 && !badFlag ? argv[fi + 1].split(',') : [];
// An expected error (a bad spec, a failed build check, an unreadable file) prints its message only; anything else prints its stack.
// With --json the verdict is printed instead.
process.on('uncaughtException', (e) => { if (json) console.log(JSON.stringify(failure(e), null, 2)); else console.error(expected(e) ? e.message : e.stack); process.exit(1); });
if (badFlag || pos.length !== 2 || pos.some((v) => v.startsWith('--'))) {
  const usage = 'Usage: arch-storyboard build <spec.json> <out-dir> [--json] [--features 3d,voice]';
  if (json) console.log(JSON.stringify(failure(new Error(usage))));
  else console.error(usage);
  process.exit(2);
}
const [specPath, outDir] = pos;
const die = (m, f) => { throw new Error(`Build check failed: ${m}. Fix: ${f}`); };
const t0 = performance.now();
let spec = parseSpec(specPath);
// A flag adds to the spec's own list without repeating a name it already has; a list that is not an array is left for the validator.
if (flags.length && (spec.features === undefined || Array.isArray(spec.features))) spec.features = [...(spec.features || []), ...flags.filter((f) => !(spec.features || []).includes(f))];
const warnings = validate(spec);
spec = expandStories(spec); // one list of steps for the rest of the build; the author's object keeps its stories
const features = spec.features || [];
const type = typeOf(spec);
type.expand?.(spec);
if ((spec.legend || []).length > 6) die(`legend has ${spec.legend.length} entries but the 88 px footer fits 6 (3 rows x 2)`, 'keep at most 6 legend keys, preferring traffic kinds over edge kinds');
const geo = await layout(spec);
const rnd = (v) => Math.round(v * 10) / 10;
const hit = (a, b, m = 1) => a.x < b.x + b.w - m && b.x < a.x + a.w - m && a.y < b.y + b.h - m && b.y < a.y + a.h - m;

// A closed box's text is centred in it: the icon (24 px), the title as written (16 px bold) and the sub lines (13 px). The
// page's CSS (.group .lab) sets those sizes and the export reads them from there; only the fit check uses them here, since the
// box is known only after layout. A text that does not fit fails the build.
const closedLabel = (g, r) => {
  const sub = g.sub || [], iconH = g.icon ? 24 : 0, title = String(g.title ?? '');
  const block = iconH + 16 + (sub.length ? 18 + 17 * (sub.length - 1) : 0) + 4;
  const widest = Math.max(textWidth(title, 16), ...sub.map((t) => textWidth(t, 13)));
  if (widest > r.w - 24) die(`group ${g.id}: closed box text is ${Math.ceil(widest)} px wide but the box is ${r.w} px`, 'shorten the title or the sub lines, or widen the group with another member');
  if (block + 8 > r.h) die(`group ${g.id}: closed box text needs ${block + 8} px of height but the box is ${r.h} px`, 'shorten the sub lines, or give the group more room');
  const top = r.y + (r.h - block) / 2;
  return { x: rnd(r.x + r.w / 2), icon: iconH, iconY: rnd(top), title, titleY: rnd(top + iconH + 16), lines: sub.map((text, k) => ({ text, y: rnd(top + iconH + 34 + 17 * k) })) };
};
const badgeW = Object.fromEntries(Object.entries(BADGES).map(([k, v]) => [k, textWidth(v, 12) + 14]));
const badgesFor = (n) => badgesOf(spec, n);
const badgesOn = (n) => badgesFor(n).size > 0;
// ELK cannot keep a compound node that spans partitions in the right layer: compute those boxes from members.
// A layer-spanning boundary may hold other boundaries (an OpenShift cluster around two namespaces): children are boxed
// first, then the parent wraps its own cards and its children's boxes, so it never encloses a card outside the tree.
const depthOf = (g) => { let d = 0; for (let c = g; c && c.parent; c = (spec.groups || []).find((x) => x.id === c.parent)) d++; return d; };
const members = Object.fromEntries((spec.groups || []).map((g) => [g.id, spec.nodes.filter((n) => chainOf(spec.groups, n.group).includes(g.id)).map((n) => n.id)]));
const boxSpanning = () => { for (const g of (spec.groups || []).filter((x) => x.spanLayers).sort((a, b) => depthOf(b) - depthOf(a))) {
  const m = [...spec.nodes.filter((n) => n.group === g.id).map((n) => geo.nodes[n.id]), ...(spec.groups || []).filter((c) => c.parent === g.id).map((c) => geo.groups[c.id]).filter(Boolean)];
  if (!m.length) die(`group ${g.id} has no members`, 'set group on some nodes');
  // The title text ends about 19 px below the box top and a badge pokes 12 px above its card. Where a badge on a top
  // card lies under the title text, leave 12 px more above the cards so the badge never covers the title; where it does
  // not, keep the compact padding (a taller box could run into a card above it).
  const gx = Math.min(...m.map((r) => r.x)) - 12, minY = Math.min(...m.map((r) => r.y)), title = String(g.title ?? '').toUpperCase();
  const titleEnd = gx + 10 + (g.icon ? 22 : 0) + textWidth(title, 12) + title.length * 1.5 + 12;
  const clash = spec.nodes.some((n) => n.group === g.id && badgesOn(n) && geo.nodes[n.id].y - 12 < minY - 26 + 19 && [...badgesFor(n)].some((b) => {
    const r = geo.nodes[n.id], right = r.x + r.w - 6, left = right - badgeW[b];
    return left < titleEnd && right > gx + 10; }));
  const top = 26 + (clash ? 12 : 0);
  const need = Math.ceil(groupTitleW(g)), have = Math.max(...m.map((r) => r.x + r.w)) - Math.min(...m.map((r) => r.x)) + 24;
  // A title wider than the members' box widens it, half a title each side; the overlap checks below refuse a widened box that hits a card.
  const widen = Math.max(0, need - have);
  geo.groups[g.id] = { x: Math.min(...m.map((r) => r.x)) - 12 - widen / 2, y: Math.min(...m.map((r) => r.y)) - top,
    w: have + widen, h: Math.max(...m.map((r) => r.y + r.h)) + 12 - Math.min(...m.map((r) => r.y)) + top };
} };
boxSpanning();
// Room for the boxes (TASK-182, room.mjs): first across the flow, then along it. A pair that still overlaps is a warning, not an error.
const layerOf = new Map(spec.nodes.map((n) => [n.id, n.layer]));
const roomCtx = { flow: flowAxis(spec.direction || 'RIGHT'), boxes: boxSpanning, members: (g) => members[g], layer: (id) => layerOf.get(id),
  related: (a, b) => chainOf(spec.groups, a).includes(b) || chainOf(spec.groups, b).includes(a) };
if (!ownGeometry(spec)) await makeRoomAcross(geo, roomCtx, spec.nodes, () => layout(spec));
const overlap = ownGeometry(spec) ? null : makeRoom(geo, roomCtx);
if (overlap) warnings.push({ path: '$.groups', problem: `boundaries ${overlap[0]} and ${overlap[1]} overlap`, fix: 'put one of them in another layer, or nest one inside the other' });
const nodeOf = (ref) => type.flat && !type.wired ? ref : ref.split('.')[0];
for (const e of spec.links) if (!geo.edges[e.id]) die(`no ELK geometry for link ${e.id}`, 'check the port sides and indexes');
// With stories, each link and card carries the stories that use it (`in`, TASK-182.2): the page draws only those links.
const use = spec.stories ? usedBy(spec) : null;
const storiesOf = (map, id) => (use ? { in: map[id] || [] } : {});
const edges = spec.links.map((e) => ({ id: e.id, kind: e.kind, a: nodeOf(e.from), b: nodeOf(e.to), ...storiesOf(use?.links, e.id),
  from: e.from_step || 1, ghost: e.ghost || [], pts: geo.edges[e.id].map(([x, y]) => [rnd(x), rnd(y)]),
  ...(e.label ? { label: { text: e.label, ...Object.fromEntries(Object.entries(geo.labels[e.id]).map(([k, v]) => [k, typeof v === 'number' ? rnd(v) : v])) } } : {}) }));
// Layout sanity: never move things silently; throw on a bad layout.
const hints = typeOf(spec).fixHints || {}, hintFix = hints.room ?? 'change layer/order hints'; // wording per diagram type comes from the registry
const ids = spec.nodes.map((n) => n.id);
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
  if (hit(geo.nodes[ids[i]], geo.nodes[ids[j]], .5)) die(`cards overlap: ${ids[i]} ${ids[j]}`, `${hintFix}, sizes or group padding in the spec`);
for (const g of Object.entries(geo.groups)) for (const id of ids)
  if (!chainOf(spec.groups, spec.nodes.find((n) => n.id === id).group).includes(g[0]) && hit(g[1], geo.nodes[id], 1)) die(`group ${g[0]} overlaps card ${id}`, 'change group membership or spacing hints');
for (const e of edges) for (const id of ids) {
  if (id === e.a || id === e.b) continue;
  const r = geo.nodes[id];
  for (let k = 1; k < e.pts.length; k++) {
    const [p, q] = [e.pts[k - 1], e.pts[k]];
    if (hit({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }, r, 1))
      die(`link ${e.id} crosses card ${id}`, hints.crosses ?? 'change port sides, layer hints or node order in the spec');
  }
}
for (const e of edges) if (e.label) for (const id of ids)
  if (hit(e.label, geo.nodes[id], 1)) die(`label "${e.label.text}" on link ${e.id} touches card ${id}`, `shorten the label, or ${hintFix} to give the link more room`);
// A label must not sit on another link's line (the reader takes it for that link's label).
for (const e of edges) if (e.label) for (const f of edges) {
  if (f.id === e.id) continue;
  for (let k = 1; k < f.pts.length; k++) {
    const [p, q] = [f.pts[k - 1], f.pts[k]];
    if (hit({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }, e.label, 1))
      die(`label "${e.label.text}" on link ${e.id} sits on link ${f.id}`, `shorten the label, or ${hintFix} so the two links part`);
  }
}
const chipTexts = new Set(spec.steps.flatMap((s) => (s.chips || []).map((c) => c.text)));
const chipW = Object.fromEntries([...chipTexts].map((t) => [t, textWidth(t, 12) + 18]));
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
    for (const id of ids) if (id !== n.id && hit(box, geo.nodes[id], 1)) die(`badge ${b} on ${n.id} touches ${id}`, 'increase the row gap or shorten the badge text');
  }
  // A chip is checked within its own step: against the cards, and against the badge each other card shows in that step.
  spec.steps.forEach((st, k) => {
    const mine = (st.chips || []).filter((c) => c.node === n.id), h = chipSlots(mine) * 21 - 2;
    for (const t of new Set(mine.map((c) => c.text))) {
      const cw = chipW[t], box = { x: r.x + w / 2 - cw / 2, y: r.y + r.h + 2, w: cw, h };
      for (const id of ids) if (id !== n.id && hit(box, geo.nodes[id], 1)) die(`chip "${t}" on ${n.id} touches ${id}`, 'increase the row gap or shorten chip text');
      for (const other of spec.nodes) {
        if (other.id === n.id) continue;
        const b = badgeAt(spec, other, k + 1), q = geo.nodes[other.id];
        if (b && hit(box, { x: q.x + q.w - badgeW[b] - 6, y: q.y - 12, w: badgeW[b], h: 16 }, 1)) die(`chip "${t}" on ${n.id} touches badge ${b} on ${other.id}`, 'increase the row gap or shorten the chip text');
      }
    }
  });
}
const boxes = [...Object.values(geo.nodes), ...Object.values(geo.groups), ...Object.values(geo.labels),
  // A route that loops round the outside of every card (a return link) must stay inside the view: 3 px for half its stroke.
  ...Object.values(geo.edges).map((pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return { x: Math.min(...xs) - 3, y: Math.min(...ys) - 3, w: Math.max(...xs) - Math.min(...xs) + 6, h: Math.max(...ys) - Math.min(...ys) + 6 }; }),
  ...Object.values(geo.frames || {}).map((g) => ({ x: g.x, y: g.y, w: g.w, h: g.h })),
  ...(geo.life ? Object.values(geo.nodes).map((r) => ({ ...r, h: r.h + geo.life })) : []),
  ...spec.nodes.filter(badgesOn).map((n) => ({ ...geo.nodes[n.id], y: geo.nodes[n.id].y - 5 }))]; // a badge sits 12 px above its card; the view adds 8
const view = [rnd(Math.min(...boxes.map((b) => b.x)) - 8), rnd(Math.min(...boxes.map((b) => b.y)) - 8),
  rnd(Math.max(...boxes.map((b) => b.x + b.w)) + 16 - (Math.min(...boxes.map((b) => b.x)) - 8)),
  rnd(Math.max(...boxes.map((b) => b.y + b.h)) + 24 - (Math.min(...boxes.map((b) => b.y)) - 8))];
// The stage at 1280x720 is 588 px high with the usual 88 px footer; a page with stories sizes it to the footer its stories can
// reach (storyFooterHeight), so the fit scale holds for every step.
const stageH = spec.stories ? 676 - storyFooterHeight(spec) : 588; // 676 = 720 less the 36 px header and the stage's 8 px padding
const scale = Math.min(1272 / view[2], stageH / view[3]);
// The refusal asks a different question: how many 1280x720 screens the picture itself takes, so it keeps the 588 px stage for
// every spec. The start mode (DATA.scale, below) uses the stage the page really has.
const screensScale = Math.min(1272 / view[2], 588 / view[3]);
// A picture that does not fit 1280x720 at readable size no longer fails: the page opens it at natural size
// (12 px text, scrolling on both axes) and the Fit button gives the scaled overview. Only a picture that
// would need excessive scrolling still fails — split it instead of shipping an unreadable sprawl.
if (screensScale < 0.6) die(`the picture draws ${view[2]}x${view[3]}; even at natural size it takes ${(1 / screensScale).toFixed(1)} screens at 1280x720`,
  spec.stories ? tooLargeFix(spec) : 'split the story into two diagrams, or group nodes into boundaries; never lower font size');
const vars = palettes(spec), refs = (p, o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, { ...v, color: ref(p, k) }]));
// The page picks its start mode from this: under 1 the picture cannot fit 1280x720 at readable size, so it
// opens at natural size with two-axis scrolling and the Fit button gives the scaled overview.
const pageScale = scale;
const kinds = refs('k', spec.kinds);
const data = {
  title: spec.title, vars, kinds, edgeKinds: refs('e', spec.edgeKinds), traffic: refs('t', spec.traffic), legend: spec.legend || [], badgeRules: spec.badgeRules || [],
  pacing: spec.pacing || {}, steps: spec.steps, checklist: spec.checklist || [], view, scale: pageScale,
  badgeW, chipW, badgeLabels: BADGES,
  groups: (spec.groups || []).map((g) => {
    const r = geo.groups[g.id];
    // members: the cards the boundary holds, its nested groups' cards included; kids: the nested groups themselves —
    // both let the page fold the boundary (hide the cards and the wires that end inside, shrink the box to its title).
    const members = spec.nodes.filter((n) => chainOf(spec.groups, n.group).includes(g.id)).map((n) => n.id);
    const kids = spec.groups.filter((c) => c.id !== g.id && chainOf(spec.groups, c.id).includes(g.id)).map((c) => c.id);
    const last = Math.max(r.y, ...spec.nodes.filter((n) => n.group === g.id).map((n) => geo.nodes[n.id].y + geo.nodes[n.id].h));
    // Tight bottom padding would hide the title under the last card: move it below the card and grow the box to hold it.
    const titleY = g.phase ? r.y + 13 : g.spanLayers || g.titleTop ? r.y + 18 : // a phase title sits 5 px higher so the first message's label (15 px below the band top) clears it
       Math.max(r.y + r.h - 6, last + 14);
    const box = { ...r, h: Math.max(r.h, titleY + 5 - r.y) };
    // A boundary the spec closes carries its steps and its box text (label); the page reads nothing else of it.
    const closed = g.closed || [];
    return { id: g.id, title: g.title ?? '', icon: g.icon, from: g.from || 1, spanLayers: !!g.spanLayers, titleY: rnd(titleY), ...movedTitle(g, titleY, r, geo.edges), members, kids,
      ...(closed.length ? { closed, label: closedLabel(g, box) } : {}), ...Object.fromEntries(Object.entries(box).map(([k, v]) => [k, rnd(v)])) };
  }),
  nodes: spec.nodes.map((n) => {
    const shape = n.shape || kinds[n.kind]?.shape, sx = NODE_SHAPES[shape] || {};
    const icon = sx.mid ? undefined : n.icon || kinds[n.kind]?.icon, left = sx.mid ? n.size[0] / 2 : 14 + (icon ? 20 : 0);
    const { lines: raw, rules } = layoutNode(n, n.size[1], left, sx.dy || 0);
    const lines = raw.map((l) => ({ ...l, y: rnd(l.y) }));
    // The card panel's text (about, watch, source): baked only when the spec sets it, so other pages do not grow.
    const panel = Object.fromEntries(['about', 'watch', 'source'].filter((k) => n[k] !== undefined).map((k) => [k, n[k]]));
    return { id: n.id, kind: n.kind, icon, ...storiesOf(use?.cards, n.id), ...(NODE_SHAPES[shape] ? { shape, mid: sx.mid } : {}), ...(geo.life ? { life: rnd(geo.life) } : {}), title: n.title, from: n.from || 1, ghost: n.ghost || [], newAt: n.newAt || 0, ...panel,
      badges: n.badges || {}, lines, ...(rules.length ? { rules: rules.map(rnd) } : {}), color: kinds[n.kind]?.color || 'var(--k0)',
      cx: rnd(geo.nodes[n.id].x + geo.nodes[n.id].w / 2), ...Object.fromEntries(Object.entries(geo.nodes[n.id]).map(([k, v]) => [k, rnd(v)])) };
  }),
  edges,
  // Sequence frames and activation bars: geometry comes from layout.mjs; a frame is visible from its
  // own from_step (default: its earliest message's), a bar from the message that activates it.
  frames: Object.entries(geo.frames || {}).map(([id, g]) => {
    const f = spec.frames.find((x) => x.id === id);
    return { id, kind: f.kind, label: f.label || '', msgs: f.messages,
      from: f.from_step || Math.min(...f.messages.map((mid) => spec.links.find((l) => l.id === mid).from_step || 1)),
      ...Object.fromEntries(Object.entries(g).map(([k, v]) => [k, rnd(v)])) };
  }),
  bars: (geo.bars || []).map((b) => {
    const l = spec.links.find((x) => x.id === b.at);
    return { id: `${b.at}.${b.of}`, node: b.of, from: l.from_step || 1, x: rnd(b.x), y: rnd(b.y), w: rnd(b.w), h: rnd(b.h) };
  }),
};
if (spec.stories) data.stories = spec.stories; // the story menu: id, title, group, about, and where the story's steps start and how many there are
const read = (f) => readFileSync(join(dir, f), 'utf8');
// A feature file (scripts/voice.js) goes where the runtime's marker stands, and only when the spec asks for it (TASK-184).
const FEATURE_FILES = { voice: 'voice.js', '3d': 'view3d.js' };
// The page is LF whatever the checkout's line endings: a Windows checkout with autocrlf has CRLF sources (TASK-190).
const text = (f) => read(f).replace(/\r\n/g, '\n');
// route.js (TASK-187, TASK-188) is on every page and comes first; the story code (TASK-182.2) comes only with stories: the menu, the step list, the links of the chosen story.
const featureCode = text('route.js') + features.map((f) => FEATURE_FILES[f]).filter(Boolean).map((f) => text(f)).join('') + (spec.stories ? text('stories-page.js') : '');
// The page carries no comments and no indentation, only the code (TASK-190): full-line comments, then a comment at the end of a line
// whose text holds no quote, backtick or slash (so it cannot be inside a string, a template or a pattern), then the indentation.
const strip = (code) => code.replace(/^[ \t]*\/\/[^\n]*\n/gm, '').replace(/[ \t]*\/\/ [^\r\n'"`\/]*(?=\r?$)/gm, '').replace(/^[ \t]+/gm, '');
const inlined = (f, extra = '') => strip(text(f).replace('/*FEATURES*/', () => extra)).replace(/^export /gm, '');
// Page size limits in KB: a feature that needs more room raises the limit of its page (TASK-184). A warning, not a failure.
const SIZE_LIMIT_KB = { page: 100, '3d': 250, stories: 150 };
const limitOf = (list, stories) => Math.max(list.includes('3d') ? SIZE_LIMIT_KB['3d'] : SIZE_LIMIT_KB.page, stories ? SIZE_LIMIT_KB.stories : 0);
// Spec text is data: `<` is written as \u003c so a caption can never close the inline script or open a comment.
const html = text('template.html').replace('<html lang="en">', () => `<html lang="${spec.lang || 'en'}">`).replace('/*THEME*/', () => themeCss(vars)).replace('/*CSS*/', () => text('style.css').replace(/\/\*[\s\S]*?\*\//g, ''))
  .replace('<!--ICONS-->', () => text('../assets/icons.txt'))
  .replace('/*JS*/', () => ['shapes.mjs', 'markers.mjs', 'closed.mjs'].map((f) => inlined(f)).join('') + inlined('runtime.js', featureCode))
  // Spec text goes in last, from the bottom of the page up: each placeholder is then the first match, so a caption or a title
  // that itself contains one (`/*JS*/`) is never filled in. The title is escaped, so markup in it stays text.
  .replace('/*DATA*/', () => 'const DATA=' + JSON.stringify(data).replace(/</g, '\\u003c') + ';')
  .replace('/*TITLE*/', () => esc(spec.title));
const kb = +(Buffer.byteLength(html) / 1024).toFixed(1), limit = limitOf(features, spec.stories);
if (kb > limit) warnings.push({ path: '$', problem: `the page is ${kb} KB, over its ${limit} KB limit`, fix: 'shorten the long texts (captions, card details) or split the story into two diagrams' });
mkdirSync(outDir, { recursive: true });
const page = join(outDir, 'index.html');
const changed = !existsSync(page) || readFileSync(page, 'utf8').replace(/\r\n/g, '\n') !== html; // a CRLF checkout holds the same page
writeFileSync(page, html);
const quality = layoutQuality({ edges, direction: spec.direction, flow: typeOf(spec).flow && spec.side !== 'both', groups: typeOf(spec).bands ? [] : geo.groups,
  nodeGroup: Object.fromEntries(spec.nodes.map((n) => [n.id, n.group])) });
// A verdict describes specific page bytes. Never carry a previous pass into a changed build.
const vj = join(outDir, 'verify.json'), prior = !changed && existsSync(vj) ? JSON.parse(readFileSync(vj, 'utf8')) : {};
// Unchanged counts leave the file alone, so a rebuild does not reformat what verify.py wrote.
if (JSON.stringify(prior.layout) !== JSON.stringify(quality)) writeFileSync(vj, JSON.stringify({ ...prior, layout: quality }, null, 2));
if (json) console.log(JSON.stringify(verdict({ warnings, out: join(outDir, 'index.html'), kb: +(Buffer.byteLength(html) / 1024).toFixed(1), layout: quality }), null, 2));
else for (const w of warnings) console.log(`Warning at ${w.path}: ${w.problem}. Fix: ${w.fix}`);
if (!json) console.log(`${specPath} -> ${join(outDir, 'index.html')}: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB, view ${view[2]}x${view[3]}, scale ${scale.toFixed(2)}, layout ${quality.crossings} crossings / ${quality.againstFlow} against flow / ${quality.bends} bends / ${quality.groupPass} through groups, ${(performance.now() - t0).toFixed(0)} ms`);
