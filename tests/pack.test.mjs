// FEAT-001.3: the npm package exposes the CLI at version 1.0.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

test('FEAT-001.3 package.json is 1.0.1 with a bin entry', () => {
  assert.equal(pkg.version, '1.0.1');
  assert.deepEqual(pkg.bin, { 'arch-storyboard': 'bin/arch-storyboard.mjs' });
});

test('FEAT-001.3 npm pack lists the bin file and the scripts it runs', () => {
  const r = spawnSync('npm', ['pack', '--dry-run', '--json'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(r.status, 0, r.stderr);
  const parsed = JSON.parse(r.stdout); // npm 12 keys the result by package name, older npm returns an array
  const info = Array.isArray(parsed) ? parsed[0] : Object.values(parsed)[0];
  assert.equal(info.version, '1.0.1');
  const files = info.files.map((f) => f.path);
  for (const want of ['bin/arch-storyboard.mjs', 'scripts/build.mjs', 'scripts/validate.mjs', 'scripts/verify.py']) {
    assert.ok(files.includes(want), `${want} missing from the pack`);
  }
});
