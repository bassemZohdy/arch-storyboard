// TASK-014: step-level `appear` and `ghost` lists drive the page runtime and the SVG export.
// A step's lists override the node's own from/ghost for that step only, then normal rules resume.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData, renderStep } from '../scripts/export.mjs';
import { validate } from '../scripts/validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = () => ({
  version: 1,
  title: 'Step appear and ghost',
  kinds: { client: { color: '#38bdf8' }, svc: { color: '#a5b4fc' } },
  edgeKinds: { front: { color: '#64748b', width: 2 } },
  traffic: { request: { color: '#38bdf8', shape: 'circle', filled: true },
             response: { color: '#4ade80', shape: 'circle', filled: false } },
  nodes: [
    { id: 'app', kind: 'client', title: 'App', sub: ['client'], size: [120, 44], layer: 0, ports: ['E:out'] },
    { id: 'api', kind: 'client', title: 'API', sub: ['service'], size: [120, 44], layer: 1, order: 1, ports: ['W:in', 'E:out'] },
    { id: 'alt', kind: 'client', title: 'Alt', sub: ['toggle'], size: [120, 44], layer: 1, order: 2, ports: ['W:in'] },
    { id: 'svc', kind: 'svc', title: 'Svc', sub: ['later'], size: [120, 44], layer: 2, order: 1, ports: ['W:in'], from: 3 },
    { id: 'later', kind: 'svc', title: 'Later', sub: ['next'], size: [120, 44], layer: 2, order: 2, ports: ['W:in'], from: 3, ghost: [2] },
  ],
  links: [
    { id: 'l_app_api', from: 'app.out', to: 'api.in', kind: 'front' },
    { id: 'l_app_alt', from: 'app.out', to: 'alt.in', kind: 'front' },
    { id: 'l_api_svc', from: 'api.out', to: 'svc.in', kind: 'front' },
    { id: 'l_api_later', from: 'api.out', to: 'later.in', kind: 'front' },
  ],
  steps: [
    { title: 'Start', caption: 'App calls the API.',
      journeys: [{ id: 'j1', kind: 'request', reply: 'response', roundTrip: true, at: 0.3, route: ['app', 'api'] }] },
    { title: 'Preview', caption: 'Svc is previewed; Alt is dimmed for this step only.',
      appear: ['svc'], ghost: ['alt'],
      journeys: [{ id: 'j2', kind: 'request', reply: 'response', roundTrip: true, at: 0.3, route: ['app', 'api', 'svc'] }] },
    { title: 'Live', caption: 'Svc is live from here on.',
      journeys: [{ id: 'j3', kind: 'request', reply: 'response', roundTrip: true, at: 0.3, route: ['app', 'api', 'svc'] }] },
  ],
});

const build = (s) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-t014-'));
  const input = join(dir, 'spec.json');
  writeFileSync(input, JSON.stringify(s));
  const r = spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), input, dir], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  return { dir, html, data: bakedData(html) };
};
const svgFor = (data, step) => renderStep(data, step, undefined, 'dark');
const stateOf = (svg, id) => (svg.match(new RegExp(`<g class="node[^"]*" data-id="${id}" data-state="(\\w+)"`)) || [])[1];
const edgeState = (svg, id) => (svg.match(new RegExp(`<g class="edge" data-id="${id}"[^>]* data-state="(\\w+)"`)) || [])[1];
const badgeNodes = (svg, badge) => [...svg.matchAll(new RegExp(`<g class="bdg ${badge}" data-node="([^"]+)"`, 'g'))].map((m) => m[1]);

test('TASK-014 the validator accepts step-level appear and ghost, and rejects unknown node ids', () => {
  assert.doesNotThrow(() => validate(spec()));
  const bad = spec();
  bad.steps[1].appear = ['svc', 'nope'];
  assert.throws(() => validate(bad), (e) => {
    assert.match(e.message, /^Invalid spec at \$\.steps\[1\]\.appear\[\d\]: unknown node/);
    assert.match(e.message, /Fix: /);
    return true;
  });
  const badGhost = spec();
  badGhost.steps[1].ghost = ['alt', 'nope'];
  assert.throws(() => validate(badGhost), /Invalid spec at \$\.steps\[1\]\.ghost\[\d\]: unknown node/);
});

test('TASK-014 the build bakes the step lists into DATA', () => {
  const { data } = build(spec());
  assert.deepEqual(data.steps[1].appear, ['svc']);
  assert.deepEqual(data.steps[1].ghost, ['alt']);
});

test('TASK-014 export: a step appear shows the node at that step only, and feeds its edges', () => {
  const { data } = build(spec());
  const s1 = svgFor(data, 1), s2 = svgFor(data, 2), s3 = svgFor(data, 3);
  assert.equal(stateOf(s1, 'svc'), undefined, 'svc is not drawn before its appear step');
  assert.equal(stateOf(s2, 'svc'), 'on', 'svc is fully shown at its appear step');
  assert.equal(stateOf(s3, 'svc'), 'on', 'svc stays on from its own from step');
  assert.equal(edgeState(s1, 'l_api_svc'), undefined, 'the link to svc is off while svc is off');
  assert.equal(edgeState(s2, 'l_api_svc'), 'on', 'the link to svc is on at the appear step');
  assert.equal(edgeState(s3, 'l_api_svc'), 'on');
});

test('TASK-014 export: a step ghost dims the node at that step only, without the NOT YET badge', () => {
  const { data } = build(spec());
  const s1 = svgFor(data, 1), s2 = svgFor(data, 2), s3 = svgFor(data, 3);
  assert.equal(stateOf(s2, 'alt'), 'ghost', 'alt is dimmed at its step-ghost step');
  assert.equal(stateOf(s1, 'alt'), 'on', 'alt is normal before the step ghost');
  assert.equal(stateOf(s3, 'alt'), 'on', 'alt is normal after the step ghost');
  assert.deepEqual(badgeNodes(s2, 'ghost'), ['later'], 'only the node-level ghost carries NOT YET');
  assert.deepEqual(badgeNodes(s1, 'ghost'), [], 'no ghost badges before the node-level ghost step');
  assert.equal(edgeState(s2, 'l_app_alt'), 'ghost', 'a link to a step-ghosted endpoint is ghost');
  assert.equal(edgeState(s1, 'l_app_alt'), 'on');
});

test('TASK-014 export: a step ghost is dimmed and dashed by attributes, like a node-level ghost', () => {
  const { data } = build(spec());
  const svg = svgFor(data, 2);
  const alt = svg.match(/<g class="node" data-id="alt" data-state="ghost"([^>]*)>/);
  assert.ok(alt, 'alt is a ghost node');
  assert.equal(alt[1].match(/opacity="([^"]+)"/)?.[1], '.42', 'alt is dimmed by an attribute');
  assert.match(svg.match(/data-id="alt"[^>]*>(<rect class="card"[^>]*>)/)[1], /stroke-dasharray="6 4"/, 'alt card is dashed');
});

// The real page runtime, measured in a browser like footer-title.test.mjs does. Skipped without Python+Chrome.
const PY = `
import glob, json, os, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
path, steps = sys.argv[1], int(sys.argv[2])
with sync_playwright() as p:
    candidates = [os.environ.get('CHROME_PATH'), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', shutil.which('google-chrome'), shutil.which('chrome')]
    try:
        candidates.append(p.chromium.executable_path)
    except Exception:
        pass
    for pat in ('AppData/Local/ms-playwright/chromium-*/chrome-win64/chrome.exe',
                '.cache/ms-playwright/chromium-*/chrome-linux/chrome'):
        candidates += sorted(glob.glob(str(Path.home() / pat)))
    chrome = next((c for c in candidates if c and Path(c).is_file()), None)
    if not chrome:
        sys.exit(3)
    b = p.chromium.launch(executable_path=chrome, args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    out = {}
    for step in range(1, steps + 1):
        pg.goto(Path(path).resolve().as_uri() + f'?step={step}&paused', wait_until='load')
        pg.wait_for_timeout(250)
        out[step] = pg.evaluate("""()=>({
          nodes: Object.fromEntries([...document.querySelectorAll('.node')].map(n=>[n.dataset.id,n.dataset.state])),
          badges: [...document.querySelectorAll('#L-badges .bdg')].map(b=>b.getAttribute('class').trim()).filter(c=>c!=='bdg'),
        })""")
    print(json.dumps(out))
    b.close()
`;
const python = ['python3', 'python'].find((py) =>
  spawnSync(py, ['-c', 'import PIL, numpy, playwright'], { stdio: 'ignore' }).status === 0);

test('TASK-014 the page runtime applies the same step appear/ghost states and badges', (t) => {
  const s = spec();
  const { dir } = build(s);
  if (!python) return t.skip('python deps missing');
  const pyFile = join(mkdtempSync(join(tmpdir(), 'asb-t014py-')), 'states.py');
  writeFileSync(pyFile, PY);
  const r = spawnSync(python, [pyFile, join(dir, 'index.html'), String(s.steps.length)], { encoding: 'utf8' });
  if (r.status === 3) return t.skip('no Chrome available');
  assert.equal(r.status, 0, `${r.error || ''} ${r.stderr}`);
  const steps = JSON.parse(r.stdout);
  assert.deepEqual(steps[1].nodes.svc, 'off');
  assert.deepEqual(steps[2].nodes.svc, 'on', 'svc is shown at its appear step');
  assert.deepEqual(steps[2].nodes.alt, 'ghost', 'alt is dimmed at its step-ghost step');
  assert.deepEqual(steps[1].nodes.alt, 'on');
  assert.deepEqual(steps[3].nodes.alt, 'on', 'alt returns to on after the step ghost');
  assert.deepEqual(steps[2].nodes.later, 'ghost', 'the node-level ghost is still a ghost');
  assert.deepEqual(steps[2].badges, ['bdg ghost'], 'only the node-level ghost shows NOT YET at step 2');
});
