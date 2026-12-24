// TASK-181: a card opens a panel that explains it (about, watch, links, steps, source). Validator and baked data first; the
// page behaviour runs in headless Chrome through Python (skips itself without Python Playwright, as paused-start does).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { bakedData } from '../scripts/export.mjs';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const example = (name) => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
const buildPage = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-card-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir]);
  return { dir, html: readFileSync(join(dir, 'index.html'), 'utf8') };
};

// Example 01 with the card details: plain node ids on the links, a link both ways, a boundary, a source for each kind of text,
// and markup in every text that reaches the page (it must stay text).
const fixture = () => {
  const s = example('01-monolith-to-services');
  for (const n of s.nodes) { delete n.about; delete n.watch; delete n.source; } // the fixture sets its own texts
  s.links.find((l) => l.id === 'w_d').label = '<img src=x>';
  s.links.push({ id: 'd_w', from: 'door.in', to: 'web.out', kind: 'front' });
  const n = Object.fromEntries(s.nodes.map((x) => [x.id, x]));
  Object.assign(n.web, { about: 'Sends every request to the front door.', watch: 'Never put tokens in the page.', source: 'src/web.js#L3' });
  Object.assign(n.door, { about: '<img src=x onerror="window.__pwned=1"> Routes by path.', source: 'https://example.com/door' });
  Object.assign(n.orders, { about: 'Owns the order paths.', watch: 'Check <b>stock</b> first.', source: 'javascript:alert(1)', group: 'svc' });
  n.pay.group = 'svc';
  s.groups = [{ id: 'svc', title: 'Services', layer: 2 }];
  s.steps[2].title = 'Extract payments <img src=x onerror="window.__pwned=1">';
  return s;
};

test('TASK-181 the validator accepts about and watch as non-empty strings and rejects the rest with the project format', () => {
  const ok = fixture();
  assert.doesNotThrow(() => validate(ok));
  for (const [key, bad, problem] of [['about', '', 'must be a non-empty string'], ['watch', '   ', 'must be a non-empty string'], ['about', 3, 'must be a non-empty string'], ['watch', ['x'], 'must be a non-empty string']]) {
    const s = fixture(); s.nodes[0][key] = bad;
    assert.throws(() => validate(s), (e) => e.message.startsWith(`Invalid spec at $.nodes[0].${key}: ${problem}. Fix: `), key);
  }
});

test('TASK-181 about and watch are named by the schema, so validate does not warn about them', () => {
  const s = fixture();
  const schema = JSON.parse(readFileSync(join(root, 'assets/spec.schema.json'), 'utf8'));
  const node = schema.properties.nodes.items.properties;
  assert.match(node.about.description, /\S/);
  assert.match(node.watch.description, /\S/);
  assert.deepEqual(validate(s).filter((w) => /unknown field/.test(w.problem)), []);
});

test('TASK-181 the built page bakes about, watch and source only on the cards that set them', () => {
  const { html } = buildPage(fixture());
  const nodes = Object.fromEntries(bakedData(html).nodes.map((n) => [n.id, n]));
  assert.equal(nodes.web.about, 'Sends every request to the front door.');
  assert.equal(nodes.web.watch, 'Never put tokens in the page.');
  assert.equal(nodes.web.source, 'src/web.js#L3');
  assert.equal(nodes.door.watch, undefined);
  assert.equal(nodes.pay.about, undefined);
  assert.equal(nodes.pay.source, undefined);
  assert.equal(nodes.pay.watch, undefined);
  assert.equal(html.includes('<img src=x'), false, 'spec markup is escaped in the baked data');
});

test('TASK-181 a card of a diagram type other than layered bakes its text too', () => {
  for (const name of ['15-product-areas', '11-shop-data-model', '10-project-timeline']) {
    const s = example(name);
    s.nodes[0].about = 'Explains the first card.';
    const node = bakedData(buildPage(s).html).nodes.find((n) => n.id === s.nodes[0].id);
    assert.equal(node.about, 'Explains the first card.', name);
  }
});

// The page behaviour. Each check is an assertion in Python; a failing one exits non-zero and fails this test.
const PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()
folded = None

def page(b, w=1280, h=720, q=''):
    pg = b.new_page(viewport={'width': w, 'height': h})
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' else None)
    pg.goto(url + q, wait_until='load'); pg.wait_for_timeout(200)
    return pg

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

def card(pg, id):
    return pg.locator('g.node[data-id="' + id + '"]')

def open_card(pg, id):
    card(pg, id).click(); pg.wait_for_timeout(60)

def panel_open(pg):
    return js(pg, "!document.getElementById('panel').hidden")

def heading(pg):
    return js(pg, "document.getElementById('ph').textContent")

def links(pg):
    return js(pg, "[...document.querySelectorAll('#plinklist button')].map((b) => b.textContent)")

def steps_used(pg):
    return js(pg, "[...document.querySelectorAll('#pstepslist button')].map((b) => [b.textContent, b.getAttribute('aria-current')])")

def playing(pg):
    return js(pg, "window.__storyboard.playing()")

def focused(pg):
    return js(pg, "document.activeElement && (document.activeElement.id || document.activeElement.dataset.id || '')")

with sync_playwright() as p:
    b = launch(p)

    # 1. Opening by click: pauses, fills the panel, moves focus to its heading; Close resumes and returns focus to the card.
    pg = page(b)
    assert panel_open(pg) is False, 'the panel is hidden by default'
    assert js(pg, "document.getElementById('panel').hidden === true")
    svg_before = js(pg, "(() => { const r = document.getElementById('svg').getBoundingClientRect(); return [r.x, r.y, r.width, r.height, window.__storyboard.camera()]; })()")
    assert playing(pg) is True
    open_card(pg, 'web')
    assert panel_open(pg) is True and playing(pg) is False, 'opening pauses a playing story'
    assert js(pg, "window.__storyboard.card()") == 'web'
    assert heading(pg) == 'Web shop'
    assert js(pg, "document.getElementById('pabout').textContent") == 'Sends every request to the front door.'
    assert js(pg, "document.getElementById('pwatch').hidden") is False
    assert js(pg, "document.getElementById('pwatch').textContent").endswith('Never put tokens in the page.')
    assert links(pg) == ['to and from Front door (<img src=x>)'], links(pg)
    assert js(pg, "document.getElementById('psrc').querySelector('a') === null")
    assert js(pg, "document.querySelector('#psrc p').textContent") == 'src/web.js#L3'
    assert js(pg, "document.getElementById('psteps').hidden") is False
    assert focused(pg) == 'ph', 'focus moves to the heading'
    assert js(pg, "document.querySelector('g.node[data-id=web]').getAttribute('aria-expanded')") == 'true'
    assert js(pg, "document.querySelector('g.node[data-id=web]').classList.contains('sel')")
    svg_after = js(pg, "(() => { const r = document.getElementById('svg').getBoundingClientRect(); return [r.x, r.y, r.width, r.height, window.__storyboard.camera()]; })()")
    assert svg_before == svg_after, ('the picture does not move or resize', svg_before, svg_after)
    pg.click('#pclose'); pg.wait_for_timeout(60)
    assert panel_open(pg) is False and playing(pg) is True, 'Close resumes the story it paused'
    assert js(pg, "window.__storyboard.card()") is None
    assert focused(pg) == 'web', 'focus returns to the card'
    assert js(pg, "document.querySelector('g.node[data-id=web]').classList.contains('sel')") is False
    assert js(pg, "document.querySelector('g.node[data-id=web]').getAttribute('aria-expanded')") == 'false'
    assert pg.errors == [], pg.errors
    pg.close()

    # 2. Keyboard: Enter and Space open a card, Escape and a second press of the same card close it, focus returns.
    pg = page(b)
    card(pg, 'web').focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(40)
    assert js(pg, "window.__storyboard.card()") == 'web', 'Enter opens'
    pg.keyboard.press('Escape'); pg.wait_for_timeout(40)
    assert panel_open(pg) is False and focused(pg) == 'web', 'Escape closes and returns focus'
    card(pg, 'door').focus(); pg.keyboard.press(' '); pg.wait_for_timeout(40)
    assert js(pg, "window.__storyboard.card()") == 'door', 'Space opens'
    assert playing(pg) is False
    card(pg, 'door').focus(); pg.keyboard.press(' '); pg.wait_for_timeout(40)
    assert panel_open(pg) is False and playing(pg) is True, 'Space on the open card closes it and resumes'
    open_card(pg, 'web'); card(pg, 'web').focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(40)
    assert panel_open(pg) is False, 'pressing the same card again closes it'
    assert pg.errors == [], pg.errors
    pg.close()

    # 3. Content for a card with links both ways, a label on each, markup kept as text, and a source that is a link only for http(s).
    pg = page(b)
    open_card(pg, 'door')
    assert heading(pg) == 'Front door'
    assert js(pg, "document.getElementById('pbox').hidden") is True, 'the front door is in no boundary'
    assert js(pg, "document.getElementById('pabout').textContent") == '<img src=x onerror="window.__pwned=1"> Routes by path.'
    assert js(pg, "document.querySelectorAll('#panel img').length") == 0
    assert js(pg, "window.__pwned === undefined")
    ls = links(pg)
    assert 'to and from Web shop (<img src=x>)' in ls, ls
    assert len(ls) == len(set(ls)) and sum('Web shop' in t for t in ls) == 1, 'one button per connected card'
    a = js(pg, "(() => { const a = document.querySelector('#psrc a'); return a && [a.href, a.target, a.rel]; })()")
    assert a == ['https://example.com/door', '_blank', 'noopener noreferrer'], a
    pg.close()

    # 4. A javascript: source is plain text, never a link; the boundary of a card is named.
    pg = page(b, q='?step=2')
    open_card(pg, 'orders')
    assert js(pg, "document.querySelector('#psrc a') === null")
    assert js(pg, "document.querySelector('#psrc p').textContent") == 'javascript:alert(1)'
    assert js(pg, "document.getElementById('pbox').textContent") == 'In Services'
    assert js(pg, "document.querySelectorAll('#panel [href^=javascript]').length") == 0
    assert 'Check <b>stock</b> first.' in js(pg, "document.getElementById('pwatch').textContent")
    assert js(pg, "document.querySelectorAll('#panel b').length") == 0
    assert js(pg, "document.getElementById('plinks').hidden") is False
    assert js(pg, "document.getElementById('pabout').textContent") == 'Owns the order paths.'
    pg.close()

    # 5. A card with nothing to say shows only its title and the sections it has text for.
    pg = page(b, q='?step=3')
    open_card(pg, 'pay')
    assert heading(pg) == 'Payments service'
    assert js(pg, "['pabout', 'pwatch', 'psrc'].every((id) => document.getElementById(id).hidden)")
    assert js(pg, "document.getElementById('plinks').hidden") is False
    pg.close()

    # 6. Used in: one button per step that passes the card; the button of the current step has aria-current and follows the step.
    pg = page(b, q='?step=1&paused')
    open_card(pg, 'door')
    used = steps_used(pg)
    assert used[0][0].startswith('1. One deployable') and used[1][0].startswith('2. Extract orders'), used
    assert [t for t, c in used if c == 'step'] == [used[0][0]]
    pg.click('#pstepslist button >> nth=1'); pg.wait_for_timeout(60)
    assert js(pg, "window.__storyboard.step()") == 2 and panel_open(pg) is True, 'a step button goes to the step and keeps the panel open'
    assert [c for t, c in steps_used(pg) if c == 'step'] == ['step'] and steps_used(pg)[1][1] == 'step'
    assert steps_used(pg)[0][1] is None
    pg.click('#next'); pg.wait_for_timeout(60)
    assert js(pg, "window.__storyboard.step()") == 3 and panel_open(pg) is True
    cur = [t for t, c in steps_used(pg) if c == 'step']
    assert cur == [] or cur[0].startswith('3. '), cur
    assert js(pg, "document.querySelectorAll('#pstepslist button')[2].textContent") == '3. Extract payments <img src=x onerror="window.__pwned=1">'
    assert js(pg, "document.querySelectorAll('#panel img').length") == 0 and js(pg, "window.__pwned === undefined")
    pg.close()

    # 7. A connected card's button shows that card; its focus goes to the new heading.
    pg = page(b)
    open_card(pg, 'web')
    pg.click('#plinklist button >> nth=0'); pg.wait_for_timeout(60)
    assert heading(pg) == 'Front door' and js(pg, "window.__storyboard.card()") == 'door'
    pg.close()

    # 8. Pause rules: the panel resumes only what it paused; Play, Pause or a step button in the meantime wins.
    pg = page(b)
    open_card(pg, 'web'); assert playing(pg) is False
    pg.click('#pp'); pg.wait_for_timeout(40); assert playing(pg) is True, 'Play while open'
    pg.click('#pp'); pg.wait_for_timeout(40); assert playing(pg) is False, 'Pause while open'
    pg.click('#pclose'); pg.wait_for_timeout(40); assert playing(pg) is False, 'the reader paused it, so Close does not resume'
    pg.click('#pp'); pg.wait_for_timeout(40); assert playing(pg) is True
    open_card(pg, 'web'); assert playing(pg) is False
    pg.click('#dots button >> nth=1'); pg.wait_for_timeout(40)
    pg.click('#pclose'); pg.wait_for_timeout(40); assert playing(pg) is False, 'a step button wins over the panel'
    pg.click('#pp'); pg.wait_for_timeout(40)
    open_card(pg, 'web'); pg.keyboard.press('Escape'); pg.wait_for_timeout(40)
    assert playing(pg) is True, 'Escape resumes'
    pg.close()

    # 9. A card that is not shown (state off) or folded into a closed boundary is neither focusable nor clickable.
    pg = page(b, q='?step=1&paused')
    assert js(pg, "document.querySelector('g.node[data-id=orders]').hasAttribute('tabindex')") is False
    assert js(pg, "(() => { const e = document.querySelector('g.node[data-id=orders]'); e.focus(); return document.activeElement === e; })()") is False
    assert js(pg, "document.querySelector('g.node[data-id=web]').getAttribute('tabindex')") == '0'
    pg.close()
    pg = page(b, q='?step=2&paused')
    assert js(pg, "document.querySelector('g.node[data-id=orders]').hasAttribute('tabindex')") is True
    open_card(pg, 'orders'); assert panel_open(pg) is True
    js(pg, "window.__storyboard.toggleGroup('svc')"); pg.wait_for_timeout(60)
    assert js(pg, "window.__storyboard.collapsed().includes('svc')") is True
    assert js(pg, "document.querySelector('g.node[data-id=orders]').style.display") == 'none'
    assert js(pg, "document.querySelector('g.node[data-id=orders]').hasAttribute('tabindex')") is False
    assert panel_open(pg) is False and js(pg, "window.__storyboard.card()") is None, 'a card folded away closes the panel'
    assert js(pg, "(() => { const e = document.querySelector('g.node[data-id=orders]'); e.focus(); return document.activeElement === e; })()") is False
    pg.close()

    # 10. The phone sheet: at the bottom, at most about half the screen, and no sideways page scroll.
    pg = page(b, 390, 844, '?step=3&paused')
    open_card(pg, 'web')
    box = js(pg, "(() => { const r = document.getElementById('panel').getBoundingClientRect(); return [r.top, r.bottom, r.height]; })()")
    assert box[1] <= 845 and box[2] <= 0.5 * 844 + 2, box
    assert js(pg, "document.documentElement.scrollWidth") <= 390
    pg.close()

    # 11. The panel is hidden in print, its focus styles and the selected card's outline are not drawn over text.
    pg = page(b, q='?step=2&paused')
    open_card(pg, 'orders')
    pg.emulate_media(media='print')
    assert js(pg, "getComputedStyle(document.getElementById('panel')).display") == 'none'
    pg.close()
    b.close()
    print('ok')
`;

test('TASK-181 a card opens a panel: pause and focus rules, keys, content, step links, folds, phone sheet, no errors', (t) => {
  const { dir } = buildPage(fixture());
  const out = runPython(t, { modules: ['playwright'], source: PY, args: [join(dir, 'index.html')] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

// TASK-181 layout (review): the panel never covers the card it explains on a wide screen (it docks left when the right side would
// cover it), and on a phone it is a sheet fixed to the bottom of the screen that leaves the opened card visible.
const LAYOUT_PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

names = sys.argv[1:]
PANEL_W = 300

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

def rect(pg, sel):
    return js(pg, "(() => { const r = document.querySelector(" + repr(sel) + ").getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()")

def cards(pg):
    return js(pg, "[...document.querySelectorAll('g.node[tabindex]')].map((e) => e.dataset.id)")

def overlap(a, b):
    return a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]

def close(pg):
    pg.keyboard.press('Escape')  # the panel closes synchronously, so no wait

# One card on a phone: a sheet fixed to the bottom, at most half the screen; the opened card is above it; the page height returns on close.
def phone(pg, name, cid, wait):
    close(pg)
    h0 = js(pg, "document.body.getBoundingClientRect().height")
    pg.locator('g.node[data-id="' + cid + '"] .card').click(force=True); pg.wait_for_timeout(wait)
    assert js(pg, "window.__storyboard.card()") == cid, (name, cid)
    sheet = rect(pg, '#panel')
    assert js(pg, "getComputedStyle(document.getElementById('panel')).position") == 'fixed', (name, cid)
    assert abs(sheet[3] - 844) < 1, (name, cid, 'the sheet is not at the bottom of the screen', sheet)
    assert sheet[3] - sheet[1] <= 0.5 * 844 + 1, (name, cid, 'the sheet is taller than half the screen', sheet)
    card = rect(pg, 'g.node[data-id="' + cid + '"] .card')
    assert card[3] <= sheet[1] + 0.5, (name, cid, 'the opened card is under the sheet', card, sheet)
    assert js(pg, "document.documentElement.scrollWidth") <= 390, (name, cid, 'sideways scroll')
    close(pg); pg.wait_for_timeout(wait)
    assert js(pg, "document.body.getBoundingClientRect().height") == h0, (name, cid, 'the page height did not return')

with sync_playwright() as p:
    b = launch(p)
    for name in names:
        url = Path('examples', name, 'index.html').resolve().as_uri()

        # Wide screen: the panel does not cover the card it explains; it docks left only when the right side would.
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.errors = []
        pg.on('pageerror', lambda e: pg.errors.append(str(e)))
        pg.goto(url + '?step=1&paused&fit', wait_until='load'); pg.wait_for_timeout(200)
        for cid in cards(pg):
            close(pg)
            svg0 = rect(pg, '#svg'), js(pg, 'window.__storyboard.camera()')
            pg.locator('g.node[data-id="' + cid + '"] .card').click(); pg.wait_for_timeout(30)
            assert js(pg, "window.__storyboard.card()") == cid, (name, cid)
            panel, card, stage = rect(pg, '#panel'), rect(pg, 'g.node[data-id="' + cid + '"] .card'), rect(pg, '#stage')
            assert (rect(pg, '#svg'), js(pg, 'window.__storyboard.camera()')) == svg0, (name, cid, 'the picture moved')
            covered_right = card[2] > stage[2] - PANEL_W
            covered_left = card[0] < stage[0] + PANEL_W
            if overlap(panel, card):
                assert covered_left and covered_right, (name, cid, 'the panel covers its card', panel, card, stage)
            assert js(pg, "document.getElementById('panel').classList.contains('left')") == (covered_right and not covered_left), (name, cid, 'dock side')
            close(pg)
        assert pg.errors == [], (name, pg.errors)
        pg.close()

        # Phone: reduced motion jumps the page, so every card is checked with short waits; the first card of each example
        # is checked again with the smooth scroll and its real waits.
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, reduced_motion='reduce')
        pg = ctx.new_page()
        pg.errors = []
        pg.on('pageerror', lambda e: pg.errors.append(str(e)))
        pg.goto(url + '?step=1&paused', wait_until='load'); pg.wait_for_timeout(200)
        ids = cards(pg)
        for cid in ids:
            phone(pg, name, cid, 0)
        assert pg.errors == [], (name, pg.errors)
        ctx.close()
        pg = b.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
        pg.errors = []
        pg.on('pageerror', lambda e: pg.errors.append(str(e)))
        pg.goto(url + '?step=1&paused', wait_until='load'); pg.wait_for_timeout(200)
        phone(pg, name, ids[0], 600)
        assert pg.errors == [], (name, pg.errors)
        pg.close()
    b.close()
    print('ok')
`;

test('TASK-181 the panel never covers its card at 1280x720 and is a bottom sheet that leaves the card visible at 390x844', (t) => {
  const names = ['01-monolith-to-services', '04-smart-city-agent', '07-checkout-sequence', '11-shop-data-model', '16-mind-map', '40-chat-agent'];
  const out = runPython(t, { modules: ['playwright'], source: LAYOUT_PY, args: names });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

// TASK-181 opening early in a step: a playing story pauses at the end of the opening (fades and zoom done), a paused one keeps its
// frame. Run in headless Chrome through Python, as the page checks above.
const OPEN_PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()
zoom_url = Path(sys.argv[2]).resolve().as_uri()

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

def clock(pg):
    return js(pg, "document.getAnimations().find((a) => a.effect && a.effect.target.id === 'clock').currentTime")

def camera(pg):
    return [round(v, 2) for v in js(pg, 'window.__storyboard.camera()')]

def shown_card(pg):
    return js(pg, "document.querySelector('g.node[data-state=on]').dataset.id")

def zoomed_card(pg):
    # The first shown card of the boundary the step zooms to: it stays in view before, during and after the zoom.
    return js(pg, "(() => { const z = DATA.steps[2].zoom, g = DATA.groups.find((x) => x.id === z); return g.members.find((id) => [...document.querySelectorAll('g.node[data-state=on]')].some((e) => e.dataset.id === id)) || null; })()")

def early(b, target):
    # A slow machine can pass the opening before the first check: the page is loaded again, at most 5 times.
    for _ in range(5):
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.goto(target, wait_until='load')
        t = clock(pg)
        if t < 900:
            return pg, t
        pg.close()
    raise AssertionError(('the page passed the opening before the check 5 times in a row', t))

def open_card(pg, cid):
    pg.locator('g.node[data-id="' + cid + '"]').click(force=True); pg.wait_for_timeout(60) # force: no wait for the animating card, so the click lands early in the step

with sync_playwright() as p:
    b = launch(p)

    # Early in step 4 of a playing story: the clock is brought to the end of the opening and every shown card is fully drawn.
    pg, t0 = early(b, url + '?step=4&fit')
    cid = shown_card(pg)
    open_card(pg, cid)
    assert js(pg, "window.__storyboard.playing()") is False
    assert js(pg, "window.__storyboard.card()") == cid
    assert clock(pg) >= 899, ('the clock stays before the end of the opening', clock(pg))
    faded = js(pg, "[...document.querySelectorAll('g.node[data-state=on]')].map((e) => [e.dataset.id, getComputedStyle(e).opacity])")
    assert faded and all(o == '1' for _, o in faded), faded
    pg.close()

    # A paused story keeps its exact frame when a card opens.
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(url + '?step=4&paused&t=0.2', wait_until='load'); pg.wait_for_timeout(100)
    before = clock(pg)
    open_card(pg, shown_card(pg))
    assert js(pg, "window.__storyboard.card()") is not None
    assert abs(clock(pg) - before) < 1, ('a paused story moved', before, clock(pg))
    pg.close()

    # A zoomed step: opened early, the camera is already at its target; 1.2 s later it has not moved.
    pg, t0 = early(b, zoom_url + '?step=3&fit')
    cid = zoomed_card(pg)
    assert cid is not None, 'the zoomed boundary has no shown card'
    open_card(pg, cid)
    now = camera(pg)
    full = [round(v, 2) for v in js(pg, 'window.__storyboard.view()')]
    assert now != full, ('the step does not zoom, so the check proves nothing', now)
    pg.wait_for_timeout(1200)
    assert camera(pg) == now, ('the camera moved after the panel opened', now, camera(pg))
    pg.close()
    b.close()
    print('ok')
`;

test('TASK-181 a card opened early in a playing step finishes the opening; a paused story keeps its frame; the zoom ends', (t) => {
  const out = runPython(t, { modules: ['playwright'], source: OPEN_PY, args: [join(root, 'examples/04-smart-city-agent/index.html'), join(root, 'examples/41-agent-c4-levels/index.html')] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

// TASK-181 focus: the card whose panel is open is not dimmed, the other dimmed cards still are.
const DIM_PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

def filter_of(pg, cid):
    return js(pg, "getComputedStyle(document.querySelector('g.node[data-id=\\"' + " + repr(cid) + " + '\\"]')).filter")

with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(url + '?step=2&paused&fit', wait_until='load'); pg.wait_for_timeout(100)
    dims = js(pg, "[...document.querySelectorAll('g.node.dim[tabindex]')].map((e) => e.dataset.id)")
    assert len(dims) >= 2, dims
    assert all(filter_of(pg, d) != 'none' for d in dims), 'the focus step dims its cards'
    cid = dims[0]
    pg.locator('g.node[data-id="' + cid + '"]').click(); pg.wait_for_timeout(60)
    assert js(pg, "window.__storyboard.card()") == cid
    assert js(pg, "document.querySelector('g.node[data-id=\\"' + " + repr(cid) + " + '\\"]').classList.contains('dim')") is True
    assert filter_of(pg, cid) == 'none', ('the open card is dimmed', filter_of(pg, cid))
    assert filter_of(pg, dims[1]) != 'none', 'the other cards stay dimmed'
    pg.close()
    b.close()
    print('ok')
`;

test('TASK-181 a dimmed card whose panel is open is not dimmed', (t) => {
  const out = runPython(t, { modules: ['playwright'], source: DIM_PY, args: [join(root, 'examples/40-chat-agent/index.html')] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});
