# arch-storyboard project plan

## Goal

arch-storyboard builds an animated, stepped diagram as one offline HTML file: architecture (current to target), process flows, state machines and sequence diagrams. archnime is archived.

## Scope

A diagram type is in scope when it can be told as a story in steps. The archnime features that served a stepped storyboard (SVG export, the interview, semantic validation) were carried over and are done.

## Out of scope

Search, zoom, perspectives and disclosure; Dagre and force layouts; GIF export; static diagram types (class, entity-relationship, Gantt). Process flows, state machines and sequence diagrams were brought into scope on 2026-11-30.

## Decisions

- Decision taken 2026-11-30: light and dark themes, node shapes, process flows, state machines and sequence diagrams are in scope; the code limit went from 700 to 1000 to 2000 lines for them, and the 60 KB page limit stays.
- Decision taken 2026-11-30: examples use generic names only (no organisation or product names), live in one `examples/` folder ordered from simplest to fullest, and are the test inputs.
- Decision taken 2026-11-29: arch-storyboard continues and archnime is archived. The lean limits in `docs/RESULT.md` still hold (`SKILL.md` at most 150 lines, build and runtime code at most 2000 lines, raised from 700 on 2026-11-30); an export script counts outside the runtime the way `verify.py` does. Confirm each executable check when the task is started.

## Open questions

- TASK-005's original check, a cold-start run of the five-line brief in `docs/RESULT.md` recording fewer story guesses than 17, cannot be a test command. Run it by hand when TASK-005 is done and record the count here.
- TASK-006.1 needs archnime's validator source, which is not in this repo: where is it?
- FEAT-004.3's `--png` needs Python and Chrome, like `verify`.

## Revisions

- 2026-11-29 · Merged origin/main into main before the first push · the carry-over tasks written on origin as FEAT-001, DOC-002 and TASK-003 clashed with the completed and drained FEAT-001 and TASK-003, so they are renumbered as new roots FEAT-004, TASK-005 and TASK-006; the originals' text is kept in git history (commit c7ad0cc).
