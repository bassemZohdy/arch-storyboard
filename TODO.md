# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 186.

## Open

- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.
- [ ] **TASK-162** (chore): Get a version newer than 1.3.1 live in the Claude plugin directory. Every version since (1.4.0, 1.4.1 and now 1.5.0) was refused by the automated policy review; the finding on the 1.4 versions was "Needs a person's approval" (the plugin has Claude fetch and run the npm package); validation and the security scan pass. Appeal the refusal of v1.4.1 in the developer portal (the plugin's Review tab, one appeal per decision) and say plainly what the plugin runs and why; do not reword the skill to get past the check. Every push to `main` is scanned as a new version and can close an open appeal, so hold releases and batch pushes until the appeal is answered. The appeal was sent on 2026-12-20 as case CASE-2A7A520E (reason: asking for an exception); replies show on its case page in the portal. Details in `HANDOFF.md`. Check: the portal shows a version newer than 1.3.1 as live.
- [ ] **TASK-182** (feature): Several stories on one diagram, picked from a list, such as a normal request, a scheduled one and a failure. Today a page plays one list of steps. Needs a design first: the spec shape, one layout for the links of every story, what the exports and the GIF do, and a limit (three to five stories; a test with ten stories, 79 steps and 49 links was refused as too large). Check: design in `docs/plans/`, agreed before code.
- [ ] **TASK-183** (evaluation): Decide on what is left of the evaluated ideas: the route of a step in words, and a link that opens one card (`?card=ID`). Voice, the 3D view and the size limits are decided (`docs/plans/TASK-183-3d-and-voice.md`, "Decisions"). Check: each accepted idea has its own task here, and the rest is listed under Not planned.
- [ ] **TASK-184** (feature): Optional page features, and the first one, spoken captions. `"features": ["voice"]` in the spec, or `build --features voice` for one build, adds a Voice button that reads each step aloud with the browser's own local voices; a step waits for the voice. New field `lang`. Pages without it do not change. Check: tests with a stand-in for the browser's speech, and the build's size warning.
- [ ] **TASK-185** (feature): `"features": ["3d"]` adds a 3D view button to layered and deployment diagrams: the same layout, drawn as a parallel projection in SVG, with raised cards. The flat view stays the default. These pages have their own size limit, 250 KB. Check: every card visible, no boundary title covered, zoom, folding, the card panel and the exports still right, in Chrome, Firefox and WebKit.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video export. (GIF export was listed here until `scripts/gif.py` added it in TASK-149.)
- Search, free zoom and pan, and perspectives; Dagre and force layouts. (Zooming between a boundary and what is inside it came into scope with TASK-177.)
- Static diagrams with no story in steps.
