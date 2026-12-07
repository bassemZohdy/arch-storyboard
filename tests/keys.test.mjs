// FEAT-061: keyboard shortcuts (Home, End, l, t) in the built page. Needs Playwright and Chrome; skipped without them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
import { createRequire } from 'node:module';
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* skipped below */ }
test('Home and End jump to the first and last step; l toggles the loop; t toggles the theme', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(root, 'examples/05-refund-process-flow/index.html')).href + '?paused&theme=light');
    const step = () => page.evaluate(() => window.__storyboard.step());
    await page.keyboard.press('End'); assert.ok((await step()) > 1);
    await page.keyboard.press('Home'); assert.equal(await step(), 1);
    const loop = () => page.textContent('#loop');
    const before = await loop(); await page.keyboard.press('l'); assert.notEqual(await loop(), before);
    await page.keyboard.press('t'); assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  } finally { await browser.close(); }
});

test('a screen-reader outline lists the parts shown at the current step and the picture is named', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(root, 'examples/05-refund-process-flow/index.html')).href + '?paused&step=1');
    const outline = () => page.textContent('#outline');
    const first = await outline();
    assert.match(first, /Shows .*Request/); assert.doesNotMatch(first, /Refund record/);
    assert.match(await page.getAttribute('#svg', 'aria-label'), /Refund requests.*Step 1 of 4/);
    await page.keyboard.press('End');
    assert.match(await outline(), /Refund record/);
    assert.equal(await page.getAttribute('#cap', 'aria-live'), 'polite');
  } finally { await browser.close(); }
});
