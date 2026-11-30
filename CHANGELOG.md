# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **FEAT-004** (feat): Static export of each step as a standalone SVG (PNG on request). Ref: docs/plans/PROJECT.md. Validated: `node --test tests/export.test.mjs`. Docs: updated README.md. Includes: FEAT-004.1, FEAT-004.2, FEAT-004.3.
- **FEAT-002** (feat): Markdown-only Claude plugin folder skills/arch-storyboard. Ref: docs/plans/FEAT-002-directory-plugin.md. Validated: `node scripts/package-plugins.mjs && node --test tests/plugin-folder.test.mjs && claude plugin validate .`. Includes: FEAT-002.1, FEAT-002.2, FEAT-002.3.
- **FEAT-001** (feat): Ship an arch-storyboard bin CLI in the npm package as 1.0.1. Validated: `node --test tests/cli.test.mjs tests/pack.test.mjs`. Includes: FEAT-001.1, FEAT-001.2, FEAT-001.3.

### Changed

- **TASK-010** (task): Fixture A uses a neutral marketplace domain instead of the super-app wording; structure, sizes and timings are unchanged, and the change test adds a `Returns` partner. Validated: `python3 scripts/verify.py tests/fixture-a/spec.json tests/out/a`, `python3 tests/change-test.py`, `node --test tests/*.test.mjs`. Docs: updated RESULT.md, tests/README.md, references/spec-schema.md.
- **TASK-009** (docs): RESULT.md no longer calls SVG and PNG export or plugin manifests out of scope. Validated: `node --test tests/skill-docs.test.mjs`. From: FEAT-004.
- **TASK-008** (docs): Document the export command in both SKILL.md files. Validated: `node --test tests/skill-docs.test.mjs`. From: FEAT-004. Docs: updated SKILL.md.
- **TASK-007** (task): Inline presentation attributes on exported node, group and badge shapes. Validated: `node --test tests/export.test.mjs`. From: FEAT-004.
- **TASK-006** (task): Semantic validation, by evidence only. Ref: docs/plans/PROJECT.md. Validated: `node --test tests/validate.test.mjs`. Includes: TASK-006.1, TASK-006.2, TASK-006.2.1, TASK-006.2.2, TASK-006.2.3, TASK-006.2.4.
- **TASK-005** (docs): Interview reference doc linked from SKILL.md step 1. Ref: docs/plans/PROJECT.md. Validated: `node --test tests/skill-docs.test.mjs`. Docs: updated SKILL.md.
- **TASK-003** (docs): README and plugins/README for the npx flow. Validated: `node --test tests/plugin-folder.test.mjs`. Docs: updated README.md, plugins/README.md, plugins/claude/README.md.
