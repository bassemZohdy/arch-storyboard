#!/usr/bin/env python3
"""Render every step-N.svg in a folder to step-N.png with headless Chrome (Playwright). A diagram with stories has one folder per
story (TASK-182.4): every folder of OUT_DIR that holds step files is rendered, the same way.
Usage: python3 scripts/export_png.py OUT_DIR
Exit codes: 0 done, 2 bad input, 3 no Chrome could be started. CHROME_PATH overrides the browser."""
import os, re, sys
from pathlib import Path
from playwright.sync_api import sync_playwright


def step_files(folder):
    """The step SVGs of one folder, in step order."""
    return sorted(folder.glob('step-*.svg'), key=lambda f: int(re.search(r'(\d+)', f.stem).group(1)))


def launch(p):
    attempts = []
    if os.environ.get('CHROME_PATH'):
        attempts.append({'executable_path': os.environ['CHROME_PATH']})
    attempts += [{'channel': 'chrome'}, {}]
    for kwargs in attempts:
        try:
            return p.chromium.launch(**kwargs)
        except Exception:
            continue
    return None


def main(out):
    folder = Path(out)
    folders = [d for d in [folder, *sorted(p for p in folder.iterdir() if p.is_dir())] if step_files(d)] if folder.is_dir() else []
    files = [f for d in folders for f in step_files(d)]
    if not files:
        print(f'export_png: no step-N.svg files in {out}', file=sys.stderr)
        return 2
    with sync_playwright() as p:
        browser = launch(p)
        if browser is None:
            print('export_png: could not start Chrome; install Chrome or set CHROME_PATH', file=sys.stderr)
            return 3
        for svg in files:
            head = svg.read_text(encoding='utf8')[:400]
            w = int(float(re.search(r'width="([\d.]+)"', head).group(1)))
            h = int(float(re.search(r'height="([\d.]+)"', head).group(1)))
            page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2)
            page.goto(svg.resolve().as_uri())
            page.screenshot(path=str(svg.with_suffix('.png')))
            page.close()
        browser.close()
    print(f'{len(files)} PNGs in {out}')
    return 0


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print('Usage: python3 scripts/export_png.py OUT_DIR', file=sys.stderr)
        sys.exit(2)
    sys.exit(main(sys.argv[1]))
