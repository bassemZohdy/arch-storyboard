# Active Backlog

## 🛤️ Lanes

- main: the default track

## 🌳 Task Tree

- [ ] **FEAT-002** · P1 · low · Markdown-only Claude plugin folder skills/arch-storyboard
  - Done when: the folder passes the directory file-type rules and the marketplace validates; `node scripts/package-plugins.mjs && node --test tests/plugin-folder.test.mjs && claude plugin validate .`
  - Links: Ref: docs/plans/FEAT-002-directory-plugin.md · Depends: FEAT-001
  - State: branch todo/FEAT-002-markdown-only-claude-plugin from main; next: build children
  - [x] **FEAT-002.1** · low · plugin shell: plugin.json, icon, marketplace.json repointed
    - Done when: only .md, .json, .png or .txt files, no shebang line, plugin.json valid, marketplace source is ./skills/arch-storyboard; `node --test tests/plugin-folder.test.mjs`
  - [x] **FEAT-002.2** · mid · SKILL.md with pinned npx and ask-before-download
    - Done when: frontmatter has name, description and compatibility, it pins arch-storyboard at the package.json version, asks before downloading and names no scripts/ path; `node --test tests/plugin-folder.test.mjs`
  - [/] **FEAT-002.3** · mid · package-plugins generates references and drops the stale marketplace copy
    - Done when: plugin references equal the root references and marketplace/plugins is gone; `node scripts/package-plugins.mjs && node --test tests/plugin-folder.test.mjs`
    - State: attempts 0/3; baseline 21 passing; branch todo/FEAT-002.3-package-plugins-generates-references from todo/FEAT-002-markdown-only-claude-plugin; next: build
- [ ] **TASK-003** · P2 · low · README and plugins/README for the npx flow
  - Done when: both READMEs name npx arch-storyboard at the pinned version, the plugin path and the Node requirement; `node --test tests/plugin-folder.test.mjs`
  - Links: Depends: FEAT-002
