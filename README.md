# arch-storyboard

An Agent Skill that turns a data-only spec into **one self-contained, offline HTML file** that plays a diagram as a story, step by step. ELK runs at build time; the browser runtime is vanilla JS + Web Animations, with no library and no network request.

- Skill entry: [`SKILL.md`](SKILL.md)
- Spec schema: [`references/spec-schema.md`](references/spec-schema.md)
- Measured results: [`docs/RESULT.md`](docs/RESULT.md)
- Provider plugin packaging: [`plugins/README.md`](plugins/README.md)
- Tests and how to run them: [`tests/README.md`](tests/README.md)
- What changed: [`CHANGELOG.md`](CHANGELOG.md); open tasks: [`TODO.md`](TODO.md); current state and working rules: [`HANDOFF.md`](HANDOFF.md)
- All forty-three examples on one page: [`docs/gallery.html`](docs/gallery.html)

## What it draws

| Diagram | What the story shows | Example |
|---|---|---|
| Architecture | A system moving from its current to its target state, with NEW, CHANGED and UNCHANGED parts | [`01`](examples/01-monolith-to-services) to [`04`](examples/04-smart-city-agent), [`08`](examples/08-release-pipeline) |
| C4 levels | One system as context, containers and components in one picture: a step opens a box and zooms into it | [`41`](examples/41-agent-c4-levels) |
| Several stories | One system and a menu of requests: a normal one, one that runs at night, one that fails | [`44`](examples/44-shop-stories) |
| A CALM architecture | A file in [CALM](https://calm.finos.org/), the open architecture format of FINOS: each of its flows plays as a story | [`45`](examples/45-calm-shop) |
| Process or activity flow | Steps, decisions and labelled branches, and how the flow changes | [`05`](examples/05-refund-process-flow) |
| State machine | States and labelled transitions, left to right or top to bottom | [`06`](examples/06-order-state-machine) |
| Entity-relationship | Entities with typed fields and crow's-foot relationships, added step by step | [`11`](examples/11-shop-data-model) |
| Class | Classes and interfaces with attribute and method blocks and UML relationships, added step by step | [`12`](examples/12-payment-classes) |
| Swimlane | A process whose steps sit in named lanes (one per actor), with hand-offs between lanes | [`13`](examples/13-support-handoff) |
| Deployment | Nested boxes (region, cluster, zone) with components inside and links between them, up to three levels | [`14`](examples/14-deployment-regions) |
| Tree or mind map | One root and nested children, left to right, revealed level by level | [`15`](examples/15-product-areas) |
| Mind map | A tree with branches on both sides of the root | [`16`](examples/16-mind-map) |
| Sequence diagram | Participants, lifelines and messages in order, added step by step | [`07`](examples/07-checkout-sequence), [`09`](examples/09-retry-sequence) |
| Timeline (Gantt-style) | Tasks as bars on a time axis with dependencies, added step by step | [`10`](examples/10-project-timeline) |

Run `npx arch-storyboard types` to list the types, and `npx arch-storyboard init <template> spec.json` to start from a worked example. The templates are `architecture`, `streaming`, `c4`, `flow`, `state`, `sequence`, `timeline`, `entity`, `class`, `swimlane`, `deployment`, `tree`, `mindmap`, `stories` and `calm`.

Every page has step dots, Back/Play/Next, a speed control, a loop switch, a caption per step, a checklist of what each step adds and a legend.

## Quick start

```bash
npm install                                   # elkjs is used at build time only; it is not in the page
node scripts/validate.mjs examples/01-monolith-to-services/spec.json
node scripts/build.mjs   examples/01-monolith-to-services/spec.json out/
python3 scripts/verify.py examples/01-monolith-to-services/spec.json out/ --shots shots/   # optional
```

The built `out/index.html` works from `file://` with no network. `validate` and `build` name the failing JSON path and the fix, and exit 1 on a problem. `verify` opens the page in headless Chrome (Python 3 with Pillow, numpy and playwright), or in Firefox or WebKit with `--browser firefox|webkit`, writes `verify.json` and exits 1 when a hard gate fails; the gates are in [`references/quality-gates.md`](references/quality-gates.md). Tests: `npm test`; see [`tests/README.md`](tests/README.md).

## From a CALM file

An architecture that is already described in [CALM](https://calm.finos.org/) needs no spec. `validate`, `build`, `export`, `verify` and `diff` take the CALM file itself:

```bash
node scripts/build.mjs examples/45-calm-shop/shop.architecture.json out/
```

Its parts become cards, its containers boundaries and each of its flows a story; the build places everything. A file without a flow is refused, because there is nothing to play; flows that are kept in files of their own are listed under `flows` in a small second file. For better titles, a story about a failure or other colours, write a small second file that names the CALM file in `calm`, as [`examples/45-calm-shop/spec.json`](examples/45-calm-shop/spec.json) does; the architecture itself stays in CALM. Hosts, ports, controls and metadata never reach the page. Details: [`references/calm.md`](references/calm.md).

One flow can also be drawn as a sequence diagram, who calls whom and in what order: write `"diagram": "sequence"` in the second file.

A [CALM timeline](references/calm.md) (a file with `moments`) builds the same way: each moment is one step, and the picture shows which parts arrive, change or go. A second file that names the timeline in `calm` gives it your own titles, captions and colours. It is not the Gantt-style timeline above.

## Examples

Each folder holds the spec, the built page (`index.html`, open it directly), the verifier result and a screenshot of every step in light and dark.

### Layered: architecture, process flows and state machines

| Example | What it shows | Size |
|---|---|---|
| [`examples/01-monolith-to-services`](examples/01-monolith-to-services) | The basic example: a monolith split into services behind a front door, one service per step | 8 nodes, 4 steps |
| [`examples/02-batch-to-streaming`](examples/02-batch-to-streaming) | A nightly batch gains an event stream and a live view, then the batch path is retired | 8 nodes, 4 steps |
| [`examples/03-building-access-policy`](examples/03-building-access-policy) | Building access with a policy loop: a cycle and a group that spans layers | 9 nodes, 4 steps |
| [`examples/04-smart-city-agent`](examples/04-smart-city-agent) | Adding an autonomous agent to a smart city app: groups, six steps, four traffic kinds | 19 nodes, 6 steps |
| [`examples/05-refund-process-flow`](examples/05-refund-process-flow) | A process flow with decisions and labelled branches: manual review gains an automatic path | 8 nodes, 4 steps |
| [`examples/06-order-state-machine`](examples/06-order-state-machine) | A state machine drawn top to bottom, gaining a hold state and returns | 6 states, 3 steps |
| [`examples/08-release-pipeline`](examples/08-release-pipeline) | A release pipeline gains a canary stage: step-level `appear`, `source` links to code, a cloud shape and labelled links | 6 nodes, 3 steps |
| [`examples/17-circuit-breaker`](examples/17-circuit-breaker) | A state machine with a self-loop and hand-listed ports: a circuit breaker closes, trips open and tries half-open | 3 states, 5 transitions |
| [`examples/19-iot-telemetry`](examples/19-iot-telemetry) | A layered flow with two groups that span layers, queue, database and device shapes and fan-in bundling | a plant-floor to cloud pipeline |
| [`examples/28-saas-platform`](examples/28-saas-platform) | A busier layered diagram: three groups, per-kind ports on a fan-out card, billing then tenant webhooks | 16 nodes, 3 steps |
| [`examples/35-data-platform`](examples/35-data-platform) | A wide layered diagram that opens at natural size and follows the packet: twenty nodes over seven columns | 20 nodes, 3 steps |
| [`examples/40-chat-agent`](examples/40-chat-agent) | Two scenarios in one OpenShift cluster: a cluster box around two namespace boxes, named checkpoints (Model → Tools if needed → Save → Reply), an optional parallel trace and dimmed unused paths | 9 nodes, 8 links, 2 steps |
| [`examples/36-request-lifecycle`](examples/36-request-lifecycle) | A layered diagram drawn top to bottom, with an edge group and a spanning application group | 10 nodes, 3 steps |
| [`examples/39-download-states`](examples/39-download-states) | A state machine of eight states with two loops, a hand-ported pause/resume pair and a wide picture that opens at natural size | 8 nodes, 11 links, 3 steps |
| [`examples/41-agent-c4-levels`](examples/41-agent-c4-levels) | A support agent on three C4 levels: a closed system box opens into containers, then a zoom into the orchestrator shows its loop | 12 nodes, 4 steps |
| [`examples/42-agent-decision-loop`](examples/42-agent-decision-loop) | An agent's decision loop drawn twice, as a flow and as a state machine that moves with it, with a limit that hands over to a person | 12 nodes, 3 steps |
| [`examples/43-agent-token-hops`](examples/43-agent-token-hops) | A token passed on for a user: the agent swaps the user's token for its own, every hop checks it, and the shortcut is refused | 7 nodes, 4 steps |
| [`examples/44-shop-stories`](examples/44-shop-stories) | An online shop in four stories: an order, a refused card, the nightly check, and a card provider that is down. The build places the cards by itself | 12 nodes, 14 links, 18 steps |
| [`examples/45-calm-shop`](examples/45-calm-shop) | An online shop from its CALM file: two flows, and a failure story from the second file | 11 nodes, 10 links, 8 steps |

### Sequence

| Example | What it shows | Size |
|---|---|---|
| [`examples/07-checkout-sequence`](examples/07-checkout-sequence) | A sequence diagram: a risk check is added before payment | 5 participants, 10 messages, 3 steps |
| [`examples/09-retry-sequence`](examples/09-retry-sequence) | A sequence with a `loop` and an `opt` frame, a self-message and an activation list: a failed email is retried | 4 participants, 10 messages, 3 steps |
| [`examples/18-oauth-login`](examples/18-oauth-login) | A sequence with an `opt` and an `alt` frame: an OAuth sign-in with an identity provider | 4 participants, 11 messages |
| [`examples/29-cache-aside`](examples/29-cache-aside) | A sequence with an `alt` frame, a nested `loop` frame, an `opt` frame and self-messages: a cache-aside read that retries the database | 4 participants, 11 messages, 3 steps |
| [`examples/32-password-reset`](examples/32-password-reset) | A sequence with two phases and status chips on the participants: a one-time password reset link | 4 participants, 9 messages, 3 steps |
| [`examples/38-payment-saga`](examples/38-payment-saga) | A sequence with self-messages, a retry loop and chips on every step, sized to the height budget | 5 nodes, 10 messages, 2 steps |

### Timeline

| Example | What it shows | Size |
|---|---|---|
| [`examples/10-project-timeline`](examples/10-project-timeline) | A timeline: a project plan gains a docs workstream and a security review before launch | 6 tasks, 5 dependencies, 3 steps |
| [`examples/24-migration-timeline`](examples/24-migration-timeline) | A timeline with fractional starts, shared rows and eight dependencies | W1–W17 axis |
| [`examples/33-conference-plan`](examples/33-conference-plan) | A busy timeline: thirteen tasks in eight rows with twelve dependencies, hops kept apart | 13 tasks, 12 dependencies, 3 steps |

### Entity-relationship

| Example | What it shows | Size |
|---|---|---|
| [`examples/11-shop-data-model`](examples/11-shop-data-model) | An entity-relationship diagram: a shop data model gains returns, then categories | 6 entities, 5 relationships, 3 steps |
| [`examples/22-library-model`](examples/22-library-model) | An entity diagram with a many-to-many junction, unique and foreign keys and a self-reference | library entities |
| [`examples/26-ticketing-model`](examples/26-ticketing-model) | An entity diagram drawn top to bottom (`direction: "DOWN"`): venues, events, seats, orders, payments and refunds | 7 entities, 3 steps |
| [`examples/37-retail-schema`](examples/37-retail-schema) | An entity model of wide tables (6–9 fields) that grows over three steps | 9 nodes, 3 steps |

### Class

| Example | What it shows | Size |
|---|---|---|
| [`examples/12-payment-classes`](examples/12-payment-classes) | A class diagram: an interface, a shared base class and an audit log, with inheritance, aggregation, composition and dependency | 7 classes, 6 relationships, 3 steps |
| [`examples/23-observer-pattern`](examples/23-observer-pattern) | A class diagram with an interface, an abstract class and an enum | observer classes |
| [`examples/27-command-undo`](examples/27-command-undo) | A class diagram drawn top to bottom: the command pattern with undo, an interface, three implementations and a macro | 5 classes, 3 steps |
| [`examples/34-library-classes`](examples/34-library-classes) | A class diagram drawn left to right with a cycle of associations whose return links loop round the outside | 7 classes, 3 steps |

### Swimlane

| Example | What it shows | Size |
|---|---|---|
| [`examples/13-support-handoff`](examples/13-support-handoff) | A swimlane flow: a support ticket handed between customer, agent and specialist, with a yes/no decision | 3 lanes, 8 steps, 3 story steps |
| [`examples/20-hospital-triage`](examples/20-hospital-triage) | A swimlane with four lanes and a severity decision | 4 lanes |
| [`examples/31-pull-request-review`](examples/31-pull-request-review) | A swimlane with a rework loop: checks, review and a loop back when changes are requested | 4 lanes, 7 steps, 3 story steps |

### Deployment

| Example | What it shows | Size |
|---|---|---|
| [`examples/14-deployment-regions`](examples/14-deployment-regions) | A deployment view: an EU region, then a US region added for failover, with nested cluster and data boxes | 6 boxes, 7 components, 3 steps |
| [`examples/21-k8s-deployment`](examples/21-k8s-deployment) | A deployment view nested three levels deep: region, cluster, namespaces | 8 components |

### Tree and mind map

| Example | What it shows | Size |
|---|---|---|
| [`examples/15-product-areas`](examples/15-product-areas) | A tree: a product breaks into three areas, their features and then details, one level per step | 16 topics, 3 steps |
| [`examples/16-mind-map`](examples/16-mind-map) | A two-sided mind map: four workstreams around a launch goal, with their parts | 15 topics, 3 steps |
| [`examples/25-org-chart-tree`](examples/25-org-chart-tree) | A top-down tree (`direction: "DOWN"`) four levels deep | org chart |
| [`examples/30-learning-rust`](examples/30-learning-rust) | A larger mind map: a goal, five branches, topics and sub-topics on both sides, revealed over three steps | 24 topics, 3 steps |

The first four are architecture stories, ordered from simplest to fullest. Start from the first one.

![Step 3 of the basic example, light theme](examples/01-monolith-to-services/screenshots/step-3.png)

![A process flow](examples/05-refund-process-flow/screenshots/step-3.png)

![A sequence diagram](examples/07-checkout-sequence/screenshots/step-2.png)

![A deployment view](examples/14-deployment-regions/screenshots/step-3.png)

![A mind map](examples/16-mind-map/screenshots/step-3.png)

## Watching the page

The picture fits the stage by default: it scales down so you see all of it, and text never renders below 12 px effective when the whole picture fits the 1280×720 stage. A larger picture opens at **natural size** — readable text, scrolled with wheel, trackpad or touch on both axes — and the always-visible **Fit** button (top right) switches to the scaled overview and back; `?fit` forces the overview.

While playing, the stage follows the moving packet on both axes. Scroll or drag yourself and the page stops following for the rest of the step (the next step re-arms it); with `prefers-reduced-motion` the page never auto-scrolls.

Boundaries (group boxes) collapse: click a boundary's title row to fold it to a pill — its cards, chips and the wires between them hide, wires to cards outside are redrawn to the pill, and a `+N` shows how many cards folded — and click again to expand. Nested boundaries fold with their parent. Folding is page-only state: exports and verifier screenshots always show the expanded picture.

A story can also draw a boundary closed: in the steps a group lists in `closed` it is one solid box with a name and a type, and `"zoom": "group id"` on a step moves the camera into it. Click a closed box to open it and zoom in; click its title row to close it. The exports draw closed boxes too, and always show the whole picture. [`references/c4.md`](references/c4.md) uses this to tell the C4 levels of a system, AI agents included.

A page with several stories has a menu next to the title. The step buttons, the step list in the footer, Home, End and Loop follow the chosen story, and only its links are drawn; the parts it does not use stay in place, dimmed. Next on its last step opens the next story, Back on its first step the one before. A part that breaks shows a red FAILED badge until the end of its story.

Steps are controlled from the header: labelled step dots, Back/Play/Next, loop, voice (on pages that have it), speed and the seek slider in the footer; the caption and the checklist are announced to screen readers. On a touch screen, swipe the caption or the header left or right to change step.

| Key | Does |
|---|---|
| Left, Right | previous, next step |
| Home, End | first, last step (of the chosen story) |
| Space | play or pause |
| `r` | the route of the step in words |
| `l` | loop on or off |
| `v` | voice on or off (a page with the `voice` feature) |
| `3` | 3D view on or off (a page with the `3d` feature) |
| `t` | light or dark |
| Escape | close the side panel |

Click a card, or focus it and press Enter or Space, to open its panel: what the part does (`about`), what to watch for (`watch`), the cards it connects to, the steps it appears in and its `source`. Opening pauses a playing story. Close, Escape or a second press on the same card closes the panel, and the story resumes only if the panel paused it; pressing Play, Pause or a step button meanwhile keeps the story as the reader left it. Folded or hidden cards cannot be opened. The panel is page-only: the exports do not show it.

The **Route** button next to the seek bar opens the same panel with every move of the step in words and in order, such as "Customer → Shop API → Orders", with the chips in between. It follows the story while it plays, and each name opens its card. Screen readers read the same text after the caption.

Optional page features are listed in the spec (`"features": ["voice"]`) or added for one build with `build spec.json out/ --features voice`. Voice reads each step aloud with a local voice of the page's `lang`, and is off until switched on; a page without the feature carries none of its code. `"3d"` adds a 3D view button (layered and deployment diagrams): the same layout turned and tilted, its cards raised as slabs; off on load, key `3`.

A key pressed with Ctrl, Cmd or Alt is left to the browser. Use Tab to reach a step in the checklist, then Space or Enter to jump to it. The screen-reader outline identifies dimmed previews and collapsed boundaries and omits their hidden contents. With looping off, Play restarts a finished story from step 1.

| URL | Does |
|---|---|
| `?step=N` | opens at step N |
| `?story=ID&step=N` | opens a story at its step N |
| `?card=ID` | opens a card's panel, at the first step that uses the card or at the one `step` and `story` name |
| `?step=N&paused&t=3.2` | freezes step N at 3.2 s, for a repeatable screenshot |
| `?theme=light`, `?theme=dark` | fixes the theme |
| `?fit` | opens the scaled overview of a large picture |
| `?step=N&cp=M` | opens step N at its Mth checkpoint |

## Light and dark

Pages follow the viewer's system theme and open light when there is none. The Dark/Light button switches, and `?theme=light` or `?theme=dark` in the URL fixes it. A spec's colours are written once, for dark; the build derives the light variants.

![The basic example, dark theme](examples/01-monolith-to-services/screenshots/dark/step-3.png)

## Shapes

A node is a card unless its kind or the node itself sets `shape`: `database`, `queue`, `device`, `document`, `cloud` (external system), `decision` or `terminal` (start, end or state). A shape is drawn inside the same box as a card, so layout hints work the same.

## Export

`python3 scripts/gif.py examples/05-refund-process-flow/index.html out.gif` writes an animated GIF of the whole loop in fit mode (the full diagram, `--fps 3`, `--width 800` by default, about 0.4 MB for a 60 s loop); every example folder carries one as `animation.gif`, made by `sh scripts/gifs-all.sh`. A GIF shows inline on GitHub and in chat; a per-step SVG is better for slides and documents. Screenshots in `screenshots/` are taken in fit mode too, so a wide diagram is whole.

`export` writes one standalone SVG per step for documents and slides, and PNG with `--png`. `--theme light|dark` picks the palette (dark unless told otherwise). Exporting a shorter story into the same folder removes the `step-N` files left from the longer one. A diagram with several stories gets one folder per story, named by its id; `--story ID` exports one of them, also with `--profile document`, and `gif.py --story ID` records one.

`export --profile document` is for READMEs and docs: `diagram.svg` is the last step cropped to the picture with its title, caption and flow underneath, and `summary.md` lists every step's flow. Add `--animated` for `diagram-animated.svg`, one self-contained looping SVG (no script, so it plays as `![](diagram-animated.svg)` on GitHub; with reduced motion on it shows the final frame). `scripts/gif.py --max-kb N` keeps a GIF inside a size budget by lowering the frame rate, then the width.

## Use it from npm

The npm package ships a CLI, so no clone is needed (Node 22 or later):

```bash
npx arch-storyboard@1.6.0 init flow spec.json   # a worked spec to start from; `types` lists the templates
npx arch-storyboard@1.6.0 validate spec.json [--json] [--strict] [--root DIR]   # --strict fails on warnings; --root checks each `source` path
npx arch-storyboard@1.6.0 build spec.json out/ [--json] [--features 3d,voice]   # --json prints one verdict with the layout counts; --features adds page features for this build
npx arch-storyboard@1.6.0 fmt spec.json [--check]   # reading-order keys, two-space indent
npx arch-storyboard@1.6.0 diff old.json new.json [--full] [--json]   # nodes and links added, removed or changed; --full adds story and settings
npx arch-storyboard@1.6.0 types   # the diagram types and their init templates
npx arch-storyboard@1.6.0 verify spec.json out/ --shots shots/   # optional: Python 3 with Pillow, numpy, playwright, and Chrome; exits 1 when a gate fails
npx arch-storyboard@1.6.0 export spec.json svg/ [--png] [--theme light|dark] [--story ID] [--profile document [--animated]]   # one standalone SVG per step (dark unless told otherwise); --png needs Python 3 with playwright and Chrome
```

For `diff`, exit 0 means unchanged, 1 means differences and 2 means an input or usage error. Other commands return 0 on success. `verify` and `export --png` use `python3` (or the interpreter named in `ARCH_STORYBOARD_PYTHON`) and the browser in `CHROME_PATH`, else an installed Chrome or Chromium, else Playwright's own Chromium.

## Review a storyboard change

In this checkout, use the CLI to compare two specs before rebuilding.

```bash
node bin/arch-storyboard.mjs diff old.json new.json --full --json
```

The default comparison checks nodes and links by id plus the step count. It ignores JSON object key order. Add `--full` to include node and link ordering, changed fields in matching step positions, and top-level settings such as groups, phases, pacing or theme. Step numbers start at 1. Adding or removing a step changes the count and can shift later positions.

Use `--json` with either mode to read `different` and `changes` in CI. Invalid input yields an `error` instead.

## Install the Claude Code plugin

```text
/plugin install arch-storyboard --marketplace bassemZohdy/arch-storyboard
```

The plugin lives in `skills/arch-storyboard/` and holds only Markdown, JSON, PNG and text files: a `SKILL.md` that runs the pinned `npx arch-storyboard@1.6.0` above (asking before it downloads anything) and the reference docs. The first run needs network and Node 22 or later; the HTML it builds works offline.

## Provider packages

This repository is the single source of truth. The provider wrappers live in `plugins/` and point back here:

| Provider | Manifest | Resource |
|---|---|---|
| Pi | `package.json` → `pi.skills: ["./"]` | root `SKILL.md` |
| Claude Code | `.claude-plugin/marketplace.json` → `skills/arch-storyboard/` | Markdown-only plugin, builder from npm |
| OpenCode | `opencode.jsonc` → `plugins/opencode` | plugin registers `/arch-storyboard` |

Install/check commands are in `plugins/README.md`. No provider manifest installs anything globally by itself.

## Submission artifacts

- Public repo: `https://github.com/bassemZohdy/arch-storyboard`.
- Claude Code marketplace manifest: `.claude-plugin/marketplace.json`, with a Markdown-only plugin at `skills/arch-storyboard/` (its references are generated from the root skill).
- OpenCode npm plugin: `plugins/opencode/` with its own generated `skill/` copy, published as `opencode-arch-storyboard`. The main `arch-storyboard` package does not carry it.
- Pi package: root `package.json` with `pi.skills: ["./"]` and the `pi-package` keyword.
- Regenerate all committed artifacts with `node scripts/package-plugins.mjs` after editing the root skill.

## Releasing (CI)

CI (`.github/workflows/ci.yml`) tests every push and pull request on Node 22 and 24 and on Windows, regenerates the plugin copies and fails on drift; a second job (`verify`) installs Python with Playwright, builds one example and the large fixture and runs `scripts/verify.py` on both in the runner's Chrome; a third (`browsers`) runs it on five pages in Firefox and in WebKit. A release is a tag:

1. Bump `version` in `package.json` **and** `plugins/opencode/package.json` (they must match), and the version in the two plugin manifests (`plugins/claude/.claude-plugin/plugin.json`, `skills/arch-storyboard/.claude-plugin/plugin.json`). Change every pinned `arch-storyboard@<version>` in the docs and the plugin `SKILL.md`, then run `node scripts/package-plugins.mjs`. Move the `CHANGELOG.md` `[Unreleased]` notes into a `## [<version>] - <date>` section, commit, then `git tag v<version> && git push --tags` (publishing a GitHub release for a new tag in the web UI creates the tag too).
2. The release workflow (`.github/workflows/release.yml`) re-runs the tests and the drift check, publishes both npm packages (`arch-storyboard`, `opencode-arch-storyboard`) with provenance, and creates a GitHub release whose notes are the changelog section (`scripts/release-notes.mjs`).
3. One-time setup: put an npm token in the repository secret `NPM_TOKEN`. A granular token needs read and write access to both packages; without it the publish step fails with `E404` on `PUT`. The Claude marketplace plugin needs no publishing — it installs from this repository.
4. The workflow can be re-run: a package version that is already on npm is skipped, and an existing GitHub release gets its notes updated.
5. The browser and PNG tests skip themselves in the `test` and release jobs, which have no Python browser stack; the CI `verify` and `browsers` jobs check real pages on every push. Run `python3 tests/change-test.py` and `python3 scripts/verify-all.py` locally for the full gates before tagging.

## Licensing and dependencies

- MIT (`LICENSE`), author Bassem Reda Zohdy.
- `elkjs@0.12.2` is EPL-2.0. It is the package's one dependency and runs at build time only; it is **not** in the generated HTML.
- No D3, GSAP, CDN, framework or runtime layout library.

## Scope and limits

- Supported: architecture diagrams, process and activity flows, state machines, sequence, timeline, entity-relationship, class, swimlane, deployment and tree (mind map) diagrams, each as a stepped story; per-step SVG and PNG export, a document profile (still, flow summary, animated SVG) and an animated GIF of the whole loop (`scripts/gif.py`).
- Several stories on one diagram work for layered and deployment diagrams.
- From a CALM file come layered architecture diagrams, and sequence diagrams of one flow each. The rules of CALM itself are checked by `calm validate`, not here.
- Out of scope: static diagrams, user stories, editor UIs, and video export.
- Sequence diagrams have messages, self-messages, alt/loop/opt frames and activation bars (`links[].activate`); no notes. About 12 messages fit on a page.
- A top-to-bottom diagram fits about four rows at 1280×720; a larger picture opens at natural size and scrolls, with the Fit button for the overview.
- Every example is verified in headless Chrome; five pages also in Firefox and in WebKit, the engine of Safari, on every push. Safari itself, and phones, are not tested. Free-form graphs beyond the examples are not claimed as verified.
- A spec is data, and the build treats it as untrusted: text is escaped, colours must be `#rrggbb` and kind names plain identifiers, so spec text cannot add markup or script to the page.
- Open tasks are in [`TODO.md`](TODO.md); finished work is in [`CHANGELOG.md`](CHANGELOG.md).
