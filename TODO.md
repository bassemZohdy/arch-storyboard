# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 142.

## Example campaign (goal: new examples, then build, verify, criticise, improve the skill)

Each example is built, verified and screenshot-reviewed; every defect or doc gap found becomes a task here and is fixed one by one.

- [x] **TASK-098** (example): `17-circuit-breaker` — state machine with a self-loop and return transitions. Finding: with no ports the self-loop shares a corner with the return arrowhead and the Open/Half-open pair overlap; hand-authored N/S ports fix it → TASK-105.
- [x] **TASK-099** (example): `18-oauth-login` — sequence diagram with `opt` and `alt` frames, a phase and a cloud participant. Findings → TASK-110, 111, 112, 113.
- [x] **TASK-100** (example): `19-iot-telemetry` — layered architecture with devices, a queue, two spanning groups and fan-in bundling. Findings → TASK-108, 109, 114.
- [x] **TASK-101** (example): `20-hospital-triage` — swimlane with four lanes and stacked rows.
- [x] **TASK-102** (example): `21-k8s-deployment` — deployment with three nesting levels.
- [x] **TASK-103** (example): `22-library-model` — entity diagram with many-to-many, `0..1`, `UK` and a self-reference.
- [x] **TASK-104** (example): `23-observer-pattern` — class diagram with abstract, interface and enum.
- [x] **TASK-105** (docs): document the state-machine recipe (self-loop on two N ports, return transition on N/S ports) in `references/layout-hints.md` and the `SKILL.md` flows rule; consider a build warning when a self-loop or a two-way pair is drawn without ports.
- [x] **TASK-106** (example): `24-migration-timeline` — timeline with parallel rows, axis labels and many dependencies.
- [x] **TASK-107** (example): `25-org-chart-tree` — tree four levels deep.
- [x] **TASK-108** (fix): the chip/badge build check tried every chip text of the spec on every node that has any chip, so a valid spec could fail and the error named a chip that was never on that node. It now checks a node's own chips. Test in `tests/build-checks.test.mjs`.
- [x] **TASK-109** (fix): a badge on the top card of a `spanLayers` group covered the group title. The group box now leaves 12 px more at the top when a member carries a badge. Test in `tests/build-checks.test.mjs`.
- [x] **TASK-110** (docs): "about 12 messages fit" is wrong with phases and frames: 11 messages with two phases are 621 px high (over the 588 px stage), with one phase 587 px. State the budget as messages plus 34 px per phase in `SKILL.md` and `references/spec-schema.md`, and warn in `validate` when the estimate passes the stage.
- [x] **TASK-111** (fix): in natural-size mode a paused jump to a step (dot, Next, `?step=N`) leaves the scroll where it was, so the new content can sit below the fold. Scroll the first moving or new part of the step into view when the step opens, unless the user scrolled by hand.
- [x] **TASK-112** (fix): the footer checklist rows are cramped: the outline of the current item touches the text (every example with a checklist).
- [x] **TASK-113** (fix): a sequence frame's tab touches the arrowhead of the first message inside the frame when that message ends at the lifeline under the tab.
- [x] **TASK-114** (feature): only 11 icon names exist; add the common ones for architecture (`database`, `cloud`, `user`, `gear`, `building`, `server`) so `kinds` and `groups` can use them, and list them in the validator error.
- [x] **TASK-115** (fix): a boundary title wider than its box ran into the fold caret (a narrow namespace in `21-k8s-deployment`). ELK groups now get a minimum width for their title row; a span-layers group whose members make a narrower box fails the build with the width it needs. Tests in `tests/build-checks.test.mjs`.
- [x] **TASK-116** (improve): `validate` stops at the first text that does not fit, so sizing a whole spec takes one run per node (`20-hospital-triage` took five). Report every text-fit failure in one run (`--json` already has a list of problems).
- [x] **TASK-117** (improve): the swimlane build error for a link label that touches a card says "change layer/order hints", but a swimlane has neither; it should say to raise `gap` (and how wide the label needs).
- [x] **TASK-121** (improve): tree and entity honour `direction: "DOWN"`; a mind map plus DOWN fails with a clear message; sequence, timeline and swimlane warn that `direction` is ignored. Tests in `tests/tree.test.mjs`, `tests/warnings.test.mjs`.
- [x] **TASK-123** (fix): found by `layout-quality` on examples 17, 21, 22: an arrowhead run of 10 px. `lengthenEnd` now handles self-loops (far side moves out), a sub-pixel stagger on the last segment, and bends that run against the arrow; compound groups get their own inter-layer gap (`gapLayer`, default 36) so a link inside a group has room for its arrowhead.
- [x] **TASK-122** (chore): package, full `npm test` (378 pass), `verify-all` (25 examples; 14 and 21 re-verified after narrowing their cards), CHANGELOG/HANDOFF/README updated.
- [x] **TASK-124** (fix): the `follow` gate treated a 46 px overflow as followable although the follower scrolls only as far as needed; it now applies from 80 px. Examples 14 and 21 were narrowed to open in fit mode after the compound layer gap grew.
- [x] **TASK-126** (example): `26-ticketing-model` — entity diagram with `direction: "DOWN"`; verified, no new defect (Order sits 20 px higher than Venue, cosmetic).
- [x] **TASK-127** (example): `27-command-undo` — class diagram with `direction: "DOWN"`; found that a link with a start marker (UML triangle or diamond) could leave only 10 px of line under it, so the marker overlapped the first bend. Fixed in `layout.mjs` (start-marker ends are lengthened like arrowheads) and `layout-quality.test.mjs` now checks start segments.
- [x] **TASK-128** (example): `28-saas-platform` — 16-node layered diagram with three groups (one spanning layers, two single-layer), ext cloud cards and a mixed-kind fan-out. Found: a bundled trunk of mixed kinds overlaps over long runs. A validator warning was tried and dropped (it fired on `19-iot-telemetry`, where the trunk splits at once); documented in `layout-hints.md` and solved with ports on `orders`. TASK-116 paid off here: one run listed all six misfit cards.
- [x] **TASK-129** (fix): ELK left a 0.3 px dogleg before an arrowhead (`28-saas-platform` links `w_c`, `m_c`), splitting the final run in two so it measured 15 px; `lengthenEnd` joins such collinear runs first.
- [x] **TASK-130** (example + fix): `29-cache-aside` — sequence with nested `alt` and `loop` frames and two self-messages. Found: (a) a frame is a box from its first to its last message, so a message between them that it does not list is drawn inside it and nothing warned (the existing `07-checkout-sequence` alt frame wrapped payment and receipt; fixed there); `validate` now warns and the docs say so; (b) nested frames drew on one outline; an inner frame is now inset 6 px and an outer one closes below it.
- [x] **TASK-134** (example + fixes): `31-pull-request-review` — swimlane with a rework loop (changes requested → push fixes → CI again). Found five things: (a) `row` in a swimlane stacks steps, but I used it as progress and got a 1180 px lane with no warning; `validate` now warns when a row has no step above it anywhere in the lane; (b) a link that closes a cycle pushed every step of the loop right on each pass (7 steps drew 2528 px wide): `assignLayers` now skips back edges found by depth-first search; (c) a link label sat on the rework link and failed the build with advice (`raise gap`) that could not help: swimlane labels now slide along their link until clear; (d) the label of a link could cover a lane's fold button and block the click: edge labels no longer take pointer events; (e) the build's card/link advice still talked of layer hints for a swimlane (TASK-136).
- [x] **TASK-141** (example + gate fix): `35-data-platform` — 20-node layered diagram, 7 layers, first example that opens in natural mode (scale 0.87, 198 px of horizontal scroll) and so exercises the follow gate. The gate failed it: it waited 6 s, but a wide picture scrolls only when the packet nears the far end (the page itself followed to 198 px). The gate now waits up to 20 s. Also seen: a same-layer link (catalog to lakehouse) moves its target to the next column, so `layer` hints are overridden by links inside one layer.
- [x] **TASK-140** (chore): `verify-all` on the final code (route bounds, timeline hops, phase titles, swimlane loops): 34 of 34 pass; 425 tests pass.
- [x] **TASK-139** (example + fix): `34-library-classes` — class diagram, `direction: "RIGHT"`, a loop of associations (member → loan → copy → book → member) plus a second small loop. Found: the view was computed from cards, groups and labels only, so routes that loop round the outside of every card were cropped (left edge, top edge). `22-library-model` (self-reference loop) and `28-saas-platform` (top route) were clipped too and nobody saw it. The view now includes every route; `layout-quality.test.mjs` checks all examples.
- [x] **TASK-138** (example + fixes): `33-conference-plan` — 13-task timeline in 8 rows with 12 dependencies. Found: (a) two links drew their vertical hop 3 px apart, one on top of the other (`timeline.mjs` placed each hop at the middle of its span); hops, and the legs of back-to-back links, now slide sideways until 8 px clear; (b) a link between two touching bars of one row was 0 px long, so no arrow showed: `validate` warns and says to leave 0.4 units; (c) the `link crosses card` build error now speaks of rows for a timeline; the wording lives in the registry as `fixHints` (`types.test.mjs` forbids naming a type in `build.mjs`). Tests in `timeline.test.mjs`, `warnings.test.mjs`.
- [x] **TASK-137** (example + fix): `32-password-reset` — sequence with two phases and status chips on the actors; verified. Found: the first message label under a phase title overlapped the title's last letters (label top 15 px below the band, title baseline 18); phase titles now sit 5 px higher, with a test.
- [x] **TASK-136** (improve, no dedicated test: the failing layout is hard to build on purpose; `verify-all` 31 of 31 pass): `link crosses card` and `cards overlap` build errors name layer/order hints even for a swimlane, which has none; use the swimlane wording (`gap`, lanes).
- [x] **TASK-133** (chore): `verify-all` on the final code (frame, estimate and arrow-run changes, 30 examples): 30 of 30 pass; 402 tests pass.
- [x] **TASK-132** (example): `30-learning-rust` — 24-node mind map, four levels, five branches, built up over three steps; verified (75.8 s loop after tightening pacing), no skill defect found.
- [x] **TASK-131** (fix): the sequence height estimate counted a closing self-message 5 px too tall (warned at 591 px when the page measured 586 and fitted).
- [x] **TASK-125** (done: 26, 27, 28; `verify-all` on the final code: 28 of 28 pass, 392 tests pass). Ideas not yet built, for the next round: layered diagram near the density budgets, a sequence with a `loop` frame and self-messages, entity and class diagrams with `direction: "DOWN"`.
- [x] **TASK-118** (chore): a `scripts/rebuild-examples.mjs` that rebuilds every example and exits 1 on the first build failure; the shell loop in `HANDOFF.md` hid a failing build behind a later green line this session.
- [x] **TASK-119** (check): the 12 `arch-storyboard init` templates all validate with `--strict`, build and pass every verify gate, and sit in the 45–90 s loop target (45.1 to 82.4 s). No template defect.
- [x] **TASK-120** (fix): natural mode stretched a picture narrower than the stage to the stage width (`23-observer-pattern`: 980 px wide stretched to 1280, so 589 px tall became 764 and scrolled, and the `follow` gate failed). Natural mode is now 1:1 and centred. Test in `tests/reveal.test.mjs`.

## Open

- [ ] **TASK-089** (docs): Fill the empty notes of the v1.2.0 GitHub release: paste the `[1.2.0]` section of `CHANGELOG.md` into https://github.com/bassemZohdy/arch-storyboard/releases/tag/v1.2.0. The release was created by hand to make the tag, before the workflow could fill in an existing release. Do not re-run that old release run; it uses the workflow file from the tag and would fail at the publish step. Check: the release page shows the notes.
- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video or GIF export.
- Search, zoom and perspectives; Dagre and force layouts.
- Static diagrams with no story in steps.
