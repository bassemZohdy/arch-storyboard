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

test('printing hides the controls and keeps the picture and caption; forced colours keep lines visible', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(root, 'examples/05-refund-process-flow/index.html')).href + '?paused&step=3');
    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    assert.equal(await page.evaluate(() => window.__storyboard.playing()), false, 'printing stops playback');
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.node')].some((n) => +getComputedStyle(n).opacity === 1)), 'the finished step is shown');
    assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('header')).display), 'none');
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector('#captext')).display), 'none');
    await page.emulateMedia({ media: 'screen', forcedColors: 'active' });
    const stroke = await page.evaluate(() => getComputedStyle(document.querySelector('.node .card')).stroke);
    assert.notEqual(stroke, 'none');
  } finally { await browser.close(); }
});

test('responsive: a phone gets a wrapped header and a pannable natural-size picture, a laptop and a 4K screen fit without page scroll', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const url = pathToFileURL(join(root, 'examples/13-support-handoff/index.html')).href + '?paused&step=3';
  try {
    for (const [w, h] of [[390, 844], [768, 1024], [1280, 720], [1920, 1080], [3840, 2160]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      await page.goto(url);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        svgW: document.querySelector('#svg').getBoundingClientRect().width, vw: window.__storyboard.view()[2],
        ctlRight: document.querySelector('#ctl').getBoundingClientRect().right, next: document.querySelector('#next').getBoundingClientRect().width }));
      assert.ok(m.sw <= w, `${w}px: no sideways page scroll (${m.sw})`);
      assert.ok(m.ctlRight <= w + 1, `${w}px: the controls stay on screen`);
      if (w <= 900) assert.ok(m.svgW >= m.vw - 1, `${w}px: the picture keeps its natural width so text stays readable`);
      else assert.ok(m.sh <= h, `${w}px: no vertical page scroll (${m.sh})`);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('a phone can switch the picture to fit the screen and back; a laptop is offered the button too', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const url = pathToFileURL(join(root, 'examples/13-support-handoff/index.html')).href + '?paused&step=3';
  try {
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 } }); await phone.goto(url);
    const width = () => phone.evaluate(() => document.querySelector('#svg').getBoundingClientRect().width);
    assert.ok(await width() > 1000, 'natural size is wider than the screen');
    await phone.click('#fit'); assert.ok(await width() <= 390, 'fit shows the whole picture');
    assert.equal(await phone.getAttribute('#fit', 'aria-pressed'), 'true');
    await phone.click('#fit'); assert.ok(await width() > 1000);
    const wide = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await wide.goto(url);
    assert.equal(await wide.isVisible('#fit'), true, 'the Fit button is offered at every width (FEAT-084)');
  } finally { await browser.close(); }
});

test('on a phone the stage scrolls along with the moving packet while playing', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(pathToFileURL(join(root, 'examples/13-support-handoff/index.html')).href + '?step=3');
    await page.evaluate(() => window.__storyboard.setRate(4));
    await page.waitForFunction(() => document.querySelector('#stage').scrollLeft > 50, null, { timeout: 15000 });
  } finally { await browser.close(); }
});

test('swiping the caption changes step on a touch screen', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(join(root, 'examples/13-support-handoff/index.html')).href + '?paused&step=2');
    const swipe = (from, to) => page.evaluate(([a, b]) => {
      const el = document.querySelector('#captext'), mk = (x, type) => new TouchEvent(type, { bubbles: true, cancelable: true,
        touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: x, clientY: 600 })],
        changedTouches: [new Touch({ identifier: 1, target: el, clientX: x, clientY: 600 })] });
      el.dispatchEvent(mk(a, 'touchstart')); el.dispatchEvent(mk(b, 'touchend'));
    }, [from, to]);
    const step = () => page.evaluate(() => window.__storyboard.step());
    await swipe(300, 100); assert.equal(await step(), 3);
    await swipe(100, 300); assert.equal(await step(), 2);
    await swipe(200, 210); assert.equal(await step(), 2, 'a tiny drag is not a swipe');
  } finally { await browser.close(); }
});

test('between phone and laptop widths no legend text is cut off', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    for (const w of [700, 1000, 1100, 1280]) for (const ex of ['05-refund-process-flow', '04-smart-city-agent']) {
      const page = await browser.newPage({ viewport: { width: w, height: 720 } });
      await page.goto(pathToFileURL(join(root, `examples/${ex}/index.html`)).href + '?paused&step=1');
      const cut = await page.evaluate(() => [...document.querySelectorAll('#legbody div')].filter((d) => d.scrollWidth > d.parentElement.clientWidth / (getComputedStyle(d.parentElement).gridTemplateColumns.split(' ').length) + 1).length);
      assert.equal(cut, 0, `${ex} at ${w}px has cut-off legend items`);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('header buttons never break their labels onto two lines at any width', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    for (const w of [390, 700, 1000, 1180, 1280]) {
      const page = await browser.newPage({ viewport: { width: w, height: 720 } });
      await page.goto(pathToFileURL(join(root, 'examples/05-refund-process-flow/index.html')).href + '?paused');
      const tall = await page.evaluate(() => [...document.querySelectorAll('#ctl button')].filter((b) => b.getBoundingClientRect().height > 46).map((b) => b.id));
      assert.deepEqual(tall, [], `${w}px: buttons wrapped`);
      await page.close();
    }
  } finally { await browser.close(); }
});

test('Space presses a button the keyboard focused, and plays or pauses everywhere else', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(root, 'examples/05-refund-process-flow/index.html')).href + '?paused&theme=light');
    const step = () => page.evaluate(() => window.__storyboard.step());
    const playing = () => page.evaluate(() => document.getAnimations().some((a) => a.playState === 'running'));
    // Keyboard focus: Tab to a control, then Space presses it and playback stays paused.
    await page.focus('#back'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'next');
    await page.keyboard.press(' '); assert.equal(await step(), 2); assert.equal(await playing(), false);
    // Mouse focus: after a click on Next, Space is still play/pause and the step stays.
    await page.click('#next'); assert.equal(await step(), 3);
    await page.keyboard.press(' '); assert.equal(await step(), 3); assert.equal(await playing(), true);
    // With no control focused, Space toggles back.
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press(' '); assert.equal(await playing(), false);
  } finally { await browser.close(); }
});

test('checklist buttons navigate by keyboard and the outline tracks previews, dimming and folded cards', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    const open = (name) => page.goto(pathToFileURL(join(root, 'examples', name, 'index.html')).href + '?paused');
    const outline = () => page.textContent('#outline');
    await open('08-release-pipeline');
    assert.match(await outline(), /Canary \(dimmed\)/);
    assert.doesNotMatch(await outline(), /Alerting/);
    await page.focus('#seek');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    assert.equal(await page.textContent('#addlist button[aria-current=step]'), 'Canary stage');
    assert.match(await outline(), /Alerting \(dimmed\)/);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.equal(await page.textContent('#addlist button[aria-current=step]'), 'Alerting');
    assert.match(await outline(), /Canary to Alerting \(error rate\)/);
    assert.doesNotMatch(await outline(), /Alerting \(dimmed\)/);
    assert.equal(await page.evaluate(() => window.__storyboard.playing()), false);
    await open('04-smart-city-agent');
    assert.match(await outline(), /Mobility proxy/);
    await page.click('.group[data-group="proxies"] .hit');
    assert.doesNotMatch(await outline(), /Mobility proxy/);
    assert.match(await outline(), /Service proxies \(collapsed\)/);
    await page.keyboard.press('Enter');
    assert.match(await outline(), /Mobility proxy/);
  } finally { await browser.close(); }
});

test('Play restarts a completed, non-looping story and a frozen timestamp stays in range', { skip: !chromium && 'playwright not installed' }, async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(root, 'examples/05-refund-process-flow/index.html')).href + '?step=4&paused&loop=0&t=999');
    const time = await page.evaluate(() => document.querySelector('#clock').getAnimations()[0].currentTime);
    assert.equal(time, await page.evaluate(() => window.__storyboard.duration() - 1));
    await page.click('#pp');
    await page.waitForFunction(() => !window.__storyboard.playing(), null, { timeout: 3000 });
    await page.click('#pp');
    assert.deepEqual(await page.evaluate(() => [window.__storyboard.step(), window.__storyboard.playing()]), [1, true]);
  } finally { await browser.close(); }
});

test('overlapping chips reuse the first free row when the shorter chip ends', { skip: !chromium && 'playwright not installed' }, async () => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtempSync, writeFileSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'asb-chip-')), file = join(dir, 'spec.json');
  const s = JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8'));
  s.steps[0].chips = [
    { node: 'web', text: 'Brief', at: 0, dur: 1 },
    { node: 'web', text: 'Ongoing', at: 0.5, dur: 4 },
    { node: 'web', text: 'Later', at: 1, dur: 2 },
  ];
  writeFileSync(file, JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(join(dir, 'index.html')).href + '?paused&t=2');
    const rows = await page.locator('.chip').evaluateAll((chips) => chips.map((c) => c.transform.baseVal[0].matrix.f));
    assert.equal(rows.length, 3);
    assert.deepEqual(rows, [rows[0], rows[0] + 21, rows[0]]);
  } finally { await browser.close(); }
});
