// TASK-187 and TASK-188: the route of a step in words, and a link that opens one card. A small generic spec (five steps: several
// journeys out of spec order, a round trip, an optional and a fizzling journey, link labels, a self link, a non-contiguous journey,
// chips, a boundary that folds by a click and one closed in a step, a card that is hidden in a step, and markup in a chip) is built
// and then checked in headless Chrome through Python. The examples 07 (sequence), 41 (closed boxes) and 44 (stories) are checked the
// same way. Skips itself without Python Playwright, as the other page tests do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const example = (name) => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
const buildPage = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-route-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec));
  execFileSync(process.execPath, [BUILD, join(dir, 'spec.json'), dir]);
  return { dir, html: readFileSync(join(dir, 'index.html'), 'utf8') };
};

// Five steps. Times in seconds; the route lists the moves in time order, not in spec order.
//  1 The order comes in: `late` (1.5) is listed before `early` (0.2); a chip (0.9) between them.
//  2 Round trip, optional, fizzle, self link: rt 0.3, opt 1.0, fz 1.6, self 2.2.
//  3 Payments in the vault (closed in this step): a journey that starts outside and reaches the closed box, one that runs inside
//    it (left out), one into it, and a chip on a card inside it (left out).
//  4 Ledger: the card shows again; a label on a middle hop; a chip whose text is markup.
//  5 Quiet: no moves at all (the Route button stays enabled and shows the paragraph).
// `back` (Orders, Stock) is a boundary the reader folds with a click; `vault` (Payments, Ledger) is closed in step 3.
// `audit` shows from step 2 and no journey uses it; `ledger` shows from step 3 and its first use with a visible card is step 4.
const routeSpec = () => ({
  version: 1, title: 'Route fixture',
  kinds: { client: { color: '#38bdf8', icon: 'globe' }, service: { color: '#2dd4bf', icon: 'bolt' }, store: { color: '#818cf8', shape: 'database' } },
  edgeKinds: { front: { color: '#64748b', width: 2 }, call: { color: '#94a3b8', dash: '5 4', width: 2 } },
  traffic: { request: { color: '#38bdf8', shape: 'circle', filled: true }, response: { color: '#4ade80', shape: 'circle', filled: false },
    job: { color: '#f59e0b', shape: 'square', filled: true } },
  legend: [{ kind: 'request', label: 'Request' }, { kind: 'response', label: 'Response' }, { kind: 'job', label: 'Background job' }],
  groups: [{ id: 'back', title: 'Back end', layer: 2 }, { id: 'vault', title: 'Payment core', layer: 3, closed: [3] }],
  nodes: [
    { id: 'customer', kind: 'client', title: 'Customer', size: [136, 48], layer: 0, sub: ['any browser'], about: 'Orders in the shop.' },
    { id: 'shop', kind: 'service', title: 'Shop API', size: [186, 54], layer: 1, sub: ['checks each request'] },
    { id: 'orders', kind: 'service', title: 'Orders', size: [186, 54], layer: 2, order: 1, group: 'back', sub: ['order paths'] },
    { id: 'stock', kind: 'service', title: 'Stock', size: [186, 54], layer: 2, order: 2, group: 'back', sub: ['goods on the shelf'] },
    { id: 'pay', kind: 'service', title: 'Payments', size: [186, 54], layer: 3, order: 1, group: 'vault', sub: ['card charges'] },
    { id: 'ledger', kind: 'store', title: 'Ledger', size: [186, 54], layer: 3, order: 2, group: 'vault', from: 3, sub: ['every charge'] },
    { id: 'mail', kind: 'service', title: 'Mail', size: [140, 54], layer: 3, order: 3, sub: ['confirmations'] },
    { id: 'audit', kind: 'store', title: 'Audit log', size: [186, 54], layer: 3, order: 4, from: 2, sub: ['who did what'] },
  ],
  links: [
    { id: 'c_api', from: 'customer', to: 'shop', kind: 'front', label: 'place order' },
    { id: 's_o', from: 'shop', to: 'orders', kind: 'call' },
    { id: 's_st', from: 'shop', to: 'stock', kind: 'call' },
    { id: 's_m', from: 'shop', to: 'mail', kind: 'call' },
    { id: 'o_o', from: 'orders', to: 'orders', kind: 'call', label: 'check stock' },
    { id: 'o_p', from: 'orders', to: 'pay', kind: 'call', label: 'yes', from_step: 3 },
    { id: 'p_l', from: 'pay', to: 'ledger', kind: 'call', from_step: 3 },
    { id: 'o_a', from: 'orders', to: 'audit', kind: 'call', from_step: 2 },
  ],
  steps: [
    { title: 'The order comes in', caption: 'The customer places an order. The shop API passes it on, and stock is checked.',
      journeys: [{ id: 'late', kind: 'request', at: 1.5, route: ['customer', 'shop', 'orders'] },
        { id: 'early', kind: 'request', at: 0.2, links: ['c_api'] }],
      chips: [{ node: 'stock', text: 'reserved for 15 min', at: 0.9, dur: 2, tone: 'ok' }] },
    { title: 'Round trip, optional and fizzle', caption: 'A reply comes back, a branch happens only sometimes, and a job may not arrive.',
      journeys: [{ id: 'rt', kind: 'request', reply: 'response', roundTrip: true, at: 0.3, route: ['shop', 'orders'] },
        { id: 'opt', kind: 'request', optional: true, at: 1.0, route: ['shop', 'stock'] },
        { id: 'fz', kind: 'job', fizzle: true, at: 1.6, route: ['shop', 'mail'] },
        { id: 'self', kind: 'request', at: 2.2, links: ['o_o'] }] },
    { title: 'Payments in the vault', caption: 'Payments sits in a closed box in this step. Its inside is not drawn.',
      journeys: [{ id: 'gap', kind: 'request', at: 0.4, links: ['c_api', 'p_l'] },
        { id: 'inside', kind: 'request', at: 1.0, links: ['p_l'] },
        { id: 'o_pay', kind: 'request', at: 1.2, links: ['o_p'] }],
      chips: [{ node: 'shop', text: 'ok', at: 0.7, dur: 1.5, tone: 'ok' }, { node: 'ledger', text: 'booked', at: 1.4, dur: 2 }] },
    { title: 'Ledger', caption: 'The ledger keeps the charge. The label on the way is shown in brackets after the card it leads to.',
      journeys: [{ id: 'mx', kind: 'request', at: 0.2, route: ['orders', 'pay', 'ledger'] }],
      chips: [{ node: 'ledger', text: '<img src=x> now', at: 0.8, dur: 2, tone: 'ok' }] },
    { title: 'Quiet', caption: 'Nothing moves in this step.' },
  ],
});

// Expected routes of the fixture, one list per step, as the panel shows them.
const ROUTES = [
  ['Request: Customer → Shop API: place order', 'Stock: reserved for 15 min', 'Request: Customer → Shop API (place order) → Orders'],
  ['Request: Shop API → Orders, and back', 'Request: Shop API → Stock, only sometimes', 'Background job: Shop API → Mail, but it does not arrive', 'Request: Orders → itself: check stock'],
  ['Request: Customer → Shop API: place order', 'Shop API: ok', 'Request: Orders → Payment core: yes'],
  ['Request: Orders → Payments (yes) → Ledger', 'Ledger: <img src=x> now'],
  [],
];
const plain = (r) => r.replace(/ → /g, ' to ');


const PY = `
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()
ROUTES = json.loads(sys.argv[2])
EX = Path(sys.argv[3]).resolve().as_uri()
# Whether the panel docks left for the shown step: the cards that step uses and draws, the same test as route.js open().
DOCK_LEFT = """(() => { const st = DATA.steps[window.__storyboard.step() - 1], s = document.getElementById('stage').getBoundingClientRect(), w = document.getElementById('panel').offsetWidth || 300;
  const ids = new Set([...(st.journeys || []).flatMap((j) => (j.hops || []).flatMap(([h]) => { const e = DATA.edges.find((x) => x.id === h); return [e.a, e.b]; })), ...(st.chips || []).map((c) => c.node)]);
  const rs = [...ids].map((id) => document.querySelector('g.node[data-id="' + id + '"]')).filter((g) => g && g.dataset.state !== 'off' && g.style.display !== 'none').map((g) => g.querySelector('.card').getBoundingClientRect());
  return rs.filter((r) => r.left < s.left + w).length < rs.filter((r) => r.right > s.right - w).length; })()"""

def page(b, q='', w=1280, h=720, ctx=None, base=None, **kw):
    if ctx is None:
        ctx = b.new_context(viewport={'width': w, 'height': h}, **kw)
    pg = ctx.new_page()
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' else None)
    pg.goto((base or url) + q, wait_until='load')
    pg.wait_for_function("!!window.__storyboard && document.fonts.status === 'loaded'")
    return pg

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

def playing(pg):
    return js(pg, "window.__storyboard.playing()")

def focused(pg):
    return js(pg, "document.activeElement && (document.activeElement.id || document.activeElement.dataset.id || '')")

def route_open(pg):
    return js(pg, "!document.getElementById('panel').hidden && !document.getElementById('proute').hidden")

def route_items(pg):
    return js(pg, "[...document.querySelectorAll('#prlist li')].map((li) => li.textContent)")

def route_api(pg):
    return js(pg, "window.__storyboard.route()")

def heading(pg):
    return js(pg, "document.getElementById('ph').textContent")

def sr(pg):
    return js(pg, "document.getElementById('rtext').textContent")

with sync_playwright() as p:
    b = launch(p)

    # 1. The route of each step, in time order, through the API, the panel and the button. The button is always enabled; a step with
    #    no moves shows the paragraph in place of the list.
    for i, want in enumerate(ROUTES):
        pg = page(b, '?step=%d&paused' % (i + 1))
        assert route_api(pg) == want, (i + 1, route_api(pg), want)
        assert js(pg, "document.getElementById('route').disabled") is False, 'the button is always enabled'
        pg.click('#route')
        assert route_open(pg) is True, ('the button opens the route', i + 1)
        assert route_items(pg) == want, (i + 1, route_items(pg), want)
        assert js(pg, "document.getElementById('prnone').hidden") == (len(want) > 0), ('the paragraph replaces an empty list', i + 1)
        assert js(pg, "document.getElementById('prnone').textContent") == 'Nothing moves in this step.'
        assert heading(pg) == ['The order comes in', 'Round trip, optional and fizzle', 'Payments in the vault', 'Ledger', 'Quiet'][i]
        assert js(pg, "document.getElementById('prmeta').textContent") == 'Step %d of 5' % (i + 1)
        assert js(pg, "document.querySelectorAll('#prlist img').length") == 0, 'markup stays text'
        assert js(pg, "window.__pwned === undefined")
        assert pg.errors == [], pg.errors
        pg.close()

    # 2. A name is a button that opens its card; a boundary name is plain text; a card opened from the list replaces the route.
    pg = page(b, '?step=1&paused')
    pg.click('#route')
    names = js(pg, "[...document.querySelectorAll('#prlist button')].map((x) => x.textContent)")
    assert names == ['Customer', 'Shop API', 'Stock', 'Customer', 'Shop API', 'Orders'], names
    pg.click('#prlist button >> text=Orders')
    assert js(pg, "window.__storyboard.card()") == 'orders', 'the name opens its card'
    assert route_open(pg) is False and js(pg, "document.getElementById('proute').hidden") is True, 'a card replaces the route'
    assert heading(pg) == 'Orders'
    assert js(pg, "document.querySelector('g.node[data-id=orders]').getAttribute('aria-expanded')") == 'true'
    pg.click('#route')
    assert js(pg, "window.__storyboard.card()") is None, 'the route replaces an open card'
    assert route_open(pg) is True
    assert pg.errors == [], pg.errors
    pg.close()

    # 3. The route does not pause a playing story; a card that paused it keeps it paused while the route is read; Close resumes.
    pg = page(b)
    assert playing(pg) is True
    pg.click('#route')
    assert playing(pg) is True, 'opening the route does not pause'
    pg.keyboard.press('r')
    assert route_open(pg) is False and playing(pg) is True, 'r closes the route'
    pg.keyboard.press('r')
    assert route_open(pg) is True
    pg.keyboard.press('Escape')
    assert route_open(pg) is False and playing(pg) is True and focused(pg) == 'route', 'Escape closes; focus goes back to the button'
    pg.click('#route')
    pg.click('#prlist button >> text=Orders')
    assert playing(pg) is False, 'the card paused the story'
    pg.click('#route')
    assert playing(pg) is False and route_open(pg) is True, 'the route is read while the story stays paused'
    pg.click('#pclose')
    assert route_open(pg) is False and playing(pg) is True, 'the panel Close closes the route and goes on as the card would have'
    pg.close()

    # 4. The panel follows the step while it plays; a fold updates it; the list starts at the top of the panel on a new step.
    pg = page(b, '?step=1')
    pg.click('#route')
    pg.wait_for_function("window.__storyboard.step() === 2", timeout=60000)
    assert playing(pg) is True and route_open(pg) is True, 'the route stays open while the story plays'
    assert route_items(pg) == ROUTES[1], route_items(pg)
    assert js(pg, "document.getElementById('panel').scrollTop") == 0
    pg.click('#pp')
    pg.click('#back')
    assert route_items(pg) == ROUTES[0]
    js(pg, "window.__storyboard.toggleGroup('back')")
    want = ['Request: Customer → Shop API: place order', 'Request: Customer → Shop API (place order) → Back end']
    assert route_api(pg) == want, route_api(pg)
    assert route_items(pg) == want, 'the panel shows what route() returns'
    assert js(pg, "[...document.querySelectorAll('#prlist button')].map((x) => x.textContent)") == ['Customer', 'Shop API', 'Customer', 'Shop API'], 'a folded name is plain text'
    js(pg, "window.__storyboard.toggleGroup('back')")
    assert route_api(pg) == ROUTES[0]
    pg.close()

    # 5. The screen reader paragraph: the same moves as sentences; it changes with the step and with a fold; the caption is not repeated.
    pg = page(b, '?step=1&paused')
    assert sr(pg) == 'Route: ' + '. '.join(r.replace(' → ', ' to ') for r in ROUTES[0]) + '.', sr(pg)
    assert js(pg, "document.getElementById('rtext').parentNode.id") == 'cap', 'the paragraph is in the live region'
    assert js(pg, "document.getElementById('rtext').previousElementSibling.id") == 'captext', 'it comes after the caption'
    assert js(pg, "getComputedStyle(document.getElementById('rtext')).position") == 'absolute', 'visually hidden'
    caption = js(pg, "document.getElementById('captext').textContent")
    js(pg, "window.__storyboard.toggleGroup('back')")
    assert js(pg, "document.getElementById('captext').textContent") == caption
    assert sr(pg) == 'Route: Request: Customer to Shop API: place order. Request: Customer to Shop API (place order) to Back end.', sr(pg)
    js(pg, "window.__storyboard.toggleGroup('back')")
    pg.click('#next')
    assert sr(pg) == 'Route: ' + '. '.join(r.replace(' → ', ' to ') for r in ROUTES[1]) + '.', sr(pg)
    pg.click('#next'); pg.click('#next'); pg.click('#next')
    assert js(pg, "document.getElementById('route').disabled") is False
    assert sr(pg) == '', 'no moves, nothing read'
    pg.close()

    # 6. A route that is open stays open on a step with no moves, with the paragraph; r closes it, and r opens it again.
    pg = page(b, '?step=2&paused')
    pg.click('#route')
    pg.click('#next'); pg.click('#next'); pg.click('#next')
    assert js(pg, "window.__storyboard.step()") == 5
    assert route_open(pg) is True, 'the route stays open on a step with no moves'
    assert js(pg, "document.getElementById('prnone').hidden") is False
    pg.keyboard.press('r')
    assert route_open(pg) is False and focused(pg) == 'route', 'r closes it; focus goes back to the button'
    pg.keyboard.press('r')
    assert route_open(pg) is True
    assert pg.errors == [], pg.errors
    pg.close()

    # 7. The picture stays the same with the button, at 1280x720 with a mouse; the button is 40 px on a touch phone.
    pg = page(b, '?step=2&paused')
    m1 = js(pg, "(() => { const s = document.getElementById('svg').getBoundingClientRect(); return [document.querySelector('footer').getBoundingClientRect().height, s.height, s.width]; })()")
    pg.add_style_tag(content='#route{display:none !important}')
    m2 = js(pg, "(() => { const s = document.getElementById('svg').getBoundingClientRect(); return [document.querySelector('footer').getBoundingClientRect().height, s.height, s.width]; })()")
    assert m1 == m2, ('the footer and the picture do not move', m1, m2)
    pg.close()
    # The real example 01 (a footer that the caption does not fill): the footer, the seek row and the picture, at two sizes.
    for w, h in [(1280, 720), (1920, 1080)]:
        pg = page(b, '?step=2&paused', w=w, h=h, base=EX)
        rows = "(() => { const s = document.getElementById('svg').getBoundingClientRect(); return [document.querySelector('footer').getBoundingClientRect().height, document.getElementById('scrub').getBoundingClientRect().height, s.height, s.width].map(Math.round); })()"
        m1 = js(pg, rows)
        pg.add_style_tag(content='#route{display:none !important}')
        m2 = js(pg, rows)
        assert m1 == m2, ('the example footer, seek row and picture do not move', w, h, m1, m2)
        pg.close()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    pg = page(b, '?step=2&paused', ctx=ctx)
    assert js(pg, "matchMedia('(pointer: coarse)').matches") is True, 'a touch screen is coarse'
    assert js(pg, "document.getElementById('route').getBoundingClientRect().height") == 40
    assert js(pg, "document.getElementById('route').getBoundingClientRect().height") == js(pg, "document.getElementById('back').getBoundingClientRect().height")
    assert js(pg, "document.getElementById('route').getBoundingClientRect().right") <= 390
    assert js(pg, "document.documentElement.scrollWidth") <= 390
    pg.click('#route')
    panel = js(pg, "(() => { const r = document.getElementById('panel').getBoundingClientRect(); return [getComputedStyle(document.getElementById('panel')).position, r.bottom, r.height]; })()")
    assert panel[0] == 'fixed' and abs(panel[1] - 844) < 1 and panel[2] <= 0.5 * 844 + 1, panel
    assert js(pg, "document.body.classList.contains('sheet')") is True, 'the end of the page has room for the sheet'
    pg.keyboard.press('Escape')
    assert js(pg, "document.body.classList.contains('sheet')") is False
    assert js(pg, "document.documentElement.scrollWidth") <= 390
    pg.close(); ctx.close()

    # 8. The panel docks on the side where the cards the shown step uses and draws cover less, decided when it opens. Reached by Next,
    #    as a reader does: at step 4 the cards the step uses are on the left, while all the drawn cards are on the right.
    pg = page(b, '?step=1&paused')
    for i in range(5):
        if i: pg.click('#next')
        pg.click('#route')
        want = js(pg, DOCK_LEFT)
        assert js(pg, "document.getElementById('panel').classList.contains('left')") == want, ('dock side of step', i + 1)
        if i == 3: assert want is True
        pg.click('#route')
    assert pg.errors == [], pg.errors
    pg.close()

    # 9. Reduced motion: the route opens from the key and reads the same; no console error.
    ctx = b.new_context(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce')
    pg = page(b, '', ctx=ctx)
    pg.keyboard.press('r')
    assert route_open(pg) is True and route_items(pg) == ROUTES[0], route_items(pg)
    assert pg.errors == [], pg.errors
    pg.close(); ctx.close()
    # 10. A step draws its route once: the panel's step line changes once per Next, not twice.
    pg = page(b, '?step=1&paused')
    pg.click('#route')
    js(pg, "(() => { window.__writes = 0; new MutationObserver((r) => { window.__writes += r.length; }).observe(document.getElementById('prmeta'), { childList: true, characterData: true, subtree: true }); })()")
    pg.click('#next')
    pg.wait_for_timeout(50)
    assert js(pg, "window.__writes") == 1, ('the step line is written once per step', js(pg, "window.__writes"))
    assert js(pg, "document.getElementById('prmeta').textContent") == 'Step 2 of 5'
    assert pg.errors == [], pg.errors
    pg.close()

    # 11. A journey whose hops do not meet gets "; then" once the boundary is open; a hop inside a folded box is not named.
    pg = page(b, '?step=3&paused')
    js(pg, "window.__storyboard.toggleGroup('vault')")
    route = route_api(pg)
    assert 'Request: Customer → Shop API (place order); then Payments → Ledger' in route, route
    assert 'Request: Payments → Ledger' in route, route
    pg.close()
    print('ok')
`;

test('TASK-187 the route of a step: the moves in time order, folds, closed boxes, the panel, the picture and touch', (t) => {
  const { dir } = buildPage(routeSpec());
  const ex = join(buildPage(example('01-monolith-to-services')).dir, 'index.html');
  const out = runPython(t, { modules: ['playwright'], source: PY, args: [join(dir, 'index.html'), JSON.stringify(ROUTES), ex] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

test('TASK-187 the route and the card link work on a page with the voice and 3D features', (t) => {
  const { dir } = buildPage({ ...routeSpec(), features: ['3d', 'voice'], lang: 'en' });
  const out = runPython(t, { modules: ['playwright'], source: FEATURES_PY, args: [join(dir, 'index.html'), JSON.stringify(ROUTES)] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

// The examples: sequence (07), closed boxes (41), stories (44). A route names the moves the picture shows; a card inside a closed box
// is not named by its own name, only by its box.
const EXAMPLES_PY = `
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

checks = json.loads(sys.argv[1])

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

with sync_playwright() as p:
    b = launch(p)
    for c in checks:
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        pg = ctx.new_page()
        pg.errors = []
        pg.on('pageerror', lambda e: pg.errors.append(str(e)))
        pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' else None)
        pg.goto(Path(c['path']).resolve().as_uri() + c['q'], wait_until='load')
        pg.wait_for_function("!!window.__storyboard && document.fonts.status === 'loaded'")
        route = js(pg, "window.__storyboard.route()")
        for part in c['has']:
            assert any(part in r for r in route), (c['path'], c['q'], part, route)
        for part in c['hasNot']:
            assert not any(part in r for r in route), (c['path'], c['q'], 'must not name', part, route)
        assert route, (c['path'], c['q'], 'a step with moves has a route')
        pg.click('#route')
        items = js(pg, "[...document.querySelectorAll('#prlist li')].map((li) => li.textContent)")
        assert items == route, (c['path'], c['q'], items, route)
        assert pg.errors == [], (c['path'], pg.errors)
        ctx.close()
    b.close()
    print('ok')
`;

test('TASK-187 the route works on examples 07 (sequence), 41 (closed boxes) and 44 (stories)', (t) => {
  // The pages are built from each example's spec into a temporary folder, so the check does not depend on the committed pages.
  const built = (path) => join(buildPage(example(path.replace('examples/', ''))).dir, 'index.html');
  const checks = [
    { path: 'examples/07-checkout-sequence', q: '?step=2&paused', has: ['Web shop', 'Risk check'], hasNot: [] },
    // Step 1 closes both boxes: the cards inside them are named by their boxes only.
    { path: 'examples/41-agent-c4-levels', q: '?step=1&paused', has: ['Support agent', 'Language model'],
      hasNot: ['Planner', 'Chat app', 'Tool caller', 'Model gateway'] },
    { path: 'examples/44-shop-stories', q: '?story=an-order&step=2&paused', has: ['Orders → Stock', 'Stock: reserved for 15 min'], hasNot: [] },
  ];
  const out = runPython(t, { modules: ['playwright'], source: EXAMPLES_PY, args: [JSON.stringify(checks.map((c) => ({ ...c, path: built(c.path) })))] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

// The route and the card link with the voice and 3D features: the route reads as on the plain page, and ?view=3d opens the card.
const FEATURES_PY = `
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()
ROUTES = json.loads(sys.argv[2])

with sync_playwright() as p:
    b = launch(p)
    for i, want in enumerate(ROUTES[:4]):
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        pg = ctx.new_page()
        pg.errors = []
        pg.on('pageerror', lambda e: pg.errors.append(str(e)))
        pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' else None)
        pg.goto(url + '?step=%d&paused' % (i + 1), wait_until='load')
        pg.wait_for_function("!!window.__storyboard && document.fonts.status === 'loaded'")
        assert pg.evaluate('() => window.__storyboard.route()') == want, (i + 1, want)
        pg.click('#route')
        assert pg.evaluate("() => !document.getElementById('proute').hidden") is True
        assert pg.errors == [], pg.errors
        ctx.close()
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    pg = ctx.new_page()
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    pg.goto(url + '?card=ledger&step=4&view=3d', wait_until='load')
    pg.wait_for_function("!!window.__storyboard && document.fonts.status === 'loaded'")
    assert pg.evaluate('() => window.__storyboard.card()') == 'ledger', 'a card opens in 3D'
    assert pg.errors == [], pg.errors
    ctx.close()
    b.close()
    print('ok')
`;

// TASK-188: ?card=ID opens that card's panel when the page has loaded, as a click would; the step follows the rules.
const CARD_PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()
story_url = Path(sys.argv[2]).resolve().as_uri()

def page(b, q, base=None, w=1280, h=720, **kw):
    ctx = b.new_context(viewport={'width': w, 'height': h}, **kw)
    pg = ctx.new_page()
    pg.errors = []
    pg.on('pageerror', lambda e: pg.errors.append(str(e)))
    pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' else None)
    pg.goto((base or url) + q, wait_until='load')
    pg.wait_for_function("!!window.__storyboard && document.fonts.status === 'loaded'")
    return pg

def js(pg, expr):
    return pg.evaluate('() => ' + expr)

with sync_playwright() as p:
    b = launch(p)
    # The first step that uses the card and shows it; the card opens as a click would (a playing story pauses), and Close goes on.
    pg = page(b, '?card=orders')
    assert js(pg, "window.__storyboard.step()") == 1 and js(pg, "window.__storyboard.card()") == 'orders'
    assert js(pg, "document.getElementById('ph').textContent") == 'Orders'
    assert js(pg, "window.__storyboard.playing()") is False, 'a playing story pauses for the card'
    pg.click('#pclose')
    assert js(pg, "window.__storyboard.playing()") is True, 'Close goes on'
    assert pg.errors == [], pg.errors
    pg.close()
    # A card that a journey uses only in a later step, and shows there, opens at that step.
    pg = page(b, '?card=ledger')
    assert js(pg, "window.__storyboard.step()") == 4 and js(pg, "window.__storyboard.card()") == 'ledger'
    pg.close()
    # A card hidden in the given step does not open; the step still goes there.
    pg = page(b, '?card=ledger&step=3')
    assert js(pg, "window.__storyboard.step()") == 3 and js(pg, "window.__storyboard.card()") is None
    pg.close()
    pg = page(b, '?card=ledger&step=4')
    assert js(pg, "window.__storyboard.card()") == 'ledger'
    pg.close()
    # No step uses it: the first step that shows it.
    pg = page(b, '?card=audit')
    assert js(pg, "window.__storyboard.step()") == 2 and js(pg, "window.__storyboard.card()") == 'audit'
    pg.close()
    # An unknown id is ignored.
    pg = page(b, '?card=nope')
    assert js(pg, "window.__storyboard.step()") == 1 and js(pg, "window.__storyboard.card()") is None
    assert pg.errors == [], pg.errors
    pg.close()
    # With paused and t: the card is open and nothing plays.
    pg = page(b, '?card=orders&paused&t=0.5')
    assert js(pg, "window.__storyboard.card()") == 'orders' and js(pg, "window.__storyboard.playing()") is False
    pg.close()
    # With theme and fit, at its step.
    pg = page(b, '?card=shop&step=2&theme=dark&fit')
    assert js(pg, "window.__storyboard.card()") == 'shop' and js(pg, "window.__storyboard.step()") == 2
    assert js(pg, "document.documentElement.dataset.theme") == 'dark' and js(pg, "window.__storyboard.mode()") == 'fit'
    assert pg.errors == [], pg.errors
    pg.close()
    # Reduced motion: the story starts paused and the card opens at once.
    pg = page(b, '?card=orders', reduced_motion='reduce')
    assert js(pg, "window.__storyboard.card()") == 'orders' and js(pg, "window.__storyboard.playing()") is False
    pg.close()
    # A page with stories: the card opens in its story at the first step of that story that uses it.
    pg = page(b, '?card=stock&story=an-order', base=story_url)
    assert js(pg, "window.__storyboard.step()") == 2 and js(pg, "window.__storyboard.card()") == 'stock'
    pg.close()
    pg = page(b, '?card=stock&story=an-order&step=1', base=story_url)
    assert js(pg, "window.__storyboard.step()") == 1 and js(pg, "window.__storyboard.card()") == 'stock', 'drawn at step 1 (dimmed when a story does not use it)'
    pg.close()
    b.close()
    print('ok')
`;

test('TASK-188 ?card=ID opens the card at the step the rules give, paused like a click, with paused, t, theme, fit and stories', (t) => {
  const { dir } = buildPage(routeSpec());
  const story = buildPage(example('44-shop-stories')).dir;
  const out = runPython(t, { modules: ['playwright'], source: CARD_PY, args: [join(dir, 'index.html'), join(story, 'index.html')] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});
