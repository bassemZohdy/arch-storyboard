# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 098.

## Open

- [ ] **TASK-089** (docs): Fill the empty notes of the v1.2.0 GitHub release: paste the `[1.2.0]` section of `CHANGELOG.md` into https://github.com/bassemZohdy/arch-storyboard/releases/tag/v1.2.0. The release was created by hand to make the tag, before the workflow could fill in an existing release. Do not re-run that old release run; it uses the workflow file from the tag and would fail at the publish step. Check: the release page shows the notes.
- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video or GIF export.
- Search, zoom and perspectives; Dagre and force layouts.
- Static diagrams with no story in steps.
