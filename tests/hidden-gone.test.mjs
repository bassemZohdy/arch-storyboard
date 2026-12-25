// TASK-197.1: `hidden: [steps]` on a link and on a boundary (not shown in those steps, winning over ghost and from), and the
// badge `gone` (a card dimmed in its ghost step, labelled GONE). Validator, export and page agree; the browser tests skip
// without Playwright. The timeline file (TASK-197.2) builds on these two.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validate, BADGES } from '../scripts/validate.mjs';
import { bakedData, renderStep, symbols } from '../scripts/export.mjs';
import { buildSpec, launch, skip, url } from './helpers-browser.mjs';

// Layered cards a, b, c in columns 0 to 2; links l1 (a to b) and l2 (b to c).
const node = (id, extra = {}) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], layer: 'abc'.indexOf(id), ...extra });
const step = (title, extra = {}, route = ['a', 'b']) => ({ title, caption: `${title} runs.`, journeys: [{ id: 'j', kind: 'req', at: 0.2, route }], ...extra });
const base = (extra = {}) => ({ version: 1, title: 'Hidden and gone', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: [node('a'), node('b', { title: 'Biz' }), node('c')], links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire' }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }], ...extra });
const edgesIn = (svg) => [...svg.matchAll(/<g class="edge" data-id="([^"]+)"/g)].map((m) => m[1]);
const groupsIn = (svg) => [...svg.matchAll(/<g class="group[^"]*" data-group="([^"]+)"/g)].map((m) => m[1]);

test('hidden and gone: the validator accepts a hidden list on a link and a boundary, and the badge gone everywhere', () => {
  assert.equal(BADGES.gone, 'GONE');
  const s = base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: [2] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')],
    links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [2] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }],
    badgeRules: [{ kinds: ['svc'], from: 3, badge: 'gone' }],
    steps: [step('One'), step('Two', { badges: { c: 'gone' } }, ['b', 'c']), step('Three', {}, ['b', 'c'])] });
  assert.doesNotThrow(() => validate(s));
  s.nodes[1].badges = { 2: 'gone' };
  assert.doesNotThrow(() => validate(s));
});

test('hidden and gone: a bad hidden list is refused with the path, as ghost is', () => {
  assert.throws(() => validate(base({ links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: 2 }], steps: [step('One'), step('Two')] })),
    (e) => /Invalid spec at \$\.links\[0\]\.hidden: must be an array of step numbers\. Fix: /.test(e.message));
  assert.throws(() => validate(base({ links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [0] }], steps: [step('One'), step('Two')] })),
    (e) => /Invalid spec at \$\.links\[0\]\.hidden\[0\]: must be a step number/.test(e.message));
  assert.throws(() => validate(base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: ['2'] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')], steps: [step('One'), step('Two')] })),
    (e) => /Invalid spec at \$\.groups\[0\]\.hidden\[0\]: must be a step number/.test(e.message));
});

test('hidden and gone: an unknown badge still fails and the fix lists gone', () => {
  assert.throws(() => validate(base({ steps: [step('One', { badges: { b: 'broken' } }), step('Two')] })),
    (e) => /unknown badge "broken"\. Fix: use new, changed, unchanged, ghost, failed, gone/.test(e.message));
});

test('hidden and gone: a journey over a wire hidden in its step is refused with a fix', () => {
  const s = base({ links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [2] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }],
    steps: [step('One'), step('Two', { journeys: [{ id: 'j', kind: 'req', at: 0.2, links: ['l1'] }] })] });
  assert.throws(() => validate(s), (e) => /journeys\[0\]\.links\[0\]: link "l1" is hidden at step 2\. Fix: .*hidden/.test(e.message));
});

test('hidden and gone: zoom to, or closing, a boundary in a step where it is hidden is refused', () => {
  const groups = [{ id: 'g', title: 'G', layer: 0, hidden: [2] }];
  const nodes = [node('a', { group: 'g' }), node('b'), node('c')];
  assert.throws(() => validate(base({ groups, nodes, steps: [step('One'), step('Two', { zoom: 'g' })] })),
    (e) => /\$\.steps\[1\]\.zoom: group "g" is hidden in step 2/.test(e.message));
  assert.throws(() => validate(base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: [2], closed: [2] }], nodes, steps: [step('One'), step('Two')] })),
    (e) => /\$\.groups\[0\]\.closed\[0\]: group "g" is hidden in step 2/.test(e.message));
  assert.doesNotThrow(() => validate(base({ groups, nodes, steps: [step('One', { zoom: 'g' }), step('Two')] })));
});

test('hidden and gone: a link or boundary that no step shows is a warning, one that some step shows is not', () => {
  const every = base({ links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [1, 2] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }], steps: [step('One', {}, ['b', 'c']), step('Two', {}, ['b', 'c'])] });
  const some = base({ links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [1] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }], steps: [step('One', {}, ['b', 'c']), step('Two', {}, ['b', 'c'])] });
  const hit = validate(every).find((w) => w.path === '$.links[0]');
  assert.ok(hit && /link "l1" is not shown in any of the 2 steps/.test(hit.problem), JSON.stringify(validate(every)));
  assert.match(hit.fix, /hidden/);
  assert.equal(validate(some).some((w) => w.path === '$.links[0]'), false, 'a step that shows the wire is no warning');
  const group = base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: [1, 2] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')], steps: [step('One'), step('Two')] });
  assert.ok(validate(group).some((w) => w.path === '$.groups[0]' && /group "g" is not shown in any of the 2 steps/.test(w.problem)));
});

test('hidden and gone: stories refuse a hidden link or boundary, and accept an empty list as the other from/ghost values', () => {
  const stories = [{ id: 'one', title: 'One', steps: [step('A')] }, { id: 'two', title: 'Two', steps: [step('B')] }];
  assert.throws(() => validate(base({ stories, links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [1] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }] })),
    (e) => /\$\.links\[0\]\.hidden: hidden is not allowed with stories/.test(e.message));
  assert.throws(() => validate(base({ stories, groups: [{ id: 'g', title: 'G', layer: 0, hidden: [1] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')] })),
    (e) => /\$\.groups\[0\]\.hidden: hidden is not allowed with stories/.test(e.message));
  assert.doesNotThrow(() => validate(base({ stories, links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }] })));
});

test('hidden and gone: the export draws no wire or boundary in its hidden step, and the rest as before', () => {
  const dir = buildSpec(base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: [2] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')],
    links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [2], ghost: [2] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }],
    steps: [step('One'), step('Two', {}, ['b', 'c'])] }));
  const data = bakedData(readFileSync(join(dir, 'index.html'), 'utf8'));
  assert.deepEqual(data.edges.find((e) => e.id === 'l1').hidden, [2]);
  const one = renderStep(data, 1, symbols(), 'dark'), two = renderStep(data, 2, symbols(), 'dark');
  assert.ok(edgesIn(one).includes('l1') && groupsIn(one).includes('g'), 'step 1 shows the wire and the boundary');
  assert.ok(!edgesIn(two).includes('l1'), 'hidden wins over ghost: the wire is not drawn in step 2');
  assert.ok(!groupsIn(two).includes('g'), 'the hidden boundary is not drawn in step 2');
});

test('hidden and gone: the page data writes hidden only when the spec sets it', () => {
  const plain = bakedData(readFileSync(join(buildSpec(base({ steps: [step('One'), step('Two')] })), 'index.html'), 'utf8'));
  assert.equal(plain.edges.some((e) => 'hidden' in e), false, 'no hidden key on any link');
  const set = bakedData(readFileSync(join(buildSpec(base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: [2] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')],
    steps: [step('One'), step('Two')] })), 'index.html'), 'utf8'));
  assert.deepEqual(set.groups.find((g) => g.id === 'g').hidden, [2]);
  assert.equal('hidden' in set.groups.find((g) => g.id === 'g') && set.edges.some((e) => 'hidden' in e), false);
});

test('hidden and gone: a card ghosted with the gone badge is dimmed and labelled GONE in the export; the failed outline is not used', () => {
  const dir = buildSpec(base({ steps: [step('One'), step('Two', { ghost: ['b'], badges: { b: 'gone' } })] }));
  const data = bakedData(readFileSync(join(dir, 'index.html'), 'utf8'));
  const two = renderStep(data, 2, symbols(), 'light');
  assert.match(two, /<g class="node" data-id="b" data-state="ghost"/, 'the card is dimmed');
  assert.match(two, /class="bdg gone"[^>]*>/);
  assert.match(two, />GONE</);
  assert.doesNotMatch(two, /class="node failed"/);
  assert.match(two, /\.bdg\.gone rect\{/, 'the step that draws GONE embeds its rule');
  assert.doesNotMatch(renderStep(data, 1, symbols(), 'light'), /\.bdg\.gone/, 'a step without GONE does not, so its export is unchanged');
  assert.equal(data.badgeLabels.gone, 'GONE');
  assert.ok(data.badgeW.gone > 0);
});

test('hidden and gone: the stylesheet and runtime know gone: a dashed fail outline on the page fill, and the glow in fail', () => {
  const html = readFileSync(join(buildSpec(base({ steps: [step('One'), step('Two', { ghost: ['b'], badges: { b: 'gone' } })] })), 'index.html'), 'utf8');
  assert.match(html, /\.bdg\.gone rect\{fill:var\(--bg\);stroke:var\(--fail\);stroke-dasharray:3 2\}/);
  assert.match(html, /\.bdg\.gone text\{fill:var\(--fail\)\}/);
  assert.match(html, /b === 'gone' \? 'var\(--fail\)' : 'var\(--chg\)'/);
  assert.doesNotMatch(html, /\.node\.gone/, 'no red card border for gone');
});

test('hidden and gone: the legend heading goes when the spec has no legend entries', () => {
  const none = readFileSync(join(buildSpec(base({ steps: [step('One'), step('Two')] })), 'index.html'), 'utf8');
  assert.match(none, /\$\('#legend'\)\.hidden = !DATA\.legend\.length/);
});

// A boundary folded by the reader while a step hides it: its cards show in that step (no box to reopen), and the fold
// applies again when the boundary comes back, as the reader left it.
test('hidden and gone (browser): a boundary folded by the reader shows its cards while a step hides it, and folds again when it returns', { skip }, async (t) => {
  const dir = buildSpec(base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: [2] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')],
    steps: [step('One', {}, ['b', 'c']), step('Two', {}, ['b', 'c']), step('Three', {}, ['b', 'c'])] }));
  const browser = await launch(['--force-device-scale-factor=1']);
  t.after(() => browser.close());
  const page = await browser.newPage();
  const shown = () => page.evaluate(() => document.querySelector('.node[data-id="a"]').style.display !== 'none');
  await page.goto(url(dir, '?step=1&paused'));
  await page.evaluate(() => window.__storyboard.toggleGroup('g'));
  assert.equal(await shown(), false, 'folded in step 1: card a is hidden');
  await page.evaluate(() => window.__storyboard.go(1));
  assert.equal(await shown(), true, 'step 2 hides the boundary: card a shows');
  assert.deepEqual(await page.evaluate(() => window.__storyboard.collapsed()), ['g'], 'the reader fold is kept');
  await page.evaluate(() => window.__storyboard.go(2));
  assert.equal(await shown(), false, 'back in step 3: the boundary folds again, and card a is hidden');
});

test('hidden and gone (browser): a wire hidden in this step is not listed in the card panel', { skip }, async (t) => {
  const dir = buildSpec(base({ links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire', hidden: [2] }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }],
    steps: [step('One', {}, ['a', 'b']), step('Two', {}, ['b', 'c'])] }));
  const browser = await launch(['--force-device-scale-factor=1']);
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url(dir, '?step=1&paused'));
  assert.equal(await page.evaluate(() => document.querySelector('#legend').hidden), true, 'the empty legend is hidden');
  await page.evaluate(() => window.__storyboard.showCard('a'));
  assert.match(await page.evaluate(() => document.querySelector('#plinklist').textContent), /B/, 'step 1 lists the wire to B');
  await page.evaluate(() => window.__storyboard.go(1));
  await page.evaluate(() => window.__storyboard.showCard('a'));
  assert.equal(await page.evaluate(() => window.__storyboard.card()), 'a', 'the panel is open on card a');
  assert.equal(await page.evaluate(() => document.querySelector('#plinks').hidden), true, 'step 2 does not list the hidden wire, the only one of card a');
});

test('hidden and gone (browser): the card panel names the boundary only in a step that shows it', { skip }, async (t) => {
  const dir = buildSpec(base({ groups: [{ id: 'g', title: 'G', layer: 0, hidden: [2] }], nodes: [node('a', { group: 'g' }), node('b'), node('c')],
    steps: [step('One', {}, ['b', 'c']), step('Two', {}, ['b', 'c'])] }));
  const browser = await launch(['--force-device-scale-factor=1']);
  t.after(() => browser.close());
  const page = await browser.newPage();
  const box = () => page.evaluate(() => { const s = document.querySelector('#pbox'); return s.hidden ? null : s.textContent.trim(); });
  await page.goto(url(dir, '?step=1&paused'));
  await page.evaluate(() => window.__storyboard.showCard('a'));
  assert.match(await box(), /In G$/, 'step 1 shows the boundary');
  await page.evaluate(() => window.__storyboard.go(1));
  assert.equal(await box(), null, 'step 2 hides it, and the open panel follows');
});
