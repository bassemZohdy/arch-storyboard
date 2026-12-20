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

// FEAT-056 / TASK-059: the registry is the one list; docs and the CLI must follow it.
import { ABOUT, TYPES as REG, TEMPLATES as TPL } from '../scripts/types.mjs';
import { spawnSync as run } from 'node:child_process';
import { readFileSync as read } from 'node:fs';
import { join as path } from 'node:path';
const base = path(import.meta.dirname, '..');
test('every registered type is described and the types command names each one', () => {
  for (const t of Object.keys(REG)) assert.ok(ABOUT[t], `ABOUT has ${t}`);
  const out = run(process.execPath, [path(base, 'bin/arch-storyboard.mjs'), 'types'], { encoding: 'utf8' }).stdout;
  for (const t of Object.keys(REG)) assert.ok(out.includes(t === 'layered' ? '(default)' : t), t);
  for (const t of Object.keys(TPL)) assert.ok(out.includes(t), `template ${t}`);
});
test('the README links every template example and the CLI usage lists every template', () => {
  const readme = read(path(base, 'README.md'), 'utf8'), cli = read(path(base, 'bin/arch-storyboard.mjs'), 'utf8');
  for (const [name, dir] of Object.entries(TPL)) { assert.ok(readme.includes(`examples/${dir}`), `README links ${dir}`); assert.ok(cli.includes(name), `usage lists ${name}`); }
});

test('references/types.md is the table the registry generates', async () => {
  const { typesDoc } = await import('../scripts/types-doc.mjs');
  assert.equal(read(path(base, 'references/types.md'), 'utf8').replace(/\r\n/g, '\n'), typesDoc(), 'run: node scripts/types-doc.mjs');
  for (const t of Object.keys(REG)) assert.ok(typesDoc().includes(t === 'layered' ? '(omit)' : `\`${t}\``), t);
});
