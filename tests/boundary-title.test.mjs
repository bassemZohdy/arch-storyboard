// TASK-191 boundary title: a wire that enters a boundary from above can run through the title at the left of its title row.
// The build moves the title (and its icon) right, past the wires, and bakes titleX only when it moved. The pure function is
// checked first; then a small spec through the baked data, the page (in headless Chrome through Python) and the step SVG.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as room from '../scripts/room.mjs';
import { bakedData, exportSteps } from '../scripts/export.mjs';
import { textWidth } from '../scripts/metrics.mjs';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const tmp = (name) => mkdtempSync(join(tmpdir(), `asb-title-${name}-`));

// A title row from x 100 to the fold caret at 300, the band of 12 px from top 0; a wire is the pts of an edge.
const row = (x = 100, hi = 300) => ({ x, hi, top: 0, bottom: 12 });
const vertical = (x, y0 = -30, y1 = 40) => [[x, y0], [x, y1]];

test('TASK-191 freeTitleX: no wire leaves the title where it is', () => {
  assert.equal(room.freeTitleX(row(), 60, []), 100);
});

test('TASK-191 freeTitleX: a wire through the title moves it right of the wire, with 5 px of air', () => {
  assert.equal(room.freeTitleX(row(), 60, [vertical(120)]), 125);
});

test('TASK-191 freeTitleX: a gap between two wires that is too small is skipped, one that fits is used', () => {
  assert.equal(room.freeTitleX(row(), 60, [vertical(120), vertical(186)]), 191, 'the title (125 to 185) would touch the second wire');
  assert.equal(room.freeTitleX(row(), 60, [vertical(120), vertical(200)]), 125, 'the title fits between the wires with air');
});

test('TASK-191 freeTitleX: no place before the fold caret leaves the title where it is', () => {
  assert.equal(room.freeTitleX(row(100, 150), 60, [vertical(120)]), 100);
  assert.equal(room.freeTitleX(row(), 60, [[[0, 6], [300, 6]]]), 100, 'a wire along the row leaves no place');
});

test('TASK-191 freeTitleX: an icon is part of the width, so a wire through the icon moves the title too', () => {
  assert.equal(room.freeTitleX(row(), 60, [vertical(105)]), 110);
});

test('TASK-191 freeTitleX: a wire that ends inside the row counts, one that stops above it does not', () => {
  assert.equal(room.freeTitleX(row(), 60, [vertical(120, -30, 4)]), 125);
  assert.equal(room.freeTitleX(row(), 60, [vertical(120, -30, -2)]), 100);
});

test('TASK-191 movedTitle: bakes nothing for a box whose title no wire crosses, and titleX for one that moved', () => {
  const g = { id: 'A', title: 'Services' }, box = { x: 0, y: 0, w: 300, h: 100 };
  assert.deepEqual(room.movedTitle(g, 18, box, { e: [[20, -30], [20, 40]] }), { titleX: 25 }, "a wire through today's place (x 12) moves it");
  assert.deepEqual(room.movedTitle(g, 18, box, { e: [[250, -30], [250, 40]] }), {}, 'a wire right of the title does not move it');
  assert.deepEqual(room.movedTitle(g, 18, box, {}), {});
});

// The small spec: a boundary A with an icon spans layers 1 and 2; a card above it links into its first card, straight down
// through the title row (the wire at x 70, the title from x 10). Without the card above, the title stays where it is.
const kinds = { svc: { color: '#38bdf8' } }, edgeKinds = { wire: { color: '#64748b' } };
const traffic = { req: { color: '#38bdf8', shape: 'circle', filled: true } };
const card = (id, layer, extra = {}) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], layer, ...extra });
const link = (from, to) => ({ id: `${from}_${to}`, from, to, kind: 'wire' });
const spec = (nodes, links) => ({
  version: 1, title: 'Title row', direction: 'DOWN', kinds, edgeKinds, traffic,
  groups: [{ id: 'A', title: 'Services', icon: 'robot', spanLayers: true }], nodes, links,
  steps: [{ title: 'Only', caption: 'One step.', journeys: [{ id: 'j', kind: 'req', at: 0.2, route: [links[0].from, links[0].to] }] }],
});
const enters = () => spec([card('top', 0), card('a1', 1, { group: 'A' }), card('b1', 1, { group: 'A' }), card('a2', 2, { group: 'A' }), card('end', 3)],
  [link('top', 'a1'), link('a1', 'a2'), link('a2', 'end')]);
const inside = () => spec([card('a1', 1, { group: 'A' }), card('b1', 1, { group: 'A' }), card('a2', 2, { group: 'A' }), card('end', 3)],
  [link('a1', 'a2'), link('a2', 'end')]);
const buildPage = (s) => {
  const dir = tmp('build'), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir], { stdio: 'pipe' });
  return { dir, file, data: bakedData(readFileSync(join(dir, 'index.html'), 'utf8')) };
};
// The title as the page reckons it: an icon adds 20 px, each capital 12 px bold with 1.5 px spacing (layout.mjs groupTitleW).
const titleNeed = (g) => (g.icon ? 20 : 0) + textWidth(g.title.toUpperCase(), 12) + g.title.length * 1.5;
// Clear of every wire by 5 px along the flow of the row, the title band from titleY - 13 to titleY + 4.
const clearOfWires = (x, need, g, edges) => edges.every((e) => e.pts.slice(1).every((q, i) => {
  const p = e.pts[i];
  const xs = [Math.min(p[0], q[0]), Math.max(p[0], q[0])], ys = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
  return !(xs[0] < x + need + 5 && xs[1] > x - 5 && ys[0] < g.titleY + 4 && ys[1] > g.titleY - 13);
}));

test('TASK-191 a wire that enters the box through its title: titleX keeps the title and icon clear of every wire, inside the box', () => {
  const { data } = buildPage(enters());
  const g = data.groups.find((x) => x.id === 'A');
  assert.equal(typeof g.titleX, 'number', 'the baked group carries titleX');
  assert.ok(g.titleX > g.x + 12, `moved right of today's place, ${g.titleX} vs ${g.x + 12}`);
  assert.ok(g.titleX + titleNeed(g) <= g.x + g.w - 30, 'the title ends before the fold caret');
  assert.ok(clearOfWires(g.titleX, titleNeed(g), g, data.edges), 'no wire within 5 px of the title and its icon');
});

test('TASK-191 a box without a wire through its title has no titleX', () => {
  const { data } = buildPage(inside());
  const g = data.groups.find((x) => x.id === 'A');
  assert.equal('titleX' in g, false);
});

test('TASK-191 the step SVG draws the title and icon at titleX', () => {
  const { data, file } = buildPage(enters());
  const g = data.groups.find((x) => x.id === 'A');
  const out = tmp('svg');
  exportSteps(file, out);
  const svg = readFileSync(join(out, 'step-1.svg'), 'utf8');
  const titleTag = svg.match(/<text ([^>]*)>SERVICES</);
  assert.ok(titleTag, 'the title text is drawn');
  assert.equal(Number(/\bx="([^"]+)"/.exec(titleTag[1])[1]), g.titleX + 20, 'the text follows the icon, 20 px after titleX');
  const icon = svg.match(/<use ([^>]*href="#i-robot"[^>]*)\/?>/) || svg.match(/<use ([^>]*)href="#i-robot"/);
  assert.ok(icon, 'the icon is drawn');
  assert.equal(Number(/\bx="([^"]+)"/.exec(icon[1])[1]), g.titleX);
});

// The page: the title and the icon stand at titleX, still after a fold and an unfold of the box.
const PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()
want = float(sys.argv[2])
TITLE = '.group[data-group="A"] .head text'
ICON = '.group[data-group="A"] .head use'

with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(url, wait_until='load'); pg.wait_for_timeout(200)
    xs = lambda: pg.evaluate("() => [document.querySelector('%s').getAttribute('x'), document.querySelector('%s').getAttribute('x')]" % (TITLE, ICON))
    # the icon stands at titleX, the title text 20 px after it
    assert [float(v) for v in xs()] == [want + 20, want], ('drawn at', xs(), 'want', want)
    pg.click('.group[data-group="A"] .hit'); pg.wait_for_timeout(120)
    assert [float(v) for v in xs()] == [want + 20, want], ('folded at', xs())
    pg.click('.group[data-group="A"] .hit'); pg.wait_for_timeout(120)
    assert [float(v) for v in xs()] == [want + 20, want], ('unfolded at', xs())
    assert errors == [], errors
    b.close()
    print('ok')
`;

test('TASK-191 the page draws the title and the icon at titleX, also after a fold', (t) => {
  const { dir, data } = buildPage(enters());
  const want = data.groups.find((x) => x.id === 'A').titleX;
  const out = runPython(t, { modules: ['playwright'], source: PY, args: [join(dir, 'index.html'), String(want)] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

test('TASK-191 a CRLF checkout: rebuilding an unchanged page keeps its verify.json', () => {
  const { dir, file } = buildPage(inside());
  const vj = join(dir, 'verify.json'), page = join(dir, 'index.html');
  writeFileSync(vj, JSON.stringify({ ...JSON.parse(readFileSync(vj, 'utf8')), made: 'up' }, null, 2));
  writeFileSync(page, readFileSync(page, 'utf8').replace(/\n/g, '\r\n'));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir], { stdio: 'pipe' });
  assert.equal(JSON.parse(readFileSync(vj, 'utf8')).made, 'up', 'the made-up field survives a rebuild of the same page');
});
