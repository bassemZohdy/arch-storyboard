// FEAT-027: sequence diagrams draw alt/loop/opt frames and activation bars, from baked geometry,
// revealed with the from_step of their messages, identically on the page and in the SVG export.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData, renderStep } from '../scripts/export.mjs';
import { validate } from '../scripts/validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = () => ({
  version: 1,
  diagram: 'sequence',
  title: 'Frames and activation bars',
  kinds: { client: { color: '#38bdf8' }, svc: { color: '#a5b4fc' }, ext: { color: '#94a3b8' } },
  edgeKinds: { call: { color: '#64748b', width: 2 }, reply: { color: '#4ade80', dash: '5 4', width: 2 } },
  traffic: { request: { color: '#38bdf8', shape: 'circle', filled: true },
             response: { color: '#4ade80', shape: 'circle', filled: false } },
  nodes: [
    { id: 'a', kind: 'client', title: 'A', sub: [], size: [110, 40], order: 1 },
    { id: 'b', kind: 'svc', title: 'B', sub: [], size: [110, 40], order: 2 },
    { id: 'c', kind: 'ext', title: 'C', sub: [], size: [110, 40], order: 3 },
  ],
  links: [
    { id: 'm1', from: 'a', to: 'b', kind: 'call', label: 'start', activate: ['a'] },
    { id: 'm2', from: 'b', to: 'c', kind: 'call', label: 'work', activate: 'c', from_step: 2 },
    { id: 'm3', from: 'c', to: 'b', kind: 'reply', label: 'done', from_step: 2 },
    { id: 'm4', from: 'b', to: 'a', kind: 'reply', label: 'back' },
  ],
  frames: [{ id: 'f1', kind: 'loop', label: 'retry', messages: ['m2', 'm3'], from_step: 2 }],
  steps: [
    { title: 'Start', caption: 'A calls B.',
      journeys: [{ id: 'j1', kind: 'request', at: 0.3, links: ['m1'] }] },
    { title: 'Work', caption: 'B calls C inside a loop frame and gets a reply.',
      journeys: [{ id: 'j1', kind: 'request', at: 0.3, links: ['m1'] },
                 { id: 'j2', kind: 'request', at: 'j1.end', offset: .2, links: ['m2'] },
                 { id: 'j3', kind: 'response', at: 'j2.end', offset: .3, links: ['m3'] },
                 { id: 'j4', kind: 'response', at: 'j3.end', offset: .2, links: ['m4'] }] },
  ],
});

const build = (s) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-f027-'));
  const input = join(dir, 'spec.json');
  writeFileSync(input, JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), input, dir]);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  return { dir, html, data: bakedData(html) };
};
const svgFor = (data, step) => renderStep(data, step, undefined, 'dark');

test('FEAT-027 the validator accepts frames and activate, and rejects the bad cases', () => {
  assert.doesNotThrow(() => validate(spec()));
  const at = (s, mutate, path) => { mutate(s); assert.throws(() => validate(s), (e) => {
    assert.ok(e.message.startsWith(`Invalid spec at ${path}`), `expected ${path}, got: ${e.message}`);
    assert.match(e.message, /Fix: .{8,}/);
    return true;
  }); };
  at(spec(), (s) => { s.frames[0].kind = 'while'; }, '$.frames[0].kind');
  at(spec(), (s) => { s.frames[0].messages = ['m2', 'nope']; }, '$.frames[0].messages[1]');
  at(spec(), (s) => { s.frames[0].messages = []; }, '$.frames[0].messages');
  at(spec(), (s) => { s.frames[0].from_step = 0; }, '$.frames[0].from_step');
  at(spec(), (s) => { s.frames.push({ ...s.frames[0] }); }, '$.frames[1].id');
  at(spec(), (s) => { s.links[1].activate = 'nobody'; }, '$.links[1].activate');
  at(spec(), (s) => { s.links[1].activate = ['c', 'nobody']; }, '$.links[1].activate[1]');
});

test('FEAT-027 the build bakes frame and bar geometry from the message rows', () => {
  const { data } = build(spec());
  const f = data.frames[0];
  assert.equal(f.id, 'f1');
  assert.equal(f.kind, 'loop');
  assert.equal(f.label, 'retry');
  assert.equal(f.from, 2, 'a frame is visible from its own from_step');
  assert.deepEqual(f.msgs, ['m2', 'm3']);
  const m2 = data.edges.find((e) => e.id === 'm2'), m3 = data.edges.find((e) => e.id === 'm3');
  assert.equal(f.y + 22, m2.pts[0][1], 'the tab band sits exactly above the first framed message');
  assert.ok(f.y + f.h >= m3.pts[0][1] + 6, 'the frame holds its last message');
  for (const n of data.nodes.filter((n) => ['b', 'c'].includes(n.id))) {
    assert.ok(f.x <= n.x && n.x + n.w <= f.x + f.w, `the frame spans participant ${n.id}`);
  }
  const bar = (id) => data.bars.find((b) => b.id === id);
  assert.deepEqual(bar('m2.c'), { id: 'm2.c', node: 'c', from: 2, ...(() => { const { id, node, from, ...g } = bar('m2.c'); return g; })() },
    'a bar is visible from the from_step of the message that activates it');
  assert.equal(bar('m2.c').from, 2);
  assert.equal(bar('m1.a').from, 1);
  assert.equal(Math.round(bar('m2.c').x + bar('m2.c').w / 2), data.nodes.find((n) => n.id === 'c').cx,
    'a bar sits on its participant lifeline');
  assert.ok(bar('m1.a').y < m2.pts[0][1], 'the bar starts at its message row');
  // a's involvement ends at m4: the bar spans from m1's row to just past m4's row.
  const m4 = data.edges.find((e) => e.id === 'm4');
  assert.ok(Math.abs(bar('m1.a').y + bar('m1.a').h - (m4.pts[0][1] + 4)) < 0.6, 'the bar ends at the last involvement');
});

test('FEAT-027 the SVG export draws the frame and bars with the right kind, label and step gating', () => {
  const { data } = build(spec());
  const s1 = svgFor(data, 1), s2 = svgFor(data, 2);
  assert.ok(!s1.includes('class="frame"'), 'the frame is not drawn before its from_step');
  assert.ok(!s1.includes('data-bar="m2.c"'), 'the m2 bar is hidden at step 1');
  assert.ok(s1.includes('data-bar="m1.a"'), 'the m1 bar is on from step 1');
  const fr = s2.match(/<g class="frame" data-frame="f1" data-state="on">[\s\S]*?<\/g>/);
  assert.ok(fr, 'the frame is drawn at its from_step');
  assert.ok(fr[0].includes('>loop retry<'), 'the frame tab carries kind and label');
  const bar2 = s2.match(/<g class="abar" data-bar="m2.c" data-state="on"><rect x="([\d.]+)"/);
  assert.ok(bar2, 'the m2 bar is drawn at its from_step');
  assert.equal(Number(bar2[1]), data.bars.find((b) => b.id === 'm2.c').x, 'the SVG bar uses the baked x');
  const fc = s2.match(/<g class="frame"[\s\S]*?<rect x="([\d.]+)" y="([\d.]+)"/);
  assert.equal(Number(fc[1]), data.frames[0].x, 'the SVG frame uses the baked geometry');
  assert.equal(Number(fc[2]), data.frames[0].y, 'the SVG frame uses the baked geometry');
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
          frames: Object.fromEntries([...document.querySelectorAll('.frame')].map(f=>[f.dataset.frame,f.dataset.state])),
          bars: Object.fromEntries([...document.querySelectorAll('.abar')].map(b=>[b.dataset.bar,b.dataset.state])),
          tab: document.querySelector('.frame text')?.textContent,
          frameRect: (()=>{const r=document.querySelector('.frame[data-frame=f1] rect').getBoundingClientRect();return [r.x,r.y,r.right,r.bottom];})(),
          m2Rect: (()=>{const g=[...document.querySelectorAll('#L-edges g.edge')][1];const r=g.querySelector('path').getBoundingClientRect();return [r.x,r.y,r.right,r.bottom];})(),
          barCx: Object.fromEntries([...document.querySelectorAll('.abar')].map(b=>{
            const r=b.querySelector('rect').getBoundingClientRect();return [b.dataset.bar,r.x+r.width/2];})),
          nodeCx: Object.fromEntries([...document.querySelectorAll('.node')].map(n=>{
            const c=n.querySelector('.card').getBoundingClientRect();return [n.dataset.id,c.x+c.width/2];}))
        })""")
    print(json.dumps(out))
    b.close()
`;
const python = ['python3', 'python'].find((py) =>
  spawnSync(py, ['-c', 'import PIL, numpy, playwright'], { stdio: 'ignore' }).status === 0);

test('FEAT-027 the page reveals the frame and bars with the from_step, laid out like the SVG', (t) => {
  const s = spec();
  const { dir } = build(s);
  if (!python) return t.skip('python deps missing');
  const pyFile = join(mkdtempSync(join(tmpdir(), 'asb-f027py-')), 'frames.py');
  writeFileSync(pyFile, PY);
  const r = spawnSync(python, [pyFile, join(dir, 'index.html'), String(s.steps.length)], { encoding: 'utf8' });
  if (r.status === 3) return t.skip('no Chrome available');
  assert.equal(r.status, 0, `${r.error || ''} ${r.stderr}`);
  const steps = JSON.parse(r.stdout);
  assert.deepEqual(steps[1].frames, { f1: 'off' }, 'the frame is off before its from_step');
  assert.deepEqual(steps[1].bars, { 'm1.a': 'on', 'm2.c': 'off' });
  assert.deepEqual(steps[2].frames, { f1: 'on' }, 'the frame is on from its from_step');
  assert.deepEqual(steps[2].bars, { 'm1.a': 'on', 'm2.c': 'on' });
  assert.equal(steps[2].tab, 'loop retry', 'the frame tab carries kind and label');
  const [fx, fy, fr2, fb] = steps[2].frameRect, [mx, my, mr, mb] = steps[2].m2Rect;
  assert.ok(fx <= mx && fr2 >= mr && fy <= my && fb >= mb, 'the frame box holds the framed message');
  assert.ok(Math.abs(steps[2].barCx['m2.c'] - steps[2].nodeCx.c) < 1, 'the bar sits on the participant lifeline');
});

test('FEAT-027 the checkout example carries one alt frame and activation bars that verify', () => {
  const html = readFileSync(join(root, 'examples/07-checkout-sequence/index.html'), 'utf8');
  const data = bakedData(html);
  assert.equal(data.frames.length, 1);
  assert.equal(data.frames[0].kind, 'alt');
  assert.ok(data.frames[0].tabW > 0, 'the frame tab width is baked');
  assert.deepEqual(data.frames[0].msgs, ['m3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10'], 'every message between the first and the last sits inside the frame');
  assert.equal(data.frames[0].from, 2, 'the frame first shows with the risk check');
  assert.ok(data.bars.length >= 3, 'activation bars are present');
  assert.ok(data.bars.some((b) => b.from === 2), 'at least one bar reveals at a later step');
  const svg = svgFor(data, 2);
  assert.ok(svg.includes('>alt risk score<'));
  assert.ok(svg.includes('data-bar="m3.risk"'));
});

// FEAT-049: phases are named bands behind consecutive messages.
import { validate as validatePhases } from '../scripts/validate.mjs';
test('phases become bands that wrap their messages and appear with them', async () => {
  const { readFileSync: rf } = await import('node:fs');
  const { bakedData: bd } = await import('../scripts/export.mjs');
  const d = bd(rf(new URL('../examples/09-retry-sequence/index.html', import.meta.url), 'utf8'));
  const save = d.groups.find((g) => g.id === 'save'), mail = d.groups.find((g) => g.id === 'mail');
  assert.equal(save.title, 'Save the order');
  assert.ok(save.y + save.h <= mail.y, 'phases do not overlap');
  const y = (id) => d.edges.find((e) => e.id === id).pts[0][1];
  assert.ok(y('m1') > save.y && y('m3') < save.y + save.h && y('m4') > mail.y && y('m10') < mail.y + mail.h);
});
test('the validator names an unknown message, a shared message and a gap in a phase', async () => {
  const { readFileSync: rf } = await import('node:fs');
  const spec = () => JSON.parse(rf(new URL('../examples/09-retry-sequence/spec.json', import.meta.url), 'utf8'));
  const bad = (change, pattern) => { const s = spec(); change(s); assert.throws(() => validatePhases(s), pattern); };
  bad((s) => { s.phases[0].messages.push('zz'); }, /\$\.phases\[0\]\.messages\[3\]: unknown message "zz"/);
  bad((s) => { s.phases[1].messages.unshift('m3'); }, /message "m3" is already in another phase/);
  bad((s) => { s.phases[0].messages = ['m1', 'm3']; }, /\$\.phases\[0\]\.messages: a phase covers messages that follow one another/);
});

test('TASK-113 the frame tab ends above the first message row, so an arrowhead never touches it', () => {
  const { data } = build(spec());
  const f = data.frames[0], row = data.edges.find((e) => e.id === 'm2').pts[0][1];
  const svg = svgFor(data, 2);
  const tab = svg.match(/class="ftab" x="[^"]+" y="([\d.-]+)" width="[^"]+" height="(\d+)"/);
  assert.ok(tab, 'the SVG draws the tab');
  assert.equal(Number(tab[1]), f.y - 1, 'the export puts the tab where the page does');
  assert.ok(Number(tab[1]) + Number(tab[2]) <= row - 6, `tab bottom ${Number(tab[1]) + Number(tab[2])} reaches the arrowhead zone of the row at ${row}`);
  assert.match(readFileSync(join(root, 'scripts/runtime.js'), 'utf8'), /class: 'ftab', x: f\.x \+ 8, y: f\.y - 1/);
});

// TASK-130: a frame nested in another sits inside it on every side; a frame that lists too few messages is warned about.
test('a nested frame is inset from the frame around it', () => {
  const s = spec();
  s.frames.unshift({ id: 'outer', kind: 'alt', label: 'all', messages: ['m2', 'm3'], from_step: 2 });
  s.frames[1].messages = ['m2'];
  const { data } = build(s), g = Object.fromEntries(data.frames.map((f) => [f.id, f])), o = g.outer, i = g.f1;
  assert.ok(i.x >= o.x + 6 && i.x + i.w <= o.x + o.w - 6, 'inset left and right');
  assert.ok(i.y + i.h <= o.y + o.h, 'inner frame ends inside the outer');
});
test('a frame whose box would cover a message it does not list is warned about', () => {
  const s = spec(); s.frames[0].messages = ['m2', 'm4'];
  const w = validate(s).filter((x) => /does not list/.test(x.problem));
  assert.equal(w.length, 1); assert.match(w[0].problem, /m3/);
});

// TASK-137: a phase title never touches the label of the message under it.
test('the phase title sits above the first message label', () => {
  const d = bakedData(readFileSync(join(root, 'examples/32-password-reset/index.html'), 'utf8'));
  for (const g of d.groups) {
    const labels = d.edges.filter((e) => e.label && e.label.y > g.y && e.label.y < g.y + g.h);
    for (const e of labels) assert.ok(e.label.y >= g.titleY + 2 || e.label.x > g.x + 130 + g.title.length * 8, `${g.id}: title ${g.title} vs label ${e.label.text}`);
  }
});
