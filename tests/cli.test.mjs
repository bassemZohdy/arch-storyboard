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

// CLI input: a UTF-8 byte-order mark reads like any file, a missing or invalid spec names the file and the fix, and an
// expected error prints its message only (no source line, no stack); --json still prints a verdict.
const tmp = (name) => join(mkdtempSync(join(tmpdir(), 'as-cli-')), name);
const stackLine = /\n\s+at /;
test('a UTF-8 byte-order mark is stripped by validate, build, fmt and diff', () => {
  const bom = tmp('bom.json');
  writeFileSync(bom, '\uFEFF' + readFileSync(cityAgent, 'utf8'));
  assert.equal(run(['validate', bom]).status, 0, 'validate');
  assert.equal(run(['build', bom, tmp('out')]).status, 0, 'build');
  const d = run(['diff', bom, cityAgent]);
  assert.doesNotMatch(d.stderr, /Unexpected token/, 'diff');
  assert.ok(d.stdout.length > 0, 'diff prints its result');
  const f = tmp('fmt.json'); writeFileSync(f, '\uFEFF' + readFileSync(cityAgent, 'utf8'));
  assert.equal(run(['fmt', f, '--check']).status, 1, 'a BOM counts as unformatted');
  assert.equal(run(['fmt', f]).status, 0, 'fmt');
  assert.notEqual(readFileSync(f, 'utf8').charCodeAt(0), 0xfeff, 'fmt removes the BOM');
});
test('a missing spec names the file and the fix; validate --json still prints a verdict', () => {
  const missing = tmp('nope.json');
  const r = run(['validate', missing]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Cannot read .*nope\.json.*Fix: /);
  assert.doesNotMatch(r.stderr, stackLine);
  const j = JSON.parse(run(['validate', missing, '--json']).stdout);
  assert.equal(j.ok, false);
  assert.match(j.problems[0].fix, /existing spec/);
});
test('an invalid JSON spec names the file and says to make it valid JSON; build prints no stack', () => {
  const bad = tmp('bad.json'); writeFileSync(bad, '{nope');
  const r = run(['build', bad, tmp('out')]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Invalid JSON in .*bad\.json: .*Fix: make the file valid JSON/);
  assert.doesNotMatch(r.stderr, stackLine);
});
test('build prints only the message of an expected spec error, and a JSON verdict with --json', () => {
  const bad = tmp('empty.json'); writeFileSync(bad, '{}');
  const r = run(['build', bad, tmp('out')]);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^Invalid spec at \$\.version: /);
  assert.equal(r.stderr.trim().split('\n').length, 1, 'one line, no source excerpt');
  assert.doesNotMatch(r.stderr, stackLine);
  const j = JSON.parse(run(['build', bad, tmp('out'), '--json']).stdout);
  assert.equal(j.ok, false);
  assert.equal(j.problems[0].path, '$.version');
});
test('export.mjs passes build errors on without a stack', () => {
  const bad = tmp('empty.json'); writeFileSync(bad, '{}');
  const r = spawnSync(process.execPath, [join(root, 'scripts/export.mjs'), bad, tmp('svg')], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /^Invalid spec at \$\.version/);
  assert.doesNotMatch(r.stderr, stackLine);
});
test('export --profile document --png is refused up front with exit 2, and writes nothing', () => {
  const out = tmp('doc');
  const r = run(['export', cityAgent, out, '--profile', 'document', '--png']);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--png.*--profile document.*Fix: /s);
  assert.equal(existsSync(join(out, 'diagram.svg')), false);
});

// TASK-180: --help or -h anywhere after the command name prints that command's usage, exits 0, runs nothing and writes nothing.
const helpCommands = ['validate', 'init', 'diff', 'fmt', 'types', 'build', 'export'];
for (const name of helpCommands) {
  test(`TASK-180 ${name} --help and -h print its usage on stdout, exit 0, write nothing`, () => {
    const cwd = mkdtempSync(join(tmpdir(), 'as-help-'));
    for (const args of [[name, '--help'], [name, 'x', '-h'], [name, 'x', 'y', '--help']]) {
      const r = run(args, { cwd });
      assert.equal(r.status, 0, `${args.join(' ')}: ${r.stderr}`);
      assert.match(r.stdout, new RegExp(`^Usage: arch-storyboard ${name}( |\\n|$)`), args.join(' '));
      assert.equal(r.stderr, '', args.join(' '));
      assert.deepEqual(readdirSync(cwd), [], `${args.join(' ')} wrote a file`);
    }
  });
}
test('TASK-180 export --png --profile document --help prints export usage and is not refused', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'as-help-'));
  const r = run(['export', cityAgent, 'out', '--png', '--profile', 'document', '--help'], { cwd });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^Usage: arch-storyboard export /);
  assert.equal(r.stderr, '');
  assert.deepEqual(readdirSync(cwd), []);
});
test('TASK-180 init c4 --help and init c4 -h do not write a file named after the flag', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'as-help-'));
  for (const flag of ['--help', '-h']) {
    const r = run(['init', 'c4', flag], { cwd });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^Usage: arch-storyboard init /);
  }
  assert.deepEqual(readdirSync(cwd), []);
});
test('TASK-180 init c4 --force through the CLI exits 2 and writes nothing', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'as-help-'));
  const r = run(['init', 'c4', '--force'], { cwd });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Usage: arch-storyboard init/);
  assert.deepEqual(readdirSync(cwd), []);
});
test('TASK-180 verify -h goes to the script parser like --help', { skip: !pythonHasDeps() && 'python deps missing' }, () => {
  const r = run(['verify', '-h']);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /--shots/);
});
