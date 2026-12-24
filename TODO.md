# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 184.

## Open

- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.
- [ ] **TASK-162** (chore): Get a version newer than 1.3.1 live in the Claude plugin directory. Every version since (1.4.0, 1.4.1 and now 1.5.0) was refused by the automated policy review; the finding on the 1.4 versions was "Needs a person's approval" (the plugin has Claude fetch and run the npm package); validation and the security scan pass. Appeal the refusal of v1.4.1 in the developer portal (the plugin's Review tab, one appeal per decision) and say plainly what the plugin runs and why; do not reword the skill to get past the check. Every push to `main` is scanned as a new version and can close an open appeal, so hold releases and batch pushes until the appeal is answered. The appeal was sent on 2026-12-20 as case CASE-2A7A520E (reason: asking for an exception); replies show on its case page in the portal. Details in `HANDOFF.md`. Check: the portal shows a version newer than 1.3.1 as live.
- [ ] **TASK-181** (feature): Click a card to learn about it. A panel shows what the part does (`about`), what to watch for (`watch`), what it connects to, the steps that use it and its `source`. The connections and the steps come from the spec as it is, so every existing diagram gets the panel. Works by mouse, touch and keyboard. Check: tests for the validator, the page and the keyboard; all examples rebuilt and verified.
- [ ] **TASK-182** (feature): Several stories on one diagram, picked from a list, such as a normal request, a scheduled one and a failure. Today a page plays one list of steps. Needs a design first: the spec shape, one layout for the links of every story, what the exports and the GIF do, and a limit (three to five stories; a test with ten stories, 79 steps and 49 links was refused as too large). Check: design in `docs/plans/`, agreed before code.
- [ ] **TASK-183** (evaluation): Decide on 3D and on spoken captions. Measure what each costs in page size, authoring and checks, with a prototype, and list what else the 3D sample does that would help. Check: `docs/plans/TASK-183-3d-and-voice.md` with a verdict for each.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video export. (GIF export was listed here until `scripts/gif.py` added it in TASK-149.)
- Search, free zoom and pan, and perspectives; Dagre and force layouts. (Zooming between a boundary and what is inside it came into scope with TASK-177.)
- Static diagrams with no story in steps.
