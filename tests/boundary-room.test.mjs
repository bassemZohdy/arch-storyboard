// TASK-182.1 room: a boundary that spans layers gets the space its box needs, by moving the cards beyond a line.
// Plain node tests: the specs are small and generic, the picture is checked from the baked data of the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const tmp = (name) => mkdtempSync(join(tmpdir(), `asb-room-${name}-`));
const build = (spec) => {
  const dir = tmp('build'), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(spec));
  return { r: spawnSync(process.execPath, [BUILD, file, join(dir, 'out')], { encoding: 'utf8' }), out: join(dir, 'out') };
};

// Spec helpers: layered cards with explicit layers, boundaries that span layers, one step that rides the first link.
const kinds = { svc: { color: '#38bdf8' } }, edgeKinds = { wire: { color: '#64748b' } };
const traffic = { req: { color: '#38bdf8', shape: 'circle', filled: true } };
const card = (id, layer, extra = {}) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], layer, ...extra });
const link = (from, to, extra = {}) => ({ id: `${from}_${to}`, from, to, kind: 'wire', ...extra });
const boundary = (id, title, extra = {}) => ({ id, title, spanLayers: true, ...extra });
const spec = (nodes, links, groups = [], direction = 'DOWN') => ({
  version: 1, title: 'Room', direction, kinds, edgeKinds, traffic, groups, nodes, links,
  steps: [{ title: 'Only', caption: 'One step.', journeys: [{ id: 'j', kind: 'req', at: 0.2, route: [links[0].from, links[0].to] }] }],
});

// The picture: the boxes are the page's groups, the cards its nodes, the links its edges (points, ends on the cards).
const hit = (a, b, m = 0) => a.x < b.x + b.w - m && b.x < a.x + a.w - m && a.y < b.y + b.h - m && b.y < a.y + a.h - m;
const onEdge = (p, r) => {
  const t = 0.6, inX = p[0] >= r.x - t && p[0] <= r.x + r.w + t, inY = p[1] >= r.y - t && p[1] <= r.y + r.h + t;
  const onSide = Math.abs(p[0] - r.x) < t || Math.abs(p[0] - r.x - r.w) < t || Math.abs(p[1] - r.y) < t || Math.abs(p[1] - r.y - r.h) < t;
  return inX && inY && onSide;
};
// Builds the spec, asserts the picture holds, and returns the baked data for extra checks.
const pictureHolds = (s) => {
  const { r, out } = build(s);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const data = bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
  const byId = Object.fromEntries(data.nodes.map((n) => [n.id, n]));
  for (const g of data.groups) for (const n of data.nodes) if (!g.members.includes(n.id))
    assert.ok(!hit(n, g), `card ${n.id} is inside the box of ${g.id}`);
  for (const g of data.groups) for (const h of data.groups) {
    if (g === h || g.kids.includes(h.id) || h.kids.includes(g.id)) continue;
    assert.ok(!hit(g, h), `boxes ${g.id} and ${h.id} overlap`);
  }
  for (const e of data.edges) {
    const a = byId[e.a], b = byId[e.b], first = e.pts[0], last = e.pts[e.pts.length - 1];
    assert.ok(onEdge(first, a), `link ${e.id} does not start on the edge of ${e.a}`);
    assert.ok(onEdge(last, b), `link ${e.id} does not end on the edge of ${e.b}`);
    for (let k = 1; k < e.pts.length; k++) {
      const [p, q] = [e.pts[k - 1], e.pts[k]];
      assert.ok(Math.abs(p[0] - q[0]) < 0.6 || Math.abs(p[1] - q[1]) < 0.6, `link ${e.id} is not orthogonal`);
      const seg = { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]), h: Math.abs(p[1] - q[1]) };
      for (const n of data.nodes) if (n.id !== e.a && n.id !== e.b) assert.ok(!hit(seg, n, 1), `link ${e.id} crosses card ${n.id}`);
    }
  }
  return { data, out };
};

// Outer boundary O, inner boundary I inside it; a card above, the cards of both boundaries in row 1 and row 2, one below.
const twoLevels = (direction = 'DOWN') => spec([
  card('top', 0), card('o1', 1, { group: 'O' }), card('i1', 1, { group: 'I' }), card('o2', 2, { group: 'O' }), card('i2', 2, { group: 'I' }), card('end', 3),
], [link('top', 'i1'), link('top', 'o1'), link('i1', 'i2'), link('o1', 'o2'), link('i2', 'end'), link('o2', 'end')],
[boundary('O', 'Outer'), boundary('I', 'Inner', { parent: 'O' })], direction);

test('TASK-182.1 room: inner and outer boundary start in the same row', () => {
  pictureHolds(twoLevels());
});

// Three boundaries nested A > B > C, all starting in the same row; the cards of each one are listed outer first.
const threeLevels = (direction = 'DOWN') => spec([
  card('top', 0), card('a1', 1, { group: 'A' }), card('b1', 1, { group: 'B' }), card('c1', 1, { group: 'C' }),
  card('a2', 2, { group: 'A' }), card('b2', 2, { group: 'B' }), card('c2', 2, { group: 'C' }), card('end', 3),
], [link('top', 'c1'), link('top', 'a1'), link('c1', 'c2'), link('a1', 'a2'), link('a2', 'end'), link('c2', 'end')],
[boundary('A', 'Top level'), boundary('B', 'Middle', { parent: 'A' }), boundary('C', 'Inner', { parent: 'B' })], direction);

test('TASK-182.1 room: three boundary levels, all starting in the same row', () => {
  pictureHolds(threeLevels());
});

test('TASK-182.1 room: RIGHT direction, three boundary levels starting in one column', () => {
  pictureHolds(threeLevels('RIGHT'));
});

test('TASK-182.1 room: inner and outer boundary end in the same row, with a card below', () => {
  const s = spec([
    card('top', 0), card('o1', 1, { group: 'O' }), card('i1', 1, { group: 'I' }), card('o2', 2, { group: 'O' }), card('i2', 2, { group: 'I' }),
    card('m2', 2, { group: 'M' }), card('end', 3),
  ], [link('top', 'i1'), link('top', 'o1'), link('i1', 'i2'), link('o1', 'o2'), link('i2', 'end'), link('o2', 'end'), link('o1', 'm2'), link('m2', 'end')],
  [boundary('O', 'Outer'), boundary('I', 'Inner', { parent: 'O' }), boundary('M', 'Middle', { parent: 'O' })]);
  pictureHolds(s);
});

test('TASK-182.1 room: two boundaries in consecutive rows, the first ending where the second starts', () => {
  const s = spec([
    card('start', 0), card('a1', 1, { group: 'A' }), card('b1', 2, { group: 'B' }), card('b2', 3, { group: 'B' }), card('end', 4),
  ], [link('start', 'a1'), link('a1', 'b1'), link('b1', 'b2'), link('b2', 'end')],
  [boundary('A', 'First'), boundary('B', 'Second')]);
  pictureHolds(s);
});

test('TASK-182.1 room: a badge under the title of a boundary that starts in the same row', () => {
  const s = twoLevels();
  s.nodes.find((n) => n.id === 'o1').badges = { 1: 'failed' };
  pictureHolds(s);
});

test('TASK-182.1 room: RIGHT direction, the same two boundaries starting in one column', () => {
  pictureHolds(twoLevels('RIGHT'));
});

test('TASK-182.1 room: link labels near the line that the boundaries need', () => {
  const s = twoLevels();
  s.links.find((l) => l.id === 'top_i1').label = 'sync';
  s.links.find((l) => l.id === 'o1_o2').label = 'answer';
  const { data } = pictureHolds(s);
  assert.ok(data.edges.some((e) => e.label), 'the labelled links are drawn with their labels');
});

test('TASK-182.1 room: a link that runs along the line the boundaries need', () => {
  const s = twoLevels();
  s.links.push(link('top', 'o2', { id: 'skip' }));
  pictureHolds(s);
});

test('TASK-182.1 room: a boundary around one small card whose title is wider than the card', () => {
  const s = spec([card('top', 0), card('a', 1, { group: 'G', size: [80, 44] }), card('end', 2)],
    [link('top', 'a'), link('a', 'end')], [boundary('G', 'A very long boundary title for one small card')]);
  const { data } = pictureHolds(s);
  const g = data.groups.find((x) => x.id === 'G');
  assert.ok(g.w >= 80 + 24, 'the box holds its card');
});

test('TASK-182 review: two unrelated boundaries that share a row build with their boxes 8 px apart', () => {
  const s = spec([card('start', 0), card('a1', 1, { group: 'A', gap: 1 }), card('b1', 1, { group: 'B', gap: 1 }), card('end', 2)],
    [link('start', 'a1'), link('start', 'b1'), link('a1', 'end'), link('b1', 'end')],
    [boundary('A', 'First'), boundary('B', 'Second')]);
  const { data } = pictureHolds(s);
  const [a, b] = ['A', 'B'].map((id) => data.groups.find((g) => g.id === id)).sort((p, q) => p.x - q.x);
  assert.ok(Math.abs(b.x - (a.x + a.w) - 8) < 0.2, `the boxes are ${b.x - (a.x + a.w)} px apart`);
});

// TASK-182 review: left to right, boundaries one above the other over the same two layers. Each box keeps 12 px below its cards
// and 26 px above them (38 px where a badge sits under the title). The layout leaves 26 px between the cards, so the boxes overlap
// until room is made.
const lrStacked = (letters, cards = {}) => {
  const nodes = [card('start', 0)], links = [];
  for (const g of letters) {
    nodes.push(card(`${g}1`, 1, { group: g, ...cards[g + 1] }), card(`${g}2`, 2, { group: g }));
    links.push(link('start', `${g}1`), link(`${g}1`, `${g}2`), link(`${g}2`, 'end'));
  }
  nodes.push(card('end', 3));
  return spec(nodes, links, letters.map((g) => boundary(g, `Team ${g}`)), 'RIGHT');
};

test('TASK-182 review: two boundaries stacked left to right over two layers build with their boxes apart', () => {
  pictureHolds(lrStacked(['A', 'B']));
});
test('TASK-182 review: three boundaries stacked left to right build with their boxes apart', () => {
  pictureHolds(lrStacked(['A', 'B', 'C']));
});
test('TASK-182 review: stacked left to right with a badge under the title of the top card builds with the boxes apart', () => {
  pictureHolds(lrStacked(['A', 'B'], { A1: { badges: { 1: 'failed' } } }));
});
test('TASK-182 review: a card with a written gap below 26 px takes the larger gap of its neighbour as its base', () => {
  const { data } = pictureHolds(lrStacked(['A', 'B'], { A1: { gap: 10 }, B1: { gap: 1 } }));
  const [a, b] = ['A', 'B'].map((id) => data.groups.find((g) => g.id === id)).sort((p, q) => p.y - q.y);
  assert.ok(Math.abs(b.y - (a.y + a.h) - 8) < 0.2, `the boxes are ${b.y - (a.y + a.h)} px apart`);
});

// A layout that gives no help: makeRoomAcross must put back the geometry, the gaps, the card order and the ports as they were.
test('TASK-182 review: when more room cannot help, the geometry, gaps, card order and ports are restored', async () => {
  const room = await import('../scripts/room.mjs');
  const nodes = [{ id: 'p', layer: 1, gap: 1, ports: ['E:o_p'] }, { id: 'q', layer: 1, ports: ['W:i_q'] }];
  const geo = {
    nodes: { p: { x: 12, y: 0, w: 80, h: 44 }, q: { x: 100, y: 0, w: 80, h: 44 } },
    groups: { A: { x: 0, y: -26, w: 104, h: 70 }, B: { x: 88, y: -26, w: 120, h: 70 } }, edges: {}, labels: {},
  };
  const before = structuredClone({ geo, nodes });
  const ctx = { flow: 'y', boxes: () => {}, members: (g) => ({ A: ['p'], B: ['q'] })[g], related: () => false, layer: (id) => nodes.find((n) => n.id === id).layer };
  const relayout = async () => {
    nodes.reverse(); nodes.forEach((n) => n.ports.reverse());
    return { nodes: { ...geo.nodes }, groups: { ...geo.groups }, edges: {}, labels: {} };
  };
  await room.makeRoomAcross(geo, ctx, nodes, relayout);
  assert.deepEqual({ geo, nodes }, before);
});

// TASK-182 review: boundaries that still overlap once the room is made are a warning, not a refusal: the build succeeds, the
// text output and the --json verdict both name the pair. Boundary B holds one card in the last layer, boundary A has cards in
// every layer, and no space between the cards of the two can help.
test('TASK-182 review: boundaries that still overlap after the room is made build with a warning', () => {
  const x = { sub: ['x'] };
  const s = spec([
    card('start', 0), card('lone', 4, { group: 'B', size: [130, 44] }), card('a1', 1, { group: 'A', size: [100, 44], badges: { 1: 'failed' }, ...x }),
    card('a1b', 1, { group: 'A', size: [130, 44], ...x }), card('a2', 2, { group: 'A', size: [130, 44], ...x }), card('a3', 3, { group: 'A', size: [100, 44] }),
    card('a4', 4, { group: 'A', size: [100, 44], ...x }), card('end1', 5), card('c1', 1, { group: 'C', size: [110, 44], ...x }), card('end2', 5),
  ], [link('start', 'lone'), link('a1', 'a1b'), link('a1b', 'a2'), link('a2', 'a3'), link('a3', 'a4'), link('a4', 'end1'), link('start', 'c1'), link('c1', 'end2'), link('a1b', 'lone')],
  [boundary('B', 'Team B'), boundary('A', 'Team A'), boundary('C', 'Team C')], 'RIGHT');
  const { r } = build(s);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Warning at \$\.groups: boundaries B and A overlap\. Fix: put one of them in another layer/);
  const dir = tmp('warn'), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(s));
  const j = spawnSync(process.execPath, [BUILD, file, join(dir, 'out'), '--json'], { encoding: 'utf8' });
  assert.equal(j.status, 0, j.stderr);
  assert.deepEqual(JSON.parse(j.stdout).warnings.map((w) => w.path), ['$.groups']);
});
