# Active Backlog

## 🛤️ Lanes

- main: the animated current-to-target storyboard, one offline HTML file
- carry-over: features taken from archnime (archived 2026-11-29) that serve the storyboard

## 🌳 Task Tree

- [ ] **TASK-006** · P2 · mid · Semantic validation, by evidence only
  - Done when: each added rule has a failing spec in tests/ and the validator names the path and the fix; `node --test tests/validate.test.mjs`
  - Links: Ref: docs/plans/PROJECT.md · Lane: carry-over
  - State: branch todo/TASK-006-semantic-validation-by-evidence from main; next: build children
  - [x] **TASK-006.1** · low · list archnime's semantic rules and mark which scripts/validate.mjs already enforces
    - Done when: docs/plans/TASK-006-semantic-rules.md lists every rule with a status of enforced or missing; `node --test tests/validate.test.mjs`
  - [ ] **TASK-006.2** · mid · add the missing rules that a fixture can break
    - Done when: one failing spec per added rule now passes with a path-and-fix message; `node --test tests/validate.test.mjs`
    - State: branch todo/TASK-006.2-add-missing-rules-that from todo/TASK-006-semantic-validation-by-evidence; next: build children
    - [x] **TASK-006.2.1** · mid · group rules: a node's group is declared, group ids are unique
      - Done when: a fixture with an undeclared group on a node, or two groups sharing an id, fails validation naming the path and the fix; `node --test tests/validate.test.mjs`
    - [x] **TASK-006.2.2** · low · the same link is not declared twice
      - Done when: a fixture with one link repeated (same from, to and kind) fails at its links path with a fix, and both fixtures still validate; `node --test tests/validate.test.mjs`
    - [/] **TASK-006.2.3** · mid · a journey, chip or badge uses a node that exists at that step
      - Done when: a journey, chip or badge on a node absent at its step fails, a ghosted node passes, and fixture A step 2 still validates; `node --test tests/validate.test.mjs`
      - State: attempts 0/3; baseline 60 passing; branch todo/TASK-006.2.3-journey-chip-badge-uses from todo/TASK-006.2-add-missing-rules-that; next: build
    - [ ] **TASK-006.2.4** · mid · a node's kind is declared and its icon name is known
      - Done when: a typo in a node kind or an icon name fails naming the path and the fix, and both fixtures still validate; `node --test tests/validate.test.mjs`
