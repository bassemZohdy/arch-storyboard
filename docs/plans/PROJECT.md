# arch-storyboard project plan

## Goal

arch-storyboard continues as a lean animated current-to-target storyboard, one offline HTML file; archnime is archived.

## Scope

Only the archnime features that serve a stepped storyboard are carried over, in the `carry-over` lane.

## Out of scope

Search, zoom, perspectives and disclosure; Dagre and force layouts; GIF export; other diagram types.

## Decisions

- Decision taken 2026-11-29: arch-storyboard continues and archnime is archived. The lean limits in `RESULT.md` still hold (`SKILL.md` at most 150 lines, build and runtime code at most 700 lines); an export script counts outside the runtime the way `verify.py` does. Confirm each executable check when the task is started.

## Open questions

None yet.

## Revisions

- 2026-11-29 · Merged origin/main into main before the first push · the carry-over tasks written on origin as FEAT-001, DOC-002 and TASK-003 clashed with the completed and drained FEAT-001 and TASK-003, so they are renumbered as new roots FEAT-004, TASK-005 and TASK-006; the originals' text is kept in git history (commit c7ad0cc).
