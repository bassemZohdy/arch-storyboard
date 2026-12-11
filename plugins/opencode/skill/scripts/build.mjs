// spec -> validate -> ELK once -> bake geometry -> one offline HTML file. ELK is never shipped.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validate, BADGES } from './validate.mjs';
import { textWidth } from './metrics.mjs';
import { layout } from './layout.mjs';
import { palettes, ref, css as themeCss } from './theme.mjs';
import { NODE_SHAPES } from './shapes.mjs';
import { typeOf } from './types.mjs';
import { layoutNode } from './sections.mjs';
import { layoutQuality } from './quality.mjs';
import { chainOf } from './deployment.mjs';
import { verdict, failure } from './verdict.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, '..');
const json = process.argv.includes('--json'), pos = process.argv.slice(2).filter((a) => a !== '--json');
if (json) process.on('uncaughtException', (e) => { console.log(JSON.stringify(failure(e), null, 2)); process.exit(1); });
const specPath = pos[0] || join(root, 'examples/01-monolith-to-services/spec.json');
const outDir = pos[1] || join(root, 'examples/01-monolith-to-services');
const die = (m, f) => { throw new Error(`Build check failed: ${m}. Fix: ${f}`); };
const t0 = performance.now();
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const warnings = validate(spec);
typeOf(spec).expand?.(spec);
if ((spec.legend || []).length > 6) die(`legend has ${spec.legend.length} entries but the 88 px footer fits 6 (3 rows x 2)`, 'keep at most 6 legend keys, preferring traffic kinds over edge kinds');
const geo = await layout(spec);
const rnd = (v) => Math.round(v * 10) / 10;
const hit = (a, b, m = 1) => a.x < b.x + b.w - m && b.x < a.x + a.w - m && a.y < b.y + b.h - m && b.y < a.y + a.h - m;

// ELK cannot keep a compound node that spans partitions in the right layer: compute those boxes from members.
for (const g of (spec.groups || []).filter((x) => x.spanLayers)) {
  const m = spec.nodes.filter((n) => n.group === g.id).map((n) => geo.nodes[n.id]);
  if (!m.length) die(`group ${g.id} has no members`, 'set group on some nodes');
  geo.groups[g.id] = { x: Math.min(...m.map((r) => r.x)) - 12, y: Math.min(...m.map((r) => r.y)) - 26,
    w: Math.max(...m.map((r) => r.x + r.w)) + 12 - Math.min(...m.map((r) => r.x)) + 12,
    h: Math.max(...m.map((r) => r.y + r.h)) + 12 - Math.min(...m.map((r) => r.y)) + 26 };
}
const nodeOfs = (ref) => { const id = ref.split('.')[0], n = spec.nodes.find((x) => x.id === id); return n && [id, geo.nodes[id]]; };
for (const e of spec.links) if (!geo.edges[e.id]) die(`no ELK geometry for link ${e.id}`, 'check the port sides and indexes');
const edges = spec.links.map((e) => ({ id: e.id, kind: e.kind, a: nodeOfs(e.from)[0], b: nodeOfs(e.to)[0],
  from: e.from_step || 1, ghost: e.ghost || [], pts: geo.edges[e.id].map(([x, y]) => [rnd(x), rnd(y)]),
  ...(e.label ? { label: { text: e.label, ...Object.fromEntries(Object.entries(geo.labels[e.id]).map(([k, v]) => [k, typeof v === 'number' ? rnd(v) : v])) } } : {}) }));
// Resolve each ordered node route to baked [linkId, direction] hops; the runtime never searches routes.
const pair = new Map(edges.map((e) => [[e.a, e.b].sort().join('~'), e]));
for (const st of spec.steps) for (const j of st.journeys || []) {
  j.hops = j.links ? j.links.map((id) => [id, 1]) : j.route.slice(1).map((b, i) => {
    const a = j.route[i], e = pair.get([a, b].sort().join('~'));
    if (!e) die(`journey ${j.id} has no link ${a}-${b}`, 'add the link or fix the route');
    return [e.id, e.a === a ? 1 : -1];
  });
}

// Layout sanity: never move things silently; throw on a bad layout.
const ids = spec.nodes.map((n) => n.id);
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++)
  if (hit(geo.nodes[ids[i]], geo.nodes[ids[j]], .5)) die(`cards overlap: ${ids[i]} ${ids[j]}`, 'change layer/order hints, sizes or group padding in the spec');
for (const g of Object.entries(geo.groups)) for (const id of ids)
  if (!chainOf(spec.groups, spec.nodes.find((n) => n.id === id).group).includes(g[0]) && hit(g[1], geo.nodes[id], 1)) die(`group ${g[0]} overlaps card ${id}`, 'change group membership or spacing hints');
for (const e of edges) for (const id of ids) {
  if (id === e.a || id === e.b) continue;
  const r = geo.nodes[id];
  for (let k = 1; k < e.pts.length; k++) {
    const [p, q] = [e.pts[k - 1], e.pts[k]];
    if (hit({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }, r, 1))
      die(`link ${e.id} crosses card ${id}`, 'change port sides, layer hints or node order in the spec');
  }
}
for (const e of edges) if (e.label) for (const id of ids)
  if (hit(e.label, geo.nodes[id], 1)) die(`label "${e.label.text}" on link ${e.id} touches card ${id}`, 'shorten the label, or change layer/order hints to give the link more room');
// A label must not sit on another link's line (the reader takes it for that link's label).
for (const e of edges) if (e.label) for (const f of edges) {
  if (f.id === e.id) continue;
  for (let k = 1; k < f.pts.length; k++) {
    const [p, q] = [f.pts[k - 1], f.pts[k]];
    if (hit({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) }, e.label, 1))
      die(`label "${e.label.text}" on link ${e.id} sits on link ${f.id}`, 'shorten the label, or change layer/order hints so the two links part');
  }
}
const badgeW = Object.fromEntries(Object.entries(BADGES).map(([k, v]) => [k, textWidth(v, 12) + 14]));
const chipTexts = new Set(spec.steps.flatMap((s) => (s.chips || []).map((c) => c.text)));
const chipW = Object.fromEntries([...chipTexts].map((t) => [t, textWidth(t, 12) + 18]));
const badgesFor = (n) => {
  const out = new Set();
  if (n.newAt) out.add('new');
  if (n.ghost?.length) out.add('ghost');
  (spec.badgeRules || []).filter((r) => r.kinds.includes(n.kind)).forEach((r) => out.add(r.badge));
  Object.values(n.badges || {}).forEach((b) => out.add(b));
  spec.steps.forEach((s) => { if (s.badges?.[n.id]) out.add(s.badges[n.id]); });
  return out;
};
const badgesOn = (n) => badgesFor(n).size > 0;
// Chips stack only when their time windows overlap; group by timing reference and count concurrent windows.
const chipSlots = (id) => Math.max(0, ...spec.steps.map((st) => {
  const groups = {};
  (st.chips || []).filter((c) => c.node === id).forEach((c) => {
    const key = typeof c.at === 'string' ? c.at : 'num';
    (groups[key] ||= []).push([c.offset || 0, (c.offset || 0) + c.dur]);
  });
  return Math.max(0, ...Object.values(groups).map((ws) => ws.sort((a, b) => a[0] - b[0]).reduce((n, w, i) => Math.max(n, 1 + ws.slice(0, i).filter((p) => p[1] > w[0]).length), 0)));
}));
for (const n of spec.nodes) {
  const r = geo.nodes[n.id], w = r.w;
  for (const b of badgesFor(n)) {
    const bw = badgeW[b];
    const box = { x: r.x + w - bw - 6, y: r.y - 12, w: bw, h: 16 };
    for (const id of ids) if (id !== n.id && hit(box, geo.nodes[id], 1)) die(`badge ${b} on ${n.id} touches ${id}`, 'increase the row gap or shorten the badge text');
  }
  const count = chipSlots(n.id);
  if (count) for (const [t, cw] of Object.entries(chipW)) {
    const box = { x: r.x + w / 2 - cw / 2, y: r.y + r.h + 2, w: cw, h: count * 21 + 2 };
    for (const id of ids) if (id !== n.id && hit(box, geo.nodes[id], 1)) die(`chip "${t}" on ${n.id} touches ${id}`, 'increase the row gap or shorten chip text');
    for (const other of spec.nodes.filter((x) => x.id !== n.id)) { const q = geo.nodes[other.id];
      for (const b of badgesFor(other)) { const bw = badgeW[b], bb = { x: q.x + q.w - bw - 6, y: q.y - 12, w: bw, h: 16 };
        if (hit(box, bb, 1)) die(`chip "${t}" on ${n.id} touches badge ${b} on ${other.id}`, 'increase the row gap or shorten the chip text');
      }
    }
  }
}
const boxes = [...Object.values(geo.nodes), ...Object.values(geo.groups), ...Object.values(geo.labels),
  ...Object.values(geo.frames || {}).map((g) => ({ x: g.x, y: g.y, w: g.w, h: g.h })),
  ...(geo.life ? Object.values(geo.nodes).map((r) => ({ ...r, h: r.h + geo.life })) : []),
  ...spec.nodes.filter(badgesOn).map((n) => ({ ...geo.nodes[n.id], y: geo.nodes[n.id].y - 5 }))]; // a badge sits 12 px above its card; the view adds 8
const view = [rnd(Math.min(...boxes.map((b) => b.x)) - 8), rnd(Math.min(...boxes.map((b) => b.y)) - 8),
  rnd(Math.max(...boxes.map((b) => b.x + b.w)) + 16 - (Math.min(...boxes.map((b) => b.x)) - 8)),
  rnd(Math.max(...boxes.map((b) => b.y + b.h)) + 24 - (Math.min(...boxes.map((b) => b.y)) - 8))];
const scale = Math.min(1272 / view[2], 588 / view[3]);
// A picture that does not fit 1280x720 at readable size no longer fails: the page opens it at natural size
// (12 px text, scrolling on both axes) and the Fit button gives the scaled overview. Only a picture that
// would need excessive scrolling still fails — split it instead of shipping an unreadable sprawl.
if (scale < 0.6) die(`the picture draws ${view[2]}x${view[3]}; even at natural size it takes ${(1 / scale).toFixed(1)} screens at 1280x720`,
  'split the story into two diagrams, or group nodes into boundaries; never lower font size');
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
    const titleY = g.spanLayers || g.titleTop ? r.y + 18 : Math.max(r.y + r.h - 6, last + 14);
    const box = { ...r, h: Math.max(r.h, titleY + 5 - r.y) };
    return { id: g.id, title: g.title ?? '', icon: g.icon, from: g.from || 1, spanLayers: !!g.spanLayers, titleY: rnd(titleY), members, kids,
      ...Object.fromEntries(Object.entries(box).map(([k, v]) => [k, rnd(v)])) };
  }),
  nodes: spec.nodes.map((n) => {
    const shape = n.shape || kinds[n.kind]?.shape, sx = NODE_SHAPES[shape] || {};
    const icon = sx.mid ? undefined : n.icon || kinds[n.kind]?.icon, left = sx.mid ? n.size[0] / 2 : 14 + (icon ? 20 : 0);
    const { lines: raw, rules } = layoutNode(n, n.size[1], left, sx.dy || 0);
    const lines = raw.map((l) => ({ ...l, y: rnd(l.y) }));
    return { id: n.id, kind: n.kind, icon, ...(NODE_SHAPES[shape] ? { shape, mid: sx.mid } : {}), ...(geo.life ? { life: rnd(geo.life) } : {}), title: n.title, from: n.from || 1, ghost: n.ghost || [], newAt: n.newAt || 0,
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
const read = (f) => readFileSync(join(dir, f), 'utf8');
// Spec text is data: `<` is written as \u003c so a caption can never close the inline script or open a comment.
const html = read('template.html').replace('/*THEME*/', () => themeCss(vars)).replace('/*CSS*/', () => read('style.css'))
  .replace('<!--ICONS-->', () => read('../assets/icons.txt')).replace('/*DATA*/', () => 'const DATA=' + JSON.stringify(data).replace(/</g, '\\u003c') + ';')
  .replace('/*JS*/', () => read('shapes.mjs').replace(/^export /gm, '') + read('markers.mjs').replace(/^export /gm, '') + read('runtime.js'));
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'index.html'), html);
const quality = layoutQuality({ edges, direction: spec.direction, flow: typeOf(spec).flow && spec.side !== 'both', groups: typeOf(spec).bands ? [] : geo.groups,
  nodeGroup: Object.fromEntries(spec.nodes.map((n) => [n.id, n.group])) });
// verify.json is owned by verify.py; keep what it wrote and replace only the layout counts.
const vj = join(outDir, 'verify.json'), prior = existsSync(vj) ? JSON.parse(readFileSync(vj, 'utf8')) : {};
// Unchanged counts leave the file alone, so a rebuild does not reformat what verify.py wrote.
if (JSON.stringify(prior.layout) !== JSON.stringify(quality)) writeFileSync(vj, JSON.stringify({ ...prior, layout: quality }, null, 2));
if (json) console.log(JSON.stringify(verdict({ warnings, out: join(outDir, 'index.html'), kb: +(html.length / 1024).toFixed(1), layout: quality }), null, 2));
else for (const w of warnings) console.log(`Warning at ${w.path}: ${w.problem}. Fix: ${w.fix}`);
if (!json) console.log(`${specPath} -> ${join(outDir, 'index.html')}: ${(html.length / 1024).toFixed(1)} KB, view ${view[2]}x${view[3]}, scale ${scale.toFixed(2)}, layout ${quality.crossings} crossings / ${quality.againstFlow} against flow / ${quality.bends} bends / ${quality.groupPass} through groups, ${(performance.now() - t0).toFixed(0)} ms`);
