# Active Backlog

## 🛤️ Lanes

- main: the animated current-to-target storyboard, one offline HTML file
- carry-over: features taken from archnime (archived 2026-11-29) that serve the storyboard

## 🌳 Task Tree

- [ ] **FEAT-004** · P1 · mid · Static export of each step as a standalone SVG (PNG on request)
  - Done when: every step of fixtures A and B exports to one standalone SVG whose node and edge bounds match the baked geometry; `node --test tests/export.test.mjs`
  - Links: Ref: docs/plans/PROJECT.md · Lane: carry-over
  - State: branch todo/FEAT-004-static-export-step-standalone from main; next: build children
  - [/] **FEAT-004.1** · mid · scripts/export.mjs writes one SVG per step from the baked geometry
    - Done when: fixture A gives 6 SVGs and fixture B gives 4, each parses as XML with no external href or url(http) and no script element; `node --test tests/export.test.mjs`
    - State: attempts 0/3; baseline 29 passing; branch todo/FEAT-004.1-scripts-export-mjs-writes from todo/FEAT-004-static-export-step-standalone; next: read docs
  - [ ] **FEAT-004.2** · mid · exported text renders without the page CSS and the bounds match
    - Done when: every text element carries its own fill and font-size, and each node and edge box equals the baked geometry within 1 px; `node --test tests/export.test.mjs`
  - [ ] **FEAT-004.3** · mid · export subcommand in the CLI, with --png through the verify Python and Chrome path
    - Done when: export writes one SVG per step, and --png without Python exits non-zero naming what to install; `node --test tests/cli.test.mjs`
- [ ] **TASK-005** · P2 · low · Interview reference doc linked from SKILL.md step 1
  - Done when: references/interview.md covers entities, current and target state, steps, traffic kinds, badges and chip wording, SKILL.md step 1 links it and stays within 150 lines; `node --test tests/skill-docs.test.mjs`
  - Links: Ref: docs/plans/PROJECT.md · Lane: carry-over
- [ ] **TASK-006** · P2 · mid · Semantic validation, by evidence only
  - Done when: each added rule has a failing spec in tests/ and the validator names the path and the fix; `node --test tests/validate.test.mjs`
  - Links: Ref: docs/plans/PROJECT.md · Lane: carry-over
  - [ ] **TASK-006.1** · low · list archnime's semantic rules and mark which scripts/validate.mjs already enforces
    - Done when: docs/plans/TASK-006-semantic-rules.md lists every rule with a status of enforced or missing; `node --test tests/validate.test.mjs`
  - [ ] **TASK-006.2** · mid · add the missing rules that a fixture can break
    - Done when: one failing spec per added rule now passes with a path-and-fix message; `node --test tests/validate.test.mjs`
    - State: attempts 0/3; next: decompose
