// FEAT-001.1 / FEAT-001.2: the arch-storyboard bin dispatcher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(root, 'bin/arch-storyboard.mjs');
const fixtureA = join(root, 'tests/fixture-a/spec.json');
const run = (args, opts = {}) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', ...opts });

test('FEAT-001.1 validate prints OK for fixture A', () => {
  const r = run(['validate', fixtureA]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^OK /);
});

test('FEAT-001.1 build writes out/index.html', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'as-cli-')), 'out');
  const r = run(['build', fixtureA, out]);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(out, 'index.html')), 'index.html missing');
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /<!doctype html>/i);
});

test('FEAT-001.1 a bad spec exits non-zero and names the path', () => {
  const bad = join(mkdtempSync(join(tmpdir(), 'as-cli-')), 'bad.json');
  writeFileSync(bad, '{}');
  const r = run(['validate', bad]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Invalid spec at/);
});

test('FEAT-001.1 an unknown subcommand exits non-zero with usage', () => {
  const r = run(['frobnicate']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Usage: arch-storyboard/);
});

test('FEAT-001.1 validate and build without a spec path exit non-zero', () => {
  for (const cmd of ['validate', 'build']) {
    const r = run([cmd]);
    assert.notEqual(r.status, 0, cmd);
    assert.match(r.stderr, /Usage: arch-storyboard/);
  }
});
