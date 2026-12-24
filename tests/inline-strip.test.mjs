// TASK-190: the page carries the project's JavaScript and style without comments and indentation (build.mjs, inlined). The list of
// the JavaScript files the page carries is INLINED below; a feature file of FEATURE_FILES in build.mjs must be in it, so none is forgotten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const read = (f) => readFileSync(join(root, f), 'utf8');
const lines = (src) => src.split(/\r?\n/);
const INLINED = ['shapes.mjs', 'markers.mjs', 'closed.mjs', 'runtime.js', 'route.js', 'stories-page.js', 'voice.js', 'view3d.js'];
const FEATURES = [...read('scripts/build.mjs').match(/const FEATURE_FILES = \{([^}]*)\}/)[1].matchAll(/'([^']+\.(?:js|mjs))'/g)].map((m) => m[1]);
const example = (name) => JSON.parse(read(`examples/${name}/spec.json`));
const buildPage = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-strip-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec));
  execFileSync(process.execPath, [BUILD, join(dir, 'spec.json'), dir]);
  return readFileSync(join(dir, 'index.html'), 'utf8');
};
const between = (html, open, close) => html.slice(html.indexOf(open) + open.length, html.indexOf(close, html.indexOf(open)));

test('TASK-190 the list of inlined files names every file the page carries', () => {
  assert.ok(INLINED.length >= 8, INLINED);
  for (const f of INLINED) assert.ok(read(`scripts/${f}`).length > 0, f);
  assert.ok(FEATURES.length >= 2, FEATURES);
  for (const f of FEATURES) assert.ok(INLINED.includes(f), `${f} is a feature file of build.mjs but not in the inlined list`);
});

test('TASK-190 no inlined file has a template literal that spans lines', () => {
  for (const f of INLINED) lines(read(`scripts/${f}`)).forEach((l, i) => {
    assert.equal((l.match(/`/g) || []).length % 2, 0, `${f}:${i + 1} has an odd number of backticks: ${l.trim()}`);
  });
});

test('TASK-190 no inlined file keeps an end-of-line comment with a quote, backtick or slash', () => {
  for (const f of INLINED) lines(read(`scripts/${f}`)).forEach((l, i) => {
    const m = /^(.*\S)[ \t]*\/\/ (.*)$/.exec(l);
    if (m) assert.doesNotMatch(m[2], /['"`/]/, `${f}:${i + 1} keeps a comment the build cannot strip: ${l.trim()}`);
  });
});

test('TASK-190 a built page has no indented code line, no comment, no comment in its style and no carriage return', () => {
  for (const spec of [{ ...example('01-monolith-to-services'), features: ['3d', 'voice'] }, example('44-shop-stories')]) {
    const html = buildPage(spec);
    const code = lines(between(html, '<script>', '</script>')).filter((l) => !l.startsWith('const DATA='));
    assert.ok(code.length > 100, 'the script is in the page');
    assert.deepEqual(code.filter((l) => /^[ \t]/.test(l)), [], 'no code line starts with a space or tab');
    assert.deepEqual(code.filter((l) => / \/\/ /.test(l)), [], 'no end-of-line comment is left');
    assert.ok(!between(html, '<style>', '</style>').includes('/*'), 'the style has no comment');
    assert.ok(!html.includes('\r'), 'the page is LF, whatever the line endings of the checkout');
  }
});

test('TASK-190 spec text arrives unchanged: a caption with comment-like text and several spaces', () => {
  const caption = '  // not a comment,   several spaces and /* neither */ and an apostrophe\'s';
  const spec = example('01-monolith-to-services');
  spec.steps[0].caption = caption;
  const data = lines(buildPage(spec)).find((l) => l.startsWith('const DATA=')).slice('const DATA='.length, -1);
  assert.equal(JSON.parse(data).steps[0].caption, caption);
});
