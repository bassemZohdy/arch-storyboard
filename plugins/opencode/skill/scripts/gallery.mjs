// Builds docs/gallery.html: one offline page that lists every worked example with its title, type and loop time.
// Usage: node scripts/gallery.mjs [examples-dir [out-file]]   (default: examples/ and docs/gallery.html)
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stepTotal } from './stories.mjs';
import { parseSpec } from './read-spec.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2] || join(root, 'examples'), outFile = process.argv[3] || join(root, 'docs', 'gallery.html');
const rel = process.argv[3] || process.argv[2] ? '' : '../examples/';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cards = readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'spec.json'))).map((d) => {
  // The finished spec, as every command reads it: a spec with calm (TASK-186.4) is laid over its CALM file, so its parts and links count.
  const spec = parseSpec(join(dir, d.name, 'spec.json'));
  const vf = join(dir, d.name, 'verify.json'), loop = existsSync(vf) ? JSON.parse(readFileSync(vf, 'utf8')).loop?.sum_1x_s : undefined;
  return { type: spec.diagram ?? 'layered', html: `<a class="c" href="${rel}${esc(d.name)}/index.html"><b>${esc(spec.title)}</b><span>${esc(spec.diagram ?? 'layered')} · ${(spec.nodes || []).length} nodes · ${(spec.links || []).length} links · ${stepTotal(spec)} steps${loop ? ` · ${Math.round(loop)} s loop` : ''}</span><small>${esc(d.name)}</small></a>` };
});
const order = ['layered', 'sequence', 'timeline', 'entity', 'class', 'swimlane', 'deployment', 'tree'];
const sections = [...new Set([...order, ...cards.map((c) => c.type)])].filter((t) => cards.some((c) => c.type === t))
  .map((t) => `<h2>${esc(t)} <small>(${cards.filter((c) => c.type === t).length})</small></h2><div class="g">\n${cards.filter((c) => c.type === t).map((c) => c.html).join('\n')}\n</div>`);
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>arch-storyboard examples</title>
<style>body{font:14px/1.4 system-ui,sans-serif;margin:24px;background:#f3f5f9;color:#0f172a}h1{font-size:20px}h2{font-size:16px;margin:24px 0 10px;text-transform:capitalize}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
.c{display:flex;flex-direction:column;gap:4px;padding:14px;background:#fff;border:1px solid #cbd5e1;border-radius:10px;color:inherit;text-decoration:none}.c:hover{border-color:#0369a1}span{color:#475569}small{color:#64748b}
@media(prefers-color-scheme:dark){body{background:#0b1220;color:#e2e8f0}.c{background:#111a2e;border-color:#334155}span{color:#94a3b8}small{color:#94a3b8}}</style></head>
<body><h1>arch-storyboard examples</h1>
${sections.join('\n')}
</body></html>
`;
writeFileSync(outFile, html);
console.log(`${outFile}: ${cards.length} examples`);
