#!/usr/bin/env python3
"""Run scripts/verify.py over every example folder and print one summary line each.
Names the folders to skip as arguments. Needs what verify.py needs: Python Playwright, Pillow,
NumPy and Chrome (CHROME_PATH overrides the default path)."""
import json, os, subprocess, sys, time
from pathlib import Path

root = Path(__file__).resolve().parent.parent
skip = set(sys.argv[1:])
for d in sorted((root / 'examples').iterdir()):
    if not d.is_dir() or d.name in skip:
        continue
    t0 = time.time()
    r = subprocess.run([sys.executable, str(root / 'scripts/verify.py'), str(d / 'spec.json'), str(d)],
                       capture_output=True, text=True,
                       env={**os.environ, 'CHROME_PATH': os.environ.get('CHROME_PATH', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')})
    if r.returncode != 0:
        print(d.name.ljust(28), 'VERIFY FAILED', (r.stderr or r.stdout).strip().splitlines()[-1][:140])
        continue
    v = json.loads((d / 'verify.json').read_text())
    b = v['boundaries']
    print(d.name.ljust(28),
          'mode', v['mode']['ok'],
          '| boundaries', ('ok' if b['ok'] else 'FAIL') if b['foldable'] else 'n/a',
          '| follow', v['follow']['applies'], v['follow'].get('follows', '-') if v['follow']['applies'] else '-',
          '| nav', v['controls_playing']['nav_ok'], v['controls_playing']['arrow_next'],
          '| offline', v['offline_ok'],
          '| %.0fs' % (time.time() - t0))
