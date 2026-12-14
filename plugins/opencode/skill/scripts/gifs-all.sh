#!/bin/sh
# Writes examples/NN-name/animation.gif for every example (4 at a time). Usage: sh scripts/gifs-all.sh
ls -d examples/*/ | xargs -P4 -I{} sh -c 'python3 scripts/gif.py {}index.html {}animation.gif --fps 3 --width 800 >/dev/null || echo "FAILED {}"'
