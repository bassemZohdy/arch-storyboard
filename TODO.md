# Active Backlog

## 🛤️ Lanes

- main: the animated current-to-target storyboard, one offline HTML file
- carry-over: features taken from archnime (archived 2026-11-29) that serve the storyboard

## 🌳 Task Tree

- [/] **TASK-008** · P2 · low · Document the export command in both SKILL.md files
  - Done when: root SKILL.md and the plugin SKILL.md both name export with the pinned npx call in the plugin, and SKILL.md stays within 150 lines; `node --test tests/skill-docs.test.mjs`
  - Links: From: FEAT-004
  - State: attempts 0/3; baseline 74 passing; branch todo/TASK-008-document-export-command-in from main; next: build
- [ ] **TASK-009** · P2 · low · RESULT.md no longer calls SVG and PNG export or plugin manifests out of scope
  - Done when: RESULT.md says per-step SVG and PNG export and the provider plugins now exist and names tests/export.test.mjs, while GIF export stays out of scope; `node --test tests/skill-docs.test.mjs`
  - Links: From: FEAT-004
