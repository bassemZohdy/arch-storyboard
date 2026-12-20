"""Driver for tests/frame-checks.test.mjs: runs scripts/frame_checks.py on given files and prints JSON.
Usage: frame_checks_driver.py svg PAGE.html FILE.svg... | fit PAGE.html [CSS]
Exit codes: 0 done, 2 bad input, 3 no browser could be started (the test skips)."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'scripts'))
from playwright.sync_api import sync_playwright
from browser import chrome_path
from frame_checks import fit_frames, groups_of, svg_frame

mode, page, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
with sync_playwright() as pw:
    try:
        b = pw.chromium.launch(executable_path=chrome_path(), args=['--no-sandbox'])
    except Exception as e:  # Playwright raises when no Chromium is installed or the given Chrome will not start
        print('frame_checks_driver: could not start Chrome: ' + str(e).splitlines()[0], file=sys.stderr)
        sys.exit(3)
    if mode == 'svg':
        g = groups_of(page)
        print(json.dumps({Path(f).name: svg_frame(b, f, g) for f in rest}))
    else:
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        if rest: pg.add_init_script("addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=%s;document.head.append(s)})" % json.dumps(rest[0]))
        n = 2
        print(json.dumps(fit_frames(pg, Path(page).resolve().as_uri(), n)))
    b.close()
