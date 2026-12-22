// FIX-085..088: spec text is data, never markup; a malformed spec fails with its JSON path, not a raw TypeError;
// committed verify.json files name no home directory.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { launch, skip as browserSkip } from './helpers-browser.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = (name = '05-refund-process-flow') => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
const fails = (mutate, path, name) => {
  const s = spec(name); mutate(s);
  assert.throws(() => validate(s), (e) => e.message.startsWith(`Invalid spec at ${path}`), `expected a failure at ${path}`);
};

test('FIX-085 spec text cannot close the inline script: "<" is baked as \\u003c and reads back unchanged', () => {
  const s = spec(), caption = 'a </script><img src=x onerror=alert(1)> <!-- b';
  s.steps[0].caption = caption; s.title = 'Refunds $& <b>';
  const dir = mkdtempSync(join(tmpdir(), 'asb-esc-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir]);
  const html = readFileSync(join(dir, 'index.html'), 'utf8');
  assert.equal(html.match(/<\/script>/g).length, 1, 'the page has exactly its own closing script tag');
  assert.doesNotMatch(html, /<img src=x/);
  const data = bakedData(html);
  assert.equal(data.steps[0].caption, caption);
  assert.equal(data.title, 'Refunds $& <b>');
});

test('FIX-085 colours that reach the stylesheet must be #rrggbb: kind light colours and theme overrides', () => {
  const bad = 'red}</style><script>alert(1)</script>';
  fails((s) => { Object.values(s.kinds)[0].light = bad; }, '$.kinds.');
  fails((s) => { Object.values(s.traffic)[0].light = 'blue'; }, '$.traffic.');
  fails((s) => { s.theme = { bg: bad }; }, '$.theme.bg');
  fails((s) => { s.lightTheme = { ink: '#fff' }; }, '$.lightTheme.ink');
  const ok = spec(); ok.theme = { bg: '#0a0f1d' }; ok.lightTheme = { ink: '#0f172a' }; Object.values(ok.kinds)[0].light = '#0369a1';
  assert.deepEqual(validate(ok), []);
});

test('FIX-085 a kind name is an identifier: it becomes a marker id and a CSS variable', () => {
  const rename = (set, to) => (s) => { const k = Object.keys(s[set])[0]; s[set][to] = s[set][k]; delete s[set][k]; };
  fails(rename('edgeKinds', 'a"><img src=x>'), '$.edgeKinds.');
  fails(rename('edgeKinds', 'my kind'), '$.edgeKinds.my kind');
  fails(rename('traffic', 'a.b'), '$.traffic.a.b');
});

test('FIX-086 a legend entry must name a declared traffic or edge kind', () => {
  fails((s) => { s.legend = ['nope']; }, '$.legend[0]');
  fails((s) => { s.legend = [{ kind: 'nope', label: 'X' }]; }, '$.legend[0].kind');
  fails((s) => { s.legend = [{ kind: Object.keys(s.traffic)[0] }]; }, '$.legend[0]');
  fails((s) => { s.legend = 'x'; }, '$.legend');
});

test('FIX-086 wrong shapes fail with a path instead of a TypeError', () => {
  const one = '01-monolith-to-services';
  const cases = [
    [(s) => { s.nodes[0] = null; }, '$.nodes[0]'], [(s) => { s.links[0] = 5; }, '$.links[0]'], [(s) => { s.steps[0] = null; }, '$.steps[0]'],
    [(s) => { s.groups = {}; }, '$.groups'], [(s) => { s.badgeRules = {}; }, '$.badgeRules'], [(s) => { s.checklist = { a: 1 }; }, '$.checklist'],
    [(s) => { s.kinds = { a: null }; }, '$.kinds.a'], [(s) => { s.pacing = 'fast'; }, '$.pacing'],
    [(s) => { s.steps[0].journeys = {}; }, '$.steps[0].journeys'], [(s) => { s.steps[0].chips = 'x'; }, '$.steps[0].chips'],
    [(s) => { s.steps[0].appear = s.nodes[0].id; }, '$.steps[0].appear'], [(s) => { s.steps[0].badges = ['new']; }, '$.steps[0].badges'],
    [(s) => { s.nodes[0].ghost = 2; }, '$.nodes[0].ghost'], [(s) => { s.nodes[0].ghost = ['2']; }, '$.nodes[0].ghost[0]'],
    [(s) => { s.nodes[0].from = 'two'; }, '$.nodes[0].from'], [(s) => { s.nodes[0].newAt = 0; }, '$.nodes[0].newAt'],
    [(s) => { s.nodes[0].badges = { 1: 'zzz' }; }, '$.nodes[0].badges.1'], [(s) => { s.nodes[0].badges = { one: 'new' }; }, '$.nodes[0].badges.one'],
    [(s) => { s.links[0].ghost = 3; }, '$.links[0].ghost'], [(s) => { s.links[0].from_step = 'x'; }, '$.links[0].from_step'],
    [(s) => { s.checklist = [{ step: 1 }]; }, '$.checklist[0].label'], [(s) => { s.checklist = [{ step: '1', label: 'x' }]; }, '$.checklist[0].step'],
    [(s) => { s.steps.find((x) => x.journeys?.length).journeys[0].offset = 'abc'; }, '$.steps['],
    [(s) => { Object.values(s.edgeKinds)[0].width = -3; }, '$.edgeKinds.'], [(s) => { Object.values(s.traffic)[0].trail = 'x'; }, '$.traffic.'],
  ];
  for (const [mutate, path] of cases) fails(mutate, path, one);
  fails((s) => { s.groups[0].from = 'x'; }, '$.groups[0].from', '04-smart-city-agent');
  fails((s) => { s.groups[0].title = 7; }, '$.groups[0].title', '04-smart-city-agent');
});

test('FIX-086 a group without a title still builds and exports', () => {
  const s = spec('04-smart-city-agent'); delete s.groups[0].title;
  const dir = mkdtempSync(join(tmpdir(), 'asb-grp-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(s));
  const r = spawnSync(process.execPath, [join(root, 'scripts/export.mjs'), join(dir, 'spec.json'), join(dir, 'svg')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});

test('FIX-087 a committed verify.json names no absolute path', () => {
  for (const d of readdirSync(join(root, 'examples'))) {
    const v = JSON.parse(readFileSync(join(root, 'examples', d, 'verify.json'), 'utf8'));
    for (const key of ['spec', 'shots']) if (v[key] !== undefined) assert.doesNotMatch(v[key], /^([A-Za-z]:|\/|~)/, `${d}/verify.json ${key}: ${v[key]}`);
  }
});

test('FIX-087 a rebuild with unchanged layout counts leaves verify.json byte-identical', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-vj-')), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(spec()));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
  const vj = join(dir, 'verify.json'), layout = JSON.parse(readFileSync(vj, 'utf8')).layout;
  const written = `{"pause": {"paused_diff": 0.0},\n "layout": ${JSON.stringify(layout)}}`; // as Python writes it
  writeFileSync(vj, written);
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
  assert.equal(readFileSync(vj, 'utf8'), written);
});

test('FIX-088 a script started through a symlinked install still runs (it used to print nothing and exit 0)', (t) => {
  const link = join(mkdtempSync(join(tmpdir(), 'asb-link-')), 'skill');
  try { symlinkSync(root, link, 'dir'); } catch { return t.skip('cannot create a symlink here'); }
  const good = join(root, 'examples/01-monolith-to-services/spec.json'), bad = join(dirname(link), 'bad.json');
  writeFileSync(bad, '{"version": 2}');
  const run = (script, ...args) => spawnSync(process.execPath, [join(link, 'scripts', script), ...args], { encoding: 'utf8' });
  assert.match(run('validate.mjs', good).stdout, /^OK /);
  const r = run('validate.mjs', bad);
  assert.equal(r.status, 1); assert.match(r.stderr, /Invalid spec at \$\.version/);
  assert.match(run('fmt.mjs', good, '--check').stdout + run('fmt.mjs', good, '--check').stderr, /formatted/);
  assert.match(run('diff.mjs', good, good).stdout, /No difference/);
  assert.match(run('export.mjs', good, join(dirname(link), 'svg')).stdout, /SVGs in/);
});

test('a changed page invalidates the old verification even when layout counts are unchanged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-vj-')), file = join(dir, 'spec.json'), report = join(dir, 'verify.json');
  const s = spec();
  function build() {
    writeFileSync(file, JSON.stringify(s));
    execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
    return JSON.parse(readFileSync(report, 'utf8'));
  }
  const first = build();
  writeFileSync(report, JSON.stringify({ ...first, ok: true, failed: [] }));
  s.steps[0].caption += ' Changed.';
  assert.deepEqual(build(), { layout: first.layout });
});

// Validator fields: a chip tone must be one of the four the page styles, an order a finite number, a gap a positive number.
// The schema says the same, so editors and the validator agree.
test('a chip tone outside def|ok|warn|idle, a non-finite order and a non-positive gap fail with their JSON path', () => {
  const chipped = () => { const s = spec(); s.steps[0].chips = [{ node: s.nodes[0].id, text: 'x', at: 0, dur: 1, tone: 'ok' }]; return s; };
  assert.doesNotThrow(() => validate(chipped()));
  const toned = chipped(); toned.steps[0].chips[0].tone = 'x" onload="y';
  assert.throws(() => validate(toned), (e) => e.message.startsWith('Invalid spec at $.steps[0].chips[0].tone:'));
  const fails = (mutate, path) => { const s = spec(); mutate(s); assert.throws(() => validate(s), (e) => e.message.startsWith(`Invalid spec at ${path}:`), path); };
  fails((s) => { s.nodes[0].order = 'first'; }, '$.nodes[0].order');
  fails((s) => { s.nodes[0].order = Infinity; }, '$.nodes[0].order');
  fails((s) => { s.nodes[0].gap = 'wide'; }, '$.nodes[0].gap');
  fails((s) => { s.groups = [{ id: 'g', title: 'G', layer: 0, gapLayer: 'wide' }]; s.nodes[0].group = 'g'; }, '$.groups[0].gapLayer');
  fails((s) => { s.nodes[0].gap = 0; }, '$.nodes[0].gap');
  fails((s) => { s.nodes[0].gap = -4; }, '$.nodes[0].gap');
  const ok = spec(); ok.nodes[0].order = 2.5; ok.nodes[0].gap = 40;
  assert.doesNotThrow(() => validate(ok));
});

test('the schema lists chip tone with its four values and rejects a non-positive node gap', async () => {
  const Ajv = (await import('ajv')).default;
  const conforms = new Ajv({ allErrors: true }).compile(JSON.parse(readFileSync(join(root, 'assets/spec.schema.json'), 'utf8')));
  const withChip = (chip) => { const s = spec(); s.steps[0].chips = [{ node: s.nodes[0].id, text: 'x', at: 0, dur: 1, ...chip }]; return s; };
  for (const tone of ['def', 'ok', 'warn', 'idle']) assert.ok(conforms(withChip({ tone })), tone);
  assert.equal(conforms(withChip({ tone: 'bad' })), false, 'an unlisted tone');
  const gap = spec(); gap.nodes[0].gap = 0;
  assert.equal(conforms(gap), false, 'a zero gap');
});

// The browser helper tries CHROME_PATH, then the installed Chrome (channel "chrome"), then Playwright's own Chromium: a CHROME_PATH
// that does not start must not stop the browser tests on a machine that has Chrome.
test('the browser helper falls back from a CHROME_PATH that does not start', { skip: browserSkip }, async () => {
  const before = process.env.CHROME_PATH;
  process.env.CHROME_PATH = join(root, 'tests', 'no-such-chrome-binary');
  try {
    const browser = await launch();
    assert.ok(browser.isConnected(), 'a browser started');
    await browser.close();
  } finally { if (before === undefined) delete process.env.CHROME_PATH; else process.env.CHROME_PATH = before; }
});

test('spec text that contains a template placeholder stays text: the page still holds its data and one runtime', () => {
  const s = spec(), all = '/*THEME*/ /*CSS*/ <!--ICONS--> /*DATA*/ /*JS*/ /*TITLE*/';
  s.title = `T ${all}`; s.steps[0].caption = `C ${all}`;
  const dir = mkdtempSync(join(tmpdir(), 'asb-ph-'));
  writeFileSync(join(dir, 'spec.json'), JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(dir, 'spec.json'), dir]);
  const html = readFileSync(join(dir, 'index.html'), 'utf8'), data = bakedData(html);
  assert.equal(data.title, s.title);
  assert.equal(data.steps[0].caption, s.steps[0].caption);
  assert.equal(html.split('window.__storyboard =').length, 2, 'the runtime is in the page once');
});
