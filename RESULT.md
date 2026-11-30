# RESULT — arch-storyboard skill

Built at `~/.pi/agent/skills/arch-storyboard/` (the working directory is a symlink to it). Evidence source: `github.com/bassemZohdy/tech-reports`, branch `animated-diagram-technology-choice`, folder `reports/animated-diagram-technology-choice`, read in the required order (README → `evidence/SPEC.md` → `evidence/hybrid/after` → `evidence/measure`). No facts were reconstructed from memory.

## Requirements

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Start from the named evidence, stop if unreadable | Yes | Branch cloned and all named files read; 404 on raw/API, git clone succeeded. |
| 2 | Task list; no questions before Gate 1; gates 1/2/3 | Yes | Task list in chat; Gate 1 design shown before any file; stops after Gates 1 and 2. |
| 3 | Spec = data only, schema + validator naming path and fix | Yes | `references/spec-schema.md`; `scripts/validate.mjs` emits `Invalid spec at $.nodes[4].title: needs 134 px but 130 px fit. Fix: …`. |
| 4 | Build validates, runs ELK once, bakes geometry, no ELK in output | Yes | `scripts/build.mjs` calls `layout()` once; `grep -oi elk tests/out/a/index.html` → 0. |
| 5 | One offline self-contained HTML, no CDN/network | Yes | `file://` loads; console errors 0, external requests 0 for A, B and changed. Only URL in HTML is the SVG namespace. |
| 6 | Back, Play/Pause, Next, auto-loop, speed, scrubber, dots, checklist jump | Yes | `verify.py` controls playing all `true` for A/B/changed; loop observed at 8×; keyboard Space/←/→ exercised. |
| 7 | Pause freezes every packet mid-step | Yes | Pixel diff `0.00000` over 2.2 s, 0 running animations, resume diff > 0.01 in all three builds. |
| 8 | `?step=N` and `?paused` (plus `t`) repeatable | Yes | Screenshots use `?step=i&paused&t=…`; deterministic step/timeline state. |
| 9 | Traffic kinds are data; request/response differ by shape/fill; new kind zero code | Yes | `traffic`/`edgeKinds`/`kinds` in spec; validator enforces fill/shape difference; change test added `trace` traffic+edge kind with 0 code lines. |
| 10 | Keyboard, aria labels, reduced motion | Yes | 4 aria-labelled buttons, SVG role `img`, dots `aria-current`; ArrowRight moved step 1→2, Space resumed; emulated reduced motion starts paused. |
| 11 | Entity/step additions = spec-only | Yes | Change test: 248 spec lines changed, 0 code files changed, rebuild and all checks passed. |
| 12 | Authoring intent in spec; engine decides geometry | Yes | `layer/order/ports/group/size/gap/spread/gapNode/padBottom`; no x/y in fixtures; ELK positions and routes. |
| 13 | Critique loop ≤3 rounds | Yes | Documented in `SKILL.md`; screenshots inspected at Gate 2 and cold run 2 (1 round each). |
| 14 | ELK lessons built in, build throws on bad geometry | Yes | Computed layer-spanning group; FIXED_ORDER/DISTRIBUTED/partitioning/forceNodeModelOrder/individual spacing/ROOT coords; checks for card, group, edge, badge and chip overlaps. |
| 15 | Effective text ≥12 px at 1280 and 1920, no scroll | Yes | Fixed metrics + scale gate; last-step-after-11 s probe: min 12 px, 0 % under 12 px, scroll 0 px for A/B/changed. |
| 16 | Loop 45–90 s at 1× | Yes | A 61.5 s, B 45.6 s, changed 82.1 s (observed 8× equivalents 62.3 / 47.5 / 83.4 s). |
| 17 | Lean hard limits | Yes | SKILL.md 43 lines; build+layout+runtime+CSS+template+icons+metrics+validator 661 lines; largest HTML 45.4 KB; builds 264–351 ms. |
| 18 | Out of scope respected | Yes | At this run: no editor, export, sequence/UML, plugin manifest, framework, D3, GSAP or runtime layout library; archnime not modified. Per-step SVG/PNG export and the provider plugin wrappers were added after this run, on purpose (`docs/plans/PROJECT.md`); the rest is still out of scope. |
| 19 | Fixture A from evidence, generic names | Yes | `tests/fixture-a/spec.json`: 19 nodes, 22 links, 6 steps; generic marketplace partner names, no organisation names. Re-skinned on 2026-11-30 from the evidence brief's wording; same nodes, links and steps (see "Fixture A re-skin"). |
| 20 | Fixture B different domain, ≥8 nodes, cycle, group, not lane-aligned | Yes (claim limited) | `tests/fixture-b/spec.json`: 9 nodes, 10 links, cycle access↔policy + audit→policy, layer-spanning group, mixed port sides and sizes, no lane hints. Generality beyond this fixture is **not** claimed. |
| 21 | verify script ported from `evidence/measure` | Yes | `scripts/verify.py`: console/network, pixel-diff pause, controls while playing, last-step text after 11 s, scroll, loop, determinism, screenshots. |
| 22 | Change test passes same checks | Yes | `tests/change-test.py`: sixth partner/proxy + seventh Observability step; all six check groups true; 0.8 min. |
| 23 | Cold-start test: two fresh-agent runs with a fix between | Yes (partial) | Both runs completed; remaining guesses are story interpretation from a five-line brief, listed below. |
| 24 | Screenshots of every step, looked at; RESULT.md | Yes | `tests/screenshots/a/step-1..6.png`, `b/step-1..4.png`, contact sheets, `a-changed-step7.png`; contact sheets and full-size A-3/A-5/B-2 inspected. |
| 25 | ELK EPL-2.0 documented as build-only | Yes | `package.json` devDependency; `SKILL.md` and `references/quality-gates.md` state it is not shipped. |

Nothing is marked **No**. The two partial marks are scope claims, not failed checks.

## Numbers against targets

| Metric | Target | Measured |
|---|---|---|
| `SKILL.md` lines | ≤ 150 | **43** |
| Build + layout + runtime + CSS + template (+ icons/metrics/validator) | ≤ 700 | **661** |
| Fixture A / B / changed HTML | ≤ 60 KB | **42.4 / 31.8 / 45.4 KB** |
| Build time | < 3 s | **317 / 264 / 351 ms** |
| Smallest text at 1280 / 1920 | ≥ 12 px | **12 px**, 0 % under 12 px |
| Scroll at 1280×720 | 0 px | **0 px** |
| Loop at 1× | 45–90 s | **61.5 / 45.6 / 82.1 s** |
| Pause pixel diff | < 0.0005 | **0.00000**, 0 running animations |
| Rebuild determinism | byte-identical | **3/3 identical hashes** |
| Console errors / external requests | 0 / 0 | **0 / 0** for all three builds |

Sources: `tests/out/{a,b,a-changed}/verify.json`, `tests/out/a-changed/CHANGE-RESULT.json`, `/tmp/verify-{a,b}.txt`, `/tmp/change.txt`.

## Change test

- Patch: `tests/change-test.py` applies only to `spec.json` — 6th proxy/partner (`Returns`), matching gateway/iPaaS ports, a `trace` traffic+edge kind, a new `Observability` node/link, a 7th step, checklist item, and reflow hints (`gapNode`, `padBottom`, iPaaS height, agent order above). **0 code files changed**.
- Lines changed in spec (diff, added + removed): **248** (238 added, 10 removed) because the JSON is pretty-printed one field per line.
- Time: **0.8 min**. Final HTML 45.4 KB, loop 82.1 s, min text 12 px, 0 scroll, pause frozen, controls and determinism all pass.
- I looked at `tests/screenshots/a-changed-step7.png`: six rows, the new Returns row, Observability card with NEW badge and pink trace packets.

## Cold-start runs

Same five-line clinic-reminders brief, fresh `worker` agents with no conversation context, workdirs `/tmp/coldstart-run1` and `/tmp/coldstart-run2`.

| | Run 1 | Run 2 |
|---|---|---|
| Time | 3.12 min (04:50:12–04:53:19 UTC) | 3.95 min (04:58:36–05:02:33 UTC) |
| Build iterations | 1 (validate, build, verify all first-pass) | 3 (1 validator failure + 1 screenshot-driven rebuild) |
| Failures | none | `Invalid spec at $.nodes[0].sub[0]: needs 100 px but 98 px fit…` (fixed by widening the card); legend 4th row clipped in the 88 px footer (fixed by removing edge-kind legend entries) |
| Guesses recorded | 16 | 17 |
| Final HTML | 31.2 KB (31,991 bytes) | 31.7 KB (32,467 bytes) |
| Checks | all pass; loop 47.1 s; pause diff 0; text 12 px; determinism identical | all pass; loop 52.4 s (54.0 s at 8×); pause diff 0; text 12 px; determinism identical |

**Fixes made between the runs:** added explicit authoring defaults to `references/spec-schema.md` (layer flow, reverse hops, step introduction, badge precedence, traffic taxonomy, pacing tuning, sizes/gaps, timing, checklist, groups, delivery path); documented `after_11s_playing`, critique stopping and icon names; and fixed a real runtime defect exposed by the report — step-level `badges` were never applied. The agent's remaining 17 guesses were story interpretation (invented topology, which entity is NEW, badge assignments, chip wording), not undocumented mechanics.

**Fix made after run 2 (no third cold run, per the one-rerun instruction):** the run-2 legend clipping was not caught automatically, so `scripts/build.mjs` now fails when `legend` has more than 6 entries (3 rows × 2 in the 88 px footer), documented in `references/visual-language.md` and `references/quality-gates.md`. I verified the new check rejects a 7-entry spec and rebuilt/reverified all three fixtures.

## What failed and was fixed during development
- ELK computed agent-layer box overlapped user cards → removed the extra users compound, used `order`/`gap`; documented the trap.
- Chips touched the next row's badges; badges overlapped group titles → row gap and group padding raised, group titles moved to the bottom of ELK compounds, and a badge/chip overlap check added.
- Runtime lacked baked hop resolution → build now resolves routes to `[linkId, direction]`.
- Pause verifier never clicked Pause → fixed; text probe used subpixel width ratios and falsely reported 11.9 px → now uses SVG CTM/CSS transforms.
- Step-level badges ignored by the runtime → fixed after cold-start run 1.
- Change test initially failed on a missing `gw.tr` port, chip/badge overlap, and fit-to-viewport shrink → fixed with spec hints/reflow only.
- Parallel `verify.py` invocations timed out from Chrome contention → rerun sequentially, passed.

## Fixture A re-skin (2026-11-30)

Fixture A's wording was moved from the evidence brief's original scenario to a neutral marketplace domain (catalog, shipping, tax, payment and warehouse partners). Titles, sub-lines, captions, chips, ids and the `partner` kind changed; the 19 nodes, 22 links, 6 steps, sizes, ports and timings did not. `tests/change-test.py` now adds a `Returns` partner. No code file changed.

The numbers above are the original measured run. Rerun after the re-skin, on a different machine, so build times are not comparable:

| Metric | Fixture A | Changed |
|---|---|---|
| HTML | 42.3 KB | 45.2 KB |
| Loop at 1× (observed at 8×) | 61.5 s (62.1 s) | 82.1 s (84.1 s) |
| Smallest text at 1280 / 1920 | 12 px / 12 px | 12 px / 12 px |
| Scroll at 1280×720 | 0 px | 0 px |
| Pause pixel diff, running animations | 0.0, 0 | pass |
| Controls, console errors, external requests | pass, 0, 0 | pass, 0, 0 |
| Rebuild determinism | 3/3 identical | 3/3 identical |

I looked at the regenerated contact sheet for fixture A. Fixture B and the cold-start runs were not rerun; they do not use fixture A's wording.

## Not tested / not claimed
- Firefox, Safari, viewports below 1280 px, real 1× wall-clock loop (loop length is summed and cross-checked at 8×), full frame-by-frame visual review (one frozen time per step was inspected).
- Arbitrary free-form graphs beyond fixture B; fixture B is evidence for a cycle/group/mixed ports, not proof for every graph.
- GIF export, editor UI, multiple diagram types — out of scope and not added. Per-step SVG and PNG export and the provider plugin wrappers came after this run and are covered by `tests/export.test.mjs` and `tests/plugin-folder.test.mjs`, not by the measurements above.
- The source report had one run per option and a more prescriptive hybrid brief; its ranking is treated as a direction, not proof.
