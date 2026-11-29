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

const pythonHasDeps = () => ['python3', 'python'].some((py) =>
  spawnSync(py, ['-c', 'import PIL, numpy, playwright'], { stdio: 'ignore' }).status === 0);

test('FEAT-001.2 --version prints the package version', () => {
  const r = run(['--version']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
});

test('FEAT-001.2 --help lists validate, build and verify', () => {
  const r = run(['--help']);
  assert.equal(r.status, 0, r.stderr);
  for (const name of ['validate', 'build', 'verify']) assert.match(r.stdout, new RegExp(name));
});

test('FEAT-001.2 verify passes its arguments to scripts/verify.py', { skip: !pythonHasDeps() && 'python deps missing' }, () => {
  const r = run(['verify', '--help']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /--shots/);
});

test('FEAT-001.2 verify without python exits non-zero and says what to install', () => {
  const empty = mkdtempSync(join(tmpdir(), 'as-nopy-'));
  const r = run(['verify', 'spec.json', 'out'], { env: { PATH: empty, Path: empty, SystemRoot: process.env.SystemRoot } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /python3/i);
  assert.match(r.stderr, /Pillow|playwright/i);
});
