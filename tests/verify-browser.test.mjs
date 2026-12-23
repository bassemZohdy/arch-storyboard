// TASK-175: scripts/verify.py runs its gates in Chrome, Firefox or WebKit (--browser). The launch function lives in
// scripts/browser.py and is covered here with a fake Playwright (no browser); the CLI tests cover the argument check and
// the start-up failure. The browser name that verify.json records is checked in tests/build-mode.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findPython, runPython } from './helpers-python.mjs';
import { root, skip as noBrowser, launch as launchBrowser, buildExample, url } from './helpers-browser.mjs';

const scripts = join(root, 'scripts');
const verifyPy = join(scripts, 'verify.py');
const verifyDeps = ['PIL', 'numpy', 'playwright'];

// A fake Playwright session: each engine records the keyword arguments of its launch() and returns its own name.
// CHROME_PATH is pointed at an existing file (the node binary) so the chrome path is known without a real Chrome.
const FAKE_PLAYWRIGHT = `
import json, os, sys
sys.path.insert(0, sys.argv[1])
os.environ['CHROME_PATH'] = sys.argv[2]
import browser

calls = []
class Engine:
    def __init__(self, name):
        self.name = name
    def launch(self, **kwargs):
        calls.append([self.name, kwargs])
        return self.name
class FakePlaywright:
    chromium = Engine('chromium')
    firefox = Engine('firefox')
    webkit = Engine('webkit')

runs = {}
for name in browser.BROWSERS:
    calls.clear()
    runs[name] = {'returned': browser.launch(FakePlaywright(), name), 'calls': list(calls)}
calls.clear()
runs['default'] = {'returned': browser.launch(FakePlaywright()), 'calls': list(calls)}
try:
    browser.launch(FakePlaywright(), 'opera')
    unknown = None
except ValueError as e:
    unknown = str(e)
print(json.dumps({'browsers': list(browser.BROWSERS), 'runs': runs, 'unknown': unknown}))
`;

test('browser.launch: chrome gets --no-sandbox and the found path; firefox and webkit start their own engine with no arguments', (t) => {
  const out = runPython(t, { modules: ['sys'], source: FAKE_PLAYWRIGHT, args: [scripts, process.execPath] });
  if (out === null) return;
  const { browsers, runs, unknown } = JSON.parse(out);
  assert.deepEqual(browsers, ['chrome', 'firefox', 'webkit']);
  const chrome = [['chromium', { executable_path: process.execPath, args: ['--no-sandbox'] }]];
  assert.deepEqual(runs.chrome.calls, chrome);
  assert.deepEqual(runs.default.calls, chrome, 'chrome is the default');
  assert.deepEqual(runs.firefox, { returned: 'firefox', calls: [['firefox', {}]] });
  assert.deepEqual(runs.webkit, { returned: 'webkit', calls: [['webkit', {}]] });
  assert.match(unknown, /opera/);
});

test('verify.py rejects an unknown --browser and names the allowed values', (t) => {
  const py = findPython(verifyDeps);
  if (!py) return t.skip('python deps missing');
  const dir = mkdtempSync(join(tmpdir(), 'asb-opera-'));
  const r = spawnSync(py, [verifyPy, join(dir, 'spec.json'), dir, '--browser', 'opera'], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /invalid choice: 'opera'/);
  assert.match(r.stderr, /chrome.*firefox.*webkit/s);
});

test('a browser that cannot start gives one line naming it and exits 1 with no traceback', (t) => {
  const py = findPython(verifyDeps);
  if (!py) return t.skip('python deps missing');
  const dir = mkdtempSync(join(tmpdir(), 'asb-nobrowser-'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>page</title>');
  const noBrowsers = mkdtempSync(join(tmpdir(), 'asb-pw-empty-'));
  const r = spawnSync(py, [verifyPy, join(dir, 'spec.json'), dir, '--browser', 'firefox'], {
    encoding: 'utf8', env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: noBrowsers, CHROME_PATH: '' },
  });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.doesNotMatch(r.stderr, /Traceback/);
  const lines = r.stderr.trim().split(/\r?\n/);
  assert.equal(lines.length, 1, r.stderr);
  assert.match(lines[0], /^verify: could not start firefox: /);
  assert.match(lines[0], /python -m playwright install firefox/);
});

// The header's speed select: WebKit draws its own native control unless appearance is none, and the arrow is a background
// image that hover must not erase and touch screens must leave room for (the coarse-pointer rule sets the padding).
test('the speed select drops the native look, keeps its arrow through hover, and clears it on touch screens', { skip: noBrowser }, async () => {
  const dir = buildExample('01-monolith-to-services');
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    await page.goto(url(dir, '?step=1&paused&theme=dark'), { waitUntil: 'load' });
    const style = () => page.$eval('#rate', (s) => {
      const c = getComputedStyle(s);
      return { appearance: c.appearance, bgImage: c.backgroundImage, padRight: parseFloat(c.paddingRight) };
    });
    const plain = await style();
    assert.equal(plain.appearance, 'none', JSON.stringify(plain));
    assert.match(plain.bgImage, /linear-gradient/, JSON.stringify(plain));
    await page.hover('#rate');
    assert.match((await style()).bgImage, /linear-gradient/, 'hover keeps the arrow');
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, { name: 'hover', value: 'none' }] });
    const touch = await style();
    assert.ok(touch.padRight >= 20, `the arrow needs room on touch screens: ${JSON.stringify(touch)}`);
  } finally {
    await browser.close();
  }
});

// verify.py's theme gate: the header controls outside the step dots must be dark in dark and light in light.
const THEME_SOURCE = `
import json, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import verify
from page_browser import launch
from playwright.sync_api import sync_playwright
verify.URL = Path(sys.argv[2]).as_uri()
force = sys.argv[3] if len(sys.argv) > 3 else ''
with sync_playwright() as pw:
    b = launch(pw)
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    if force:
        pg.add_init_script("addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent=%s;document.head.append(s)})" % json.dumps(force))
    out = verify.theme_check(pg)
    b.close()
print(json.dumps(out))
`;

test('the theme gate passes the shipped header and reports a control that is off theme', (t) => {
  const py = findPython(verifyDeps);
  if (!py) return t.skip('python deps missing');
  const dir = buildExample('01-monolith-to-services');
  const page = join(dir, 'index.html');
  const plain = runPython(t, { modules: verifyDeps, source: THEME_SOURCE, args: [scripts, page] });
  if (plain === null) return;
  const ok = JSON.parse(plain);
  assert.deepEqual(ok.dark.controls_off_theme, [], JSON.stringify(ok.dark));
  assert.deepEqual(ok.light.controls_off_theme, [], JSON.stringify(ok.light));
  assert.equal(ok.ok, true, JSON.stringify(ok));
  // A light speed select on the dark header: the gate must name it and fail the themes check.
  const off = JSON.parse(runPython(t, { modules: verifyDeps, source: THEME_SOURCE, args: [scripts, page, '#rate{background:#fff!important}'] }));
  assert.ok(off.dark.controls_off_theme.includes('rate'), JSON.stringify(off.dark));
  assert.equal(off.ok, false);
});
