// Checkpoints: named, seekable moments in a step; optional ones are drawn differently; focus dims, never hides.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validate } from '../scripts/validate.mjs';
import { buildExample, launch, root, skip, url } from './helpers-browser.mjs';

const spec = () => JSON.parse(readFileSync(join(root, 'examples/40-chat-agent/spec.json'), 'utf8'));
const fails = (s) => { try { validate(s); return null; } catch (e) { return e.message; } };

test('a bad checkpoint fails with its path and a fix', () => {
  let s = spec(); s.steps[0].checkpoints[1].at = 'nope.start';
  assert.match(fails(s), /Invalid spec at \$\.steps\[0\]\.checkpoints\[1\]\.at: bad timing reference "nope\.start"\. Fix:/);
  s = spec(); s.steps[0].checkpoints[0].label = '';
  assert.match(fails(s), /checkpoints\[0\]\.label/);
  s = spec(); s.steps[0].checkpoints = Array.from({ length: 7 }, (_, i) => ({ label: 'c' + i, at: i }));
  assert.match(fails(s), /7 checkpoints; more than 6/);
  s = spec(); s.steps[1].focus = 'yes';
  assert.match(fails(s), /steps\[1\]\.focus: must be true or false/);
});

test('the page lists the checkpoints, seeks to one, marks the one playing and dims what the step does not use', { skip }, async () => {
  const dir = buildExample('40-chat-agent'), browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(url(dir, '?step=1&paused&cp=3'));
    const labels = () => page.$$eval('#cps button', (b) => b.map((x) => x.textContent));
    assert.deepEqual(await labels(), ['Model', 'Tools, if needed', 'Save', 'Reply']);
    await page.waitForTimeout(120);
    assert.equal(await page.textContent('#cps button[aria-current=step]'), 'Save', '?cp=3 seeks to the third checkpoint');
    assert.ok(await page.$eval('#cps button:nth-child(1)', (b) => !b.classList.contains('opt')) && await page.$eval('#cps li:nth-child(2) button', (b) => b.classList.contains('opt')), 'the optional moment is drawn dashed');
    await page.click('#cps li:nth-child(4) button'); await page.waitForTimeout(120);
    assert.equal(await page.textContent('#cps button[aria-current=step]'), 'Reply');
    // focus: step 1 dims nothing; step 2 dims the cards and wires the voice turn does not touch, but keeps them drawn
    assert.equal(await page.$$eval('.node.dim, .edge.dim', (e) => e.length), 0);
    await page.evaluate(() => window.__storyboard.go(1));
    const dim = await page.$$eval('.node.dim', (e) => e.map((x) => x.dataset.id).sort());
    assert.deepEqual(dim, ['store', 'tools', 'trace']);
    assert.ok(await page.$eval('.node[data-id=tools]', (e) => getComputedStyle(e).display !== 'none' && +getComputedStyle(e).opacity > 0), 'a dimmed card is still on the page');
    assert.equal(await page.$$eval('#cps button', (b) => b.length), 4);
    // an optional journey draws its packets lighter
    await page.evaluate(() => window.__storyboard.go(0));
    assert.ok((await page.evaluate(() => window.__storyboard.hops())).some((h) => h.optional));
    assert.ok(await page.$$eval('#L-packets .pk.opt', (e) => e.length) > 0);
  } finally { await browser.close(); }
});
