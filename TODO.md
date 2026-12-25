# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 192.

## Open

- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.
- [ ] **TASK-162** (chore): Get a version newer than 1.3.1 live in the Claude plugin directory. Every version since (1.4.0, 1.4.1 and now 1.5.0) was refused by the automated policy review; the finding on the 1.4 versions was "Needs a person's approval" (the plugin has Claude fetch and run the npm package); validation and the security scan pass. Appeal the refusal of v1.4.1 in the developer portal (the plugin's Review tab, one appeal per decision) and say plainly what the plugin runs and why; do not reword the skill to get past the check. Every push to `main` is scanned as a new version and can close an open appeal, so hold releases and batch pushes until the appeal is answered. The appeal was sent on 2026-12-20 as case CASE-2A7A520E (reason: asking for an exception); replies show on its case page in the portal. Details in `HANDOFF.md`. Check: the portal shows a version newer than 1.3.1 as live.
- [ ] **TASK-186** (feature, approved 2026-12-25): A CALM file (the Common Architecture Language Model of FINOS, <https://calm.finos.org/reference/>) as the source of a diagram, beside today's spec. The plan with its rules and decisions is `docs/plans/TASK-186-calm.md`. Branch `claude/calm-support`, on top of `claude/several-stories`.
  - [x] **TASK-186.1**: Layout checks out of `build.mjs`; `layer` optional in every layered diagram. Check: no example page changes; tests.
  - [x] **TASK-186.2**: `scripts/calm.mjs`, so every command accepts a CALM file. Check: the six official architectures with a flow build; the others are refused with a clear message; tests.
  - [ ] **TASK-186.3**: The field `calm` in a spec, laid over the CALM file, and `parts` for large architectures. Check: tests; the trading example with a failure story builds; 80 random files with 25 to 50 parts build.
  - [ ] **TASK-186.4**: `references/calm.md`, `init calm` and an example with generic names. Check: `verify.py` passes on the example.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video export. (GIF export was listed here until `scripts/gif.py` added it in TASK-149.)
- Search, free zoom and pan, and perspectives; Dagre and force layouts. (Zooming between a boundary and what is inside it came into scope with TASK-177.)
- Static diagrams with no story in steps.
- From the 3D sample (TASK-183): a WebGL library, a hand-made 3D shape per part, a phone screen inside the picture, and remembering the reader's theme. A mode that hides everything but the picture, for presenting, waits until someone asks for it.
