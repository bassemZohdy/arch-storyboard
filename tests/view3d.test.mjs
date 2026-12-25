// TASK-185: the 3D view, a button on layered and deployment pages (spec "features": ["3d"], or build --features 3d). Plain node
// tests build the pages; the page checks run in one browser through Python: Chrome by default, or the engine named by
// VIEW3D_BROWSER (chrome, firefox, webkit). VIEW3D_BROWSER_PATH names an engine executable of another Playwright build.
// Geometry is measured in screen space with getScreenCTM, never with getBoundingClientRect, which inflates rotated text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const example = (name) => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
const tmp = (name) => mkdtempSync(join(tmpdir(), `asb-185-${name}-`));
const specFile = (spec) => { const f = join(tmp('spec'), 'spec.json'); writeFileSync(f, JSON.stringify(spec)); return f; };
// Builds a page into a fresh folder; a build error fails the test with the build's own message.
const buildPage = (spec, flags = []) => {
  const out = tmp('page'), r = spawnSync(process.execPath, [BUILD, specFile(spec), out, ...flags], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return { out, html: readFileSync(join(out, 'index.html'), 'utf8') };
};
// Builds an example from its own folder, so a spec with calm finds its CALM file beside it.
const buildExample = (name, flags = []) => { const out = tmp('page'), r = spawnSync(process.execPath, [BUILD, join(root, 'examples', name, 'spec.json'), out, ...flags], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr + r.stdout); return { out, html: readFileSync(join(out, 'index.html'), 'utf8') }; };
const pageOf = (name) => join(buildExample(name, ['--features', '3d']).out, 'index.html');
// Layered (the default) and deployment examples: the diagrams the 3D view is for.
const LAYERED_OR_DEPLOYMENT = readdirSync(join(root, 'examples')).filter((d) => {
  const s = example(d);
  return s.diagram === undefined || s.diagram === 'layered' || s.diagram === 'deployment';
});

test('TASK-185 the feature is inlined only for "3d", and the page grows by at most 5 KB', () => {
  const plain = buildExample('01-monolith-to-services').html;
  const featured = buildExample('01-monolith-to-services', ['--features', '3d']).html;
  for (const word of ['view3d', 'L-3d', '3D view', 'speechSynthesis']) assert.ok(!plain.includes(word), `plain page has ${word}`);
  assert.ok(featured.includes('L-3d') && featured.includes('3D view'), 'the 3D page carries its wrapper and button');
  assert.ok(!featured.includes('speechSynthesis'), '3d alone adds no voice code');
  // A Windows checkout with core.autocrlf=true has CRLF sources, so each inlined line is one byte longer there.
  // Normalise to LF first, so the measure is the same as the published (LF) package on every platform.
  const lf = (html) => html.replace(/\r\n/g, '\n');
  const growth = Buffer.byteLength(lf(featured)) - Buffer.byteLength(lf(plain));
  assert.ok(growth > 0 && growth <= 5 * 1024, `page grew by ${growth} bytes`);
});

test('TASK-185 every layered and deployment example builds with --features 3d', () => {
  for (const name of LAYERED_OR_DEPLOYMENT) buildExample(name, ['--features', '3d']);
});

// Python helpers shared by the page checks: the engine from VIEW3D_BROWSER, each page opened at 1280 x 720.
const PRE = `
import os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import page_browser

ENGINE = os.environ.get('VIEW3D_BROWSER', 'chrome')

def open_page(pw, page_path, query=''):
    b = page_browser.launch_engine(pw, ENGINE)
    p = b.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    p.goto(Path(page_path).resolve().as_uri() + query)
    p.wait_for_function('window.__storyboard !== undefined')
    return b, p, errors

def frame(p):
    p.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))')

def G(p, expr):
    return p.evaluate("(() => {" + GEO + "return " + expr + ";})()")

def settle(p):
    p.wait_for_timeout(1300)
    frame(p)
`;

// Screen geometry in the page. A card body is its top face hulled with its visible side faces. Boundary titles are boxes too.
const GEO = `
const toScreen = (el, pts) => { const m = el.getScreenCTM(); return pts.map(([x, y]) => { const q = new DOMPoint(x, y).matrixTransform(m); return [q.x, q.y]; }); };
const boxQuad = (el) => { const b = el.getBBox(); return toScreen(el, [[b.x, b.y], [b.x + b.width, b.y], [b.x + b.width, b.y + b.height], [b.x, b.y + b.height]]); };
const hull = (ps) => { const p = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = []; for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1)); };
const overlaps = (A, B, tol = 0.5) => { for (const P of [A, B]) for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], nx = -(q[1] - p[1]), ny = q[0] - p[0];
  const pa = A.map((v) => v[0] * nx + v[1] * ny), pb = B.map((v) => v[0] * nx + v[1] * ny);
  if (Math.max(...pa) <= Math.min(...pb) + tol || Math.max(...pb) <= Math.min(...pa) + tol) return false; } return true; };
const shown = (g) => g.style.display !== 'none' && +getComputedStyle(g).opacity > 0.3;
const bodyOf = (g) => { const parts = [...boxQuad(g.querySelector('.card'))];
  for (const s of g.querySelectorAll('.side')) if (s.getAttribute('d')) parts.push(...boxQuad(s));
  return hull(parts); };
const viewOf = () => { const svg = document.querySelector('#svg'), v = svg.viewBox.baseVal; return toScreen(svg, [[v.x, v.y], [v.x + v.width, v.y], [v.x + v.width, v.y + v.height], [v.x, v.y + v.height]]); };
const inside = (ps, quad, tol = 1) => { const xs = quad.map((q) => q[0]), ys = quad.map((q) => q[1]); return ps.every(([x, y]) => x >= Math.min(...xs) - tol && x <= Math.max(...xs) + tol && y >= Math.min(...ys) - tol && y <= Math.max(...ys) + tol); };
const inPicture = (ps) => { const m = document.querySelector('#svg').getScreenCTM().inverse(), box = window.__storyboard.view3dBox(); return ps.every(([x, y]) => { const q = new DOMPoint(x, y).matrixTransform(m); return q.x >= box[0] - 1 && q.x <= box[0] + box[2] + 1 && q.y >= box[1] - 1 && q.y <= box[1] + box[3] + 1; }); };
const groupEl = (id) => document.querySelector('#L-groups .group[data-group="' + id + '"]');
const centre = (q) => [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length];
`;

const GEO_PY = `GEO = ${JSON.stringify(GEO)}\n`;

// Every layered and deployment page at each of its steps: the card bodies, badges and chips stay inside the picture, no card
// covers a boundary title, and no two top faces overlap.
const GEOMETRY_PY = PRE + GEO_PY + `
CHECK = "(() => {" + GEO + """
const view = viewOf(), nodes = [...document.querySelectorAll('#L-nodes .node')].filter(shown);
const bodies = nodes.map((g) => ({ id: g.dataset.id, body: bodyOf(g), top: boxQuad(g.querySelector('.card')) }));
const bad = [];
for (const b of bodies) if (!inPicture(b.body)) bad.push('card outside the picture: ' + b.id);
for (const e of document.querySelectorAll('#L-badges .bdg, #L-chips .chip')) {
  if (e.style.display === 'none' || +getComputedStyle(e).opacity <= 0.3) continue;
  if (!inPicture(boxQuad(e))) bad.push((e.classList.contains('bdg') ? 'badge' : 'chip') + ' leaves the picture');
}
for (const g of document.querySelectorAll('#L-groups .group')) {
  if (g.style.display === 'none' || g.dataset.state !== 'on' || g.querySelector('.head').style.display === 'none') continue;
  const title = boxQuad(g.querySelector('.head text'));
  for (const b of bodies) if (overlaps(b.body, title)) bad.push('card ' + b.id + ' covers the title of ' + g.dataset.group);
}
for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) if (overlaps(bodies[i].top, bodies[j].top)) bad.push('top faces overlap: ' + bodies[i].id + ' and ' + bodies[j].id);
return bad;
})()
"""
def run(page_path, label):
    with sync_playwright() as pw:
        b, p, errors = open_page(pw, page_path, '?paused&view=3d')
        assert p.evaluate('window.__storyboard.view3d()') is True
        for i in range(p.evaluate('window.__storyboard.total()')):
            p.evaluate('window.__storyboard.go(%d)' % i)
            frame(p)
            bad = p.evaluate(CHECK)
            assert not bad, label + ' step ' + str(i + 1) + ': ' + '; '.join(bad[:4])
        assert not errors, errors
        b.close()
for k, page in enumerate(sys.argv[1:]):
    run(page, 'page ' + str(k + 1))
print('ok ' + ENGINE)
`;

test('TASK-185 geometry: on every layered and deployment example the cards, badges and chips stay in the picture, no card covers a boundary title, and no two top faces overlap', (t) => {
  const pages = LAYERED_OR_DEPLOYMENT.map((name) => pageOf(name));
  const out = runPython(t, { modules: ['playwright'], source: GEOMETRY_PY, args: pages });
  if (out === null) return;
  assert.match(out, /^ok /m);
});

// Restore, time and play state, focus and errors. The flat SVG is compared as text.
const RESTORE_PY = PRE + `
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?paused&t=5.2&step=2')
    frame(p)
    p.focus('#next')
    before = p.evaluate('document.querySelector("#svg").outerHTML')
    clk = p.evaluate('document.querySelector("#clk").textContent')
    p.keyboard.press('3')
    p.wait_for_function('window.__storyboard.view3d() === true')
    assert p.get_attribute('#view3d', 'aria-pressed') == 'true'
    assert p.evaluate('document.querySelector("#clk").textContent') == clk, 'the time moved on 3D'
    assert p.evaluate('window.__storyboard.step()') == 2, 'the step changed on 3D'
    p.keyboard.press('3')
    p.wait_for_function('window.__storyboard.view3d() === false')
    after = p.evaluate('document.querySelector("#svg").outerHTML')
    assert before == after, 'the flat SVG changed after 3D on and off'
    assert p.evaluate('document.activeElement.id') == 'next', 'focus moved'
    assert not errors, errors
    b.close()
    print('ok ' + ENGINE)
`;

test('TASK-185 restore: 3D on and off gives back the flat SVG, keeps the time, the step and the focus, and logs no error', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: RESTORE_PY, args: [pageOf('04-smart-city-agent')] });
  if (r === null) return;
  assert.match(r, /^ok /m);
});

// Playing stays playing across the switch, and the clock keeps running.
// Probe helpers for the play check: one "diag" line per view, printed on success and carried in the failure message.
const PROBE_PY = `
diag = []
STATE_JS = """() => { const m = document.getAnimations().find((a) => a.effect && a.effect.target && a.effect.target.id === 'clock');
  return { clk: document.querySelector('#clk').textContent, step: window.__storyboard.step(), t: m ? Math.round(m.currentTime) : null,
    ps: m ? m.playState : null, pending: m ? m.pending : null }; }"""
RAF_JS = """() => new Promise((res) => { let n = 0, last = null, gap = 0; const t0 = performance.now();
  const f = (now) => { n++; if (last !== null) gap = Math.max(gap, now - last); last = now;
    if (now - t0 < 3000) requestAnimationFrame(f); else res({ n: n, gap: Math.round(gap) }); };
  requestAnimationFrame(f); })"""
def probe(p, name):
    s0 = p.evaluate(STATE_JS)
    raf = p.evaluate(RAF_JS)
    s1 = p.evaluate(STATE_JS)
    line = ('%s: rAF %d in 3 s, longest gap %d ms; clk %s -> %s; step %s -> %s; master t %s -> %s, playState %s -> %s, pending %s -> %s'
            % (name, raf['n'], raf['gap'], s0['clk'], s1['clk'], s0['step'], s1['step'], s0['t'], s1['t'],
               s0['ps'], s1['ps'], s0['pending'], s1['pending']))
    print('diag ' + line)
    diag.append(line)
    return s1
def must_move(p, name, s1):
    try:
        p.wait_for_function("""(a) => {
            const c = parseFloat(document.querySelector('#clk').textContent);
            return window.__storyboard.step() !== a[0] || c > a[1]; }""", arg=[s1['step'], float(s1['clk'].split()[0])], timeout=15000)
    except Exception:
        raise AssertionError(name + ': the clock did not move on within 15 s\\n' + '\\n'.join(diag))
    assert p.evaluate('window.__storyboard.playing()') is True, name + ': playing stopped'
`;

const PLAY_PY = PRE + PROBE_PY + `
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?step=2')
    # Each view is probed the same way: frames drawn in 3 s, the longest gap, and the clock and master animation at both ends.
    # The clock text is written once per drawn frame, so a fixed wait can span no frame on a slow machine; instead the clock is
    # waited for (15 s): later in the same step, or another step reached. A clock that really stopped times out and fails.
    assert p.evaluate('window.__storyboard.playing()') is True, 'playing stopped in the flat view'
    s1 = probe(p, 'flat')
    must_move(p, 'flat', s1)
    p.keyboard.press('3')
    p.wait_for_function('window.__storyboard.view3d() === true')
    assert p.evaluate('window.__storyboard.playing()') is True, 'playing stopped on 3D'
    s1 = probe(p, '3d')
    must_move(p, '3d', s1)
    assert p.evaluate('window.__storyboard.view3d()') is True, 'the view left 3D'
    assert not errors, errors
    b.close()
    print('ok')
`;

test('TASK-185 play: a playing story stays playing in 3D and its clock keeps running', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: PLAY_PY, args: [pageOf('04-smart-city-agent')] });
  if (r === null) return;
  for (const line of r.split(/\r?\n/).filter((l) => l.startsWith('diag '))) t.diagnostic(line.slice(5));
  assert.match(r, /^ok$/m);
});

// The keys and the URL: 3 toggles (not with Ctrl), ?view=3d opens in 3D, and aria-pressed follows.
const KEYS_PY = PRE + `
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?paused')
    assert p.get_attribute('#view3d', 'aria-pressed') == 'false'
    assert p.inner_text('#view3d') == '3D view'
    p.keyboard.press('Control+3')
    assert p.evaluate('window.__storyboard.view3d()') is False, 'Ctrl+3 toggled the view'
    p.keyboard.press('3')
    assert p.evaluate('window.__storyboard.view3d()') is True and p.get_attribute('#view3d', 'aria-pressed') == 'true'
    assert p.inner_text('#view3d') == '2D view'
    p.click('#view3d')
    assert p.evaluate('window.__storyboard.view3d()') is False and p.get_attribute('#view3d', 'aria-pressed') == 'false'
    b.close()
    b, p, errors = open_page(pw, sys.argv[1], '?view=3d')
    assert p.evaluate('window.__storyboard.view3d()') is True, '?view=3d did not open in 3D'
    assert p.get_attribute('#view3d', 'aria-pressed') == 'true'
    assert not errors, errors
    b.close()
    print('ok')
`;

test('TASK-185 keys: 3 toggles the view, Ctrl+3 does not, the button and aria-pressed follow, and ?view=3d opens in 3D', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: KEYS_PY, args: [pageOf('04-smart-city-agent')] });
  if (r === null) return;
  assert.match(r, /^ok$/m);
});

// Natural size: in 3D the picture is enlarged until card titles are at least as tall as in the flat view, and --vw comes back.
const NATURAL_PY = PRE + GEO_PY + `
TITLE = "(() => {" + GEO + r'''
const hs = [...document.querySelectorAll('#L-nodes .node')].filter((g) => shown(g) && g.querySelector('.t')).map((g) => {
  const t = g.querySelector('.t'), m = t.getScreenCTM(); return parseFloat(getComputedStyle(t).fontSize) * Math.abs(m.a * m.d - m.b * m.c) / Math.hypot(m.a, m.b); });
hs.sort((a, b) => a - b); return hs[Math.floor(hs.length / 2)];
})()
'''
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?paused')
    if p.evaluate('document.documentElement.classList.contains("natural")') is False:
        p.click('#fit')
    vw = p.evaluate('getComputedStyle(document.documentElement).getPropertyValue("--vw")')
    flat = p.evaluate(TITLE)
    p.evaluate('window.__storyboard.set3d(true)')
    frame(p)
    p3 = p.evaluate(TITLE)
    assert p3 >= flat * 0.98, 'card titles in 3D are %.2f px, flat %.2f px' % (p3, flat)
    p.evaluate('window.__storyboard.set3d(false)')
    frame(p)
    assert p.evaluate('getComputedStyle(document.documentElement).getPropertyValue("--vw")') == vw, '--vw not restored'
    assert not errors, errors
    b.close()
    print('ok flat %.2f 3d %.2f' % (flat, p3))
`;

test('TASK-185 natural size: in 3D the card titles are at least as tall as in the flat view, and --vw comes back', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: NATURAL_PY, args: [pageOf('04-smart-city-agent')] });
  if (r === null) return;
  assert.match(r, /^ok flat/m);
});

// A packet sits on its wire: at the same fraction of the wire's length as its offset-distance, on screen (3 px).
const PACKET_PY = PRE + GEO_PY + `
PK = "(() => {" + GEO + r'''
const pk = [...document.querySelectorAll('#L-packets .pk')].find((g) => g.style.display !== 'none' && +getComputedStyle(g).opacity > 0.8);
if (!pk) return null;
const trail = [...document.querySelectorAll('#L-trail path')][[...document.querySelectorAll('#L-packets .pk')].indexOf(pk)];
const len = trail.getTotalLength(), off = getComputedStyle(pk).offsetDistance;
const frac = off.endsWith('%') ? parseFloat(off) / 100 : parseFloat(off) / len;
const pt = trail.getPointAtLength(frac * len), [sx, sy] = toScreen(trail, [[pt.x, pt.y]])[0], r = pk.getBoundingClientRect();
return Math.hypot(sx - (r.left + r.width / 2), sy - (r.top + r.height / 2));
})()
'''
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?view=3d')
    worst = 0
    for i in range(int(sys.argv[2])):
        p.evaluate('window.__storyboard.go(%d)' % i)
        p.wait_for_timeout(450)
        p.evaluate('window.__storyboard.pause()')
        frame(p)
        dist = p.evaluate(PK)
        if dist is not None:
            worst = max(worst, dist)
            assert dist <= 3, 'packet %.1f px off its wire at step %d' % (dist, i + 1)
        p.evaluate('window.__storyboard.play()')
    assert not errors, errors
    b.close()
    print('ok worst %.2f' % worst)
`;

test('TASK-185 packets: in 3D a packet is on its wire, within 3 px, at each step of example 04', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: PACKET_PY, args: [pageOf('04-smart-city-agent'), String(example('04-smart-city-agent').steps.length)] });
  if (r === null) return;
  assert.match(r, /^ok worst/m);
});

// Zoom and clicked boxes (example 41, in 3D, fit): every zoom step frames its boundary, and a closed box that a click opens or
// closes frames or leaves its boundary. Once the camera has settled, the boundary lies inside the visible picture, and the view
// is never larger than the whole picture. A click on a closed box opens it, and a click on its title row closes it again.
const ZOOM_PY = PRE + GEO_PY + `
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?step=1&paused&fit&view=3d')
    fits = "(() => { const c = window.__storyboard.view3dBox(), v = document.querySelector('#svg').viewBox.baseVal; return v.width <= c[2] + 0.5 && v.height <= c[3] + 0.5; })()"
    def inside_now(gid):
        return p.evaluate("(() => {" + GEO + "return inside(boxQuad(groupEl(%s).querySelector('.box')), viewOf(), 1);})()" % json.dumps(gid))
    for pair in sys.argv[2:]:
        i, gid = pair.split(':')
        p.evaluate('window.__storyboard.go(%d)' % int(i))
        frame(p)
        assert inside_now(gid), 'the boundary %s is outside the picture at zoom step %s' % (gid, int(i) + 1)
        assert p.evaluate(fits), 'the view at zoom step %s is larger than the picture' % (int(i) + 1)
    p.evaluate('window.__storyboard.go(0)')
    frame(p)
    def click_box(gid, sel):
        c = p.evaluate("(() => {" + GEO + "return centre(boxQuad(groupEl(%s).querySelector('%s')));})()" % (json.dumps(gid), sel))
        p.mouse.click(c[0], c[1])
        settle(p)
    assert G(p, "groupEl('system').dataset.closed") == 'true' and G(p, "groupEl('agent').dataset.closed") == 'true', 'the boxes are not closed at step 1'
    click_box('system', '.box')
    assert G(p, "groupEl('system').dataset.closed") == 'false', 'a click did not open system'
    assert inside_now('system') and p.evaluate(fits), 'the opened system box is outside the picture or the view is too big'
    click_box('agent', '.box')
    assert G(p, "groupEl('agent').dataset.closed") == 'false', 'a click did not open agent'
    assert inside_now('agent') and p.evaluate(fits), 'the opened agent box is outside the picture or the view is too big'
    click_box('agent', '.hit')
    assert G(p, "groupEl('agent').dataset.closed") == 'true', 'a click on the title row did not close agent'
    click_box('system', '.hit')
    assert G(p, "groupEl('system').dataset.closed") == 'true', 'a click on the title row did not close system'
    p.evaluate('window.__storyboard.go(0)')
    frame(p)
    assert not errors, errors
    b.close()
    print('ok')
`;

test('TASK-185 zoom and closed boxes: every zoom step of example 41 frames its boundary in 3D, and a closed box opened or closed by click stays in the picture', (t) => {
  const spec = example('41-agent-c4-levels');
  const pairs = spec.steps.map((s, i) => (s.zoom ? `${i}:${s.zoom}` : null)).filter(Boolean);
  assert.ok(pairs.length >= 1, 'example 41 has a zoom step');
  const r = runPython(t, { modules: ['playwright'], source: ZOOM_PY.replace('import os, sys', 'import os, sys, json'), args: [pageOf('41-agent-c4-levels'), ...pairs] });
  if (r === null) return;
  assert.match(r, /^ok$/m);
});

// Folding in 3D: a folded boundary hides its cards, their badges and chips, and the wires end at its strip; unfolding brings all back.
const FOLD_PY = PRE + GEO_PY + `
STATE = "(() => {" + GEO + r'''
const id = arguments[0], g = DATA.groups.find((x) => x.id === id), x0 = [];
const hidden = g.members.every((m) => document.querySelector('.node[data-id="' + m + '"]').style.display === 'none');
const badges = [...document.querySelectorAll('#L-badges .bdg')].filter((e) => e.style.display !== 'none' && +getComputedStyle(e).opacity > 0.3).length;
const box = boxQuad(groupEl(id).querySelector('.box')), xs = box.map((q) => q[0]), ys = box.map((q) => q[1]);
const a = Math.min(...xs) + 3, b = Math.max(...xs) - 3, c = Math.min(...ys) + 3, d = Math.max(...ys) - 3;
let cut = 0;
for (const e of document.querySelectorAll('#L-edges .edge')) {
  if (e.style.display === 'none') continue;
  const path = e.querySelector('path'), L = path.getTotalLength();
  for (const [x, y] of [path.getPointAtLength(0), path.getPointAtLength(L)].map((p) => toScreen(path, [[p.x, p.y]])[0])) if (x > a && x < b && y > c && y < d) cut++;
}
return { hidden, badges, cut };
})()
'''
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?paused&step=3&view=3d')
    before = p.evaluate(STATE.replace('arguments[0]', json.dumps(sys.argv[2])))
    assert before['hidden'] is False
    c = p.evaluate("(() => {" + GEO + "return centre(boxQuad(groupEl(%s).querySelector('.hit')));})()" % json.dumps(sys.argv[2]))
    p.mouse.click(c[0], c[1])
    frame(p)
    folded = p.evaluate(STATE.replace('arguments[0]', json.dumps(sys.argv[2])))
    assert folded['hidden'] is True, 'the folded cards are still shown'
    assert folded['badges'] < before['badges'], 'the badges did not go with the cards'
    assert folded['cut'] == 0, '%d wires end inside the folded boundary' % folded['cut']
    c = p.evaluate("(() => {" + GEO + "return centre(boxQuad(groupEl(%s).querySelector('.hit')));})()" % json.dumps(sys.argv[2]))
    p.mouse.click(c[0], c[1])
    frame(p)
    back = p.evaluate(STATE.replace('arguments[0]', json.dumps(sys.argv[2])))
    assert back['hidden'] is False and back['badges'] == before['badges'], 'the cards or badges did not come back'
    assert not errors, errors
    b.close()
    print('ok')
`;

test('TASK-185 folding: in 3D a folded boundary hides its cards, badges and wires end at its strip; unfolding brings them back', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: FOLD_PY.replace('import os, sys', 'import os, sys, json'), args: [pageOf('04-smart-city-agent'), 'proxies'] });
  if (r === null) return;
  assert.match(r, /^ok$/m);
});

// Badges and chips sit on the raised cards: the three layers carry the same lift, and it is not zero in 3D.
const LIFT_PY = PRE + GEO_PY + `
LIFTS = "(() => {" + GEO + r'''
const lift = (sel) => { const m = /matrix\\(([^)]+)\\)/.exec(getComputedStyle(document.querySelector(sel)).transform); if (!m) return null; const v = m[1].split(',').map(Number); return [v[4], v[5]]; };
return { nodes: lift('#L-nodes'), badges: lift('#L-badges'), chips: lift('#L-chips') };
})()
'''
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?paused&step=1&view=3d')
    p.wait_for_timeout(100)
    for t_ in [1, 2, 3, 4, 5]:
        p.evaluate("(() => { const s = document.querySelector('#seek'); s.value = %d; s.dispatchEvent(new Event('input')); })()" % (t_ * 100))
        frame(p)
    lifts = p.evaluate(LIFTS)
    assert lifts['nodes'] and abs(lifts['nodes'][0]) + abs(lifts['nodes'][1]) > 1, 'the cards are not raised: %r' % lifts
    assert lifts['badges'] == lifts['nodes'] and lifts['chips'] == lifts['nodes'], 'badges or chips are not lifted with the cards: %r' % lifts
    p.evaluate('window.__storyboard.set3d(false)')
    frame(p)
    flat = p.evaluate(LIFTS)
    assert all(v in (None, [0, 0]) for v in flat.values()), 'the flat page is lifted: %r' % flat
    assert not errors, errors
    b.close()
    print('ok')
`;

test('TASK-185 badges and chips: they sit on their raised cards (the same lift as the cards), and flat pages have none', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: LIFT_PY, args: [pageOf('04-smart-city-agent')] });
  if (r === null) return;
  assert.match(r, /^ok$/m);
});

// Side faces: a changed card's faces and a selected card's faces have their own fills (not the normal ones), and a card that is
// off hides its faces with it.
const FILL_PY = PRE + GEO_PY + `
FILLS = "(() => {" + GEO + r'''
const fillOf = (g) => getComputedStyle(g.querySelector('.sa')).fill;
const nodes = [...document.querySelectorAll('#L-nodes .node')];
const normal = nodes.find((g) => shown(g) && !g.classList.contains('changed') && !g.classList.contains('sel'));
const changed = nodes.find((g) => shown(g) && g.classList.contains('changed'));
const off = nodes.find((g) => g.dataset.state === 'off');
return { normal: normal && fillOf(normal), changed: changed && fillOf(changed), off: off && getComputedStyle(off).opacity, normalId: normal && normal.dataset.id, offId: off && off.dataset.id };
})()
'''
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?paused&view=3d')
    found, off_seen = None, None
    for i in range(p.evaluate('window.__storyboard.total()')):
        p.evaluate('window.__storyboard.go(%d)' % i)
        frame(p)
        f = p.evaluate(FILLS)
        if f['off'] is not None: off_seen = f['off']
        if found is None and f['changed'] and f['normal']: found = (i, f)
    assert found, 'no step shows a changed card beside a normal one'
    f = found[1]
    assert f['changed'] != f['normal'], 'a changed card has the normal side fill: %s' % f['changed']
    assert off_seen == '0', 'an off card is not hidden: opacity %s' % off_seen
    p.evaluate('window.__storyboard.go(%d)' % found[0])
    frame(p)
    p.evaluate("window.__storyboard.showCard(%s)" % json.dumps(f['normalId']))
    frame(p)
    selected = p.evaluate("(() => { const g = document.querySelector('#L-nodes .node[data-id=" + json.dumps(f['normalId']) + "]'); return getComputedStyle(g.querySelector('.sa')).fill; })()")
    assert selected != f['normal'], 'a selected card has the normal side fill: %s' % selected
    p.evaluate('window.__storyboard.hideCard()')
    assert not errors, errors
    b.close()
    print('ok')
`;

test('TASK-185 side faces: changed and selected cards have their own fills, and an off card hides its faces', (t) => {
  const r = runPython(t, { modules: ['playwright'], source: FILL_PY.replace('import os, sys', 'import os, sys, json'), args: [pageOf('04-smart-city-agent')] });
  if (r === null) return;
  assert.match(r, /^ok$/m);
});

// Docking: for every card of example 04 the panel opens beside it and does not cover it, in 3D.
const DOCK_PY = PRE + GEO_PY + `
DOCK = "(() => {" + GEO + r'''
const id = arguments[0], panel = document.querySelector('#panel').getBoundingClientRect(), r = [[panel.left, panel.top], [panel.right, panel.top], [panel.right, panel.bottom], [panel.left, panel.bottom]];
const g = document.querySelector('#L-nodes .node[data-id="' + id + '"]');
return overlaps(bodyOf(g), r, 0.5) ? 'covers' : 'clear';
})()
'''
with sync_playwright() as pw:
    b, p, errors = open_page(pw, sys.argv[1], '?paused&view=3d')
    p.evaluate('window.__storyboard.go(%d)' % (int(sys.argv[2]) - 1))
    frame(p)
    ids = sys.argv[3].split(',')
    for cid in ids:
        p.evaluate('window.__storyboard.showCard(%s)' % json.dumps(cid))
        frame(p)
        assert p.evaluate('window.__storyboard.card()') == cid, 'card %s did not open' % cid
        res = p.evaluate(DOCK.replace('arguments[0]', json.dumps(cid)))
        assert res == 'clear', 'the panel covers card %s' % cid
        p.evaluate('window.__storyboard.hideCard()')
    assert not errors, errors
    b.close()
    print('ok ' + str(len(ids)))
`;

test('TASK-185 panel: in 3D the card panel docks beside every card of example 04 and does not cover it', (t) => {
  const spec = example('04-smart-city-agent');
  const r = runPython(t, { modules: ['playwright'], source: DOCK_PY.replace('import os, sys', 'import os, sys, json'), args: [pageOf('04-smart-city-agent'), String(spec.steps.length), spec.nodes.map((n) => n.id).join(',')] });
  if (r === null) return;
  assert.match(r, /^ok \d+$/m);
});
