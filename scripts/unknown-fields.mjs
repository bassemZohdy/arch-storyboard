// Unknown fields (TASK-172): a key the spec format does not define has no effect, so validate warns about it and names the
// closest field the schema knows. The schema in assets/spec.schema.json is the one list of names; this module only walks it.
import { readFileSync } from 'node:fs';

// The mark of a spec made from a CALM file (calm.mjs holds the same symbol; it is not imported, since calm.mjs imports this module).
const CALM = Symbol.for('arch-storyboard.calm');

const SCHEMA = JSON.parse(readFileSync(new URL('../assets/spec.schema.json', import.meta.url), 'utf8'));
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Case, underscores and dashes do not make a different field: fromStep, From and from_step are the same name here.
const norm = (k) => k.toLowerCase().replace(/[_-]/g, '');

// Optimal string alignment distance: an insert, delete, replacement or swap of two adjacent letters is one edit.
export function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

// The candidate closest to `name`, or null when none is within a third of the name's length. Ties keep the first candidate.
export function closest(name, candidates) {
  const n = norm(name), limit = Math.max(1, Math.floor(n.length / 3));
  let best = null, bestD = Infinity;
  for (const c of candidates) { const d = distance(n, norm(c)); if (d < bestD) { best = c; bestD = d; } }
  return bestD <= limit ? best : null;
}

// The schema branch that describes this value (legend items are a string or an object).
const branchOf = (schema, value) => (schema.anyOf ? schema.anyOf.find((b) => (b.type === 'object') === isObj(value)) : null) ?? schema;

// An object with `properties` accepts only those keys; `additionalProperties` as a schema describes user-defined names
// (kind names, theme names), so only their values are checked. An object with neither (node.badges) is a free map.
// A "$ref" into this schema (stories reuse the steps' shape) is followed, so the fields of the reused shape are checked too.
const deref = (schema) => (schema?.$ref ? schema.$ref.replace(/^#\//, '').split('/').reduce((o, k) => o[k], SCHEMA) : schema);
function walk(value, ref, path, out) {
  const schema = deref(ref);
  if (Array.isArray(value)) {
    if (schema.items) value.forEach((v, i) => walk(v, branchOf(schema.items, v), `${path}[${i}]`, out));
    return;
  }
  if (!isObj(value)) return;
  const props = schema.properties, extra = isObj(schema.additionalProperties) ? schema.additionalProperties : null;
  for (const key of Object.keys(value)) {
    if (key.startsWith('$')) continue; // $schema, $comment: documentation for the reader, never reported
    if (key === 'hops') continue; // written by validate into a journey (its resolved wires), not by the author
    if (!props) { if (extra) walk(value[key], extra, `${path}.${key}`, out); continue; }
    if (Object.hasOwn(props, key)) { walk(value[key], branchOf(props[key], value[key]), `${path}.${key}`, out); continue; }
    const known = Object.keys(props), near = closest(key, known.filter((k) => !Object.hasOwn(value, k)));
    out.push({ path: `${path}.${key}`, problem: `unknown field "${key}"; it has no effect`,
      fix: near ? renameTo(near) : `delete it; the fields this accepts are ${known.join(', ')}` });
  }
}
const renameTo = (name) => `rename it to "${name}", or delete it`;

// A step's moment is laid over by a second file over a CALM timeline (TASK-197.3); in any other spec it has no effect, so it is warned about.
function momentWarnings(spec) {
  if (spec[CALM]?.timeline) return [];
  const steps = [...(Array.isArray(spec.steps) ? spec.steps.map((st, i) => [`$.steps[${i}]`, st]) : []),
    ...(Array.isArray(spec.stories) ? spec.stories.flatMap((s, i) => (Array.isArray(s?.steps) ? s.steps.map((st, j) => [`$.stories[${i}].steps[${j}]`, st]) : [])) : [])];
  return steps.filter(([, st]) => isObj(st) && Object.hasOwn(st, 'moment'))
    .map(([p]) => ({ path: `${p}.moment`, problem: '"moment" has no effect without a CALM timeline', fix: 'name a CALM timeline in calm of a second file, or delete moment' }));
}

// Returns one warning per key the schema does not define, at the path of the spec that holds it. Run it on the spec as
// the author wrote it, before any type adds generated fields.
export function unknownFields(spec) {
  const out = [];
  walk(spec, SCHEMA, '$', out);
  // flows and parts are fields of a second file beside its CALM file; in a spec without calm they do nothing (TASK-196).
  if (isObj(spec) && !Object.hasOwn(spec, 'calm')) {
    for (const key of ['flows', 'parts']) {
      if (Object.hasOwn(spec, key)) out.push({ path: `$.${key}`, problem: `"${key}" has no effect without calm`, fix: `name the CALM architecture file in calm, or delete ${key}` });
    }
  }
  if (isObj(spec)) out.push(...momentWarnings(spec));
  return out;
}
