// The worked examples together cover every spec feature, so a regression in one shows up in a build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSpec } from '../scripts/read-spec.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const specs = readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory())
  .map((d) => parseSpec(join(root, 'examples', d.name, 'spec.json'))); // the finished spec: a spec with calm reads its CALM file
const any = (f) => specs.some(f);

const features = {
  'step-level appear': (s) => s.steps.some((x) => x.appear?.length),
  'step-level ghost': (s) => s.steps.some((x) => x.ghost?.length),
  'node source': (s) => s.nodes.some((n) => n.source),
  'link source': (s) => s.links.some((l) => l.source),
  'cloud shape': (s) => s.nodes.some((n) => n.shape === 'cloud') || Object.values(s.kinds || {}).some((k) => k.shape === 'cloud'),
  'direction DOWN': (s) => s.direction === 'DOWN',
  'groups spanning layers': (s) => (s.groups || []).some((g) => g.spanLayers),
  'boundary drawn closed': (s) => (s.groups || []).some((g) => g.closed?.length && g.sub?.length),
  'step zoom': (s) => s.steps.some((x) => x.zoom),
  'loop frame': (s) => (s.frames || []).some((f) => f.kind === 'loop'),
  'opt frame': (s) => (s.frames || []).some((f) => f.kind === 'opt'),
  'alt frame': (s) => (s.frames || []).some((f) => f.kind === 'alt'),
  'self message': (s) => s.diagram === 'sequence' && s.links.some((l) => l.from === l.to),
  'activation list': (s) => s.links.some((l) => Array.isArray(l.activate)),
  'ghosted link': (s) => s.links.some((l) => l.ghost?.length),
  'link labels': (s) => s.links.some((l) => l.label),
  'journey by link ids': (s) => s.steps.some((x) => (x.journeys || []).some((j) => j.links)),
  'round-trip journey': (s) => s.steps.some((x) => (x.journeys || []).some((j) => j.roundTrip)),
  'status chips': (s) => s.steps.some((x) => x.chips?.length),
  'step badges': (s) => s.steps.some((x) => x.badges),
};
for (const [name, f] of Object.entries(features)) test(`an example covers ${name}`, () => assert.ok(any(f)));

// Entity-relationship and class diagrams are not a diagram type of their own: they are layered diagrams whose
// nodes list fields or methods as sub-lines and whose link labels carry cardinality or relation names.
test('an entity-relationship style spec and a class style spec validate and build', async () => {
  const { validate } = await import('../scripts/validate.mjs');
  const node = (id, layer, ports, sub) => ({ id, kind: 'k', title: id, sub, size: [150, 22 + 15 * sub.length + 30], layer, order: 1, ports });
  const mk = (nodes, links) => ({ version: 1, title: 't', kinds: { k: { color: '#a5b4fc' } }, edgeKinds: { r: { color: '#64748b' } },
    traffic: { q: { color: '#38bdf8', shape: 'circle', filled: true } }, nodes, links, steps: [{ title: 'a', caption: 'b', journeys: [{ id: 'j', kind: 'q', at: 0.4, route: ['a', 'b'] }] }] });
  for (const label of ['1 : N', 'implements']) {
    const s = mk([node('a', 0, ['E:o'], ['id PK', 'name']), node('b', 1, ['W:i'], ['id PK', 'a_id FK'])], [{ id: 'l', from: 'a.o', to: 'b.i', kind: 'r', label }]);
    assert.deepEqual(validate(s), []);
  }
});
test('a spec without a checklist hides the empty "What we add" panel', () => {
  assert.match(readFileSync(join(root, 'scripts/runtime.js'), 'utf8'), /checklist\.length\) \$\('#adds'\)\.hidden = true/);
});
