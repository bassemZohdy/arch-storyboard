// TASK-042: the registry is the one place a diagram type is described.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TYPES, NAMES } from '../scripts/types.mjs';
import { validate } from '../scripts/validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
test('the JSON Schema lists exactly the registered types', () => {
  const schema = JSON.parse(readFileSync(join(root, 'assets/spec.schema.json'), 'utf8'));
  assert.deepEqual([...schema.properties.diagram.enum].sort(), [...NAMES].sort());
});
test('every type has a noun and a budget, and every example names a registered type', () => {
  for (const [name, t] of Object.entries(TYPES)) { assert.ok(t.noun, name); assert.ok(t.budget, name); }
  for (const d of readdirSync(join(root, 'examples'))) {
    const s = JSON.parse(readFileSync(join(root, 'examples', d, 'spec.json'), 'utf8'));
    assert.ok(NAMES.includes(s.diagram ?? 'layered'), d);
  }
});
test('the validator rejects a type that is not registered and names the registered ones', () => {
  const s = JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8')); s.diagram = 'gantt';
  assert.throws(() => validate(s), (e) => NAMES.every((n) => e.message.includes(`"${n}"`)));
});
test('scripts outside the registry do not test a diagram type by name', () => {
  for (const f of ['validate.mjs', 'build.mjs', 'quality.mjs']) {
    const src = readFileSync(join(root, 'scripts', f), 'utf8');
    assert.doesNotMatch(src.replace(/\/\/.*$/gm, ''), /diagram\s*===?\s*'(layered|timeline)'/, f);
  }
});
