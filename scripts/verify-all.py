#!/usr/bin/env python3
"""Run scripts/verify.py over every example folder and print one summary line each.
Names the folders to skip as arguments. Needs what verify.py needs: Python Playwright, Pillow,
NumPy and Chrome (CHROME_PATH overrides the browser it finds). Exit code 1 when any example fails."""
import json, subprocess, sys, time
from pathlib import Path

root = Path(__file__).resolve().parent.parent
skip = set(sys.argv[1:])
bad = 0
print = __import__('functools').partial(print, flush=True)  # one line per example as it finishes, also through a pipe
for d in sorted((root / 'examples').iterdir()):
    if not d.is_dir() or d.name in skip:
        continue
    t0 = time.time()
    r = subprocess.run([sys.executable, str(root / 'scripts/verify.py'), str(d / 'spec.json'), str(d)],
                       capture_output=True, text=True, encoding='utf8', errors='replace')  # verify.py finds the browser itself (CHROME_PATH overrides)
    vj = d / 'verify.json'
    v = json.loads(vj.read_text(encoding='utf8')) if vj.exists() else {}
    if r.returncode != 0:
        bad += 1
        if v.get('failed'):  # the page was measured and a gate failed
            print(d.name.ljust(28), 'FAILED', ', '.join(v['failed']))
        else:  # verify.py itself could not run (no browser, no page, a crash)
            print(d.name.ljust(28), 'VERIFY ERROR', ((r.stderr or r.stdout).strip().splitlines() or ['no output'])[-1][:140])
        continue
    b = v['boundaries']
    if 'stories' in v:  # a page with stories: one entry per story, judged by its links and its navigation
        nav = all(s['controls_playing']['nav_ok'] for s in v['stories'])
        links = all(s['links']['ok'] for s in v['stories'])
        steps = f"stories {len(v['stories'])} ({v['steps']} steps) | links {'ok' if links else 'FAIL'} | nav {nav}"
    else:
        steps = f"nav {v['controls_playing']['nav_ok']} {v['controls_playing'].get('arrow_next', 'n/a')}"
    print(d.name.ljust(28),
          'mode', v['mode']['ok'],
          '| boundaries', ('ok' if b['ok'] else 'FAIL') if b['foldable'] else 'n/a',
          '| follow', v['follow']['applies'], v['follow'].get('follows', '-') if v['follow']['applies'] else '-',
          '|', steps,
          '| offline', v['offline_ok'],
          '| %.0fs' % (time.time() - t0))
sys.exit(1 if bad else 0)
