// FEAT-030: --json on validate and build gives one verdict with the same path and fix as the text output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const run = (script, args) => spawnSync(process.execPath, [join(root, 'scripts', script), ...args], { encoding: 'utf8' });
const good = join(root, 'examples/01-monolith-to-services/spec.json');
const broken = () => {
  const s = JSON.parse(readFileSync(good, 'utf8')); s.nodes[0].shape = 'hexagon';
  const f = join(mkdtempSync(join(tmpdir(), 'asb-j-')), 'bad.json'); writeFileSync(f, JSON.stringify(s)); return f;
};

test('a broken spec gives the same path and fix as the text output', () => {
  const f = broken(), text = run('validate.mjs', [f]).stderr, v = JSON.parse(run('validate.mjs', [f, '--json']).stdout);
  assert.equal(v.ok, false);
  assert.equal(v.problems.length, 1);
  assert.ok(text.includes(`Invalid spec at ${v.problems[0].path}: ${v.problems[0].problem}. Fix: ${v.problems[0].fix}`));
  assert.equal(v.problems[0].path, '$.nodes[0].shape');
});

test('build --json fails the same way for a broken spec', () => {
  const r = run('build.mjs', [broken(), mkdtempSync(join(tmpdir(), 'asb-j-')), '--json']);
  assert.notEqual(r.status, 0);
  assert.equal(JSON.parse(r.stdout).problems[0].path, '$.nodes[0].shape');
});

test('a passing build gives ok: true with the layout counts', () => {
  const r = run('build.mjs', [good, mkdtempSync(join(tmpdir(), 'asb-j-')), '--json']);
  const v = JSON.parse(r.stdout);
  assert.equal(v.ok, true);
  for (const k of ['crossings', 'againstFlow', 'bends', 'groupPass']) assert.equal(typeof v.layout[k], 'number');
});

test('the critique loop in SKILL.md names the flag', () => {
  assert.match(readFileSync(join(root, 'SKILL.md'), 'utf8'), /Critique loop[\s\S]*--json/);
});
