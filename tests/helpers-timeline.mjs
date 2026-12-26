// Builders for the CALM timeline tests (TASK-197): architectures written in the test, a timeline file and its moments written into a
// folder of their own, and the checks that read a spec. Shared by calm-timeline.test.mjs and calm-timeline-second.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseSpec } from '../scripts/read-spec.mjs';
import { validate } from '../scripts/validate.mjs';

export { test, assert, parseSpec };
export const tmp = () => mkdtempSync(join(tmpdir(), 'asb-timeline-'));

// ---- Architectures written in the test -----------------------------------------------------------------------------------------
export const part = (id, type = 'service', name = id, description = '') => ({ 'unique-id': id, 'node-type': type, name, description });
export const wire = (id, from, to) => ({ 'unique-id': id, 'relationship-type': { connects: { source: { node: from }, destination: { node: to } } } });
export const holds = (id, container, nodes) => ({ 'unique-id': id, 'relationship-type': { 'composed-of': { container, nodes } } });
export const interacts = (id, actor, nodes) => ({ 'unique-id': id, 'relationship-type': { interacts: { actor, nodes } } });
export const arch = (nodes, relationships) => ({ name: 'Version', nodes, relationships, flows: [] });
// The wire between a and b, as the pair of ends of the file (the relationship's id is built from them).
export const link = (a, b) => wire(`r-${a}-${b}`, a, b);
// A version of a timeline: its unique-id, name and (optionally) the architecture written in the test, and its description and date.
export const V = (id, json, extra = {}) => ({ id, name: extra.name ?? id, json, ...extra });

// Writes the timeline and its architectures into a folder; versions: [{ id, name, description?, validFrom?, json?, path? }].
// A version with the same path is the same file twice. Returns the timeline's path.
export function timeline(versions, { current, title, name = 'Timeline', extra = {}, file = 'calm.timeline.json', dir = tmp() } = {}) {
  const files = new Map();
  const moments = versions.map((v, i) => {
    const path = v.path ?? `v${i + 1}.architecture.json`;
    if (v.json && !files.has(path)) { files.set(path, true); writeFileSync(join(dir, path), JSON.stringify(v.json)); }
    return { 'unique-id': v.id, 'node-type': 'moment', name: v.name, ...(v.description !== undefined ? { description: v.description } : {}),
      ...(v.validFrom !== undefined ? { 'valid-from': v.validFrom } : {}), details: { 'detailed-architecture': path } };
  });
  const json = { $schema: 'https://calm.finos.org/release/1.2/meta/calm-timeline.json', name, ...(title ? { title } : {}),
    ...(current !== undefined ? { 'current-moment': current } : {}), moments, ...extra };
  const at = join(dir, file);
  writeFileSync(at, JSON.stringify(json));
  return at;
}
export const load = (versions, opts) => parseSpec(timeline(versions, opts));

// A second file written beside a folder: its json, under the name given (the folder is made when it is not given).
export function second(json, { dir = tmp(), file = 'spec.json' } = {}) {
  writeFileSync(join(dir, file), JSON.stringify(json));
  return join(dir, file);
}

// ---- Checks ------------------------------------------------------------------------------------------------------------------------
// A refusal: the message matches re, and it carries the fix.
export const refused = (fn, re) => assert.throws(fn, (e) => {
  assert.match(e.message, re);
  assert.match(e.message, /\. Fix: /);
  return true;
});
export const warningsOf = (s, re) => validate(s).filter((w) => re.test(w.problem));
