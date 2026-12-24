"""Checks on exported frames, shared by verify.py and gif.py: the text a reader needs stays inside the frame, and a
boundary box holds what belongs to it and nothing else. A frame is what the export hands over: a step SVG (the PNG is the
same SVG drawn at its own size), the document still, the animated SVG, or one GIF frame (the page in fit mode)."""
import json, shutil, subprocess, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent

# An exported SVG opened at its own width and height, as export_png.py draws it. Group-local coordinates mean nothing
# here, so every text, card and boundary is measured on screen and compared with the frame.
JS_SVG_FRAME = """(groups) => {
  const W = innerWidth, H = innerHeight, bad = [], box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const out = (r, tol) => r.l < -tol || r.t < -tol || r.r > W + tol || r.b > H + tol;
  const say = (e) => (e.textContent || '').trim().slice(0, 40);
  let texts = 0;
  for (const t of document.querySelectorAll('text')) { const r = box(t); if (!r.w) continue; texts++; if (out(r, 1)) bad.push('text outside the frame: ' + say(t)); }
  const rect = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = box(e.querySelector('rect,path,polygon,ellipse,circle') || e); return r.w ? r : null; };
  const node = (id) => rect('[data-id="' + id + '"]:not([data-kind])'), group = (id) => rect('[data-group="' + id + '"]');
  const holds = (o, i) => i.l >= o.l - 1 && i.t >= o.t - 1 && i.r <= o.r + 1 && i.b <= o.b + 1;
  const meets = (a, b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
  for (const e of document.querySelectorAll('[data-group]')) { const r = rect('[data-group="' + e.dataset.group + '"]'); if (r && out(r, 1)) bad.push('boundary cut by the frame: ' + e.dataset.group); }
  for (const g of groups) {
    const o = group(g.id); if (!o) continue;
    for (const k of g.kids) { const r = group(k); if (r && !holds(o, r)) bad.push('boundary ' + g.id + ' does not enclose boundary ' + k); }
    for (const m of g.members) { const r = node(m); if (r && !holds(o, r)) bad.push('boundary ' + g.id + ' does not enclose card ' + m); }
    for (const x of g.outside) { const r = node(x); if (r && meets(o, r)) bad.push('boundary ' + g.id + ' covers outside card ' + x); }
  }
  return { texts, problems: bad };
}"""

# One GIF frame: the page in fit mode at the size gif.py captures. The caption must not be clipped and every card and
# boundary must be inside the stage, or the recording shows a cut picture.
JS_FIT_FRAME = """() => {
  const bad = [], s = document.getElementById('stage').getBoundingClientRect(), cam = window.__storyboard.camera?.() || null;
  // A zoomed step frames what its camera points at: the rest of the picture lies outside the view and is not required on screen.
  const inView = (d) => !cam || !d || (d.x >= cam[0] && d.x + d.w <= cam[0] + cam[2] && d.y >= cam[1] && d.y + d.h <= cam[1] + cam[3]);
  for (const sel of ['#captext', '#cap', '#adds', '#legend', '#cps', '#title']) {
    const e = document.querySelector(sel);
    if (!e || e.hidden || !e.getClientRects().length) continue;
    if (e.scrollHeight > e.clientHeight + 1 || (sel !== '#title' && e.scrollWidth > e.clientWidth + 1)) bad.push('clipped ' + sel);
  }
  for (const e of document.querySelectorAll('.node,.group')) {
    const r = e.getBoundingClientRect(); if (!r.width || getComputedStyle(e).display === 'none') continue;
    if (!inView(e.dataset.id ? DATA.nodes.find((n) => n.id === e.dataset.id) : DATA.groups.find((g) => g.id === e.dataset.group))) continue;
    if (r.left < s.left - 1 || r.top < s.top - 1 || r.right > s.right + 1 || r.bottom > s.bottom + 1) bad.push('outside the stage: ' + (e.dataset.id || e.dataset.group));
  }
  return bad;
}"""


def groups_of(html_path):
    """Boundary membership from the built page: each boundary's child boundaries, its cards and the cards outside it."""
    code = ("import('" + (HERE / 'export.mjs').as_uri() + "').then(m=>{const d=m.bakedData(require('fs').readFileSync(process.argv[1],'utf8'));"
            "const ids=d.nodes.map(n=>n.id);console.log(JSON.stringify((d.groups||[]).map(g=>({id:g.id,kids:g.kids||[],members:g.members||[],"
            "outside:ids.filter(i=>!(g.members||[]).includes(i))}))))})")
    r = subprocess.run(['node', '-e', code, str(html_path)], capture_output=True, text=True, encoding='utf8')
    return json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else []


def svg_frame(browser, svg, groups):
    """Open one exported SVG the way export_png.py does and return its problems."""
    import re
    head = Path(svg).read_text(encoding='utf8')[:400]
    w, h = (int(float(re.search(rf'{k}="([\d.]+)"', head).group(1))) for k in ('width', 'height'))
    pg = browser.new_page(viewport={'width': w, 'height': h})
    try:
        pg.goto(Path(svg).resolve().as_uri())
        r = pg.evaluate(JS_SVG_FRAME, groups)
    finally:
        pg.close()
    return r


def exports_check(browser, spec, html_path, stories=()):
    """Run the real exports of this spec and check every frame they write: the per-step SVGs (what --png draws, one folder per
    story when the spec has stories) and the document profile's still and animated SVG, once for each story (TASK-182.4).
    A problem names its frame by the export run and folder, e.g. `steps/hard/step-1.svg: text outside the frame: ...`."""
    out = {'ok': True, 'frames': 0, 'problems': []}
    groups = groups_of(html_path)
    tmp = Path(tempfile.mkdtemp())
    runs = [([], 'steps')] + ([(['--profile', 'document', '--animated', '--story', sid], f'doc-{sid}') for sid in stories]
                              if stories else [(['--profile', 'document', '--animated'], 'doc')])
    try:
        for args, sub in runs:
            r = subprocess.run(['node', str(HERE / 'export.mjs'), str(spec), str(tmp / sub), *args], capture_output=True, text=True, encoding='utf8')
            if r.returncode != 0:
                out['problems'].append(f'export {" ".join(args) or "(steps)"} failed: {(r.stderr or r.stdout).strip()[:160]}')
                continue
            for svg in sorted((tmp / sub).rglob('*.svg')):
                f = svg_frame(browser, svg, groups)
                out['frames'] += 1
                name = svg.relative_to(tmp).as_posix()
                if not f['texts']:
                    out['problems'].append(f'{name}: no text drawn')
                out['problems'] += [f'{name}: {p}' for p in f['problems'][:5]]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    out['ok'] = not out['problems']
    return out


def fit_frames(pg, url, steps, theme='light'):
    """Problems in the frames a GIF is cut from: the given steps (0-based indexes) of the page in fit mode at the current viewport."""
    bad = []
    for i in steps:
        pg.goto(f'{url}?step={i + 1}&paused&t=1&theme={theme}&fit'); pg.wait_for_timeout(120)  # t=1 s: a zoom (0.9 s) has finished
        bad += [f'step {i + 1}: {p}' for p in pg.evaluate(JS_FIT_FRAME)]
    return bad
