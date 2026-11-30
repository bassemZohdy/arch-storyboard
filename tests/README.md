# Tests and fixtures

- `fixture-a/spec.json` — six-step "Adding autonomy to a smart city app": the evidence brief's structure and story with plain, generic names.
- `fixture-b/spec.json` — nine-node building-access story with a cycle, a layer-spanning group and mixed port sides; no lane hints.
- `change-test.py` — spec-only change to fixture A (sixth service/proxy, seventh step), rebuild and verify; writes `out/a-changed/`.
- `out/{a,b,a-changed}/index.html` — generated artifacts; never hand-edited.
- `out/{a,b,a-changed}/verify.json` — headless-Chrome verification results.
- `screenshots/{a,b}/step-N.png` + `contact.png` — every step of both fixtures, plus `screenshots/a-changed-step7.png`.

The smaller worked examples are in `../examples/`; `examples.test.mjs` builds each of them.

Reproduce:
```bash
cd ..                       # skill root
npm install                 # once; elkjs is build-time only
node scripts/build.mjs tests/fixture-a/spec.json tests/out/a
node scripts/build.mjs tests/fixture-b/spec.json tests/out/b
python3 scripts/verify.py tests/fixture-a/spec.json tests/out/a --shots tests/screenshots/a
python3 scripts/verify.py tests/fixture-b/spec.json tests/out/b --shots tests/screenshots/b
python3 tests/change-test.py
```
Run the two `verify.py` commands sequentially; concurrent Chrome instances contend on macOS.
