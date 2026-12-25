// TASK-182.3: the "failed" badge for every diagram. A step sets it; it stays on the card in the following steps of the same
// story (or of the whole diagram without stories) until a later step gives the card another badge. Page and exports agree
// because the carry is done once, at build time (expandStories). The browser test skips without Playwright.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate, BADGES } from '../scripts/validate.mjs';
import { expandStories } from '../scripts/stories.mjs';
import { bakedData, renderStep, symbols } from '../scripts/export.mjs';
import { buildSpec, launch, skip, url } from './helpers-browser.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Steps without stories need a layer on every card: a, b, c, d sit in columns 0 to 3.
const node = (id, extra = {}) => ({ id, kind: 'svc', title: id.toUpperCase(), sub: [], size: [120, 44], layer: 'abcd'.indexOf(id), ...extra });
const step = (title, extra = {}, route = ['a', 'b']) => ({ title, caption: `${title} runs.`, journeys: [{ id: 'j', kind: 'req', at: 0.2, route }], ...extra });
const base = (extra) => ({ version: 1, title: 'Failures', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: [node('a'), node('b', { title: 'Biz' }), node('c')], links: [{ id: 'l1', from: 'a', to: 'b', kind: 'wire' }, { id: 'l2', from: 'b', to: 'c', kind: 'wire' }], ...extra });
const withStories = (stories) => base({ stories });
const carried = (steps) => steps.map((s) => s.badges ?? {});

test('TASK-182.3 failed: a badge name with the label FAILED; an unknown badge still fails with the list', () => {
  assert.equal(BADGES.failed, 'FAILED');
  assert.doesNotThrow(() => validate(base({ steps: [step('One', { badges: { b: 'failed' } }), step('Two')] })));
  assert.doesNotThrow(() => validate(base({ nodes: [node('a'), node('b', { badges: { 2: 'failed' } }), node('c')], steps: [step('One'), step('Two')] })));
  assert.throws(() => validate(base({ steps: [step('One', { badges: { b: 'broken' } }), step('Two')] })),
    (e) => /Invalid spec at \$\.steps\[0\]\.badges\.b: unknown badge "broken"\. Fix: use new, changed, unchanged, ghost, failed/.test(e.message));
});

test('TASK-182.3 carry: a failed card stays failed in the following steps until a later step gives it another badge', () => {
  const s = base({ steps: [step('One', { badges: { b: 'failed' } }), step('Two'), step('Three'), step('Four', { badges: { b: 'changed' } }), step('Five')] });
  assert.deepEqual(carried(expandStories(s).steps), [{ b: 'failed' }, { b: 'failed' }, { b: 'failed' }, { b: 'changed' }, {}]);
});

test('TASK-182.3 carry: a later failed on the same card keeps it failed; another card is not carried', () => {
  const s = base({ steps: [step('One', { badges: { b: 'failed' } }), step('Two', { badges: { c: 'failed' } }), step('Three')] });
  assert.deepEqual(carried(expandStories(s).steps), [{ b: 'failed' }, { b: 'failed', c: 'failed' }, { b: 'failed', c: 'failed' }]);
});

test('TASK-182.3 carry: the carry ends with its story; the next story starts clean', () => {
  const s = withStories([
    { id: 'ok-run', title: 'OK run', steps: [step('One'), step('Two', { badges: { b: 'failed' } })] },
    { id: 'failing', title: 'Failing run', steps: [step('Three'), step('Four', { badges: { b: 'failed' } }), step('Five')] },
    { id: 'after', title: 'After', steps: [step('Six'), step('Seven')] },
  ]);
  assert.deepEqual(carried(expandStories(s).steps), [{}, { b: 'failed' }, {}, { b: 'failed' }, { b: 'failed' }, {}, {}]);
});

test('TASK-182.3 carry: the author object is not changed', () => {
  const s = base({ steps: [step('One', { badges: { b: 'failed' } }), step('Two')] });
  expandStories(s);
  validate(s);
  assert.deepEqual(s.steps.map((x) => x.badges), [{ b: 'failed' }, undefined], 'the carry is not written into the author steps');
});

test('TASK-182.3 carry: a badge in the node map at a later step is not overwritten by the carry', () => {
  const s = base({ nodes: [node('a'), node('b', { badges: { 2: 'changed' } }), node('c')], steps: [step('One', { badges: { b: 'failed' } }), step('Two'), step('Three')] });
  const steps = expandStories(s).steps;
  assert.equal(steps[1].badges?.b, undefined, 'the node map badge of step 2 is left to the card');
  assert.equal(steps[2].badges.b, 'failed', 'the carry resumes after it');
});

test('TASK-182.3 carry: a step that changes the card to new keeps new, and the steps without failed are returned as written', () => {
  const s = base({ steps: [step('One', { badges: { b: 'failed' } }), step('Two', { badges: { b: 'new' } }), step('Three')] });
  const steps = expandStories(s).steps;
  assert.deepEqual(carried(steps), [{ b: 'failed' }, { b: 'new' }, {}]);
  const plain = base({ steps: [step('One'), step('Two')] });
  assert.equal(expandStories(plain), plain, 'a diagram without failed is not copied');
});

test('TASK-182.3 page: the baked steps carry the failed badge and the label FAILED', () => {
  const dir = buildSpec(withStories([
    { id: 'one', title: 'One', steps: [step('First'), step('Second', { badges: { b: 'failed' } }), step('Third')] },
    { id: 'two', title: 'Two', steps: [step('Again')] },
  ]));
  const data = bakedData(readFileSync(join(dir, 'index.html'), 'utf8'));
  assert.deepEqual(data.steps.map((s) => s.badges?.b ?? null), [null, 'failed', 'failed', null]);
  assert.equal(data.badgeLabels.failed, 'FAILED');
  assert.ok(data.badgeW.failed > 0);
});

test('TASK-182.3 page: the stylesheet and the runtime know the failed badge in both themes, forced colours and 3D', () => {
  const dir = buildSpec(base({ steps: [step('One', { badges: { b: 'failed' } }), step('Two')], features: ['3d'] }));
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.match(html, /\.node\.failed \.card\{stroke:var\(--fail\)/);
  assert.match(html, /\.bdg\.failed rect\{fill:var\(--fail\)\}\.bdg\.failed text\{fill:var\(--faili\)\}/);
  assert.match(html, /--fail:#[0-9a-f]{6}/);
  assert.match(html, /forced-colors:active\)\{.*\.node\.failed \.card\{stroke-width:3/);
  assert.match(html, /classList\.toggle\('failed', b === 'failed'\)/);
  assert.ok(html.includes("['failed', '--fail']"), 'the 3D side faces take the failed colour, with the changed ones');
  assert.match(html, /'failed'\s*\?\s*'var\(--fail\)'|b === 'failed' (?:\|\| b === 'gone' )?\? 'var\(--fail\)'/);
  assert.match(readFileSync(join(root, 'scripts/theme.mjs'), 'utf8'), /\bfail faili\b/);
});

test('TASK-182.3 export: the step SVG draws the failed card with its outline and the FAILED badge', () => {
  const dir = buildSpec(base({ steps: [step('One', { badges: { b: 'failed' } }), step('Two')] }));
  const data = bakedData(readFileSync(join(dir, 'index.html'), 'utf8'));
  const two = renderStep(data, 2, symbols(), 'light'), one = renderStep(data, 1, symbols(), 'dark');
  assert.match(two, /<g class="node failed" data-id="b"/);
  assert.match(two, /class="bdg failed"/);
  assert.match(two, />FAILED</);
  assert.match(one, /class="bdg failed"/);
  assert.match(two, /\.node\.failed \.card/, 'the outline rule is inlined with the card');
});

test('TASK-182.3 page: a failed card is not dimmed by focus; a card no journey touches is', { skip }, async (t) => {
  const dir = buildSpec(base({ nodes: [node('a'), node('b', { title: 'Biz' }), node('c'), node('d')],
    steps: [step('One', { badges: { c: 'failed' }, focus: true }), step('Two', { focus: true })] }));
  const browser = await launch(['--force-device-scale-factor=1']);
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url(dir, '?step=2'));
  const dimmed = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.node')].map((e) => [e.dataset.id, e.classList.contains('dim')])));
  assert.equal(dimmed.c, false, 'the failed card, carried into step 2, is not dimmed');
  assert.equal(dimmed.d, true, 'a card no journey touches is dimmed');
  assert.equal(await page.evaluate(() => document.querySelector('.node[data-id="c"]').classList.contains('failed')), true);
});

test('TASK-182.3 page: the card panel names a failed card, and forced colours keep its heavier outline', { skip }, async (t) => {
  const dir = buildSpec(base({ nodes: [node('a'), node('b', { title: 'Biz' }), node('c'), node('d')],
    steps: [step('One', { badges: { c: 'failed' }, focus: true }), step('Two', { focus: true })] }));
  const browser = await launch(['--force-device-scale-factor=1']);
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(url(dir, '?step=2'));
  const outline = await page.evaluate(() => document.querySelector('#outline').textContent);
  assert.match(outline, /C \(failed\)/, 'the card panel says the card is failed');
  assert.doesNotMatch(outline, /A \(failed\)/);
  const forced = await browser.newPage();
  await forced.emulateMedia({ forcedColors: 'active' });
  await forced.goto(url(dir, '?step=2'));
  const width = await forced.evaluate(() => getComputedStyle(document.querySelector('.node[data-id="c"] .card')).strokeWidth);
  assert.equal(width, '3px', 'under forced colours the failed card keeps a 3 px outline');
});
