// FEAT-037: assets/spec.schema.json lists the fields the validator accepts; every example follows it.
import test from 'node:test';
import Ajv from 'ajv';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(readFileSync(join(root, 'assets/spec.schema.json'), 'utf8'));
const conforms = new Ajv({ allErrors: true }).compile(schema);
const specs = readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory())
  .map((d) => [d.name, JSON.parse(readFileSync(join(root, 'examples', d.name, 'spec.json'), 'utf8'))]);
const known = (props, obj, where) => { for (const k of Object.keys(obj)) assert.ok(k in props, `${where}: "${k}" is not in the schema`); };
const required = (req, obj, where) => { for (const k of req) assert.ok(k in obj, `${where}: missing required "${k}"`); };

for (const [name, s] of specs) test(`example ${name} follows the schema's fields`, () => {
  assert.ok(conforms(s), JSON.stringify(conforms.errors));
  required(schema.required, s, name); known(schema.properties, s, name);
  const item = (key) => schema.properties[key].items;
  for (const key of ['nodes', 'links', 'steps']) (s[key] || []).forEach((o, i) => {
    known(item(key).properties, o, `${name} ${key}[${i}]`);
    required(item(key).required, o, `${name} ${key}[${i}]`);
  });
});
test('the schema is shipped and the source field is described', () => {
  assert.ok(schema.properties.nodes.items.properties.source);
  assert.ok(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).files.includes('assets'));
});

test('schema keeps the layered requirements that remain, and supports derived sizes, links and sectioned cards', () => {
  const copy = (prefix) => structuredClone(specs.find(([name]) => name.startsWith(prefix))[1]);
  const a = copy('01-');
  delete a.nodes[0].size;
  assert.equal(conforms(a), false);
  a.nodes[0].sections = [{ lines: ['Details'] }];
  assert.equal(conforms(a), true);
  delete a.nodes[0].layer; // TASK-186.1: a layered diagram with steps may leave the layer out, the build places the card
  assert.equal(conforms(a), true);
  a.nodes[0].layer = -1;
  assert.equal(conforms(a), false, 'a layer that is written must be 0 or more');
  const b = copy('10-');
  b.links = [];
  assert.equal(conforms(b), true);
  delete b.nodes[0].row;
  assert.equal(conforms(b), false);
  const c = copy('08-');
  c.steps[0].journeys[0].roundTrip = 'false';
  assert.equal(conforms(c), false);
});
