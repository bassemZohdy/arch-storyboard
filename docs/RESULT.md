# RESULT — arch-storyboard skill

Naming: the original run called its two test inputs "fixture A" and "fixture B". They are now `examples/04-smart-city-agent` and `examples/03-building-access-policy`; the text below uses the new names.

Built at `~/.pi/agent/skills/arch-storyboard/` (the working directory is a symlink to it). Evidence source: `github.com/bassemZohdy/tech-reports`, branch `animated-diagram-technology-choice`, folder `reports/animated-diagram-technology-choice`, read in the required order (README → `evidence/SPEC.md` → `evidence/hybrid/after` → `evidence/measure`). No facts were reconstructed from memory.

## Requirements

| # | Requirement | Status | Evidence |
|---|---|---|---|
| 1 | Start from the named evidence, stop if unreadable | Yes | Branch cloned and all named files read; 404 on raw/API, git clone succeeded. |
| 2 | Task list; no questions before Gate 1; gates 1/2/3 | Yes | Task list in chat; Gate 1 design shown before any file; stops after Gates 1 and 2. |
| 3 | Spec = data only, schema + validator naming path and fix | Yes | `references/spec-schema.md`; `scripts/validate.mjs` emits `Invalid spec at $.nodes[4].title: needs 134 px but 130 px fit. Fix: …`. |
| 4 | Build validates, runs ELK once, bakes geometry, no ELK in output | Yes | `scripts/build.mjs` calls `layout()` once; `grep -oi elk examples/04-smart-city-agent/index.html` → 0. |
| 5 | One offline self-contained HTML, no CDN/network | Yes | `file://` loads; console errors 0, external requests 0 for A, B and changed. Only URL in HTML is the SVG namespace. |
| 6 | Back, Play/Pause, Next, auto-loop, speed, scrubber, dots, checklist jump | Yes | `verify.py` controls playing all `true` for A/B/changed; loop observed at 8×; keyboard Space/←/→ exercised. |
| 7 | Pause freezes every packet mid-step | Yes | Pixel diff `0.00000` over 2.2 s, 0 running animations, resume diff > 0.01 in all three builds. |
| 8 | `?step=N` and `?paused` (plus `t`) repeatable | Yes | Screenshots use `?step=i&paused&t=…`; deterministic step/timeline state. |
| 9 | Traffic kinds are data; request/response differ by shape/fill; new kind zero code | Yes | `traffic`/`edgeKinds`/`kinds` in spec; validator enforces fill/shape difference; change test added `trace` traffic+edge kind with 0 code lines. |
| 10 | Keyboard, aria labels, reduced motion | Yes | 4 aria-labelled buttons, SVG role `img`, dots `aria-current`; ArrowRight moved step 1→2, Space resumed; emulated reduced motion starts paused. |
| 11 | Entity/step additions = spec-only | Yes | Change test: 248 spec lines changed, 0 code files changed, rebuild and all checks passed. |
| 12 | Authoring intent in spec; engine decides geometry | Yes | `layer/order/ports/group/size/gap/spread/gapNode/padBottom`; no x/y in the examples; ELK positions and routes. |
| 13 | Critique loop ≤3 rounds | Yes | Documented in `SKILL.md`; screenshots inspected at Gate 2 and cold run 2 (1 round each). |
| 14 | ELK lessons built in, build throws on bad geometry | Yes | Computed layer-spanning group; FIXED_ORDER/DISTRIBUTED/partitioning/forceNodeModelOrder/individual spacing/ROOT coords; checks for card, group, edge, badge and chip overlaps. |
| 15 | Effective text ≥12 px at 1280 and 1920, no scroll | Yes | Fixed metrics + scale gate; last-step-after-11 s probe: min 12 px, 0 % under 12 px, scroll 0 px for A/B/changed. |
| 16 | Loop 45–90 s at 1× | Yes | A 61.5 s, B 45.6 s, changed 82.1 s (observed 8× equivalents 62.3 / 47.5 / 83.4 s). |
| 17 | Lean hard limits | Yes | SKILL.md 43 lines; build+layout+runtime+CSS+template+icons+metrics+validator 661 lines; largest HTML 45.4 KB; builds 264–351 ms. |
| 18 | Out of scope respected | Yes | At this run: no editor, export, sequence/UML, plugin manifest, framework, D3, GSAP or runtime layout library; archnime not modified. Per-step SVG/PNG export and the provider plugin wrappers were added after this run, on purpose (`docs/plans/PROJECT.md`); the rest is still out of scope. |
| 19 | The smart city example from evidence, generic names | Yes | `examples/04-smart-city-agent/spec.json`: 19 nodes, 22 links, 6 steps; generic smart city names, no organisation or product names. Renamed on 2026-11-30 from the evidence brief's wording; same nodes, links and steps (see "Renaming and examples"). |
| 20 | The building access example different domain, ≥8 nodes, cycle, group, not lane-aligned | Yes (claim limited) | `examples/03-building-access-policy/spec.json`: 9 nodes, 10 links, cycle access↔policy + audit→policy, layer-spanning group, mixed port sides and sizes, no lane hints. Generality beyond this example is **not** claimed. |
| 21 | verify script ported from `evidence/measure` | Yes | `scripts/verify.py`: console/network, pixel-diff pause, controls while playing, last-step text after 11 s, scroll, loop, determinism, screenshots. |
| 22 | Change test passes same checks | Yes | `tests/change-test.py`: sixth service/proxy + seventh Observability step; all six check groups true; 0.8 min. |
| 23 | Cold-start test: two fresh-agent runs with a fix between | Yes (partial) | Both runs completed; remaining guesses are story interpretation from a five-line brief, listed below. |
| 24 | Screenshots of every step, looked at; RESULT.md | Yes | `examples/04-smart-city-agent/screenshots/step-1..6.png`, `examples/03-building-access-policy/screenshots/step-1..4.png`, contact sheets, `a-changed-step7.png`; contact sheets and full-size A-3/A-5/B-2 inspected. |
| 25 | ELK EPL-2.0 documented as build-only | Yes | `package.json` devDependency; `SKILL.md` and `references/quality-gates.md` state it is not shipped. |

Nothing is marked **No**. The two partial marks are scope claims, not failed checks.

## Numbers against targets

| Metric | Target | Measured |
|---|---|---|
| `SKILL.md` lines | ≤ 150 | **43** |
| Build + layout + runtime + CSS + template (+ icons/metrics/validator) | ≤ 700 | **661** |
| Smart city / building access / changed HTML | ≤ 60 KB | **42.4 / 31.8 / 45.4 KB** |
| Build time | < 3 s | **317 / 264 / 351 ms** |
| Smallest text at 1280 / 1920 | ≥ 12 px | **12 px**, 0 % under 12 px |
| Scroll at 1280×720 | 0 px | **0 px** |
| Loop at 1× | 45–90 s | **61.5 / 45.6 / 82.1 s** |
| Pause pixel diff | < 0.0005 | **0.00000**, 0 running animations |
| Rebuild determinism | byte-identical | **3/3 identical hashes** |
| Console errors / external requests | 0 / 0 | **0 / 0** for all three builds |

Sources: `examples/*/verify.json`, `tests/change-test-output/verify.json`, `tests/change-test-output/CHANGE-RESULT.json`, `/tmp/verify-{a,b}.txt`, `/tmp/change.txt`.

## Change test

- Patch: `tests/change-test.py` applies only to `spec.json` — 6th proxy/service (`Waste`), matching gateway/hub ports, a `trace` traffic+edge kind, a new `Observability` node/link, a 7th step, checklist item, and reflow hints (`gapNode`, `padBottom`, hub height, agent order above). **0 code files changed**.
- Lines changed in spec (diff, added + removed): **248** (238 added, 10 removed) because the JSON is pretty-printed one field per line.
- Time: **0.8 min**. Final HTML 45.4 KB, loop 82.1 s, min text 12 px, 0 scroll, pause frozen, controls and determinism all pass.
- I looked at `tests/change-test-output/step-7.png`: six rows, the new Waste row, Observability card with NEW badge and pink trace packets.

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

**Fix made after run 2 (no third cold run, per the one-rerun instruction):** the run-2 legend clipping was not caught automatically, so `scripts/build.mjs` now fails when `legend` has more than 6 entries (3 rows × 2 in the 88 px footer), documented in `references/visual-language.md` and `references/quality-gates.md`. I verified the new check rejects a 7-entry spec and rebuilt/reverified all three examples.

## What failed and was fixed during development
- ELK computed agent-layer box overlapped user cards → removed the extra users compound, used `order`/`gap`; documented the trap.
- Chips touched the next row's badges; badges overlapped group titles → row gap and group padding raised, group titles moved to the bottom of ELK compounds, and a badge/chip overlap check added.
- Runtime lacked baked hop resolution → build now resolves routes to `[linkId, direction]`.
- Pause verifier never clicked Pause → fixed; text probe used subpixel width ratios and falsely reported 11.9 px → now uses SVG CTM/CSS transforms.
- Step-level badges ignored by the runtime → fixed after cold-start run 1.
- Change test initially failed on a missing `gw.tr` port, chip/badge overlap, and fit-to-viewport shrink → fixed with spec hints/reflow only.
- Parallel `verify.py` invocations timed out from Chrome contention → rerun sequentially, passed.

## Renaming and examples (2026-11-30)

The smart city example's wording was moved from the evidence brief's original scenario to a generic smart city app with plain names: app backend, integration hub, and mobility, permits, energy, payment and water services. Titles, sub-lines, captions, chips, ids and kinds changed; the 19 nodes, 22 links, 6 steps, sizes, ports and timings did not. The building access example lost its one protocol name. `tests/change-test.py` now adds a `Waste` service.

Two smaller examples were added under `examples/`: `01-monolith-to-services` (the basic one, used in the README and the schema reference) and `02-batch-to-streaming`. Both built on the first attempt; pacing was then tuned three times to bring the loop above 45 s.

One defect was found and fixed: a link's `from_step` was baked under a key the runtime did not read, so a link appeared as soon as both its nodes existed. No example had exposed it until `02-batch-to-streaming`. `scripts/build.mjs` now bakes it as `from` (one line, no line added) and `tests/examples.test.mjs` holds it. The building access example's replay link is now hidden until step 4, as its spec says.

The numbers earlier in this file are the original measured run. Rerun of all five builds after these changes, on a different machine, so build times are not compared:

| Metric | The smart city example | The building access example | Changed | monolith-split | batch-to-streaming |
|---|---|---|---|---|---|
| HTML | 42.3 KB | 31.8 KB | 45.2 KB | 30.5 KB | 30.5 KB |
| Loop at 1× (observed at 8×) | 61.5 s (62.3) | 45.6 s (47.4) | 82.1 s (83.2) | 45.1 s (46.0) | 47.3 s (49.1) |
| Smallest text at 1280 / 1920 | 12 / 12 px | 12 / 12 px | 12 / 12 px | 12 / 12 px | 12 / 12 px |
| Scroll at 1280×720 | 0 px | 0 px | 0 px | 0 px | 0 px |
| Pause pixel diff | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| Controls while playing | pass | pass | pass | pass | pass |
| Console errors / external requests | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Rebuild determinism | identical | identical | identical | identical | identical |

I looked at the regenerated contact sheets for the smart city example and both examples. The cold-start runs were not rerun. Step-level `appear` and `ghost` lists are accepted by the validator and described in the schema, but the runtime does not use them; this is recorded in `TODO.md` and was not changed.

## Light and dark themes (2026-11-30)

Every colour is now a CSS variable with a dark and a light value; spec colours are the dark values and the build derives the light ones. Nothing in the layout changed. Rerun of all four examples: every earlier check still passes, both themes apply from the URL, the button switches, and the light page is lighter (mean grey 243 against 23 on the first example).

| Example | HTML | Loop at 1× | Smallest text | Pause diff |
|---|---|---|---|---|
| 01-monolith-to-services | 34.3 KB | 45.1 s | 12 px | 0.0 |
| 02-batch-to-streaming | 34.2 KB | 47.3 s | 12 px | 0.0 |
| 03-building-access-policy | 35.9 KB | 45.6 s | 12 px | 0.0 |
| 04-smart-city-agent | 46.7 KB | 61.5 s | 12 px | 0.0 |
| change test | 49.7 KB | 82.1 s | 12 px | 0.0 |

Build and runtime code is 701 lines against the limit of 1000 (raised from 700 for this feature). I looked at the light screenshots of the first and fourth examples and the dark contact sheet of the fourth. Text contrast in light mode was not measured by the verifier; only the derived colours are tested for 3:1. A fourth checklist row is clipped in the footer of the fourth example in both themes; this was already so before themes and is recorded in `TODO.md`.

## Shapes, flows, state machines and sequence diagrams (2026-11-30)

Added: seven node shapes, labels on links, a top-to-bottom direction, journeys by link id, and a sequence-diagram layout. Three new examples; examples 01 to 03 now use shapes. Rerun of all seven in both themes:

| Example | HTML | Loop at 1× | Smallest text | Scroll | Pause diff |
|---|---|---|---|---|---|
| 01-monolith-to-services | 36.4 KB | 45.1 s | 12 px | 0 px | 0.0 |
| 02-batch-to-streaming | 36.3 KB | 47.5 s | 12 px | 0 px | 0.0 |
| 03-building-access-policy | 38.0 KB | 45.6 s | 12 px | 0 px | 0.0 |
| 04-smart-city-agent | 48.7 KB | 61.5 s | 12 px | 0 px | 0.0 |
| 05-refund-process-flow | 35.6 KB | 63.8 s | 12 px | 0 px | 0.0 |
| 06-order-state-machine | 33.2 KB | 47.8 s | 12 px | 0 px | 0.0 |
| 07-checkout-sequence | 34.5 KB | 51.7 s | 12 px | 0 px | 0.0 |

Controls, offline loading, identical rebuilds and both themes pass on all seven; the change test passes (51.7 KB, 577 px high). Build and runtime code is 764 lines against the limit of 2000.

What it took: the process flow failed the text-size check twice (1551 px, then 1295 px wide) and was reflowed by dropping a node and narrowing cards. The state machine failed it twice (900 px, then 797 px high) because two linked states cannot share a row; it was reduced from eight states to six on four rows. The sequence diagram built on the first attempt. Pacing was tuned on the state machine (three rounds) and the sequence diagram (one).

Two defects were found and fixed: south and north ports were ordered right to left, and a badge on the top card was cut off when the drawing filled the height. The second fix made the change test's six rows 5 px too tall, so its added card now has one sub-line.

I looked at light screenshots of the new examples' key steps, the state machine contact sheet, the sequence diagram's dark contact sheet, and one step each of examples 02 and 03 with shapes.

Not done or not claimed: sequence diagrams have no activation bars, alt/loop frames or notes; `cloud` and `document` shapes are used in one example each and `device` in two; shapes were not checked for text overflow beyond the validator's width rule; group titles are partly hidden behind the last card when `padBottom` is under about 16 (seen in the change test output, and already so before; recorded in `TODO.md`).

## Not tested / not claimed
- Firefox, Safari, viewports below 1280 px, real 1× wall-clock loop (loop length is summed and cross-checked at 8×), full frame-by-frame visual review (one frozen time per step was inspected).
- Arbitrary free-form graphs beyond the building access example; the building access example is evidence for a cycle/group/mixed ports, not proof for every graph.
- GIF export and an editor UI — out of scope and not added. Other diagram types were out of scope at this run; process flows, state machines and sequence diagrams were added on 2026-11-30 (see below). Per-step SVG and PNG export and the provider plugin wrappers came after this run and are covered by `tests/export.test.mjs` and `tests/plugin-folder.test.mjs`, not by the measurements above.
- The source report had one run per option and a more prescriptive hybrid brief; its ranking is treated as a direction, not proof.
