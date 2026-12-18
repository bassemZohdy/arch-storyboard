#!/usr/bin/env python3
"""Animated GIF of a built storyboard page: the whole loop, drawn in fit mode so the full diagram shows.
Usage: python3 scripts/gif.py PAGE.html OUT.gif [--fps 3] [--width 800] [--max-kb 1500] [--theme light|dark]
Frames are seeked (`?step=N&paused&t=S`), not recorded, so the file is the same on every run. A GIF is the format a
README or a chat can show inline. Budgets: --width is the most it will be and --max-kb the most it will weigh; when the first
encode is over the size budget it drops every other frame (halving the fps) and then narrows the picture in steps of 15 %,
stopping at 400 px, and says what it did. --max-kb 0 turns the size budget off."""
import argparse, io, os, shutil, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from frame_checks import fit_frames

CHROME = next((c for c in (os.environ.get('CHROME_PATH'), shutil.which('google-chrome'), shutil.which('chromium')) if c), None)

ap = argparse.ArgumentParser()
ap.add_argument('page'); ap.add_argument('out')
ap.add_argument('--fps', type=float, default=3); ap.add_argument('--width', type=int, default=800); ap.add_argument('--max-kb', type=int, default=1500)
ap.add_argument('--theme', default='light', choices=['light', 'dark'])
a = ap.parse_args()
url = Path(a.page).resolve().as_uri()
frames = []
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(f'{url}?step=1&paused&t=0&theme={a.theme}&fit'); pg.wait_for_timeout(300)
    n = pg.evaluate('window.__storyboard.total()')
    cut = fit_frames(pg, url, n, a.theme)  # a frame that cuts the caption or a card is said, not hidden
    for c in cut: print(f'gif: {c}', file=sys.stderr)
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
def encode(frames, fps, width):
    fs = [f.resize((width, round(f.height * width / f.width)), Image.LANCZOS) if f.width != width else f for f in frames]
    pal = fs[0].quantize(64, method=Image.Quantize.MEDIANCUT)
    q = [f.quantize(palette=pal, dither=Image.Dither.NONE) for f in fs]
    q[0].save(a.out, save_all=True, append_images=q[1:], duration=round(1000 / fps), loop=0, optimize=True, disposal=1)
    return os.path.getsize(a.out) // 1024, len(q)


fps, width, notes = a.fps, a.width, []
kb, n = encode(frames, fps, width)
if a.max_kb and kb > a.max_kb and len(frames) > 2:  # fewer frames first: motion matters less than a readable picture
    frames, fps = frames[::2], fps / 2; notes.append(f'fps {fps:g}')
    kb, n = encode(frames, fps, width)
while a.max_kb and kb > a.max_kb and width > 400:
    width = max(400, round(width * .85)); notes.append(f'width {width}')
    kb, n = encode(frames, fps, width)
print(f'{a.out}: {n} frames at {fps:g} fps, {width} px wide, {kb} KB' + (f' (budget {a.max_kb} KB; reduced {", ".join(notes)})' if notes else '') + (' - OVER BUDGET' if a.max_kb and kb > a.max_kb else ''))
