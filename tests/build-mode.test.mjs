// Large pictures open at natural size with two-axis scrolling and a Fit overview; small ones keep the fit
// default at every width. The animation following keeps the packet in view on both axes, yields to a manual
// scroll for the rest of the step, and never auto-scrolls under prefers-reduced-motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = (specObject) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-mode-'));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(specObject));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
  return join(dir, 'index.html');
};

// A picture too tall and too wide for 1280x720: a chain of seven rows whose middle layer holds eight siblings.
const big = () => ({
  version: 1, title: 'Large diagram', direction: 'DOWN', pacing: { speed: 330, minHop: 0.34, dwell: 0.5, tail: 1.2 },
  kinds: { box: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b', width: 2 } },
  traffic: { flow: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: [
    { id: 'a', kind: 'box', title: 'Start', sub: [], size: [140, 44], layer: 0 },
    { id: 'b', kind: 'box', title: 'Relay', sub: [], size: [140, 44], layer: 1 },
    { id: 'hub', kind: 'box', title: 'Switch', sub: [], size: [140, 44], layer: 2 },
    ...Array.from({ length: 10 }, (_, i) => ({ id: 'l' + i, kind: 'box', title: 'Branch ' + i, sub: [], size: [140, 44], layer: 3 })),
    { id: 'c4', kind: 'box', title: 'Merge', sub: [], size: [140, 44], layer: 4 },
    { id: 'm1', kind: 'box', title: 'Relay 1', sub: [], size: [140, 44], layer: 5 },
    { id: 'm2', kind: 'box', title: 'Relay 2', sub: [], size: [140, 44], layer: 6 },
    { id: 'm3', kind: 'box', title: 'Relay 3', sub: [], size: [140, 44], layer: 7 },
    { id: 'c5', kind: 'box', title: 'End A', sub: [], size: [140, 44], layer: 8 },
    { id: 'c6', kind: 'box', title: 'End B', sub: [], size: [140, 44], layer: 9 },
  ],
  links: [
    { id: 'a_b', from: 'a', to: 'b', kind: 'wire' }, { id: 'b_h', from: 'b', to: 'hub', kind: 'wire' },
    ...Array.from({ length: 10 }, (_, i) => ({ id: 'h_l' + i, from: 'hub', to: 'l' + i, kind: 'wire' })),
    { id: 'l0_c', from: 'l0', to: 'c4', kind: 'wire' }, { id: 'l9_c', from: 'l9', to: 'c4', kind: 'wire' },
    { id: 'c4_m', from: 'c4', to: 'm1', kind: 'wire' }, { id: 'm1_m', from: 'm1', to: 'm2', kind: 'wire' },
    { id: 'm2_m', from: 'm2', to: 'm3', kind: 'wire' }, { id: 'm3_a', from: 'm3', to: 'c5', kind: 'wire' },
    { id: 'c4_b', from: 'c4', to: 'c6', kind: 'wire' },
  ],
  steps: [{ title: 'Flow', caption: 'Packets travel the long way round.',
    journeys: [{ id: 'j', kind: 'flow', at: 0.4, route: ['a', 'b', 'hub', 'l0', 'c4', 'm1', 'm2', 'm3', 'c5'], hops: [] },
               { id: 'k', kind: 'flow', at: 'j.start', offset: 0.6, route: ['hub', 'l9', 'c4', 'c6'], hops: [] }] }],
});

test('a large picture bakes a scale under 1; small examples stay at or above 1', () => {
  assert.ok(bakedData(readFileSync(build(big()), 'utf8')).scale < 1);
  assert.ok(bakedData(readFileSync(build(JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8'))), 'utf8')).scale >= 1);
});

// Drive the real page in headless Chrome. Exit 3 means no Chrome.
const PY = `
import glob, json, os, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
path, big = sys.argv[1], sys.argv[2] == 'big'
with sync_playwright() as p:
    candidates = [os.environ.get('CHROME_PATH'), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', shutil.which('google-chrome'), shutil.which('chrome')]
    try:
        candidates.append(p.chromium.executable_path)
    except Exception:
        pass
    for pat in ('AppData/Local/ms-playwright/chromium-*/chrome-win64/chrome.exe',
                '.cache/ms-playwright/chromium-*/chrome-linux/chrome'):
        candidates += sorted(glob.glob(str(Path.home() / pat)))
    chrome = next((c for c in candidates if c and Path(c).is_file()), None)
    if not chrome:
        sys.exit(3)
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(Path(path).resolve().as_uri() + '?step=1&paused&t=0.2', wait_until='load')
    pg.wait_for_timeout(250)
    small = not big
    mode = pg.evaluate('window.__storyboard.mode()')
    assert mode == ('fit' if small else 'natural'), mode
    fit_visible = pg.evaluate("() => getComputedStyle(document.querySelector('#fit')).display !== 'none'")
    assert fit_visible, 'the Fit button must be offered at 1280 too'
    if small:
        pg.click('#fit')
        pg.wait_for_timeout(120)
        assert pg.evaluate('window.__storyboard.mode()') == 'natural', 'the button switches to natural at 1280'
        pg.click('#fit')
        pg.wait_for_timeout(120)
        assert pg.evaluate('window.__storyboard.mode()') == 'fit'
    else:
        # natural default: the stage scrolls on both axes, and the fit overview returns with the button or ?fit
        sw = pg.evaluate("() => [document.getElementById('stage').scrollWidth - document.getElementById('stage').clientWidth, document.getElementById('stage').scrollHeight - document.getElementById('stage').clientHeight]")
        assert sw[0] > 100 and sw[1] > 100, sw
        pg.goto(Path(path).resolve().as_uri() + '?step=1&paused&t=0.2&fit', wait_until='load')
        pg.wait_for_timeout(250)
        assert pg.evaluate('window.__storyboard.mode()') == 'fit', '?fit forces the overview'
        pg.goto(Path(path).resolve().as_uri() + '?step=1&paused&t=0.2', wait_until='load')
        pg.wait_for_timeout(250)
        # playing moves the stage toward the packet on both axes
        pg.evaluate("() => { document.getElementById('stage').scrollTo(0, 0); }")
        pg.evaluate("() => window.__storyboard.play()")
        # The packet leaves the right edge and later the bottom edge, at different moments of the step, so record
        # the furthest scroll on each axis over the whole step; one sample never shows both.
        POS = "() => [document.getElementById('stage').scrollLeft, document.getElementById('stage').scrollTop]"
        far = [0, 0]
        for _ in range(48):  # up to 12 s; the step is about 11 s
            pg.wait_for_timeout(250)
            sc = pg.evaluate(POS)
            far = [max(far[0], sc[0]), max(far[1], sc[1])]
            if far[0] > 40 and far[1] > 20:
                break
        assert far[0] > 40 and far[1] > 20, ('following moved both axes', far)
        # a manual wheel stops the following for the step: the stage keeps the user's position.
        # Restart the step first, so the wait below cannot run into the loop's wrap (a new step re-arms).
        pg.evaluate("() => { window.__storyboard.go(0); document.getElementById('stage').scrollTo({ left: 0, top: 0, behavior: 'instant' }); }")
        pg.wait_for_timeout(200)
        pg.mouse.move(640, 360)
        pg.mouse.wheel(0, 260)
        pg.wait_for_timeout(300)
        user = pg.evaluate(POS)
        assert user[1] > 0, ('wheel scrolled', user)
        pg.wait_for_timeout(3600)  # past the moment the packet leaves the right edge
        after = pg.evaluate(POS)
        assert after == user, ('following yielded to the manual scroll', user, after)
        # the next step re-arms the following
        pg.keyboard.press('ArrowRight')
        pg.wait_for_timeout(3600)
        assert pg.evaluate(POS) != after, 'following re-arms on a new step'
        # reduced motion never auto-scrolls
        # switch the preference first: a follow tick between play() and the emulation would start a scroll
        pg.emulate_media(reduced_motion='reduce')
        pg.evaluate("() => { document.getElementById('stage').scrollTo({ left: 0, top: 0, behavior: 'instant' }); window.__storyboard.play(); }")
        pg.wait_for_timeout(2600)
        rm = pg.evaluate("() => [document.getElementById('stage').scrollLeft, document.getElementById('stage').scrollTop]")
        assert rm[0] < 40 and rm[1] < 20, ('reduced motion does not auto-scroll', rm)
        pg.emulate_media(reduced_motion='no-preference')
    # accessible step controls: a labelled group of labelled buttons, one aria-current
    nav = pg.evaluate("""() => {
      const nav = document.getElementById('dots'), bs = [...nav.children];
      return { label: nav.getAttribute('aria-label'), labelled: bs.every((b) => (b.getAttribute('aria-label') || '').length > 3),
        current: bs.filter((b) => b.getAttribute('aria-current') === 'step').length };
    }""")
    assert nav['label'] and nav['labelled'] and nav['current'] == 1, nav
    b.close()
`;
const python = ['python3', 'python'].find((py) =>
  spawnSync(py, ['-c', 'import playwright'], { stdio: 'ignore' }).status === 0);
const pyFile = join(mkdtempSync(join(tmpdir(), 'asb-mode-')), 'mode.py');
writeFileSync(pyFile, PY);

const browserCase = (name, spec, expectBig) => (t) => {
  if (!python) return t.skip('python deps missing');
  const r = spawnSync(python, [pyFile, build(spec), expectBig ? 'big' : 'small'], { encoding: 'utf8' });
  if (r.status === 3) return t.skip('no Chrome available');
  assert.equal(r.status, 0, `${r.error || ''} ${r.stderr}`);
};

test('a large picture: natural default, fit overview, two-axis following that yields to manual scroll and reduced motion',
  browserCase('big', big(), true));
test('a small example keeps the fit default and the button toggles; step controls are labelled',
  browserCase('small', JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8')), false));

test('scripts/verify.py covers the large picture: mode, follow, determinism', (t) => {
  if (!python) return t.skip('python deps missing');
  const dir = mkdtempSync(join(tmpdir(), 'asb-vfy-'));
  const spec = join(root, 'tests/fixtures/large-diagram.json');
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), spec, dir], { stdio: 'pipe' });
  const r = spawnSync(python, [join(root, 'scripts/verify.py'), spec, dir], { encoding: 'utf8' });
  if (r.status !== 0) {
    const err = (r.stderr || '') + (r.stdout || '');
    if (/ModuleNotFoundError/.test(err)) return t.skip('python deps missing');
    if (/[Cc]hrome/i.test(err) && /Error|error/.test(err)) return t.skip('no Chrome available');
    assert.fail(err.slice(-500));
  }
  const v = JSON.parse(readFileSync(join(dir, 'verify.json'), 'utf8'));
  assert.equal(v.steps, 1);
  assert.ok(v.mode.ok && v.mode.initial === 'natural', JSON.stringify(v.mode));
  assert.ok(v.follow.applies && v.follow.follows && v.follow.manual_respected, JSON.stringify(v.follow));
  assert.ok(v.determinism.identical, v.determinism);
  assert.ok(v.offline_ok);
  assert.deepEqual(v.failed, [], 'no hard gate failed'); assert.equal(v.ok, true);
  assert.doesNotMatch(v.spec, /^\//, 'verify.json records the spec relative to the output folder');
});
