// The examples must validate and build, and a link's from_step must hide it until that step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = (name) => {
  const out = mkdtempSync(join(tmpdir(), 'asb-ex-'));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(root, 'examples', name, 'spec.json'), out]);
  return bakedData(readFileSync(join(out, 'index.html'), 'utf8'));
};

for (const name of readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  test(`example ${name} builds`, () => assert.ok(build(name).steps.length >= 2));
}

test('a link with from_step later than both its nodes stays hidden until that step', () => {
  const edge = build('02-batch-to-streaming').edges.find((e) => e.id === 'p_w');
  assert.equal(edge.from, 4);
});

test('light colours derived from the spec have at least 3:1 contrast on a white card', async () => {
  const { onLight } = await import('../scripts/theme.mjs');
  const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  for (const c of ['#e2e8f0', '#38bdf8', '#facc15', '#4ade80', '#ffffff']) assert.ok(1.05 / (lum(onLight(c)) + .05) >= 3, `${c} -> ${onLight(c)}`);
  assert.equal(onLight('#1d4ed8'), '#1d4ed8', 'a colour that already has contrast is kept');
});

test('the built page carries both palettes and a theme toggle', () => {
  const out = mkdtempSync(join(tmpdir(), 'asb-th-'));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(root, 'examples/01-monolith-to-services/spec.json'), out]);
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  assert.match(html, /:root\{--bg:#f3f5f9/); assert.match(html, /:root\[data-theme=dark\]\{--bg:#0a0f1d/);
  assert.match(html, /<button id="theme"/);
});

// Shapes, link labels, direction and sequence diagrams.
const spec = (name) => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
test('every node shape draws inside its box and a shaped node is baked with its shape', async () => {
  const { NODE_SHAPES, outline } = await import('../scripts/shapes.mjs');
  for (const s of Object.keys(NODE_SHAPES)) {
    const nums = outline(s, 160, 60).match(/-?\d+(\.\d+)?/g).map(Number);
    assert.ok(nums.every((n) => n >= 0 && n <= 160), `${s} leaves its box`);
  }
  const data = build('01-monolith-to-services');
  assert.equal(data.nodes.find((n) => n.id === 'db').shape, 'database');
  assert.equal(data.nodes.find((n) => n.id === 'web').shape, undefined, 'a plain card carries no shape');
});

test('link labels are baked with a position that touches no card', () => {
  const data = build('05-refund-process-flow');
  const labelled = data.edges.filter((e) => e.label);
  assert.ok(labelled.length >= 4);
  for (const e of labelled) for (const n of data.nodes) {
    const l = e.label, apart = l.x + l.w <= n.x || n.x + n.w <= l.x || l.y + l.h <= n.y || n.y + n.h <= l.y;
    assert.ok(apart, `label ${l.text} overlaps ${n.id}`);
  }
});

test('direction DOWN lays layers out top to bottom', () => {
  const data = build('06-order-state-machine'), y = (id) => data.nodes.find((n) => n.id === id).y;
  assert.ok(y('paid') < y('shipped') && y('shipped') < y('done') && y('done') < y('ret'));
});

test('a sequence diagram puts participants in one row and messages in order below them', () => {
  const data = build('07-checkout-sequence'), s = spec('07-checkout-sequence');
  assert.equal(new Set(data.nodes.map((n) => n.y)).size, 1, 'participants are not on one row');
  assert.ok(data.nodes.every((n) => n.life > 0), 'a participant has no lifeline');
  const ys = s.links.map((l) => data.edges.find((e) => e.id === l.id).pts[0][1]);
  assert.deepEqual(ys, [...ys].sort((a, b) => a - b), 'messages are not in spec order');
  assert.ok(Math.min(...ys) > Math.max(...data.nodes.map((n) => n.h)), 'a message crosses a participant header');
});

test('the validator names a bad shape, direction, diagram and journey link', async () => {
  const { validate } = await import('../scripts/validate.mjs');
  const bad = (name, change, pattern) => { const s = spec(name); change(s); assert.throws(() => validate(s), pattern); };
  bad('01-monolith-to-services', (s) => { s.nodes[0].shape = 'hexagon'; }, /\$\.nodes\[0\]\.shape: unknown shape "hexagon"/);
  bad('01-monolith-to-services', (s) => { s.direction = 'UP'; }, /\$\.direction/);
  bad('01-monolith-to-services', (s) => { s.diagram = 'gantt'; }, /\$\.diagram/);
  bad('07-checkout-sequence', (s) => { s.steps[0].journeys[0].links = ['nope']; }, /journeys\[0\]\.links\[0\]: unknown link "nope"/);
  bad('07-checkout-sequence', (s) => { s.links[0].to = 'nobody'; }, /unknown participant "nobody"/);
});

// FEAT-058: the gallery lists every example directory and loads nothing from the network.
import { execFileSync as gx, spawnSync } from 'node:child_process';
import { mkdtempSync as mk, readdirSync as ls, readFileSync as rd, cpSync as cp } from 'node:fs';
import { tmpdir as td } from 'node:os';
import { join as j } from 'node:path';
test('the gallery page links every example and has no external references', () => {
  const root = j(import.meta.dirname, '..'), out = mk(j(td(), 'asb-gal-'));
  // A spec with calm (TASK-186.4) reads the architecture file beside it, so that file is copied with the spec.
  for (const d of ls(j(root, 'examples'), { withFileTypes: true })) if (d.isDirectory()) {
    cp(j(root, 'examples', d.name, 'spec.json'), j(out, d.name, 'spec.json'), { recursive: true });
    for (const f of ls(j(root, 'examples', d.name))) if (f.endsWith('.architecture.json')) cp(j(root, 'examples', d.name, f), j(out, d.name, f));
  }
  gx('node', [j(root, 'scripts/gallery.mjs'), out, j(out, 'index.html')]);
  const html = rd(j(out, 'index.html'), 'utf8');
  for (const d of ls(j(root, 'examples'), { withFileTypes: true })) if (d.isDirectory()) assert.ok(html.includes(`href="${d.name}/index.html"`), d.name);
  assert.ok(!/https?:\/\//.test(html));
});

// TASK-071: building any example stays quick, so edit-and-rebuild stays interactive. The limit counts the build's processor time
// (user + system, reported by the child on exit), not its wall time: when the full suite runs beside other files the wall time
// doubles while the build itself takes the same processor time, so a wall-clock limit fails on a busy machine.
test('every example builds in under 5 seconds of processor time', () => {
  const root = j(import.meta.dirname, '..');
  const cpu = "process.on('exit',()=>{const c=process.cpuUsage();process.stderr.write('CPU'+Math.round((c.user+c.system)/1000))})";
  for (const d of ls(j(root, 'examples'), { withFileTypes: true }).filter((x) => x.isDirectory())) {
    const out = mk(j(td(), 'asb-time-'));
    const r = spawnSync(process.execPath, ['--import', `data:text/javascript,${cpu}`, j(root, 'scripts/build.mjs'), j(root, 'examples', d.name, 'spec.json'), out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const ms = Number(/CPU(\d+)/.exec(r.stderr)?.[1]);
    assert.ok(ms < 5000, `${d.name} took ${ms} ms of processor time`);
  }
});
