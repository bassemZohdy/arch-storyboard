// Document profile: what a README, a wiki page or a design doc needs from a storyboard.
//   diagram.svg           a cropped still of the finished picture with the title, the caption and the flow written under it
//   summary.md            the flow in a few lines, one per step, with the checkpoints; embeds the still
//   diagram-animated.svg  (--animated) the whole loop as one self-contained SVG: CSS animation only, no script, so it plays
//                         as an ordinary Markdown image; prefers-reduced-motion and viewers that ignore CSS animation get
//                         the still (the finished picture, with its caption)
// Every piece of text is drawn inside the viewBox, wrapped to the picture's width, so nothing is clipped in a document.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bakeSpec, esc, read, renderStep, storyIndex, storyOf, symbols } from './export.mjs';
import { textWidth } from './metrics.mjs';
import { stepTimeline } from './timing.mjs';
import { drawnPaths, hiddenIds, shownFolds } from './closed.mjs';

const rnd = (v) => Math.round(v * 100) / 100;
const FONT = 'Arial,Helvetica,sans-serif';

// Greedy wrap by the same fixed advance widths the build uses for text fit.
export function wrap(text, px, width) {
  const lines = []; let line = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, px) > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const flowOf = (data, i) => {
  const cps = (data.steps[i].checkpoints || []);
  return cps.length ? cps.map((c) => c.label + (c.optional && !/\b(if|optional|maybe)\b/i.test(c.label) ? ' (if needed)' : '')).join(' → ') : '';
};

// The band under a picture: title, caption, flow. Returns the markup and its height for a picture `w` wide.
function band(data, i, w, vars, y0) {
  const st = data.steps[i], pad = 14, inner = w - 2 * pad;
  const rows = [], sy = storyOf(data, i); // with stories (TASK-182.4) the title names the story and numbers the step from 1
  const head = (sy ? [data.title, sy.title, `Step ${i - sy.start + 1}: ${st.title}`] : [data.title, st.title]).filter(Boolean).join(' – ');
  rows.push({ text: head, px: 14, weight: 700, fill: vars['--ink'], gap: 20, lines: wrap(head, 14, inner) });
  rows.push({ px: 12, weight: 400, fill: vars['--sub'], gap: 16, lines: wrap(st.caption, 12, inner) });
  const flow = flowOf(data, i);
  if (flow) rows.push({ px: 12, weight: 700, fill: vars['--mute'], gap: 16, lines: wrap('Flow: ' + flow, 12, inner) });
  let y = y0 + pad, out = '';
  for (const r of rows) for (const l of r.lines) {
    y += r.gap;
    out += `<text x="${pad}" y="${rnd(y - 4)}" font-family="${FONT}" font-size="${r.px}" font-weight="${r.weight}" fill="${r.fill}">${esc(l)}</text>`;
    r.last = y;
  }
  return { markup: out, height: Math.ceil(y - y0 + pad - 2) };
}

// A still of step `i` (0-based): the picture exactly as renderStep draws it, plus the band, in one viewBox.
function still(data, i, theme, icons) {
  const svg = renderStep(data, i + 1, icons, theme), vars = data.vars[theme];
  const [x, y, w, h] = data.view, b = band(data, i, w, vars, 0);
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" role="img">`;
  const body = svg.slice(open.length, svg.lastIndexOf('</svg>'));
  return { w, h: h + b.height, x, y, body, band: b, bandMarkup: `<rect x="${x}" y="${y + h}" width="${w}" height="${b.height}" fill="${vars['--bg']}"/><g transform="translate(${x} ${y + h})">${b.markup}</g>`, h0: h, title: `${data.title}` };
}

export function renderStill(data, theme = 'light', icons = symbols(), step = data.steps.length - 1) {
  const s = still(data, step, theme, icons);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.x} ${s.y} ${s.w} ${s.h}" width="${s.w}" height="${s.h}" role="img">${s.body}${s.bandMarkup}</svg>\n`;
}

// ---- animated ----------------------------------------------------------------------------------------------------
// A packet is its shape, with the traffic kind's icon drawn over it as the page does (same size, the page's ink colour).
const packetShape = (t, ink) => {
  const r = 6.5, fill = t.filled ? t.color : 'var(--bg)', a = `fill="${fill}" stroke="${t.color}" stroke-width="2"`;
  const body = t.shape === 'circle' ? `<circle ${a} r="${r}"/>`
    : t.shape === 'square' ? `<rect ${a} x="${-1.4 * r}" y="${-1.4 * r}" width="${2.8 * r}" height="${2.8 * r}" rx="3"/>`
    : t.shape === 'diamond' ? `<path ${a} d="M0 ${-1.5 * r}L${1.5 * r} 0 0 ${1.5 * r} ${-1.5 * r} 0Z"/>`
    : `<path ${a} d="M0 ${-1.5 * r}L${1.4 * r} ${1.1 * r}H${-1.4 * r}Z"/>`;
  return body + (t.icon ? `<use href="#i-${esc(t.icon)}" x="${-r}" y="${-r}" width="${2 * r}" height="${2 * r}" color="${ink}"/>` : '');
};
const roundedPath = (pts, r = 8) => {
  let d = 'M' + pts[0].join(' ');
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, q, s] = [pts[i - 1], pts[i], pts[i + 1]];
    const l1 = Math.hypot(q[0] - p[0], q[1] - p[1]), l2 = Math.hypot(s[0] - q[0], s[1] - q[1]), k = Math.min(r, l1 / 2, l2 / 2);
    d += ` L${rnd(q[0] - (q[0] - p[0]) / l1 * k)} ${rnd(q[1] - (q[1] - p[1]) / l1 * k)} Q${q[0]} ${q[1]} ${rnd(q[0] + (s[0] - q[0]) / l2 * k)} ${rnd(q[1] + (s[1] - q[1]) / l2 * k)}`;
  }
  return d + ' L' + pts[pts.length - 1].join(' ');
};

// The loop of the steps in [a0, a1): the whole diagram by default, or one story's steps with stories (TASK-182.4).
export function renderAnimated(data, theme = 'light', icons = symbols(), [a0, a1] = [0, data.steps.length]) {
  const N = a1 - a0, story = storyOf(data, a0), stills = Array.from({ length: N }, (_, i) => still(data, a0 + i, theme, icons));
  const [x, y, w, h0] = data.view, vars = data.vars[theme];
  const bandH = Math.max(...stills.map((s) => s.band.height)), H = h0 + bandH;
  const lines = Array.from({ length: N }, (_, i) => stepTimeline(data, a0 + i));
  const start = lines.reduce((a, l, i) => (a.push(i ? a[i - 1] + lines[i - 1].total : 0), a), []);
  const TOTAL = start[N - 1] + lines[N - 1].total, pct = (t) => rnd(t / TOTAL * 100);
  const FADE = .3, css = [], parts = [];
  const anim = (name) => `animation:${name} ${rnd(TOTAL)}s linear infinite`;

  // defs: every marker and icon any step uses, once.
  const defs = new Map();
  for (const s of stills) for (const m of s.body.matchAll(/<(marker|symbol) id="([^"]+)"[\s\S]*?<\/\1>/g)) defs.set(m[2], m[0]);
  // Packet icons are drawn on every packet of their kind, so their symbols are defined here whether or not a card shows them.
  for (const t of Object.values(data.traffic)) if (t.icon && icons[`i-${t.icon}`]) defs.set(`i-${t.icon}`, icons[`i-${t.icon}`]);
  // The first step's picture is the base layer; each later step fades in over it (every frame paints its own background).
  const frame = (s) => s.body.slice(s.body.indexOf('</defs>') + 7).replace(/<title>[\s\S]*?<\/title>|<desc>[\s\S]*?<\/desc>/g, '');
  stills.forEach((s, i) => {
    const content = frame(s).replace(/<rect x="[^"]*" y="[^"]*" width="[^"]*" height="[^"]*" fill="[^"]*"\/>/, (m) => m) // keep the picture's own background
      + `<rect x="${x}" y="${y + h0}" width="${w}" height="${bandH}" fill="${vars['--bg']}"/><g transform="translate(${x} ${y + h0})">${s.band.markup}</g>`;
    if (i === 0) { parts.push(`<g class="fr" data-step="1">${content}</g>`); return; }
    const a = pct(start[i]), b = pct(start[i] + FADE);
    css.push(`@keyframes f${i}{0%{opacity:0}${a}%{opacity:0}${b}%{opacity:1}100%{opacity:1}}.f${i}{${anim('f' + i)}}`);
    parts.push(`<g class="fr f${i}" data-step="${i + 1}">${content}</g>`);
  });

  // packets and chips, laid over the frames on the step's own clock
  const nodes = new Map(data.nodes.map((n) => [n.id, n])), edges = new Map(data.edges.map((e) => [e.id, e]));
  const over = [];
  let pk = 0, ck = 0;
  lines.forEach((tl, i) => {
    // A closed box hides its cards, chips and wires: a hidden packet is not drawn, and a cut wire carries its packet on the part drawn.
    const closed = shownFolds(data.groups || [], a0 + i + 1, new Set((data.groups || []).filter((g) => (g.closed || []).includes(a0 + i + 1)).map((g) => g.id))), hid = hiddenIds(data.groups || [], closed), drawn = drawnPaths(data.groups || [], closed, data.edges);
    for (const hop of tl.hops) {
      const base = drawn.get(hop.edge); if (!base) continue;
      const ed = edges.get(hop.edge), pts = hop.dir === 1 ? base : [...base].reverse(), traffic = data.traffic[hop.kind];
      const t0 = start[i] + hop.start, t1 = t0 + hop.dur, top = hop.optional ? .6 : 1, name = `p${pk++}`;
      const end = hop.fizzle ? 72 : 100;
      const a = pct(t0), a2 = pct(t0 + .04), b = pct(t1), b2 = pct(t1 + .06);
      css.push(`@keyframes ${name}{0%,${a}%{opacity:0;offset-distance:0%}${a2}%{opacity:${top};offset-distance:0%}${b}%{opacity:${top};offset-distance:${end}%}${b2}%,100%{opacity:0;offset-distance:${end}%}}`);
      css.push(`.${name}{offset-path:path("${roundedPath(pts)}");${anim(name)}}`);
      over.push(`<g class="pk ${name}">${packetShape(traffic, vars['--ink'])}</g>`);
    }
    // chips: first free row per node, like the page
    const rows = new Map();
    for (const c of [...tl.chips].sort((a, b) => a.at - b.at)) {
      const n = nodes.get(c.node), cw = data.chipW[c.text];
      if (!rows.has(c.node)) rows.set(c.node, []);
      const ends = rows.get(c.node);
      let slot = ends.findIndex((e) => e <= c.at); if (slot < 0) slot = ends.length;
      ends[slot] = c.at + c.dur;
      if (hid.nodes.has(c.node)) continue; // the slot is still taken, as on the page, so the visible chips keep their rows
      const cx = Math.max(x + 4, Math.min(x + w - cw - 4, n.x + n.w / 2 - cw / 2)), cy = n.y + n.h + 2 + slot * 21, name = `c${ck++}`;
      const t0 = start[i] + c.at, t1 = t0 + c.dur;
      css.push(`@keyframes ${name}{0%,${pct(t0)}%{opacity:0}${pct(t0 + .15)}%,${pct(t1 - .15)}%{opacity:1}${pct(t1)}%,100%{opacity:0}}.${name}{${anim(name)}}`);
      over.push(`<g class="chip t-${esc(c.tone)} ${name}" transform="translate(${rnd(cx)} ${rnd(cy)})"><rect width="${cw}" height="19" rx="9"/><text x="${cw / 2}" y="13.5" font-family="${FONT}">${esc(c.text)}</text></g>`);
    }
  });

  const chipCss = read('style.css').split('\n').filter((l) => /^\.chip/.test(l)).join('\n');
  const stat = `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}\n.pk,.chip{opacity:0}.pk{offset-rotate:0deg}\n${chipCss}`;
  // A viewer that ignores CSS animation, or a reader who asked for less motion, gets the finished still: later frames
  // stack on top of earlier ones at full opacity, and packets and chips stay hidden.
  const reduce = `@media (prefers-reduced-motion:reduce){.fr,.pk,.chip{animation:none!important}}`;
  const title = [data.title, ...(story ? [story.title] : []), 'animated'].join(' – ');
  const desc = data.steps.slice(a0, a1).map((s, i) => `${i + 1}. ${s.title}: ${s.caption}`).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${H}" width="${w}" height="${H}" role="img"><title>${esc(title)}</title><desc>${esc(desc)}</desc>`
    + `<defs>${[...defs.values()].join('')}<style>${stat}\n${css.join('\n')}\n${reduce}</style></defs>`
    + parts.join('') + `<g class="over">${over.join('')}</g></svg>\n`;
}

// ---- markdown summary --------------------------------------------------------------------------------------------
const md = (s) => String(s).replace(/([\\`*_{}\[\]<>#|])/g, '\\$1');
// The text list of the steps in [a0, a1), numbered from 1 (with stories, TASK-182.4, the title names the story).
export function renderSummary(data, files, [a0, a1] = [0, data.steps.length]) {
  const story = storyOf(data, a0), title = [data.title, story?.title].filter(Boolean).join(' – ');
  const out = [`# ${md(title)}`, '', `![${md(title)}](${files.still})`, ''];
  if (files.animated) out.push(`Animated: [${files.animated}](${files.animated}) (plays as an image; reduced motion shows the still).`, '');
  const n = a1 - a0;
  out.push(`The story takes ${n} step${n > 1 ? 's' : ''}:`, '');
  for (let i = a0; i < a1; i++) {
    const s = data.steps[i], flow = flowOf(data, i);
    out.push(`${i - a0 + 1}. **${md(s.title)}** – ${md(s.caption)}${flow ? ` Flow: ${md(flow)}.` : ''}`);
  }
  return out.join('\n') + '\n';
}

// The document profile of one story (TASK-182.4): the first story when `story` is left out, the one it names otherwise. A
// diagram with stories given --story writes into a folder of that story's id, so two stories never overwrite each other; without
// --story the files of today go into outDir. Returns the files written.
export function exportDocument(specPath, outDir, { theme = 'light', animated = false, story = null } = {}) {
  const data = bakeSpec(specPath), icons = symbols();
  const k = Array.isArray(data.stories) ? (story === null ? 0 : storyIndex(data, story)) : null;
  if (k === null && story !== null) throw new Error('export: --story needs a diagram with stories; this one has steps. Fix: drop --story');
  const range = k === null ? [0, data.steps.length] : [data.stories[k].start, data.stories[k].start + data.stories[k].count];
  const dest = k !== null && story !== null ? join(outDir, data.stories[k].id) : outDir;
  mkdirSync(dest, { recursive: true });
  const files = { still: 'diagram.svg', ...(animated ? { animated: 'diagram-animated.svg' } : {}) };
  writeFileSync(join(dest, files.still), renderStill(data, theme, icons, range[1] - 1));
  if (animated) writeFileSync(join(dest, files.animated), renderAnimated(data, theme, icons, range));
  writeFileSync(join(dest, 'summary.md'), renderSummary(data, files, range));
  return [...Object.values(files), 'summary.md'].map((f) => join(dest, f));
}
