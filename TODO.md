# Active Backlog

## 🛤️ Lanes

- main: the animated current-to-target storyboard, one offline HTML file
- carry-over: features taken from archnime (archived 2026-11-29) that serve the storyboard

## 🌳 Task Tree

- [ ] **TASK-006** · P2 · mid · Semantic validation, by evidence only
  - Done when: each added rule has a failing spec in tests/ and the validator names the path and the fix; `node --test tests/validate.test.mjs`
  - Links: Ref: docs/plans/PROJECT.md · Lane: carry-over
  - State: branch todo/TASK-006-semantic-validation-by-evidence from main; next: build children
  - [/] **TASK-006.1** · low · list archnime's semantic rules and mark which scripts/validate.mjs already enforces
    - Done when: docs/plans/TASK-006-semantic-rules.md lists every rule with a status of enforced or missing; `node --test tests/validate.test.mjs`
    - State: attempts 0/3; baseline 49 passing; branch todo/TASK-006.1-list-archnime-s-semantic from todo/TASK-006-semantic-validation-by-evidence; next: build
  - [ ] **TASK-006.2** · mid · add the missing rules that a fixture can break
    - Done when: one failing spec per added rule now passes with a path-and-fix message; `node --test tests/validate.test.mjs`
    - State: attempts 0/3; next: decompose
