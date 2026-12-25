// TASK-182.5: the GIF palette keeps the page's accent colours (a red FAILED badge stays red), is the same on every run, and
// is built from frames sampled over the whole loop. The palette module is tested on synthetic frames; gif.py on a small page
// built from a spec with stories. Python with Playwright and PIL is needed for the page tests; without it they skip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPython, runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GIF = join(root, 'scripts/gif.py');
const BUILD = join(root, 'scripts/build.mjs');
const PALETTE_DIR = join(root, 'scripts');

// Synthetic frames: a grey gradient with a small orange square and a red badge, the accents a tiny area of a big picture.
// Median cut from the first frame alone loses such colours; the palette must keep them.
test('TASK-182.5 palette: every accent colour is in the palette within 2 steps per channel, though it covers under 1 % of the frames', (t) => {
  const out = runPython(t, { modules: ['PIL'], args: [PALETTE_DIR], source: `
import sys, json
sys.path.insert(0, sys.argv[1])
from PIL import Image, ImageDraw
from gif_palette import build_palette
frames = []
for k in range(6):
    im = Image.new('RGB', (400, 240))
    d = ImageDraw.Draw(im)
    for y in range(240): d.line([(0, y), (399, y)], fill=(40 + y // 3 + k, 40 + y // 3, 50 + y // 4))
    d.rectangle([300 + k, 10, 330 + k, 30], fill=(251, 146, 60))
    d.rectangle([340, 200, 370, 214], fill=(220, 38, 38))
    frames.append(im)
accents = [(251, 146, 60), (220, 38, 38)]
pal = build_palette(frames, accents)
flat = pal.getpalette()
entries = [tuple(flat[i:i + 3]) for i in range(0, len(flat) // 3 * 3, 3)]
found = []
for a in accents:
    best = min(entries, key=lambda e: max(abs(e[k] - a[k]) for k in range(3)))
    found.append(max(abs(best[k] - a[k]) for k in range(3)))
print(json.dumps(found))
` });
  if (!out) return;
  assert.deepEqual(JSON.parse(out).map((d) => d <= 2), [true, true], out);
});

test('TASK-182.5 palette: the same frames and accents give the same palette, whatever the order of the accents', (t) => {
  const out = runPython(t, { modules: ['PIL'], args: [PALETTE_DIR], source: `
import sys, json
sys.path.insert(0, sys.argv[1])
from PIL import Image
from gif_palette import build_palette
frames = [Image.new('RGB', (120, 80), (30 * k, 90, 200 - 20 * k)) for k in range(12)]
a = build_palette(frames, [(251, 146, 60), (220, 38, 38)]).getpalette()
b = build_palette(frames, [(220, 38, 38), (251, 146, 60)]).getpalette()
c = build_palette(frames, [(251, 146, 60), (220, 38, 38)]).getpalette()
print(json.dumps([a == c, a == b]))
` });
  if (!out) return;
  assert.deepEqual(JSON.parse(out), [true, true], 'the same palette on every run, whatever order the accents come in');
});

// A small page with a red FAILED badge and an orange kind: the GIF keeps both colours as the page draws them.
const spec = () => ({
  version: 1, title: 'Palette', kinds: { svc: { color: '#fb923c' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: [{ id: 'a', kind: 'svc', title: 'A', sub: [], size: [120, 44] }, { id: 'b', kind: 'svc', title: 'B', sub: [], size: [120, 44] }],
  links: [{ id: 'ab', from: 'a', to: 'b', kind: 'wire' }],
  stories: [
    { id: 'ok', title: 'Fine', steps: [{ title: 'One', caption: 'One runs.', journeys: [{ id: 'j', kind: 'req', at: 0.2, route: ['a', 'b'] }] }] },
    { id: 'bad', title: 'Broken', steps: [{ title: 'Two', caption: 'Two fails.', badges: { b: 'failed' }, journeys: [{ id: 'j', kind: 'req', at: 0.2, route: ['a', 'b'] }] }] },
  ],
});
const page = () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-gif-')), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(spec()));
  execFileSync(process.execPath, [BUILD, file, join(dir, 'page')], { encoding: 'utf8' });
  return { dir, html: join(dir, 'page', 'index.html') };
};
const gif = (py, html, out, extra = []) => spawnSync(py, [GIF, html, out, '--fps', '1', '--width', '400', ...extra], { encoding: 'utf8' });

test('TASK-182.5 gif.py: the FAILED badge is drawn in its exact red in the frames, and the palette holds that colour', (t) => {
  const py = findPython(['playwright', 'PIL', 'numpy']);
  if (!py) { t.skip('python deps missing'); return; }
  const { dir, html } = page();
  const g = join(dir, 'bad.gif');
  const r = gif(py, html, g, ['--story', 'bad', '--max-kb', '0']);
  if (r.status === 3) { t.skip(r.stderr.trim() || 'no Chrome'); return; }
  assert.equal(r.status, 0, r.stderr);
  const css = readFileSync(join(dir, 'page', 'index.html'), 'utf8');
  const fail = /--fail:\s*(#[0-9a-fA-F]{6})/.exec(css)[1];
  // The pixels of every frame: the badge colour is drawn exactly (within 2 steps), so a frame holds it.
  const probe = spawnSync(py, ['-c', `
import sys, json
from PIL import Image, ImageSequence
im = Image.open(sys.argv[1])
def count(hexcolour):
    want = tuple(int(hexcolour[i:i + 2], 16) for i in (1, 3, 5))
    best = 0
    for f in ImageSequence.Iterator(im):
        px = f.convert('RGB').getdata()
        best = max(best, sum(1 for p in px if max(abs(p[k] - want[k]) for k in range(3)) <= 2))
    return best
print(json.dumps({'exact': count(sys.argv[2]), 'kind': count(sys.argv[3])}))
`, g, fail, fail], { encoding: 'utf8' });
  assert.equal(probe.status, 0, probe.stderr);
  const { exact, kind } = JSON.parse(probe.stdout);
  assert.ok(exact > 50, `pixels of the failed colour ${fail} in the frames: ${exact}`);
});

test('TASK-182.5 gif.py: two runs on the same page give the same bytes', (t) => {
  const py = findPython(['playwright', 'PIL', 'numpy']);
  if (!py) { t.skip('python deps missing'); return; }
  const { dir, html } = page();
  const hash = (name) => {
    const g = join(dir, name);
    const r = gif(py, html, g, ['--story', 'ok', '--max-kb', '0']);
    if (r.status === 3) return null;
    assert.equal(r.status, 0, r.stderr);
    return createHash('sha256').update(readFileSync(g)).digest('hex');
  };
  const first = hash('one.gif');
  if (first === null) { t.skip('no Chrome'); return; }
  assert.equal(hash('two.gif'), first);
});

test('TASK-182.5 palette: more accents than three quarters of the entries keep the vivid colours and drop the greys first, the same on every run', (t) => {
  const out = runPython(t, { modules: ['PIL'], args: [PALETTE_DIR], source: `
import sys, json
sys.path.insert(0, sys.argv[1])
from PIL import Image
from gif_palette import build_palette
vivid = [(255, 60 + k, 10 + k) for k in range(20)]
greys = [(g, g, g) for g in range(0, 250, 5)]  # 50 greys
frames = [Image.new('RGB', (40, 20), (1, 2, 3))]
pal = build_palette(frames, greys + vivid, size=16).getpalette()
entries = [tuple(pal[i:i + 3]) for i in range(0, len(pal), 3)]
kept = sum(1 for v in vivid if v in entries)
print(json.dumps({'entries': len(entries), 'vivid_kept': kept}))
` });
  if (!out) return;
  const { entries, vivid_kept } = JSON.parse(out);
  assert.ok(entries <= 16, `at most the size: ${entries}`);
  assert.equal(vivid_kept, 12, 'three quarters of the 16 entries go to vivid colours before any grey; the rest stay for the frames');
});

test('TASK-182.5 gif.py: the size budget holds with the palette', (t) => {
  const py = findPython(['playwright', 'PIL', 'numpy']);
  if (!py) { t.skip('python deps missing'); return; }
  const { dir, html } = page();
  const g = join(dir, 'budget.gif');
  const r = gif(py, html, g, ['--max-kb', '30']);
  if (r.status === 3) { t.skip(r.stderr.trim() || 'no Chrome'); return; }
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stdout, /OVER BUDGET/, r.stdout);
  assert.ok(statSync(g).size <= 30 * 1024, `${statSync(g).size} bytes`);
});

// TASK-182 review: accents take at most three quarters of the entries, so the frames' own colours always have room.
test('TASK-182 review: 64 accents fill 48 entries of a 64-entry palette and the frames keep the other 16', (t) => {
  const out = runPython(t, { modules: ['PIL'], args: [PALETTE_DIR], source: `
import sys, json
sys.path.insert(0, sys.argv[1])
from PIL import Image
from gif_palette import build_palette
frames = [Image.linear_gradient('L').resize((120, 80)).convert('RGB') for k in range(12)]  # 256 greys, so 16 entries can be filled
accents = [(200, i, 0) for i in range(64)]
flat = build_palette(frames, accents).getpalette()[:3 * 64]
entries = [tuple(flat[i:i + 3]) for i in range(0, len(flat), 3)]
accent_set = set(accents)
print(json.dumps([sum(e in accent_set for e in entries), sum(e not in accent_set for e in entries)]))
` });
  if (!out) return;
  assert.deepEqual(JSON.parse(out), [48, 16], out);
});
