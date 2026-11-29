# Active Backlog

## 🛤️ Lanes

- main: the default track

## 🌳 Task Tree

- [ ] **FEAT-001** · P1 · low · Ship an arch-storyboard bin CLI in the npm package as 1.0.1
  - Done when: validate, build and verify run through one command and the pack lists it; `node --test tests/cli.test.mjs tests/pack.test.mjs`
  - State: branch todo/FEAT-001-ship-arch-storyboard-bin from main; next: build children
  - [x] **FEAT-001.1** · mid · bin dispatcher with validate and build
    - Done when: validate prints OK for fixture A, build writes out/index.html, and a bad spec or an unknown subcommand exits non-zero; `node --test tests/cli.test.mjs`
  - [/] **FEAT-001.2** · mid · verify subcommand, --help and --version
    - Done when: verify passes its arguments to scripts/verify.py and exits non-zero with a clear message when python3 is missing; `node --test tests/cli.test.mjs`
    - State: attempts 0/3; baseline 5 passing; branch todo/FEAT-001.2-verify-subcommand-help-version from todo/FEAT-001-ship-arch-storyboard-bin; next: build
  - [ ] **FEAT-001.3** · low · version 1.0.1 and bin field in package.json
    - Done when: version is 1.0.1, bin points at bin/arch-storyboard.mjs and npm pack lists it; `node --test tests/pack.test.mjs`
- [ ] **FEAT-002** · P1 · low · Markdown-only Claude plugin folder skills/arch-storyboard
  - Done when: the folder passes the directory file-type rules and the marketplace validates; `node scripts/package-plugins.mjs && node --test tests/plugin-folder.test.mjs && claude plugin validate .`
  - Links: Ref: docs/plans/FEAT-002-directory-plugin.md · Depends: FEAT-001
  - [ ] **FEAT-002.1** · low · plugin shell: plugin.json, icon, marketplace.json repointed
    - Done when: only .md, .json, .png or .txt files, no shebang line, plugin.json valid, marketplace source is ./skills/arch-storyboard; `node --test tests/plugin-folder.test.mjs`
  - [ ] **FEAT-002.2** · mid · SKILL.md with pinned npx and ask-before-download
    - Done when: frontmatter has name, description and compatibility, it pins arch-storyboard at the package.json version, asks before downloading and names no scripts/ path; `node --test tests/plugin-folder.test.mjs`
  - [ ] **FEAT-002.3** · mid · package-plugins generates references and drops the stale marketplace copy
    - Done when: plugin references equal the root references and marketplace/plugins is gone; `node scripts/package-plugins.mjs && node --test tests/plugin-folder.test.mjs`
- [ ] **TASK-003** · P2 · low · README and plugins/README for the npx flow
  - Done when: both READMEs name npx arch-storyboard at the pinned version, the plugin path and the Node requirement; `node --test tests/plugin-folder.test.mjs`
  - Links: Depends: FEAT-002
