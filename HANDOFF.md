# Handoff — large-diagram support workstream (in progress, session of 2026-12-09)

Where things stand when you pick this up. Everything listed under "Done" is committed to `main` and pushed; everything under "Next" is what remains of the current improvement request. Local skill install is a symlink to this workspace (`~/.agents/skills/arch-storyboard`), so it always serves `main`.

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

Validation state at handoff: `npm test` — 289 pass / 0 fail (with Chrome available; browser tests self-skip without Python+Chrome; set `CHROME_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`). verify.py runs on example 03 (small) and the large fixture both green. A fresh-eyes review of the session diff (`eab0c4c`) fixed the two reproduced runtime defects in `follow()` (per-axis scrollBy calls aborting each other; chasing packets folded into hidden boundaries), the `ports` TypeError in validate, an 8×-rate leak in verify.py, a flaky wheel test, and the smaller findings — nothing from the review remains open.

## Next tasks (in order)

Tasks 1–5 of the original list are done (session of 2026-12-09, commit `65542d7`): all 16 `verify.json` files carry the new sections (`scripts/verify-all.py` refreshes them in one run), verify.py's docstring is current, the large fixture runs through verify.py in `tests/build-mode.test.mjs`, the README has a "Watching the page" section, and the authoring-doc numbers cite the real budgets (24 nodes / 40 links layered).

1. **CI verify job**: done (commit `7f81acd`) — `ci.yml` now has a `verify` job that installs a Python venv (playwright, pillow, numpy), drives the runner's Google Chrome, and runs `verify.py` on a worked example and on the large fixture per push. Watch its first run on GitHub Actions.
2. **npm release — deferred by choice (2026-12-09)**: fully staged at `7f81acd` — version 1.2.0 is in `package.json`, `plugins/opencode/package.json`, the marketplace `plugin.json`, every npx pin and `CHANGELOG.md` (`[1.2.0] - 2026-12-09`). Nothing is published yet; the pinned `npx arch-storyboard@1.2.0` flow 404s until the tag lands. To release later: add the `NPM_TOKEN` secret (GitHub → Settings → Secrets and variables → Actions, an npm automation token; `gh` is authenticated as `bassemZohdy` so `gh secret set NPM_TOKEN --repo bassemZohdy/arch-storyboard` works, but npm is not logged in on this machine), then `git tag v1.2.0 && git push origin v1.2.0` — the release workflow publishes both packages and cuts the GitHub release. Do not push the tag before the secret exists.

## Gotchas learned this session

- `bakedData(html)` takes the **html string**, not a path (cost me an hour).
- `setPaused` is the legacy alias of `setPlaying` — call `play()`/`pause()`.
- Playwright's default `reduced_motion` is no-emulation; macOS with Reduce Motion on makes follow tests silently no-op.
- verify.py needs `CHROME_PATH` on macOS (it falls back to the /Applications path) and `pip install --user --break-system-packages playwright pillow numpy` on this machine.
- The build check `scale < 0.6` die is the new floor; `tests/fixtures/large-diagram.json` sits at scale 0.76 — don't shrink the fixture below the floor or the build test breaks.
