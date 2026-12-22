# Backlog

Open work only. Finished tasks are in [`CHANGELOG.md`](CHANGELOG.md) under the release that shipped them, with their task ids; the current state and the working rules are in [`HANDOFF.md`](HANDOFF.md).

Ids continue from the changelog. The next free id is 175.

## Open

- [ ] **TASK-090** (chore): Renew `NPM_TOKEN` when it expires. It is a granular npm token with read and write access to `arch-storyboard` and `opencode-arch-storyboard`. A publish that fails with `E404 Not Found - PUT` means it expired or lost access: generate a new one and update the repository secret. Check: the next release run publishes both packages.
- [ ] **TASK-162** (chore): Get a version newer than 1.3.1 live in the Claude plugin directory. Every version since (1.4.0, 1.4.1) was refused by the automated policy review with one finding, "Needs a person's approval" (the plugin has Claude fetch and run the npm package); validation and the security scan pass. Appeal the refusal of v1.4.1 in the developer portal (the plugin's Review tab, one appeal per decision) and say plainly what the plugin runs and why; do not reword the skill to get past the check. A push that changes `directory/claude/arch-storyboard` is scanned as a new version and closes an open appeal, so hold releases until the appeal is answered. The appeal was sent on 2026-12-20 as case CASE-2A7A520E (reason: asking for an exception); replies show on its case page in the portal. Details in `HANDOFF.md`. Check: the portal shows a version newer than 1.3.1 as live.
- [ ] **TASK-171** (docs): Bring `references/spec-schema.md` up to date, once the directory appeal (TASK-162) is answered: a change there changes the directory edition. The `diagram` row names only `layered` and `sequence` (there are eight types); `groups[].gapLayer` and `?step=N&cp=M` are not described. Check: `node scripts/package-plugins.mjs`, then `npm test`.
- [ ] **TASK-172** (feat): Warn about a field the spec format does not know. A typo such as `form_step` for `from_step` passes `validate --strict` today and quietly does nothing. The known names per object are in `assets/spec.schema.json`. Check: a misspelled field on a node, a link, a step and a journey each give a warning that names the closest field, and no example gains one.
- [ ] **TASK-173** (chore): Decide whether the next minor release drops Node 20, which has been out of support since April 2026, and move the release workflow and CI's `verify` job off it. Check: `engines`, the README, both workflows and the plugin's `compatibility` line name the same version.
- [ ] **TASK-174** (chore): Several test files embed their own Chrome lookup in Python; use `chrome_path()` from `scripts/browser.py` in all of them. Check: with Chrome installed and `CHROME_PATH` unset, `npm test` skips only the symlink test on Windows.

## Not planned

Kept here so they are not proposed again; the reasons are in `docs/plans/PROJECT.md`.

- An editor UI, and video export. (GIF export was listed here until `scripts/gif.py` added it in TASK-149.)
- Search, zoom and perspectives; Dagre and force layouts.
- Static diagrams with no story in steps.
