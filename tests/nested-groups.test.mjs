// A layer-spanning boundary may hold other boundaries: an OpenShift cluster around two namespaces. The parent box wraps
// both namespace boxes and nothing outside them, and the player and the exports draw that same containment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bakedData, renderStep } from '../scripts/export.mjs';
import { buildSpec, launch, root, skip, url } from './helpers-browser.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { validate } from '../scripts/validate.mjs';

const node = (id, title, layer, order, group) => ({ id, kind: 'svc', title, sub: [], size: [130, 44], layer, order, ...(group ? { group } : {}) });
const spec = () => ({ version: 1, title: 'nested', kinds: { svc: { color: '#a5b4fc' } }, edgeKinds: { c: { color: '#64748b', width: 2 } },
  traffic: { t: { color: '#38bdf8', shape: 'circle', filled: true } }, legend: [{ kind: 't', label: 'x' }],
  nodes: [node('user', 'Browser', 0, 1), node('gw', 'Gateway', 1, 1, 'a'), node('chat', 'Chat service', 2, 1, 'a'), node('agent', 'Agent', 3, 1, 'b'), node('tools', 'Tools', 4, 1, 'b'), node('llm', 'Model API', 5, 1), node('lk', 'LiveKit', 5, 2)],
  groups: [{ id: 'os', title: 'OpenShift cluster', spanLayers: true }, { id: 'a', title: 'Namespace chat', spanLayers: true, parent: 'os' }, { id: 'b', title: 'Namespace agents', spanLayers: true, parent: 'os' }],
  links: [['user', 'gw'], ['gw', 'chat'], ['chat', 'agent'], ['agent', 'tools'], ['agent', 'llm'], ['chat', 'lk']].map(([f, t], i) => ({ id: 'l' + i, from: f, to: t, kind: 'c' })),
  steps: [{ title: 's', caption: 'c', journeys: [{ id: 'a', kind: 't', at: 0.4, route: ['user', 'gw', 'chat', 'agent', 'llm'] }] }] });
const inside = (o, i) => i.x >= o.x && i.y >= o.y && i.x + i.w <= o.x + o.w && i.y + i.h <= o.y + o.h;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('the parent boundary encloses both namespaces and no outside card', () => {
  const data = bakedData(readFileSync(join(buildSpec(spec()), 'index.html'), 'utf8'));
  const g = Object.fromEntries(data.groups.map((x) => [x.id, x])), n = Object.fromEntries(data.nodes.map((x) => [x.id, x]));
  assert.ok(inside(g.os, g.a) && inside(g.os, g.b), 'both namespace boxes lie inside the cluster box');
  assert.ok(g.os.w > g.a.w && g.os.h >= g.a.h + 20, 'the cluster box is larger than each namespace, with room for its title');
  for (const id of ['gw', 'chat']) assert.ok(inside(g.a, n[id]));
  for (const id of ['agent', 'tools']) assert.ok(inside(g.b, n[id]));
  for (const id of ['user', 'llm', 'lk']) assert.ok(!overlap(g.os, n[id]), `${id} is outside the cluster`);
  assert.deepEqual(g.os.kids.sort(), ['a', 'b']);
  assert.deepEqual(g.os.members.sort(), ['agent', 'chat', 'gw', 'tools'], 'folding the cluster folds every card in both namespaces');
});

test('the SVG export draws the same containment', () => {
  const data = bakedData(readFileSync(join(buildSpec(spec()), 'index.html'), 'utf8'));
  const svg = renderStep(data, 1, undefined, 'light'), box = (id) => { const m = new RegExp(`data-group="${id}"[^>]*><rect x="([\\d.-]+)" y="([\\d.-]+)" width="([\\d.]+)" height="([\\d.]+)"`).exec(svg); return { x: +m[1], y: +m[2], w: +m[3], h: +m[4] }; };
  assert.ok(inside(box('os'), box('a')) && inside(box('os'), box('b')));
  assert.deepEqual(box('os'), (({ x, y, w, h }) => ({ x, y, w, h }))(data.groups.find((x) => x.id === 'os')));
});

test('in the player the parent boundary folds both namespaces and keeps the wires to the outside', { skip }, async () => {
  const dir = buildSpec(spec()), browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(url(dir, '?paused&t=3&fit'));
    const shown = () => page.$$eval('.node', (e) => e.filter((x) => x.style.display !== 'none').map((x) => x.dataset.id).sort());
    assert.equal((await shown()).length, 7);
    await page.evaluate(() => window.__storyboard.toggleGroup('os'));
    assert.deepEqual(await shown(), ['lk', 'llm', 'user']);
    assert.ok(await page.$$eval('.group', (g) => g.filter((x) => x.style.display === 'none').map((x) => x.dataset.group).sort().join()) === 'a,b', 'the namespace boxes fold away with their parent');
    const edges = await page.$$eval('.edge', (e) => e.filter((x) => x.style.display !== 'none').length);
    assert.ok(edges >= 3, 'wires from the folded cluster to Browser, Model API and LiveKit stay drawn');
  } finally { await browser.close(); }
});

// Group parents are checked for every diagram type, before the type's own checks: an unknown parent, a group that is its own
// parent and a loop (spanning or not) fail validation, and build fails fast with the message instead of walking the loop.
test('a parent that is unknown, its own group or part of a loop fails in every diagram type, and build fails fast', () => {
  const fails = (mutate, path, problem) => { const s = spec(); mutate(s); assert.throws(() => validate(s), (e) => e.message.startsWith(`Invalid spec at ${path}:`) && e.message.includes(problem), path); };
  fails((s) => { s.groups[1].parent = 'nowhere'; }, '$.groups[1].parent', 'unknown parent group "nowhere"');
  fails((s) => { s.groups[1].parent = 'a'; }, '$.groups[1].parent', 'group "a" is its own parent');
  fails((s) => { s.groups[0].parent = 'a'; }, '$.groups[0].parent', 'groups nest in a loop: os > a > os');
  fails((s) => { s.groups.forEach((g) => { delete g.spanLayers; g.layer = 0; }); s.groups[0].parent = 'a'; }, '$.groups[0].parent', 'groups nest in a loop');
  const dir = mkdtempSync(join(tmpdir(), 'asb-loop-'));
  const s = spec(); s.groups[0].parent = 'a';
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(s));
  const r = spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir], { encoding: 'utf8', timeout: 30000 });
  assert.equal(r.status, 1, 'build exits 1 instead of hanging');
  assert.match(r.stderr, /^Invalid spec at \$\.groups\[0\]\.parent: groups nest in a loop/);
  assert.doesNotMatch(r.stderr, /\n\s+at /, 'no stack');
});
