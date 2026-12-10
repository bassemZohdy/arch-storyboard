---
name: arch-storyboard
description: Build a self-contained animated diagram as one offline HTML file that plays a story step by step, in light or dark. Covers architecture diagrams (current to target), process and activity flows, state machines and sequence diagrams, with shapes for databases, queues, devices, documents and external systems. Use when asked to animate a transition, compare current vs target, walk through an architecture, a process, a state model or a call sequence step by step, show request/response or agent flows, or mark CHANGED/UNCHANGED parts. Do not use for static diagrams, class or entity-relationship diagrams, Gantt charts, or user stories.
license: MIT
compatibility: Requires Node 20 or later, with npx. The optional verify step also needs Python 3 with Pillow, numpy and playwright, and Chrome.
---

# arch-storyboard

One HTML file, no network, no runtime libraries. The `arch-storyboard` npm package runs ELK once at build time; the file it writes holds a vanilla Web Animations player that reads the baked geometry and the spec data.

## When to use / not use
- Use: an architecture that changes over time; current → target; step-by-step walkthrough; request/response and agent flows; CHANGED/UNCHANGED parts; a process or activity flow, a state machine or a call sequence told in steps.
- Do not use: static diagrams, class or entity-relationship diagrams, Gantt charts, user stories, editable diagrams.

## Find arch-storyboard

Every command runs the package through npx (Node 20 or later), found where it already is, once, before the first command. Read the project's root `package.json` first.

- **The project's own.** When `package.json` lists arch-storyboard, run that one: write each command with `arch-storyboard` for `arch-storyboard@1.2.0`, and `--no --offline` for `--yes`. When it is older than `1.0.1`, say so, with the project's own command to upgrade (`npm install --save-dev arch-storyboard@1.2.0`), and stop. If npx says it is missing, ask the user to install the project's dependencies, and stop.
- **This version, already on the machine:**

  ```bash
  npx --no --offline --loglevel=error arch-storyboard@1.2.0 --version
  ```

  It uses no network. When it prints `1.2.0`, run the commands as written.
- **Not there: ask before downloading.** Say what and from where: the npm package `arch-storyboard@1.2.0` and its one dependency `elkjs` (the layout engine, used only at build time), about 8 MB unpacked, from the npm registry. Offer to install it into the project (`npm install --save-dev arch-storyboard@1.2.0`) or to let npx fetch it once, and run neither until the user picks one.

## Workflow
1. **Gather** the nodes, connections and story from the user, or from the code/docs they point to. Settle the open story questions first with `references/interview.md`. Decide layout *intent* yourself: `layer`, `order`, `ports`, `group`, `size`, `spread`, `gap`.
2. **Write** `spec.json` (data only — never coordinates or routes as x/y). See `references/spec-schema.md`.
3. **Validate**: `npx --yes --loglevel=error arch-storyboard@1.2.0 validate spec.json` — names the failing JSON path and the fix.
4. **Build**: `npx --yes --loglevel=error arch-storyboard@1.2.0 build spec.json out/` — validates, runs ELK once, checks geometry and text, writes `out/index.html`.
5. **Verify** (optional): `npx --yes --loglevel=error arch-storyboard@1.2.0 verify spec.json out/ --shots shots/` — headless Chrome at 1280 px; see `references/quality-gates.md`. It needs Python 3 with Pillow, numpy and playwright, and Chrome. Ask before installing any of them, and skip the step when the user declines; report that the build passed its own geometry and text checks but was not verified in a browser.
6. **Deliver** `out/index.html` (copy it to the caller's requested path) plus the spec. Never patch generated HTML to hide a defect: fix the spec, a hint or the runtime, then rebuild.

## Export (optional)
`npx --yes --loglevel=error arch-storyboard@1.2.0 export spec.json svg/` writes one standalone SVG per step (`step-1.svg`, `step-2.svg`, ...) for documents and slides; the files carry their own styling and make no external request. Add `--png` for a PNG per step: it needs Python 3 with playwright and Chrome, so ask before installing either, and deliver the SVGs when the user declines.

## Authoring rules
- Nodes carry `size`, `layer`, `order`, `port sides`, `kind` and optional group membership. ELK decides positions and routes. A group that spans layers uses `"spanLayers": true`; its box is computed from its member cards at build time.
- Text must fit at build time: short single-line titles/sub-lines; no runtime wrapping or measurement.
- All visual semantics are data: `traffic` (packet colour/shape/fill/icon/trail), `edgeKinds` (colour/dash/width), `kinds` (node colour/icon), `badgeRules`, `legend`. A new traffic kind, entity or step needs no code change.
- Request and response must differ by shape or fill, not colour alone.
- Shapes: set `shape` on a kind or a node — `database`, `queue`, `device`, `document`, `cloud` (external system), `decision`, `terminal` (start, end or state); the default is a card. A shape is drawn in the same box, so hints work the same. `cloud`, `decision` and `terminal` centre their text and show no icon.
- Flows and state machines: add `label` to a link ("yes", "no", an event name) and set `"direction": "DOWN"` for top-to-bottom. When two links join the same pair of nodes, give a journey `links` (link ids) in place of `route`. Two nodes joined by a link cannot share a layer.
- Wire each relationship once: two links running the same direction between one pair of nodes warn as overwired — keep one, or route the second hop through another node (a way back is its own link in the other direction).
- Ports are optional on a layered spec. When no node lists ports, the build draws bundled wires: the links leaving one card (or arriving at one) share a trunk that splits near the ends, so a fan-out or fan-in reads as one wire. List ports by hand only when a side or an order matters — that switches to one port per link end, and links that cross at a card are untangled by swapping those ports.
- Sequence diagrams: set `"diagram": "sequence"`. Nodes are participants (left to right by `order`; no `layer` or `ports`), links are messages in top-to-bottom order with `from`/`to` as participant ids and a `label`, and journeys use `links`. About 12 messages fit.
- Steps hold captions, appearance/ghost state, badges and status chips. Journeys are ordered node `route`s; the build resolves them to baked hops. Timing can be seconds or `"journeyId.start|turn|end"` with `offset`.

## Critique loop (optional, at most 3 rounds)
Screenshot every step (`verify --shots`), look at the images, then fix only spec hints (order, gaps, port sides, sizes, text) and rebuild. Stop after 3 rounds; report anything still imperfect.

## References
- `references/interview.md` — the questions to settle before writing a spec.
- `references/spec-schema.md` — every field, short example, validator errors and fixes.
- `references/layout-hints.md` — what works in ELK, what is ignored, and the build's geometry checks.
- `references/visual-language.md` — data-driven packets/edges/badges/chips/legend and accessibility.
- `references/quality-gates.md` — text measurement, scale, pacing, verification commands and claim limits.

## Defaults you can rely on
- Output: one HTML file, typically 30–60 KB; build well under 3 s.
- Loop target: 45–90 s at 1×; durations come from path length and `pacing.speed`.
- URLs: `?step=N` starts at step N; `?step=N&paused&t=3.2` freezes a repeatable frame for screenshots/tests. Keyboard: Space, ←, →. Clicking a boundary's title folds or unfolds it (its cards, chips and the wires that end inside hide; nested boundaries fold with the parent) — page-only: the export and the verifier draw the expanded picture. `prefers-reduced-motion` starts paused.
- Dependency: `elkjs` (EPL-2.0) is a **build-time dependency only** and is not in the HTML. Document this to users; no runtime licences are shipped.
- Claim only what the non-lane-aligned building access example and the verifier actually demonstrate. Headless Chrome at 1280/1920 px is the tested browser/viewport; other browsers and smaller viewports are not tested.
