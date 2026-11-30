# arch-storyboard project plan

## Goal

arch-storyboard continues as a lean animated current-to-target storyboard, one offline HTML file; archnime is archived.

## Scope

Only the archnime features that serve a stepped storyboard are carried over, in the `carry-over` lane.

## Out of scope

Search, zoom, perspectives and disclosure; Dagre and force layouts; GIF export; static diagram types (class, entity-relationship, Gantt). Process flows, state machines and sequence diagrams were brought into scope on 2026-11-30.

## Decisions

- Decision taken 2026-11-29: arch-storyboard continues and archnime is archived. The lean limits in `docs/RESULT.md` still hold (`SKILL.md` at most 150 lines, build and runtime code at most 2000 lines, raised from 700 on 2026-11-30); an export script counts outside the runtime the way `verify.py` does. Confirm each executable check when the task is started.

## Open questions

- TASK-005's original check, a cold-start run of the five-line brief in `docs/RESULT.md` recording fewer story guesses than 17, cannot be a test command. Run it by hand when TASK-005 is done and record the count here.
- TASK-006.1 needs archnime's validator source, which is not in this repo: where is it?
- FEAT-004.3's `--png` needs Python and Chrome, like `verify`.

## Revisions

- 2026-11-29 · Merged origin/main into main before the first push · the carry-over tasks written on origin as FEAT-001, DOC-002 and TASK-003 clashed with the completed and drained FEAT-001 and TASK-003, so they are renumbered as new roots FEAT-004, TASK-005 and TASK-006; the originals' text is kept in git history (commit c7ad0cc).
