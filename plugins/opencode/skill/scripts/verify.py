#!/usr/bin/env python3
"""Headless-browser verification (Chrome by default; Firefox or WebKit with --browser) ported from evidence/measure/measure.py.
Checks console/network (offline), pause freeze, controls and navigation a11y, picture mode and readability in
both modes, boundary folding, two-axis animation following (and manual-scroll respect), text size, scroll,
loop length, themes and determinism; optional per-step screenshots.
Usage: python3 scripts/verify.py SPEC OUT [--shots DIR] [--label NAME] [--no-determinism] [--browser chrome|firefox|webkit]
Exit code 1 when a hard gate fails or the browser cannot start; verify.json then lists the gates under "failed".
A page with stories (TASK-182.4) is judged story by story: every step of every story. verify.json then has "steps" (all steps)
and "stories": one entry per story, in spec order: {id, title, first (1-based global step), steps, durations (seconds per step),
controls_playing, pause, visible (each as on a page with steps), loop (report only, per story), links: {ok, problems}}. The links
gate (failed as "stories") holds when each step draws exactly the links the story uses, dims the cards it does not use, and the
menu, the step buttons and the list agree with DATA.stories. Pages with steps keep their fields as they were.
"""
import argparse, hashlib, io, json, os, re, shutil, subprocess, sys, tempfile, time
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw
import numpy as np
from playwright.sync_api import sync_playwright
from frame_checks import exports_check, fit_frames
from browser import BROWSERS, launch as launch_browser

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent

JS_TEXT = """()=>{
  let total=0, small=0, minpx=1e9, n=0;
  for(const el of document.querySelectorAll('body *')){
    let txt=''; for(const c of el.childNodes) if(c.nodeType===3) txt+=c.textContent;
    txt=txt.trim(); if(txt.length<3||['SCRIPT','STYLE','TITLE'].includes(el.tagName)) continue;
    let op=1,a=el,ok=true;
    while(a&&a!==document.documentElement){const cs=getComputedStyle(a);
      if(cs.display==='none'||cs.visibility==='hidden'){ok=false;break;} op*=parseFloat(cs.opacity); a=a.parentElement;}
    if(!ok||op<0.3) continue;
    const r=el.getBoundingClientRect(); if(r.width<1||r.height<1) continue;
    const cs=getComputedStyle(el); let fs=parseFloat(cs.fontSize), eff=fs;
    if(el instanceof SVGElement){try{const m=el.getScreenCTM(); if(m) eff=fs*Math.sqrt(m.a*m.a+m.b*m.b);}catch(e){}}
    else {let p=el; while(p&&p!==document.documentElement){const t=getComputedStyle(p).transform;
      if(t&&t!=='none'){eff*=Math.sqrt(t.split('(')[1].split(',')[0]);} p=p.parentElement;}}
    total+=txt.length; n++; if(eff<11.9) small+=txt.length; if(eff<minpx) minpx=eff;
  }
  return {chars:total, small:small, min_px:Math.round(minpx*10)/10, pct_under_12:Math.round(100*small/Math.max(1,total)*10)/10, elements:n};
}"""


def shot(pg):
    return Image.open(io.BytesIO(pg.screenshot())).convert('L')


def diff(a, b):
    return round(float((np.asarray(ImageChops.difference(a, b)) > 12).mean()), 5)


def playing(pg, yes):
    if pg.evaluate('window.__storyboard.playing()') != yes:
        pg.locator('#pp').click()
    pg.wait_for_timeout(120)


def controls(pg, N, first=0):
    """Moves through the N steps from global step `first` (0-based) and reports the controls, the step buttons and the list."""
    out = {}
    local = lambda: pg.evaluate('__storyboard.step()') - first  # the step within this story, from 1
    wait = lambda pred: await_step(pg, pred, first=first)
    if N == 1:
        out['movement'] = 'n/a (single step)'  # next/back/arrows cannot move; the jump loop below handles N == 1 too
    else:
        playing(pg, True)
        s0 = local()
        pg.locator('#next').click()
        s1 = wait(lambda s: s != s0)
        out['next'] = s1 == (s0 % N) + 1
        pg.locator('#back').click()
        s2 = wait(lambda s: s != s1)
        out['back'] = s2 == ((s1 - 2) % N) + 1
        s0 = local()
        pg.keyboard.press('ArrowRight')
        s3 = wait(lambda s: s != s0)
        out['arrow_next'] = s3 == (s0 % N) + 1
        for target in sorted({t for t in (2, N) if 1 < t <= N}):
            # The step buttons show the chosen story only (TASK-182.2): a step outside it is reached with go().
            if pg.locator('#dots button').count() == N: pg.locator('#dots button').nth(target - 1).click()
            else: pg.evaluate('(i) => __storyboard.go(i)', first + target - 1)
            out[f'jump{target}'] = wait(lambda s: s == target) == target
        out['while_playing'] = pg.evaluate('__storyboard.playing()')
    # Accessible navigation: a labelled step group of labelled buttons, exactly one marked current.
    out['nav'] = pg.evaluate("""() => { const n = document.getElementById('dots'), bs = [...n.children];
      return { label: n.getAttribute('aria-label'), labelled: bs.every((b) => (b.getAttribute('aria-label') || '').length > 3),
        current: bs.filter((b) => b.getAttribute('aria-current') === 'step').length }; }""")
    out['nav_ok'] = bool(out['nav']['label'] and out['nav']['labelled'] and out['nav']['current'] == 1)
    return out


def boundaries_check(pg):
    """Each foldable boundary collapses from its title row (cards and their wires hide, box shrinks to the title)
    and expands again; the fold is page state, so the shots and the export always see the expanded picture."""
    # Only boundaries that have appeared (a not-yet-visible group has data-state=off and pointer-events:none).
    groups = pg.locator('.group[data-state=on]').filter(has=pg.locator('.hit'))
    count = groups.count()
    shown = [i for i in range(count) if groups.nth(i).is_visible()]  # a boundary inside a closed one is hidden, and has no box to click
    if pg.locator('#loop').get_attribute('aria-pressed') == 'true':
        pg.locator('#loop').click()  # a wrap would go(0) and reset the fold-adjacent state mid-check
    out = {'groups': pg.locator('.group').count(), 'foldable': len(shown), 'folds': []}
    for index in shown[:3]:
        group = groups.nth(index)
        name = group.get_attribute('data-group')
        hit = group.locator('.hit')

        def state():
            return group.evaluate("""g => ({
                h: +g.querySelector('rect').getAttribute('height'), expanded: g.querySelector('.hit').getAttribute('aria-expanded'),
                hidden: [...document.querySelectorAll('.node')].filter(n => n.style.display === 'none').length,
                hiddenEdges: [...document.querySelectorAll('.edge')].filter(e => e.style.display === 'none').length
            })""")
        if group.locator('.lab').count():  # a closed box (TASK-177): it is a button over its whole area and never shrinks
            start_open = state()['expanded'] == 'true'
            if start_open:
                hit.click(); pg.wait_for_timeout(150)  # to closed, so the open and shut states are both measured
            hit.click(); pg.wait_for_timeout(150)
            opened = state()
            hit.click(); pg.wait_for_timeout(150)
            shut = state()
            if start_open:
                hit.click(); pg.wait_for_timeout(150)  # back to the state it started in
            out['folds'].append({'group': name, 'closed_box': True, 'expanded_px': opened['h'], 'folded_px': shut['h'],
                                 'expanded': opened['expanded'] == 'true', 'folded': shut['expanded'] == 'false',
                                 'cards_hidden': shut['hidden'] - opened['hidden'], 'edges_hidden': shut['hiddenEdges'] - opened['hiddenEdges']})
            continue
        was = state()
        hit.click()
        pg.wait_for_timeout(150)
        now = state()
        out['folds'].append({'group': name, 'expanded_px': was['h'], 'folded_px': now['h'],
                             'expanded': was['expanded'] == 'true', 'folded': now['expanded'] == 'false',
                             'cards_hidden': now['hidden'] - was['hidden'], 'edges_hidden': now['hiddenEdges'] - was['hiddenEdges']})
        hit.click()  # expand again for the checks that follow
        pg.wait_for_timeout(150)
    out['ok'] = all(f['folded'] and f['cards_hidden'] > 0 and (f['folded_px'] == f['expanded_px'] if f.get('closed_box') else f['folded_px'] < f['expanded_px']) for f in out['folds'])
    return out


def follow_check(pg, durs=()):
    """In natural mode the stage scrolls on both axes and the playing picture keeps the packet in view;
    a manual scroll wins for the rest of the step. A picture that fits in fit mode has nothing to follow."""
    out = {'scrollable_px': pg.evaluate("""() => { const s = document.getElementById('stage');
      return [s.scrollWidth - s.clientWidth, s.scrollHeight - s.clientHeight]; }""")}
    if out['scrollable_px'][0] < 80 and out['scrollable_px'][1] < 80:  # the follower scrolls only as far as the packet needs, so a small overflow cannot show it moving
        out['applies'] = False
        return out
    # A packet only travels to a card's edge: when every wire ends inside the first screen the follower has nothing to do,
    # however far a card's body reaches past it.
    out['wire_overflow_px'] = pg.evaluate("""() => { const s = document.getElementById('stage').getBoundingClientRect(); let x = 0, y = 0;
      for (const p of document.querySelectorAll('#L-edges path')) { const r = p.getBoundingClientRect(); x = Math.max(x, r.right - s.right); y = Math.max(y, r.bottom - s.bottom); }
      return [Math.round(x), Math.round(y)]; }""")
    if out['wire_overflow_px'][0] < 20 and out['wire_overflow_px'][1] < 20:
        out['applies'] = False
        return out
    out['applies'] = True
    if pg.locator('#loop').get_attribute('aria-pressed') == 'true':
        pg.locator('#loop').click()  # a wrap would go(0) mid-wait and re-arm the following, faking manual scrolls
    pg.evaluate('window.__storyboard.setRate(1)')  # loop_check may have left 8x: at 8x a step ends inside the wait below
    pg.evaluate("() => window.__storyboard.go(0)")  # start the step fresh: with loop off an arbitrary position may be past its last packet
    pg.evaluate("() => document.getElementById('stage').scrollTo(0, 0)")
    playing(pg, True)
    moved = None
    total = sum(durs)  # seconds at 1x: the far end may only appear in a late step
    for _ in range(min(120, max(40, int(total * 2) + 4))):  # up to the whole loop (capped at 60 s): a wide picture only needs scrolling when the packet nears its far end
        pg.wait_for_timeout(500)
        sc = pg.evaluate("() => [document.getElementById('stage').scrollLeft, document.getElementById('stage').scrollTop]")
        if sc[0] > 40 or sc[1] > 20:
            moved = sc
            break
    out['followed_to'] = moved
    out['follows'] = bool(moved)
    top = pg.evaluate("() => document.getElementById('stage').scrollTop")
    pg.mouse.move(640, 360)
    pg.mouse.wheel(0, 300)
    pg.wait_for_timeout(400)
    user = pg.evaluate("() => document.getElementById('stage').scrollTop")
    pg.wait_for_timeout(1500)
    after = pg.evaluate("() => document.getElementById('stage').scrollTop")
    out['manual_scroll_kept'] = [user, after]
    out['manual_respected'] = after == user
    playing(pg, True)
    return out


def mode_check(pg, initial):
    """Natural-size mode stays readable at 1280. The fit overview must too when the picture fits (scale >= 1);
    for a large picture the overview is a scaled map, so its smaller text is reported, not failed."""
    out = {'initial': initial}
    # The scale the build baked: a page with stories sizes its stage to the footer its stories can reach (TASK-182.6).
    baked = pg.evaluate('DATA.scale')
    out['baked_scale'] = round(baked, 2)
    for target in ('natural', 'fit'):
        if pg.evaluate('window.__storyboard.mode()') != target:
            pg.click('#fit')
            pg.wait_for_timeout(500)
        out['readable_' + target] = pg.evaluate(JS_TEXT)
    if pg.evaluate('window.__storyboard.mode()') != initial:
        pg.click('#fit')
        pg.wait_for_timeout(400)
    out['ok'] = out['readable_natural']['pct_under_12'] == 0 and \
        (baked >= 1 and out['readable_fit']['pct_under_12'] == 0 or baked < 1)
    return out


def await_step(pg, pred, timeout=3500, first=0):
    t = 0
    while t < timeout:
        pg.wait_for_timeout(120); t += 120
        s = pg.evaluate('__storyboard.step()') - first
        if pred(s):
            return s
    return pg.evaluate('__storyboard.step()') - first


def pause_check(pg):
    playing(pg, True)
    pg.locator('#pp').click()   # Pause must freeze motion, not only step advance
    pg.wait_for_timeout(250)
    pg.mouse.move(2, 2); pg.wait_for_timeout(650)
    a = shot(pg); pg.wait_for_timeout(2200); b = shot(pg)
    frozen_diff = diff(a, b)
    running = pg.evaluate('__storyboard.animations()')
    playing(pg, True)
    pg.mouse.move(2, 2); pg.wait_for_timeout(1300); c = shot(pg)
    return {'frozen': frozen_diff < .0005 and running == 0, 'paused_diff': frozen_diff,
            'running_while_paused': running, 'resume_diff': diff(b, c)}


def durations(pg, N, first=0):
    playing(pg, False)
    d = pg.evaluate("""([first, N])=>{const s=window.__storyboard,out=[];
      for(let i=0;i<N;i++){s.go(first+i);out.push(s.duration())} s.go(first); return out}""", [first, N])
    return [v / 1000 for v in d]


def loop_check(pg, N, durs, first=0):
    total = sum(durs)
    # Actual wrap observation at 8x, reported back as equivalent 1x seconds.
    pg.evaluate("""(first)=>{const s=window.__storyboard; s.play(); s.go(first); s.setRate(8);}""", first)
    t0 = time.time(); seen_n = False; obs = None
    while time.time() - t0 < min(40, total / 8 + 12):
        pg.wait_for_timeout(200)
        s = pg.evaluate('__storyboard.step()') - first
        if s == N:
            seen_n = True
        elif seen_n and s == 1:
            obs = (time.time() - t0) * 8
            break
    pg.evaluate('window.__storyboard.setRate(1)')  # do not leak the 8x rate into the checks that follow
    return {'sum_1x_s': round(total, 1), 'measured_8x_to_1x_s': round(obs, 1) if obs else None,
            'in_45_90': 45 <= total <= 90, 'per_step_s': [round(x, 1) for x in durs]}


def text_check(pg, N, first=0):
    pg.goto(f'{URL}?step={first + N}', wait_until='load')
    if pg.locator('#loop').get_attribute('aria-pressed') == 'true':
        pg.locator('#loop').click()
    pg.wait_for_timeout(11000)
    pg.mouse.move(2, 2)
    out = {'after_11s_step': pg.evaluate('__storyboard.step()'),
           'after_11s_playing': pg.evaluate('__storyboard.playing()')}
    out['at_1280'] = pg.evaluate(JS_TEXT)
    out['scroll_px_at_1280x720'] = max(0, pg.evaluate('document.documentElement.scrollHeight') - 720)
    pg.set_viewport_size({'width': 1920, 'height': 1080}); pg.wait_for_timeout(900)
    out['at_1920'] = pg.evaluate(JS_TEXT)
    pg.set_viewport_size({'width': 1280, 'height': 720}); pg.wait_for_timeout(500)
    return out


JS_VISIBLE = """() => {
  const bad = [], f = document.querySelector('footer').getBoundingClientRect();
  for (const sel of ['#captext', '#cap', '#adds', '#legend', '#cps', '#title']) {
    const e = document.querySelector(sel);
    if (!e || e.hidden || !e.getClientRects().length) continue;
    if (e.scrollHeight > e.clientHeight + 1 || (sel !== '#title' && e.scrollWidth > e.clientWidth + 1)) bad.push(sel);
  }
  const stage = document.getElementById('stage').getBoundingClientRect();
  return { clipped: bad, footer_bottom: Math.round(f.bottom), stage_h: Math.round(stage.height), inner_h: innerHeight };
}"""


def visible_check(pg, N, first=0):
    """Critical text stays visible at the supported widths: a caption (or any footer block) that needs more room than
    it has is clipped, and a long caption must not squeeze the picture to nothing. Every step, four viewports."""
    out = {'ok': True, 'problems': []}
    for w, h in ((1280, 720), (1400, 800), (1920, 1080), (390, 844)):
        pg.set_viewport_size({'width': w, 'height': h}); pg.wait_for_timeout(250)
        for i in range(N):
            pg.evaluate(f'window.__storyboard.go({first + i})'); pg.wait_for_timeout(60)
            r = pg.evaluate(JS_VISIBLE)
            if r['clipped']:
                out['problems'].append(f'{w}x{h} step {i + 1}: clipped {", ".join(r["clipped"])}')
            if w >= 900 and r['stage_h'] < 300:
                out['problems'].append(f'{w}x{h} step {i + 1}: the footer leaves the picture only {r["stage_h"]} px')
    pg.set_viewport_size({'width': 1280, 'height': 720}); pg.wait_for_timeout(250)
    out['ok'] = not out['problems']
    return out


def determinism(spec, html_path):
    original = hashlib.sha256(html_path.read_bytes()).hexdigest()
    hashes = []
    for _ in range(2):
        d = Path(tempfile.mkdtemp())
        r = subprocess.run(['node', str(HERE / 'build.mjs'), str(spec), str(d)], capture_output=True, text=True, encoding='utf8')
        hashes.append(hashlib.sha256((d / 'index.html').read_bytes()).hexdigest() if r.returncode == 0 else 'BUILD_FAILED')
        shutil.rmtree(d)
    return {'original': original[:12], 'rebuilds': [h[:12] for h in hashes], 'identical': all(h == original for h in hashes)}


def shrink(im, size=256):
    """A picture of at most `size` colours, for the screenshots (TASK-194).

    Pillow's median cut (quantize) merges a small mark into a colour of its neighbourhood: a red badge came out orange, a purple
    one grey. Here the most common colours are taken first, then the colour furthest from all taken so far, so white, the grey
    areas and small marks keep their colour. A picture with fewer colours than size comes back exactly.

    Args:
        im: a PIL image in any mode (converted to RGB first).
        size: the most colours the result may have.

    Returns:
        a P-mode PIL image with its palette.
    """
    px = np.asarray(im.convert('RGB')).astype(int)
    key, where, count = np.unique(px[..., 0] << 16 | px[..., 1] << 8 | px[..., 2], return_inverse=True, return_counts=True)
    c = np.stack([key >> 16, key >> 8 & 255, key & 255], 1)
    far = lambda k: ((c - c[k]) ** 2).sum(1)
    picks = list(np.argsort(-count, kind='stable')[:size // 2]); gap = np.min([far(k) for k in picks], axis=0)
    while len(picks) < size and gap.max() > 0:
        picks.append(gap.argmax()); gap = np.minimum(gap, far(picks[-1]))
    near = np.argmin([far(k) for k in picks], axis=0)  # reshape: return_inverse is flat in numpy 2.0.0 and shaped in later ones
    out = Image.frombytes('P', (px.shape[1], px.shape[0]), near[where].reshape(px.shape[:2]).astype('uint8').tobytes())
    out.putpalette(c[picks].astype('uint8').tobytes())
    return out


def contact_sheet(files, out):
    thumbs = []
    for f in files:
        im = Image.open(f).convert('RGB'); im.thumbnail((640, 360))
        thumbs.append(im.copy())
    cols = 2; rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * 640, rows * 360), '#0a0f1d')
    for i, im in enumerate(thumbs):
        sheet.paste(im, ((i % cols) * 640, (i // cols) * 360))
        ImageDraw.Draw(sheet).text(((i % cols) * 640 + 8, (i // cols) * 360 + 6), f'step {i+1}', fill='#e11d48')
    shrink(sheet).save(out, optimize=True)


def control_greys(pg):
    """Mean grey of each visible header control outside the step dots (the buttons and the speed select), by id."""
    ids = pg.evaluate("""() => [...document.querySelectorAll('header button, header select')]
      .filter((e) => e.id && !e.closest('#dots') && e.getClientRects().length).map((e) => e.id)""")
    return {i: round(float(np.asarray(Image.open(io.BytesIO(pg.locator('#' + i).screenshot())).convert('L')).mean()), 1) for i in ids}


def theme_check(pg):
    """Both themes apply from the URL, the button switches, light is visibly lighter than dark, and each header control
    is dark in dark and light in light (controls_off_theme names those that are not)."""
    out = {}
    for t in ('light', 'dark'):
        pg.goto(f'{URL}?step=1&paused&t=1&theme={t}', wait_until='load'); pg.wait_for_timeout(300)
        out[t] = {'applied': pg.evaluate('document.documentElement.dataset.theme') == t, 'mean_grey': round(float(np.asarray(shot(pg)).mean()), 1)}
        greys = control_greys(pg)
        out[t]['controls'] = greys
        out[t]['controls_off_theme'] = [i for i, g in greys.items() if (g < 128) != (t == 'dark')]
    pg.click('#theme'); pg.wait_for_timeout(200)
    out['toggle'] = pg.evaluate('document.documentElement.dataset.theme') == 'light'
    out['ok'] = bool(out['light']['applied'] and out['dark']['applied'] and out['toggle'] and out['light']['mean_grey'] > out['dark']['mean_grey'] + 60
                     and not out['light']['controls_off_theme'] and not out['dark']['controls_off_theme'])
    return out


def start(pw, name):
    """Starts the browser for a run; when it cannot start, prints one line to stderr and exits 1 (no traceback).

    Args:
        pw: the object yielded by sync_playwright().
        name: one of BROWSERS.

    Returns:
        the Playwright browser.
    """
    try:
        return launch_browser(pw, name)
    except Exception as e:  # Playwright raises when the engine is not installed or the Chrome given will not start
        first = (str(e).splitlines() or [type(e).__name__])[0]
        hint = '' if name == 'chrome' else f' (install it with: python -m playwright install {name})'
        print(f'verify: could not start {name}: {first}{hint}', file=sys.stderr)
        sys.exit(1)


JS_STORY_STEP = """(k) => {
  // The page draws each wire as a .edge in DATA.edges order (it keeps no id on the element), so the index names the wire.
  const els = [...document.querySelectorAll('.edge')];
  const drawn = els.length === DATA.edges.length ? DATA.edges.filter((ed, i) => els[i].dataset.state !== 'off').map((ed) => ed.id).sort() : ['wires do not match DATA.edges'];
  const want = DATA.edges.filter((e) => (e.in || []).includes(k)).map((e) => e.id).sort();
  const dimmed = new Set([...document.querySelectorAll('.node.dim')].map((e) => e.dataset.id));
  const away = DATA.nodes.filter((n) => !(n.in || []).includes(k)).map((n) => n.id);
  return { drawn, want, away_lit: away.filter((id) => !dimmed.has(id)) };
}"""
JS_STORY_MENU = """(st) => {
  const opts = [...document.querySelectorAll('#story option')], s = DATA.stories.find((x) => x.id === st.id);
  return { menu: JSON.stringify(opts.map((o) => o.value)) === JSON.stringify(DATA.stories.map((x) => x.id))
      && JSON.stringify(opts.map((o) => o.textContent)) === JSON.stringify(DATA.stories.map((x) => x.title)),
    selected: document.getElementById('story').value === st.id,
    steps: document.querySelectorAll('#dots button').length === s.count,
    list: document.querySelectorAll('#addlist li').length === s.count };
}"""


def stories_of(pg):
    """The stories of a page with stories (id, title, start, count), or None for a page with steps."""
    return pg.evaluate("() => window.__storyboard.stories ? window.__storyboard.stories() : null")


def links_check(pg, k, st):
    """In each step of story k, exactly the links of that story are drawn and every card it does not use is dimmed; the menu,
    the step buttons and the list agree with DATA.stories. Returns {ok, problems} (the first five problems)."""
    problems = []
    for i in range(st['start'], st['start'] + st['count']):
        pg.evaluate('(i) => window.__storyboard.go(i)', i)
        r = pg.evaluate(JS_STORY_STEP, k)
        at = f"step {i - st['start'] + 1}"
        if r['drawn'] != r['want']:
            problems.append(f"{at}: drawn links {r['drawn']}, the story uses {r['want']}")
        if r['away_lit']:
            problems.append(f"{at}: cards the story does not use are not dimmed: {r['away_lit']}")
    pg.evaluate('(i) => window.__storyboard.go(i)', st['start'])
    m = pg.evaluate(JS_STORY_MENU, st)
    problems += [f'{name} does not agree with DATA.stories' for name, ok in m.items() if not ok]
    return {'ok': not problems, 'problems': problems[:5]}


def story_run(pg, k, st):
    """One story: its steps are moved to, judged on the controls, the pause freeze, the loop, the visible text and the links."""
    first, count = st['start'], st['count']
    pg.evaluate('(i) => window.__storyboard.go(i)', first)
    d = durations(pg, count, first)
    entry = {'id': st['id'], 'title': st['title'], 'first': first + 1, 'steps': count, 'durations': d}
    entry['controls_playing'] = controls(pg, count, first)
    entry['pause'] = pause_check(pg)
    entry['loop'] = loop_check(pg, count, d, first)
    entry['visible'] = visible_check(pg, count, first)
    entry['links'] = links_check(pg, k, st)
    return entry


def verify(spec, outdir, shots=None, label='example', do_det=True, browser='chrome'):
    global URL
    spec, outdir = Path(spec).resolve(), Path(outdir).resolve()
    html_path = outdir / 'index.html'
    URL = html_path.as_uri()
    # Paths are written relative to the output folder: verify.json is committed and must not name a home directory.
    r = {'label': label, 'browser': browser, 'spec': os.path.relpath(spec, outdir).replace(os.sep, '/'), 'html_kb': round(html_path.stat().st_size / 1024, 1)}
    with sync_playwright() as pw:
        b = start(pw, browser)
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        errs, ext = [], []
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        pg.on('request', lambda q: ext.append(q.url) if not q.url.startswith(('file:', 'data:', 'blob:')) else None)
        pg.goto(URL + '?step=1', wait_until='load'); pg.wait_for_timeout(700)
        N = pg.evaluate('__storyboard.total()')
        r['steps'] = N
        initial_mode = pg.evaluate('window.__storyboard.mode()')
        r['console_errors'] = errs[:3]; r['external_requests'] = ext[:3]
        stories = stories_of(pg)
        if stories is None:
            r['controls_playing'] = controls(pg, N)
            r['pause'] = pause_check(pg)
            r['durations'] = durations(pg, N)
            r['loop'] = loop_check(pg, N, r['durations'])
            flat = r['durations']
        else:
            r['stories'] = [story_run(pg, k, st) for k, st in enumerate(stories)]
            flat = [x for entry in r['stories'] for x in entry['durations']]
        r['boundaries'] = boundaries_check(pg)
        r['follow'] = follow_check(pg, flat)
        first = stories[0] if stories else None
        r['text'] = text_check(pg, first['count'], first['start']) if stories else text_check(pg, N)
        if stories is None:
            r['visible'] = visible_check(pg, N)
        r['exports'] = exports_check(b, spec, html_path, [st['id'] for st in stories or []])
        gif = b.new_page(viewport={'width': 1280, 'height': 720})
        r['exports']['gif_frames'] = fit_frames(gif, URL, list(range(N))); gif.close()
        r['exports']['ok'] = r['exports']['ok'] and not r['exports']['gif_frames']
        r['mode'] = mode_check(pg, initial_mode)
        r['themes'] = theme_check(pg)
        r['console_errors_end'] = errs[:3]; r['external_requests_end'] = ext[:3]
        r['offline_ok'] = not errs and not ext
        b.close()
    if shots:
        shots = Path(shots).resolve(); shots.mkdir(parents=True, exist_ok=True)
        files = []
        with sync_playwright() as pw:
            b = start(pw, browser)
            pg = b.new_page(viewport={'width': 1280, 'height': 720})
            # The steps of the page, or each story's steps named with the story's id (step-N.png becomes <id>-step-N.png).
            groups = [('', 0, r['durations'])] if stories is None else [(st['id'] + '-', st['start'], e['durations']) for st, e in zip(stories, r['stories'])]
            for theme, folder in (('light', shots), ('dark', shots / 'dark')):
                folder.mkdir(exist_ok=True)
                for tag, first, durs in groups:
                    files = []
                    for i, d in enumerate(durs):
                        t = min(4.0, max(0.8, d * .45))
                        pg.goto(f'{URL}?step={first + i + 1}&paused&t={t:.2f}&theme={theme}&fit', wait_until='load'); pg.wait_for_timeout(350)
                        f = folder / f'{tag}step-{i+1}.png'; pg.screenshot(path=str(f)); files.append(f)
                        shrink(Image.open(f)).save(f, optimize=True)  # flat colours: about a third of the size
                    contact_sheet(files, folder / f'{tag}contact.png')
            b.close()
        r['shots'] = os.path.relpath(shots, outdir).replace(os.sep, '/')
    if do_det:
        r['determinism'] = determinism(spec, html_path)
    r['failed'] = failed_checks(r)
    r['ok'] = not r['failed']
    prior = outdir / 'verify.json'  # build.mjs writes the layout counts here; keep them
    if prior.exists():
        lay = json.loads(prior.read_text(encoding='utf8')).get('layout')
        if lay: r['layout'] = lay
    prior.write_text(json.dumps(r, indent=2), encoding='utf8')
    return r


def failed_checks(r):
    """Names of the hard gates this run failed. The loop length and the text size at 1920 are targets for the
    worked examples and stay report-only: a short story or a deliberately large picture is not a broken page.
    With stories the story gates (pause, controls, visible, and links as "stories") hold for every story."""
    parts = r['stories'] if 'stories' in r else [r]
    gates = {
        'offline': r['offline_ok'],
        'pause': all(p['pause']['frozen'] for p in parts),
        'controls': all(all(v for k, v in p['controls_playing'].items() if isinstance(v, bool)) for p in parts),
        'boundaries': r['boundaries'].get('ok', True) if r['boundaries'].get('foldable') else True,
        'follow': (r['follow'].get('follows', False) and r['follow'].get('manual_respected', False)) if r['follow']['applies'] else True,
        'mode': r['mode']['ok'],
        'themes': r['themes']['ok'],
        'visible': all(p['visible']['ok'] for p in parts),
        'exports': r['exports']['ok'],
        'determinism': r['determinism']['identical'] if 'determinism' in r else True,
    }
    if 'stories' in r:
        gates['stories'] = all(p['links']['ok'] for p in parts)
    return [name for name, passed in gates.items() if not passed]


if __name__ == '__main__':
    a = argparse.ArgumentParser()
    a.add_argument('spec', help='a spec.json, an architecture.json or a timeline.json'); a.add_argument('out')
    a.add_argument('--shots'); a.add_argument('--label', default='example')
    a.add_argument('--no-determinism', action='store_true')
    a.add_argument('--browser', choices=BROWSERS, default='chrome', help='engine to run the gates in (default: chrome)')
    x = a.parse_args()
    result = verify(x.spec, x.out, x.shots, x.label, not x.no_determinism, x.browser)
    print(json.dumps(result, indent=2))
    if result['failed']:
        print('verify: failed ' + ', '.join(result['failed']), file=sys.stderr)
        sys.exit(1)
