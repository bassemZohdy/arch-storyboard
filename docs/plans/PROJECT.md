# arch-storyboard project plan

## Goal

arch-storyboard builds an animated, stepped diagram as one offline HTML file: architecture (current to target), process flows, state machines, sequence diagrams, timelines, entity-relationship and class diagrams, swimlanes, deployment views, trees and mind maps. archnime is archived.

## Scope

A diagram type is in scope when it can be told as a story in steps. The archnime features that served a stepped storyboard (SVG export, the interview, semantic validation) were carried over and are done.

## Out of scope

Search, free zoom and pan, and perspectives; Dagre and force layouts; video export; an editor UI; static diagrams with no story. Process flows, state machines and sequence diagrams were brought into scope on 2026-11-30. GIF export, first listed here, came into scope on 2026-12-13 as `scripts/gif.py`: a README or a chat shows a GIF inline, where it cannot run the page. Class, entity-relationship and timeline (Gantt-style) diagrams, first listed here as static types, came into scope in 1.2.0 as stepped stories, with swimlanes, deployment views, trees and mind maps; so did disclosure, as boundaries that fold.

## Decisions

- Decision taken 2026-12-25 (TASK-186): a CALM file may be the source of an architecture diagram, beside today's spec, which stays the one format of our own. A CALM file without a flow is refused, and what CALM has no place for goes into a second file, not into CALM's metadata. The plan is `docs/plans/TASK-186-calm.md`.
- Decision taken 2026-12-24 (TASK-182): one diagram may tell several stories, picked from a menu, for layered and deployment diagrams. The build places the cards, and only the links of the chosen story are drawn. The design is in `docs/plans/TASK-182-several-stories.md`.
- Decision taken 2026-12-24 (TASK-183): spoken captions and a 3D view are optional page features, chosen when a diagram is generated, so other pages do not carry them. The page limit is 100 KB, 150 KB with stories and 250 KB with the 3D view. A WebGL library stays out. The evaluation is in `docs/plans/TASK-183-3d-and-voice.md`.
- Decision taken 2026-12-23 (TASK-177): a step may draw a boundary closed and zoom to it, so one picture tells the C4 levels of a system; free zoom stays out. The evaluation, with what was dropped, is in `docs/plans/TASK-177-c4-agentic.md`.
- Decision recorded 2026-12-11 (release 1.2.0): timeline, entity-relationship, class, swimlane, deployment and tree (mind map) diagrams are in scope, each told in steps; a picture larger than one screen opens at natural size and scrolls in place of failing the build; the page limit went from 60 KB to 100 KB for folding, following and the picture modes; a spec is treated as untrusted input (escaped text, hex colours, identifier kind names).
- Decision taken 2026-11-30: light and dark themes, node shapes, process flows, state machines and sequence diagrams are in scope; the code limit went from 700 to 1000 to 2000 lines for them, and the 60 KB page limit stays.
- Decision taken 2026-11-30: examples use generic names only (no organisation or product names), live in one `examples/` folder ordered from simplest to fullest, and are the test inputs.
- Decision taken 2026-11-29: arch-storyboard continues and archnime is archived. The lean limits in `docs/RESULT.md` still hold (`SKILL.md` at most 150 lines, build and runtime code at most 2000 lines, raised from 700 on 2026-11-30); an export script counts outside the runtime the way `verify.py` does. Confirm each executable check when the task is started.

## Resolved questions

- 2026-12-02 · TASK-005 cold-start count: recorded in `docs/RESULT.md`, "Cold-start runs" — run 1 recorded 16 guesses, run 2 recorded 17 after the authoring-default fix. The original "fewer than 17" threshold was met by run 1 and not by run 2; the remaining 17 are story interpretation of the five-line brief, not undocumented mechanics. No third run was made, per the one-rerun instruction in `docs/RESULT.md`.
- 2026-12-02 · TASK-006.1 archnime validator source: `skills/archnime-dsl/scripts/validate_transition_diagram.py` in `bassemZohdy/archnime`, read 2026-11-29. The rule-by-rule mapping is in `docs/plans/TASK-006-semantic-rules.md`, and TASK-006 was completed from it. The upstream repository no longer resolves via `gh` (404), so that recorded table is the remaining evidence.
- 2026-12-02 · FEAT-004.3 `--png`: verified here with Python 3.13.14, Playwright and its Chromium (PIL/numpy present). `node bin/arch-storyboard.mjs export examples/01-monolith-to-services/spec.json <tmp-dir> --png` produced 4 SVGs and 4 valid PNGs (33–81 KB each), via `scripts/export.mjs` then `scripts/export_png.py`.

## Revisions

- 2026-12-26 · Version 1.7.0 prepared: CALM timelines, sequence diagrams of a CALM flow and flows from files of their own, `hidden` steps for links and boundaries and the badge `gone`; no scope change.
- 2026-12-25 · Version 1.6.0 prepared: several stories on one diagram, CALM files as a source, card details, the route in words, voice and the 3D view as optional features, and lighter pages; the scope changes are the decisions of 2026-12-24 and 2026-12-25 above.
- 2026-12-23 · Version 1.5.0 prepared: a warning for unknown spec fields, `verify` in Firefox and WebKit, Node 22 as the minimum, the fixes of the second audit, and C4 levels in one picture (closed boundaries and zoom, TASK-177), which brings zooming between a boundary and what is inside it into scope.
- 2026-12-13 · Version 1.3.0 prepared: journey routing, schema and diff fixes from pull request #1, with `diff --full` and `--json`; no scope change.
- 2026-12-14 · Version 1.3.1 prepared: a folded boundary keeps its wires to the outside; no scope change.
- 2026-12-15 · Version 1.4.0 prepared: checkpoints, focus, nested boundaries, document export profile and wrapped captions; no scope change.
- 2026-12-18 · Version 1.4.1 prepared: exported frames are checked (`exports` gate); GIF export is listed as in scope.
- 2026-12-12 · Release 1.2.1. `TODO.md` now holds open tasks only; every finished task is in `CHANGELOG.md` under its release, with its id.
- 2026-12-11 · Goal, scope and decisions brought in line with release 1.2.0; the completed work is summarised in `CHANGELOG.md` and the open items are in `HANDOFF.md`.
- 2026-12-02 · Closed the three open questions by recording the evidence already in the repo and by running the `--png` export on this machine; no task tree or scope change.
- 2026-11-29 · Merged origin/main into main before the first push · the carry-over tasks written on origin as FEAT-001, DOC-002 and TASK-003 clashed with the completed and drained FEAT-001 and TASK-003, so they are renumbered as new roots FEAT-004, TASK-005 and TASK-006; the originals' text is kept in git history (commit c7ad0cc).
