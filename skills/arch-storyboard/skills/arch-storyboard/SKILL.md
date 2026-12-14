---
name: arch-storyboard
description: Build a self-contained animated diagram as one offline HTML file that plays a story step by step, in light or dark. Covers architecture diagrams (current to target), process and activity flows, state machines and sequence diagrams, plus project timelines, entity-relationship and class diagrams, swimlanes, deployment views and trees or mind maps, with shapes for databases, queues, devices, documents and external systems. Use when asked to animate a transition, compare current vs target, walk through an architecture, a process, a state model, a call sequence or a project timeline step by step, show request/response or agent flows, or mark CHANGED/UNCHANGED parts. Do not use for static diagrams or user stories.
license: MIT
compatibility: Requires Node 20 or later, with its package runner. The optional verify step also needs Python 3 with Pillow, numpy and playwright, and Chrome.
---

# arch-storyboard

One HTML file, no network, no runtime libraries. The `arch-storyboard` package runs ELK once at build time; the file it writes holds a vanilla Web Animations player that reads the baked geometry and the spec data.

## When to use / not use
- Use: an architecture that changes over time; current → target; step-by-step walkthrough; request/response and agent flows; CHANGED/UNCHANGED parts; a process or activity flow, a state machine, a call sequence or a project timeline told in steps; a data model, a class model, a swimlane process, a deployment view, a tree or a mind map built up step by step.
- Do not use: static diagrams, user stories, editable diagrams.

## Find arch-storyboard

Every command runs the package through the package runner that ships with Node 20 or later. Where this file shows `arch-storyboard@1.3.1 <command>`, run that package at that exact version through the runner, with its yes option (it accepts the one-time fetch) and its quiet log level. Every option named below is the long flag of the same name. Find the package where it already is, once, before the first command. Read the project's root `package.json` first.

- **The project's own.** When `package.json` lists arch-storyboard, run that one: write each command with `arch-storyboard` in place of `arch-storyboard@1.3.1`, and the runner's no-fetch, offline options in place of its yes option. When it is older than `1.0.1`, say so, with the project's own way to upgrade it to `1.3.1` as a development dependency, and stop. If the runner says it is missing, ask the user to set up the project's own dependencies first, and stop.
- **This version, already on the machine:**

  Ask the package for its version through the runner with its no-fetch, offline and quiet options.

  It uses no network. When it prints `1.3.1`, run the commands as written.
- **Not there: ask before fetching.** Say what and from where: the package `arch-storyboard@1.3.1` and its one dependency `elkjs` (the layout engine, used only at build time), about 8 MB unpacked, from the public package registry. Offer to add it to the project as a development dependency with the project's own package manager, or to let the runner fetch it once, and do neither until the user picks one.

## Workflow
1. **Gather** the nodes, connections and story from the user, or from the code/docs they point to. Settle the open story questions first with `references/interview.md`. Decide layout *intent* yourself: `layer`, `order`, `ports`, `group`, `size`, `spread`, `gap`.
2. **Write** `spec.json` (data only — never coordinates or routes as x/y). `arch-storyboard@1.3.1 init <template> spec.json` writes a worked spec to start from, and `arch-storyboard@1.3.1 types` lists the twelve templates, one per diagram type. See `references/spec-schema.md`.
3. **Validate**: `arch-storyboard@1.3.1 validate spec.json` — names the failing JSON path and the fix. The json option prints one verdict for a program to read, the strict option makes warnings fail, and the root option with a folder checks each `source` path. `fmt spec.json` tidies a spec and `diff old.json new.json` compares two (the full option adds the story and settings, the json option prints the comparison for a program).
4. **Build**: `arch-storyboard@1.3.1 build spec.json out/` — validates, runs ELK once, checks geometry and text, writes `out/index.html`. The json option prints the verdict with the layout counts (`crossings`, `againstFlow`, `bends`, `groupPass`).
5. **Verify** (optional): `arch-storyboard@1.3.1 verify spec.json out/` with the shots option and a folder for the screenshots — headless Chrome at 1280 px; it writes `verify.json` and exits 1 when a hard gate fails, naming the gates under `failed`; see `references/quality-gates.md`. It needs Python 3 with Pillow, numpy and playwright, and Chrome. Ask before adding any of them, and skip the step when the user declines; report that the build passed its own geometry and text checks but was not verified in a browser.
6. **Deliver** `out/index.html` (copy it to the caller's requested path) plus the spec. Never patch generated HTML to hide a defect: fix the spec, a hint or the runtime, then rebuild.

## Export (optional)
`arch-storyboard@1.3.1 export spec.json svg/` writes one standalone SVG per step (`step-1.svg`, `step-2.svg`, ...) for documents and slides; the files carry their own styling and make no external request. Add the png option for a PNG per step: it needs Python 3 with playwright and Chrome, so ask before adding either, and deliver the SVGs when the user declines.

## Authoring rules
- Nodes carry `size`, `layer`, `order`, `port sides`, `kind` and optional group membership. ELK decides positions and routes. A group that spans layers uses `"spanLayers": true`; its box is computed from its member cards at build time.
- Text must fit at build time: short single-line titles/sub-lines; no runtime wrapping or measurement.
- All visual semantics are data: `traffic` (packet colour/shape/fill/icon/trail), `edgeKinds` (colour/dash/width/end markers), `kinds` (node colour/icon), `badgeRules`, `legend`. A new traffic kind, entity or step needs no code change. A kind name uses only letters, digits, `-` and `_`; every colour is `#rrggbb`; a `legend` entry names a declared traffic or edge kind.
- Request and response must differ by shape or fill, not colour alone.
- Shapes: set `shape` on a kind or a node — `database`, `queue`, `device`, `document`, `cloud` (external system), `decision`, `terminal` (start, end or state); the default is a card. A shape is drawn in the same box, so hints work the same. `cloud`, `decision` and `terminal` centre their text and show no icon.
- Flows and state machines: add `label` to a link ("yes", "no", an event name) and set `"direction": "DOWN"` for top-to-bottom. When two links join the same pair of nodes, give a journey `links` (link ids) in place of `route`. Two nodes joined by a link cannot share a layer.
- Wire each relationship once: two links running the same direction between one pair of nodes warn as overwired — keep one, or route the second hop through another node (a way back is its own link in the other direction).
- Ports are optional on a layered spec. When no node lists ports, the build draws bundled wires: the links leaving one card (or arriving at one) share a trunk that splits near the ends, so a fan-out or fan-in reads as one wire. List ports by hand only when a side or an order matters — that switches to one port per link end, and links that cross at a card are untangled by swapping those ports.
- Sequence diagrams: set `"diagram": "sequence"`. Nodes are participants (left to right by `order`; no `layer` or `ports`), links are messages in top-to-bottom order with `from`/`to` as participant ids and a `label`, and journeys use `links`. Optional `frames` (`alt`/`loop`/`opt` boxes around message ids) and `links[].activate` (activation bars) reveal with the messages' `from_step`. About 12 messages fit.
- Timeline (Gantt-style) diagrams: set `"diagram": "timeline"`. Nodes are task bars with `start`, `end` and `row`; links are dependencies that run forward in time; no `layer`, `ports` or `size`.
- Other types, each with its own section in `references/spec-schema.md` and a template in `init`: `entity` (entities with `fields`, links with `card` such as `1:N`), `class` (`attributes`, `methods`, links with `rel`), `swimlane` (`lanes`, a `lane` per node), `deployment` (nested `groups` with `parent`, up to three levels) and `tree` (each node names its `parent`; `"side": "both"` makes a mind map).
- Steps hold captions, appearance/ghost state, badges and status chips. Journeys are ordered node `route`s; the build resolves them to baked hops. Use visible links and endpoints. Timing can be seconds or a reference to an earlier journey such as `"journeyId.start|turn|end"` with `offset`.

## Critique loop (optional, at most 3 rounds)
Run `build` with the json option and read the layout counts, screenshot every step (`verify` with the shots option), look at the images, then fix only spec hints (order, gaps, port sides, sizes, text) and rebuild. Stop after 3 rounds; report anything still imperfect.

## References
- `references/interview.md` — the questions to settle before writing a spec.
- `references/spec-schema.md` — every field, short example, validator errors and fixes.
- `references/layout-hints.md` — what works in ELK, what is ignored, and the build's geometry checks.
- `references/visual-language.md` — data-driven packets/edges/badges/chips/legend and accessibility.
- `references/quality-gates.md` — text measurement, scale, pacing, verification commands and claim limits.

## Defaults you can rely on
- Output: one HTML file, typically 50–70 KB; build well under 3 s.
- Loop target: 45–90 s at 1×; durations come from path length and `pacing.speed`.
- URLs: `?step=N` starts at step N; `?step=N&paused&t=3.2` freezes a repeatable frame for screenshots/tests; `?theme=light|dark` fixes the theme (otherwise the system setting, light when there is none; the Dark/Light button switches). Keyboard: Left and Right (step), Home and End (first and last step), Space (play or pause), `l` (loop), `t` (theme). Clicking a boundary's title folds or unfolds it (its cards, chips and the wires that end inside hide; nested boundaries fold with the parent) — page-only: the export and the verifier draw the expanded picture. `prefers-reduced-motion` starts paused.
- Picture modes at every width: a picture that fits 1280×720 at readable size opens scaled to fit; a larger one opens at natural size with two-axis scrolling and the Fit button gives the scaled overview (`?fit` forces it). While playing, the stage follows the packet unless the user scrolled manually or `prefers-reduced-motion` is set. The build fails past about two screens (scale under 0.6): split the story.
- Dependency: `elkjs` (EPL-2.0) is a **build-time dependency only** and is not in the HTML. Document this to users; no runtime licences are shipped.
- Claim only what the non-lane-aligned building access example and the verifier actually demonstrate. Headless Chrome is the tested browser, measured at 1280 and 1920 px; narrower widths have layout tests only, and other browsers are not tested.
