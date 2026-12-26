# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.7.0] - 2026-12-26

### Added

- **TASK-197.3** — A second file over a CALM timeline: `calm` may name the timeline, and the file gives it a title, colours, card and link texts, and own titles and captions for the steps, each named by its moment (`"steps": [{ "moment": "v2", "title": "…" }]`). What comes, changes and goes stays in the CALM files: fields that would change it are refused.
- **TASK-197.2** — A CALM timeline file is the input to `validate`, `build`, `export`, `verify` and `diff`: each moment is one step, every part of every moment is drawn in its place, and a part that arrives is NEW, one that changes is CHANGED and one that goes is GONE. The architectures are read from the paths of the moments and merged by their unique-ids and wire ends; flows are not played. Refusals name the timeline's own path.
- **TASK-197** — A link or a boundary that is not shown in some steps: `hidden: [steps]`. It wins over `ghost`, `from_step` and `from`, and a journey may not travel a hidden link in its step. The badge `gone` (GONE, a dashed red outline, the card dimmed) for a card that is removed; it is put in the step's `ghost` list. A folded boundary that a step hides or has not reached shows its cards, and folds again when it returns.
- **TASK-195** — A flow of a CALM file as a sequence diagram: `"diagram": "sequence"` in the second file. The parts of the flow become participants and each transition a message, answers included. A description that is too long for its arrow is replaced by the number of the transition; short labels are written under `links` by message id (`t4`).
- **TASK-196** — CALM flows that are kept in files of their own: `"flows": ["refund.flow.json"]` in the second file, next to `calm`. They play after the flows of the architecture and work like them in stories, steps and sequence diagrams. A problem in a flow file is reported with that file's name. `flows` or `parts` in a spec without `calm` gets a warning.

### Fixed

- **TASK-197** — The empty heading LEGEND is gone from pages without traffic, the card panel names a boundary only in the steps that show it, and a boundary that the reader folded shows its cards in the steps that do not draw the boundary.

## [1.6.0] - 2026-12-25

### Added

- **TASK-182** — Several stories on one diagram: `stories: [{id, title, group, about, steps}]` in place of `steps`, for layered and deployment diagrams. The page gets a menu of stories; the step buttons, a list of step titles, Home, End and Loop follow the chosen one, only its links are drawn, and Next and Back go on into the next or previous story. `?story=ID&step=N` opens one, and the card panel names the other stories that use a card. `layer` may be left out: the build places the cards, and a boundary gets rows of its own. `export` writes one folder per story, `--story ID` picks one (also for the document profile and `gif.py`), and `verify.py` judges each story. The page limit is 150 KB with `stories`. New: `init stories` and example 44.
- **TASK-182** — A `failed` badge, in every diagram: a red outline and a red FAILED badge that stay on the card until the end of the story, or until a step gives it another badge.
- **TASK-186** — A CALM file as the source of a diagram. CALM is the open format of FINOS for describing an architecture. `validate`, `build`, `export`, `verify` and `diff` take a CALM file in place of a spec: parts become cards, containers boundaries, relationships links, and each flow a story, with the cards placed by the build. A file without a flow is refused with a clear message. Schema versions 1.0 to 1.4 work.
- **TASK-186** — A second file for what CALM has no place for: a spec with the new field `calm`, the path of the CALM file. It picks and orders the flows, gives their steps titles (`transitions`), adds stories of its own, such as a failure, and changes looks and texts. What says how the architecture is built stays in the CALM file and is refused here. `parts` decides whether a large architecture is drawn whole. New: `references/calm.md`, `init calm` and example 45.
- **TASK-186** — Interfaces, controls and metadata of a CALM file never reach the page, and nothing in it is fetched.
- **TASK-187** — The route of a step in words. The Route button next to the seek bar, or the key `r`, opens the side panel with every move of the step in order, such as "Customer → Shop API → Orders", with the chips in between; it follows the story, and each name opens its card. Screen readers get the same as text after the caption, so a reader who cannot follow the motion misses nothing.
- **TASK-188** — A link that opens one card: `?card=ID`, alone (at the first step that uses the card) or with `?step=` and `?story=`.
- **TASK-181** — Click a card to learn about it. A panel shows what the part does (`about`), what to watch for (`watch`), the cards it connects to, the steps that use it and its `source`; the names and steps in it are buttons. The connections and steps come from the diagram, so every diagram gets the panel, and the two new fields are optional. Opening it pauses the story and closing it goes on. It works by mouse, touch and keyboard (Enter or Space opens, Escape closes), opens on the side that leaves its card visible, and is a sheet at the bottom of a phone screen. The exports do not change. A page grows by about 7 KB.
- **TASK-184** — Optional page features, chosen when a diagram is generated: `"features": ["voice", "3d"]` in the spec, or `build --features voice,3d` for one build. A page carries the code and the button of a feature only when it asked for it. A page has a size limit of 100 KB, or 250 KB with `3d`; the build warns above it.
- **TASK-184** — Spoken captions (`voice`). A Voice button, key `v`, reads the title and caption of each step with the browser's own speech, and a step waits for its voice. Off on every load. Only voices on the reader's device are used, so it works offline and no text leaves the page; the button hides when none fits the language. New field `lang` for the language of the page.
- **TASK-185** — A 3D view (`3d`) for layered and deployment diagrams. A button, key `3` or `?view=3d` turns and tilts the same picture and raises its cards. No library: it is still SVG, about 5 KB. The flat view stays the default, and the step, its time, zoom, folding and the card panel carry over. At natural size the picture is enlarged so the text stays as tall as in the flat view.

### Changed

- **TASK-186.1** — In a layered diagram with plain `steps`, `layer` may be left out, as it may be with stories: the build places the cards from the steps. A boundary with neither `layer` nor `spanLayers` spans layers by itself. A `layer` you write is kept and still checked. Deployment diagrams are unchanged.
- **TASK-186.1** — The layout checks of the build are in `scripts/layout-checks.mjs`, so the engine files stay under their 2000-line limit (1940 lines). The output does not change.
- **TASK-190** — Pages are lighter: their code and styles are written without comments and indentation, about 4 KB less per page, which pays for the route panel. Nothing changes for a reader or in a spec.
- **TASK-182** — CI checks a page with several stories in Firefox and WebKit too, with every gate except the rebuild check, so five pages are checked in all three engines.
- **TASK-182, TASK-184, TASK-186** — The skill text of the Claude plugin covers what is new: stories, CALM files, the card panel, the route in words, voice and the 3D view.
- **TASK-192** — `validate` and `types` no longer load the layout engine, which they never needed, and take about 0.1 s less. Builds of diagrams with a layout of their own, such as sequences, do not load it either.

### Fixed

- **TASK-182** — A boundary's box that came too close to the row above or below it, or to another box, stopped the build with an overlap error. The build now makes room for it. A box is also made as wide as its title instead of failing.
- **TASK-182** — Boundaries next to each other across the flow, such as two regions one above the other in a left-to-right diagram, were refused ("group a overlaps card b") or drawn over each other by 12 px and more. The build now gives their cards the space the boxes need. Where space cannot help it says so in a warning.
- **TASK-191** — The title of a boundary moves out of the way of a wire that would run through it, along the top edge to the first free spot. With cards placed by the build this happened to one box in four. A box hardly wider than its title has no free spot and stays as it was.
- **TASK-189** — A chip no longer stops the build because of a badge that another card shows in a different step. Chips are compared with the badges of their own step, at the height they are drawn.
- **TASK-189** — An id such as `constructor` or `toString` crashed the build of a deployment, tree, class or swimlane diagram, and broke the badges of the page in the others. Such ids work now; `__proto__`, which cannot work, is refused with a clear message.
- **TASK-190** — `export` writes the same bytes on every checkout. On a Windows checkout with CRLF files the drawings carried those line endings; pages and exports are LF now.
- **TASK-182** — GIFs keep the accent colours of the page. The palette was taken from the first frame only, so orange turned grey and red brown.
- **TASK-193** — GIFs no longer blink. Every step began with an empty picture, and so did the GIF itself, which is what GitHub shows when animations are paused. Only what a step adds fades in now, and a zoom starts from the step before, as on the page.
- **TASK-194** — The screenshots of `verify --shots` keep the colours of small marks. A red mark in the legend came out orange and a purple one grey.
- **TASK-179** — The npm packages no longer contain Python bytecode. Both 1.5.0 packages shipped one stray file, `scripts/__pycache__/browser.cpython-314.pyc`, which the release run had written while testing.
- **TASK-180** — `--help` and `-h` work after a command name: `arch-storyboard build --help` prints the usage of `build` and exits 0. Until now `init c4 --help` wrote a file named `--help`, and `build`, `export` and `validate` failed with a usage error. `init` also refuses any output name that starts with `-`, so a flag it does not know no longer becomes a file.

## [1.5.0] - 2026-12-23

### Added

- **TASK-172** — `validate` and `build` warn about a field the spec format does not know and name the closest one: `form_step` on a link says `rename it to "from_step"`. Such a typo used to do nothing, silently. It is a warning, so only `validate --strict` fails on it; a key that starts with `$`, such as `$schema` or `$comment`, is left alone. The known names come from `assets/spec.schema.json`, which now also describes the entries of `kinds`, `traffic`, `legend`, `badgeRules` and `checklist`.
- **TASK-177** — C4 levels in one picture. In the steps a group lists in `closed` it is drawn as one solid box with its title and `sub` lines, on the page and in every export, and `zoom` on a step moves the camera to a boundary. A click on a closed box opens it and zooms in. New: `references/c4.md` (what to draw on each level, and for an AI agent), the `c4` template, the icons `model` and `tool`, and three examples: an agent on three C4 levels, its decision loop as a flow and a state machine, and a user's token passed on hop by hop. After "Describing Agentic AI Systems with C4" (Rausch and Wittek, ICSA 2026 Companion).
- **TASK-175** — `verify --browser firefox|webkit` runs every gate in Firefox or in WebKit, the engine of Safari; Chrome stays the default, and `verify.json` names the browser. A browser that does not start gives one line and exit 1. CI verifies four pages in both engines on every push. The `themes` gate also fails when a header control is light in the dark theme or dark in the light one.

### Security

- **TASK-164** — A chip's `tone` was written into the animated SVG (`export --profile document --animated`) without escaping, so an untrusted spec could add an attribute such as `onload` to it. It is escaped, and `validate` now accepts only `def`, `ok`, `warn` and `idle`.

### Fixed

- **TASK-178** — A page opened with reduced motion on showed an empty picture until Play was pressed, and a paused reader who pressed Next did not see the cards that step adds. A step that starts while paused now shows them at once, and its zoom is already there.
- **TASK-177** — The label of a link that ends on a folded boundary no longer has the line running through its text.
- **TASK-175** — In WebKit (Safari's engine) the speed selector could not be read in the dark theme: the browser drew its own light button under the page's light text. The page draws the selector itself now, in every browser. All examples are rebuilt.
- **TASK-163** — Boundaries that name each other as `parent` made `build` run forever, or dump the source of the layout engine, unless the diagram was a deployment view. `validate` now rejects a loop, an unknown parent and a boundary that is its own parent, for every type.
- **TASK-163** — `validate` rejects an `order` that is not a number and a `gap` or `gapLayer` that is not a positive number (they were ignored), and warns about a node, link or boundary that starts after the last step and is never shown.
- **TASK-164** — A title or caption that contains one of the page template's placeholders, such as `/*JS*/`, no longer breaks the page.
- **TASK-165** — `validate`, `build`, `fmt` and `diff` read a file that starts with a byte-order mark (Windows PowerShell writes one), and name the file and the fix when it is missing or is not JSON. `build` prints the problem and the fix only, with no stack trace. `fmt --check` accepts CRLF line endings.
- **TASK-166** — `export` refuses an unknown option or theme (`--theme purple` gave the light theme), `--animated` without `--profile document`, and `--png` with `--profile document`. A shorter export into the same folder removes the `step-N.svg` files (and their PNGs) left by a longer one, and says so. The animated SVG draws the traffic icon on a packet, as the page does.
- **TASK-167** — The browser tab shows the spec's title; every page was called "Architecture storyboard". Screen readers no longer have the running clock and the checkpoint buttons announced as they change; the caption and the outline still are.
- **TASK-168** — On Windows, `verify` misread names with accents or other non-ASCII letters, so its boundary checks on exported frames passed without checking anything.
- **TASK-160** — Windows: `verify` and `scripts/gif.py` find a Chrome installed in the usual Windows folders (per user, then the two Program Files folders). They looked only on the PATH and at the macOS app, and then failed when Playwright had no Chromium of its own. The search lives in one module, `scripts/browser.py`, which the frame-check test driver uses too; that test now skips when no browser starts.
- **TASK-160** — `node scripts/package-plugins.mjs` on a checkout with CRLF line endings no longer drops the two lines that tell the Claude directory edition where to read its version; generated reference docs are written with LF. The tests pass on such a checkout (CRLF-tolerant comparisons, a `file:` URL turned into a path the Windows way, no call to `cat`).

### Changed

- **TASK-173** — Node 22 or later is required; Node 20 has been out of support since April 2026. CI tests Node 22 and 24, and releases are built on Node 22. The plugin says so too.
- **TASK-176** — The skill and plugin docs name the browsers that are tested (every example in Chrome, four pages also in Firefox and WebKit; Safari itself and phones are not) and describe `verify --browser`. `quality-gates.md` no longer says that GIF export is out of scope or that `verify` does not look at exports.
- **TASK-169** — CI also runs the tests on Node 24 and on Windows. The browser tests use an installed Chrome when `CHROME_PATH` is not set, as their README said.
- **TASK-174** — The page tests find Chrome the way `verify` does (`scripts/browser.py`), through one launch helper. Six test files carried their own lookup without the Windows install folders: without `CHROME_PATH` one skipped on Windows and five ran on the oldest Chromium in Playwright's cache. A browser that does not start skips the test and says why.
- **TASK-171** — The reference docs match the code again: `spec-schema.md` names all eight diagram types and describes `gapLayer`, `titleTop` and the `?step=N&cp=M` link; `quality-gates.md` lists every warning `validate` gives and no longer mentions a limit of 12 messages in a sequence, which is a height estimate now.
- **TASK-170** — `docs/RESULT.md` lists the measured results of all forty examples (it listed sixteen); the README documents `?cp=M` and no longer calls the `diff` flags unreleased.
- **TASK-089** — The v1.2.0 GitHub release has its notes: the `[1.2.0]` section of this file, written with `scripts/release-notes.mjs` as the release workflow does.
- **TASK-161** — `TODO.md` holds open tasks only again (the finished example campaign is in the 1.3.0 to 1.4.1 sections here); `HANDOFF.md` records the released state and what the Claude plugin directory refused and why (TASK-162).

## [1.4.1] - 2026-12-18

### Added

- `verify.py` gate `exports`: the per-step SVGs, the document still, the animated SVG and the GIF's source frames are checked for text or boundaries cut by the frame, and for boundary boxes that leave a member out or cover an outside card. `gif.py` reports a cut frame when it records. The checks live in `scripts/frame_checks.py`.

### Fixed

- The README, `TODO.md` and the project plan no longer call GIF export out of scope: `scripts/gif.py` has shipped since 1.3.0.

### Changed

- The Claude directory edition (`directory/claude/arch-storyboard`) names no version number in its reference text: the agent reads the exact version from the plugin manifest. The directory refuses any text change in a live plugin, so a release now changes only the manifest's `version` there. `skills/arch-storyboard` keeps the literal pin.

## [1.4.0] - 2026-12-15

### Added

- Checkpoints: a step may list up to six named, seekable `checkpoints` (shown as a row of buttons under the scrubber, `?cp=N` in the URL), journeys may be `optional` (dashed, fainter) and a step may set `focus` to dim the cards and wires it does not use. Example 40 (`chat-agent`) shows two scenarios in one cluster.
- A layer-spanning boundary may be the `parent` of other boundaries, so one cluster box can wrap two namespace boxes without enclosing outside services.
- `export --profile document [--animated]`: a cropped still with title, caption and flow, a `summary.md`, and an opt-in self-contained animated SVG that works as a Markdown image and rests on its last frame under reduced motion. `gif.py` takes `--fps`, `--width` and `--max-kb`.
- `verify.py` gate `visible`: captions, legend, title and checkpoints are not clipped and the stage keeps its height at 1280, 1400, 1920 and 390 px.

### Fixed

- A long caption was clipped when it needed more lines than the footer had; it now wraps and the footer keeps one height across steps.

### Changed

- The Claude plugin directory reads its own generated copy, `directory/claude/arch-storyboard` (the plugin folder plus the listing links), written by `node scripts/package-plugins.mjs`. `skills/arch-storyboard` stays the plugin for the repository's own marketplace.
- The plugin skill (`skills/arch-storyboard`) is worded for the Claude plugin directory's text check: it is split into `SKILL.md` plus two chapters, `references/running.md` and `references/workflow.md`, and it describes the package runner, the version pin and the command options in words. The commands and the workflow are unchanged, and the package itself did not change.

## [1.3.1] - 2026-12-14

### Fixed

- **TASK-151** — Folding a boundary (a namespace, a plant-floor box) no longer drops every wire that touches it: wires between the folded cards hide, but a wire to a card outside is redrawn to end on the folded title strip, with its label and packets, and returns exactly when the boundary expands. The folded strip is 28 px tall (was 24).

## [1.3.0] - 2026-12-13

### Added

- **TASK-098…107** — Nine new examples (17–36): circuit-breaker state machine, OAuth sequence, IoT layered flow, hospital swimlane, three-level Kubernetes deployment, library entity model, observer class diagram, migration timeline top-down org-chart tree top-down ticketing entity model, top-down command-pattern classes a 16-node SaaS platform and a cache-aside sequence with nested frames and a 24-topic mind map a swimlane with a rework loop and a two-phase sequence with chips a 13-task timeline a cyclic class diagram and a wide data platform that opens at natural size, and a top-to-bottom request lifecycle.
- **TASK-144/145** — Examples 37 (retail schema, wide entity tables) and 38 (payment saga sequence); a sequence is warned only by its height estimate, not by a message count.
- **TASK-146/147** — Example 39 (download-manager state machine); `validate` warns on an opposite-direction link pair with no ports; the follow gate only applies when a wire reaches past the first screen.
- **TASK-148…150** — Full-diagram screenshots (`?fit`), `scripts/gif.py` and an `animation.gif` per example, examples grouped by diagram type in the README and gallery.
- **TASK-121** — Tree and entity diagrams honour `direction: "DOWN"`; a mind map with DOWN fails with a clear message; sequence, timeline and swimlane warn that `direction` is ignored.
- **TASK-118** — `scripts/rebuild-examples.mjs` rebuilds every example and exits 1 if any build fails.
- **FEAT-092** — `diff --full` includes story and configuration changes, step fields and drawing order. `--json` exposes the comparison for CI. Object key order no longer produces empty change reports.
- **FEAT-093** — Checklist buttons support Tab, Space and Enter. The screen-reader outline tracks previews, dimming and folded boundaries. Play restarts a finished story when looping is off.

### Fixed

- **TASK-142** — Wires, trails, packets and chips no longer take clicks, so they cannot block a boundary's fold button.
- **TASK-141** — The follow gate in `verify.py` waits up to 20 s, so a wide picture that scrolls only near the end of a step is no longer reported as not following.
- **TASK-139** — The picture's bounds include every route, so a link that loops round the outside of all cards is no longer cut off at the edge of the page.
- **TASK-138** — Timeline links no longer run their vertical hops on top of one another; `validate` warns when a link joins two touching bars of one row (it would be 0 px long).
- **TASK-137** — A sequence phase title no longer touches the label of the first message under it.
- **TASK-134** — A link that closes a cycle no longer pushes the loop's steps to the right (a seven-step swimlane with a rework loop drew 2528 px wide); swimlane link labels slide clear of other links; edge labels no longer block clicks on lane fold buttons; `validate` warns on a swimlane row with no step above it.
- **TASK-130, 131** — `validate` warns when a sequence frame would cover messages it does not list (the checkout example's `alt` frame is fixed); nested frames are inset; the sequence height estimate no longer over-counts a closing self-message.
- **TASK-129** — A sub-pixel dogleg before an arrowhead no longer shortens its straight run.
- **TASK-127** — A link with a start marker (UML triangle or diamond) could leave only 10 px of line under it; start-marker ends are now lengthened like arrowheads and the layout-quality test checks them.
- **TASK-116, 117, 124** — Text-fit failures are reported together in one run; the swimlane label error names `gap`; the `follow` gate applies from 80 px of overflow.
- **TASK-108…115, 120, 123** — Chip/badge check looks only at a card's own chips; span-layer group titles clear badges and fail clearly when the box is too narrow; timeline axis clears row-0 badges; natural mode scrolls newly shown nodes into view and draws 1:1 (no stretching); frame tabs no longer touch rows; checklist current-item style; six new icons (`database`, `cloud`, `user`, `gear`, `server`, `building`); arrowhead runs of 10 px on self-loops, staggered ports and links inside groups.
- **TASK-105** — State machines: docs on loops and return transitions, and a warning for a port-less self-loop.
- **FIX-094** — Journeys use visible links in the requested direction. The building access and support hand-off examples now take the correct path. Explicit link ids respect endpoint visibility and authored UML direction. A self-referencing timer fails at its JSON path.
- **FIX-095** — Check side-qualified ports, traffic maps and flags, sequence phase ids and timing, and timeline bounds before layout. Reuse free chip rows when overlapping status messages end out of order.
- **FIX-096** — A changed build clears stale verifier results. Boundary checks locate groups directly. Tests compare committed example pages with fresh builds. The CLI rejects incomplete build commands and unsafe formatter inputs before writing.
- **FIX-097** — The editor schema now accepts the derived sizes and subtitles used by seven examples. Ajv checks all sixteen examples against the shipped schema, including timing, journey and chip fields.

### Changed

- **TASK-091** (chore): `npm audit` reports 0 (was 16 dev-only advisories, none critical). `package.json` `overrides` lift `glob` to 15, `minimatch` to 11 and `tar` to 8 under the dev dependency `@opencode/plugin` 2.5.1, which pins the vulnerable versions; the plugin still loads and the `glob`, `minimatch` and `tar` calls it makes were smoke-tested. Nothing of it ships. Drop the overrides once `@opencode/plugin` updates them itself.

## [1.2.1] - 2026-12-12

### Fixed

- **fix** (release): the release workflow can be re-run after a partial failure: a version already on npm is skipped, and a GitHub release that already exists (made by hand to create the tag) gets its title and notes filled in instead of failing the run.
- **fix** (package): the `arch-storyboard` npm package no longer ships a second copy of the skill under `plugins/opencode/` (119 files / 696 kB unpacked down to 69 files / 433 kB); `opencode-arch-storyboard` carries that copy itself.
- **chore**: `repository.url` uses the `git+https` form npm normalises to; `actions/checkout` and `actions/setup-node` move to v5 (v4 runs on the deprecated Node 20 runtime).
- **fix** (page): Space presses a header button that was reached with Tab, as a keyboard user expects; before, it always toggled play or pause and only Enter pressed the button. After a mouse click or a touch on a button, Space is still play or pause.
- **chore**: dev dependency `@opencode/plugin` 2.4.2 to 2.5.1 (dev-only audit advisories 20 to 16, none critical left).
- **chore**: `elkjs` 0.12.0 to 0.12.2. Every example and the change test rebuild byte-identical to the 0.12.0 pages, so no picture moved.
- **fix** (page): while following, the stage stays with one packet until it lands. With two packets flying at opposite edges of a large picture it re-picked every quarter second and swung left and right.
- **fix** (test): the large-picture following test sampled the scroll position for one moment when both axes had moved, which the page only passes through briefly, so it failed about one run in ten. It now records the furthest scroll on each axis over the whole step, and restarts the step before the manual-scroll check.

### Documentation

- **docs**: every document checked against the code and brought up to date. `README.md` gains the key and URL tables, the full CLI (`init`, `--json`, `--strict`, `--root`), exit codes and the current release steps; both `SKILL.md` files name all twelve templates and every diagram type (the Claude plugin's still said class, entity-relationship and Gantt diagrams were out of scope); `references/` describes the picture modes in place of the old "scale at least 1" rule, the full warning list, link end markers and the hardened validator; `docs/RESULT.md` has the figures measured at 1.2.0; `tests/README.md` says how to run the browser tests; `docs/plans/PROJECT.md`, the plugin READMEs and `PRIVACY.md` match the shipped scope. The example page target is 100 KB (was 60 KB; the largest example is 66.1 KB).
- **docs**: examples 13 to 16 now have their step screenshots, light and dark, like the other twelve.

## [1.2.0] - 2026-12-11

Released on 2026-12-11 from tag `v1.2.0`: `arch-storyboard@1.2.0` and `opencode-arch-storyboard@1.2.0` on npm, both with provenance. The release followed a full-project review (the whole suite in a real browser, every field of every example mutated through the validator, the build and the live page), whose findings are the `FIX-085` to `FIX-088` entries below.

### Fixed

- **FIX-085** (security): spec text is data, never markup. A caption, title or label containing `</script>` used to close the page's inline script and inject HTML; the build now writes `<` as `\u003c` in the baked data. Colours that reach the stylesheet (`theme`, `lightTheme`, a kind's `light`) must be `#rrggbb`, and a kind name (`kinds`, `edgeKinds`, `traffic`) may only use letters, digits, `-` and `_`, since it becomes a marker id and a CSS variable.
- **FIX-086** (validate): a malformed spec fails with its JSON path and a fix instead of a raw `TypeError`, or a page that died on load: non-array `groups`/`legend`/`checklist`/`badgeRules`/`journeys`/`chips`/`appear`/`ghost`, a `null` node, link or step, a legend entry naming an undeclared kind, a checklist entry without a label, non-numeric `from`/`from_step`/`newAt`/`ghost`/`offset`, an unknown badge in `nodes[].badges`, a non-positive edge `width` or traffic `trail`. A group without a title builds and exports.
- **FIX-087** (verify): `verify.py` exits 1 when a hard gate fails and lists the gates under `failed` (it always exited 0, so the CI verify job could not fail on a bad page); `verify-all.py` exits 1 when any example fails. `verify.json` records paths relative to the output folder (the committed files named a home directory). Browser discovery: `CHROME_PATH`, then an installed Chrome or Chromium, then Playwright's own Chromium (`verify-all.py` no longer forces the macOS path). A rebuild with unchanged layout counts no longer reformats `verify.json`.
- **FIX-088** (cli): `validate`, `export`, `fmt`, `diff` and `types-doc` run when started through a symlinked install or with Windows paths. Through a symlink `validate` printed nothing and exited 0, so an invalid spec looked valid; `fmt` and `diff` did nothing on Windows.
- **fix** (page): `l`, `t`, the arrow keys and Space leave browser shortcuts alone (Ctrl+L, Cmd+T and Alt+Left no longer toggle the loop, the theme or the step).
- **fix** (tests): the reduced-motion following test switched the preference after starting playback and could catch one follow tick; the Fit-button test still expected the button hidden above 900 px (FEAT-084 offers it at every width). Both only ran with Chrome available.
- **docs**: the marketplace and plugin manifests and the README scope list name every diagram family; `lightTheme` is in `assets/spec.schema.json`.
- **fix** (ci): CI failed on every push since the large-diagram work because the committed `plugins/opencode/skill/` copy was stale; the copies are regenerated and `tests/plugin-folder.test.mjs` runs the same drift check locally. Two `tests/footer-title.test.mjs` cases skipped themselves without Python and then ran on and threw, which failed Node 20 only; they return after the skip.
- **fix** (page): the animation following used one `scrollBy` per axis, and the second aborted the first; it now scrolls both axes in one call, chases the packet furthest outside the stage, and ignores packets folded into a collapsed boundary. A fold click no longer counts as a manual scroll.
- **fix** (validate, verify): a non-array `ports` fails with its path; `verify.py` no longer leaves the 8x playback rate set after the loop check.

### Added

- **FEAT-084** (feat): large-diagram support: the build accepts pictures that do not fit 1280×720 (scale under 1, still fails past 2 screens at 0.6) and bakes `scale`; the page opens those at natural size with two-axis scrolling and the Fit overview button at every width (`?fit` forces the overview). The animation following keeps the packet in view on both axes, yields to a manual scroll for the rest of the step, and never auto-scrolls under `prefers-reduced-motion`. `verify.py` reports `mode` (readability per mode), `boundaries` (fold check), `follow` (two-axis following, manual-scroll respect) and per-control aria checks, and survives single-step specs. `window.__storyboard` gains `mode()`/`play()`/`pause()` (the legacy `setPaused` alias of `setPlaying` is documented — `setPaused(false)` pauses). Fixed: the dots buttons never actually had an `aria-label` (property/expando mixup in the `html()` helper). Tests: `tests/build-mode.test.mjs`, `tests/determinism-offline.test.mjs`; large-spec fixture `tests/fixtures/large-diagram.json`. Authoring guidance: inventory-before-you-write, source precedence, no invented connections, undocumented = undefined (`references/interview.md`, `references/spec-schema.md`).
- **FEAT-083** (feat): collapsible boundaries: a group's title row is a fold button (mouse, or Enter/Space when focused) that hides the member cards, their badges and chips and the wires that end inside, and shrinks the box to a title pill showing the hidden-card count; nested groups fold with their parent, and the fold survives step changes while packets on folded wires hide. Page-only state — the SVG/PNG export and the verifier draw the expanded picture. Tested with a real Chrome run in `tests/groups-collapse.test.mjs`.
- **TASK-082** (feat): CI workflows: `.github/workflows/ci.yml` tests every push and pull request on Node 20/22, regenerates the plugin copies and fails on drift; `.github/workflows/release.yml` publishes both npm packages (`arch-storyboard`, `opencode-arch-storyboard`) with provenance on a `v*` tag, requires both package versions and the tag to match, and cuts a GitHub release from the changelog (`scripts/release-notes.mjs`). Releasing is documented in the README. A `verify` job runs `verify.py` in headless Chrome on a worked example and on the large fixture per push; `scripts/verify-all.py` re-verifies every example in one run, and all 16 `verify.json` files carry the `mode`, `boundaries`, `follow` and navigation sections.
- **feat** (layout): bundled wires for layered specs that name no ports: the links leaving one card (or arriving at one) share a trunk that splits near the ends (`layered.mergeEdges`), so a fan-out or fan-in reads as one wire instead of several parallel ones. A spec with any hand-authored port, a port-qualified link end or a `spread` node keeps its ports — every link end gets its own port and the untangle pass swaps ports instead (per-link ports pin each edge to its own attachment point, so they cannot merge).
- **fix** (layout): the untangle pass now also runs for layered specs with ports: any spec whose links all end at a port can swap the two ports of a card whose links cross. The swap loop tries every tangle of a round instead of giving up after the first swap that does not pay off (still bounded, at most 40 re-layouts).
- **warn** (validate): two links running the same direction between one pair of nodes warn as overwired (advice only; sequence messages between two participants are excluded, and an identical repeat already fails). Fix text: keep one link, or route the second hop through another node.
- **fix** (layout): crossings are now found and removed at their cause for port-wired types (entity, class, deployment, tree): links of one card that cross swap ports, and a crossing between unrelated links is tried against swaps of two cards in a layer (bounded, at most 40 layouts, the best kept). The crossing count includes links that share a card.
- **FEAT-081** (fix): at 900-1180 px the header wraps cleanly, button labels stay on one line and the legend items are no longer cut off.
- **FEAT-080** (feat): swipe the caption or header left or right to change step on a touch screen.
- **FEAT-079** (feat): on small screens the stage scrolls to follow the moving packet while playing.
- **FEAT-078** (feat): a Fit button on screens 900 px or narrower switches between the readable pannable picture and fit-to-screen (`?fit`).
- **FEAT-077** (feat): responsive and scalable page: wrapped header and stacked footer at 900 px or less, a natural-size pannable picture on phones and tablets, 40 px touch targets, and controls that scale up 1.2x and 1.6x on large screens.
- **FEAT-075/076**: print stylesheet (controls hidden, finished step printed) and forced-colours styles.
- **FEAT-074** (feat): screen-reader outline: hidden text lists the parts and links shown at each step, the caption announces step changes politely, and the picture's label carries the title and step.
- **TASK-073** (docs): scope text updated everywhere: class and entity-relationship diagrams are in scope; the skill description, package keywords and plugin manifest name every diagram family (tested).
- **FEAT-068/069, TASK-071**: `arch-storyboard fmt` (reading order, `--check`), `arch-storyboard diff` (nodes, links, step count by id); a test that every example builds in under 5 s.
- **TASK-064/067, FEAT-065**: build check that a label may not sit on another link's line; type warnings (empty swimlane lane, a deployment group that only wraps one group, a tree over four levels); `references/types.md` generated from the registry by `scripts/types-doc.mjs` and checked by a test.
- **TASK-063** (task): every link now ends in a straight run of at least 20 px (was 14); layered routes move the last bend back, timeline links hop 22 px before their target.
- **fix** (swimlane): a hand-off's vertical hop sits 30 px before its target (and back links drop 30 px below the cards), so every arrowhead has a straight run of at least 28 px; example 13 uses `gap` 58.
- **FEAT-061, TASK-062**: Home, End, `l` and `t` keys; every example exports one clean SVG per step in both themes (tested). `?step=N` already existed.
- **FEAT-058** (feat): `node scripts/gallery.mjs` builds `docs/gallery.html`, an offline page listing every example with its type, size and loop time.
- **FEAT-055/056/057, TASK-059**: `init mindmap`; `arch-storyboard types` lists every type with its templates from the registry; a caption over 220 characters warns; tests fail when a type or template is missing from the registry table, the README or the CLI usage.
- **FEAT-054** (feat): two-sided mind map: tree option `"side": "both"` puts alternate first-level branches left of the root (a node's `side` overrides); each half is laid out as a tree and the left one mirrored; example `16-mind-map`.
- **FEAT-052** (feat): example `13-support-handoff` gains a rework link ("not solved") that runs back under the cards; its last run is now at least 14 px.
- **FEAT-050** (feat): tree and mind-map diagrams: `"diagram": "tree"`, each topic names its `parent`, links are derived, levels appear one per step, a cycle fails with its path; example `15-product-areas`.
- **FEAT-049** (feat): sequence phases: `phases: [{id, title, messages, from_step?}]` draw named full-width bands behind consecutive messages, revealed with their first message; example `09-retry-sequence` gains two phases.
- **FEAT-048** (feat): deployment views: `"diagram": "deployment"`, groups may name a `parent` so regions, clusters and zones nest (three levels at most, a loop or deeper nesting fails with its path); example `14-deployment-regions`.
- **FEAT-047** (feat): swimlane flows: `"diagram": "swimlane"`, `lanes` as full-width bands, each step has a `lane` (and `row` to stack two in one column), columns follow the links, hand-offs are vertical hops routed clear of cards; example `13-support-handoff`.
- **FEAT-046** (feat): class diagrams: `"diagram": "class"`, classes and interfaces with attribute and method blocks and a stereotype, relationships `inherits`, `implements`, `association`, `aggregation`, `composition`, `dependency` drawn with UML markers, top to bottom; example `12-payment-classes`. Links of the entity and class types now attach at their own port.
- **FEAT-045** (feat): entity-relationship diagrams: `"diagram": "entity"`, entities with typed `fields` and PK/FK/UK keys, relationships with a `card` (`1:N`, `0..1:N`, ...) drawn with crow's-foot ends, automatic columns; example `11-shop-data-model`.
- **TASK-044** (task): link end markers as data: `edgeKinds[k].end` and `.start` take `arrow` (default), `arrow-open`, `triangle`, `diamond`, `diamond-filled`, `one`, `many`, `zero-one`, `zero-many` or `none`; one table draws them in the page and the SVG export.
- **TASK-043** (task): sectioned nodes: `sections: [{title?, lines}]` draw blocks of lines under the title with a rule between them; the size follows the text when none is given.
- **FEAT-039** (feat): timeline (Gantt-style) diagrams: `"diagram": "timeline"`, task bars with `start`/`end`/`row`, a generated axis and dependency links; example `10-project-timeline`; `init timeline`.
- **TASK-038** (task): examples `08-release-pipeline` and `09-retry-sequence`, and a test that the examples together cover each spec feature.
- **FEAT-037** (feat): `assets/spec.schema.json` lists every spec field for editor autocompletion.
- **FEAT-035/036** (feat): `arch-storyboard init <template> <spec.json>` starts a spec from a worked example; `validate --strict` fails on warnings for CI.
- **FEAT-032/033/034** (feat): `validate` and `build` warn (never fail) about density budgets, unlinked nodes and unused kinds, edge kinds and traffic kinds; `build --json` returns them in `warnings`.
- **FEAT-031** (feat): optional `source` on a node or link (repository path with `#L<n>`, or URL); `validate --root DIR` warns, never fails, when a path is gone and skips parts that arrive after step 1.
- **FEAT-030** (feat): `--json` on `validate` and `build` prints one verdict (`ok`, and per problem the JSON `path`, `problem` and `fix`); a passing `build --json` adds the layout counts.
- **FEAT-029** (feat): `build` reports layout quality (crossings, links against the flow, bends, links through a foreign group box) and writes the counts to `verify.json`; a test fails when an example's crossings rise.
- **FEAT-027** (feat): Sequence diagrams now support `frames` (`alt`/`loop`/`opt` boxes around message ids) and `links[].activate` activation bars, revealed with their messages' `from_step` and rendered identically on the page and in the SVG export, in both themes. Example `07-checkout-sequence` uses one `alt` frame with nested calls. Validated: `node --test tests/sequence-frames.test.mjs`, `node --test tests/*.test.mjs` (110 pass), `python3 scripts/verify.py examples/07-checkout-sequence/spec.json ...` in both themes (37.6 KB, 51.7 s loop, 12 px text, 0 scroll), `python3 tests/change-test.py`. Docs: updated README.md, SKILL.md, `references/spec-schema.md`, `references/visual-language.md`, `docs/RESULT.md`.

- **FEAT-033 / FEAT-034 / FEAT-036 / FEAT-057** (feat): more warnings, all advice only: a node with no link, a `kinds`, `edgeKinds` or `traffic` key nothing uses, and a caption over 220 characters. `build` prints them and `build --json` returns them in `warnings`; `validate --strict` exits 1 on any warning, for CI.
- **TASK-042** (task): a diagram-type registry (`scripts/types.mjs`) holds what differs per type, so the validator, build, layout and quality code no longer test for each type by hand.
- **FEAT-056 / TASK-067** (feat): `arch-storyboard types` lists each diagram type with its `init` template, and `references/types.md` is generated from the same registry; a test fails when either lacks a type.
- **FEAT-069** (feat): `arch-storyboard diff <old.json> <new.json>` lists nodes and links added, removed or changed, and exits 1 when the specs differ.
- **FEAT-076** (feat): forced-colours (high contrast) mode keeps cards, groups and links visible with system colours.
- **TASK-072** (docs): `fmt`, `diff` and `types` documented in the README and `SKILL.md`.
- **TASK-051 / TASK-053** (task): a misplaced comment moved in `layout.mjs`; the remaining crossings in examples 02, 03 and 05 examined and found inherent to their stories, so the recorded counts stay.
- Closed without a change: **FEAT-060** (deep links `?step=N` already existed), **FEAT-066** (the light theme already darkens every colour to 3:1 contrast), **FEAT-070** (`validate --fix` is not needed: defaults are filled in memory and `fmt` tidies the file).

### Fixed

- **FIX-041** (fix): no more short stub before an arrowhead: labels sit beside short links, layout steps are removed, links end in a straight run of at least 14 px. Example 03 moves its device broker one row down to keep the group box clear.
- **FIX-040** (fix): the empty "What we add" panel is hidden when a spec has no checklist.
- **FIX-019** (fix): The footer grows with the checklist so all four rows of `04-smart-city-agent` (and five in the change test) stay visible at 1280x720 without shrinking text or scrolling; rows and the current-row outline were compacted to keep the 88 px minimum. Validated: `node --test tests/footer-title.test.mjs`, `node --test tests/*.test.mjs` (99 pass), `python3 tests/change-test.py`. Docs: updated `references/quality-gates.md`, `references/visual-language.md`.
- **FIX-026** (fix): A group with tight `padBottom` now bakes a `titleY` below the last card and grows the drawn box, so the title is not covered; the default 28 px padding is unchanged. The SVG export uses the same baked `titleY`. Validated: `node --test tests/footer-title.test.mjs`, `python3 tests/change-test.py`. Docs: updated `references/layout-hints.md`, `references/visual-language.md`.

### Changed

- **TASK-014** (task): Step-level `appear` and `ghost` lists now drive node state in both the page runtime and the SVG export for that step only; a step-level ghost is dimmed without the NOT YET badge, and connected edges follow. The validator now accepts a node made present by a step list. Validated: `node --test tests/step-appear-ghost.test.mjs`, `node --test tests/*.test.mjs` (105 pass), `python3 tests/change-test.py`. Docs: updated `references/spec-schema.md`, `references/visual-language.md`.

## [1.1.0] - 2026-11-30

### Added

- **FEAT-022** (feat): Sequence diagrams (`"diagram": "sequence"`): participants with lifelines, messages in order, self-messages; a story adds messages step by step. Its layout needs no ELK. No activation bars or alt/loop frames. Example `07-checkout-sequence`. Validated: `python3 scripts/verify.py`, `node --test tests/examples.test.mjs tests/export.test.mjs`. Docs: updated SKILL.md, README.md, references/spec-schema.md.
- **FEAT-021** (feat): Process flows and state machines on the existing engine: `label` on a link, `"direction": "DOWN"`, and journeys by link id (`links`) for two links between the same pair. Examples `05-refund-process-flow` and `06-order-state-machine`. Validated: `python3 scripts/verify.py`, `node --test tests/examples.test.mjs`. Docs: updated SKILL.md, references/spec-schema.md, references/layout-hints.md.
- **FEAT-020** (feat): Node shapes — `database`, `queue`, `device`, `document`, `cloud`, `decision`, `terminal` — set on a kind or a node and drawn inside the card's box, in the page and in the SVG export. Examples 01 to 03 use them. Validated: `node --test tests/examples.test.mjs tests/export.test.mjs`. Docs: updated SKILL.md, references/spec-schema.md.
- **FEAT-017** (feat): Light and dark themes. The page follows the system setting and opens light when there is none, a Dark/Light button switches, and `?theme=light|dark` fixes it. Spec colours stay as written for dark; the build derives light variants with 3:1 contrast (`light` on a kind overrides, `lightTheme` sets the light surface colours). `export` takes `--theme light|dark` (default dark). The verifier checks both themes and writes screenshots for both. Validated: `python3 scripts/verify.py` on all four examples, `python3 tests/change-test.py`, `node --test tests/*.test.mjs`. Docs: updated README.md, SKILL.md, references/.
- **FEAT-012** (feat): Two worked examples under `examples/` with spec, built page and step screenshots: `monolith-split` (the basic one, used in the README quick start and the schema reference) and `batch-to-streaming`. Validated: `python3 scripts/verify.py` on both, `node --test tests/examples.test.mjs`. Docs: updated README.md, references/spec-schema.md.

### Fixed

- **FIX-024** (fix): A badge on the top card was cut off when the drawing filled the height; the view now includes it. The change test's added card lost a sub-line to keep six rows inside the stage. Validated: `python3 tests/change-test.py`.
- **FIX-023** (fix): Ports on the south side were placed right to left and ports on the north side reversed; both now follow the listed order, left to right. No example had two ports on either side before. Validated: `python3 scripts/verify.py examples/06-order-state-machine/spec.json examples/06-order-state-machine`. Docs: updated references/layout-hints.md.
- **FIX-013** (fix): A link's `from_step` now hides it until that step; it was baked under a key the runtime did not read, so the link showed as soon as both its nodes existed. Validated: `node --test tests/examples.test.mjs`.

### Changed

- **TASK-028** (docs): Documentation refresh for 1.1.0. The README is reorganised around what the skill draws; the interview, visual-language and plan documents cover themes, shapes and the new diagram types; `docs/RESULT.md` is one current-state section plus history; the package, marketplace and plugin descriptions name all four diagram types; the pinned `npx` version is 1.1.0. Validated: `node --test tests/*.test.mjs`. Docs: updated README.md, references/, docs/, plugins/.
- **TASK-025** (task): The build and runtime line limit is 2000, raised from 1000 for shapes, flows and sequence diagrams (764 lines now). The skill description now covers process flows, state machines and sequence diagrams. The 60 KB page limit is unchanged; the largest example is 48.7 KB. Docs: updated SKILL.md, references/quality-gates.md, docs/plans/PROJECT.md.
- **TASK-018** (task): The build and runtime line limit is 1000, raised from 700 to make room for themes (701 lines now). The 60 KB page limit is unchanged; the largest example is 46.7 KB. Docs: updated references/quality-gates.md, docs/plans/PROJECT.md.
- **TASK-016** (task): One `examples/` folder, ordered from simplest to fullest: `01-monolith-to-services`, `02-batch-to-streaming`, `03-building-access-policy` (was fixture B) and `04-smart-city-agent` (was fixture A). `tests/` holds only test code and `change-test-output/`. The builder default and the documented commands use the first example. Validated: `node --test tests/*.test.mjs`, `python3 tests/change-test.py`, `npm pack --dry-run`. Docs: updated README.md, tests/README.md, docs/RESULT.md, references/.
- **TASK-015** (task): Tidy the layout. Each fixture folder now holds its built page, verifier result and screenshots (`tests/out/` and `tests/screenshots/` are gone), `RESULT.md` moves to `docs/`, four unreferenced screenshots are deleted, and the npm package ships fixture and example specs only. Validated: `node --test tests/*.test.mjs`, `python3 tests/change-test.py`, `npm pack --dry-run`. Docs: updated README.md, tests/README.md, references/quality-gates.md.
- **TASK-011** (task): Fixture A is a generic smart city app with plain names (app backend, integration hub, services) and fixture B drops its one protocol name. Validated: `python3 scripts/verify.py` on both fixtures, `python3 tests/change-test.py`. Docs: updated RESULT.md, tests/README.md, references/spec-schema.md.
- **TASK-010** (task): Fixture A uses a neutral marketplace domain instead of its original wording; structure, sizes and timings are unchanged, and the change test adds a `Returns` partner. Validated: `python3 scripts/verify.py tests/fixture-a/spec.json tests/out/a`, `python3 tests/change-test.py`, `node --test tests/*.test.mjs`. Docs: updated RESULT.md, tests/README.md, references/spec-schema.md.

## [1.0.1] - 2026-11-29

Includes 1.0.0, published the same day.

### Added

- **FEAT-004** (feat): Static export of each step as a standalone SVG (PNG on request). Ref: docs/plans/PROJECT.md. Validated: `node --test tests/export.test.mjs`. Docs: updated README.md. Includes: FEAT-004.1, FEAT-004.2, FEAT-004.3.
- **FEAT-002** (feat): Markdown-only Claude plugin folder skills/arch-storyboard. Ref: docs/plans/FEAT-002-directory-plugin.md. Validated: `node scripts/package-plugins.mjs && node --test tests/plugin-folder.test.mjs && claude plugin validate .`. Includes: FEAT-002.1, FEAT-002.2, FEAT-002.3.
- **FEAT-001** (feat): Ship an arch-storyboard bin CLI in the npm package as 1.0.1. Validated: `node --test tests/cli.test.mjs tests/pack.test.mjs`. Includes: FEAT-001.1, FEAT-001.2, FEAT-001.3.

### Changed

- **TASK-009** (docs): RESULT.md no longer calls SVG and PNG export or plugin manifests out of scope. Validated: `node --test tests/skill-docs.test.mjs`. From: FEAT-004.
- **TASK-008** (docs): Document the export command in both SKILL.md files. Validated: `node --test tests/skill-docs.test.mjs`. From: FEAT-004. Docs: updated SKILL.md.
- **TASK-007** (task): Inline presentation attributes on exported node, group and badge shapes. Validated: `node --test tests/export.test.mjs`. From: FEAT-004.
- **TASK-006** (task): Semantic validation, by evidence only. Ref: docs/plans/PROJECT.md. Validated: `node --test tests/validate.test.mjs`. Includes: TASK-006.1, TASK-006.2, TASK-006.2.1, TASK-006.2.2, TASK-006.2.3, TASK-006.2.4.
- **TASK-005** (docs): Interview reference doc linked from SKILL.md step 1. Ref: docs/plans/PROJECT.md. Validated: `node --test tests/skill-docs.test.mjs`. Docs: updated SKILL.md.
- **TASK-003** (docs): README and plugins/README for the npx flow. Validated: `node --test tests/plugin-folder.test.mjs`. Docs: updated README.md, plugins/README.md, plugins/claude/README.md.
