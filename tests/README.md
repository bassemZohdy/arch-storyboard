# Tests and fixtures

Each fixture folder holds its spec, the built page, the verifier result and a screenshot of every step.

- `fixture-a/` — six-step "Adding autonomy to a smart city app": the evidence brief's structure and story with plain, generic names.
- `fixture-b/` — nine-node building-access story with a cycle, a layer-spanning group and mixed port sides; no lane hints.
- `fixture-a-changed/` — written by `change-test.py`: a spec-only change to fixture A (sixth service/proxy, seventh step), rebuilt and verified, with `step-7.png`.
- `*.test.mjs` — node tests; `examples.test.mjs` builds each folder in `../examples/`.

`index.html`, `verify.json` and the screenshots are generated; never edit them by hand.

Reproduce:
```bash
cd ..                       # skill root
npm install                 # once; elkjs is build-time only
node scripts/build.mjs tests/fixture-a/spec.json tests/fixture-a
node scripts/build.mjs tests/fixture-b/spec.json tests/fixture-b
python3 scripts/verify.py tests/fixture-a/spec.json tests/fixture-a --shots tests/fixture-a/screenshots
python3 scripts/verify.py tests/fixture-b/spec.json tests/fixture-b --shots tests/fixture-b/screenshots
python3 tests/change-test.py
node --test tests/*.test.mjs
```
Run the two `verify.py` commands sequentially; concurrent Chrome instances contend on macOS.
