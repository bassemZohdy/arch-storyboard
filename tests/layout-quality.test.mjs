// FEAT-029: layout quality counts are reported, and an example may not get worse than the value recorded in its verify.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layoutQuality } from '../scripts/quality.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const buildQuality = (specFile) => {
  const out = mkdtempSync(join(tmpdir(), 'asb-q-'));
  const stdout = execFileSync('node', [join(root, 'scripts/build.mjs'), specFile, out], { encoding: 'utf8' });
  return { layout: JSON.parse(readFileSync(join(out, 'verify.json'), 'utf8')).layout, stdout };
};

for (const name of readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  test(`example ${name} does not exceed its recorded layout counts`, () => {
    const { layout, stdout } = buildQuality(join(root, 'examples', name, 'spec.json'));
    assert.match(stdout, /crossings/);
    const recorded = JSON.parse(readFileSync(join(root, 'examples', name, 'verify.json'), 'utf8')).layout;
    assert.ok(recorded, 'verify.json has no layout counts; rebuild the example');
    assert.ok(layout.crossings <= recorded.crossings, `crossings rose from ${recorded.crossings} to ${layout.crossings}`);
  });
}

test('two deliberately crossed links report more crossings than the same links uncrossed', () => {
  const q = (pts2) => layoutQuality({ edges: [{ id: 'x', a: 'a', b: 'b', pts: [[0, 0], [100, 0]] }, { id: 'y', a: 'c', b: 'd', pts: pts2 }],
    nodeGroup: {}, groups: {} }).crossings;
  assert.ok(q([[50, -20], [50, 20]]) > q([[50, 10], [50, 20]]));
});

test('a link running against the flow direction is counted', () => {
  const r = layoutQuality({ edges: [{ id: 'x', a: 'a', b: 'b', pts: [[100, 0], [0, 0]] }], nodeGroup: {}, groups: {} });
  assert.equal(r.againstFlow, 1);
});
