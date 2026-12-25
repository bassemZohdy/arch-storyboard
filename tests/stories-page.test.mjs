// TASK-182.2: the page of a diagram with stories. A small generic spec (four stories in three groups, a boundary, a failure,
// chips, a step with focus off, checkpoints and a zoom) is built and then checked in headless Chrome through Python. The data
// is checked in Node. A page with steps must stay as it was: it gets none of the story code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { bakedData } from '../scripts/export.mjs';
import { expandStories, storyFooterHeight } from '../scripts/stories.mjs';
import { parseSpec } from '../scripts/read-spec.mjs';
import { runPython, findPython } from './helpers-python.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(root, 'scripts/build.mjs');

const node = (id, extra = {}) => ({ id, kind: 'svc', title: { web: 'Web shop', api: 'API', db: 'Database' }[id] ?? id[0].toUpperCase() + id.slice(1),
  sub: [], size: [120, 44], ...extra });
const link = (from, to) => ({ id: `${from}_${to}`, from, to, kind: 'wire' });
const step = (title, caption, route, extra = {}, kind = 'req') => ({ title, caption, journeys: [{ id: 'j', kind, at: 0.2, route }], ...extra });

// The fixture. Stories by index: normal 0 (flat steps 1-4), hard 1 (5-8), nightly 2 (9-10), fails 3 (11-13).
// `cache` and its link are in no story: `cache` is dimmed everywhere and its link is never drawn.
const fixtureSpec = () => ({
  version: 1, title: 'Stories page', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
  traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true }, resp: { color: '#4ade80', shape: 'circle', filled: false } },
  groups: [{ id: 'sys', title: 'The system' }],
  nodes: [node('web'), node('api', { group: 'sys' }), node('db', { group: 'sys' }), node('queue'), node('worker'), node('mail'), node('cache')],
  links: [link('web', 'api'), link('api', 'db'), link('api', 'queue'), link('queue', 'worker'), link('worker', 'mail'), link('api', 'cache')],
  stories: [
    { id: 'normal', title: 'Normal request', group: 'You ask', about: 'A plain request, answered', steps: [
      step('Browser asks', 'The browser sends the request to the API.', ['web', 'api']),
      { title: 'API reads data', caption: 'The API reads the record from the database.',
        journeys: [{ id: 'j', kind: 'req', at: 0.2, route: ['api', 'db'], roundTrip: true, reply: 'resp' }],
        chips: [{ node: 'db', text: 'read', at: 'j.turn', dur: 1.2 }] },
      { title: 'Answer goes back', caption: 'The answer travels back to the browser.',
        journeys: [{ id: 'j', kind: 'resp', at: 0.2, route: ['api', 'web'] }], checkpoints: [{ label: 'Answer sent', at: 'j.start' }] },
      step('Zoomed view', 'The same request, seen inside the system.', ['web', 'api'], { zoom: 'sys' }),
    ] },
    { id: 'hard', title: 'Hard request', group: 'You ask', about: 'Slow work goes through a queue', steps: [
      step('Chat comes in', 'The request arrives at the API.', ['web', 'api']),
      step('Work is queued', 'The API puts the work on the queue.', ['api', 'queue'], { focus: false }),
      step('Worker does it', 'A worker takes the job.', ['queue', 'worker'], { chips: [{ node: 'worker', text: 'busy', at: 'j.start', dur: 2 }] }),
      step('Answer reaches the reader', 'The answer goes back to the web shop.', ['api', 'web'], {}, 'resp'),
    ] },
    { id: 'nightly', title: 'Nightly sync', group: 'It runs by itself', about: 'Runs on a timer; nobody asks', steps: [
      step('Timer fires', 'A timer puts the sync on the queue.', ['queue', 'worker']),
      step('Mail goes out', 'The worker sends the summary mail.', ['worker', 'mail']),
    ] },
    { id: 'fails', title: 'A task fails', group: 'Something goes wrong', about: 'A worker gives no answer', steps: [
      step('Queue hands a task over', 'The queue gives the task to a worker.', ['queue', 'worker']),
      { title: 'The worker gives no answer', caption: 'Nothing comes back from the worker.', badges: { worker: 'failed' },
        journeys: [{ id: 'j', kind: 'req', at: 0.2, route: ['queue', 'worker'], fizzle: true }] },
      step('Retry later', 'The queue keeps the task for later.', ['queue', 'worker']),
    ] },
  ],
});

// The largest generated one of tests/stories.test.mjs: 27 cards, 45 links, eight stories of three steps.
const largeSpec = () => {
  const names = Array.from({ length: 27 }, (_, k) => `n${String(k).padStart(2, '0')}`);
  const links = [];
  for (const d of [5, 6, 10]) for (let k = 0; k + d < 27 && links.length < 45; k++) links.push(link(names[k], names[k + d]));
  const stories = Array.from({ length: 8 }, (_, s) => ({ id: `story-${s + 1}`, title: `Story ${s + 1}`, steps: [0, 1, 2].map((j) => {
    const k = (s * 3 + j) % 7; return step(`Step ${j + 1}`, 'Text.', [names[k], names[k + 5], names[k + 10]]); }) }));
  return { version: 1, title: 'Large', kinds: { svc: { color: '#38bdf8' } }, edgeKinds: { wire: { color: '#64748b' } },
    traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } }, nodes: names.map((id) => node(id)), links, stories };
};

const buildPage = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-182-2-'));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(spec));
  const out = join(dir, 'out');
  execFileSync(process.execPath, [BUILD, file, out], { encoding: 'utf8' });
  return { file, out, html: readFileSync(join(out, 'index.html'), 'utf8') };
};
const example01 = () => JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8'));

test('TASK-182.2 the fixture is a valid stories spec: four stories in three groups, a boundary and a failure', () => {
  const s = fixtureSpec();
  assert.doesNotThrow(() => validate(s));
  assert.equal(s.stories.length, 4);
  assert.deepEqual([...new Set(s.stories.map((st) => st.group))], ['You ask', 'It runs by itself', 'Something goes wrong']);
});

test('TASK-182.2 data: each link and card carries the stories that use it, and [] when none does', () => {
  const data = bakedData(buildPage(fixtureSpec()).html);
  const links = Object.fromEntries(data.edges.map((e) => [e.id, e.in]));
  const cards = Object.fromEntries(data.nodes.map((n) => [n.id, n.in]));
  assert.deepEqual(links.web_api, [0, 1]);
  assert.deepEqual(links.api_db, [0]);
  assert.deepEqual(links.api_queue, [1]);
  assert.deepEqual(links.queue_worker, [1, 2, 3]);
  assert.deepEqual(links.worker_mail, [2]);
  assert.deepEqual(links.api_cache, [], 'a link no story uses is never drawn');
  assert.deepEqual(cards.web, [0, 1]);
  assert.deepEqual(cards.db, [0], 'the database is used by the chips of the first story');
  assert.deepEqual(cards.worker, [1, 2, 3]);
  assert.deepEqual(cards.cache, [], 'a card no story uses is dimmed in every story');
});

test('TASK-182.2 a page with steps gets no story code and none of the new texts', () => {
  const { html } = buildPage(example01());
  for (const text of ['id="story"', 'Other stories', 'pother', 'pstorieslist', 'goStory', 'stories()', 'Normal request']) {
    assert.equal(html.includes(text), false, `"${text}" must not be on a page with steps`);
  }
  assert.ok(html.includes('What we add'), 'the step list keeps its heading');
  assert.equal(bakedData(html).stories, undefined, 'no stories in the data');
});

test('TASK-182.2 the story code is a file of its own, under 5 KB, and the package carries it', () => {
  const file = join(root, 'scripts/stories-page.js');
  assert.ok(existsSync(file), 'scripts/stories-page.js holds the story code');
  // The page carries the code without its full-line comments (build.mjs drops them), so that is what the limit counts.
  const carried = readFileSync(file, 'utf8').replace(/^[ \t]*\/\/[^\n]*\n/gm, '');
  assert.ok(Buffer.byteLength(carried) <= 5 * 1024, `${Buffer.byteLength(carried)} bytes on the page`);
  assert.match(readFileSync(join(root, 'tests/pack.test.mjs'), 'utf8'), /scripts\/stories-page\.js/, 'pack.test.mjs lists the file');
});

test('TASK-182.2 a page with stories carries the story code', () => {
  const { html } = buildPage(fixtureSpec());
  assert.ok(html.includes('Other stories'));
  assert.ok(html.includes('goStory'));
});

test('TASK-182.2 the largest generated story spec builds, with one menu entry per story', () => {
  const { html } = buildPage(largeSpec());
  assert.equal(bakedData(html).stories.length, 8);
});

test('TASK-182.2 the page behaves: menu, steps, links, cards, panel, keys, deep links, loop, voice, phone and header', (t) => {
  const main = buildPage({ ...fixtureSpec(), features: ['voice', '3d'] });
  const long = fixtureSpec();
  long.title = 'A long title for the whole system, with a second line of words to wrap in the header';
  long.stories[0].steps = Array.from({ length: 12 }, (_, k) => step(`Step ${k + 1}`, 'Text.', ['web', 'api']));
  const header = buildPage({ ...long, features: ['voice', '3d'] });
  const markup = fixtureSpec();
  markup.stories[0].title = '<img src=x onerror="window.__pwned=1"> Normal';
  markup.stories[0].group = '<b>You</b> ask';
  markup.stories[0].about = '<img src=x onerror="window.__pwned=1"> Plain';
  const plain = buildPage(markup);
  const large = buildPage(largeSpec());
  const out = runPython(t, { modules: ['playwright'], source: PY, args: [join(main.out, 'index.html'), join(header.out, 'index.html'),
    join(plain.out, 'index.html'), join(large.out, 'index.html')] });
  if (out === null) return;
  assert.match(out, /^ok$/m);
});

test('TASK-182.2 verify.py passes on a page with stories', (t) => {
  const py = findPython(['playwright', 'PIL', 'numpy']);
  if (!py) { t.skip('python deps missing'); return; }
  const { file, out } = buildPage(fixtureSpec());
  const r = spawnSync(py, [join(root, 'scripts/verify.py'), file, out], { encoding: 'utf8' });
  if (r.status === 3) { t.skip(r.stderr.trim() || 'no Chrome available'); return; }
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
});

// The page checks, in one headless browser. A failed check raises with its rule; the script prints "ok" when all pass.
const PY = String.raw`
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

MAIN, HEADER, PLAIN, LARGE = [Path(p).resolve().as_uri() for p in sys.argv[1:5]]
# A stand-in speech engine with one local voice: the voice feature runs without a real speaker.
STUB = """
Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { getVoices() { return [{ name: 'Stub', lang: 'en-US', localService: true, default: true }]; },
  speak(u) { setTimeout(() => { if (u.onend) u.onend({}); }, 120); }, cancel() {}, addEventListener() {} } });
Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: function (t) { this.text = t; } });
"""
HIST = "window.__hist = []; (function t() { const s = window.__storyboard.step(); if (window.__hist[window.__hist.length - 1] !== s) window.__hist.push(s); requestAnimationFrame(t); })()"
errors = []

def ev(pg, expr):
    return pg.evaluate('() => ' + expr)

def wait(pg, expr, timeout=8000):
    pg.wait_for_function('() => ' + expr, timeout=timeout)

def cap(pg):
    return ev(pg, "document.getElementById('capmeta').textContent")

def step_no(pg):
    return ev(pg, "window.__storyboard.step()")

def badge(pg, id):
    return ev(pg, "(() => { const i = DATA.nodes.findIndex((n) => n.id === '" + id + "'); const b = document.querySelectorAll('#L-badges .bdg')[i]; return [b.getAttribute('class'), b.getAttribute('opacity')]; })()")

def edge_states(pg):
    return ev(pg, "DATA.edges.map((e, i) => [e.id, document.querySelectorAll('#L-edges .edge')[i].dataset.state])")

def open_page(ctx, url, q=''):
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
    pg.goto(url + q, wait_until='load')
    wait(pg, "window.__storyboard && document.getElementById('capmeta').textContent !== ''")
    return pg

def check(cond, what):
    if not cond:
        raise AssertionError(what)

with sync_playwright() as p:
    b = launch(p)
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    ctx.add_init_script(STUB)

    # The menu, the first view, and the picture of the first step.
    pg = open_page(ctx, MAIN, '?paused')
    opts = ev(pg, "[...document.querySelectorAll('#story option')].map((o) => [o.value, o.textContent, o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : ''])")
    check(opts == [['normal', 'Normal request', 'You ask'], ['hard', 'Hard request', 'You ask'], ['nightly', 'Nightly sync', 'It runs by itself'], ['fails', 'A task fails', 'Something goes wrong']], ('menu', opts))
    check(ev(pg, "document.getElementById('story').value") == 'normal', 'the menu shows the first story')
    check(ev(pg, "document.getElementById('story').getAttribute('aria-label')") == 'Story', 'the menu is labelled Story')
    check(cap(pg) == 'Normal request · step 1 of 4', ('caption', cap(pg)))
    check(ev(pg, "[...document.querySelectorAll('#dots button')].map((x) => x.textContent)") == ['1', '2', '3', '4'], 'step buttons are numbered from 1')
    check(ev(pg, "document.getElementById('svg').getAttribute('aria-label')").startswith('Stories page. Normal request'), 'the picture names the story')
    check(ev(pg, "document.querySelector('#adds h3').textContent") == 'Steps', 'the footer list is called Steps')
    check(ev(pg, "document.querySelector('#adds p').textContent") == 'A plain request, answered', 'the about stands after the heading')
    items = ev(pg, "[...document.querySelectorAll('#addlist button')].map((x) => [x.textContent, x.title, x.getAttribute('aria-current')])")
    check(items == [['1. Browser asks', '1. Browser asks', 'step'], ['2. API reads data', '2. API reads data', None], ['3. Answer goes back', '3. Answer goes back', None], ['4. Zoomed view', '4. Zoomed view', None]], ('step list', items))
    check(edge_states(pg) == [['web_api', 'on'], ['api_db', 'on'], ['api_queue', 'off'], ['queue_worker', 'off'], ['worker_mail', 'off'], ['api_cache', 'off']], ('only the chosen story links are drawn', edge_states(pg)))
    dims = ev(pg, "DATA.nodes.map((n, i) => [n.id, document.querySelectorAll('#L-nodes .node')[i].classList.contains('dim')])")
    check(dims == [['web', False], ['api', False], ['db', True], ['queue', True], ['worker', True], ['mail', True], ['cache', True]], ('cards outside the story are dimmed', dims))
    check(ev(pg, "document.querySelector('g.node[data-id=queue]').getAttribute('tabindex')") == '0', 'a dimmed card stays clickable')
    check(ev(pg, "window.__storyboard.stories().map((s) => [s.id, s.title, s.start, s.count])") == [['normal', 'Normal request', 0, 4], ['hard', 'Hard request', 4, 4], ['nightly', 'Nightly sync', 8, 2], ['fails', 'A task fails', 10, 3]], 'stories() gives id, title, start and count')
    check(ev(pg, 'window.__storyboard.story()') == 0 and ev(pg, 'window.__storyboard.total()') == 13, 'story() and total()')

    # Within a story the footer and the picture keep their height at every step; the step only changes the marks.
    fp = open_page(ctx, MAIN, '?paused')
    for st in ev(fp, 'window.__storyboard.stories()'):
        heights = set()
        for i in range(st['start'], st['start'] + st['count']):
            ev(fp, f"window.__storyboard.go({i})")
            heights.add(ev(fp, "[document.querySelector('footer').offsetHeight, document.getElementById('view').offsetHeight].join()"))
        check(len(heights) == 1, ('the footer and the picture move within a story', st['id'], heights))
    fp.close()

    # Choosing a story: its first step; a paused story stays paused. The dots and the list follow the story.
    pg.select_option('#story', 'hard'); wait(pg, "document.getElementById('capmeta').textContent.startsWith('Hard request')")
    check(cap(pg) == 'Hard request · step 1 of 4' and step_no(pg) == 5 and ev(pg, 'window.__storyboard.playing()') is False, 'a paused story stays paused on its first step')
    check(ev(pg, "[...document.querySelectorAll('#dots button')].map((x) => x.textContent)") == ['1', '2', '3', '4'], 'dots show the chosen story only')
    pg.select_option('#story', 'nightly'); wait(pg, 'window.__storyboard.step() === 9')
    check(ev(pg, "[...document.querySelectorAll('#dots button')].map((x) => x.textContent)") == ['1', '2'], 'two dots for two steps')
    check(ev(pg, "document.getElementById('story').value") == 'nightly', 'the menu follows the story')
    pg.select_option('#story', 'normal'); wait(pg, 'window.__storyboard.step() === 1')
    ev(pg, "document.activeElement && document.activeElement.blur()")

    # Next and Back cross stories; the very first and very last step do nothing; End and Home stay in the story.
    pg.keyboard.press('End'); wait(pg, 'window.__storyboard.step() === 4')
    check(cap(pg) == 'Normal request · step 4 of 4', 'End goes to the last step of the chosen story')
    pg.click('#next'); wait(pg, 'window.__storyboard.step() === 5')
    check(cap(pg) == 'Hard request · step 1 of 4', 'Next on the last step opens the first step of the next story')
    pg.click('#back'); wait(pg, 'window.__storyboard.step() === 4')
    check(cap(pg) == 'Normal request · step 4 of 4', 'Back on the first step opens the last step of the previous story')
    pg.keyboard.press('Home'); wait(pg, 'window.__storyboard.step() === 1')
    pg.click('#back'); check(step_no(pg) == 1, 'Back at the very first step does nothing')
    pg.select_option('#story', 'fails'); wait(pg, 'window.__storyboard.step() === 11')
    pg.click('#next'); wait(pg, 'window.__storyboard.step() === 12'); pg.click('#next'); wait(pg, 'window.__storyboard.step() === 13')
    pg.click('#next'); check(step_no(pg) == 13, 'Next at the very last step does nothing')
    pg.keyboard.press('Home'); wait(pg, 'window.__storyboard.step() === 11')
    check(ev(pg, "document.activeElement.tagName") != 'SELECT', 'the keys go to the picture')

    # Keys the menu uses itself stay with the menu.
    pg.focus('#story'); pg.keyboard.press('ArrowRight'); pg.keyboard.press('End'); pg.keyboard.press('l')
    check(step_no(pg) == 11 and ev(pg, "document.activeElement.id") == 'story', 'the menu keys do not move the story')
    check(ev(pg, "document.getElementById('loop').getAttribute('aria-pressed')") == 'true', 'the letter l on the menu does not toggle Loop')
    check(cap(pg).startswith('A task fails · step 1 of 3'), 'the caption names the story')
    check(ev(pg, "document.getElementById('cap').getAttribute('aria-live')") == 'polite', 'the caption is a live region')

    # Playing: a story that is chosen goes on playing, and its links fade in.
    pp = open_page(ctx, MAIN)
    pp.select_option('#story', 'hard'); wait(pp, "document.getElementById('capmeta').textContent.startsWith('Hard request')")
    check(ev(pp, 'window.__storyboard.playing()') is True, 'a story chosen while playing goes on playing')
    check(ev(pp, "document.querySelectorAll('#L-edges .edge')[2].getAnimations().length > 0"), 'the links the story brings in fade in')
    pp.close()

    # The list: a click goes to that step; the failed badge stays on the worker until the story ends.
    pg.click('#addlist li:nth-child(2) button'); wait(pg, 'window.__storyboard.step() === 12')
    check(ev(pg, "document.querySelector('#addlist button[aria-current=step]').textContent") == '2. The worker gives no answer', 'the list marks the current step')
    check(ev(pg, "[...document.querySelectorAll('#addlist button')].length") == 3, 'the list has one button per step of the story')
    check(badge(pg, 'worker') == ['bdg failed', '1'], ('the failed badge', badge(pg, 'worker')))
    pg.click('#next'); wait(pg, 'window.__storyboard.step() === 13')
    check(badge(pg, 'worker') == ['bdg failed', '1'], 'the failed badge carries to the last step')
    pg.select_option('#story', 'nightly'); wait(pg, 'window.__storyboard.step() === 9')
    check('failed' not in badge(pg, 'worker')[0], 'the failed badge ends with its story')

    # Only the links of the chosen story are drawn.
    pg.select_option('#story', 'hard'); wait(pg, 'window.__storyboard.step() === 5')
    check(edge_states(pg) == [['web_api', 'on'], ['api_db', 'off'], ['api_queue', 'on'], ['queue_worker', 'on'], ['worker_mail', 'off'], ['api_cache', 'off']], ('hard links', edge_states(pg)))
    pg.select_option('#story', 'normal'); wait(pg, 'window.__storyboard.step() === 1')
    check(edge_states(pg)[2] == ['api_queue', 'off'], 'the links of another story stay off')

    # The card panel: the chosen story's steps, other stories, and the links of this story only.
    pg.click('g.node[data-id=api]'); wait(pg, "!document.getElementById('panel').hidden")
    used = ev(pg, "[...document.querySelectorAll('#pstepslist button')].map((x) => x.textContent)")
    check(used == ['1. Browser asks', '2. API reads data', '3. Answer goes back', '4. Zoomed view'], ('used in the chosen story', used))
    check(ev(pg, "[...document.querySelectorAll('#pother button')].map((x) => x.textContent)") == ['Hard request'], 'other stories that use the card')
    check(ev(pg, "[...document.querySelectorAll('#plinklist button')].map((x) => x.textContent)") == ['from Web shop', 'to Database'], 'connects to the links of the story')
    pg.click('#pother button'); wait(pg, 'window.__storyboard.step() === 5')
    check(ev(pg, "!document.getElementById('panel').hidden") and ev(pg, "window.__storyboard.card()") == 'api', 'the panel stays open at the other story')
    pg.click('#pclose')
    pg.close()

    # Deep links: a story with its step, an unknown story, a step without a story, a checkpoint of a story.
    pg = open_page(ctx, MAIN, '?story=fails&step=3&paused')
    check(cap(pg) == 'A task fails · step 3 of 3' and step_no(pg) == 13, ('deep link', cap(pg)))
    check(ev(pg, "document.getElementById('story').value") == 'fails', 'the menu follows the link')
    check(badge(pg, 'worker') == ['bdg failed', '1'], 'the failed badge carries from its step')
    pg.close()
    pg = open_page(ctx, MAIN, '?story=nope&paused')
    check(cap(pg) == 'Normal request · step 1 of 4', 'an unknown story falls back to the first')
    pg.close()
    pg = open_page(ctx, MAIN, '?step=6&paused')
    check(step_no(pg) == 6 and cap(pg) == 'Hard request · step 2 of 4', 'a step without a story counts over all steps')
    pg.close()
    pg = open_page(ctx, MAIN, '?story=hard&step=2&t=1.5&paused')
    wait(pg, "document.getElementById('clk').textContent === '1.5 s'")
    check(step_no(pg) == 6 and cap(pg) == 'Hard request · step 2 of 4', 'a time in a story shows its exact frame')
    pg.close()
    pg = open_page(ctx, MAIN, '?story=normal&step=3&cp=1&paused')
    check(ev(pg, "window.__storyboard.checkpoints().length") == 1 and ev(pg, "!document.getElementById('cps').hidden"), 'a checkpoint of the story')
    pg.close()

    # Loop, and the end of a story while playing.
    pg = open_page(ctx, MAIN)
    pg.evaluate(HIST)
    pg.select_option('#rate', '4')
    pg.select_option('#story', 'nightly'); wait(pg, 'window.__storyboard.step() === 9')
    wait(pg, "window.__hist.slice(-3).join() === '9,10,9'", timeout=20000)
    check(ev(pg, "window.__hist.includes(11)") is False, ('the story played on into another', ev(pg, 'window.__hist')))
    check(ev(pg, 'window.__storyboard.playing()') is True, 'Loop on plays the story again')
    pg.click('#loop'); wait(pg, "document.getElementById('loop').getAttribute('aria-pressed') === 'false'")
    wait(pg, 'window.__storyboard.playing() === false', timeout=20000)
    check(step_no(pg) in (9, 10) and ev(pg, 'window.__storyboard.story()') == 2, 'Loop off stops on the last step of the story')
    pg.click('#pp'); wait(pg, 'window.__storyboard.step() === 9 && window.__storyboard.playing() === true')
    check(ev(pg, "window.__hist.includes(11)") is False, 'Play starts the same story again')
    pg.close()

    # With voice on, the end of a story waits for the voice, then stops with Loop off, still in its story.
    pg = open_page(ctx, MAIN)
    pg.evaluate(HIST)
    pg.select_option('#rate', '4'); pg.click('#loop'); pg.click('#voice')
    wait(pg, "document.getElementById('voice').getAttribute('aria-pressed') === 'true'")
    pg.select_option('#story', 'nightly'); wait(pg, 'window.__storyboard.step() === 9')
    wait(pg, 'window.__storyboard.playing() === false', timeout=30000)
    check(ev(pg, "window.__hist.includes(11)") is False, 'the held end does not cross into another story')
    pg.close()

    # The 3D view, a boundary folded in a story, a zoomed step, goStory and print.
    pg = open_page(ctx, MAIN)
    pg.click('#view3d'); wait(pg, 'window.__storyboard.view3d() === true')
    pg.click('#view3d'); wait(pg, 'window.__storyboard.view3d() === false')
    pg.evaluate("window.__storyboard.toggleGroup('sys')")
    check(ev(pg, "window.__storyboard.collapsed().includes('sys')"), 'a boundary folds in a story')
    pg.evaluate("window.__storyboard.toggleGroup('sys')")
    pg.evaluate("window.__storyboard.goStory('fails', 2)"); wait(pg, 'window.__storyboard.step() === 12')
    check(cap(pg) == 'A task fails · step 2 of 3', 'goStory names the story and the step')
    pg.evaluate("window.__storyboard.goStory(1)"); wait(pg, 'window.__storyboard.step() === 5')
    check(ev(pg, 'window.__storyboard.story()') == 1, 'goStory by index')
    pg.evaluate("window.__storyboard.goStory('normal', 4)"); wait(pg, 'window.__storyboard.step() === 4')
    wait(pg, 'window.__storyboard.camera()[2] < window.__storyboard.view()[2]')  # the zoom runs over its first 900 ms while the story plays
    pg.evaluate("window.dispatchEvent(new Event('beforeprint'))")
    check(ev(pg, 'window.__storyboard.playing()') is False, 'print stops the story')
    pg.close()

    # Phone: no sideways scroll; the menu, the step buttons and the list are 40 px targets.
    phone = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    phone.add_init_script(STUB)
    pg = open_page(phone, MAIN, '?paused')
    check(ev(pg, "document.documentElement.scrollWidth <= window.innerWidth"), 'no sideways scroll on a phone')
    check(ev(pg, "matchMedia('(pointer:coarse)').matches"), 'the phone context has a coarse pointer, so the 40 px rule applies')
    check(ev(pg, "[...document.querySelectorAll('#dots button, #story')].every((x) => x.getBoundingClientRect().height >= 40)"), 'menu and step targets are 40 px')
    check(ev(pg, "[...document.querySelectorAll('#addlist button')].every((x) => x.getBoundingClientRect().height >= 40)"), 'list targets are 40 px')
    pg.close(); phone.close()

    # A long title, 12 steps, Voice and 3D at 1280 px: nothing overflows.
    pg = open_page(ctx, HEADER, '?paused')
    pg.set_viewport_size({'width': 1280, 'height': 720}); wait(pg, 'window.innerWidth === 1280')
    check(ev(pg, "(() => { const h = document.querySelector('header'); return h.scrollWidth <= h.clientWidth + 1 && h.scrollHeight <= h.clientHeight + 1 && h.offsetHeight === 36 && document.documentElement.scrollWidth <= innerWidth; })()"), ('the header is one 36 px row at 1280 px', ev(pg, "document.querySelector('header').offsetHeight")))
    check(ev(pg, "document.getElementById('voice').hidden === false && document.getElementById('view3d').hidden === false"), 'voice and 3D are shown')
    # TASK-182.4: a story of more than 8 steps gets 24 px step buttons with a 3 px gap above 1181 px, so the title keeps room;
    # a shorter story keeps its 28 px buttons.
    check(ev(pg, "[...document.querySelectorAll('#dots button')].every((x) => x.getBoundingClientRect().width === 24) && getComputedStyle(document.getElementById('dots')).columnGap === '3px'"), ('12 steps: 24 px buttons, 3 px apart at 1280 px', ev(pg, "document.querySelectorAll('#dots button')[0].getBoundingClientRect().width")))
    check(ev(pg, "document.querySelector('h1').getBoundingClientRect().width >= 140"), ('the title keeps about 150 px at 1280 px (140 at least)', ev(pg, "document.querySelector('h1').getBoundingClientRect().width")))
    pg.select_option('#story', 'hard'); wait(pg, "window.__storyboard.step() === 13")  # the 12-step story comes first
    check(ev(pg, "[...document.querySelectorAll('#dots button')].every((x) => x.getBoundingClientRect().width === 28)"), 'a 4-step story keeps 28 px buttons at 1280 px')
    pg.close()

    # Markup in the story title, group and about stays text.
    pg = open_page(ctx, PLAIN)
    check(ev(pg, "document.querySelector('img') === null && window.__pwned === undefined"), 'markup in story texts stays text')
    check(ev(pg, "[...document.querySelectorAll('#story option')][0].textContent") == '<img src=x onerror="window.__pwned=1"> Normal', 'the option text is the title as written')
    check(ev(pg, "document.querySelector('#story optgroup').label") == '<b>You</b> ask' and ev(pg, "document.querySelector('#story b') === null"), 'the group label is text')
    check(ev(pg, "document.querySelector('#adds p').textContent") == '<img src=x onerror="window.__pwned=1"> Plain', 'the about is text')
    pg.close()

    # The largest generated spec: eight menu entries, and the last story opens.
    pg = open_page(ctx, LARGE, '?paused')
    check(ev(pg, "document.querySelectorAll('#story option').length") == 8, 'eight stories in the menu')
    pg.select_option('#story', 'story-8'); wait(pg, "document.getElementById('capmeta').textContent.startsWith('Story 8')")
    check(ev(pg, "document.querySelectorAll('#dots button').length") == 3, 'three steps in story 8')
    pg.close()
    ctx.close(); b.close()

check(not errors, ('console errors', errors))
print('ok')
`;

// TASK-182.6: the stage of a page with stories is sized to the footer the page can reach at 1280x720 (storyFooterHeight).
// Each spec is a column of K cards, so its picture is about K x (card height + 34) tall, near the stage's height. The page is
// measured at every step, forced to fit mode, and the estimate must not be lower than any measured footer. A picture the build
// opens in fit mode (scale 1 or more) keeps every text at 12 px or more.
const column = (K, cardH, stories) => ({ version: 1, direction: 'DOWN', title: 'Near the limit', kinds: { svc: { color: '#38bdf8' } },
  edgeKinds: { wire: { color: '#64748b' } }, traffic: { req: { color: '#38bdf8', shape: 'circle', filled: true } },
  nodes: Array.from({ length: K }, (_, k) => node(`n${k}`, { size: [120, cardH], sub: ['detail line'] })), // a 12 px line: the text the stage must keep at 12 px
  links: Array.from({ length: K - 1 }, (_, k) => link(`n${k}`, `n${k + 1}`)), stories });
const route = (j, K) => [`n${j % (K - 1)}`, `n${(j % (K - 1)) + 1}`];
const plainSteps = (K, n, { first = {}, caption = 'One line.' } = {}) =>
  Array.from({ length: n }, (_, j) => step(`Step ${j + 1}`, caption, route(j, K), j === 0 ? first : {}));
const CHECK = { checkpoints: [{ label: 'Answer sent', at: 'j.start' }] };
const WRAPS = 'A caption that is long enough to wrap onto a second line of the caption column, because the column is narrow.';
const FOUR_LINES = Array.from({ length: 40 }, () => 'lorem').join(' ');
const LIMIT = [ // picture heights, in order: 572, 572, 586, 502, 502 px, around the 558-588 px stage of a footer of 88-118 px
  { name: 'twelve steps with about and a checkpoint row', est: 120, spec: column(7, 48, [
    { id: 'long', title: 'Twelve steps', about: 'Six rows in two columns', steps: plainSteps(7, 12, { first: CHECK }) },
    { id: 'short', title: 'Short', steps: plainSteps(7, 1, { caption: WRAPS }) }]) },
  { name: 'four steps, one-line captions: the minimum footer', est: 88, spec: column(7, 48, [
    { id: 'four', title: 'Four', steps: plainSteps(7, 4) }, { id: 'one', title: 'One', steps: plainSteps(7, 1) }]) },
  { name: 'ten steps with about, a checkpoint row', est: 107, spec: column(7, 50, [
    { id: 'ten', title: 'Ten', about: 'Five rows', steps: plainSteps(7, 10, { first: CHECK }) }, { id: 'one', title: 'One', steps: plainSteps(7, 1) }]) },
  { name: 'five steps with about and checkpoints, a two-line caption elsewhere', est: 113, spec: column(6, 50, [
    { id: 'five', title: 'Five', about: 'Five steps', steps: plainSteps(6, 5, { first: CHECK }) },
    { id: 'wrap', title: 'Wrap', steps: plainSteps(6, 1, { caption: WRAPS }) }]) },
  { name: 'a caption that wraps onto three lines', est: 104, spec: column(6, 50, [
    { id: 'three', title: 'Three', steps: plainSteps(6, 4, { first: { caption: FOUR_LINES } }) }, { id: 'one', title: 'One', steps: plainSteps(6, 1) }]) },
];

// Opens each page at 1280x720 in fit mode for every step; prints the build's scale and each step's footer and smallest text (px).
const PY_FOOTER = String.raw`
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
from page_browser import launch

MEASURE = """() => {
  const f = document.querySelector('footer'); const svg = document.getElementById('svg'); const ctm = svg.getScreenCTM();
  let minText = 1e9;
  for (const t of svg.querySelectorAll('text')) {
    if (!t.getClientRects().length || !t.textContent.trim()) continue;
    minText = Math.min(minText, parseFloat(getComputedStyle(t).fontSize) * ctm.a);
  }
  return { footer: f.offsetHeight, minText, mode: document.documentElement.classList.contains('natural') ? 'natural' : 'fit' };
}"""
WAIT = "() => window.__storyboard && document.getElementById('capmeta').textContent !== ''"
out = []
with sync_playwright() as pw:
    br = launch(pw)
    ctx = br.new_context(viewport={'width': 1280, 'height': 720})
    for path in sys.argv[1:]:
        url = Path(path).resolve().as_uri()
        pg = ctx.new_page()
        pg.goto(url + '?fit&step=1', wait_until='load')
        pg.wait_for_function(WAIT, timeout=15000)
        total = pg.evaluate('() => window.__storyboard.total()')
        data = pg.evaluate('() => ({ scale: DATA.scale, view: DATA.view })')
        steps = [pg.evaluate(MEASURE)]
        for k in range(2, total + 1):
            pg.goto(url + '?fit&step=' + str(k), wait_until='load')
            pg.wait_for_function(WAIT, timeout=15000)
            steps.append(pg.evaluate(MEASURE))
        out.append({'scale': data['scale'], 'view': data['view'], 'steps': steps})
        pg.close()
    br.close()
print(json.dumps(out))
`;

test('TASK-182.6 the stage: the estimate is never below a measured footer, the build scale follows it, and a fit page keeps 12 px text', (t) => {
  const pages = LIMIT.map((c) => buildPage(c.spec));
  const out = runPython(t, { modules: ['playwright'], source: PY_FOOTER, args: pages.map((p) => join(p.out, 'index.html')) });
  if (out === null) return;
  const measured = JSON.parse(out);
  LIMIT.forEach((c, i) => {
    const m = measured[i], est = storyFooterHeight(expandStories(parseSpec(pages[i].file)));
    assert.equal(est, c.est, `${c.name}: estimated footer`);
    const worst = Math.max(...m.steps.map((s) => s.footer));
    assert.ok(est >= worst, `${c.name}: estimate ${est} is below a measured footer ${worst}`);
    const [w, h] = m.view.slice(2);
    assert.ok(Math.abs(m.scale - Math.min(1272 / w, (676 - est) / h)) < 1e-9, `${c.name}: scale ${m.scale} is not the estimate's`);
    if (m.scale >= 1) {
      for (const s of m.steps) assert.ok(s.minText >= 11.99, `${c.name}: fit mode, text ${s.minText.toFixed(2)} px at a step`);
    }
  });
});

test('TASK-182.6 a page with steps keeps its scale at the 588 px stage', () => {
  const { html } = buildPage(example01());
  const { view, scale } = bakedData(html);
  assert.equal(scale, Math.min(1272 / view[2], 588 / view[3]));
});

// TASK-182.6: the refusal asks how many screens the picture takes, so it keeps the 588 px stage. A picture between the two
// (0.6 or more by 588 px, under 0.6 by the story stage) builds and opens at natural size.
test('TASK-182.6 a picture the 588 px measure allows but the story stage does not builds and opens at natural size', () => {
  const spec = column(11, 52, [
    { id: 'long', title: 'Twelve steps', about: 'Six rows in two columns', steps: plainSteps(11, 12, { first: CHECK }) },
    { id: 'short', title: 'Short', steps: plainSteps(11, 1) }]);
  const { file, html } = buildPage(spec);
  const { view, scale } = bakedData(html);
  const [w, h] = view.slice(2);
  const est = storyFooterHeight(expandStories(parseSpec(file)));
  assert.ok(Math.min(1272 / w, 588 / h) >= 0.6, 'the 588 px measure allows the picture');
  assert.ok(Math.min(1272 / w, (676 - est) / h) < 0.6, 'the story stage does not');
  assert.equal(scale, Math.min(1272 / w, (676 - est) / h), 'the start mode uses the story stage');
  assert.ok(scale < 1, 'it opens at natural size');
});
