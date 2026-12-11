# Handoff

Where the project stands and what you need to know to pick it up. Finished work is recorded in `CHANGELOG.md` (by release) and `TODO.md` (by task id); this file holds only the current state, what is open, and the working rules.

## State (2026-12-11)

- `main` is green in CI (Node 20, Node 22 and the `verify` job) and holds everything.
- Released: `arch-storyboard@1.2.0` and `opencode-arch-storyboard@1.2.0` on npm, tag `v1.2.0`.
- `[Unreleased]` in `CHANGELOG.md` holds what landed after the tag: a re-runnable release workflow, a leaner npm package, actions v5, the documentation update and the Space-key fix. No release is planned for these alone; they go out with the next one.
- Local skill install is a symlink to this workspace (`~/.agents/skills/arch-storyboard`), so it serves the working tree.

## Open

1. **GitHub release notes for v1.2.0 are empty.** The release was created by hand to make the tag, and the workflow step that fills the notes failed on it. Paste the `[1.2.0]` section of `CHANGELOG.md` into https://github.com/bassemZohdy/arch-storyboard/releases/tag/v1.2.0. That release run stays red in the Actions history; do not re-run it (it uses the workflow file from the tag and would fail at the publish step).
2. **`NPM_TOKEN` expires.** It is a granular npm token with write access to both packages. When a publish fails with `E404 Not Found - PUT`, the token is expired or lacks access: generate a new one and update the repository secret.
3. **Dev-only `npm audit` advisories** (16, none critical) in `tar` and `glob`, pulled in by the dev dependency `@opencode/plugin` (2.5.1, the latest). `npm audit --omit=dev` is clean and nothing of it ships; `npm audit fix` does not resolve it. Revisit when `@opencode/plugin` updates.
4. **`elkjs` is pinned at 0.12.0; 0.12.2 is out.** A layout engine update can move every picture, so take it as its own change: bump, rebuild every example, compare the layout counts and screenshots, re-verify.

## Working rules

- Fix shared code (`scripts/`, `references/`, `assets/`, `SKILL.md`), never generated HTML. After any such edit run `node scripts/package-plugins.mjs` and commit the regenerated `plugins/opencode/skill/` and `skills/arch-storyboard/` copies; CI and `tests/plugin-folder.test.mjs` fail on drift.
- After a runtime, style or template change, rebuild every example (`node scripts/build.mjs examples/<name>/spec.json examples/<name>`) and re-verify (`python3 scripts/verify-all.py`). `verify.py` checks the page already in the output folder, so an un-rebuilt page is verified stale.
- Spec text is data: anything from a spec that reaches the page goes through `textContent`, `setAttribute` or the escaped `DATA` block, and anything that reaches the stylesheet is validated as `#rrggbb`.
- A new validator rule fails with `Invalid spec at <path>: <problem>. Fix: <fix>`; a raw `TypeError` on a malformed spec is a bug.

## Running everything

```bash
npm ci
python3 -m venv .venv && .venv/bin/pip install playwright pillow numpy
PATH="$PWD/.venv/bin:$PATH" CHROME_PATH=/path/to/chrome npm test
PATH="$PWD/.venv/bin:$PATH" CHROME_PATH=/path/to/chrome python3 scripts/verify-all.py
```

- Without Python, Playwright and a browser the browser tests skip themselves; CI's `test` jobs run that way, and its `verify` job covers the real page.
- `verify.py` looks for `CHROME_PATH`, then an installed Chrome or Chromium, then Playwright's own Chromium.
- The Node browser tests in `tests/keys.test.mjs` need the `playwright` npm package resolvable (it is not a dev dependency).
- `python3 tests/change-test.py` regenerates `tests/change-test-output/`.

## Releasing

1. Bump the version in `package.json`, `plugins/opencode/package.json`, the plugin manifests (`skills/arch-storyboard/.claude-plugin/plugin.json`, `plugins/claude/.claude-plugin/plugin.json`) and every `npx arch-storyboard@<version>` pin.
2. Move `[Unreleased]` in `CHANGELOG.md` under the new version and date.
3. Run `node scripts/package-plugins.mjs`, then `npm test`; commit and push to `main`; wait for green CI.
4. `git tag v<version> && git push origin v<version>`. The release workflow checks the versions, tests, publishes both packages with provenance and creates the GitHub release from the changelog. It can be re-run after a partial failure.

## Gotchas

- `bakedData(html)` takes the HTML string, not a path.
- `window.__storyboard.setPaused` is the legacy alias of `setPlaying`: `setPaused(false)` pauses. Call `play()` and `pause()`.
- Playwright does not emulate reduced motion by default; on a machine with Reduce Motion on, the following tests silently do nothing.
- In a browser test, switch an emulated media preference before starting playback: a follow tick in between starts a scroll.
- The build fails below `scale` 0.6; `tests/fixtures/large-diagram.json` sits at 0.76. Do not shrink the fixture below the floor.
- A test that calls `t.skip()` must return right after it: Node 20 fails a skipped test that then throws.
- Node resolves symlinks in `import.meta.url` but not in `process.argv[1]`; use `isMain` from `scripts/main.mjs` for "run as a script" checks.
