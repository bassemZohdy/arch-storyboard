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
