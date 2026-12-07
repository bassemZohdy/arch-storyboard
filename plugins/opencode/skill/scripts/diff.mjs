// `arch-storyboard diff <old.json> <new.json>`: what changed between two specs, by node and link id. Exit 0 when the
// two describe the same parts, 1 when they differ. Useful for a current-to-target story: the new spec's NEW parts.
import { readFileSync } from 'node:fs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function diffSpecs(a, b) {
  const out = [];
  for (const [key, noun] of [['nodes', 'node'], ['links', 'link']]) {
    const from = Object.fromEntries((a[key] || []).map((x) => [x.id, x])), to = Object.fromEntries((b[key] || []).map((x) => [x.id, x]));
    for (const id of Object.keys(to)) if (!(id in from)) out.push(`+ ${noun} ${id}${to[id].title ? ` (${to[id].title})` : ` (${to[id].from} -> ${to[id].to})`}`);
    for (const id of Object.keys(from)) if (!(id in to)) out.push(`- ${noun} ${id}`);
    for (const id of Object.keys(to)) if (id in from && !same(from[id], to[id])) {
      const fields = [...new Set([...Object.keys(from[id]), ...Object.keys(to[id])])].filter((k) => !same(from[id][k], to[id][k]));
      out.push(`~ ${noun} ${id}: ${fields.join(', ')}`);
    }
  }
  if (a.steps?.length !== b.steps?.length) out.push(`~ steps: ${a.steps?.length} -> ${b.steps?.length}`);
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [x, y] = process.argv.slice(2);
  if (!x || !y) { console.error('Usage: arch-storyboard diff <old.json> <new.json>'); process.exit(2); }
  let lines;
  try { lines = diffSpecs(JSON.parse(readFileSync(x, 'utf8')), JSON.parse(readFileSync(y, 'utf8'))); } catch (e) { console.error(`${e.message}. Fix: pass two valid spec files`); process.exit(2); }
  console.log(lines.length ? lines.join('\n') : 'No difference in nodes, links or step count.');
  process.exit(lines.length ? 1 : 0);
}
