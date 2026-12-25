#!/bin/sh
# Writes examples/NN-name/animation.gif for every example (4 at a time). Usage: sh scripts/gifs-all.sh
# An example with a story called provider-down shows that one: it has the FAILED badge. The others show their first story or their steps.
ls -d examples/*/ | xargs -P4 -I{} sh -c 's=; grep -q "\"id\": *\"provider-down\"" {}spec.json && s="--story provider-down"; python3 scripts/gif.py {}index.html {}animation.gif --fps 3 --width 800 $s >/dev/null || echo "FAILED {}"'
