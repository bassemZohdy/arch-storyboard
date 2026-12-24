// TASK-184: optional page features ("features": ["3d", "voice"], build --features), the top-level "lang" field, the page each
// feature adds to, and the size limits (100 KB a page, 250 KB with "3d"). Plain node tests: no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { format } from '../scripts/fmt.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');
const example = (name) => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
const base = () => example('01-monolith-to-services');
const tmp = (name) => mkdtempSync(join(tmpdir(), `asb-184-${name}-`));
const specFile = (spec) => { const f = join(tmp('spec'), 'spec.json'); writeFileSync(f, JSON.stringify(spec)); return f; };
const build = (args) => spawnSync(process.execPath, [BUILD, ...args], { encoding: 'utf8' });
const pageOf = (spec, flags = []) => {
  const out = tmp('out'), r = build([specFile(spec), out, ...flags]);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  return readFileSync(join(out, 'index.html'), 'utf8');
};
// A spec whose first card carries a long "about" text: the page grows by about that many KB.
const heavy = (kb, features) => { const s = base(); s.nodes[0].about = 'plain words for the card panel '.repeat(Math.ceil(kb * 1024 / 34)); if (features) s.features = features; return s; };
const invalid = (spec, pattern) => assert.throws(() => validate(spec), (e) => pattern.test(e.message) && /Invalid spec at \$/.test(e.message) && /Fix: /.test(e.message), `expected ${pattern}`);

test('TASK-184 features: names come from the known list, once each, in an array', () => {
  assert.doesNotThrow(() => validate({ ...base(), features: ['voice'] }));
  assert.doesNotThrow(() => validate({ ...base(), features: ['voice', '3d'] }));
  invalid({ ...base(), features: ['sound'] }, /^Invalid spec at \$\.features\[0\]: unknown feature "sound"\. Fix: use/);
  invalid({ ...base(), features: ['voice', 'voice'] }, /^Invalid spec at \$\.features: .*unique/);
  invalid({ ...base(), features: 'voice' }, /^Invalid spec at \$\.features: must be an array/);
});

test('TASK-184 features: "3d" only for layered (also when diagram is omitted) and deployment diagrams', () => {
  assert.doesNotThrow(() => validate({ ...base(), diagram: 'layered', features: ['3d'] }));
  assert.doesNotThrow(() => validate({ ...example('14-deployment-regions'), features: ['3d'] }));
  assert.throws(() => validate({ ...example('07-checkout-sequence'), features: ['3d'] }),
    (e) => /^Invalid spec at \$\.features: "3d" is for layered and deployment diagrams, not sequence\. Fix: remove "3d" from features/.test(e.message));
});

test('TASK-184 lang: a BCP 47 tag such as en, en-GB or ar', () => {
  for (const lang of ['en', 'en-GB', 'ar', 'zh-Hant-TW']) assert.doesNotThrow(() => validate({ ...base(), lang }), lang);
  for (const lang of ['English', 'en_US', '', 7]) invalid({ ...base(), lang }, /^Invalid spec at \$\.lang: must be a language tag/);
});

test('TASK-184 the new fields are known to the schema: no unknown-field warning', () => {
  const warnings = validate({ ...base(), features: ['voice'], lang: 'en-GB' });
  assert.deepEqual(warnings.filter((w) => /^\$\.(features|lang)/.test(w.path)), []);
});

test('TASK-184 fmt puts lang and features after title', () => {
  const text = JSON.stringify({ version: 1, features: ['voice'], title: 't', lang: 'ar', nodes: [], steps: [] });
  assert.deepEqual(Object.keys(JSON.parse(format(text))), ['version', 'title', 'lang', 'features', 'nodes', 'steps']);
});

test('TASK-184 build --features adds the features for one build and leaves the spec file alone', () => {
  const file = specFile(base()), before = readFileSync(file, 'utf8');
  const out = tmp('flag'), r = build([file, out, '--features', '3d,voice']);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(file, 'utf8'), before, 'the spec file is not rewritten');
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /speechSynthesis/);
});

test('TASK-184 build --features: a missing value is a usage error (exit 2)', () => {
  const file = specFile(base());
  for (const args of [[file, tmp('u'), '--features'], [file, tmp('u'), '--features', '--json']]) {
    const r = build(args);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stderr + r.stdout, /Usage: arch-storyboard build <spec.json> <out-dir> \[--json\] \[--features 3d,voice\]/);
  }
});

test('TASK-184 build --features: a wrong name or type fails with the validator message', () => {
  const r = build([specFile(base()), tmp('bad'), '--features', 'sound']);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Invalid spec at \$\.features\[0\]: unknown feature "sound"/);
  const seq = build([specFile(example('07-checkout-sequence')), tmp('seq'), '--features', '3d']);
  assert.equal(seq.status, 1);
  assert.match(seq.stderr, /Fix: remove "3d" from features/);
});

test('TASK-184 build --features merges with the spec list without repeating a name', () => {
  const spec = { ...base(), features: ['voice'] };
  assert.match(pageOf(spec, ['--features', 'voice']), /speechSynthesis/);
});

test('TASK-184 a page without features carries no feature code and no extra button', () => {
  const html = pageOf(base());
  for (const word of ['speechSynthesis', 'voiceschanged', 'Voice: off', 'id="voice"']) assert.ok(!html.includes(word), word);
  assert.match(html, /<html lang="en">/);
});

test('TASK-184 a feature with no file yet ("3d") adds no code: the page still builds', () => {
  const html = pageOf(base(), ['--features', '3d']);
  assert.ok(!html.includes('speechSynthesis'));
});

test('TASK-184 a page with voice carries the voice code and button', () => {
  const html = pageOf(base(), ['--features', 'voice']);
  assert.match(html, /speechSynthesis/);
  assert.match(html, /Voice: off/);
});

test('TASK-184 lang goes into the html element; the default is en', () => {
  assert.match(pageOf({ ...base(), lang: 'ar' }), /<html lang="ar">/);
  assert.match(pageOf({ ...base(), lang: 'en-GB' }), /<html lang="en-GB">/);
  const bad = build([specFile({ ...base(), lang: 'English' }), tmp('lang')]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /Invalid spec at \$\.lang/);
});

test('TASK-184 size: a page over 100 KB warns and still builds; the --json verdict carries the warning', () => {
  const out = tmp('size'), r = build([specFile(heavy(130)), out, '--json']);
  assert.equal(r.status, 0, r.stderr);
  const verdict = JSON.parse(r.stdout);
  assert.equal(verdict.ok, true);
  const w = verdict.warnings.find((x) => /over its 100 KB limit/.test(x.problem));
  assert.ok(w, JSON.stringify(verdict.warnings));
  assert.match(w.problem, /the page is \d+(\.\d+)? KB/);
  assert.match(w.fix, /features|shorten/);
});

test('TASK-184 size: a page under 100 KB has no size warning', () => {
  const r = build([specFile(base()), tmp('small'), '--json']);
  assert.ok(!JSON.parse(r.stdout).warnings.some((x) => /KB limit/.test(x.problem)));
});

test('TASK-184 size: with "3d" the limit is 250 KB, and a page between 100 and 250 KB does not warn', () => {
  const mid = build([specFile(heavy(150, ['3d'])), tmp('mid3d'), '--json']);
  assert.equal(mid.status, 0, mid.stderr);
  assert.ok(!JSON.parse(mid.stdout).warnings.some((x) => /KB limit/.test(x.problem)), mid.stdout);
  const big = build([specFile(heavy(290, ['3d'])), tmp('big3d'), '--json']);
  const w = JSON.parse(big.stdout).warnings.find((x) => /KB limit/.test(x.problem));
  assert.ok(w && /over its 250 KB limit/.test(w.problem), big.stdout);
  const text = build([specFile(heavy(290, ['3d'])), tmp('text3d')]);
  assert.match(text.stdout, /Warning at \$: the page is \d+(\.\d+)? KB, over its 250 KB limit\. Fix: /);
});

test('TASK-184 size: without "3d" a page of 150 KB warns about the 100 KB limit', () => {
  const r = build([specFile(heavy(150)), tmp('nolimit'), '--json']);
  assert.match(JSON.parse(r.stdout).warnings.find((x) => /KB limit/.test(x.problem)).problem, /over its 100 KB limit/);
});

test('TASK-184 exports are the same with and without features', () => {
  const list = (dir) => readdirSync(dir, { recursive: true }).filter((f) => statSync(join(dir, f)).isFile()).sort();
  const exportOf = (spec) => {
    const out = tmp('export');
    const r = spawnSync(process.execPath, [join(root, 'scripts/export.mjs'), specFile(spec), out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return out;
  };
  const plain = exportOf(base()), featured = exportOf({ ...base(), features: ['voice'], lang: 'en-GB' });
  assert.deepEqual(list(featured), list(plain));
  for (const f of list(plain)) assert.equal(readFileSync(join(featured, f), 'utf8'), readFileSync(join(plain, f), 'utf8'), f);
});

test('TASK-184 the packaged copies carry the voice script', () => {
  assert.ok(statSync(join(root, 'scripts/voice.js')).isFile());
});
