// The examples must validate and build, and a link's from_step must hide it until that step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = (name) => {
  const out = mkdtempSync(join(tmpdir(), 'asb-ex-'));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(root, 'examples', name, 'spec.json'), out]);
  return bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
};

for (const name of readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  test(`example ${name} builds`, () => assert.ok(build(name).steps.length >= 2));
}

test('a link with from_step later than both its nodes stays hidden until that step', () => {
  const edge = build('02-batch-to-streaming').edges.find((e) => e.id === 'p_w');
  assert.equal(edge.from, 4);
});
