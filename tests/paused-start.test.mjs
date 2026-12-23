// A step that starts while the story is paused (reduced motion on load, Next, Back, dots, arrows, swipe, go()) shows its
// opening finished: every shown card, wire, boundary, frame, bar and badge at its own opacity, and the camera at the step's
// target. The clock stays at 0 and Play runs the step from 0 without replaying the opening. An explicit t in the URL keeps
// that exact frame, fades and zoom included.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-paused-'));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), spec, dir]);
  return join(dir, 'index.html');
};

const PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch
mono = Path(sys.argv[1]).resolve().as_uri(); fx = Path(sys.argv[2]).resolve().as_uri()

# Every shown element at the opacity its state gives once the opening is finished (ghost cards .42, ghost wires .35).
SETTLED = """() => {
  const bad = [], want = (e) => e.dataset.state === 'ghost' ? (e.classList.contains('node') ? 0.42 : e.classList.contains('edge') ? 0.35 : 1) : 1;
  for (const e of document.querySelectorAll('.node, .edge, .group, .frame, .abar')) {
    if (e.style.display === 'none' || e.dataset.state === 'off') continue;
    const o = +getComputedStyle(e).opacity;
    if (Math.abs(o - want(e)) > 0.02) bad.push([e.getAttribute('class'), e.dataset.id || e.dataset.group || e.dataset.bar || '', e.dataset.state, o]);
  }
  for (const b of document.querySelectorAll('.bdg')) if (b.getAttribute('opacity') === '1' && +getComputedStyle(b).opacity < 0.99) bad.push(['badge', b.dataset.node || '', '', +getComputedStyle(b).opacity]);
  return bad;
}"""
OPACITY = "(id) => getComputedStyle(document.querySelector('.node[data-id=' + id + ']')).opacity"
CLOCK = "() => parseFloat(document.getElementById('clk').textContent)"
def box(pg, name):
    return pg.evaluate("(n) => { const r = document.querySelector('.group[data-group=' + n + '] rect'); return [+r.getAttribute('x'), +r.getAttribute('y'), +r.getAttribute('width'), +r.getAttribute('height')]; }", name)
def contains(v, b, pad=0.5):
    return v[0] <= b[0] + pad and v[1] <= b[1] + pad and v[0] + v[2] >= b[0] + b[2] - pad and v[1] + v[3] >= b[1] + b[3] - pad
def camera(pg):
    return pg.evaluate('() => window.__storyboard.camera()')

with sync_playwright() as p:
    b = launch(p)
    # 1. reduced motion on load: the picture is not empty
    ctx = b.new_context(reduced_motion='reduce', viewport={'width': 1280, 'height': 720})
    pg = ctx.new_page(); pg.goto(mono, wait_until='load'); pg.wait_for_timeout(250)
    assert pg.evaluate("() => document.querySelectorAll('.node[data-state=on]').length") > 0
    assert pg.evaluate(SETTLED) == [], ('reduced motion on load', pg.evaluate(SETTLED)[:4])
    assert pg.evaluate(CLOCK) == 0, 'the clock stays at 0 while paused'
    ctx.close()

    # 2. paused Next, Back, dots and go(): every step shows its opening finished; a ghost card is at its ghost opacity
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.goto(mono + '?paused', wait_until='load'); pg.wait_for_timeout(200)
    seen_ghost = False
    for key in ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'ArrowRight']:
        pg.keyboard.press(key); pg.wait_for_timeout(150)
        assert pg.evaluate(SETTLED) == [], (key, pg.evaluate(SETTLED)[:4])
        seen_ghost = seen_ghost or pg.evaluate("() => document.querySelectorAll('.node[data-state=ghost]').length") > 0
    assert seen_ghost, 'example 01 step 2 has ghost cards'
    pg.click('#dots button:nth-child(4)'); pg.wait_for_timeout(150)
    assert pg.evaluate(SETTLED) == [], 'a dot'
    pg.evaluate('() => window.__storyboard.go(1)'); pg.wait_for_timeout(150)
    assert pg.evaluate(SETTLED) == [], 'go()'
    assert pg.evaluate(CLOCK) == 0
    pg.close()

    # 3. a step that opens a closed boundary, and the camera after a paused Next into a zoomed step
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.goto(fx + '?step=1&paused&fit', wait_until='load'); pg.wait_for_timeout(200)
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(150)
    assert pg.evaluate(SETTLED) == [], pg.evaluate(SETTLED)[:4]
    assert pg.evaluate(OPACITY, 'gw') == '1', 'the card the step opens is shown'
    assert pg.evaluate("() => document.querySelector('.group[data-group=sys]').style.display") == ''
    pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(150)  # step 3 zooms into the container
    assert pg.evaluate(SETTLED) == [], pg.evaluate(SETTLED)[:4]
    cam = camera(pg)
    assert contains(cam, box(pg, 'ctr')), ('the camera is at the zoomed step', cam)
    svgW = pg.evaluate("() => document.getElementById('svg').getBoundingClientRect().width")
    assert svgW / cam[2] > 1.2, ('the camera is zoomed, not the whole picture', cam)
    # Play from the settled state: the opening is not replayed and the clock runs from 0
    pg.evaluate('() => window.__storyboard.play()')
    for _ in range(3):
        pg.wait_for_timeout(120)
        assert pg.evaluate("() => Math.min(...[...document.querySelectorAll('.node[data-state=on]')].map(e => +getComputedStyle(e).opacity))") > 0.99, 'a card dropped below its opacity on Play'
    clk = pg.evaluate(CLOCK)
    assert 0 < clk < 2, ('the clock runs from 0 on Play', clk)
    assert contains(camera(pg), box(pg, 'ctr')), 'the zoom is not replayed on Play'
    pg.close()

    # 4. an explicit t keeps that exact frame: the opening is still at its start at t=0, and the zoom has not begun
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.goto(fx + '?step=1&paused&t=0&fit', wait_until='load'); pg.wait_for_timeout(200)
    assert pg.evaluate(OPACITY, 'user') == '0', 'at t=0 the card is still fading in'
    assert camera(pg) == pg.evaluate('() => window.__storyboard.view()'), 'at t=0 the camera is the whole picture'
    pg.close()

    # 5. paused by URL without t: the opening is finished, the camera is at the step's target
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.goto(fx + '?step=1&paused&fit', wait_until='load'); pg.wait_for_timeout(200)
    assert pg.evaluate(OPACITY, 'user') == '1'
    assert contains(camera(pg), box(pg, 'sys'))
    pg.close()

    # 6. a boundary a click opens while paused shows its cards at full opacity, and the picture stays settled
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.goto(fx + '?step=1&paused&fit', wait_until='load'); pg.wait_for_timeout(200)
    pg.click('.group[data-group=sys] .hit'); pg.wait_for_timeout(300)
    assert pg.evaluate(OPACITY, 'gw') == '1', 'the card the click opens is at full opacity'
    assert pg.evaluate(SETTLED) == [], pg.evaluate(SETTLED)[:4]
    pg.close()
    b.close()
`;

test('a step that starts while paused shows its opening finished, the camera at its target, and keeps an explicit frame', (t) => {
  const mono = build(join(root, 'examples/01-monolith-to-services/spec.json'));
  const fx = build(join(root, 'tests/fixtures/closed-levels.json'));
  runPython(t, { modules: ['playwright'], source: PY, args: [mono, fx] });
});
