# Handoff

Where the project stands and what you need to know to pick it up. Finished work is recorded in `CHANGELOG.md`, by release and task id; open tasks are in `TODO.md`; this file holds the current state and the working rules.

## State (2026-12-13)

- `main` holds 1.3.1, ready to tag: every version and `npx` pin is bumped and the changes are under `[1.3.1]` in `CHANGELOG.md`. 1.3.0 is published (tag `v1.3.0`, npm, GitHub release). Pushing tag `v1.3.1` publishes 1.3.1.
- Last published: `arch-storyboard@1.2.1` and `opencode-arch-storyboard@1.2.1` on npm (2026-12-12, both with provenance), tag `v1.2.1`, GitHub release with notes from the changelog.
- Local skill install is a symlink to this workspace (`~/.agents/skills/arch-storyboard`), so it serves the working tree.

- Uncommitted on branch `claude/bold-noether-8o3hwm`: the example campaign (examples 17–25, TASK-098…123 in `TODO.md`) and the skill fixes it found. `[Unreleased]` in `CHANGELOG.md` lists them.

## Open

The open tasks are in [`TODO.md`](TODO.md): the empty v1.2.0 release notes (a manual step on GitHub) and the `NPM_TOKEN` renewal. Nothing else is pending.

## Working rules

- Fix shared code (`scripts/`, `references/`, `assets/`, `SKILL.md`), never generated HTML. After any such edit run `node scripts/package-plugins.mjs` and commit the regenerated `plugins/opencode/skill/` and `skills/arch-storyboard/` copies; CI and `tests/plugin-folder.test.mjs` fail on drift.
- After a runtime, style or template change, rebuild every example (`node scripts/rebuild-examples.mjs`, which exits 1 if any build fails) and re-verify (`python3 scripts/verify-all.py`). `verify.py` checks the page already in the output folder, so an un-rebuilt page is verified stale.
- Spec text is data: anything from a spec that reaches the page goes through `textContent`, `setAttribute` or the escaped `DATA` block, and anything that reaches the stylesheet is validated as `#rrggbb`.
- A new validator rule fails with `Invalid spec at <path>: <problem>. Fix: <fix>`; a raw `TypeError` on a malformed spec is a bug.

## Running everything

```bash
npm ci
python3 -m venv .venv && .venv/bin/pip install playwright pillow numpy   # .venv is git-ignored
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
- `package.json` `overrides` force `glob` 15, `minimatch` 11 and `tar` 8 under `@opencode/plugin` to keep `npm audit` at 0. Remove them when `@opencode/plugin` updates those itself, and rerun `npm audit`.
