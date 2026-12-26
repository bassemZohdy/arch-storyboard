# Handoff

Where the project stands and what you need to know to pick it up. Finished work is recorded in `CHANGELOG.md`, by release and task id; open tasks are in `TODO.md`; this file holds the current state and the working rules.

## State (2026-12-25)

- What 1.6.0 brings: card details (TASK-181), several stories (TASK-182), voice and the 3D view as optional features (TASK-184, TASK-185), the route of a step in words (TASK-187), links to a card (TASK-188), lighter pages (TASK-190) and CALM files as a source (TASK-186).
- Last published: 1.6.0 on 2026-12-25 (tag `v1.6.0`, commit `ece388e`, `arch-storyboard@1.6.0` and `opencode-arch-storyboard@1.6.0` on npm, GitHub release with notes from the changelog). npm can take a few minutes to show a new version after the release run is green.
- Built since, on `claude/after-1.6.0` and not released: a CALM flow as a sequence diagram (TASK-195, `scripts/calm-sequence.mjs`), CALM flows from files of their own (TASK-196, `flows` in the second file) and a CALM timeline as the input (TASK-197, `scripts/calm-timeline.mjs`: one step for each version, with NEW, CHANGED and GONE; a second file may name the timeline in `calm` and give its steps titles and captions by `moment`). TASK-197 also added `hidden: [steps]` for links and boundaries and the badge `gone` to every spec, so all example pages were built again; their pictures are the same. The three change `references/calm.md`, and with it the folder the plugin directory reads. The pinned `npx arch-storyboard@1.6.0` refuses `"diagram": "sequence"` in a CALM second file does not read `flows` and refuses a timeline, so merge them together with the next release.
- There is no local install of the skill on the maintainer's Windows machine (checked 2026-12-24).

## Claude plugin directory

- The listing reads `directory/claude/arch-storyboard` on the default branch (developer portal, the plugin's Settings tab). Every push to `main` is scanned within minutes as a new version, whether or not it touches that folder: `d9dbb9b` (2026-12-21) left it unchanged and was scanned and refused like the versions before it.
- Live: 1.3.1 (commit `eb9e8cd`). Every later version (1.4.0 three times, 1.4.1) passed validation and the security scan and was then refused by the automated policy review with one blocking finding, "Needs a person's approval"; 1.5.0 (`53e8522`) was refused with the same notice, "Not accepted by the automated review", and 1.6.0 (`ece388e`) passed the scan and was blocked by directory policy too. The first refused commit differs from the live one only in the version number, so this is the review of what the plugin does (it has Claude fetch and run the npm package), not a defect in the files.
- The refusal of v1.4.1 is under appeal: case CASE-2A7A520E, sent 2026-12-20 from the plugin's Review tab (TASK-162); replies show on the case page. There is one appeal per decision, and a new version closes an open appeal unless it is refused for the same reason: that push and the next eight (`8ac02a1`, `9622cdd`, `e3238e9`, `fff49fb`, `c7eabc4`, `b604794`, `a224b33`, and `53e8522`, which is 1.5.0) left the appeal open, and so did the six after them (`281a46b`, `6e2df30`, `e4b53a5`, `c5777d6`, `f797cbd`, and `ece388e`, which is 1.6.0; the last four changed the folder; checked 2026-12-25), but four earlier appeals for this plugin ended as "No longer needed" (the one read, CASE-859563F4, was closed automatically because a newer version arrived), so keep pushes to `main` few and do not release while an appeal is open. The folder holds a copy of `references/`, and the tests require it to match, so a change of those docs changes the folder too: tell the maintainer before such a branch is merged.
- Do not reword the skill to get a version past the check. The appeal says plainly what runs: the author's own package, pinned to the manifest version, published from this repository with npm provenance, fetched only after the user agrees.
- Shipping the builder inside the plugin is not an option: `elkjs` alone is 1.6 MB minified, and the directory holds any non-image file over 256 KiB and any code it cannot read.
- The directory stops validating a repository whose `.gitattributes` rewrites file contents, so this repository has none (see Gotchas, line endings).

## Open

The open tasks are in [`TODO.md`](TODO.md). TASK-162 waits for the reply to the directory appeal (still open on 2026-12-25). TASK-090 needs nothing now: the npm token published 1.6.0.

## Working rules

- Fix shared code (`scripts/`, `references/`, `assets/`, `SKILL.md`), never generated HTML. After any such edit run `node scripts/package-plugins.mjs` and commit the regenerated `plugins/opencode/skill/` and `skills/arch-storyboard/` copies; CI and `tests/plugin-folder.test.mjs` fail on drift.
- After a runtime, style or template change, rebuild every example (`node scripts/rebuild-examples.mjs`, which exits 1 if any build fails) and re-verify (`python3 scripts/verify-all.py`, half an hour one by one; its arguments are folders to skip, so four runs that each skip three quarters of the examples take a quarter of the time). `verify.py` checks the page already in the output folder, so an un-rebuilt page is verified stale. Then run `node scripts/gallery.mjs`: it reads the loop times from the `verify.json` files, which a rebuild empties.
- Spec text is data: anything from a spec that reaches the page goes through `textContent`, `setAttribute` or the escaped `DATA` block, and anything that reaches the stylesheet is validated as `#rrggbb`.
- A new validator rule fails with `Invalid spec at <path>: <problem>. Fix: <fix>`; a raw `TypeError` on a malformed spec is a bug.
- A new spec field goes into `assets/spec.schema.json` too: `validate` warns about any field the schema does not name.
- What a folded or closed boundary hides, and where its wires and labels go, lives in `scripts/closed.mjs` only: the page, the step SVGs, the animated SVG and `scripts/timing.mjs` all read it.
- Code that not every page needs has its own file (`scripts/voice.js`, `view3d.js`, `stories-page.js`), and so has `route.js`, which every page gets. The build inlines them into the closure of `runtime.js` at its `/*FEATURES*/` marker; they attach through the `HOOK` object, documented there. The 2000-line limit counts the ten engine files (`docs/RESULT.md`), not these. They stood at 1999 until TASK-186.1 moved the layout checks of `build.mjs` into `scripts/layout-checks.mjs`; they stand at 1955. Move something out before you add to them.
- A spec with `stories` becomes one flat list of steps before anything reads it (`scripts/stories.mjs`), and `DATA.stories` holds the range of each story. Code that reads `steps` needs to know about stories only when it counts for a reader.
- A layered spec with plain `steps` is placed the same way, as one story (`placeAll` and `placeCards` in `scripts/stories.mjs`, TASK-186.1). `expandStories` runs before the shape checks of `validate.mjs`, so placement must never throw on a damaged spec: it reads only what it can read, and writes only the `layer` and `spanLayers` that are missing. Deployment diagrams place their cards in `prep` and are not changed.
- A CALM file becomes a spec before anything else reads it: `scripts/read-spec.mjs` hands it to `scripts/calm.mjs`, which first says what the architecture is and then makes the spec; a second file is laid over in between. The spec carries a mark (a symbol key) with the file name, so messages name parts by id. A timeline is read one architecture at a time and the results are merged by the ids as written (`scripts/calm-timeline.mjs`); never merge the raw files, and give out diagram ids only after the merge. Never copy a FINOS file into this repository: examples use generic names only.
- A step can start while the story is paused (reduced motion always does). Anything a step opens with must then show at once: `go()` drops the opening fades (`openers`) and puts the camera at its target. An explicit `t` in the URL still shows the exact frame, which `gif.py` and `verify.py` rely on.
- `scripts/room.mjs` gives the boxes of boundaries their space. Along the flow it moves cards in the finished picture; across the flow it raises the `gap` of the cards and lays out again, only where two boxes really overlap, so a picture that was right stays the same to the byte. It also slides the title of a box past a wire that would run through it (`titleX` in the page data); where the box has no free spot, the title stays.
- After a change of the layout or of a build check, build many random specs with the last release and with the new code: what built before must still build. In TASK-182 this found what 760 tests had not.
- Stop only processes you started, by the id you got when you started them, never by name or pattern. On 2026-12-24 a test clean-up stopped a program of the maintainer that way.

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
4. When the look of the pages changed since the last release, renew the pictures: `sh scripts/gifs-all.sh` for every `animation.gif` (about 10 minutes and 15 MB), `python3 scripts/verify.py examples/NN-name/spec.json examples/NN-name --shots examples/NN-name/screenshots` for the screenshots, and measure `docs/RESULT.md` again.
5. `git tag v<version> && git push origin v<version>`. The release workflow checks the versions, tests, publishes both packages with provenance and creates the GitHub release from the changelog. It can be re-run after a partial failure.

## Gotchas

- `bakedData(html)` takes the HTML string, not a path.
- The page carries `shapes.mjs`, `markers.mjs`, `closed.mjs`, `runtime.js`, `route.js` and the feature files without comments and indentation (`inlined` in `build.mjs`). So in those files: no template literal over several lines, no line inside a string that starts with `//`, and no quote, backtick or slash in a comment at the end of a line (such a comment would stay in the page).
- `window.__storyboard.setPaused` is the legacy alias of `setPlaying`: `setPaused(false)` pauses. Call `play()` and `pause()`.
- `verify.py --browser webkit` can hang on Windows when a second page closes. Seen once, with Playwright 1.58 driving a newer WebKit build (2336; it expects 2248). A browser of its own for each page got it through; CI on macOS uses the matching build and is not affected.
- Playwright does not emulate reduced motion by default; on a machine with Reduce Motion on, the following tests silently do nothing.
- In a browser test, switch an emulated media preference before starting playback: a follow tick in between starts a scroll.
- The build fails below `scale` 0.6; `tests/fixtures/large-diagram.json` sits at 0.76. Do not shrink the fixture below the floor.
- A test that calls `t.skip()` must return right after it: Node 20 fails a skipped test that then throws.
- Node resolves symlinks in `import.meta.url` but not in `process.argv[1]`; use `isMain` from `scripts/main.mjs` for "run as a script" checks.
- Line endings: a Windows checkout with `core.autocrlf=true` holds CRLF text. The generator, the pages and the exports are LF there too, and the tests compare text with LF; a test that matches a file with a regular expression must allow `\r?\n`. A folder you have worked in holds a mix of both, so a test with a fixed hash, or one that compares with a checked-in file, can pass there and fail on GitHub. Before a push, run `npm test` in two fresh copies inside `dist/` (they find `node_modules` from there): `git clone -c core.autocrlf=false -b <branch> . dist/lf`, and the same with `true` for a new Windows checkout. There is no `.gitattributes` to force LF because the Claude plugin directory stops validating a repository whose `.gitattributes` rewrites file contents, and its docs do not say whether line-ending attributes count.
- After `node scripts/package-plugins.mjs` on such a checkout, `git status` may list generated files as modified although `git diff --ignore-cr-at-eol` is empty; `git add` clears them.
- On Windows the `.venv/bin` paths above are `.venv\Scripts`, and `plugins/claude/skills/arch-storyboard/` holds its four symlinks as small text files unless git symlinks are enabled.
- `package.json` `overrides` force `glob` 15, `minimatch` 11 and `tar` 8 under `@opencode/plugin` to keep `npm audit` at 0. Remove them when `@opencode/plugin` updates those itself, and rerun `npm audit`.
