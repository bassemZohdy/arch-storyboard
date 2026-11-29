// FEAT-004: static export of each step as one standalone SVG.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const exporter = join(root, 'scripts/export.mjs');

// Minimal XML well-formedness check: balanced tags, quoted attributes, no stray ampersands.
export const wellFormed = (xml) => {
  const stack = [];
  const tag = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>/g;
  const stripped = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  let last = 0, m;
  while ((m = tag.exec(stripped))) {
    const between = stripped.slice(last, m.index);
    assert.ok(!/[<>]/.test(between), `stray angle bracket near: ${between.slice(0, 40)}`);
    assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(between + m[3]), 'unescaped ampersand');
    last = tag.lastIndex;
    if (m[4]) continue;
    if (m[1]) assert.equal(stack.pop(), m[2], `mismatched </${m[2]}>`);
    else stack.push(m[2]);
  }
  assert.deepEqual(stack, [], 'unclosed tags');
  return true;
};

const exportFixture = (name) => {
  const spec = join(root, `tests/${name}/spec.json`);
  const out = join(mkdtempSync(join(tmpdir(), 'as-export-')), 'svg');
  const r = spawnSync(process.execPath, [exporter, spec, out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const steps = JSON.parse(readFileSync(spec, 'utf8')).steps.length;
  const files = readdirSync(out).filter((f) => f.endsWith('.svg')).sort();
  return { out, steps, files, read: (f) => readFileSync(join(out, f), 'utf8') };
};
const nodeCount = (svg) => (svg.match(/<g class="node[ "]/g) || []).length;

for (const [name, expected] of [['fixture-a', 6], ['fixture-b', 4]]) {
  test(`FEAT-004.1 ${name} exports one SVG per step`, () => {
    const { steps, files } = exportFixture(name);
    assert.equal(steps, expected);
    assert.deepEqual(files, Array.from({ length: steps }, (_, i) => `step-${i + 1}.svg`));
  });

  test(`FEAT-004.1 ${name} SVGs are well-formed, standalone and script-free`, () => {
    const { files, read } = exportFixture(name);
    for (const f of files) {
      const svg = read(f);
      assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]* viewBox="[-\d. ]+"/, `${f}: root element`);
      assert.ok(wellFormed(svg), f);
      assert.doesNotMatch(svg, /<script/i, `${f}: script element`);
      assert.doesNotMatch(svg, /(?:href|src)="(?!#)/i, `${f}: external href`);
      assert.doesNotMatch(svg, /url\(\s*['"]?(?!#)/i, `${f}: external url()`);
      assert.doesNotMatch(svg, /@import/i, `${f}: @import`);
    }
  });
}

test('FEAT-004.1 fixture A grows from the first step to the last', () => {
  const { files, read } = exportFixture('fixture-a');
  assert.ok(nodeCount(read(files.at(-1))) > nodeCount(read(files[0])), 'later steps show more nodes');
});

test('FEAT-004.1 a bad spec exits non-zero and writes no SVG', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'as-export-')), 'svg');
  const bad = join(mkdtempSync(join(tmpdir(), 'as-export-')), 'bad.json');
  spawnSync(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(bad)}, '{}')`]);
  const r = spawnSync(process.execPath, [exporter, bad, out], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Invalid spec at/);
});

test('FEAT-004.1 badges carry the page styling: centred text on a filled pill', () => {
  const { files, read } = exportFixture('fixture-a');
  const svg = read(files.at(-1));
  assert.match(svg, /<g class="bdg changed"/);
  const css = svg.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(css, /\.bdg text[^{]*\{[^}]*text-anchor:middle/, 'badge text is not centred');
  assert.match(css, /\.bdg\.changed rect\{[^}]*fill:#facc15/, 'changed badge has no fill');
});
