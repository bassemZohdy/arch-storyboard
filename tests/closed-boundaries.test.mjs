// Closed boundaries and step zoom: the validator names each bad field, the build fits closed text, the export draws a
// closed box in place of its members, and the page opens, closes and zooms the boxes the way the spec says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { bakedData, renderStep } from '../scripts/export.mjs';
import { stepTimeline } from '../scripts/timing.mjs';
import { renderAnimated } from '../scripts/export-doc.mjs';
import { boxesOf, cutToBox, FOLD_H, foldedIn, foldWire, hiddenIds, hiddenEdge, labelCentre, stripY } from '../scripts/closed.mjs';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = join(root, 'tests/fixtures/closed-levels.json');
const load = () => JSON.parse(readFileSync(fixture, 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-closed-'));
const buildSpec = (spec, name = 'spec.json') => {
  const dir = tmp(), file = join(dir, name);
  writeFileSync(file, JSON.stringify(spec));
  return { dir, file };
};
const build = (spec) => { const { dir, file } = buildSpec(spec); execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]); return join(dir, 'index.html'); };
const errorOf = (s) => { try { validate(s); return null; } catch (e) { return e.message; } };
const problems = (s) => validate(s).map((w) => `${w.path}: ${w.problem}`);

// ---- validator ----------------------------------------------------------------------------------------------------
test('the fixture validates with no warning about the new fields', () => {
  assert.deepEqual(validate(load()), []);
});

const bad = [
  ['a closed step below 1', (s) => { s.groups[0].closed = [0]; }, '$.groups[0].closed[0]'],
  ['a closed step past the last step', (s) => { s.groups[0].closed = [4]; }, '$.groups[0].closed[0]'],
  ['a closed step that is not a number', (s) => { s.groups[0].closed = ['1']; }, '$.groups[0].closed[0]'],
  ['closed that is not a list', (s) => { s.groups[0].closed = 1; }, '$.groups[0].closed'],
  ['sub that is not a list', (s) => { s.groups[0].sub = 'Software system'; }, '$.groups[0].sub'],
  ['a sub line that is not text', (s) => { s.groups[0].sub = [1]; }, '$.groups[0].sub[0]'],
  ['zoom to a group that does not exist', (s) => { s.steps[0].zoom = 'nope'; }, '$.steps[0].zoom'],
  ['zoom that is not text', (s) => { s.steps[0].zoom = 3; }, '$.steps[0].zoom'],
  ['zoom to a group not yet shown', (s) => { s.groups[1].from = 2; s.steps[0].zoom = 'ctr'; }, '$.steps[0].zoom'],
  ['zoom inside a closed boundary', (s) => { s.steps[0].zoom = 'ctr'; }, '$.steps[0].zoom'],
];
for (const [name, edit, path] of bad) {
  test(`validate names the field for ${name}`, () => {
    const s = load();
    edit(s);
    const msg = errorOf(s);
    assert.ok(msg, 'expected an error');
    assert.match(msg, /^Invalid spec at /);
    assert.ok(msg.startsWith(`Invalid spec at ${path}:`), msg);
    assert.match(msg, /\. Fix: /);
    assert.doesNotMatch(msg, /TypeError/);
  });
}

test('a sub line without closed is a warning, not an error', () => {
  const s = load();
  delete s.groups[0].closed;
  s.steps[0].zoom = undefined;
  assert.equal(errorOf(s), null);
  assert.ok(problems(s).some((p) => p.startsWith('$.groups[0].sub:')), problems(s).join('\n'));
});

test('a journey hop that a closed boundary hides is a warning naming the boundary', () => {
  const s = load();
  s.steps[1].journeys = [{ id: 'j2', kind: 't', at: 0.4, route: ['gw', 'planner', 'tools'] }];
  assert.equal(errorOf(s), null);
  assert.ok(problems(s).some((p) => p.startsWith('$.steps[1].journeys[0]:') && /hidden.*ctr/.test(p)), problems(s).join('\n'));
});

test('a chip on a card a closed boundary hides is a warning', () => {
  const s = load();
  s.steps[1].chips = [{ node: 'planner', text: 'OK', at: 0.5, dur: 1 }];
  assert.equal(errorOf(s), null);
  assert.ok(problems(s).some((p) => p.startsWith('$.steps[1].chips[0]:') && /hidden/.test(p)), problems(s).join('\n'));
});

// ---- shared geometry ----------------------------------------------------------------------------------------------
test('cutToBox ends a wire where it enters the box, and the part inside is dropped', () => {
  const box = { x0: 40, x1: 60, y0: 0, y1: 100 };
  assert.deepEqual(cutToBox([[0, 50], [100, 50]], box).at(-1), [40, 50]);
  assert.equal(cutToBox([[0, 200], [100, 200]], box), null, 'a wire that misses the box is not cut');
});

test('hiddenIds hides the members and kid boundaries of every closed boundary, and no others', () => {
  const groups = [{ id: 'sys', members: ['gw', 'planner', 'tools'], kids: ['ctr'] }, { id: 'ctr', members: ['planner', 'tools'], kids: [] }];
  const h = hiddenIds(groups, new Set(['sys']));
  assert.deepEqual([...h.nodes].sort(), ['gw', 'planner', 'tools']);
  assert.deepEqual([...h.groups], ['ctr']);
  assert.equal(hiddenIds(groups, new Set()).nodes.size, 0);
  assert.equal(hiddenEdge(groups, new Set(['ctr']), 'planner', 'tools'), true);
  assert.equal(hiddenEdge(groups, new Set(['ctr']), 'planner', 'gw'), false);
  assert.equal(FOLD_H, 28);
  assert.ok(stripY({ y: 10, titleY: 60 }) >= 10);
});

// ---- build ----------------------------------------------------------------------------------------------------------
test('the build bakes closed steps, sub lines and zoom targets into the page data', () => {
  const data = bakedData(readFileSync(build(load()), 'utf8'));
  const g = Object.fromEntries(data.groups.map((x) => [x.id, x]));
  assert.deepEqual(g.sys.closed, [1]);
  assert.equal(g.sys.sub, undefined, 'the page data carries no sub: its lines are in label');
  assert.equal(g.sys.label.lines[0].text, '[Software system]');
  assert.equal(g.sys.label.title, 'Agent system', 'the title is kept as written');
  assert.equal(g.sys.label.icon, 24);
  assert.deepEqual(g.ctr.closed, [2]);
  assert.equal(data.steps[0].zoom, 'sys');
  assert.ok(g.sys.w > 0 && g.sys.h > 0);
});

test('a closed box whose text does not fit is a build error naming the boundary', () => {
  const s = load();
  s.groups[1].sub = ['[' + 'x'.repeat(240) + ']'];
  const { dir, file } = buildSpec(s);
  const r = spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Build check failed: group ctr: .*closed box.*Fix: /, r.stderr);
});

// ---- export ---------------------------------------------------------------------------------------------------------
const exportData = () => bakedData(readFileSync(build(load()), 'utf8'));

test('the step export draws a closed box in place of its members and cuts the wire that leaves it', () => {
  const data = exportData();
  const svg = renderStep(data, 1);
  assert.match(svg, /class="group closed" data-group="sys"/);
  assert.doesNotMatch(svg, /data-id="planner"|data-id="gw"/, 'members are not drawn');
  assert.doesNotMatch(svg, /data-group="ctr"/, 'a kid boundary of a closed box is not drawn');
  assert.match(svg, /Agent system/, 'the title is drawn as written');
  assert.match(svg, /class="ct"[^>]*font-size="16px"/, 'the title takes the 16 px rule of style.css');
  assert.match(svg, /class="cs"[^>]*font-size="13px"/, 'the sub lines take the 13 px rule');
  assert.match(svg, /\[Software system\]/);
  const g = data.groups.find((x) => x.id === 'sys');
  const d = /data-id="l_user"[^>]*><path d="([^"]+)"/.exec(svg);
  assert.ok(d, 'the wire from outside is still drawn');
  const end = /L([\d.-]+) ([\d.-]+)$/.exec(d[1]); // the last point of the path, where the cut sits
  const [ex, ey] = [+end[1], +end[2]];
  const onEdge = Math.abs(ex - g.x) < 0.6 || Math.abs(ex - (g.x + g.w)) < 0.6 || Math.abs(ey - g.y) < 0.6 || Math.abs(ey - (g.y + g.h)) < 0.6;
  assert.ok(onEdge, `wire ends on the box edge at ${ex},${ey}`);
});

test('step 2 opens the system and closes the container inside it; step 3 draws the picture as before', () => {
  const data = exportData();
  const two = renderStep(data, 2);
  assert.match(two, /class="group closed" data-group="ctr"/);
  assert.doesNotMatch(two, /class="group closed" data-group="sys"/);
  assert.match(two, /data-id="gw"/, 'the open system shows its own card');
  assert.doesNotMatch(two, /data-id="planner"|data-id="tools"|data-id="l_tools"/, 'the closed container hides its cards and wires');
  const three = renderStep(data, 3);
  assert.doesNotMatch(three, /class="group closed"/);
  assert.match(three, /data-id="planner"/);
  assert.equal(three.match(/viewBox="([^"]+)"/)[1], data.view.join(' '), 'zoom never changes the export');
});

test('the animated export skips hops and chips that a closed box hides', () => {
  const data = exportData();
  const svg = renderAnimated(data, 'light');
  const frame = svg.split('<g class="fr').find((f) => f.includes('data-step="2"'));
  assert.ok(frame, 'step 2 has a frame');
  assert.match(frame, /class="group closed" data-group="ctr"/);
  assert.doesNotMatch(frame, /data-id="planner"|data-id="l_tools"/, 'the frame of step 2 shows no member of the closed container');
});

// ---- page -----------------------------------------------------------------------------------------------------------
// Drives the real page: a closed box is a button, a click or Enter opens it and zooms to it, a step change resets the
// reader's toggles, the camera (viewBox) follows the step's clock, pause freezes it, natural mode keeps the whole picture,
// and reduced motion jumps. Exit 3 means no Chrome.
const PY = `
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch
path = Path(sys.argv[1]).resolve().as_uri()
def contains(v, box, pad=0.5):
    return v[0] <= box[0] + pad and v[1] <= box[1] + pad and v[0] + v[2] >= box[0] + box[2] - pad and v[1] + v[3] >= box[1] + box[3] - pad
with sync_playwright() as p:
    b = launch(p)
    def open_page(query, reduced=False):
        pg = b.new_page(viewport={'width': 1280, 'height': 720}, reduced_motion='reduce' if reduced else 'no-preference')
        pg.goto(path + query, wait_until='load')
        pg.wait_for_timeout(200)
        return pg
    G = """(name) => { const g = document.querySelector('.group[data-group="' + name + '"]'), h = g.querySelector('.hit');
        return { expanded: h.getAttribute('aria-expanded'), label: h.getAttribute('aria-label'), role: h.getAttribute('role'),
          tab: h.getAttribute('tabindex'), h: +g.querySelector('rect').getAttribute('height'), closed: g.getAttribute('data-closed') }; }"""
    box = lambda pg, name: pg.evaluate("(n) => { const r = document.querySelector('.group[data-group=\\"' + n + '\\"] rect'); return [+r.getAttribute('x'), +r.getAttribute('y'), +r.getAttribute('width'), +r.getAttribute('height')]; }", name)
    shown = lambda pg, id: pg.evaluate("(i) => document.querySelector('.node[data-id=\\"' + i + '\\"]').style.display", id)

    # closed box: a button over its whole area, with the planner hidden; a fit zoom at 0 s starts at the whole picture
    pg = open_page('?step=1&paused&t=0.9&fit')
    s = pg.evaluate(G, 'sys')
    assert s['expanded'] == 'false' and s['label'] == 'Open Agent system' and s['role'] == 'button' and s['tab'] == '0', s
    assert s['closed'] == 'true' and s['h'] > 100, s
    assert shown(pg, 'planner') == 'none' and shown(pg, 'gw') == 'none', 'members of the closed box are hidden'
    v = pg.evaluate('() => window.__storyboard.view()')
    cam = pg.evaluate('() => window.__storyboard.camera()')
    assert contains(cam, box(pg, 'sys')), (cam, box(pg, 'sys'))
    svgW = pg.evaluate("() => document.getElementById('svg').getBoundingClientRect().width"); svgH = pg.evaluate("() => document.getElementById('svg').getBoundingClientRect().height")
    s0 = min(svgW / v[2], svgH / v[3]); scale = svgW / cam[2]
    assert s0 - 1e-6 <= scale <= 2 * s0 + 1e-6, ('on-screen scale stays between the whole picture and twice it', scale, s0)
    pg.close()
    pg = open_page('?step=1&paused&t=0&fit')
    assert pg.evaluate('() => window.__storyboard.camera()') == pg.evaluate('() => window.__storyboard.view()')
    pg.close()

    # keyboard opens it (and zooms to it, on its own clock while paused); Enter again closes it and returns to the whole picture
    pg = open_page('?step=1&paused&t=0.4&fit')
    pg.evaluate("() => document.querySelector('.group[data-group=\\"sys\\"] .hit').focus()")
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(1100)
    o = pg.evaluate(G, 'sys')
    assert o['expanded'] == 'true' and o['label'] == 'Close Agent system' and shown(pg, 'planner') == '', o
    assert contains(pg.evaluate('() => window.__storyboard.camera()'), box(pg, 'sys'))
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(1100)
    assert pg.evaluate(G, 'sys')['expanded'] == 'false'
    assert pg.evaluate('() => window.__storyboard.camera()') == pg.evaluate('() => window.__storyboard.view()')
    pg.close()

    # a mouse click toggles it the same way
    pg = open_page('?step=1&paused&t=0.4&fit')
    pg.click('.group[data-group="sys"] .hit')
    pg.wait_for_timeout(1100)
    assert pg.evaluate(G, 'sys')['expanded'] == 'true'
    pg.close()

    # a step change returns the boundaries to the spec: the reader's toggle of ctr in step 2 lasts only until step 3
    pg = open_page('?step=2&paused&t=0.4&fit')
    assert pg.evaluate(G, 'ctr')['expanded'] == 'false' and pg.evaluate(G, 'sys')['expanded'] == 'true'
    pg.evaluate("() => window.__storyboard.toggleGroup('ctr')")
    assert pg.evaluate(G, 'ctr')['expanded'] == 'true'
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(150)
    pg.keyboard.press('ArrowLeft')
    pg.wait_for_timeout(150)
    assert pg.evaluate(G, 'ctr')['expanded'] == 'false', 'the spec closes ctr again on returning to step 2'
    pg.close()

    # a step that opens a closed box fades its cards in (an animation on the card), and the cards stay hidden where it is closed
    pg = open_page('?step=1&t=0.4&fit')  # playing: the opening fades in
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(120)
    assert pg.evaluate("() => document.querySelector('.node[data-id=\\"gw\\"]').getAnimations().length") > 0, 'gw fades in as the system opens'
    assert shown(pg, 'planner') == 'none', 'the container stays closed in step 2'
    pg.close()

    # step 3 zooms into the planner container, which the step itself opens
    pg = open_page('?step=3&paused&t=0.9&fit')
    assert pg.evaluate(G, 'ctr')['expanded'] == 'true' and contains(pg.evaluate('() => window.__storyboard.camera()'), box(pg, 'ctr'))
    pg.close()

    # the camera follows the clock: halfway through the zoom it is between the whole picture and the box, and pause holds it
    pg = open_page('?step=1&t=0.4&fit')
    pg.evaluate('() => window.__storyboard.pause()')
    c1 = pg.evaluate('() => window.__storyboard.camera()'); pg.wait_for_timeout(300)
    assert c1 != pg.evaluate('() => window.__storyboard.view()'), 'mid-zoom: the camera has moved off the whole picture'
    assert c1 == pg.evaluate('() => window.__storyboard.camera()'), 'a paused camera does not move'
    pg.close()

    # Space presses a focused closed box like Enter does; the outline names the closed box and not the cards inside it
    pg = open_page('?step=1&paused&t=0.4&fit')
    assert 'Agent system (collapsed)' in pg.evaluate("() => document.getElementById('outline').textContent"), 'outline names the closed box'
    assert 'Gateway' not in pg.evaluate("() => document.getElementById('outline').textContent"), 'outline hides the cards inside it'
    pg.evaluate("() => document.querySelector('.group[data-group=\\"sys\\"] .hit').focus()")
    pg.keyboard.press(' ')
    pg.wait_for_timeout(1100)
    assert pg.evaluate(G, 'sys')['expanded'] == 'true', 'Space opens the focused box'
    pg.close()

    # back from natural size to fit, the zoom is there again
    pg = open_page('?step=1&paused&t=0.9&fit')
    pg.click('#fit'); pg.wait_for_timeout(100)
    pg.click('#fit'); pg.wait_for_timeout(100)
    assert contains(pg.evaluate('() => window.__storyboard.camera()'), box(pg, 'sys')), 'fit again shows the zoom of the step'
    pg.close()

    # natural size on a narrow screen: the stage scrolls so the zoomed boundary is on screen
    pg = b.new_page(viewport={'width': 800, 'height': 600})
    pg.goto(path + '?step=3&t=0', wait_until='load'); pg.wait_for_timeout(400)
    pg.evaluate('() => window.__storyboard.pause()')
    fits = pg.evaluate("() => { const s = document.getElementById('stage').getBoundingClientRect(), r = document.querySelector('.group[data-group=\\"ctr\\"] rect').getBoundingClientRect(); return [r.left >= s.left - 1 && r.right <= s.right + 1, document.getElementById('stage').scrollLeft > 0]; }")
    assert fits == [True, True], fits
    pg.close()

    # on a wide picture the zoom really enlarges what it frames: a member card is at least 1.3x wider on screen
    pg = open_page('?step=3&paused&t=0&fit')
    w0 = pg.evaluate("() => document.querySelector('.node[data-id=\\"planner\\"] .card').getBoundingClientRect().width")
    pg.close()
    pg = open_page('?step=3&paused&t=0.9&fit')
    w1 = pg.evaluate("() => document.querySelector('.node[data-id=\\"planner\\"] .card').getBoundingClientRect().width")
    assert w1 >= 1.3 * w0, (w0, w1)
    pg.close()
    # the target follows the stage: after a resize the zoomed camera still frames the boundary at the new size
    pg = open_page('?step=3&paused&t=0.9&fit')
    pg.set_viewport_size({'width': 900, 'height': 600}); pg.wait_for_timeout(150)
    assert contains(pg.evaluate('() => window.__storyboard.camera()'), box(pg, 'ctr')), 'after a resize the camera still frames the boundary'
    pg.close()

    # natural size keeps the whole viewBox; reduced motion jumps straight to the zoom
    pg = open_page('?step=1&paused&t=0.9&fit')
    pg.click('#fit')
    pg.wait_for_timeout(100)
    assert pg.evaluate('() => window.__storyboard.camera()') == pg.evaluate('() => window.__storyboard.view()')
    pg.close()
    pg = open_page('?step=1&t=0&fit', reduced=True)
    pg.wait_for_timeout(100)
    assert contains(pg.evaluate('() => window.__storyboard.camera()'), box(pg, 'sys')), 'reduced motion jumps'
    pg.close()
    b.close()
`;
test('the page: closed boxes open and close, zoom follows the clock, natural size and reduced motion', (t) =>
  runPython(t, { modules: ['playwright'], source: PY, args: [build(load())] }));

test('a wire label on a cut wire moves to the part of the wire that is left', () => {
  const data = exportData();
  const svg = renderStep(data, 2);
  const ctr = data.groups.find((x) => x.id === 'ctr');
  const at = /data-id="l_mcp"[\s\S]*?<text class="lb" x="([\d.-]+)" y="([\d.-]+)"/.exec(svg);
  assert.ok(at, 'the labelled wire is still drawn');
  const [x, y] = [+at[1], +at[2]];
  assert.ok(x < ctr.x || x > ctr.x + ctr.w || y < ctr.y || y > ctr.y + ctr.h, `label at ${x},${y} is outside the closed box`);
});

test('nested closed boundaries: the outermost closed one hides the cards, the inner one adds nothing', () => {
  const groups = [{ id: 'sys', w: 300, members: ['gw', 'planner'], kids: ['ctr'] }, { id: 'ctr', w: 200, members: ['planner'], kids: [] }];
  assert.equal(foldedIn(groups, new Set(['sys', 'ctr']), 'planner'), 'sys');
  assert.equal(foldedIn(groups, new Set(['ctr']), 'planner'), 'ctr');
  assert.equal(foldedIn(groups, new Set(), 'planner'), null);
});

test('diff --full reports a changed zoom, and the groups it did not report before', async () => {
  const { compareSpecs } = await import('../scripts/diff.mjs');
  const a = load(), b = load();
  b.steps[0].zoom = 'ctr';
  b.groups[0].closed = [1, 2];
  const changes = compareSpecs(a, b, { full: true });
  assert.ok(changes.some((c) => c.op === 'change' && c.type === 'step' && c.step === 1 && c.fields.includes('zoom')), JSON.stringify(changes));
  assert.ok(changes.some((c) => c.op === 'change' && c.type === 'spec' && c.fields.includes('groups')), JSON.stringify(changes));
});

test('a malformed journey in a closed step fails as a spec error, never a raw TypeError', () => {
  for (const route of ['user', 7]) {
    const s = load();
    s.steps[0].journeys = [{ id: 'bad', kind: 't', at: 0.4, route }];
    const msg = errorOf(s);
    assert.ok(msg, 'expected an error');
    assert.match(msg, /^Invalid spec at /);
    assert.doesNotMatch(msg, /TypeError/);
  }
  const links = load();
  links.steps[1].journeys = [{ id: 'bad', kind: 't', at: 0.4, links: 'l_user' }];
  assert.match(errorOf(links), /^Invalid spec at /);
});

// The page plays each step's hops on the schedule the animated export computes. The steps are visited 3, 2, 1, so a wire
// whose length the page kept from an earlier visit would show as a different duration.
const PY_HOPS = `
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch
path = Path(sys.argv[1]).resolve().as_uri()
out = {}
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(path + '?paused&fit', wait_until='load'); pg.wait_for_timeout(200)
    for i in (2, 1, 0):
        pg.evaluate('(n) => window.__storyboard.go(n)', i); pg.wait_for_timeout(50)
        out[str(i)] = pg.evaluate('() => window.__storyboard.hops()')
    b.close()
print(json.dumps(out))
`;
test('the page and the animated export time the hops of every step the same way', (t) => {
  const file = build(load()), data = bakedData(readFileSync(file, 'utf8'));
  const out = runPython(t, { modules: ['playwright'], source: PY_HOPS, args: [file] });
  if (out === null) return;
  const page = JSON.parse(out);
  for (let i = 0; i < 3; i++) {
    const want = stepTimeline(data, i).hops, got = page[String(i)];
    assert.equal(got.length, want.length, `step ${i + 1}: hop count`);
    got.forEach((h, k) => {
      assert.equal(h.edge, want[k].edge, `step ${i + 1} hop ${k}: wire`);
      assert.ok(Math.abs(h.start - want[k].start) < 0.002 && Math.abs(h.dur - want[k].dur) < 0.002,
        `step ${i + 1} hop ${k}: page ${h.start}+${h.dur} vs export ${want[k].start}+${want[k].dur}`);
    });
  }
});

// ---- labels on cut wires: one rule (closed.mjs labelCentre) for the page and the export ----------------------------------
test('labelCentre keeps a label that touches no folded box, and moves a touching one onto the cut wire', () => {
  const pts = [[0, 50], [100, 50]], home = { x: 40, y: 40, w: 20, h: 12 };
  assert.deepEqual(labelCentre(home, pts, [{ x0: 200, x1: 300, y0: 0, y1: 100 }]), [50, 46], 'an untouched label stays where the build put it');
  const near = [{ x0: 45, x1: 80, y0: 0, y1: 100 }];
  assert.deepEqual(labelCentre({ ...home, beside: false }, pts, near), [50, 50], 'a centred label moves onto the segment');
  assert.deepEqual(labelCentre({ ...home, beside: true }, pts, near), [50, 42], 'a beside label ends 2 px above a horizontal segment');
  assert.equal(labelCentre({ ...home, beside: true }, [[10, 0], [10, 100]], near)[0], 24, 'a beside label goes right of a vertical segment');
});

test('the export: a touching label moves onto its cut wire, an untouched one stays where the build put it', () => {
  const data = exportData(), l = data.edges.find((e) => e.id === 'l_mcp').label;
  const untouched = /data-id="l_mcp"[\s\S]*?<text class="lb" x="([\d.-]+)" y="([\d.-]+)"/.exec(renderStep(data, 3));
  assert.ok(Math.abs(+untouched[1] - (l.x + l.w / 2)) < 0.2 && Math.abs(+untouched[2] - (l.y + 12)) < 0.2, 'no wire is cut in step 3: the label stays');
  const cut = /data-id="l_mcp"[\s\S]*?<text class="lb" x="([\d.-]+)" y="([\d.-]+)"/.exec(renderStep(data, 2));
  const ctr = data.groups.find((g) => g.id === 'ctr');
  assert.ok(+cut[1] > ctr.x + ctr.w || +cut[1] < ctr.x || +cut[2] < ctr.y || +cut[2] > ctr.y + ctr.h, 'the moved label sits on the visible part of the wire');
  // a beside label (no background) sits above the horizontal wire it names, never across it
  data.edges.find((e) => e.id === 'l_mcp').label.beside = true;
  const beside = renderStep(data, 2), wire = /data-id="l_mcp"[\s\S]*?<path d="([^"]+)"/.exec(beside)[1];
  // the label is where the shared rule puts it on the wire cut at the container, and carries no background
  const ed = data.edges.find((e) => e.id === 'l_mcp'), lb = ed.label;
  const wired = foldWire(ed.pts, 'ctr', null, (id) => boxesOf(data.groups.find((g) => g.id === id)));
  const [cx, cy] = labelCentre(lb, wired, [boxesOf(ctr).box]);
  const text = /data-id="l_mcp"[\s\S]*?<text class="lb" x="([\d.-]+)" y="([\d.-]+)"/.exec(beside);
  assert.ok(Math.abs(+text[1] - cx) < 0.11 && Math.abs(+text[2] - (cy - lb.h / 2 + 12)) < 0.11, `beside label at ${text[1]},${text[2]} expected ${cx},${cy}`);
  assert.doesNotMatch(beside.slice(beside.indexOf('data-id="l_mcp"'), beside.indexOf('data-id="l_mcp"') + 400), /class="lbg"/, 'a beside label has no background');
});

test('the page places the same labels: a touched one off the closed box, an untouched one where the build put it', (t) => {
  const file = build(load());
  const PY_LABELS = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch
path = Path(sys.argv[1]).resolve().as_uri()
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(path + '?step=2&paused&t=0.4&fit', wait_until='load'); pg.wait_for_timeout(200)
    lab = pg.evaluate("() => { const t = document.querySelectorAll('.edge')[DATA.edges.findIndex(x => x.id === 'l_mcp')].querySelector('.lb'); return [+t.getAttribute('x'), +t.getAttribute('y')]; }")
    r = pg.evaluate("() => { const q = document.querySelector('.group[data-group=\\\"ctr\\\"] rect'); return [+q.getAttribute('x'), +q.getAttribute('y'), +q.getAttribute('width'), +q.getAttribute('height')]; }")
    assert not (r[0] <= lab[0] <= r[0] + r[2] and r[1] <= lab[1] <= r[1] + r[3]), ('label inside the closed box', lab, r)
    pg.goto(path + '?step=3&paused&t=0.4&fit', wait_until='load'); pg.wait_for_timeout(200)
    home = pg.evaluate("() => { const l = DATA.edges.find(x => x.id === 'l_mcp').label; return [l.x + l.w / 2, l.y + 12]; }")
    got = pg.evaluate("() => { const t = document.querySelectorAll('.edge')[DATA.edges.findIndex(x => x.id === 'l_mcp')].querySelector('.lb'); return [+t.getAttribute('x'), +t.getAttribute('y')]; }")
    assert abs(got[0] - home[0]) < 0.2 and abs(got[1] - home[1]) < 0.2, ('untouched label moved', got, home)
    b.close()
`;
  runPython(t, { modules: ['playwright'], source: PY_LABELS, args: [file] });
});
