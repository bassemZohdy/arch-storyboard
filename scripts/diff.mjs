// Compare authored JSON, before type defaults, generated links or layout can change it.
import { parseSpec } from './read-spec.mjs';
import { isDeepStrictEqual as same } from 'node:util';
import { isMain } from './main.mjs';

const fields = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !same(a[k], b[k]));
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function index(items, key) {
  const byId = new Map();
  for (const [i, item] of items.entries()) {
    if (typeof item?.id !== 'string' || !item.id || byId.has(item.id))
      throw new Error(`$.${key}[${i}].id needs a unique non-empty string`);
    byId.set(item.id, item);
  }
  return byId;
}

export function compareSpecs(a, b, { full = false } = {}) {
  for (const spec of [a, b]) {
    if (!object(spec)) throw new Error('Expected a spec object');
    for (const key of ['nodes', 'links', 'steps']) if (Object.hasOwn(spec, key) && !Array.isArray(spec[key]))
      throw new Error(`$.${key} must be an array`);
  }
  const changes = [];
  for (const [key, type] of [['nodes', 'node'], ['links', 'link']]) {
    const from = index(a[key] ?? [], key), to = index(b[key] ?? [], key);
    for (const [id, item] of to) if (!from.has(id)) changes.push({ op: 'add', type, id,
      detail: type === 'node' ? item.title ?? '' : `${item.from} -> ${item.to}` });
    for (const id of from.keys()) if (!to.has(id)) changes.push({ op: 'remove', type, id });
    for (const [id, item] of to) if (from.has(id)) {
      const changed = fields(from.get(id), item);
      if (changed.length) changes.push({ op: 'change', type, id, fields: changed });
    }
    // Sequence messages and participant order are meaningful. Compare only common ids.
    if (full && !same([...from.keys()].filter((id) => to.has(id)), [...to.keys()].filter((id) => from.has(id))))
      changes.push({ op: 'reorder', type });
  }
  const before = a.steps ?? [], after = b.steps ?? [];
  if (before.length !== after.length) changes.push({ op: 'count', type: 'steps', before: before.length, after: after.length });
  if (full) {
    for (let i = 0; i < Math.min(before.length, after.length); i++) {
      if (!object(before[i]) || !object(after[i])) throw new Error(`$.steps[${i}] must be an object`);
      const changed = fields(before[i], after[i]);
      if (changed.length) changes.push({ op: 'change', type: 'step', step: i + 1, fields: changed });
    }
    const changed = fields(a, b).filter((k) => !['nodes', 'links', 'steps'].includes(k) || Object.hasOwn(a, k) !== Object.hasOwn(b, k));
    if (changed.length) changes.push({ op: 'change', type: 'spec', fields: changed });
  }
  return changes;
}

function describe(c) {
  const name = [c.type, c.id ?? c.step].filter((v) => v !== undefined).join(' ');
  switch (c.op) {
    case 'add': return `+ ${name}` + (c.detail ? ` (${c.detail})` : '');
    case 'remove': return `- ${name}`;
    case 'reorder': return `~ ${name} order`;
    case 'count': return `~ steps: ${c.before} -> ${c.after}`;
    case 'change': return `~ ${name}: ${c.fields.join(', ')}`;
  }
}
export const diffSpecs = (a, b, opts) => compareSpecs(a, b, opts).map(describe);

if (isMain(import.meta.url)) {
  const args = process.argv.slice(2), json = args.includes('--json'), full = args.includes('--full');
  const files = args.filter((x) => !x.startsWith('--'));
  try {
    if (files.length !== 2 || args.some((x) => x.startsWith('--') && !['--json', '--full'].includes(x)))
      throw new Error('Usage: arch-storyboard diff <old.json> <new.json> [--full] [--json]');
    const [a, b] = files.map((file) => parseSpec(file));
    const changes = compareSpecs(a, b, { full });
    if (json) console.log(JSON.stringify({ different: changes.length > 0, changes }, null, 2));
    else console.log(changes.length ? changes.map(describe).join('\n') : full ? 'No difference.' : 'No difference in nodes, links or step count.');
    process.exitCode = changes.length ? 1 : 0;
  } catch (e) {
    if (json) console.log(JSON.stringify({ error: e.message }));
    else console.error(e.message.includes('Fix:') ? e.message : `${e.message}. Fix: pass two valid spec files`);
    process.exitCode = 2;
  }
}
