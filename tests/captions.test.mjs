// A caption wraps in full. At 1280 and 1400 px a three-line caption used to lose its third line (max-height 32 px):
// the sentence that said tracing does not block the reply was the one clipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildSpec, launch, root, skip, url } from './helpers-browser.mjs';

const LONG = 'A message reaches the agent through the gateway and the chat service. The agent asks the model, calls tools only if the model asks for them, saves the turn and replies. Traces leave in parallel and never block the reply to the user.';
const spec = () => {
  const s = JSON.parse(readFileSync(join(root, 'examples/05-refund-process-flow/spec.json'), 'utf8'));
  s.steps.forEach((st, i) => { st.caption = i % 2 ? 'Short.' : LONG; });
  return s;
};
const clipped = (page) => page.evaluate(() => ['#captext', '#cap'].filter((s) => { const e = document.querySelector(s); return e.scrollHeight > e.clientHeight + 1; }));

test('a long caption is never clipped at 1280, 1400 or 1920 px, on every step', { skip }, async () => {
  const dir = buildSpec(spec()), browser = await launch();
  try {
    const page = await browser.newPage();
    for (const [w, h] of [[1280, 720], [1400, 800], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(url(dir, '?paused'));
      const heights = [];
      for (let i = 0; i < 4; i++) {
        await page.evaluate((k) => window.__storyboard.go(k), i);
        assert.deepEqual(await clipped(page), [], `${w}px step ${i + 1}`);
        const r = await page.evaluate(() => { const f = document.querySelector('footer').getBoundingClientRect(), c = document.querySelector('#captext').getBoundingClientRect(); return { f: f.height, bottom: c.bottom, fb: f.bottom, vh: innerHeight }; });
        assert.ok(r.bottom <= r.fb + 1 && r.fb <= r.vh + 1, `${w}px: the caption ends inside the footer, which ends inside the window`);
        heights.push(r.f);
      }
      assert.equal(new Set(heights).size, 1, `${w}px: the footer keeps one height across steps, so the picture does not jump`);
    }
  } finally { await browser.close(); }
});

test('the measurement would have caught the old clip', { skip }, async () => {
  const dir = buildSpec(spec()), browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(url(dir, '?paused'));
    await page.addStyleTag({ content: '#captext{max-height:32px!important;overflow:hidden!important;min-height:0!important}' });
    assert.ok((await clipped(page)).includes('#captext'));
  } finally { await browser.close(); }
});
