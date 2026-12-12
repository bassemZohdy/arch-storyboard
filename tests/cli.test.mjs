// FEAT-001.1 / FEAT-001.2: the arch-storyboard bin dispatcher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(root, 'bin/arch-storyboard.mjs');
const cityAgent = join(root, 'examples/04-smart-city-agent/spec.json');
const run = (args, opts = {}) => spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8', ...opts });

test('FEAT-001.1 validate prints OK for the smart city example', () => {
  const r = run(['validate', cityAgent]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^OK /);
});

test('FEAT-001.1 build writes out/index.html', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'as-cli-')), 'out');
  const r = run(['build', cityAgent, out]);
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

// FEAT-004.3: the export subcommand writes one SVG per step, and --png adds PNGs through Python and Chrome.
const buildingAccess = join(root, 'examples/03-building-access-policy/spec.json');
const svgs = (dir) => readdirSync(dir).filter((f) => f.endsWith('.svg')).sort();
const pngs = (dir) => readdirSync(dir).filter((f) => f.endsWith('.png')).sort();

test('FEAT-004.3 --help lists export', () => {
  assert.match(run(['--help']).stdout, /export/);
});

test('FEAT-004.3 export writes one SVG per step', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'as-cli-')), 'svg');
  const r = run(['export', buildingAccess, out]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(svgs(out), ['step-1.svg', 'step-2.svg', 'step-3.svg', 'step-4.svg']);
});

test('FEAT-004.3 export without arguments exits non-zero with usage', () => {
  const r = run(['export']);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Usage: arch-storyboard/);
});

test('FEAT-004.3 export --png without python exits non-zero naming what to install, keeping the SVGs', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'as-cli-')), 'svg');
  const empty = mkdtempSync(join(tmpdir(), 'as-nopy-'));
  const r = run(['export', buildingAccess, out, '--png'], { env: { PATH: empty, Path: empty, SystemRoot: process.env.SystemRoot } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /python3/i);
  assert.match(r.stderr, /playwright/i);
  assert.equal(svgs(out).length, 4, 'the SVGs are written before the PNG step');
});

test('FEAT-004.3 export --png writes one PNG per step', { skip: !pythonHasDeps() && 'python deps missing' }, (t) => {
  const out = join(mkdtempSync(join(tmpdir(), 'as-cli-')), 'svg');
  const r = run(['export', buildingAccess, out, '--png']);
  if (r.status === 3) return t.skip('no Chrome available');
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(pngs(out), ['step-1.png', 'step-2.png', 'step-3.png', 'step-4.png']);
});

test('incomplete or mistyped flags cannot silently bypass validation or select a default build folder', () => {
  for (const args of [['build', cityAgent], ['validate', cityAgent, '--root'], ['validate', cityAgent, '--strcit']]) {
    const r = run([...args, '--json']);
    assert.notEqual(r.status, 0);
    assert.match(JSON.parse(r.stdout).problems[0].problem, /Usage/);
  }
  const missing = run(['diff', '--json']);
  assert.equal(missing.status, 2);
  assert.match(JSON.parse(missing.stdout).error, /Usage/);
});
