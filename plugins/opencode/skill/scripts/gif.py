#!/usr/bin/env python3
"""Animated GIF of a built storyboard page: the whole loop, drawn in fit mode so the full diagram shows.
Usage: python3 scripts/gif.py PAGE.html OUT.gif [--story <id>] [--fps 3] [--width 800] [--max-kb 1500] [--theme light|dark]
A page with stories gets the steps of one story: --story names it, and the first story is used when it is left out (TASK-182.4).
An unknown id, or --story on a page with steps, exits 2 and writes nothing.
Frames are seeked (`?step=N&paused&t=S`), not recorded, so the file is the same on every run. A GIF is the format a
README or a chat can show inline. Budgets: --width is the most it will be and --max-kb the most it will weigh; when the first
encode is over the size budget it drops every other frame (halving the fps) and then narrows the picture in steps of 15 %,
stopping at 400 px, and says what it did. --max-kb 0 turns the size budget off."""
import argparse, io, os, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
from frame_checks import fit_frames
from browser import chrome_path

CHROME = chrome_path()  # None lets Playwright start its own Chromium

ap = argparse.ArgumentParser()
ap.add_argument('page'); ap.add_argument('out')
ap.add_argument('--story', default=None, help='the story of a page with stories (default: the first one)')
ap.add_argument('--fps', type=float, default=3); ap.add_argument('--width', type=int, default=800); ap.add_argument('--max-kb', type=int, default=1500)
ap.add_argument('--theme', default='light', choices=['light', 'dark'])
a = ap.parse_args()
url = Path(a.page).resolve().as_uri()
frames = []


def fail(message):
    """One line on stderr and exit 2: a usage error, nothing written."""
    print(f'gif: {message}', file=sys.stderr)
    sys.exit(2)


def steps_to_draw(stories, n):
    """The 0-based steps the GIF is cut from: the chosen story's, or every step of a page with steps."""
    if stories is None:
        if a.story is not None:
            fail('--story needs a page with stories; this page has steps. Fix: drop --story')
        return list(range(n))
    ids = [st['id'] for st in stories]
    if a.story is None:
        return list(range(stories[0]['start'], stories[0]['start'] + stories[0]['count']))
    if a.story not in ids:
        fail(f'unknown story "{a.story}". Known stories: {", ".join(ids)}. Fix: give --story one of these ids')
    st = stories[ids.index(a.story)]
    return list(range(st['start'], st['start'] + st['count']))


with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(f'{url}?step=1&paused&t=0&theme={a.theme}&fit'); pg.wait_for_timeout(300)
    n = pg.evaluate('window.__storyboard.total()')
    stories = pg.evaluate('window.__storyboard.stories ? window.__storyboard.stories() : null')
    idx = steps_to_draw(stories, n)  # a usage error is refused here, before any frame is drawn or file written
    cut = fit_frames(pg, url, idx, a.theme)  # a frame that cuts the caption or a card is said, not hidden
    for c in cut: print(f'gif: {c}', file=sys.stderr)
    durs = [v / 1000 for v in pg.evaluate('(ids)=>{const s=window.__storyboard,o=[];for(const i of ids){s.go(i);o.push(s.duration())}return o}', idx)]  # seconds per step at 1x
    for i, d in zip(idx, durs):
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
