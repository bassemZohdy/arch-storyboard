// TASK-193: a GIF plays the way the page does. Every frame of a step shows what the page shows then: no frame is empty (frame 0
// included), the cards a step already showed stay solid from its first frame, only what the step adds fades in, and a zoom
// starts from the camera the previous step ended with. The frames are read back from the GIF that gif.py writes; the page
// geometry comes from the built page. Python with Playwright and PIL is needed; without it the tests skip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSpec, launch, skip as noBrowser, url } from './helpers-browser.mjs';
import { findPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GIF = join(root, 'scripts/gif.py');
const FPS = 3, WIDTH = 400, VIEW = { width: 1280, height: 720 }, SCALE = WIDTH / VIEW.width;
const PICTURE = [0, 15, WIDTH, 185]; // the picture of a 400 x 225 frame, without the footer

// Reads the frames of a GIF and reports, for each frame, the share of pixels that differ from the top-left corner (ink), and for
// each pair of frames the share of pixels (over a box [x0, y0, x1, y1], or the whole frame when the box is null) that differ in
// some channel by more than 24. A share is used, not a mean: a picture's flat background would dilute a mean.
const STATS = `
import json, sys
import numpy as np
from PIL import Image, ImageSequence
gif, req = sys.argv[1], json.loads(sys.argv[2])
frames = [np.asarray(f.convert('RGB'), dtype=np.int16) for f in ImageSequence.Iterator(Image.open(gif))]
def part(f, box):
    return f if box is None else f[box[1]:box[3], box[0]:box[2]]
ink = [float((np.abs(f - f[2, 2]).max(axis=2) > 30).mean()) for f in frames]
diffs = [float((np.abs(part(frames[i], b) - part(frames[j], b)).max(axis=2) > 24).mean()) for i, j, b in req['pairs']]
print(json.dumps({'frames': len(frames), 'ink': ink, 'diffs': diffs}))
`;

const py = findPython(['playwright', 'PIL', 'numpy']);
const scratch = mkdtempSync(join(tmpdir(), 'asb-gif193-'));
writeFileSync(join(scratch, 'stats.py'), STATS);

const steps = (n, extra) => Array.from({ length: n }, (_, i) => ({ title: `Step ${i + 1}`, caption: `Step ${i + 1} of the story.`, ...extra?.[i] }));
const card = (id, group, from = 1) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], group, from });
const base = (over) => ({
  version: 1, title: 'Frames', kinds: { svc: { color: '#fb923c' } }, edgeKinds: { wire: { color: '#64748b' } },
  groups: [{ id: 'left', title: 'Left side' }, { id: 'right', title: 'Right side' }],
  links: [{ id: 'ab', from: 'a', to: 'b', kind: 'wire' }, { id: 'cd', from: 'c', to: 'd', kind: 'wire' }],
  ...over,
});
// Three steps: a and b are there from the start, c is new in step 2, d in step 3.
const growing = () => base({
  nodes: [card('a', 'left'), card('b', 'left'), card('c', 'right', 2), card('d', 'right', 3)],
  steps: steps(3),
});
// Two zoom steps in a row, each on its own boundary, then one that shows the whole picture.
const zooming = () => base({
  nodes: [card('a', 'left'), card('b', 'left'), card('c', 'right'), card('d', 'right')],
  steps: steps(3, [{ zoom: 'left' }, { zoom: 'right' }, {}]),
});

// Records one spec once (the tests share it): frames per step as gif.py counts them, card boxes in frame pixels.
const runs = new Map();
const recorded = (name, spec) => {
  if (!runs.has(name)) runs.set(name, record(spec));
  return runs.get(name);
};
async function record(spec) {
  const dir = buildSpec(spec), browser = await launch();
  try {
    const page = await browser.newPage({ viewport: VIEW });
    const ids = spec.steps.map((_, i) => i);
    await page.goto(url(dir, '?paused&t=0&theme=light&fit'));
    const ms = await page.evaluate((ids) => { const s = window.__storyboard, out = []; for (const i of ids) { s.go(i); out.push(s.duration()); } return out; }, ids);
    const counts = ms.map((v) => { let n = 0; for (let t = 0; t < v / 1000; t += 1 / FPS) n++; return n; });
    await page.goto(url(dir, `?step=${ids.length}&paused&t=0&theme=light&fit`));
    const boxes = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.node')].map((e) => {
      const r = e.getBoundingClientRect(); return [e.dataset.id, [r.left, r.top, r.right, r.bottom]];
    })));
    const gif = join(dir, 'out.gif');
    const r = spawnSync(py, [GIF, join(dir, 'index.html'), gif, '--fps', String(FPS), '--width', String(WIDTH), '--max-kb', '0'], { encoding: 'utf8' });
    return { status: r.status, stderr: r.stderr, gif, counts, boxes };
  } finally {
    await browser.close();
  }
}
const statsOf = (gif, pairs) => {
  const r = spawnSync(py, [join(scratch, 'stats.py'), gif, JSON.stringify({ pairs })], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
// The first and last frame of each step.
const frameOf = (counts) => {
  const offset = counts.map((_, k) => counts.slice(0, k).reduce((a, b) => a + b, 0));
  return { first: (k) => offset[k], last: (k) => offset[k] + counts[k] - 1, total: counts.reduce((a, b) => a + b, 0) };
};
// A card's box in frame pixels.
const cardBox = (boxes, id) => boxes[id].map((v) => Math.round(v * SCALE));

test('TASK-193 frames: no frame of a growing story is empty, frame 0 included', { skip: noBrowser }, async (t) => {
  if (!py) { t.skip('python deps missing'); return; }
  const rec = await recorded('growing', growing());
  if (rec.status === 3) { t.skip(rec.stderr.trim() || 'no Chrome'); return; }
  assert.equal(rec.status, 0, rec.stderr);
  const f = frameOf(rec.counts), { ink } = statsOf(rec.gif, []);
  const last = ink[f.total - 1];
  ink.forEach((v, i) => assert.ok(v > 0.5 * last, `frame ${i} has ${(v * 100).toFixed(1)} % ink, the last has ${(last * 100).toFixed(1)} %`));
});

test('TASK-193 frames: the first frame of step 2 shows step 1 cards solid, and the card new in step 2 fades in', { skip: noBrowser }, async (t) => {
  if (!py) { t.skip('python deps missing'); return; }
  const rec = await recorded('growing', growing());
  if (rec.status === 3) { t.skip(rec.stderr.trim() || 'no Chrome'); return; }
  assert.equal(rec.status, 0, rec.stderr);
  const f = frameOf(rec.counts), end = f.total - 1;
  const { diffs } = statsOf(rec.gif, [
    [f.first(1), f.last(0), cardBox(rec.boxes, 'a')],   // 0: a, shown by step 1, is as solid as its last frame
    [f.first(1), f.last(0), cardBox(rec.boxes, 'b')],   // 1: b, shown by step 1 too
    [f.last(1), end, cardBox(rec.boxes, 'c')],          // 2: c is solid at the end of step 2
    [f.first(1), end, cardBox(rec.boxes, 'c')],         // 3: c is not solid yet at the first frame of step 2
  ]);
  // Shares of changed pixels (measured: 0 for the solid cards, 0.002 at most at the end of step 2, 0.18 for the new card at its first frame).
  assert.ok(diffs[0] < 0.01, `card a differs from step 1's last frame: share ${diffs[0].toFixed(4)}`);
  assert.ok(diffs[1] < 0.01, `card b differs from step 1's last frame: share ${diffs[1].toFixed(4)}`);
  assert.ok(diffs[2] < 0.01, `card c differs from its final frame at the end of step 2: share ${diffs[2].toFixed(4)}`);
  assert.ok(diffs[3] > 0.05, `card c is already solid at the first frame of step 2: share ${diffs[3].toFixed(4)}`);
});

test('TASK-193 frames: a zoom step starts from the camera the zoom before it ended with, not from the whole picture', { skip: noBrowser }, async (t) => {
  if (!py) { t.skip('python deps missing'); return; }
  const rec = await recorded('zooming', zooming());
  if (rec.status === 3) { t.skip(rec.stderr.trim() || 'no Chrome'); return; }
  assert.equal(rec.status, 0, rec.stderr);
  const f = frameOf(rec.counts);
  // Only the picture is compared: the footer's clock and seek bar move on every frame. Frame 0 is the whole picture, the view
  // step 1 zooms from (the loop ends on the last step, which shows it).
  const { diffs } = statsOf(rec.gif, [
    [f.first(1), f.last(0), PICTURE],  // same camera: the first frame of step 2 is the last frame of step 1
    [f.first(1), f.last(1), PICTURE],  // not the camera step 2 ends on: that zoom has not moved on yet
    [f.first(1), 0, PICTURE],          // not the whole picture either
  ]);
  // Measured: 0 for the same camera, 0.07 against the whole picture; the other zoom's camera differs by about 0.02.
  assert.ok(diffs[0] < 0.002, `first frame of the second zoom differs from the last of the first: share ${diffs[0].toFixed(4)}`);
  assert.ok(diffs[1] > 0.005, `first frame of the second zoom is already at its own camera: share ${diffs[1].toFixed(4)}`);
  assert.ok(diffs[2] > 0.02, `first frame of the second zoom shows the whole picture: share ${diffs[2].toFixed(4)}`);
});

test('TASK-193 frames: the GIF has as many frames as the steps have times below their durations', { skip: noBrowser }, async (t) => {
  if (!py) { t.skip('python deps missing'); return; }
  const rec = await recorded('growing', growing());
  if (rec.status === 3) { t.skip(rec.stderr.trim() || 'no Chrome'); return; }
  assert.equal(rec.status, 0, rec.stderr);
  assert.equal(statsOf(rec.gif, []).frames, rec.counts.reduce((a, b) => a + b, 0));
});
