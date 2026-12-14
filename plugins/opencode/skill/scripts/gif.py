#!/usr/bin/env python3
"""Animated GIF of a built storyboard page: the whole loop, drawn in fit mode so the full diagram shows.
Usage: python3 scripts/gif.py PAGE.html OUT.gif [--fps 4] [--width 960] [--theme light|dark]
Frames are seeked (`?step=N&paused&t=S`), not recorded, so the file is the same on every run. A GIF is the format a
README or a chat can show inline; keep --fps low (4) and the loop short: a 60 s loop at 4 fps is about 240 frames."""
import argparse, io, os, shutil
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

CHROME = next((c for c in (os.environ.get('CHROME_PATH'), shutil.which('google-chrome'), shutil.which('chromium')) if c), None)

ap = argparse.ArgumentParser()
ap.add_argument('page'); ap.add_argument('out')
ap.add_argument('--fps', type=float, default=4); ap.add_argument('--width', type=int, default=960)
ap.add_argument('--theme', default='light', choices=['light', 'dark'])
a = ap.parse_args()
url = Path(a.page).resolve().as_uri()
frames = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(f'{url}?step=1&paused&t=0&theme={a.theme}&fit'); pg.wait_for_timeout(300)
    n = pg.evaluate('window.__storyboard.total()')
    durs = [v / 1000 for v in pg.evaluate('(N)=>{const s=window.__storyboard,o=[];for(let i=0;i<N;i++){s.go(i);o.push(s.duration())}return o}', n)]  # seconds per step at 1x
    for i in range(n):
        d = durs[i]
        t = 0.0
        while t < d:
            pg.goto(f'{url}?step={i+1}&paused&t={t:.2f}&theme={a.theme}&fit'); pg.wait_for_timeout(60)
            im = Image.open(io.BytesIO(pg.screenshot())).convert('RGB')
            h = round(im.height * a.width / im.width)
            frames.append(im.resize((a.width, h), Image.LANCZOS)); t += 1 / a.fps
    b.close()
pal = frames[0].quantize(64, method=Image.Quantize.MEDIANCUT)
q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in frames]
q[0].save(a.out, save_all=True, append_images=q[1:], duration=round(1000 / a.fps), loop=0, optimize=True, disposal=1)
print(f'{a.out}: {len(q)} frames, {os.path.getsize(a.out) // 1024} KB')
