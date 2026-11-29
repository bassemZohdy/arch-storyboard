// Static export: one standalone SVG per step, drawn from the geometry the build baked into the page.
// Usage: node scripts/export.mjs spec.json out-dir   -> out-dir/step-1.svg ... step-N.svg
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(dir, f), 'utf8');
const rnd = (v) => Math.round(v * 10) / 10;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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

// Same state rules as scripts/runtime.js: a step is 1-based here.
const stateOf = (o, step) => (o.ghost || []).includes(step) ? 'ghost' : step >= (o.from || 1) ? 'on' : 'off';
const badgeOf = (data, n, step) => n.newAt === step ? 'new' : stateOf(n, step) === 'ghost' ? 'ghost'
  : data.steps[step - 1]?.badges?.[n.id] || n.badges[step]
  || data.badgeRules.find((r) => step >= r.from && r.kinds.includes(n.kind))?.badge || '';
const rounded = (pts, r = 8) => {
  let d = 'M' + pts[0].join(' ');
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, q, s] = [pts[i - 1], pts[i], pts[i + 1]];
    const l1 = Math.hypot(q[0] - p[0], q[1] - p[1]), l2 = Math.hypot(s[0] - q[0], s[1] - q[1]), k = Math.min(r, l1 / 2, l2 / 2);
    d += ` L${rnd(q[0] - (q[0] - p[0]) / l1 * k)} ${rnd(q[1] - (q[1] - p[1]) / l1 * k)} Q${q[0]} ${q[1]} ${rnd(q[0] + (s[0] - q[0]) / l2 * k)} ${rnd(q[1] + (s[1] - q[1]) / l2 * k)}`;
  }
  return d + ' L' + pts[pts.length - 1].join(' ');
};

const symbols = () => Object.fromEntries([...read('../assets/icons.txt').matchAll(/<symbol id="([^"]+)"[\s\S]*?<\/symbol>/g)].map((m) => [m[1], m[0]]));
// The page's own rules for what a step shows; motion-only rules (trail, packets, chips) are left out.
const pageCss = () => read('style.css').split('\n').filter((l) => /^(text\{|\.group|\.node|\.edge)|\.bdg/.test(l)).join('\n');

// Text must not depend on the page's CSS (slides and document tools often ignore <style>), so each
// <text> carries its own presentation attributes. Badge text colours are read from the page's rules.
const FONT = 'Arial,Helvetica,sans-serif';
const badgeFill = (badge, fallback) => (pageCss().match(new RegExp(String.raw`\.bdg\.${badge} text\{fill:(#[0-9a-fA-F]{3,8})\}`)) || [])[1] || fallback;
const text = (a, content) => `<text${Object.entries({ ...a, 'font-family': FONT }).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${esc(content)}</text>`;

export function renderStep(data, step, icons = symbols()) {
  const [x, y, w, h] = data.view, t = data.theme;
  const used = new Set();
  const useIcon = (name, attrs) => { if (!name || !icons[`i-${name}`]) return ''; used.add(`i-${name}`); return `<use href="#i-${esc(name)}" ${attrs}/>`; };
  const nodes = new Map(data.nodes.map((n) => [n.id, n]));
  const edgeState = (ed) => {
    const s = [stateOf(ed, step), stateOf(nodes.get(ed.a), step), stateOf(nodes.get(ed.b), step)];
    return s.includes('off') ? 'off' : s.includes('ghost') ? 'ghost' : 'on';
  };

  const groups = data.groups.filter((g) => step >= (g.from || 1)).map((g) => {
    let tx = g.x + 12, icon = '';
    if (g.icon) { icon = useIcon(g.icon, `x="${tx}" y="${rnd(g.y + 5)}" width="15" height="15"`); tx += 20; }
    return `<g class="group" data-group="${esc(g.id)}" data-state="on"><rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="13"/>${icon}${text({ x: tx, y: rnd(g.spanLayers ? g.y + 18 : g.y + g.h - 6), 'font-size': 12, 'font-weight': 700, 'letter-spacing': 0.72, fill: t.muted }, g.title.toUpperCase())}</g>`;
  });
  const edges = data.edges.map((ed) => [ed, edgeState(ed)]).filter(([, s]) => s !== 'off').map(([ed, s]) => {
    const k = data.edgeKinds[ed.kind], dash = k.dash ? ` stroke-dasharray="${esc(k.dash)}"` : '';
    return `<g class="edge" data-id="${esc(ed.id)}" data-kind="${esc(ed.kind)}" data-state="${s}"><path d="${rounded(ed.pts)}" stroke="${k.color}" stroke-width="${k.width || 2}"${dash} marker-end="url(#m-${esc(ed.kind)})"/></g>`;
  });
  const shown = data.nodes.filter((n) => stateOf(n, step) !== 'off');
  const nodeSvg = shown.map((n) => {
    const badge = badgeOf(data, n, step);
    const icon = n.icon ? useIcon(n.icon, `x="11" y="${rnd(n.h / 2 - 9)}" width="18" height="18"`) : '';
    const lines = n.lines.map((l) => text({ class: l.cls, x: l.x, y: l.y, ...(l.cls === 't' ? { 'font-size': 13, 'font-weight': 700, fill: t.ink } : { 'font-size': 12, fill: t.muted }) }, l.text)).join('');
    return `<g class="node${badge === 'changed' ? ' changed' : ''}" data-id="${esc(n.id)}" data-state="${stateOf(n, step)}" transform="translate(${n.x} ${n.y})" style="--c:${n.color}">`
      + `<rect class="card" width="${n.w}" height="${n.h}" rx="8"/><rect class="bar" x="0" y="8" width="4" height="${rnd(n.h - 16)}" rx="2"/>${icon}${lines}</g>`;
  });
  const badges = shown.map((n) => [n, badgeOf(data, n, step)]).filter(([, b]) => b).map(([n, b]) => {
    const bw = data.badgeW[b];
    return `<g class="bdg ${b}" data-node="${esc(n.id)}" transform="translate(${rnd(n.x + n.w - bw - 6)} ${n.y})"><rect width="${bw}" height="16" rx="8" y="-12"/>${text({ x: rnd(bw / 2), y: 0, 'font-size': 12, 'font-weight': 700, 'text-anchor': 'middle', fill: badgeFill(b, t.ink) }, data.badgeLabels[b])}</g>`;
  });
  const markers = Object.entries(data.edgeKinds).map(([k, v]) =>
    `<marker id="m-${esc(k)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 1l9 4-9 4z" fill="${v.color}"/></marker>`).join('');
  const st = data.steps[step - 1] || {};
  const title = [data.title, st.title].filter(Boolean).join(' - ');
  const css = `:root{--bg:${t.bg};--panel:${t.panel};--card:${t.card};--ink:${t.ink};--mute:${t.muted}}\nsvg text{font-family:Arial,Helvetica,sans-serif}\n${pageCss()}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" role="img">`
    + `<title>${esc(title)}</title>${st.caption ? `<desc>${esc(st.caption)}</desc>` : ''}`
    + `<defs>${markers}${[...used].map((id) => icons[id]).join('')}<style>${css}</style></defs>`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${t.bg}"/>`
    + `<g id="L-groups">${groups.join('')}</g><g id="L-edges">${edges.join('')}</g><g id="L-nodes">${nodeSvg.join('')}</g><g id="L-badges">${badges.join('')}</g></svg>\n`;
}

export function exportSteps(specPath, outDir) {
  const tmp = mkdtempSync(join(tmpdir(), 'arch-storyboard-export-'));
  try {
    const built = spawnSync(process.execPath, [join(dir, 'build.mjs'), specPath, tmp], { encoding: 'utf8' });
    if (built.status !== 0) { process.stderr.write(built.stderr); process.exit(built.status || 1); }
    const data = bakedData(readFileSync(join(tmp, 'index.html'), 'utf8'));
    const icons = symbols();
    mkdirSync(outDir, { recursive: true });
    const files = data.steps.map((_, i) => {
      const file = join(outDir, `step-${i + 1}.svg`);
      writeFileSync(file, renderStep(data, i + 1, icons));
      return file;
    });
    return files;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

import { pathToFileURL } from 'node:url';
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [spec, out] = process.argv.slice(2);
  if (!spec || !out) { process.stderr.write('Usage: node scripts/export.mjs <spec.json> <out-dir>\n'); process.exit(2); }
  const files = exportSteps(spec, out);
  console.log(`${spec} -> ${files.length} SVGs in ${out}`);
}
