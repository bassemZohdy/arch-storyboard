# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 189.

## Open

- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.
- [ ] **TASK-162** (chore): Get a version newer than 1.3.1 live in the Claude plugin directory. Every version since (1.4.0, 1.4.1 and now 1.5.0) was refused by the automated policy review; the finding on the 1.4 versions was "Needs a person's approval" (the plugin has Claude fetch and run the npm package); validation and the security scan pass. Appeal the refusal of v1.4.1 in the developer portal (the plugin's Review tab, one appeal per decision) and say plainly what the plugin runs and why; do not reword the skill to get past the check. Every push to `main` is scanned as a new version and can close an open appeal, so hold releases and batch pushes until the appeal is answered. The appeal was sent on 2026-12-20 as case CASE-2A7A520E (reason: asking for an exception); replies show on its case page in the portal. Details in `HANDOFF.md`. Check: the portal shows a version newer than 1.3.1 as live.
- [ ] **TASK-187** (feature): The route of a step in words, for readers who cannot follow the motion. A Route button (key `r`) in the footer opens the side panel with every move of the step in order, such as "Customer → Shop API → Orders", with the chips in between; each name opens its card. Screen readers get the same as text. A button and a panel, not a line under the caption: a step has up to 8 moves over 7 cards, and a taller footer would shrink the picture. Check: tests of the page; all examples rebuilt and verified.
- [ ] **TASK-188** (feature): A link that opens one card: `?card=ID`, alone or with `?step=` and `?story=`. Without a step it opens the first step that uses the card. Check: tests of the page.
- [ ] **TASK-186** (idea, to be planned; no design or code before that): Adopt CALM, the Common Architecture Language Model of FINOS (<https://calm.finos.org/reference/>), as the source of a diagram. The idea: arch-storyboard reads a CALM file for the architecture, plus a storyboard file with the rest of the details; the extra validation rules it needs go into the CALM file as metadata, so one tool validates the architecture and draws it. A suggestion, not decided: the storyboard file points at CALM node ids and holds presentation only, and traffic steps come from CALM flows. Open question: does today's spec stay as a second input beside CALM, or does CALM become the only input, with a converter for old specs? Check: a plan in `docs/plans/` that answers the open question.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video export. (GIF export was listed here until `scripts/gif.py` added it in TASK-149.)
- Search, free zoom and pan, and perspectives; Dagre and force layouts. (Zooming between a boundary and what is inside it came into scope with TASK-177.)
- Static diagrams with no story in steps.
- From the 3D sample (TASK-183): a WebGL library, a hand-made 3D shape per part, a phone screen inside the picture, and remembering the reader's theme. A mode that hides everything but the picture, for presenting, waits until someone asks for it.
