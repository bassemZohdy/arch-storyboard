// FEAT-035 init and FEAT-036 validate --strict.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = (...a) => spawnSync(process.execPath, [join(root, 'bin/arch-storyboard.mjs'), ...a], { encoding: 'utf8' });
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-i-'));

for (const t of ['architecture', 'streaming', 'flow', 'state', 'sequence', 'timeline', 'entity', 'class', 'swimlane', 'deployment', 'tree', 'mindmap', 'stories']) {
  test(`init ${t} writes a spec that validates and builds`, () => {
    const dir = tmp(), f = join(dir, 'sub', 'spec.json');
    assert.equal(bin('init', t, f).status, 0);
    assert.equal(bin('validate', f).status, 0);
    assert.equal(bin('build', f, join(dir, 'out')).status, 0);
    assert.ok(existsSync(join(dir, 'out/index.html')));
  });
}
test('init refuses to overwrite and rejects an unknown template', () => {
  const f = join(tmp(), 'spec.json'); writeFileSync(f, '{}');
  assert.notEqual(bin('init', 'flow', f).status, 0);
  assert.equal(readFileSync(f, 'utf8'), '{}');
  assert.notEqual(bin('init', 'gantt', join(tmp(), 'x.json')).status, 0);
});
test('validate --strict fails on a warning and passes a clean spec', () => {
  const s = JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8'));
  const f = join(tmp(), 's.json'); writeFileSync(f, JSON.stringify(s));
  assert.equal(bin('validate', f, '--strict').status, 0);
  s.edgeKinds.extra = { color: '#112233' }; writeFileSync(f, JSON.stringify(s));
  assert.equal(bin('validate', f).status, 0, 'a warning alone passes');
  assert.equal(bin('validate', f, '--strict').status, 1);
  assert.equal(JSON.parse(bin('validate', f, '--strict', '--json').stdout).ok, false);
});

// TASK-180: an output name that starts with "-" is a flag, not a file: usage and exit 2, nothing written.
test('TASK-180 scripts/init.mjs treats a flag as the output name: usage, exit 2, no file', () => {
  const cwd = tmp();
  for (const flag of ['--help', '-h', '--force']) {
    const r = spawnSync(process.execPath, [join(root, 'scripts/init.mjs'), 'c4', flag], { encoding: 'utf8', cwd });
    assert.equal(r.status, 2, flag);
    assert.match(r.stderr, /^Usage: arch-storyboard init </, flag);
    assert.deepEqual(readdirSync(cwd), [], flag);
  }
});
