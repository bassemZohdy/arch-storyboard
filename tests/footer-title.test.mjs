// FIX-019 / FIX-026: the footer shows every checklist row; a tight group bottom padding cannot hide a group title.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData, renderStep } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = (name) => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
const build = (s) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-fix-'));
  const input = join(dir, 'spec.json');
  writeFileSync(input, JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), input, dir]);
  const file = join(dir, 'index.html');
  return { file, html: readFileSync(file, 'utf8') };
};

// Measure the real page with the same text-size gate scripts/verify.py uses. Exit 3 means no Chrome.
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
    pg.goto(Path(path).resolve().as_uri() + '?step=7&paused&t=1', wait_until='load')
    pg.wait_for_timeout(250)
    js = """()=>{
      const f=document.querySelector('footer'), l=document.querySelector('#addlist'), fr=f.getBoundingClientRect();
      const items=[...l.children].map(li=>{const r=li.getBoundingClientRect();
        return {text:li.textContent.trim(), visible:r.top>=fr.top-0.5 && r.bottom<=fr.bottom+0.5};});
      let total=0, small=0, minpx=1e9;
      for(const el of document.querySelectorAll('body *')){
        let txt=''; for(const c of el.childNodes) if(c.nodeType===3) txt+=c.textContent;
        txt=txt.trim(); if(txt.length<3||['SCRIPT','STYLE','TITLE'].includes(el.tagName)) continue;
        let op=1,a=el,ok=true;
        while(a&&a!==document.documentElement){const cs=getComputedStyle(a);
          if(cs.display==='none'||cs.visibility==='hidden'){ok=false;break;} op*=parseFloat(cs.opacity); a=a.parentElement;}
        if(!ok||op<0.3) continue;
        const r=el.getBoundingClientRect(); if(r.width<1||r.height<1) continue;
        let eff=parseFloat(getComputedStyle(el).fontSize);
        if(el instanceof SVGElement){const m=el.getScreenCTM(); if(m) eff*=Math.sqrt(m.a*m.a+m.b*m.b);}
        total+=txt.length; if(eff<11.9) small+=txt.length; if(eff<minpx) minpx=eff;
      }
      const groups=[...document.querySelectorAll('.group')].map(g=>{
        const t=g.querySelector('text').getBoundingClientRect(), gr=g.querySelector('rect').getBoundingClientRect();
        return {group:g.dataset.group, overlap:[...document.querySelectorAll('.node')]
          .filter(n=>{const r=n.querySelector('.card').getBoundingClientRect();
            return r.left<t.right && t.left<r.right && r.top<t.bottom && t.top<r.bottom;}).map(n=>n.dataset.id),
          inside:t.top>=gr.top-0.5 && t.bottom<=gr.bottom+0.5};
      });
      return {footer_h:fr.height, items, groups, min_px:Math.round(minpx*10)/10,
        pct_under_12:Math.round(100*small/Math.max(1,total)*10)/10,
        scroll:Math.max(0,document.documentElement.scrollHeight-720)};
    }"""
    print(json.dumps(pg.evaluate(js)))
    b.close()
`;
const python = ['python3', 'python'].find((py) =>
  spawnSync(py, ['-c', 'import PIL, numpy, playwright'], { stdio: 'ignore' }).status === 0);
const pyFile = join(mkdtempSync(join(tmpdir(), 'asb-measure-')), 'measure.py');
writeFileSync(pyFile, PY);
const measure = (t, file) => {
  if (!python) return t.skip('python deps missing');
  const r = spawnSync(python, [pyFile, file], { encoding: 'utf8' });
  if (r.status === 3) return t.skip('no Chrome available');
  assert.equal(r.status, 0, `${r.error || ''} ${r.stderr}`);
  return JSON.parse(r.stdout);
};

test('FIX-019: all four checklist rows are visible without shrinking 12 px text or scrolling', (t) => {
  const s = spec('04-smart-city-agent');
  assert.ok(s.checklist.length >= 4);
  const { file, html } = build(s);
  assert.match(html, /footer\{height:auto;min-height:88px;flex:0 0 auto/, 'the footer must grow with its content');
  assert.equal(bakedData(html).checklist.length, s.checklist.length);
  const m = measure(t, file);
  if (!m) return; // skipped: no Python or no Chrome (Node 20 fails a skipped test that then throws)
  assert.equal(m.items.length, s.checklist.length);
  assert.ok(m.items.every((i) => i.visible), JSON.stringify(m.items));
  assert.equal(m.pct_under_12, 0, '12 px text gate');
  assert.equal(m.scroll, 0, 'no scroll at 1280x720');
});

test('FIX-026: a 12 px group bottom padding keeps the title below the last card', (t) => {
  const s = spec('04-smart-city-agent');
  for (const g of s.groups) if (['proxies', 'services'].includes(g.id)) g.padBottom = 12;
  const { file, html } = build(s);
  const data = bakedData(html);
  const groups = data.groups.filter((g) => ['proxies', 'services'].includes(g.id));
  assert.equal(groups.length, 2);
  for (const g of groups) {
    const last = Math.max(...data.nodes.filter((n) => n.group === g.id).map((n) => n.y + n.h));
    assert.ok(g.titleY >= last + 14, `${g.id}: title ${g.titleY} still sits on the last card (bottom ${last})`);
    assert.ok(g.y + g.h >= g.titleY + 5, `${g.id}: the box does not hold the title`);
  }
  const svg = renderStep(data, 1);
  for (const g of groups) {
    const found = svg.match(new RegExp(`<g class="group" data-group="${g.id}"[^>]*>[\\s\\S]*?<text[^>]* y="([\\d.]+)"`));
    assert.ok(found, `${g.id}: no group title in the exported SVG`);
    assert.equal(Number(found[1]), g.titleY, `${g.id}: SVG title does not use the baked titleY`);
  }
  const m = measure(t, file);
  if (!m) return; // skipped: no Python or no Chrome (Node 20 fails a skipped test that then throws)
  for (const g of m.groups) assert.deepEqual(g.overlap, [], `${g.group} title is covered by a card`);
  assert.ok(m.groups.every((g) => g.inside), 'title must stay inside its group box');
});

// The page title is the spec's, escaped (a title with "$&" or a closing tag stays text). The scrubber row and the checkpoint
// list are silent for screen readers: their clock changes every frame, and only the caption and outline are announced.
test('the page title is the spec title, escaped, and the scrubber and checkpoints are not announced', () => {
  const s = spec('05-refund-process-flow'); s.title = 'Refunds $& </title><script>alert(1)</script>';
  const { html } = build(s);
  assert.match(html, /<title>Refunds \$&amp; &lt;\/title&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;<\/title>/);
  assert.equal(html.match(/<\/title>/g).length, 1, 'the title element closes once');
  assert.match(html, /<section id="cap" aria-live="polite">/, 'the caption is still announced');
  assert.match(html, /<div id="scrub" aria-live="off">/, 'the scrubber row, with the clock, is silent');
  assert.match(html, /<ol id="cps" aria-live="off"/, 'the checkpoints are silent');
});
