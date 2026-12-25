# RESULT — arch-storyboard skill

This file has two parts: the source checkout, measured on 2026-12-25 for version 1.6.0, and the history behind it, including the original run of 2026-11-29 with its figures unchanged.

## Current state (2026-12-25, version 1.6.0)

Forty-five examples, each rebuilt and run through `scripts/verify.py` in headless Chrome on Windows at 1280 px, in the light and the dark theme. Every one passes every hard gate (`"ok": true`, `"failed": []` in its `verify.json`). Two examples tell several stories; there every story passes the gates by itself, and the table gives its shortest and its longest loop.

| Example | Diagram | HTML | Loop at 1× | Opens | Smallest text | Page scroll | Pause diff |
|---|---|---|---|---|---|---|---|
| 01-monolith-to-services | Architecture | 79.4 KB | 45.1 s | fit | 12 px | 0 px | 0.0 |
| 02-batch-to-streaming | Architecture | 78.2 KB | 47.4 s | fit | 12 px | 0 px | 0.0 |
| 03-building-access-policy | Architecture | 80.0 KB | 56.5 s | fit | 12 px | 0 px | 0.0 |
| 04-smart-city-agent | Architecture | 99.4 KB | 62.0 s | natural size | 12 px | 0 px | 0.0 |
| 05-refund-process-flow | Process flow | 77.5 KB | 65.7 s | fit | 12 px | 0 px | 0.0 |
| 06-order-state-machine | State machine | 75.1 KB | 47.8 s | fit | 12 px | 0 px | 0.0 |
| 07-checkout-sequence | Sequence | 76.7 KB | 51.7 s | fit | 12 px | 0 px | 0.0 |
| 08-release-pipeline | Architecture | 74.7 KB | 47.0 s | fit | 12 px | 0 px | 0.0 |
| 09-retry-sequence | Sequence | 76.3 KB | 47.0 s | fit | 12 px | 0 px | 0.0 |
| 10-project-timeline | Timeline | 76.3 KB | 48.0 s | fit | 12 px | 0 px | 0.0 |
| 11-shop-data-model | Entity | 74.2 KB | 46.5 s | fit | 12 px | 0 px | 0.0 |
| 12-payment-classes | Class | 75.4 KB | 54.2 s | fit | 12 px | 0 px | 0.0 |
| 13-support-handoff | Swimlane | 74.7 KB | 75.5 s | fit | 12 px | 0 px | 0.0 |
| 14-deployment-regions | Deployment | 79.3 KB | 84.0 s | fit | 12 px | 0 px | 0.0 |
| 15-product-areas | Tree | 76.3 KB | 47.8 s | fit | 12 px | 0 px | 0.0 |
| 16-mind-map | Mind map | 75.7 KB | 56.3 s | fit | 12 px | 0 px | 0.0 |
| 17-circuit-breaker | State machine | 73.6 KB | 42.3 s | fit | 12 px | 0 px | 0.0 |
| 18-oauth-login | Sequence | 76.5 KB | 55.8 s | fit | 12 px | 0 px | 0.0 |
| 19-iot-telemetry | Architecture | 78.3 KB | 45.7 s | fit | 12 px | 0 px | 0.0 |
| 20-hospital-triage | Swimlane | 75.7 KB | 70.5 s | fit | 12 px | 0 px | 0.0 |
| 21-k8s-deployment | Deployment | 75.3 KB | 57.6 s | fit | 12 px | 0 px | 0.0 |
| 22-library-model | Entity | 75.4 KB | 59.9 s | fit | 12 px | 0 px | 0.0 |
| 23-observer-pattern | Class | 76.4 KB | 81.5 s | natural size | 12 px | 0 px | 0.0 |
| 24-migration-timeline | Timeline | 78.2 KB | 55.2 s | fit | 12 px | 0 px | 0.0 |
| 25-org-chart-tree | Tree | 75.9 KB | 54.0 s | fit | 12 px | 0 px | 0.0 |
| 26-ticketing-model | Entity | 74.9 KB | 63.1 s | fit | 12 px | 0 px | 0.0 |
| 27-command-undo | Class | 74.6 KB | 41.8 s | fit | 12 px | 0 px | 0.0 |
| 28-saas-platform | Architecture | 78.0 KB | 72.1 s | fit | 12 px | 0 px | 0.0 |
| 29-cache-aside | Sequence | 75.6 KB | 28.4 s | fit | 12 px | 0 px | 0.0 |
| 30-learning-rust | Mind map | 79.0 KB | 75.8 s | fit | 12 px | 0 px | 0.0 |
| 31-pull-request-review | Swimlane | 74.7 KB | 59.9 s | fit | 12 px | 0 px | 0.0 |
| 32-password-reset | Sequence | 74.7 KB | 21.1 s | fit | 12 px | 0 px | 0.0 |
| 33-conference-plan | Timeline | 78.8 KB | 53.4 s | fit | 12 px | 0 px | 0.0 |
| 34-library-classes | Class | 75.6 KB | 71.4 s | fit | 12 px | 0 px | 0.0 |
| 35-data-platform | Architecture | 78.7 KB | 46.4 s | natural size | 12 px | 0 px | 0.0 |
| 36-request-lifecycle | Architecture | 75.0 KB | 38.1 s | fit | 12 px | 0 px | 0.0 |
| 37-retail-schema | Entity | 77.7 KB | 53.1 s | fit | 12 px | 0 px | 0.0 |
| 38-payment-saga | Sequence | 75.0 KB | 22.1 s | fit | 12 px | 0 px | 0.0 |
| 39-download-states | State machine | 76.5 KB | 50.6 s | natural size | 12 px | 0 px | 0.0 |
| 40-chat-agent | Architecture | 77.8 KB | 40.3 s | fit | 12 px | 0 px | 0.0 |
| 41-agent-c4-levels | Architecture (C4) | 83.0 KB | 61.6 s | fit | 12 px | 0 px | 0.0 |
| 42-agent-decision-loop | Process flow and state machine | 79.1 KB | 46.7 s | fit | 12 px | 0 px | 0.0 |
| 43-agent-token-hops | Architecture | 78.3 KB | 53.5 s | fit | 12 px | 0 px | 0.0 |
| 44-shop-stories | Architecture, 4 stories | 88.9 KB | 12.9–21.6 s a story | fit | 12 px | 0 px | 0.0 |
| 45-calm-shop | Architecture from a CALM file, 3 stories | 84.0 KB | 3.9–17.2 s a story | fit | 12 px | 0 px | 0.0 |
| change test (04 plus a sixth service and a seventh step) | Architecture | 102.4 KB | 78.3 s | natural size | 12 px | 0 px | 0.0 |

On all forty-five: Back, Next and jumps work while playing; 0 console errors and 0 external requests from `file://`; two rebuilds hash the same as the delivered page; both themes apply from the URL, the button switches and the header controls follow; the boundaries tried (up to three per page) fold and expand; no exported frame cuts text or a boundary. Text is 12 px at 1920 px as well. Four examples are a little larger than the stage and open at natural size; following the packet applies to one of them (`35-data-platform`) and is also verified on `tests/fixtures/large-diagram.json`, in CI on every push. The two examples with stories also passed in Firefox and in WebKit, on the same machine and day: every gate except the rebuild check, which does not depend on the browser, and in WebKit with a browser of its own for each page.

| Limit | Target | Now |
|---|---|---|
| Build and runtime code (build, layout, runtime, CSS, template, theme, metrics, validator, closed boundaries and journey resolver) | ≤ 2000 lines | 1939 (1784 in 1.5.0; the 1835 given then also counted `closed-check.mjs`) |
| Every file in `scripts/` except `verify.py`, with the diagram-type modules and the tooling | not limited | 5868 |
| `SKILL.md` | ≤ 150 lines | 61 |
| Largest example page | ≤ 100 KB; 150 KB with stories; 250 KB with the 3D view | 83.0 KB (41); 88.9 KB with stories (44); 99.4 KB with the 3D view and voice (04) |
| Loop at 1× | 45–90 s (a target, not a gate) | 21.1–84.0 s; seven short ones are under 45 s (17, 27, 29, 32, 36, 38, 40); the stories of 44 and 45 take 3.9–21.6 s each |
| Node tests | all pass | 908 of 909, on a fresh copy with LF files and on one with CRLF files; the one skipped needs symlinks, which this Windows machine does not allow |

The code limit was 700 lines at the original run (661 used). It was raised to 1000 for themes and to 2000 for shapes, flows and sequence diagrams; both raises are in the CHANGELOG. The page limit was 60 KB until the page gained boundary folding, packet following, the picture modes and the screen-reader outline; the pages grew from about 37 KB to about 51 KB, and the largest example passed 60 KB. In 1.6.0 every page grew by about 9 KB for the card panel, the links to a card and the route of a step in words; examples 04 and 14 grew more, because they also carry the 3D view.

Since the figures of 2026-11-30 the verifier gained an exit code and a `failed` list, and the validator a structural pass: 50,085 mutated specs produced no crash, and 720 mutated specs that were still valid all built and loaded with no page error.

Evidence: `examples/*/verify.json`, `examples/*/screenshots/` (light) and `screenshots/dark/`, `tests/change-test-output/`.

## Engineering review after 1.2.1

### Diagram correctness

In the original builder, the last declared edge for an unordered node pair won every lookup. That sent an access request backwards over the reply wire in example 03. In example 13, the final successful hand-off used the return path labelled “not solved”. Both pages passed offline and visual checks because the wires existed. The updated validator resolves each hop once, before layout. It checks the step's visibility, prefers the declared direction and reports ambiguous parallel links. The player consumes those same hops.

| Example | Previous loop | Corrected loop | Regression check |
|---|---:|---:|---|
| Building access | 47.8 s | 56.5 s | Requests use `a_p` and the return uses `p_a` even after reversing link order |
| Support hand-off | 82.3 s | 75.5 s | The final hop uses `l8` to reach Done |

Three examples retain one crossing each, in batch-to-streaming, building access and refund processing. No example gained a crossing. Geometry checks cannot establish that a path expresses the author's intent. Use explicit link ids to distinguish same-direction alternatives.

### Authoring and review

The old schema test inspected field names and skipped type-specific requirements. A Draft 7 check of the previous schema rejected examples 10–16 because those diagrams compute card sizes or supply empty subtitles. The suite now compiles the shipped schema with Ajv and validates every example. The CLI still checks relationships between ids, step visibility, layout and timing references. Ajv is a test dependency only.

The default comparison remains focused on diagram parts. Use `diff --full --json` when captions, journeys, settings or ordering matter. Steps are positional, so inserting one can change several reported positions. The comparison reports authored fields and does not predict the rendered layout.

### Verification and remaining risks

- A rebuild that changes the HTML now clears the prior verification verdict. Tests also compare each committed page against a fresh build so keyboard tests cannot silently exercise older code.
- Browser checks exercised keyboard focus, folded groups, step descriptions, pause, restart and the offline page. The accessibility assertions inspect the DOM and keyboard behavior. A manual screen-reader session remains separate.
- The production audit returned zero findings. The development audit reported 15 moderate and one high through the OpenCode dependency chain. See TASK-091 in the repository backlog. No transitive major versions were forced.

## History

### Naming

The original run called its two test inputs "fixture A" and "fixture B". They are now `examples/04-smart-city-agent` and `examples/03-building-access-policy`; the text below uses the new names. The smart city example's wording was moved on 2026-11-30 from the evidence brief's original scenario to generic names (app backend, integration hub, and mobility, permits, energy, payment and water services); its 19 nodes, 22 links, 6 steps, sizes, ports and timings did not change.

### Changes on 2026-11-30

- **Examples.** One `examples/` folder, ordered from simplest to fullest; `01` and `02` were added as small architecture stories, `05` to `07` for the new diagram types. `tests/` holds only test code and the change test's output.
- **Light and dark themes.** Every colour is a CSS variable with a dark and a light value; spec colours are the dark values and the build derives the light ones with 3:1 contrast on a white card. The layout did not change.
- **Shapes, flows, state machines, sequence diagrams.** Seven node shapes drawn inside the card box, labels on links, a top-to-bottom direction, journeys by link id, and a sequence layout that needs no ELK.
- **What it took.** The process flow failed the text-size check twice (1551 px, then 1295 px wide) and was reflowed by dropping a node and narrowing cards. The state machine failed it twice (900 px, then 797 px high) because two linked states cannot share a row; it went from eight states to six on four rows. The sequence diagram and examples `01` and `02` built on the first attempt. Pacing was tuned on four examples (`01`, `02`, `06`, `07`) to bring the loop above 45 s.
- **Defects found by the new examples and fixed.** A link's `from_step` was baked under a key the runtime did not read, so a link showed as soon as both its nodes existed. Ports on the south and north sides were ordered right to left. A badge on the top card was cut off when the drawing filled the height; that fix made the change test's six rows 5 px too tall, so its added card now has one sub-line.
- **Looked at.** Light and dark screenshots of examples `01` and `04`, the key steps of `05` to `07`, the contact sheets of `06` (light) and `07` (dark), and one step each of `02` and `03` with shapes. The cold-start runs were not repeated.

### Original run (2026-11-29)

Built at `~/.pi/agent/skills/arch-storyboard/` (the working directory is a symlink to it). Evidence source: `github.com/bassemZohdy/tech-reports`, branch `animated-diagram-technology-choice`, folder `reports/animated-diagram-technology-choice`, read in the required order (README → `evidence/SPEC.md` → `evidence/hybrid/after` → `evidence/measure`). No facts were reconstructed from memory.

The figures in this section are from that run and were not updated. It had two test inputs, a 700-line code limit and a dark theme only.

#### Requirements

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
| 19 | The smart city example from evidence, generic names | Yes | `examples/04-smart-city-agent/spec.json`: 19 nodes, 22 links, 6 steps; generic smart city names, no organisation or product names. Renamed on 2026-11-30 from the evidence brief's wording; same nodes, links and steps (see "Naming"). |
| 20 | The building access example different domain, ≥8 nodes, cycle, group, not lane-aligned | Yes (claim limited) | `examples/03-building-access-policy/spec.json`: 9 nodes, 10 links, cycle access↔policy + audit→policy, layer-spanning group, mixed port sides and sizes, no lane hints. Generality beyond this example is **not** claimed. |
| 21 | verify script ported from `evidence/measure` | Yes | `scripts/verify.py`: console/network, pixel-diff pause, controls while playing, last-step text after 11 s, scroll, loop, determinism, screenshots. |
| 22 | Change test passes same checks | Yes | `tests/change-test.py`: sixth service/proxy + seventh Observability step; all six check groups true; 0.8 min. |
| 23 | Cold-start test: two fresh-agent runs with a fix between | Yes (partial) | Both runs completed; remaining guesses are story interpretation from a five-line brief, listed below. |
| 24 | Screenshots of every step, looked at; RESULT.md | Yes | `examples/04-smart-city-agent/screenshots/step-1..6.png`, `examples/03-building-access-policy/screenshots/step-1..4.png`, contact sheets, `a-changed-step7.png`; contact sheets and full-size A-3/A-5/B-2 inspected. |
| 25 | ELK EPL-2.0 documented as build-only | Yes | `package.json` devDependency; `SKILL.md` and `references/quality-gates.md` state it is not shipped. |

Nothing is marked **No**. The two partial marks are scope claims, not failed checks.

#### Numbers against targets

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

#### Change test

- Patch: `tests/change-test.py` applies only to `spec.json` — 6th proxy/service (`Waste`), matching gateway/hub ports, a `trace` traffic+edge kind, a new `Observability` node/link, a 7th step, checklist item, and reflow hints (`gapNode`, `padBottom`, hub height, agent order above). **0 code files changed**.
- Lines changed in spec (diff, added + removed): **248** (238 added, 10 removed) because the JSON is pretty-printed one field per line.
- Time: **0.8 min**. Final HTML 45.4 KB, loop 82.1 s, min text 12 px, 0 scroll, pause frozen, controls and determinism all pass.
- I looked at `tests/change-test-output/step-7.png`: six rows, the new Waste row, Observability card with NEW badge and pink trace packets.

#### Cold-start runs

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

#### What failed and was fixed during development
- ELK computed agent-layer box overlapped user cards → removed the extra users compound, used `order`/`gap`; documented the trap.
- Chips touched the next row's badges; badges overlapped group titles → row gap and group padding raised, group titles moved to the bottom of ELK compounds, and a badge/chip overlap check added.
- Runtime lacked baked hop resolution → build now resolves routes to `[linkId, direction]`.
- Pause verifier never clicked Pause → fixed; text probe used subpixel width ratios and falsely reported 11.9 px → now uses SVG CTM/CSS transforms.
- Step-level badges ignored by the runtime → fixed after cold-start run 1.
- Change test initially failed on a missing `gw.tr` port, chip/badge overlap, and fit-to-viewport shrink → fixed with spec hints/reflow only.
- Parallel `verify.py` invocations timed out from Chrome contention → rerun sequentially, passed.

## Not tested / not claimed

- Safari itself and browsers on phones (five pages run through the same gates in Firefox and in WebKit, the engine of Safari, on every push), a text-size gate below 1280 px (narrower widths have layout tests for the controls only), real 1× wall-clock loop (loop length is summed and cross-checked at 8×), full frame-by-frame visual review (one frozen time per step was inspected).
- Text contrast in the light theme is not measured by the verifier; only the derived kind, link and packet colours are tested for 3:1.
- Shapes are checked for text width by the validator, not for text overflowing a curved edge. `cloud` and `document` are used in one example each.
- Sequence diagrams have no notes. Activation bars and alt/loop/opt frames were added after this run (`FEAT-027`), with the verifier and tests as their evidence.
- Arbitrary free-form graphs beyond the examples; the building access example is evidence for a cycle, a group and mixed ports, not proof for every graph.
- The earlier open defects (step-level `appear`/`ghost` ignored, a clipped fourth checklist row, a group title hidden by tight `padBottom`) were fixed after this run and are covered by `tests/step-appear-ghost.test.mjs` and `tests/footer-title.test.mjs`; they are no longer in `TODO.md`.
- An editor UI — out of scope and not added. GIF export was out of scope during the original run and was added afterwards as `scripts/gif.py`; its frames are checked by the `exports` gate. Class, entity-relationship, swimlane, deployment, tree and timeline diagrams were added after the original run, each with its own example and tests. Per-step SVG and PNG export and the provider plugin wrappers are covered by `tests/export.test.mjs` and `tests/plugin-folder.test.mjs`, not by the measurements above.
- The source report had one run per option and a more prescriptive hybrid brief; its ranking is treated as a direction, not proof.
