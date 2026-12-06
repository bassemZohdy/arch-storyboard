// The worked examples together cover every spec feature, so a regression in one shows up in a build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const specs = readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory())
  .map((d) => JSON.parse(readFileSync(join(root, 'examples', d.name, 'spec.json'), 'utf8')));
const any = (f) => specs.some(f);

const features = {
  'step-level appear': (s) => s.steps.some((x) => x.appear?.length),
  'step-level ghost': (s) => s.steps.some((x) => x.ghost?.length),
  'node source': (s) => s.nodes.some((n) => n.source),
  'link source': (s) => s.links.some((l) => l.source),
  'cloud shape': (s) => s.nodes.some((n) => n.shape === 'cloud') || Object.values(s.kinds || {}).some((k) => k.shape === 'cloud'),
  'direction DOWN': (s) => s.direction === 'DOWN',
  'groups spanning layers': (s) => (s.groups || []).some((g) => g.spanLayers),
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
