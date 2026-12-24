// Build checks found while writing new examples: a chip is measured against its own node only, and a
// span-layers group leaves room for the badge of a member card so the badge never covers the group title.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = (over) => ({ version: 1, title: 't', kinds: { k: { color: '#a5b4fc' } }, edgeKinds: { e: { color: '#64748b' } },
  traffic: { q: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: [
    { id: 'a', kind: 'k', title: 'A', sub: [], size: [120, 40], layer: 0, order: 1, from: 1 },
    { id: 'b', kind: 'k', title: 'B', sub: [], size: [120, 40], layer: 1, order: 1, from: 1 }],
  links: [{ id: 'l', from: 'a', to: 'b', kind: 'e' }],
  steps: [{ title: 's', caption: 'c', journeys: [{ id: 'j', kind: 'q', at: 0.4, route: ['a', 'b'] }] }], ...over });
const build = (s) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-chk-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(s));
  const r = spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir], { encoding: 'utf8' });
  return { r, html: r.status === 0 ? readFileSync(join(dir, 'index.html'), 'utf8') : '' };
};

const withChips = (w, chips) => spec({
  nodes: [
    { id: 'x', kind: 'k', title: 'X', sub: [], size: [w, 40], layer: 0, order: 1, from: 1 },
    { id: 'z', kind: 'k', title: 'Z', sub: [], size: [w, 40], layer: 0, order: 2, from: 1, newAt: 1 },
    { id: 'y', kind: 'k', title: 'Y', sub: [], size: [120, 40], layer: 1, order: 1, from: 1 }],
  links: [{ id: 'l', from: 'x', to: 'y', kind: 'e' }, { id: 'm', from: 'z', to: 'y', kind: 'e' }],
  steps: [{ title: 's', caption: 'c', journeys: [{ id: 'j', kind: 'q', at: 0.4, route: ['x', 'y'] }], chips }] });

test('a chip is checked against the node that carries it, not every chip text in the spec', () => {
  // X carries a short chip; the wide chip belongs to Y, far from Z's badge. The wide text must not be tried on X.
  const { r } = build(withChips(200, [{ node: 'x', text: 'ok', at: 0.4, dur: 1.5 },
    { node: 'y', text: 'a wide pill of thirty letters', at: 0.4, dur: 1.5 }]));
  assert.equal(r.status, 0, r.stderr);
});

test('a chip that really touches a badge still fails and names the chip on its own node', () => {
  const { r } = build(withChips(100, [{ node: 'x', text: 'hello', at: 0.4, dur: 1.5 }]));
  assert.notEqual(r.status, 0, 'the chip under X reaches the NEW badge on Z');
  assert.match(r.stderr, /chip "hello" on x touches badge new on z/);
});

const grouped = (title, badge) => spec({ groups: [{ id: 'g', title, spanLayers: true }],
  nodes: [
    { id: 'a', kind: 'k', title: 'A', sub: [], size: [120, 40], layer: 0, order: 1, from: 1, group: 'g', ...(badge ? { newAt: 1 } : {}) },
    { id: 'b', kind: 'k', title: 'B', sub: [], size: [120, 40], layer: 1, order: 1, from: 1, group: 'g' }] });
const padOf = (s) => {
  const { r, html } = build(s);
  assert.equal(r.status, 0, r.stderr);
  const d = bakedData(html);
  return { g: d.groups.find((x) => x.id === 'g'), a: d.nodes.find((n) => n.id === 'a') };
};

test('a span-layers group keeps its title clear of a member badge that lies under the title text', () => {
  const { g, a } = padOf(grouped('A rather long group title', true));
  // Caps text ends about 19 px below the box top; the badge starts 12 px above its card.
  assert.ok(g.y + 19 <= a.y - 12, `title (to ${g.y + 19}) reaches the badge (from ${a.y - 12})`);
});

test('a badge clear of the title text keeps the compact top padding of a span-layers group', () => {
  const { g, a } = padOf(grouped('G', true));
  assert.equal(Math.round(a.y - g.y), 26);
});

test('a span-layers group without badges keeps its compact top padding', () => {
  const { g, a } = padOf(grouped('A rather long group title', false));
  assert.equal(Math.round(a.y - g.y), 26);
});

test('TASK-115 an ELK boundary is at least as wide as its title row', () => {
  const s = spec({ groups: [{ id: 'g', title: 'A fairly long boundary title', icon: 'cloud', layer: 0 }],
    nodes: [
      { id: 'a', kind: 'k', title: 'A', sub: [], size: [80, 40], layer: 0, order: 1, from: 1, group: 'g' },
      { id: 'b', kind: 'k', title: 'B', sub: [], size: [80, 40], layer: 1, order: 1, from: 1 }] });
  const { r, html } = build(s);
  assert.equal(r.status, 0, r.stderr);
  const g = bakedData(html).groups.find((x) => x.id === 'g');
  // icon 22 + caps text (12 px, 1.5 px spacing) + caret 22 + padding: about 250 px for this title
  assert.ok(g.w >= 240, `the group is ${g.w} px wide; its title row needs about 250`);
});

// TASK-182.1 room: a span-layers boundary narrower than its title is widened to the width the title needs (it used to fail).
test('TASK-115 a span-layers boundary whose members are narrower than its title is widened to the width the title needs', () => {
  const s = spec({ groups: [{ id: 'g', title: 'A fairly long boundary title', icon: 'cloud', spanLayers: true }],
    nodes: [
      { id: 'a', kind: 'k', title: 'A', sub: [], size: [80, 40], layer: 0, order: 1, from: 1, group: 'g' },
      { id: 'b', kind: 'k', title: 'B', sub: [], size: [80, 40], layer: 1, order: 1, from: 1 }] });
  const { r, html } = build(s);
  assert.equal(r.status, 0, r.stderr);
  const g = bakedData(html).groups.find((x) => x.id === 'g');
  assert.ok(g.w >= 240, `the group is ${g.w} px wide; its title row needs about 250`);
});

// TASK-117: a swimlane has no layer/order hints; its label error names gap.
test('a swimlane label that touches a card tells the author to raise gap', async () => {
  const { execFileSync } = await import('node:child_process'); const { mkdtempSync, writeFileSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
  const s = JSON.parse(readFileSync(new URL('../examples/20-hospital-triage/spec.json', import.meta.url), 'utf8'));
  s.gap = 30; s.links.find((l) => l.label).label = 'needs review by the doctor';
  const dir = mkdtempSync(join(tmpdir(), 'asb-sw-')); writeFileSync(join(dir, 's.json'), JSON.stringify(s));
  assert.throws(() => execFileSync('node', [fileURLToPath(new URL('../scripts/build.mjs', import.meta.url)), join(dir, 's.json'), dir], { stdio: 'pipe' }), (e) => /raise gap/.test(String(e.stderr)));
});
