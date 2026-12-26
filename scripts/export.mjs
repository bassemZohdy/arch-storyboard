// Static export: one standalone SVG per step, drawn from the geometry the build baked into the page.
// Usage: node scripts/export.mjs spec.json out-dir   -> out-dir/step-1.svg ... step-N.svg
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { outline } from './shapes.mjs';
import { markerMarkup, endsOf } from './markers.mjs';
import { boxesOf, foldedIn, foldWire, hiddenEdge, hiddenIds, labelCentre, groupShown, shownFolds } from './closed.mjs';
import { badgeAt } from './badges.mjs';

const dir = dirname(fileURLToPath(import.meta.url));
// The page and the exports are LF whatever the checkout's line endings: a Windows checkout with autocrlf has CRLF sources
// (TASK-190), and an export must have the same bytes on every machine (TASK-182.4).
export const read = (f) => readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n');
const rnd = (v) => Math.round(v * 10) / 10;
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The page holds the baked geometry as `const DATA={...};` on one line; read it back from a build.
export const bakedData = (html) => {
  const start = html.indexOf('const DATA=') + 'const DATA='.length;
  let depth = 0, inString = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (inString) { if (c === '\\') i++; else if (c === '"') inString = false; continue; }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(html.slice(start, i + 1));
  }
  throw new Error('export: no baked DATA found in the built page');
};

// Same state rules as scripts/runtime.js: a step is 1-based here. A step's own appear/ghost lists
// override the node's from/ghost for that step only; a step-level ghost is dimmed without NOT YET.
const stateOf = (o, step) => (o.hidden || []).includes(step) ? 'off' : (o.ghost || []).includes(step) ? 'ghost' : step >= (o.from || 1) ? 'on' : 'off'; // hidden wins over ghost and from
const nodeState = (data, n, step) => { const st = data.steps[step - 1];
  return (st?.appear || []).includes(n.id) ? 'on' : (st?.ghost || []).includes(n.id) ? 'ghost' : stateOf(n, step); };
export const rounded = (pts, r = 8) => {
  let d = 'M' + pts[0].join(' ');
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, q, s] = [pts[i - 1], pts[i], pts[i + 1]];
    const l1 = Math.hypot(q[0] - p[0], q[1] - p[1]), l2 = Math.hypot(s[0] - q[0], s[1] - q[1]), k = Math.min(r, l1 / 2, l2 / 2);
    d += ` L${rnd(q[0] - (q[0] - p[0]) / l1 * k)} ${rnd(q[1] - (q[1] - p[1]) / l1 * k)} Q${q[0]} ${q[1]} ${rnd(q[0] + (s[0] - q[0]) / l2 * k)} ${rnd(q[1] + (s[1] - q[1]) / l2 * k)}`;
  }
  return d + ' L' + pts[pts.length - 1].join(' ');
};

export const symbols = () => Object.fromEntries([...read('../assets/icons.txt').matchAll(/<symbol id="([^"]+)"[\s\S]*?<\/symbol>/g)].map((m) => [m[1], m[0]]));
// The page's own rules for what a step shows; motion-only rules (trail, packets, chips) are left out.
// A step's SVG carries the GONE rule only when it draws a GONE badge, so every other export stays byte for byte (TASK-197).
const pageCss = (gone = true) => read('style.css').split('\n').filter((l) => (/^(text\{|\.group|\.frame|\.abar|\.node|\.edge)|\.bdg/.test(l)) && (gone || !l.startsWith('.bdg.gone'))).join('\n');

// Text must not depend on the page's CSS (slides and document tools often ignore <style>), so each
// <text> carries its own presentation attributes. Badge text colours are read from the page's rules.
const FONT = 'Arial,Helvetica,sans-serif';
const res = (v, vars) => String(v).replace(/var\((--[\w-]+)\)/g, (_, name) => vars[name] ?? '');
const badgeFill = (badge, fallback, vars) => res((pageCss().match(new RegExp(String.raw`\.bdg\.${badge} text\{fill:([^;}]+)\}`)) || [])[1] || fallback, vars);
const text = (a, content) => `<text${Object.entries({ ...a, 'font-family': FONT }).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${esc(content)}</text>`;

// A shape's presentation attributes, read from the page's own CSS rules (in file order, later rules win),
// so the export cannot drift from the page. var(--x) is resolved against the theme and the node colour.
const cssRules = () => [...pageCss().matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, sel, body]) => ({
  sels: sel.split(',').map((s) => s.trim()),
  decls: body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]),
}));
const PRESENTATION = new Set(['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'color', 'font-size', 'font-weight']);
const cssAttrs = (selectors, vars = {}) => {
  const out = {};
  for (const rule of cssRules()) {
    if (!rule.sels.some((s) => selectors.includes(s))) continue;
    for (const [k, v] of rule.decls) if (PRESENTATION.has(k)) out[k] = v.replace(/var\((--[\w-]+)\)/g, (_, name) => vars[name] ?? '');
  }
  const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(out.fill || '');
  if (rgba) { out.fill = '#' + rgba.slice(1, 4).map((c) => Number(c).toString(16).padStart(2, '0')).join(''); out['fill-opacity'] = rgba[4]; }
  return out;
};
const asAttrs = (o) => Object.entries(o).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');

export function renderStep(data, step, icons = symbols(), theme = 'dark') {
  const [x, y, w, h] = data.view, themeVars = data.vars[theme];
  const t = { bg: themeVars['--bg'], ink: themeVars['--ink'], muted: themeVars['--mute'] }, col = (v) => res(v, themeVars);
  const used = new Set();
  const useIcon = (name, attrs) => { if (!name || !icons[`i-${name}`]) return ''; used.add(`i-${name}`); return `<use href="#i-${esc(name)}" ${attrs}/>`; };
  const nodes = new Map(data.nodes.map((n) => [n.id, n]));
  const edgeState = (ed) => {
    const s = [stateOf(ed, step), nodeState(data, nodes.get(ed.a), step), nodeState(data, nodes.get(ed.b), step)];
    return s.includes('off') ? 'off' : s.includes('ghost') ? 'ghost' : 'on';
  };

  // Focus: cards and wires no journey of the step touches are drawn lighter, never removed (same rule as the page).
  const stp = data.steps[step - 1] || {}, usedE = new Set(), usedN = new Set();
  for (const j of stp.journeys || []) for (const [id] of j.hops) { const e = data.edges.find((x) => x.id === id); usedE.add(id); usedN.add(e.a); usedN.add(e.b); }
  for (const c of stp.chips || []) usedN.add(c.node);
  // With stories (TASK-182.4) the page's rule for the story of this step: a wire the story does not use is not drawn, and a card
  // it does not use is dimmed. stories-page.js (HOOK.away) and tests/stories-export.test.mjs hold the same rule.
  const sty = storyOf(data, step - 1), storyIdx = sty ? data.stories.indexOf(sty) : null, away = (item) => storyIdx !== null && !(item.in || []).includes(storyIdx);
  const dimE = (id) => stp.focus && !usedE.has(id) ? ' opacity="0.38"' : '', dimN = (n, b) => (stp.focus && !usedN.has(n.id) && b !== 'failed') || away(n) ? ' opacity="0.38"' : '';
  // Boundaries the step closes are drawn as one box, and their members and wires into them are left out (TASK-177).
  const closedNow = shownFolds(data.groups, step, new Set(data.groups.filter((g) => (g.closed || []).includes(step)).map((g) => g.id)));
  const hid = hiddenIds(data.groups, closedNow), folded = (id) => foldedIn(data.groups, closedNow, id);
  const boxes = (id) => boxesOf(data.groups.find((g) => g.id === id));
  const groups = data.groups.filter((g) => groupShown(g, step) && !hid.groups.has(g.id)).map((g) => {
    if (closedNow.has(g.id)) {
      const L = g.label, rect = cssAttrs(['.group rect', '.group.closed .box'], themeVars);
      const iconUse = useIcon(g.icon, `x="${rnd(L.x - L.icon / 2)}" y="${L.iconY}" width="${L.icon}" height="${L.icon}"${asAttrs(cssAttrs(['.group use'], themeVars))}`);
      // The texts take the page's own rules for the closed texts (style.css, .group .lab): one set of sizes and colours.
      const sub = L.lines.map((l) => text({ class: 'cs', x: L.x, y: l.y, 'text-anchor': 'middle', ...cssAttrs(['.group .lab .cs'], themeVars) }, l.text)).join('');
      return `<g class="group closed" data-group="${esc(g.id)}" data-state="on"><rect class="box" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="13"${asAttrs(rect)}/>${iconUse}<g class="lab">`
        + text({ class: 'ct', x: L.x, y: L.titleY, 'text-anchor': 'middle', ...cssAttrs(['.group .lab .ct'], themeVars) }, L.title) + sub + '</g></g>';
    }
    let tx = g.titleX ?? g.x + 12, icon = '';
    if (g.icon) { icon = useIcon(g.icon, `x="${tx}" y="${rnd(g.y + 5)}" width="15" height="15"${asAttrs(cssAttrs(['.group use'], themeVars))}`); tx += 20; }
    const ty = rnd(g.titleY ?? (g.spanLayers ? g.y + 18 : g.y + g.h - 6));
    return `<g class="group" data-group="${esc(g.id)}" data-state="on"><rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="13"${asAttrs(cssAttrs(['.group rect'], themeVars))}/>${icon}${text({ x: tx, y: ty, 'font-size': 12, 'font-weight': 700, 'letter-spacing': 0.72, fill: t.muted }, (g.title || '').toUpperCase())}</g>`;
  });
  const frames = (data.frames || []).filter((f) => step >= (f.from || 1)).map((f) => {
    const tab = f.kind + (f.label ? ' ' + f.label : '');
    return `<g class="frame" data-frame="${esc(f.id)}" data-state="on"><rect x="${f.x}" y="${f.y}" width="${f.w}" height="${f.h}" rx="8"${asAttrs(cssAttrs(['.frame rect'], themeVars))}/><rect class="ftab" x="${rnd(f.x + 8)}" y="${rnd(f.y - 1)}" width="${f.tabW}" height="16" rx="3"${asAttrs(cssAttrs(['.frame .ftab'], themeVars))}/>${text({ x: rnd(f.x + 8 + f.tabW / 2), y: rnd(f.y + 11), 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', fill: t.muted }, tab)}</g>`;
  }).join('');
  const bars = (data.bars || []).filter((b) => step >= (b.from || 1)).map((b) => {
    const vars = { ...themeVars, '--c': col(nodes.get(b.node)?.color || 'var(--k0)') };
    return `<g class="abar" data-bar="${esc(b.id)}" data-state="on"><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="3"${asAttrs(cssAttrs(['.abar rect'], vars))}/></g>`;
  }).join('');
  // A wire into a closed box is cut where it enters the box; the label moves to the part of the wire that is left.
  const edges = data.edges.filter((ed) => !hiddenEdge(data.groups, closedNow, ed.a, ed.b) && !away(ed)).map((ed) => [ed, edgeState(ed)]).filter(([, s]) => s !== 'off').map(([ed, s]) => {
    const pts = foldWire(ed.pts, folded(ed.a), folded(ed.b), boxes);
    if (!pts) return '';
    const k = data.edgeKinds[ed.kind], dash = k.dash ? ` stroke-dasharray="${esc(k.dash)}"` : '';
    const ghost = s === 'ghost' ? asAttrs(cssAttrs(['.edge[data-state=ghost]'], themeVars)) : '', lb = ed.label;
    // A label moves only when its box touches a boundary the wire was cut at (labelCentre, shared with the page).
    const folds = pts !== ed.pts ? [folded(ed.a), folded(ed.b)].filter(Boolean).map((id) => boxes(id).box) : [];
    const [cx, cy] = lb ? labelCentre(lb, pts, folds) : [];
    const label = lb ? (lb.beside ? '' : `<rect class="lbg" x="${rnd(cx - lb.w / 2)}" y="${rnd(cy - lb.h / 2)}" width="${lb.w}" height="${lb.h}" rx="4"${asAttrs(cssAttrs(['.edge .lbg'], themeVars))}/>`)
      + text({ class: 'lb', x: rnd(cx), y: rnd(cy - lb.h / 2 + 12), 'font-size': 12, 'text-anchor': 'middle', fill: themeVars['--sub'] }, lb.text) : '';
    return `<g class="edge" data-id="${esc(ed.id)}" data-kind="${esc(ed.kind)}" data-state="${s}"${ghost}${dimE(ed.id)}><path d="${rounded(pts)}" stroke="${col(k.color)}" stroke-width="${k.width || 2}"${dash}${asAttrs({ fill: cssAttrs(['.edge path']).fill || 'none' })} ${(() => { const e = endsOf(k); return (e.end !== 'none' ? ` marker-end="url(#m-${esc(ed.kind)}-end)"` : '') + (e.start !== 'none' ? ` marker-start="url(#m-${esc(ed.kind)}-start)"` : ''); })()}/>${label}</g>`;
  }).filter(Boolean);
  const shown = data.nodes.filter((n) => nodeState(data, n, step) !== 'off' && !hid.nodes.has(n.id));
  const nodeSvg = shown.map((n) => {
    const badge = badgeAt(data, n, step), state = nodeState(data, n, step), vars = { ...themeVars, '--c': col(n.color) };
    const ghost = state === 'ghost', mark = badge === 'changed' || badge === 'failed' ? badge : '';
    const card = cssAttrs(['.node .card', ...(mark ? [`.node.${mark} .card`] : []), ...(ghost ? ['.node[data-state=ghost] .card'] : [])], vars);
    const bar = cssAttrs(['.node .bar', ...(mark ? [`.node.${mark} .bar`] : [])], vars);
    const icon = n.icon ? useIcon(n.icon, `x="11" y="${rnd(n.h / 2 - 9)}" width="18" height="18"${asAttrs(cssAttrs(['.node use'], vars))}`) : '';
    const d = n.shape && outline(n.shape, n.w, n.h), life = n.life ? `<path class="life" d="M${n.w / 2} ${n.h}v${n.life}"${asAttrs(cssAttrs(['.node .life'], vars))}/>` : '';
    const body = d ? `<path class="card" d="${d}"${asAttrs(card)}/>` : `<rect class="card" width="${n.w}" height="${n.h}" rx="8"${asAttrs(card)}/><rect class="bar" x="0" y="8" width="4" height="${rnd(n.h - 16)}" rx="2"${asAttrs(bar)}/>`;
    const rules = (n.rules || []).map((y) => `<path class="rule" d="M0 ${y}H${n.w}"${asAttrs(cssAttrs(['.node .rule'], vars))}/>`).join('');
    const lines = n.lines.map((l) => text({ class: l.cls, x: l.x, y: l.y, ...(n.mid ? { 'text-anchor': 'middle' } : {}), ...(l.cls === 't' ? { 'font-size': 13, 'font-weight': 700, fill: t.ink } : l.cls === 'sh' ? { 'font-size': 11, 'font-weight': 700, fill: t.muted } : { 'font-size': 12, fill: t.muted }) }, l.text)).join('');
    return `<g class="node${mark ? ` ${mark}` : ''}" data-id="${esc(n.id)}" data-state="${state}" transform="translate(${n.x} ${n.y})" style="--c:${col(n.color)}"${dimN(n, badge)}${ghost ? asAttrs(cssAttrs(['.node[data-state=ghost]'], vars)) : ''}>`
      + `${life}${body}${rules}${icon}${lines}</g>`;
  });
  const badges = shown.map((n) => [n, badgeAt(data, n, step)]).filter(([, b]) => b).map(([n, b]) => {
    const bw = data.badgeW[b];
    return `<g class="bdg ${b}" data-node="${esc(n.id)}" transform="translate(${rnd(n.x + n.w - bw - 6)} ${n.y})"><rect width="${bw}" height="16" rx="8" y="-12"${asAttrs(cssAttrs(['.bdg rect', `.bdg.${b} rect`], themeVars))}/>${text({ x: rnd(bw / 2), y: 0, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', fill: badgeFill(b, t.ink, themeVars) }, data.badgeLabels[b])}</g>`;
  });
  const markers = Object.entries(data.edgeKinds).flatMap(([k, v]) => { const e = endsOf(v);
    return ['end', 'start'].filter((w) => e[w] !== 'none').map((w) => markerMarkup(`m-${esc(k)}-${w}`, e[w], col(v.color), themeVars['--bg'], w)); }).join('');
  const st = data.steps[step - 1] || {};
  const title = [data.title, sty?.title, st.title].filter(Boolean).join(' - ');
  const css = `:root{${Object.entries(themeVars).map(([k, v]) => `${k}:${v}`).join(';')}}\nsvg text{font-family:Arial,Helvetica,sans-serif}\n${pageCss(shown.some((n) => badgeAt(data, n, step) === 'gone'))}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" role="img">`
    + `<title>${esc(title)}</title>${st.caption ? `<desc>${esc(st.caption)}</desc>` : ''}`
    + `<defs>${markers}${[...used].map((id) => icons[id]).join('')}<style>${css}</style></defs>`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${t.bg}"/>`
    + `<g id="L-groups">${groups.join('')}</g><g id="L-frames">${frames}</g><g id="L-bars">${bars}</g><g id="L-edges">${edges.join('')}</g><g id="L-nodes">${nodeSvg.join('')}</g><g id="L-badges">${badges.join('')}</g></svg>\n`;
}

// Step files above the step count come from an earlier, longer export into the same folder: remove them, and the PNG of the
// same step (rendered from that SVG). Returns the names removed; nothing else in the folder is touched.
export function pruneStale(outDir, count) {
  const stale = readdirSync(outDir).map((f) => /^step-(\d+)\.svg$/.exec(f)).filter((m) => m && Number(m[1]) > count).map((m) => Number(m[1])).sort((a, b) => a - b);
  const removed = [];
  for (const n of stale) for (const name of [`step-${n}.svg`, `step-${n}.png`]) {
    const file = join(outDir, name);
    if (existsSync(file)) { rmSync(file); removed.push(name); }
  }
  return removed;
}

// The baked data of a spec: the build runs into a temporary folder, which is removed again.
export function bakeSpec(specPath) {
  const tmp = mkdtempSync(join(tmpdir(), 'arch-storyboard-export-'));
  try {
    const built = spawnSync(process.execPath, [join(dir, 'build.mjs'), specPath, tmp], { encoding: 'utf8' });
    if (built.status !== 0) { process.stderr.write(built.stderr); process.exit(built.status || 1); }
    return bakedData(readFileSync(join(tmp, 'index.html'), 'utf8'));
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// The story a step (0-based) belongs to in a diagram with stories (TASK-182.4), or null for a diagram with steps.
export const storyOf = (data, i) => (Array.isArray(data.stories) ? data.stories.find((st) => i >= st.start && i < st.start + st.count) || null : null);
// The index of a story by id. An unknown id is refused with the known ids, before anything is written.
export function storyIndex(data, id) {
  const ids = data.stories.map((st) => st.id), at = ids.indexOf(id);
  if (at < 0) throw new Error(`export: unknown story "${id}". Known stories: ${ids.join(', ')}. Fix: give --story one of these ids`);
  return at;
}
// The parts an export writes: one folder per story (named by its id) with --story naming one of them, or the steps of a
// diagram with steps in the folder itself. --story on a diagram with steps is refused.
export function stepGroups(data, story) {
  if (!Array.isArray(data.stories)) {
    if (story !== null) throw new Error('export: --story needs a diagram with stories; this one has steps. Fix: drop --story');
    return [{ dir: '', start: 0, count: data.steps.length }];
  }
  const picks = story === null ? data.stories : [data.stories[storyIndex(data, story)]];
  return picks.map((st) => ({ dir: st.id, start: st.start, count: st.count }));
}
// Step folders of stories that no longer exist: a folder with step files whose name is no story id. Never deleted.
export function orphanFolders(outDir, data) {
  if (!Array.isArray(data.stories) || !existsSync(outDir)) return [];
  const ids = new Set(data.stories.map((st) => st.id));
  return readdirSync(outDir).filter((f) => !ids.has(f) && statSync(join(outDir, f)).isDirectory()
    && readdirSync(join(outDir, f)).some((x) => /^step-\d+\.svg$/.test(x))).sort();
}

// One SVG per step: out-dir/step-N.svg for a diagram with steps, out-dir/<story-id>/step-N.svg for each story (or only the
// one `story` names). Returns the files written, the stale files removed and the folders of stories that no longer exist.
export function exportSteps(specPath, outDir, theme = 'dark', story = null) {
  const data = bakeSpec(specPath), icons = symbols();
  const groups = stepGroups(data, story);
  const files = [], removed = [];
  for (const g of groups) {
    const dest = join(outDir, g.dir);
    mkdirSync(dest, { recursive: true });
    for (let j = 0; j < g.count; j++) {
      const file = join(dest, `step-${j + 1}.svg`);
      writeFileSync(file, renderStep(data, g.start + j + 1, icons, theme));
      files.push(file);
    }
    removed.push(...pruneStale(dest, g.count).map((name) => (g.dir ? `${g.dir}/${name}` : name)));
  }
  return { files, removed, orphans: story === null ? orphanFolders(outDir, data) : [] };
}

import { isMain } from './main.mjs';
// Options after <spec.json> <out-dir>. An unknown option, a missing value or an unknown theme is refused rather than ignored:
// a typo must not quietly change the output (--theme purple used to give the light theme).
export const THEMES = ['light', 'dark'];
export function parseOptions(rest) {
  const o = { theme: null, profile: null, animated: false, story: null };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--animated') o.animated = true;
    else if (a === '--theme' || a === '--profile' || a === '--story') {
      const v = rest[i + 1];
      const want = { '--theme': 'light or dark', '--profile': 'document', '--story': 'a story id' }[a];
      if (v === undefined || v.startsWith('--')) throw new Error(`export: ${a} needs a value. Fix: give ${want} after ${a}`);
      if (a === '--profile') o.profile = v;
      else if (a === '--story') o.story = v;
      else if (THEMES.includes(v)) o.theme = v;
      else throw new Error(`export: unknown theme "${v}". Fix: use --theme light or --theme dark`);
      i++;
    } else throw new Error(`export: unknown option "${a}". Fix: use --theme, --profile, --animated or --story`);
  }
  if (o.profile !== null && o.profile !== 'document') throw new Error(`export: unknown profile "${o.profile}". Fix: use --profile document`);
  if (o.animated && o.profile !== 'document') throw new Error('export: --animated needs --profile document. Fix: add --profile document, or drop --animated');
  return o;
}

if (isMain(import.meta.url)) {
  const [spec, out, ...rest] = process.argv.slice(2);
  const usage = (e) => { process.stderr.write(`${e.message}\n`); process.exit(2); };
  if (!spec || !out || spec.startsWith('--') || out.startsWith('--')) usage(new Error('Usage: node scripts/export.mjs <spec.json|architecture.json|timeline.json> <out-dir> [--theme light|dark] [--profile document [--animated]] [--story <id>]'));
  let o;
  try { o = parseOptions(rest); } catch (e) { usage(e); }
  if (o.profile) {
    import('./export-doc.mjs').then(({ exportDocument }) => { // after this module has finished loading: export-doc imports from here
      let files;
      try { files = exportDocument(spec, out, { theme: o.theme || 'light', animated: o.animated, story: o.story }); } catch (e) { usage(e); }
      // The folder the files went to: out, or out/<story id> with --story (TASK-182.5).
      console.log(`${spec} -> ${files.map((f) => basename(f)).join(', ')} in ${dirname(files[0])}`);
    });
  } else {
    let r;
    try { r = exportSteps(spec, out, o.theme || 'dark', o.story); } catch (e) { usage(e); }
    const folders = [...new Set(r.files.map((f) => dirname(f)))]; // out, or one folder per story written (TASK-182.5)
    console.log(`${spec} -> ${r.files.length} SVGs in ${folders.join(', ')}`);
    if (r.removed.length) console.log(`removed ${r.removed.join(', ')}`);
    if (r.orphans.length) console.log(`kept ${r.orphans.join(', ')}: step folders of stories that no longer exist (not deleted)`);
  }
}
