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

test('a link label sits beside a short line instead of cutting a stub before the arrowhead', () => {
  const out = mkdtempSync(join(tmpdir(), 'asb-lb-'));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(root, 'examples/05-refund-process-flow/spec.json'), out]);
  const edges = JSON.parse(/const DATA=(.*?);\r?\n/s.exec(readFileSync(join(out, 'index.html'), 'utf8'))[1]).edges.filter((e) => e.label);
  for (const e of edges) {
    if (e.label.beside) continue;
    const segs = e.pts.slice(1).map((q, i) => Math.hypot(q[0] - e.pts[i][0], q[1] - e.pts[i][1]));
    assert.ok(Math.max(...segs) >= e.label.w + 88, `link ${e.id}: an inline label leaves under 44 px of line on a side`);
  }
});

test('every link ends in a straight run at least as long as its arrowhead and its corner (20 px)', () => {
  for (const name of readdirSync(join(root, 'examples'))) {
    const out = mkdtempSync(join(tmpdir(), 'asb-ar-'));
    execFileSync('node', [join(root, 'scripts/build.mjs'), join(root, 'examples', name, 'spec.json'), out]);
    const data = JSON.parse(/const DATA=(.*?);\r?\n/s.exec(readFileSync(join(out, 'index.html'), 'utf8'))[1]), edges = data.edges;
    for (const e of edges) {
      const [s0, s1] = e.pts; // a start marker (UML triangle, diamond) needs the same straight run
      if (e.pts.length > 2 && (data.edgeKinds[e.kind]?.start ?? 'none') !== 'none') assert.ok(Math.hypot(s1[0] - s0[0], s1[1] - s0[1]) >= 20, `${name}: link ${e.id} starts with a ${Math.hypot(s1[0] - s0[0], s1[1] - s0[1])} px segment under its marker`);
      const [p, q] = e.pts.slice(-2);
      if (e.pts.length > 2) assert.ok(Math.hypot(q[0] - p[0], q[1] - p[1]) >= 20, `${name}: link ${e.id} ends in a ${Math.hypot(q[0] - p[0], q[1] - p[1])} px segment`);
    }
  }
});

test('a route has no 1-5 px step left by the layout engine', async () => {
  for (const name of readdirSync(join(root, 'examples'))) {
    const out = mkdtempSync(join(tmpdir(), 'asb-jg-'));
    execFileSync('node', [join(root, 'scripts/build.mjs'), join(root, 'examples', name, 'spec.json'), out]);
    const edges = JSON.parse(/const DATA=(.*?);\r?\n/s.exec(readFileSync(join(out, 'index.html'), 'utf8'))[1]).edges;
    for (const e of edges) e.pts.slice(1, -1).forEach((p, i) => {
      const q = e.pts[i + 2], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      assert.ok(d === 0 || d >= 6 || e.pts.length <= 3, `${name}: link ${e.id} has a ${d} px step`);
    });
  }
});

// TASK-139: a route that loops outside every card is part of the picture: no wire point may lie outside the view.
test('every link stays inside the view of its page', () => {
  for (const name of readdirSync(join(root, 'examples'))) {
    const data = JSON.parse(/const DATA=(.*?);\r?\n/s.exec(readFileSync(join(root, 'examples', name, 'index.html'), 'utf8'))[1]), [vx, vy, vw, vh] = data.view;
    for (const e of data.edges) for (const [x, y] of e.pts) assert.ok(x >= vx && x <= vx + vw && y >= vy && y <= vy + vh, `${name}: link ${e.id} reaches (${x}, ${y}) outside the view ${data.view}`);
  }
});
