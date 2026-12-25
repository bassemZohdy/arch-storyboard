// TASK-189: a card whose id is a name every object inherits (constructor, toString) must not take another card's badge. The badge
// of a step is read from the step's own properties only. Checked in headless Chrome through Python; skips without Python Playwright.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');

// Two cards with inherited names, one ordinary card that the first step marks as changed.
const spec = () => ({
  version: 1, title: 'Inherited ids',
  kinds: { svc: { color: '#2dd4bf' } },
  edgeKinds: { call: { color: '#94a3b8' } },
  traffic: { request: { color: '#38bdf8', shape: 'circle', filled: true } },
  legend: [{ kind: 'request', label: 'Request' }],
  nodes: [
    { id: 'constructor', kind: 'svc', title: 'Constructor card', size: [170, 54], layer: 0, order: 1, sub: ['one line'] },
    { id: 'toString', kind: 'svc', title: 'String card', size: [170, 54], layer: 0, order: 2, sub: ['one line'] },
    { id: 'shop', kind: 'svc', title: 'Shop API', size: [170, 54], layer: 1, order: 1, sub: ['one line'] },
  ],
  links: [{ id: 'c_s', from: 'constructor', to: 'shop', kind: 'call' }, { id: 't_s', from: 'toString', to: 'shop', kind: 'call' }],
  steps: [
    { title: 'Shop changed', caption: 'The shop API changed.', badges: { shop: 'changed' },
      journeys: [{ id: 'j', kind: 'request', at: 0.2, links: ['c_s'] }] },
    { title: 'Later', caption: 'Nothing new.' },
  ],
});

const PY = `
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

url = Path(sys.argv[1]).resolve().as_uri()

with sync_playwright() as p:
    b = launch(p)
    for q in ['?step=1&paused', '?step=2&paused', '?step=1']:
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        pg = ctx.new_page()
        pg.errors = []
        pg.on('pageerror', lambda e: pg.errors.append(str(e)))
        pg.on('console', lambda m: pg.errors.append(m.text) if m.type == 'error' else None)
        pg.goto(url + q, wait_until='load')
        pg.wait_for_function("!!window.__storyboard && document.fonts.status === 'loaded'")
        pg.wait_for_timeout(900)
        shown = pg.evaluate("() => [...document.querySelectorAll('#L-badges .bdg')].filter((g) => g.getAttribute('opacity') === '1').map((g) => g.getAttribute('class'))")
        want = ['bdg changed'] if q.startswith('?step=1') else []
        assert shown == want, (q, shown, want)
        assert pg.errors == [], (q, pg.errors)
        ctx.close()
    b.close()
    print('ok')
`;

test('TASK-189 a card named constructor or toString takes no badge of another card', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-ids-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec()));
  execFileSync(process.execPath, [BUILD, join(dir, 'spec.json'), dir]);
  const out = runPython(t, { modules: ['playwright'], source: PY, args: [join(dir, 'index.html')] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});
