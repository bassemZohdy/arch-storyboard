// Layered specs that name no ports get one port per link end (autoPorts), and the untangle pass runs on any
// spec whose links all end at a port — layered included, not only the wired types.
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

test('a port-free layered spec gets one port per link end and lays out without crossings', async () => {
  const s = portFree(load('01-monolith-to-services'));
  const geo = await layout(s);
  assert.ok(s.links.every((l) => l.from.includes('.') && l.to.includes('.')), 'links are port-qualified after layout');
  const touched = new Set(s.links.flatMap((l) => [l.from.split('.')[0], l.to.split('.')[0]]));
  for (const n of s.nodes) if (touched.has(n.id)) assert.ok(n.ports.length, `node ${n.id} got ports`);
  const edges = s.links.map((l) => ({ id: l.id, a: l.from.split('.')[0], b: l.to.split('.')[0], pts: geo.edges[l.id] }));
  const q = layoutQuality({ edges, nodeGroup: {}, groups: {}, direction: s.direction, flow: true });
  assert.equal(q.crossings, 0);
  assert.ok(s.links.every((l) => geo.edges[l.id]?.length > 1), 'geometry exists for every link');
});

test('a DOWN port-free layered spec puts ports on S and N', async () => {
  const s = portFree(load('06-order-state-machine'));
  s.direction = 'DOWN';
  const geo = await layout(s);
  assert.ok(s.nodes.some((n) => n.ports.some((p) => p.startsWith('S:'))), 'a source-side port is S');
  assert.ok(s.nodes.some((n) => n.ports.some((p) => p.startsWith('N:'))), 'a target-side port is N');
  assert.ok(s.links.every((l) => geo.edges[l.id]?.length > 1), 'geometry exists for every link');
});

test('a spec with hand-authored ports is left exactly as written', async () => {
  const s = load('01-monolith-to-services');
  const before = s.links.map((l) => `${l.from}>${l.to}`).join('|');
  const portsBefore = s.nodes.map((n) => n.ports.join(',')).join('|');
  await layout(s);
  assert.equal(s.links.map((l) => `${l.from}>${l.to}`).join('|'), before);
  assert.equal(s.nodes.map((n) => n.ports.join(',')).join('|'), portsBefore);
});

test('a spec with a spread-aligned node is left exactly as written', async () => {
  const s = portFree(load('01-monolith-to-services'));
  s.nodes[0].spread = true;
  const before = s.links.map((l) => `${l.from}>${l.to}`).join('|');
  await layout(s);
  assert.equal(s.links.map((l) => `${l.from}>${l.to}`).join('|'), before);
});
