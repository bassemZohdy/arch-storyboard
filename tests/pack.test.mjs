// FEAT-001.3: the npm package exposes the CLI at the package version.
// TASK-179: neither npm package ships Python bytecode.
// TASK-184: the voice script ships with the package, so an installed copy can build a page with voice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

/** Runs `npm pack --dry-run --json` in `cwd` and returns the packed file paths. */
function packedPaths(cwd) {
  const r = spawnSync('npm', ['pack', '--dry-run', '--json'], { cwd, encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(r.status, 0, r.stderr);
  const parsed = JSON.parse(r.stdout); // npm 12 keys the result by package name, older npm returns an array
  const info = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  return { version: info.version, files: info.files.map((f) => f.path) };
}

test('package.json is 1.6.0 with a bin entry', () => {
  assert.equal(pkg.version, '1.6.0');
  assert.deepEqual(pkg.bin, { 'arch-storyboard': 'bin/arch-storyboard.mjs' });
});

test('FEAT-001.3 npm pack lists the bin file and the scripts it runs', () => {
  const { version, files } = packedPaths(root);
  assert.equal(version, '1.6.0');
  for (const want of ['bin/arch-storyboard.mjs', 'scripts/build.mjs', 'scripts/validate.mjs', 'scripts/verify.py', 'scripts/voice.js', 'scripts/view3d.js', 'scripts/stories-page.js', 'scripts/route.js']) {
    assert.ok(files.includes(want), `${want} missing from the pack`);
  }
});

test('TASK-179 npm pack leaves Python bytecode out of both packages', (t) => {
  const cases = [
    { name: 'arch-storyboard', pkgPath: join(root, 'package.json'), shipped: 'scripts' },
    { name: 'opencode-arch-storyboard', pkgPath: join(root, 'plugins', 'opencode', 'package.json'), shipped: join('skill', 'scripts') },
  ];
  for (const c of cases) {
    const dir = mkdtempSync(join(tmpdir(), 'pack-task179-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    copyFileSync(c.pkgPath, join(dir, 'package.json'));
    const cache = join(dir, c.shipped, '__pycache__');
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(dir, c.shipped, 'a.mjs'), 'export {};\n');
    writeFileSync(join(cache, 'a.cpython-314.pyc'), 'bytecode');
    const { files } = packedPaths(dir);
    const shippedFile = `${c.shipped.split('\\').join('/')}/a.mjs`;
    assert.ok(files.includes(shippedFile), `${c.name}: ${shippedFile} missing from the pack`);
    const bytecode = files.filter((p) => p.includes('__pycache__') || p.endsWith('.pyc'));
    assert.deepEqual(bytecode, [], `${c.name} ships bytecode`);
  }
});
