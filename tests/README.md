# Tests

The test inputs are the thirteen worked examples in `../examples/`; this folder holds only test code and one generated output folder.

- `*.test.mjs` — node tests for the validator, builder, CLI, export, packaging and docs. `examples.test.mjs` builds every example.
- `change-test.py` — spec-only change to `04-smart-city-agent` (sixth service/proxy, seventh step), rebuilt and verified.
- `change-test-output/` — what `change-test.py` wrote: the changed spec, its page, the verifier result and `step-7.png`. Generated; never edit by hand.

Run:
```bash
cd ..                       # skill root
npm install                 # once; elkjs is build-time only
node --test tests/*.test.mjs
python3 tests/change-test.py   # needs Python 3 with Pillow, numpy, playwright, and Chrome
```

To rebuild and re-verify an example (run verifications one after another; concurrent Chrome instances contend on macOS):
```bash
node scripts/build.mjs examples/01-monolith-to-services/spec.json examples/01-monolith-to-services
python3 scripts/verify.py examples/01-monolith-to-services/spec.json examples/01-monolith-to-services --shots examples/01-monolith-to-services/screenshots
```
