// TASK-182.4: exports, GIF and verify.py of a diagram with stories. A small generic spec (four stories, one of them a failure,
// a card and a link no story uses) is exported and checked in Node; the page is compared with the export in headless Chrome
// through Python, and skips without Python and Playwright. The steps and document exports of three examples must not change by
// one byte: their hashes were taken before the change and are pinned here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData } from '../scripts/export.mjs';
import { findPython, runPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const exporter = join(root, 'scripts/export.mjs');
const BUILD = join(root, 'scripts/build.mjs');
const GIF = join(root, 'scripts/gif.py');
const VERIFY = join(root, 'scripts/verify.py');
const BIN = join(root, 'bin/arch-storyboard.mjs');
const IDS = ['normal', 'hard', 'nightly', 'fails'];

const node = (id) => ({ id, kind: 'svc', title: { web: 'Web shop', api: 'API', db: 'Database' }[id] ?? id[0].toUpperCase() + id.slice(1), sub: [], size: [120, 44] });
const link = (from, to) => ({ id: `${from}_${to}`, from, to, kind: 'wire' });
const step = (title, caption, route, extra = {}, kind = 'req') => ({ title, caption, journeys: [{ id: 'j', kind, at: 0.2, route }], ...extra });

// Four stories: "normal" (3 steps, a reply), "hard" (2), "nightly" (2), "fails" (3, the worker gives no answer in step 2).
// The link api-cache is in no story, and the card cache is in none either: both are never drawn or always dimmed.
const fourStories = () => ({
  version: 1, title: 'Four stories', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true }, resp: { color: '#4ade80', shape: 'circle', filled: false } },
  nodes: [node('web'), node('api'), node('db'), node('queue'), node('worker'), node('mail'), node('cache')],
  links: [link('web', 'api'), link('api', 'db'), link('api', 'queue'), link('queue', 'worker'), link('worker', 'mail'), link('api', 'cache')],
  stories: [
    { id: 'normal', title: 'Normal request', group: 'You ask', about: 'A plain request', steps: [
      step('Ask', 'The browser asks the API.', ['web', 'api']),
      step('Read', 'The API reads the database.', ['api', 'db']),
      step('Answer', 'The answer goes back to the browser.', ['api', 'web'], {}, 'resp'),
    ] },
    { id: 'hard', title: 'Hard request', group: 'You ask', steps: [
      step('Queue', 'The API puts the work on the queue.', ['api', 'queue']),
      step('Work', 'A worker takes the job.', ['queue', 'worker']),
    ] },
    { id: 'nightly', title: 'Nightly sync', group: 'It runs by itself', steps: [
      step('Timer', 'A timer puts the sync on the queue.', ['queue', 'worker']),
      step('Mail', 'The worker sends the summary mail.', ['worker', 'mail']),
    ] },
    { id: 'fails', title: 'A task fails', group: 'Something goes wrong', steps: [
      step('Hand over', 'The queue gives the task to a worker.', ['queue', 'worker']),
      { title: 'No answer', caption: 'The worker gives no answer.', badges: { worker: 'failed' },
        journeys: [{ id: 'j', kind: 'req', at: 0.2, route: ['queue', 'worker'], fizzle: true }] },
      step('Retry', 'The queue keeps the task for later.', ['queue', 'worker']),
    ] },
  ],
});
const writeSpec = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-182-4-'));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(spec));
  return { dir, file };
};
const run = (args, opts = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', ...opts });
const exportTo = (spec, args = []) => {
  const { dir, file } = writeSpec(spec);
  const out = join(dir, 'out');
  const r = run([exporter, file, out, ...args]);
  return { dir, file, out, r };
};
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const folders = (dir) => readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory()).sort();
const svgsIn = (dir) => readdirSync(dir).filter((f) => /^step-\d+\.svg$/.test(f)).sort();
const exportedEdges = (svg) => [...svg.matchAll(/<g class="edge" data-id="([^"]+)"/g)].map((m) => m[1]).sort();
// A card is dimmed when its group tag carries opacity 0.38 (the same rule the page draws with its dim class).
const dimmedCards = (svg) => [...svg.matchAll(/<g class="node[^"]*" data-id="([^"]+)"([^>]*)>/g)].filter((m) => / opacity="0\.38"/.test(m[2])).map((m) => m[1]).sort();

test('TASK-182.4 export writes one folder per story, with the step file names of today', () => {
  const { out, r } = exportTo(fourStories());
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(folders(out), [...IDS].sort());
  assert.deepEqual(svgsIn(join(out, 'normal')), ['step-1.svg', 'step-2.svg', 'step-3.svg']);
  assert.deepEqual(svgsIn(join(out, 'fails')), ['step-1.svg', 'step-2.svg', 'step-3.svg']);
  assert.deepEqual(readdirSync(out).filter((f) => f.endsWith('.svg')), [], 'no step files at the top of the folder');
});

test('TASK-182.4 --story writes only that story, into its own folder', () => {
  const { out, r } = exportTo(fourStories(), ['--story', 'hard']);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(folders(out), ['hard']);
  assert.deepEqual(svgsIn(join(out, 'hard')), ['step-1.svg', 'step-2.svg']);
});

test('TASK-182.4 a shorter story removes only its own leftover step files; other files and folders stay', () => {
  const { dir, file, out } = exportTo(fourStories());
  const fails = join(out, 'fails');
  writeFileSync(join(fails, 'step-9.svg'), '<svg/>');
  writeFileSync(join(fails, 'step-9.png'), 'png');
  writeFileSync(join(fails, 'step-x.svg'), '<svg/>');
  writeFileSync(join(fails, 'notes.txt'), 'mine');
  mkdirSync(join(out, 'gone'));
  writeFileSync(join(out, 'gone', 'step-1.svg'), '<svg/>');
  const r = run([exporter, file, out]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(fails, 'step-9.svg')), false, 'a stale step SVG is removed');
  assert.equal(existsSync(join(fails, 'step-9.png')), false, 'the stale PNG of that step is removed');
  assert.ok(existsSync(join(fails, 'step-x.svg')) && existsSync(join(fails, 'notes.txt')), 'files that are not step files are kept');
  assert.ok(existsSync(join(out, 'gone', 'step-1.svg')), 'a folder of a story that no longer exists is not deleted');
  const lines = r.stdout.split('\n').filter((l) => /gone/.test(l));
  assert.equal(lines.length, 1, `one line names the folder: ${r.stdout}`);
  assert.match(lines[0], /no longer exist/);
  assert.match(r.stdout, /removed fails\/step-9\.svg, fails\/step-9\.png/, 'the removed names carry their folder');
});

test('TASK-182.4 an unknown story, a missing value and --story on steps are usage errors that write nothing', () => {
  const unknown = exportTo(fourStories(), ['--story', 'nope']);
  assert.equal(unknown.r.status, 2);
  assert.equal(unknown.r.stderr.trim().split('\n').length, 1, 'one line');
  assert.match(unknown.r.stderr, /unknown story "nope"/);
  assert.match(unknown.r.stderr, /normal, hard, nightly, fails/, 'the known ids are named');
  assert.equal(existsSync(unknown.out), false, 'nothing is written');

  const missing = exportTo(fourStories(), ['--story']);
  assert.equal(missing.r.status, 2);
  assert.match(missing.r.stderr, /--story needs a value/);
  assert.equal(existsSync(missing.out), false);

  const steps = join(root, 'examples/01-monolith-to-services/spec.json');
  const dir = mkdtempSync(join(tmpdir(), 'asb-182-4-steps-'));
  const out = join(dir, 'out');
  const onSteps = run([exporter, steps, out, '--story', 'normal']);
  assert.equal(onSteps.status, 2);
  assert.equal(onSteps.stderr.trim().split('\n').length, 1, 'one line');
  assert.match(onSteps.stderr, /has steps/);
  assert.equal(existsSync(out), false, 'nothing is written for a diagram with steps');
});

test('TASK-182.4 the document profile writes the first story at the top, and --story into its folder', () => {
  const first = exportTo(fourStories(), ['--profile', 'document']);
  assert.equal(first.r.status, 0, first.r.stderr);
  assert.ok(existsSync(join(first.out, 'diagram.svg')) && existsSync(join(first.out, 'summary.md')), 'names of today');
  assert.match(readFileSync(join(first.out, 'summary.md'), 'utf8'), /Normal request/);

  const hard = exportTo(fourStories(), ['--profile', 'document', '--story', 'hard', '--animated']);
  assert.equal(hard.r.status, 0, hard.r.stderr);
  for (const f of ['diagram.svg', 'diagram-animated.svg', 'summary.md']) assert.ok(existsSync(join(hard.out, 'hard', f)), f);
  assert.equal(existsSync(join(hard.out, 'diagram.svg')), false, 'the first story is not written when --story is given');
});

test('TASK-182.4 document titles and the text list name the story and number its steps from 1', () => {
  const { out, r } = exportTo(fourStories(), ['--profile', 'document', '--story', 'nightly', '--animated']);
  assert.equal(r.status, 0, r.stderr);
  const dir = join(out, 'nightly');
  const summary = readFileSync(join(dir, 'summary.md'), 'utf8');
  assert.match(summary, /^# Four stories – Nightly sync/m, 'the title names the story');
  assert.match(summary, /The story takes 2 steps:/);
  assert.match(summary, /^1\. \*\*Timer\*\*/m);
  assert.match(summary, /^2\. \*\*Mail\*\*/m);
  const still = readFileSync(join(dir, 'diagram.svg'), 'utf8');
  assert.match(still, /Nightly sync/);
  assert.match(still, />Four stories – Nightly sync – Step 2: Mail</);
  const anim = readFileSync(join(dir, 'diagram-animated.svg'), 'utf8');
  assert.match(anim, /<desc>1\. Timer: [^<]*<\/desc>/, 'the animated description numbers from 1');
  assert.doesNotMatch(anim, /<desc>[^<]*3\. /, 'no step of another story is listed');
});

test('TASK-182.4 two stories exported into one folder do not overwrite each other', () => {
  const { file, out } = exportTo(fourStories(), ['--profile', 'document', '--story', 'hard']);
  assert.equal(run([exporter, file, out, '--profile', 'document', '--story', 'nightly']).status, 0);
  assert.match(readFileSync(join(out, 'hard', 'summary.md'), 'utf8'), /Hard request/);
  assert.match(readFileSync(join(out, 'nightly', 'summary.md'), 'utf8'), /Nightly sync/);
});

test('TASK-182.4 a step SVG draws only the links of its story and dims the cards it does not use', () => {
  const { out, r } = exportTo(fourStories());
  assert.equal(r.status, 0, r.stderr);
  const svg = (story, n) => readFileSync(join(out, story, `step-${n}.svg`), 'utf8');
  // Every link a story uses is drawn in each of its steps (the page does the same); the cards show what the step uses.
  assert.deepEqual(exportedEdges(svg('normal', 1)), ['api_db', 'web_api']);
  assert.deepEqual(exportedEdges(svg('normal', 2)), ['api_db', 'web_api']);
  assert.deepEqual(exportedEdges(svg('hard', 1)), ['api_queue', 'queue_worker']);
  assert.deepEqual(exportedEdges(svg('nightly', 2)), ['queue_worker', 'worker_mail']);
  assert.doesNotMatch(svg('hard', 1), /api_cache|worker_mail/, 'a link no story uses, or another story\'s, is not drawn');
  assert.deepEqual(dimmedCards(svg('normal', 1)), ['cache', 'db', 'mail', 'queue', 'worker']);
  assert.deepEqual(dimmedCards(svg('hard', 2)), ['api', 'cache', 'db', 'mail', 'web']);
  // The failed badge is carried into the later steps of its story, and the card is not dimmed for it.
  assert.match(svg('fails', 2), /class="bdg failed"/);
  assert.match(svg('fails', 3), /class="bdg failed"/, 'the failed badge is carried to the next step');
  assert.doesNotMatch(svg('fails', 3), /data-id="worker"[^>]*opacity="0\.38"/, 'a failed card stays lit');
  assert.doesNotMatch(svg('normal', 1), /class="bdg failed"/, 'another story does not get the badge');
});

test('TASK-182.4 the page and the export agree on the drawn links and dimmed cards of every step', (t) => {
  const { out, file, r } = exportTo(fourStories());
  assert.equal(r.status, 0, r.stderr);
  const html = join(dirname(out), 'index.html');
  execFileSync(process.execPath, [BUILD, file, dirname(out)], { encoding: 'utf8' });
  const pageRows = JSON.parse(runPython(t, { modules: ['playwright'], source: PAGE_PY, args: [html] }) || 'null');
  if (pageRows === null) return;
  const data = bakedData(readFileSync(html, 'utf8'));
  assert.equal(pageRows.length, data.steps.length);
  let k = 0;
  for (const st of data.stories) {
    for (let j = 1; j <= st.count; j++, k++) {
      const svg = readFileSync(join(out, st.id, `step-${j}.svg`), 'utf8');
      assert.deepEqual(exportedEdges(svg), pageRows[k].edges, `${st.id} step ${j}: drawn links`);
      assert.deepEqual(dimmedCards(svg), pageRows[k].dim, `${st.id} step ${j}: dimmed cards`);
    }
  }
});

// The page's state at every step: the links it draws (data-state not off) and the cards it dims (the dim class).
const PAGE_PY = String.raw`
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch
URL = Path(sys.argv[1]).resolve().as_uri()
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.goto(URL + '?step=1&paused&t=0', wait_until='load')
    rows = []
    for i in range(pg.evaluate('window.__storyboard.total()')):
        pg.evaluate('(i) => window.__storyboard.go(i)', i)
        rows.append(pg.evaluate("""() => ({
          edges: ((els) => DATA.edges.filter((ed, i) => els[i].dataset.state !== 'off').map((ed) => ed.id).sort())([...document.querySelectorAll('.edge')]),
          dim: [...document.querySelectorAll('.node')].filter((e) => e.classList.contains('dim')).map((e) => e.dataset.id).sort() })"""))
    print(json.dumps(rows))
    b.close()
`;

test('TASK-182.4 the steps and document exports of three examples are byte-identical to the export before this change', () => {
  const ex = (name) => join(root, 'examples', name, 'spec.json');
  const out = mkdtempSync(join(tmpdir(), 'asb-182-4-bytes-'));
  const exp = (name, args, sub) => {
    const dest = join(out, sub);
    assert.equal(run([exporter, ex(name), dest, ...args]).status, 0);
    return dest;
  };
  const cases = [
    [exp('01-monolith-to-services', [], 'a'), 'step-1.svg', '8aafa726feb3946ed29b2851019a14b888be30220d5936a70d8def3890a42353'],
    [exp('01-monolith-to-services', ['--profile', 'document', '--animated'], 'b'), 'diagram-animated.svg', '7e2fbe136aa2d065fa3c4ab94600df5cae459da4d1e478fe3a4941025dd96463'],
    [exp('01-monolith-to-services', ['--profile', 'document'], 'c'), 'summary.md', '850bfc7bc5999a8d1063dc07ed4d72ba16a5d48b59a4deba0bb9b257fe37ada6'],
    [exp('04-smart-city-agent', ['--theme', 'light'], 'd'), 'step-1.svg', '5bf5401a919449629a7eb9e9b34610cf7e5b2312c518730fee89eed80ed778d0'],
    [exp('04-smart-city-agent', ['--profile', 'document'], 'e'), 'diagram.svg', '34d63d0a7c49dc5b94d274ac29e4f1d96dc3b9f4a53e9dbe9adfbfb7525e053a'],
    [exp('03-building-access-policy', ['--profile', 'document', '--theme', 'dark'], 'f'), 'diagram.svg', 'c3134e8b78910878cebf9da24d26ea1f9d5c15aad6fdc0bf83d47eddbeae7f0b'],
  ];
  for (const [dir, name, hash] of cases) assert.equal(sha(join(dir, name)), hash, `${dir}/${name} changed`);
});

test('TASK-182.4 the usage of export names --story', () => {
  const r = run([BIN, 'export', '--help']);
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--story <id>/);
});

test('TASK-182.4 gif.py --story: an unknown id is a usage error with the known ids; a valid one renders only that story', (t) => {
  const py = findPython(['playwright', 'PIL']);
  if (!py) { t.skip('python deps missing'); return; }
  const { dir, file } = writeSpec(fourStories());
  const html = join(dir, 'page', 'index.html');
  execFileSync(process.execPath, [BUILD, file, join(dir, 'page')], { encoding: 'utf8' });
  const bad = spawnSync(py, [GIF, html, join(dir, 'x.gif'), '--story', 'nope'], { encoding: 'utf8' });
  if (bad.status === 3) { t.skip(bad.stderr.trim() || 'no Chrome'); return; }
  assert.equal(bad.status, 2, bad.stderr);
  assert.match(bad.stderr, /unknown story "nope"/);
  assert.match(bad.stderr, /normal, hard, nightly, fails/);
  assert.equal(existsSync(join(dir, 'x.gif')), false);
  const ok = spawnSync(py, [GIF, html, join(dir, 'hard.gif'), '--story', 'hard', '--fps', '1', '--max-kb', '0'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /hard\.gif: \d+ frames at 1 fps/);
  const frames = Number(/(\d+) frames/.exec(ok.stdout)[1]);
  const all = spawnSync(py, [GIF, html, join(dir, 'all.gif'), '--fps', '1', '--max-kb', '0'], { encoding: 'utf8' });
  assert.equal(all.status, 0, all.stderr);
  assert.ok(frames < Number(/(\d+) frames/.exec(all.stdout)[1]), 'the story GIF has fewer frames than the whole page');
});

test('TASK-182.4 verify.py judges each story: per-story numbers, screenshots named with the story, one run', (t) => {
  const py = findPython(['playwright', 'PIL', 'numpy']);
  if (!py) { t.skip('python deps missing'); return; }
  // Two stories of two steps each (one of them a failure): every gate runs on each, and the run stays under a minute.
  const spec = fourStories(), [normal, , , fails] = spec.stories;
  spec.stories = [{ ...normal, steps: normal.steps.slice(0, 2) }, { ...fails, steps: fails.steps.slice(0, 2) }];
  const { dir, file } = writeSpec(spec);
  const out = join(dir, 'verified');
  const shots = join(dir, 'shots');
  execFileSync(process.execPath, [BUILD, file, out], { encoding: 'utf8' }); // verify.py checks the page already in its folder
  const r = spawnSync(py, [VERIFY, file, out, '--shots', shots, '--no-determinism'], { encoding: 'utf8' });
  if (r.status === 1 && /could not start/.test(r.stderr)) { t.skip(r.stderr.trim()); return; }
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  const v = JSON.parse(readFileSync(join(out, 'verify.json'), 'utf8'));
  assert.equal(v.steps, 4, 'steps counts every step of every story');
  assert.deepEqual(v.stories.map((s) => s.id), ['normal', 'fails']);
  for (const s of v.stories) {
    assert.equal(s.durations.length, s.steps, `${s.id}: one duration per step`);
    assert.equal(s.links.ok, true, `${s.id}: ${s.links.problems.join('; ')}`);
    assert.ok(s.loop && 'in_45_90' in s.loop, `${s.id}: loop per story`);
  }
  assert.equal(v.stories[0].first, 1);
  assert.equal(v.stories[1].first, 3);
  assert.ok(existsSync(join(shots, 'normal-step-1.png')), 'shots carry the story id');
  assert.ok(existsSync(join(shots, 'dark', 'fails-step-2.png')));
  assert.ok(existsSync(join(shots, 'normal-contact.png')));
});

// TASK-182.5: the export message names the folder the files went to, which with --story is the story's folder.
test('TASK-182.5 export --profile document --story names the story folder it wrote into', () => {
  const { out, r } = exportTo(fourStories(), ['--profile', 'document', '--story', 'hard']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(`in ${join(out, 'hard')}\n`), r.stdout);
  assert.ok(existsSync(join(out, 'hard', 'diagram.svg')) && existsSync(join(out, 'hard', 'summary.md')));
});

test('TASK-182.5 export --story names the story folder of the step SVGs it wrote', () => {
  const { out, r } = exportTo(fourStories(), ['--story', 'hard']);
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(`in ${join(out, 'hard')}\n`), r.stdout);
});

test('TASK-182.5 export of all stories names every story folder', () => {
  const { out, r } = exportTo(fourStories());
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.stdout.includes(`in ${join(out, 'normal')}, ${join(out, 'hard')}, ${join(out, 'nightly')}, ${join(out, 'fails')}\n`), r.stdout);
});
