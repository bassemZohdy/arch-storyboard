// TASK-111: a step that opens in natural-size mode scrolls to what it adds, so the new part of a tall picture is
// not left below the fold. Drives the real page in headless Chrome (exit 3 from the script means no Chrome).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// The OAuth example with a second phase and three self-messages is about 780 px high: natural mode at 1:1, and
// step 3 acts below the fold.
const tall = () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-reveal-'));
  const s = JSON.parse(readFileSync(join(root, 'examples/18-oauth-login/spec.json'), 'utf8'));
  // Three self-messages inside the first phase push the API call (m9, the first wire of step 3) below the fold.
  const at = s.links.findIndex((l) => l.id === 'm9');
  s.links.splice(at, 0, ...['x1', 'x2', 'x3'].map((id) => ({ id, from: 'app', to: 'app', kind: 'call', label: 'log ' + id })));
  s.phases[0].messages.push('x1', 'x2', 'x3');
  s.phases.push({ id: 'p2', title: 'Call the API', messages: ['m9', 'm10', 'm11', 'm12'] });
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir]);
  return join(dir, 'index.html');
};
const PY = `
import glob, os, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
path = sys.argv[1]
with sync_playwright() as p:
    candidates = [os.environ.get('CHROME_PATH'), shutil.which('google-chrome'), shutil.which('chrome')]
    try:
        candidates.append(p.chromium.executable_path)
    except Exception:
        pass
    for pat in ('.cache/ms-playwright/chromium-*/chrome-linux*/chrome',):
        candidates += sorted(glob.glob(str(Path.home() / pat)))
    chrome = next((c for c in candidates if c and Path(c).is_file()), None)
    if not chrome:
        sys.exit(3)
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    top = lambda: pg.evaluate("() => document.querySelector('#stage').scrollTop")
    url = Path(path).resolve().as_uri()
    pg.goto(url + '?step=1&paused&t=0.4'); pg.wait_for_timeout(250)
    info = pg.evaluate("() => { const s = document.querySelector('#stage'); return { natural: document.documentElement.classList.contains('natural'), tall: s.scrollHeight > s.clientHeight + 2 }; }")
    assert info['natural'] and info['tall'], info
    sz = pg.evaluate("() => { const r = document.querySelector('#svg').getBoundingClientRect(); return { w: r.width, vw: +getComputedStyle(document.documentElement).getPropertyValue('--vw'), left: r.left }; }")
    assert abs(sz['w'] - sz['vw']) < 1 and sz['vw'] < 1200, 'natural mode shows the picture 1:1, not stretched to the stage width: %s' % sz
    assert sz['left'] > 20, 'a picture narrower than the stage is centred: %s' % sz
    assert top() == 0, top()
    pg.goto(url + '?step=3&paused&t=0.4'); pg.wait_for_timeout(250)
    assert top() > 100, 'a direct load of step 3 scrolls to the refresh messages: %s' % top()
    pg.click('#dots button:nth-child(1)'); pg.wait_for_timeout(200)
    assert top() == 0, 'going back to step 1 returns to its first wire: %s' % top()
    pg.click('#dots button:nth-child(3)'); pg.wait_for_timeout(200)
    assert top() > 100, 'the step dot scrolls to step 3: %s' % top()
    # a manual scroll wins for the rest of the step: opening the step again re-arms, scrolling by hand does not move it back
    pg.mouse.move(600, 300); pg.mouse.wheel(0, -2000); pg.wait_for_timeout(300)
    assert top() == 0, top()
    pg.wait_for_timeout(500)
    assert top() == 0, 'the page must not fight a manual scroll'
    pg.goto(url + '?step=3&paused&t=0.4&fit'); pg.wait_for_timeout(250)
    assert top() == 0, 'the fit overview shows everything and never scrolls: %s' % top()
    b.close()
`;
const python = ['python3', 'python'].find((py) => spawnSync(py, ['-c', 'import playwright'], { stdio: 'ignore' }).status === 0);

test('a step opened in natural mode scrolls to what it adds; a manual scroll and the fit overview are left alone', (t) => {
  if (!python) return t.skip('python deps missing');
  const pyFile = join(mkdtempSync(join(tmpdir(), 'asb-reveal-py-')), 'reveal.py');
  writeFileSync(pyFile, PY);
  const r = spawnSync(python, [pyFile, tall()], { encoding: 'utf8' });
  if (r.status === 3) return t.skip('no Chrome available');
  assert.equal(r.status, 0, `${r.error || ''} ${r.stderr}`);
});

test('the runtime reveals a step through one function that every step change calls', () => {
  const js = readFileSync(join(root, 'scripts/runtime.js'), 'utf8');
  assert.match(js, /function reveal\(\)/);
  assert.match(js, /drawChrome\(\);\r?\n  reveal\(\);/);
});
