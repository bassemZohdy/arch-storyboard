// FEAT-037: assets/spec.schema.json lists the fields the validator accepts; every example follows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(readFileSync(join(root, 'assets/spec.schema.json'), 'utf8'));
const specs = readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory())
  .map((d) => [d.name, JSON.parse(readFileSync(join(root, 'examples', d.name, 'spec.json'), 'utf8'))]);
const known = (props, obj, where) => { for (const k of Object.keys(obj)) assert.ok(k in props, `${where}: "${k}" is not in the schema`); };
const required = (req, obj, where) => { for (const k of req) assert.ok(k in obj, `${where}: missing required "${k}"`); };

for (const [name, s] of specs) test(`example ${name} follows the schema's fields`, () => {
  required(schema.required, s, name); known(schema.properties, s, name);
  const item = (key) => schema.properties[key].items;
  for (const key of ['nodes', 'links', 'steps']) (s[key] || []).forEach((o, i) => {
    known(item(key).properties, o, `${name} ${key}[${i}]`);
    if (!(key === 'nodes' && ['sequence', 'timeline', 'entity', 'class', 'swimlane', 'deployment', 'tree'].includes(s.diagram))) required(item(key).required, o, `${name} ${key}[${i}]`);
  });
});
test('the schema is shipped and the source field is described', () => {
  assert.ok(schema.properties.nodes.items.properties.source);
  assert.ok(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).files.includes('assets'));
});
