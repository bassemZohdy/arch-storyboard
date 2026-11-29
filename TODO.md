# Active Backlog

## 🛤️ Lanes

- main: the animated current-to-target storyboard, one offline HTML file
- carry-over: features taken from archnime (archived 2026-11-29) that serve the storyboard

## 🌳 Task Tree

### carry-over

Decision taken 2026-11-29: arch-storyboard continues and archnime is archived. Only the archnime features that serve a stepped storyboard are carried over. Not carried over: search, zoom, perspectives and disclosure; Dagre and force layouts; GIF export; other diagram types. The lean limits in `RESULT.md` still hold (`SKILL.md` at most 150 lines, build and runtime code at most 700 lines); an export script counts outside the runtime the way `verify.py` does. Confirm each executable check when the task is started.

- [ ] **FEAT-001** (feat): Static export of a step. Write one SVG per step (and PNG on request) for documents and slides, taken from the baked geometry so it matches the page, with text that renders without the page's CSS. Check: a script exports every step of fixtures A and B, each SVG opens standalone with no external request, and its node and edge bounds match the page's at the same step.
- [ ] **DOC-002** (docs): Interview reference. Add `references/interview.md` with the questions to settle before writing a spec: the entities and which are new, the current and the target state, the steps and what each one shows, the traffic kinds, the badges and the chip wording. Link it from step 1 of the `SKILL.md` workflow. Check: a cold-start run with the same five-line brief as in `RESULT.md` records fewer story guesses than 17.
- [ ] **TASK-003** (task): Semantic validation, by evidence only. List the semantic rules archnime's validator held (dangling endpoints, group membership, step references to unknown nodes or links, unused kinds), mark which `scripts/validate.mjs` already enforces, and add only those that a fixture can break. Check: each added rule has a failing spec in `tests/` and the validator names the path and the fix.
