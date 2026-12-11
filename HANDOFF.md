# Handoff — full-project review (session of 2026-12-11), on top of the large-diagram workstream

Where things stand when you pick this up. Everything below is on `main`, including the review of 2026-12-11 (commits `4a2d0da` and `176e5e2`); CI on `main` is green on Node 20, Node 22 and the verify job. Local skill install is a symlink to this workspace (`~/.agents/skills/arch-storyboard`).

## Review of 2026-12-11

Found by running the whole suite with a real Chromium, mutating every field of every example (50,085 specs through the validator, 720 valid ones through the build and the live page) and reading the CI logs. Details per item are in `CHANGELOG.md` and `TODO.md` (FIX-085 to FIX-088).

- **CI was red on every push to `main`** since `95bb35c`: the committed `plugins/opencode/skill/` copy was stale, so the "regenerate and fail on drift" step failed. The copies are regenerated, and `tests/plugin-folder.test.mjs` now runs the same check locally. Rule: run `node scripts/package-plugins.mjs` after any edit under `SKILL.md`, `references/`, `scripts/` or `assets/`.
- **FIX-085**: `</script>` in any spec text closed the page's script and injected HTML; unvalidated `light`/`theme` colours did the same through the stylesheet. Fixed in `build.mjs` (escape) and `validate.mjs` (hex colours, identifier-only kind names).
- **FIX-086**: malformed specs crashed with a raw `TypeError` or built a page that died on load (for example a legend entry naming an undeclared kind). All fail with a JSON path now.
- **FIX-087**: `verify.py` always exited 0, so the CI `verify` job could not fail; it exits 1 with a `failed` list now. `verify.json` held the author's absolute home path; paths are relative now and all 16 files are refreshed. `verify-all.py` forced the macOS Chrome path; `verify.py` finds Chrome, Chromium or Playwright's own browser.
- **FIX-088**: through the symlinked install, `validate.mjs` (and `export`, `fmt`, `diff`) printed nothing and exited 0, so an invalid spec looked valid. `scripts/main.mjs` (`isMain`) fixes it; `fmt`/`diff` also did nothing on Windows.
- Once the drift was gone, Node 20 failed on two `tests/footer-title.test.mjs` cases that skipped themselves without Python and then ran on and threw; they return after the skip now.
- Two browser tests that only run with Node Playwright or Python Playwright installed were failing: a stale Fit-button expectation and a race in the reduced-motion check. Both fixed (test-only; the runtime was right).
- Page: Ctrl/Cmd/Alt key combinations no longer trigger the `l`, `t`, arrow and Space shortcuts.
- Docs: marketplace and plugin manifests and the README scope list name all ten diagram families; `lightTheme` is in the JSON schema; `plugins/claude` manifest is at 1.2.0.

Known and left alone: `npm audit` reports advisories in `tar`, pulled in only by the dev dependency `@opencode/plugin` (`npm audit --omit=dev` is clean, nothing of it ships); `npm audit fix` cannot resolve it without a breaking bump. Space on a focused header button still toggles play/pause instead of activating the button (Enter activates it) — a deliberate global shortcut, change it only with a decision.

To run everything on Linux: `python3 -m venv .venv && .venv/bin/pip install playwright pillow numpy`, put `.venv/bin` first on `PATH`, set `CHROME_PATH` to a Chrome or Chromium binary, `npm test`, then `python3 scripts/verify-all.py`. The Node browser tests (`tests/keys.test.mjs`) need the `playwright` npm package resolvable (it is not a dev dependency; they skip without it).

## The request (improvement prompt, condensed)

Large diagrams need: natural-size scrolling + a Fit overview at every width, accessible step controls, two-axis animation following that respects manual scrolling and reduced motion; verification must cover build mode, readability, navigation, boundaries, offline use and deterministic output; authoring guidance must enforce an inventory-first, evidence discipline (no invented connections, no silent merges, undocumented = undefined); regression tests for all of it; fix shared code, never generated HTML.

## Done and verified (on main)

- **Build**: `build.mjs` bakes `scale` (readability scale at 1280×720). A picture that does not fit no longer fails; the page opens it at natural size. Still fails past 2 screens (`scale < 0.6`) with split/group guidance. `scripts/_big-spec.json` moved to `tests/fixtures/large-diagram.json`.
- **Page**: `html.natural` class is the explicit mode at every width (fit = scaled overview, natural = 12 px text + scrolling on both axes). Start mode: natural when `DATA.scale < 1` or viewport ≤ 900 px; `?fit` forces the overview; the Fit button is always visible. `window.__storyboard.mode()` reports it.
- **Following**: two-axis stage following while playing; a wheel/touch/pointer scroll wins for the rest of the step (re-arms on step change); `prefers-reduced-motion` never auto-scrolls; with several packets in flight it chases the one furthest outside the viewport (not the first in the DOM).
- **A11y fixes**: the dots buttons never actually had an `aria-label` (the `html()` helper assigned dashed keys as expando properties — now `setAttribute`); `#dots` keeps its group label; `aria-current` handled as before.
- **API fix**: `window.__storyboard` gains `play()` / `pause()`; the legacy `setPaused` alias of `setPlaying` is documented — `setPaused(false)` pauses (verify.py's loop check used to work through that accident; it now uses `play()`).
- **verify.py**: new sections `mode` (readability per mode, fit overview of a large picture reported not failed), `boundaries` (fold check: box shrinks, cards/wires hide, expands again), `follow` (`applies`/`followed_to`/`manual_respected`; `applies: false` when nothing scrolls), nav a11y inside `controls` (`nav_ok`, `arrow_next`), and a guard so single-step specs no longer crash the jump checks. It verifies the page already in the output folder — rebuild after runtime changes.
- **Tests**: `tests/build-mode.test.mjs` (static scale check + real-Chrome run over a synthetic 1658×778 spec: natural default, `?fit`, both-axes follow, wheel yields, re-arm on step change, reduced-motion, a11y labels), `tests/determinism-offline.test.mjs` (byte-identical rebuilds; no external `src`/`href`/`url()` in any built example).
- **Docs**: `references/interview.md` (inventory-before-you-write, source precedence, no silent merges/invented wires, undocumented = undefined), `references/spec-schema.md` (large-diagram + evidence-discipline block), `references/quality-gates.md` (new verify sections + rebuild warning), `SKILL.md` defaults line, CHANGELOG `FEAT-084`.
- **Examples**: all 16 committed `index.html` rebuilt with the new runtime (fit default unchanged for small pictures). `examples/03-building-access-policy/verify.json` was re-run through the new verify (all sections ok).

Validation state at the 2026-12-09 handoff: `npm test` — 289 pass / 0 fail (with Chrome available; browser tests self-skip without Python+Chrome; set `CHROME_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`). verify.py runs on example 03 (small) and the large fixture both green. A fresh-eyes review of the session diff (`eab0c4c`) fixed the two reproduced runtime defects in `follow()` (per-axis scrollBy calls aborting each other; chasing packets folded into hidden boundaries), the `ports` TypeError in validate, an 8×-rate leak in verify.py, a flaky wheel test, and the smaller findings — nothing from the review remains open.

## Next tasks (in order)

Tasks 1–5 of the original list are done (session of 2026-12-09, commit `65542d7`): all 16 `verify.json` files carry the new sections (`scripts/verify-all.py` refreshes them in one run), verify.py's docstring is current, the large fixture runs through verify.py in `tests/build-mode.test.mjs`, the README has a "Watching the page" section, and the authoring-doc numbers cite the real budgets (24 nodes / 40 links layered).

1. **CI verify job**: done (commit `7f81acd`). Its first runs were watched on 2026-12-11: the `verify` job passed, the `test` jobs failed on plugin-copy drift (fixed, see above). First green run on `main`: `176e5e2`.
2. **npm release — done (2026-12-11)**: tag `v1.2.0` on `d32f53f`; `arch-storyboard@1.2.0` and `opencode-arch-storyboard@1.2.0` are published with provenance through the `NPM_TOKEN` secret (a granular npm token: it expires, so renew the secret when a publish fails with E404). The first attempt failed with E404 (token without write access); the re-run published both and then failed only on creating the GitHub release, which already existed because the tag was made from the GitHub UI — its notes are still empty: paste the `[1.2.0]` section of `CHANGELOG.md` into https://github.com/bassemZohdy/arch-storyboard/releases/tag/v1.2.0. The workflow now tolerates both cases (see `[Unreleased]`). Next release: bump `package.json`, `plugins/opencode/package.json`, the plugin manifests and the npx pins, move `[Unreleased]` under the new version, run `node scripts/package-plugins.mjs`, push, wait for green CI, then push the tag.

## Gotchas learned this session

- `bakedData(html)` takes the **html string**, not a path (cost me an hour).
- `setPaused` is the legacy alias of `setPlaying` — call `play()`/`pause()`.
- Playwright's default `reduced_motion` is no-emulation; macOS with Reduce Motion on makes follow tests silently no-op.
- verify.py needs `CHROME_PATH` on macOS (it falls back to the /Applications path) and `pip install --user --break-system-packages playwright pillow numpy` on this machine.
- The build check `scale < 0.6` die is the new floor; `tests/fixtures/large-diagram.json` sits at scale 0.76 — don't shrink the fixture below the floor or the build test breaks.
