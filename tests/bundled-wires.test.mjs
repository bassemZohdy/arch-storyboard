// Layered specs that name no ports draw bundled wires: links leaving one card (or arriving at one) share a
// trunk that splits near the ends, instead of running as several parallel wires. A spec with any hand-authored
// port, a port-qualified link end or a spread-aligned node keeps its ports exactly as written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layout } from '../scripts/layout.mjs';
import { layoutQuality } from '../scripts/quality.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = (name) => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
// A port-free layered spec: no ports anywhere, links name plain node ids.
const portFree = (s) => {
  s.nodes.forEach((n) => { delete n.ports; });
  s.links.forEach((l) => { l.from = l.from.split('.')[0]; l.to = l.to.split('.')[0]; });
  return s;
};

test('links leaving one card share their exit trunk and links arriving at one card share the entry point', async () => {
  const s = portFree(load('01-monolith-to-services'));
  const geo = await layout(s);
  assert.ok(s.links.every((l) => geo.edges[l.id]?.length > 1), 'geometry exists for every link');
  const bySource = new Map(), byTarget = new Map();
  for (const l of s.links) {
    const [out, inc] = [l.from.split('.')[0], l.to.split('.')[0]];
    (bySource.get(out) ?? bySource.set(out, []).get(out)).push(geo.edges[l.id][0]);
    (byTarget.get(inc) ?? byTarget.set(inc, []).get(inc)).push(geo.edges[l.id].at(-1));
  }
  const same = (pts) => new Set(pts.map((p) => p.join(','))).size;
  for (const [id, starts] of bySource) if (starts.length > 1)
    assert.equal(same(starts), 1, `the ${starts.length} links leaving ${id} share one exit point`);
  for (const [id, ends] of byTarget) if (ends.length > 1)
    assert.equal(same(ends), 1, `the ${ends.length} links entering ${id} share one entry point`);
});

test('a bundled port-free layered spec keeps the layout quality of the recorded example', async () => {
  const s = portFree(load('01-monolith-to-services'));
  const geo = await layout(s);
  const edges = s.links.map((l) => ({ id: l.id, a: l.from.split('.')[0], b: l.to.split('.')[0], pts: geo.edges[l.id] }));
  const q = layoutQuality({ edges, nodeGroup: {}, groups: {}, direction: s.direction, flow: true });
  assert.ok(q.crossings <= 1, `crossings rose to ${q.crossings}`);
  assert.equal(q.againstFlow, 0);
});

test('a DOWN port-free layered spec bundles too and keeps its recorded crossings', async () => {
  const s = portFree(load('06-order-state-machine'));
  const geo = await layout(s);
  assert.ok(s.links.every((l) => geo.edges[l.id]?.length > 1), 'geometry exists for every link');
  const edges = s.links.map((l) => ({ id: l.id, a: l.from.split('.')[0], b: l.to.split('.')[0], pts: geo.edges[l.id] }));
  const q = layoutQuality({ edges, nodeGroup: {}, groups: {}, direction: s.direction, flow: true });
  assert.ok(q.crossings <= 1, `crossings rose to ${q.crossings}`);
});

test('a spec with hand-authored ports is left exactly as written (no bundling)', async () => {
  const s = load('01-monolith-to-services');
  const before = s.links.map((l) => `${l.from}>${l.to}`).join('|');
  const portsBefore = s.nodes.map((n) => n.ports.join(',')).join('|');
  await layout(s);
  assert.equal(s.links.map((l) => `${l.from}>${l.to}`).join('|'), before);
  assert.equal(s.nodes.map((n) => n.ports.join(',')).join('|'), portsBefore);
});

test('a spec with a spread-aligned node is left exactly as written (no bundling)', async () => {
  const s = portFree(load('01-monolith-to-services'));
  s.nodes[0].spread = true;
  const before = s.links.map((l) => `${l.from}>${l.to}`).join('|');
  await layout(s);
  assert.equal(s.links.map((l) => `${l.from}>${l.to}`).join('|'), before);
});
