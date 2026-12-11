# arch-storyboard

An Agent Skill that turns a data-only spec into **one self-contained, offline HTML file** that plays a diagram as a story, step by step. ELK runs at build time; the browser runtime is vanilla JS + Web Animations, with no library and no network request.

- Skill entry: [`SKILL.md`](SKILL.md)
- Spec schema: [`references/spec-schema.md`](references/spec-schema.md)
- Measured results: [`docs/RESULT.md`](docs/RESULT.md)
- Provider plugin packaging: [`plugins/README.md`](plugins/README.md)

## What it draws

| Diagram | What the story shows | Example |
|---|---|---|
| Architecture | A system moving from its current to its target state, with NEW, CHANGED and UNCHANGED parts | [`01`](examples/01-monolith-to-services) to [`04`](examples/04-smart-city-agent), [`08`](examples/08-release-pipeline) |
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

Run `npx arch-storyboard types` to list the types, and `npx arch-storyboard init <template> spec.json` to start from a worked example (`mindmap`, `swimlane`, `deployment` and the others).

Every page has step dots, Back/Play/Next, a speed control, a loop switch, a caption per step, a checklist of what each step adds and a legend.

## Quick start

```bash
npm install                                   # elkjs is a build-time dependency only
node scripts/validate.mjs examples/01-monolith-to-services/spec.json
node scripts/build.mjs   examples/01-monolith-to-services/spec.json out/
python3 scripts/verify.py examples/01-monolith-to-services/spec.json out/ --shots shots/   # optional
```

The built `out/index.html` works from `file://` with no network. Tests: `node --test tests/*.test.mjs`.

## Examples

Each folder holds the spec, the built page (`index.html`, open it directly), the verifier result and a screenshot of every step in light and dark.

| Example | What it shows | Size |
|---|---|---|
| [`examples/01-monolith-to-services`](examples/01-monolith-to-services) | The basic example: a monolith split into services behind a front door, one service per step | 8 nodes, 4 steps |
| [`examples/02-batch-to-streaming`](examples/02-batch-to-streaming) | A nightly batch gains an event stream and a live view, then the batch path is retired | 8 nodes, 4 steps |
| [`examples/03-building-access-policy`](examples/03-building-access-policy) | Building access with a policy loop: a cycle and a group that spans layers | 9 nodes, 4 steps |
| [`examples/04-smart-city-agent`](examples/04-smart-city-agent) | Adding an autonomous agent to a smart city app: groups, six steps, four traffic kinds | 19 nodes, 6 steps |
| [`examples/05-refund-process-flow`](examples/05-refund-process-flow) | A process flow with decisions and labelled branches: manual review gains an automatic path | 8 nodes, 4 steps |
| [`examples/06-order-state-machine`](examples/06-order-state-machine) | A state machine drawn top to bottom, gaining a hold state and returns | 6 states, 3 steps |
| [`examples/07-checkout-sequence`](examples/07-checkout-sequence) | A sequence diagram: a risk check is added before payment | 5 participants, 10 messages, 3 steps |
| [`examples/08-release-pipeline`](examples/08-release-pipeline) | A release pipeline gains a canary stage: step-level `appear`, `source` links to code, a cloud shape and labelled links | 6 nodes, 3 steps |
| [`examples/09-retry-sequence`](examples/09-retry-sequence) | A sequence with a `loop` and an `opt` frame, a self-message and an activation list: a failed email is retried | 4 participants, 10 messages, 3 steps |
| [`examples/10-project-timeline`](examples/10-project-timeline) | A timeline: a project plan gains a docs workstream and a security review before launch | 6 tasks, 5 dependencies, 3 steps |
| [`examples/11-shop-data-model`](examples/11-shop-data-model) | An entity-relationship diagram: a shop data model gains returns, then categories | 6 entities, 5 relationships, 3 steps |
| [`examples/12-payment-classes`](examples/12-payment-classes) | A class diagram: an interface, a shared base class and an audit log, with inheritance, aggregation, composition and dependency | 7 classes, 6 relationships, 3 steps |
| [`examples/13-support-handoff`](examples/13-support-handoff) | A swimlane flow: a support ticket handed between customer, agent and specialist, with a yes/no decision | 3 lanes, 8 steps, 3 story steps |
| [`examples/14-deployment-regions`](examples/14-deployment-regions) | A deployment view: an EU region, then a US region added for failover, with nested cluster and data boxes | 6 boxes, 7 components, 3 steps |
| [`examples/15-product-areas`](examples/15-product-areas) | A tree: a product breaks into three areas, their features and then details, one level per step | 16 topics, 3 steps |
| [`examples/16-mind-map`](examples/16-mind-map) | A two-sided mind map: four workstreams around a launch goal, with their parts | 15 topics, 3 steps |

The first four are architecture stories, ordered from simplest to fullest. Start from the first one.

![Step 3 of the basic example, light theme](examples/01-monolith-to-services/screenshots/step-3.png)

![A process flow](examples/05-refund-process-flow/screenshots/step-3.png)

![A sequence diagram](examples/07-checkout-sequence/screenshots/step-2.png)

## Watching the page

The picture fits the stage by default: it scales down so you see all of it, and text never renders below 12 px effective when the whole picture fits the 1280×720 stage. A larger picture opens at **natural size** — readable text, scrolled with wheel, trackpad or touch on both axes — and the always-visible **Fit** button (top right) switches to the scaled overview and back; `?fit` forces the overview.

While playing, the stage follows the moving packet on both axes. Scroll or drag yourself and the page stops following for the rest of the step (the next step re-arms it); with `prefers-reduced-motion` the page never auto-scrolls.

Boundaries (group boxes) collapse: click a boundary's title row to fold it to a pill — its cards, chips and the wires that end inside hide, and a `+N` shows how many cards folded — and click again to expand. Nested boundaries fold with their parent. Folding is page-only state: exports and verifier screenshots always show the expanded picture.

Steps are controlled from the header: labelled step dots, Back/Play/Next, loop, speed, the seek slider in the footer, and the arrow keys; the caption and the checklist are announced to screen readers.

## Light and dark

Pages follow the viewer's system theme and open light when there is none. The Dark/Light button switches, and `?theme=light` or `?theme=dark` in the URL fixes it. A spec's colours are written once, for dark; the build derives the light variants.

![The basic example, dark theme](examples/01-monolith-to-services/screenshots/dark/step-3.png)

## Shapes

A node is a card unless its kind or the node itself sets `shape`: `database`, `queue`, `device`, `document`, `cloud` (external system), `decision` or `terminal` (start, end or state). A shape is drawn inside the same box as a card, so layout hints work the same.

## Export

`export` writes one standalone SVG per step for documents and slides, and PNG with `--png`. `--theme light|dark` picks the palette (dark unless told otherwise).

## Use it from npm

The npm package ships a CLI, so no clone is needed (Node 20 or later):

```bash
npx arch-storyboard@1.2.0 validate spec.json
npx arch-storyboard@1.2.0 build spec.json out/
npx arch-storyboard@1.2.0 fmt spec.json [--check]   # reading-order keys, two-space indent
npx arch-storyboard@1.2.0 diff old.json new.json   # nodes and links added, removed or changed
npx arch-storyboard@1.2.0 types   # the diagram types and their init templates
npx arch-storyboard@1.2.0 verify spec.json out/ --shots shots/   # optional: Python 3 with Pillow, numpy, playwright, and Chrome
npx arch-storyboard@1.2.0 export spec.json svg/ [--png] [--theme light|dark]   # one standalone SVG per step (dark unless told otherwise); --png needs Python 3 with playwright and Chrome
```

## Install the Claude Code plugin

```text
/plugin install arch-storyboard --marketplace bassemZohdy/arch-storyboard
```

The plugin lives in `skills/arch-storyboard/` and holds only Markdown, JSON, PNG and text files: a `SKILL.md` that runs the pinned `npx arch-storyboard@1.2.0` above (asking before it downloads anything) and the reference docs. The first run needs network and Node 20 or later; the HTML it builds works offline.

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
- OpenCode npm plugin: `plugins/opencode/` with its own generated `skill/` copy.
- Pi package: root `package.json` with `pi.skills: ["./"]` and the `pi-package` keyword.
- Regenerate all committed artifacts with `node scripts/package-plugins.mjs` after editing the root skill.

## Releasing (CI)

CI (`.github/workflows/ci.yml`) tests every push and pull request on Node 20 and 22, regenerates the plugin copies and fails on drift. A release is a tag:

1. Bump `version` in `package.json` **and** `plugins/opencode/package.json` (they must match), move the `CHANGELOG.md` `[Unreleased]` notes into a `## [<version>] - <date>` section, commit, then `git tag v<version> && git push --tags`.
2. The release workflow (`.github/workflows/release.yml`) re-runs the tests and the drift check, publishes both npm packages (`arch-storyboard`, `opencode-arch-storyboard`) with provenance, and creates a GitHub release whose notes are the changelog section (`scripts/release-notes.mjs`).
3. One-time setup: put an npm automation token in the repository secret `NPM_TOKEN`. The Claude marketplace plugin needs no publishing — it installs from this repository.
4. The browser and PNG test steps skip themselves when Python and Chrome are absent; run `python3 tests/change-test.py` and `scripts/verify.py` locally for the full gates before tagging.

## Licensing and dependencies

- MIT (`LICENSE`), author Bassem Reda Zohdy.
- `elkjs@0.12.0` is EPL-2.0 and is a build-time dependency; it is **not** in the generated HTML.
- No D3, GSAP, CDN, framework or runtime layout library.

## Scope and limits

- Supported: architecture diagrams, process and activity flows, state machines, sequence, timeline, entity-relationship, class, swimlane, deployment and tree (mind map) diagrams, each as a stepped story; per-step SVG and PNG export.
- Out of scope: static diagrams, user stories, editor UIs, and video or GIF export.
- Sequence diagrams have messages, self-messages, alt/loop/opt frames and activation bars (`links[].activate`); no notes. About 12 messages fit on a page.
- A top-to-bottom diagram fits about four rows at 1280×720; a larger picture opens at natural size and scrolls, with the Fit button for the overview.
- Verified in headless Chrome only. Free-form graphs beyond the examples are not claimed as verified.
- Open items are in [`TODO.md`](TODO.md).
