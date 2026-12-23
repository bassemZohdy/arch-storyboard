# Handoff

Where the project stands and what you need to know to pick it up. Finished work is recorded in `CHANGELOG.md`, by release and task id; open tasks are in `TODO.md`; this file holds the current state and the working rules.

## State (2026-12-22)

- 1.4.1 is released: tag `v1.4.1`, `arch-storyboard@1.4.1` and `opencode-arch-storyboard@1.4.1` on npm, GitHub release with notes from the changelog. `main` is ahead of that tag by the unreleased work below.
- `[Unreleased]` in `CHANGELOG.md` holds the Windows fixes (TASK-160) and the fixes of the second audit (TASK-163 to TASK-170), one of them a security fix (TASK-164), the warning about unknown spec fields (TASK-172), Node 22 as the minimum (TASK-173, not yet in the plugin's own text), and `verify` in Firefox and WebKit with the selector fix it led to (TASK-175). The reference docs update (TASK-171) is the only part that changes `directory/claude/arch-storyboard`; it was merged on 2026-12-22 while the appeal below was open, by the owner's decision, and it describes two warnings (an unknown field, a part that starts after the last step) that the pinned 1.4.1 does not give. The release comes later: progress on the work goes first.
- Local skill install is a symlink to this workspace (`~/.agents/skills/arch-storyboard`), so it serves the working tree.

## Claude plugin directory

- The listing reads `directory/claude/arch-storyboard` on the default branch (developer portal, the plugin's Settings tab). Every push to `main` is scanned within minutes as a new version, whether or not it touches that folder: `d9dbb9b` (2026-12-21) left it unchanged and was scanned and refused like the versions before it.
- Live: 1.3.1 (commit `eb9e8cd`). Every later version (1.4.0 three times, 1.4.1) passed validation and the security scan and was then refused by the automated policy review with one blocking finding, "Needs a person's approval". The first refused commit differs from the live one only in the version number, so this is the review of what the plugin does (it has Claude fetch and run the npm package), not a defect in the files.
- The refusal of v1.4.1 is under appeal: case CASE-2A7A520E, sent 2026-12-20 from the plugin's Review tab (TASK-162); replies show on the case page. There is one appeal per decision, and a new version closes an open appeal unless it is refused for the same reason: that push and the next three (`8ac02a1`, `9622cdd`, `e3238e9`) left the appeal open (checked 2026-12-22), but four earlier appeals for this plugin ended as "No longer needed" (the one read, CASE-859563F4, was closed automatically because a newer version arrived), so keep pushes to `main` few, and do not change the directory folder or release, while an appeal is open.
- Do not reword the skill to get a version past the check. The appeal says plainly what runs: the author's own package, pinned to the manifest version, published from this repository with npm provenance, fetched only after the user agrees.
- Shipping the builder inside the plugin is not an option: `elkjs` alone is 1.6 MB minified, and the directory holds any non-image file over 256 KiB and any code it cannot read.
- The directory stops validating a repository whose `.gitattributes` rewrites file contents, so this repository has none (see Gotchas, line endings).

## Open

The open tasks are in [`TODO.md`](TODO.md). TASK-162 (the directory appeal) holds the next release, the rest of TASK-173 and TASK-176.

## Working rules

- Fix shared code (`scripts/`, `references/`, `assets/`, `SKILL.md`), never generated HTML. After any such edit run `node scripts/package-plugins.mjs` and commit the regenerated `plugins/opencode/skill/` and `skills/arch-storyboard/` copies; CI and `tests/plugin-folder.test.mjs` fail on drift.
- After a runtime, style or template change, rebuild every example (`node scripts/rebuild-examples.mjs`, which exits 1 if any build fails) and re-verify (`python3 scripts/verify-all.py`). `verify.py` checks the page already in the output folder, so an un-rebuilt page is verified stale.
- Spec text is data: anything from a spec that reaches the page goes through `textContent`, `setAttribute` or the escaped `DATA` block, and anything that reaches the stylesheet is validated as `#rrggbb`.
- A new validator rule fails with `Invalid spec at <path>: <problem>. Fix: <fix>`; a raw `TypeError` on a malformed spec is a bug.
- A new spec field goes into `assets/spec.schema.json` too: `validate` warns about any field the schema does not name.
- What a folded or closed boundary hides, and where its wires and labels go, lives in `scripts/closed.mjs` only: the page, the step SVGs, the animated SVG and `scripts/timing.mjs` all read it.
- A step can start while the story is paused (reduced motion always does). Anything a step opens with must then show at once: `go()` drops the opening fades (`openers`) and puts the camera at its target. An explicit `t` in the URL still shows the exact frame, which `gif.py` and `verify.py` rely on.

## Running everything

```bash
npm ci
python3 -m venv .venv && .venv/bin/pip install playwright pillow numpy   # .venv is git-ignored
PATH="$PWD/.venv/bin:$PATH" CHROME_PATH=/path/to/chrome npm test
PATH="$PWD/.venv/bin:$PATH" CHROME_PATH=/path/to/chrome python3 scripts/verify-all.py
```

- Without Python, Playwright and a browser the browser tests skip themselves; CI's `test` jobs run that way, and its `verify` job covers the real page.
- `verify.py --browser firefox|webkit` runs the gates in Playwright's own build of that engine (`python -m playwright install firefox webkit`); write to a folder outside `examples/`, whose `verify.json` files are Chrome's. CI's `browsers` job does this on every push, with WebKit on macOS, where native controls look as in Safari.
- `verify.py` and `gif.py` look for `CHROME_PATH`, then an installed Chrome or Chromium (PATH, the macOS app, the Windows install folders; `scripts/browser.py`), then Playwright's own Chromium.
- A page test written in Python starts its browser with `launch` from `tests/page_browser.py` and runs through `runPython` in `tests/helpers-python.mjs`; do not add another Chrome lookup.
- The Node browser tests in `tests/keys.test.mjs` need the `playwright` npm package resolvable (it is not a dev dependency).
- `npm install --no-save playwright` makes it resolvable; `npm ci` removes it again.
- `python3 tests/change-test.py` regenerates `tests/change-test-output/`.

## Releasing

1. Bump the version in `package.json`, `plugins/opencode/package.json`, the plugin manifests (`skills/arch-storyboard/.claude-plugin/plugin.json`, `plugins/claude/.claude-plugin/plugin.json`) and every `npx arch-storyboard@<version>` pin.
2. Move `[Unreleased]` in `CHANGELOG.md` under the new version and date.
3. Run `node scripts/package-plugins.mjs`, then `npm test`; commit and push to `main`; wait for green CI.
4. `git tag v<version> && git push origin v<version>`. The release workflow checks the versions, tests, publishes both packages with provenance and creates the GitHub release from the changelog. It can be re-run after a partial failure.

## Gotchas

- `bakedData(html)` takes the HTML string, not a path.
- The build inlines `shapes.mjs`, `markers.mjs`, `closed.mjs` and `runtime.js` without their full-line `//` comments: do not start a line inside a string or template literal of those files with `//`.
- `window.__storyboard.setPaused` is the legacy alias of `setPlaying`: `setPaused(false)` pauses. Call `play()` and `pause()`.
- Playwright does not emulate reduced motion by default; on a machine with Reduce Motion on, the following tests silently do nothing.
- In a browser test, switch an emulated media preference before starting playback: a follow tick in between starts a scroll.
- The build fails below `scale` 0.6; `tests/fixtures/large-diagram.json` sits at 0.76. Do not shrink the fixture below the floor.
- A test that calls `t.skip()` must return right after it: Node 20 fails a skipped test that then throws.
- Node resolves symlinks in `import.meta.url` but not in `process.argv[1]`; use `isMain` from `scripts/main.mjs` for "run as a script" checks.
- Line endings: a Windows checkout with `core.autocrlf=true` holds CRLF text. The generator writes LF and the tests compare text with LF, so both work there; a test that matches a file with a regular expression must allow `\r?\n`. There is no `.gitattributes` to force LF because the Claude plugin directory stops validating a repository whose `.gitattributes` rewrites file contents, and its docs do not say whether line-ending attributes count.
- After `node scripts/package-plugins.mjs` on such a checkout, `git status` may list generated files as modified although `git diff --ignore-cr-at-eol` is empty; `git add` clears them.
- On Windows the `.venv/bin` paths above are `.venv\Scripts`, and `plugins/claude/skills/arch-storyboard/` holds its four symlinks as small text files unless git symlinks are enabled.
- `package.json` `overrides` force `glob` 15, `minimatch` 11 and `tar` 8 under `@opencode/plugin` to keep `npm audit` at 0. Remove them when `@opencode/plugin` updates those itself, and rerun `npm audit`.
