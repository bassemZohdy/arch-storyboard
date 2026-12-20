// Boundaries fold: clicking (or Enter/Space on) a group title hides the member cards, their badges and chips,
// and the wires that end inside, and shrinks the box to its title row; nested groups fold with their parent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = (name) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-fold-'));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(root, 'examples', name, 'spec.json'), dir]);
  return join(dir, 'index.html');
};

// Drive the real page in headless Chrome like footer-title.test.mjs does. Exit 3 means no Chrome.
const PY = `
import glob, json, os, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
path = sys.argv[1]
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
    pg.goto(Path(path).resolve().as_uri() + '?step=1&paused&t=0.4', wait_until='load')
    pg.wait_for_timeout(250)
    js = """(name) => {
      const g = document.querySelector('.group[data-group="' + name + '"]');
      const r = g.querySelector('rect'), hit = g.querySelector('.hit');
      return { h: +r.getAttribute('height'), y: +r.getAttribute('y'),
        expanded: hit.getAttribute('aria-expanded'),
        label: hit.getAttribute('aria-label'),
        countShown: getComputedStyle(g.querySelector('.gcount')).display !== 'none' };
    }"""
    state = lambda: pg.evaluate(js, 'proxies')
    before = state()
    ds = lambda: pg.evaluate("() => [...document.querySelectorAll('.edge path')].map(p => p.getAttribute('d'))")
    d_before = ds()
    assert before['expanded'] == 'true' and before['h'] > 100, before
    pg.click('.group[data-group="proxies"] .hit')
    pg.wait_for_timeout(120)
    after = state()
    js2 = """() => {
      const node = (id) => document.querySelector('.node[data-id="' + id + '"]').style.display;
      const edges = [...document.querySelectorAll('.edge')];
      return { p_mob: node('p_mob'), gw: node('gw'),
        hidden_pk: [...document.querySelectorAll('#L-packets .pk')].filter(k => k.style.display === 'none').length,
        pk_total: document.querySelectorAll('#L-packets .pk').length,
        hidden_edges: edges.filter(e => e.style.display === 'none').length };
    }"""
    hidden = pg.evaluate(js2)
    assert after['expanded'] == 'false' and after['label'] == 'Expand Service proxies boundary', after
    assert 20 <= after['h'] <= 30 and after['countShown'], after
    assert hidden['p_mob'] == 'none' and hidden['gw'] == '', hidden
    assert hidden['pk_total'] > 0, hidden
    # a wire from a folded card to the outside is not lost: it is redrawn and ends on the folded strip
    ends = pg.evaluate("""(name) => {
      const r = document.querySelector('.group[data-group="' + name + '"] rect'), x = +r.getAttribute('x'), y = +r.getAttribute('y'), w = +r.getAttribute('width'), h = +r.getAttribute('height');
      let n = 0;
      for (const e of document.querySelectorAll('.edge')) {
        if (e.style.display === 'none') continue;
        const p = e.querySelector('path'), L = p.getTotalLength();
        for (const q of [p.getPointAtLength(0), p.getPointAtLength(L)]) if (q.x >= x - 1 && q.x <= x + w + 1 && q.y >= y - 1 && q.y <= y + h + 1) n++;
      }
      return n; }""", 'proxies')
    assert ends > 0, ends
    assert pg.evaluate("() => document.querySelectorAll('.edge').length") - hidden['hidden_edges'] > 0
    pg.evaluate("() => window.__storyboard.toggleGroup('proxies')")
    pg.wait_for_timeout(120)
    again = { **state(), **pg.evaluate(js2) }
    assert again['expanded'] == 'true' and again['h'] > 100 and again['p_mob'] == '', again
    assert again['hidden_pk'] == 0 and again['hidden_edges'] == 0, again
    assert ds() == d_before  # unfolding puts every wire back exactly
    # a folded boundary keeps its fold across a step change, and arrows still change steps
    pg.evaluate("() => window.__storyboard.toggleGroup('proxies')")
    pg.keyboard.press('ArrowRight')
    pg.wait_for_timeout(150)
    assert pg.evaluate("() => window.__storyboard.step()") == 2
    assert pg.evaluate(js, 'proxies')['expanded'] == 'false'
    # the keyboard toggles a focused fold too
    pg.evaluate("() => window.__storyboard.go(0)")
    pg.evaluate("() => document.querySelector('.group[data-group=\\"agentlayer\\"] .hit').focus()")
    pg.keyboard.press('Enter')
    pg.wait_for_timeout(120)
    assert pg.evaluate("() => document.querySelector('.node[data-id=\\"agent\\"]').style.display") == 'none'
    b.close()
`;
const python = ['python3', 'python'].find((py) =>
  spawnSync(py, ['-c', 'import playwright'], { stdio: 'ignore' }).status === 0);
const pyFile = join(mkdtempSync(join(tmpdir(), 'asb-fold-')), 'fold.py');
writeFileSync(pyFile, PY);

test('a group title folds its boundary and the fold survives a step change', (t) => {
  if (!python) return t.skip('python deps missing');
  const r = spawnSync(python, [pyFile, build('04-smart-city-agent')], { encoding: 'utf8' });
  if (r.status === 3) return t.skip('no Chrome available');
  assert.equal(r.status, 0, `${r.error || ''} ${r.stderr}`);
});

test('a nested boundary folds with its parent: the parent members hold the kid cards (deployment)', (t) => {
  const html = readFileSync(build('14-deployment-regions'), 'utf8');
  const data = JSON.parse(/const DATA=(.*?);\r?\n/s.exec(html)[1]);
  const parents = data.groups.filter((g) => g.kids.length);
  assert.ok(parents.length, 'example 14 has nested groups');
  for (const g of parents) for (const id of g.kids) {
    const kid = data.groups.find((c) => c.id === id);
    assert.ok(kid.members.every((m) => g.members.includes(m)), `${g.id} members include every card of ${id}`);
  }
});
