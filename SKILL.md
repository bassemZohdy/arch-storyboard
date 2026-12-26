---
name: arch-storyboard
description: Build a self-contained animated diagram as one offline HTML file that plays a story step by step, in light or dark. Covers architecture diagrams (current to target, C4 levels, or straight from a FINOS CALM file), process and activity flows, state machines and sequence diagrams, plus project timelines, entity-relationship and class diagrams, swimlanes, deployment views and trees or mind maps, with shapes for databases, queues, devices, documents and external systems. Use when asked to animate a transition, compare current vs target, walk through an architecture, a process, a state model, a call sequence or a project timeline step by step, show request/response or agent flows, or mark CHANGED/UNCHANGED parts. Do not use for static diagrams or user stories.
---

# arch-storyboard

One HTML file, no network, no runtime libraries. ELK runs once at build time; a vanilla Web Animations player reads the baked geometry and the spec data.

## When to use / not use
- Use: an architecture that changes over time; current → target; step-by-step walkthrough; request/response and agent flows; CHANGED/UNCHANGED parts; a process or activity flow, a state machine, a call sequence or a project timeline told in steps.
- Do not use: static diagrams, user stories, editable diagrams.

## Workflow
1. **Gather** the nodes, connections and story from the user, or from the code/docs they point to. Settle the open story questions first with `references/interview.md`. Decide layout *intent* yourself: `layer`, `order`, `ports`, `group`, `size`, `spread`, `gap`.
2. **Write** `spec.json` (start one with `arch-storyboard init <template> spec.json`; `types` lists the templates for each diagram type) (data only — never coordinates or routes as x/y). See `references/spec-schema.md`.
3. **Validate** (also `fmt` to tidy a spec, `diff old.json new.json --full --json` to compare story content and order as well as the diagram, `types` to list the diagram types): `node scripts/validate.mjs spec.json` — names the failing JSON path and the fix. `--json` prints one verdict (`ok` plus each problem's `path`, `problem` and `fix`) for a program to read; `--strict` makes warnings fail; `--root DIR` checks each `source` path.
4. **Build**: `node scripts/build.mjs spec.json out/` — validates, runs ELK once, checks geometry and text, writes `out/index.html`. `--json` prints the verdict with the layout counts (`crossings`, `againstFlow`, `bends`, `groupPass`).
5. **Verify**: `python3 scripts/verify.py spec.json out/ --shots shots/` — headless Chrome at 1280 px (`--browser firefox|webkit` for another engine); writes `verify.json` and exits 1 when a hard gate fails, naming the gates under `failed`; see `references/quality-gates.md`.
6. **Deliver** `out/index.html` (copy it to the caller's requested path) plus the spec. Never patch generated HTML to hide a defect: fix the spec, a hint or the runtime, then rebuild.

## Export (optional)
`python3 scripts/gif.py index.html out.gif` records the whole loop as an animated GIF (fit mode, so the full diagram shows). `node scripts/export.mjs spec.json svg/` writes one standalone SVG per step (`step-1.svg`, `step-2.svg`, ...) from the same baked geometry as the page, for documents and slides; the files carry their own styling and make no external request. Through the CLI, `arch-storyboard export spec.json svg/ --png` also writes a PNG per step (Python 3 with playwright, and Chrome).

## Authoring rules
- Nodes carry `size`, `layer`, `order`, `port sides`, `kind` and optional group membership. ELK decides positions and routes. A group that spans layers uses `"spanLayers": true`; its box is computed from its member cards at build time. In a layered diagram, `layer` may be left out of cards and boundaries too: the build places them from the steps, and a boundary with neither `layer` nor `spanLayers` spans layers by itself (TASK-186.1).
- Text must fit at build time: short single-line titles/sub-lines; no runtime wrapping or measurement.
- All visual semantics are data: `traffic` (packet colour/shape/fill/icon/trail), `edgeKinds` (colour/dash/width/end markers), `kinds` (node colour/icon), `badgeRules`, `legend`. A new traffic kind, entity or step needs no code change. A kind name uses only letters, digits, `-` and `_`; every colour is `#rrggbb`; a `legend` entry names a declared traffic or edge kind.
- Request and response must differ by shape or fill, not colour alone.
- Shapes: set `shape` on a kind or a node — `database`, `queue`, `device`, `document`, `cloud` (external system), `decision`, `terminal` (start, end or state); the default is a card. A shape is drawn in the same box, so hints work the same. `cloud`, `decision` and `terminal` centre their text and show no icon.
- Flows and state machines (self-loops and return transitions need hand-listed ports, see `references/layout-hints.md`): add `label` to a link ("yes", "no", an event name) and set `"direction": "DOWN"` for top-to-bottom. When two links join the same pair of nodes, give a journey `links` (link ids) in place of `route`. Two nodes joined by a link cannot share a layer.
- Wire each relationship once: two links running the same direction between one pair of nodes warn as overwired — keep one, or route the second hop through another node (a way back is its own link in the other direction).
- Ports are optional on a layered spec. When no node lists ports, the build draws bundled wires: the links leaving one card (or arriving at one) share a trunk that splits near the ends, so a fan-out or fan-in reads as one wire. List ports by hand only when a side or an order matters — that switches to one port per link end, and links that cross at a card are untangled by swapping those ports.
- Sequence diagrams: set `"diagram": "sequence"`. Nodes are participants (left to right by `order`; no `layer` or `ports`), links are messages in top-to-bottom order with `from`/`to` as participant ids and a `label`, and journeys use `links`. Optional `frames` (`alt`/`loop`/`opt` boxes around message ids) and `links[].activate` (activation bars) reveal with the messages' `from_step`. The stage is 588 px high at 1280×720 and a message costs 36 px, a frame 22 and a phase 34, so 11 messages with two frames and one phase just fit; `validate` warns with the estimate when a spec is taller.
- Timeline (Gantt-style) diagrams: set `"diagram": "timeline"`. Nodes are task bars with `start`, `end` and `row`; links are dependencies that run forward in time; no `layer`, `ports` or `size`. See `references/spec-schema.md`.
- Other types, each with its own section in `references/spec-schema.md` and a template in `init`: `entity` (entities with `fields`, links with `card` such as `1:N`), `class` (`attributes`, `methods`, links with `rel`), `swimlane` (`lanes`, a `lane` per node), `deployment` (nested `groups` with `parent`, up to three levels) and `tree` (each node names its `parent`; `"side": "both"` makes a mind map).
- C4 levels and agentic systems: draw the levels inside each other in one layered spec. A group with `"closed": [steps]` is one box with a name and `sub` lines in those steps, and a step with `"zoom": "group id"` moves the camera into it. `init c4` writes one; `references/c4.md` says what belongs on each level.
- Several stories on one system (a normal request, a scheduled one, a failure): write `stories: [{id, title, group, about, steps}]` in place of `steps`, leave `layer` and `order` out (the build places the cards) and mark what breaks with `"badges": {"id": "failed"}` in the step. The page gets a story menu and draws one story's links at a time. Layered and deployment diagrams; `init stories` writes one. See "Several stories" in `references/spec-schema.md`.
- An architecture in CALM (FINOS's format, a file with `nodes`, `relationships` and `flows`): `validate`, `build`, `export` and `verify` take the CALM file in place of a spec, and each flow becomes a story. For better titles, a failure story or other looks write a second file with `"calm": "<file>"`; `init calm` writes a pair. Never copy the architecture into a spec by hand. See `references/calm.md`. With `"diagram": "sequence"` that second file draws one flow as a sequence diagram, and `"flows": ["<file>"]` reads flows kept in files of their own.
- A CALM timeline (a file with `moments`, each the path of an architecture): `build` takes it in place of a spec, and each moment is a step where what is new, changed or gone is marked. For own titles, captions or colours write a second file with `"calm": "<timeline file>"` and `steps` that name a `moment`. See `references/calm.md`.
- Offer voice (`"features": ["voice"]`, speaks the captions with a local voice) or the 3D view (`"3d"`, layered and deployment diagrams) only when the user asks for them. Set `lang` when the text is not English.
- Steps hold captions, appearance/ghost state, badges and status chips. Journeys are ordered node `route`s; the build resolves them to baked hops. Use visible links and endpoints. Timing can be seconds or a reference to an earlier journey such as `"journeyId.start|turn|end"` with `offset`.

## Critique loop (optional, at most 3 rounds)
Run `build --json` and read the layout counts, screenshot every step (`verify.py --shots`), look at the images, then fix only spec hints (order, gaps, port sides, sizes, text) and rebuild. Stop after 3 rounds; report anything still imperfect.

## References
- `references/interview.md` — the questions to settle before writing a spec.
- `references/spec-schema.md` — every field, short example, validator errors and fixes.
- `references/c4.md` — C4 levels, and what to draw for an AI agent: its decision loop, its limits, a token passed on for a user.
- `references/calm.md` — a CALM architecture as the source: what is drawn from it, and the second file for the presentation.
- `references/layout-hints.md` — what works in ELK, what is ignored, and the build's geometry checks.
- `references/visual-language.md` — data-driven packets/edges/badges/chips/legend and accessibility.
- `references/quality-gates.md` — text measurement, scale, pacing, verification commands and claim limits.

## Defaults you can rely on
- Output: one HTML file, typically 70–90 KB; build well under 3 s.
- Loop target: 45–90 s at 1×; durations come from path length and `pacing.speed`.
- URLs: `?step=N` starts at step N, `?story=ID&step=N` at a story's step N, `?card=ID` opens a card's panel; `?step=N&paused&t=3.2` freezes a repeatable frame for screenshots/tests; `?theme=light|dark` fixes the theme (otherwise the system setting, light when there is none; the Dark/Light button switches). Keyboard: Left and Right (step), Home and End (first and last step), Space (play or pause), Escape (close the side panel), `r` (the step's route in words), `l` (loop), `t` (theme). Clicking a card opens its panel (`about`, `watch`, connected cards, steps, `source`); Escape or Close closes it. Clicking a boundary's title folds or unfolds it (its cards, chips and the wires that end inside hide; nested boundaries fold with the parent) — page-only: the export and the verifier draw the expanded picture. `prefers-reduced-motion` starts paused.
- Picture modes at every width: a picture that fits 1280×720 at readable size opens scaled to fit; a larger one (`DATA.scale` under 1) opens at natural size with two-axis scrolling and the Fit button gives the scaled overview (`?fit` forces it). While playing, the stage follows the packet on both axes unless the user scrolled manually (that wins for the step) or `prefers-reduced-motion` is set. The build still fails past ~2 screens (scale under 0.6): split the story.
- Dependency: `elkjs` (EPL-2.0) is the one dependency, used **at build time only**, and is not in the HTML. Document this to users; no runtime licences are shipped.
- Claim only what the non-lane-aligned building access example and the verifier actually demonstrate. Every example is verified in headless Chrome, measured at 1280 and 1920 px, and five pages also in Firefox and WebKit (the engine of Safari); narrower widths have layout tests only, and Safari itself and phones are not tested.
