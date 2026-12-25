// TASK-194: the screenshots verify.py --shots writes keep the colours of small marks. Pillow's median cut (quantize(128)) lost
// a red mark to orange and a purple one to grey; shrink() keeps the most common colours, then the ones furthest from them, so
// white, the grey areas and the marks all stay. The picture is drawn here (no browser); Python with PIL and numpy is needed,
// without it the tests skip.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { root } from './helpers-browser.mjs';
import { runPython } from './helpers-python.mjs';

const scripts = join(root, 'scripts');
const MODULES = ['PIL', 'numpy', 'playwright']; // verify.py imports Playwright at the top

// A screenshot-like picture: white and a light-grey band, 300 text-like shades, and a red and a purple mark of 12 x 12 px.
const PICTURE = `
import random
from PIL import Image, ImageDraw
def picture():
    random.seed(7)
    im = Image.new('RGB', (640, 360), (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 200, 639, 359], fill=(236, 238, 242))
    shades = random.sample([(r, g, b) for r in range(0, 256, 3) for g in range(0, 256, 3) for b in range(0, 256, 3)], 300)
    for k, c in enumerate(shades):
        x, y = 10 + (k % 30) * 20, 10 + (k // 30) * 14
        d.rectangle([x, y, x + 14, y + 6], fill=c)
    d.rectangle([400, 230, 411, 241], fill=(220, 38, 38))   # red mark
    d.rectangle([420, 260, 431, 271], fill=(147, 51, 234))  # purple mark
    return im
`;

test('TASK-194 shrink: a picture with many shades keeps white, the grey and both marks within 20 per channel, in at most 256 colours', (t) => {
  const out = runPython(t, { modules: MODULES, args: [scripts], source: `
import sys, json
sys.path.insert(0, sys.argv[1])
from verify import shrink
${PICTURE}
im = picture()
s = shrink(im).convert('RGB')
colours = s.getcolors(1 << 24)
def at(x, y): return list(s.getpixel((x, y)))
print(json.dumps({'colours': len(colours), 'white': at(5, 5), 'grey': at(5, 300), 'red': at(405, 235), 'purple': at(425, 265)}))
` });
  if (!out) return;
  const r = JSON.parse(out);
  assert.ok(r.colours <= 256, `at most 256 colours: ${r.colours}`);
  assert.deepEqual(r.white, [255, 255, 255], 'white is exact');
  assert.deepEqual(r.grey, [236, 238, 242], 'the grey band is exact');
  const near = (got, want) => Math.max(...got.map((v, k) => Math.abs(v - want[k])));
  assert.ok(near(r.red, [220, 38, 38]) <= 20, `red mark ${r.red} is within 20 of (220, 38, 38)`);
  assert.ok(near(r.purple, [147, 51, 234]) <= 20, `purple mark ${r.purple} is within 20 of (147, 51, 234)`);
});

test('TASK-194 shrink: a picture with fewer than 256 colours comes back exactly the same', (t) => {
  const out = runPython(t, { modules: MODULES, args: [scripts], source: `
import sys, random
sys.path.insert(0, sys.argv[1])
import numpy as np
from PIL import Image
from verify import shrink
random.seed(3)
colours = [(random.randrange(256), random.randrange(256), random.randrange(256)) for _ in range(200)]
im = Image.new('RGB', (80, 60))
for k in range(80 * 60):
    im.putpixel((k % 80, k // 80), colours[(k * 37) % len(colours)])
same = np.array_equal(np.asarray(shrink(im).convert('RGB')), np.asarray(im))
print('same' if same else 'different')
` });
  if (!out) return;
  assert.equal(out.trim(), 'same');
});

test('TASK-194 shrink: two runs, and an RGBA input, give the same bytes', (t) => {
  const out = runPython(t, { modules: MODULES, args: [scripts], source: `
import sys, io, hashlib
sys.path.insert(0, sys.argv[1])
from verify import shrink
${PICTURE}
def digest(im):
    buf = io.BytesIO(); shrink(im).save(buf, optimize=True, format='PNG'); return hashlib.sha256(buf.getvalue()).hexdigest()
im = picture()
print(digest(im) == digest(im), digest(im) == digest(im.convert('RGBA')))
` });
  if (!out) return;
  assert.equal(out.trim(), 'True True');
});
