# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 178.

## Open

- [ ] **TASK-177** (feat): Support C4 for agentic systems, after "Describing Agentic AI Systems with C4: Lessons from Industry Projects" (Rausch and Wittek, IEEE ICSA 2026 Companion, <https://arxiv.org/abs/2603.15021>), which draws agentic systems on the four C4 levels (context, containers, components, code). These are ideas to evaluate, not a fixed spec: (a) one picture per level: at context the agent is a box that talks to users and outside tools; at container level the orchestrator, model gateway, MCP servers and memory; at component level the planner loop and the tool calls; (b) the decision loop (pick a tool, call it, get the result, back to the plan) as a flow plus a state machine; (c) a "zoom" transition between levels: click the agent box to open its containers ("Not planned" below lists zoom, so the plan has to say what changes); (d) a token passed hop by hop on behalf of the user. Evaluated in [`docs/plans/TASK-177-c4-agentic.md`](docs/plans/TASK-177-c4-agentic.md), which says what was kept and dropped. Check: every new example passes `verify`; `npm test`.
  - [ ] **TASK-177.1**: boundaries a step draws closed (`groups[].closed`, `sub`), in the page, the exports and the verifier.
  - [ ] **TASK-177.2**: `steps[].zoom`, and a click on a closed box opens it and zooms in.
  - [ ] **TASK-177.3**: icons `model` and `tool`, three examples and the `c4` template.
  - [ ] **TASK-177.4**: `references/c4.md` and the other docs; all examples rebuilt and verified.
- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.
- [ ] **TASK-162** (chore): Get a version newer than 1.3.1 live in the Claude plugin directory. Every version since (1.4.0, 1.4.1) was refused by the automated policy review with one finding, "Needs a person's approval" (the plugin has Claude fetch and run the npm package); validation and the security scan pass. Appeal the refusal of v1.4.1 in the developer portal (the plugin's Review tab, one appeal per decision) and say plainly what the plugin runs and why; do not reword the skill to get past the check. Every push to `main` is scanned as a new version and can close an open appeal, so hold releases and batch pushes until the appeal is answered. The appeal was sent on 2026-12-20 as case CASE-2A7A520E (reason: asking for an exception); replies show on its case page in the portal. Details in `HANDOFF.md`. Check: the portal shows a version newer than 1.3.1 as live.
- [ ] **TASK-173** (chore): Finish dropping Node 20 in the next release, once the directory appeal (TASK-162) is answered. `package.json`, both workflows and the READMEs name Node 22; the plugin still says Node 20, which is what the pinned 1.4.1 needs and changing it changes the directory edition. Together with the version bump, change the `compatibility` line of `skills/arch-storyboard/skills/arch-storyboard/SKILL.md`, `assets/plugin-references/running.md` and the assertion in `tests/plugin-folder.test.mjs`. Check: `node scripts/package-plugins.mjs`, `npm test`, and `git grep "Node 20"` finds no requirement.
- [ ] **TASK-176** (docs): With the next release, tell the plugin and skill docs about the other browsers (TASK-175). `SKILL.md` (its last line) and `references/quality-gates.md` ("Claim limits") say only headless Chrome is tested, and the `themes` line under "What verify checks" does not mention the header controls. Both files ship in the plugin, which runs the pinned 1.4.1: that version has no `--browser` option and still has the selector WebKit makes unreadable, so the text is right until the pin moves. Check: `node scripts/package-plugins.mjs`, `npm test`, and `git grep -i "other browsers are not tested"` finds nothing.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video export. (GIF export was listed here until `scripts/gif.py` added it in TASK-149.)
- Search, free zoom and pan, and perspectives; Dagre and force layouts. (Zooming between a boundary and what is inside it came into scope with TASK-177.)
- Static diagrams with no story in steps.
