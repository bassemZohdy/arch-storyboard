# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 163.

## Open

- [ ] **TASK-089** (docs): Fill the empty notes of the v1.2.0 GitHub release: paste the `[1.2.0]` section of `CHANGELOG.md` into https://github.com/bassemZohdy/arch-storyboard/releases/tag/v1.2.0. The release was created by hand to make the tag, before the workflow could fill in an existing release. Do not re-run that old release run; it uses the workflow file from the tag and would fail at the publish step. Check: the release page shows the notes.
- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.
- [ ] **TASK-162** (chore): Get a version newer than 1.3.1 live in the Claude plugin directory. Every version since (1.4.0, 1.4.1) was refused by the automated policy review with one finding, "Needs a person's approval" (the plugin has Claude fetch and run the npm package); validation and the security scan pass. Appeal the refusal of v1.4.1 in the developer portal (the plugin's Review tab, one appeal per decision) and say plainly what the plugin runs and why; do not reword the skill to get past the check. A push that changes `directory/claude/arch-storyboard` is scanned as a new version and closes an open appeal, so hold releases until the appeal is answered. The appeal was sent on 2026-12-20 as case CASE-2A7A520E (reason: asking for an exception); replies show on its case page in the portal. Details in `HANDOFF.md`. Check: the portal shows a version newer than 1.3.1 as live.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video export. (GIF export was listed here until `scripts/gif.py` added it in TASK-149.)
- Search, zoom and perspectives; Dagre and force layouts.
- Static diagrams with no story in steps.
