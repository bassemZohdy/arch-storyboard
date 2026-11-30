# arch-storyboard

A lean Agent Skill that turns a data-only spec into **one self-contained, offline HTML file** telling a current-to-target architecture story step by step. ELK runs at build time; the browser runtime is vanilla JS + Web Animations.

- Skill entry: [`SKILL.md`](SKILL.md)
- Spec schema and examples: [`references/spec-schema.md`](references/spec-schema.md)
- Evidence and measured results: [`docs/RESULT.md`](docs/RESULT.md)
- Provider plugin packaging: [`plugins/README.md`](plugins/README.md)

Tests: `node --test tests/*.test.mjs`

## Quick start

```bash
npm install                                   # elkjs is a build-time dependency only
node scripts/validate.mjs examples/01-monolith-to-services/spec.json
node scripts/build.mjs   examples/01-monolith-to-services/spec.json out/
python3 scripts/verify.py examples/01-monolith-to-services/spec.json out/ --shots shots/   # optional
```

The built `out/index.html` works from `file://` with no network.

## Examples

Each folder holds the spec, the built page (`index.html`, open it directly) and a screenshot of every step.

| Example | What it shows | Size |
|---|---|---|
| [`examples/01-monolith-to-services`](examples/01-monolith-to-services) | The basic example: a monolith split into services behind a front door, one service per step | 8 nodes, 4 steps |
| [`examples/02-batch-to-streaming`](examples/02-batch-to-streaming) | A nightly batch gains an event stream and a live view, then the batch path is retired | 8 nodes, 4 steps |
| [`examples/03-building-access-policy`](examples/03-building-access-policy) | Building access with a policy loop: a cycle and a group that spans layers | 9 nodes, 4 steps |
| [`examples/04-smart-city-agent`](examples/04-smart-city-agent) | Adding an autonomous agent to a smart city app: groups, six steps, four traffic kinds | 19 nodes, 6 steps |
| [`examples/05-refund-process-flow`](examples/05-refund-process-flow) | A process flow with decisions and labelled branches: manual review gains an automatic path | 8 nodes, 4 steps |
| [`examples/06-order-state-machine`](examples/06-order-state-machine) | A state machine drawn top to bottom, gaining a hold state and returns | 6 states, 3 steps |
| [`examples/07-checkout-sequence`](examples/07-checkout-sequence) | A sequence diagram: a risk check is added before payment | 5 participants, 10 messages, 3 steps |

![Step 3 of the basic example, light theme](examples/01-monolith-to-services/screenshots/step-3.png)

![The same step, dark theme](examples/01-monolith-to-services/screenshots/dark/step-3.png)

Pages follow the viewer's system theme and open light when there is none. The Dark/Light button switches, and `?theme=light` or `?theme=dark` in the URL fixes it.

The first four are architecture stories, ordered from simplest to fullest; the last three show the other diagram types. Databases, queues, devices, documents and external systems have their own shapes. The tests build all seven; see `tests/README.md`.

![A process flow](examples/05-refund-process-flow/screenshots/step-3.png)

![A sequence diagram](examples/07-checkout-sequence/screenshots/step-2.png)

## Use it from npm

The npm package ships a CLI, so no clone is needed (Node 20 or later):

```bash
npx arch-storyboard@1.0.1 validate spec.json
npx arch-storyboard@1.0.1 build spec.json out/
npx arch-storyboard@1.0.1 verify spec.json out/ --shots shots/   # optional: Python 3 with Pillow, numpy, playwright, and Chrome
npx arch-storyboard@1.0.1 export spec.json svg/ [--png] [--theme light|dark]   # one standalone SVG per step (dark unless told otherwise); --png needs Python 3 with playwright and Chrome
```

## Install the Claude Code plugin

```text
/plugin install arch-storyboard --marketplace bassemZohdy/arch-storyboard
```

The plugin lives in `skills/arch-storyboard/` and holds only Markdown, JSON, PNG and text files: a `SKILL.md` that runs the pinned `npx arch-storyboard@1.0.1` above (asking before it downloads anything) and the reference docs. The first run needs network and Node 20 or later; the HTML it builds works offline.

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

## Licensing and dependencies

- MIT (`LICENSE`), author Bassem Reda Zohdy.
- `elkjs@0.12.0` is EPL-2.0 and is a build-time dependency; it is **not** in the generated HTML.
- No D3, GSAP, CDN, framework or runtime layout library.

## Scope

Architecture diagrams, process and activity flows, state machines and sequence diagrams are supported, each as a stepped story. Static diagrams, class and entity-relationship diagrams, Gantt charts, user stories, editor UIs and video or GIF export are out of scope. Sequence diagrams have messages and self-messages only: no activation bars and no alt/loop frames. Per-step SVG and PNG export is supported (`arch-storyboard export`). Free-form graphs beyond the building access example are not claimed as verified.
