// FEAT-031: optional source on nodes and links; validate --root warns, never fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8'));
const setup = (mutate) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-src-')); mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/web.js'), ''); writeFileSync(join(dir, 'src/db.js'), '');
  const s = structuredClone(base);
  s.nodes[0].source = 'src/web.js#L3'; s.nodes[1].source = 'src/db.js';
  mutate?.(s); writeFileSync(join(dir, 'spec.json'), JSON.stringify(s));
  return dir;
};
const run = (dir, ...a) => spawnSync(process.execPath, [join(root, 'scripts/validate.mjs'), join(dir, 'spec.json'), ...a], { encoding: 'utf8' });

test('sources on two nodes pass with --root and no warning', () => {
  const dir = setup(), r = run(dir, '--root', dir);
  assert.doesNotMatch(r.stdout, /Warning/);
  assert.equal(r.status, 0);
});
test('a renamed file warns naming the node and still exits 0', () => {
  const dir = setup(); renameSync(join(dir, 'src/db.js'), join(dir, 'src/data.js'));
  const r = run(dir, '--root', dir);
  assert.equal(r.status, 0);
  assert.match(r.stdout, new RegExp(`Warning at \\$\\.nodes\\[1\\]\\.source: node "${base.nodes[1].id}"`));
});
test('a node from step 2 with a missing path gives no warning', () => {
  const dir = setup((s) => { s.nodes[1].source = 'src/missing.js'; s.nodes[1].from = 2; });
  assert.doesNotMatch(run(dir, '--root', dir).stdout, /Warning/);
});
test('a malformed source fails and a URL is never checked', () => {
  assert.equal(run(setup((s) => { s.nodes[0].source = 'has space'; })).status, 1);
  const dir = setup((s) => { s.nodes[0].source = 'https://example.com/x'; });
  assert.doesNotMatch(run(dir, '--root', dir).stdout, /Warning/);
});
