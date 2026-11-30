# Provider wrappers

The authored skill stays at the repository root. Development wrappers are thin and reference it; do not copy skill instructions into these files. `node scripts/package-plugins.mjs` materialises self-contained installable copies: `skills/arch-storyboard` (committed, Markdown only, for the Claude marketplace: it runs `npx arch-storyboard@1.1.0` and needs Node 20 or later), `plugins/opencode/skill/` (committed, for npm), and `dist/` (gitignored, for local validation). Regenerate those after any root skill edit.

## Pi

`package.json` has:

```json
"keywords": ["pi-package", ...],
"pi": { "skills": ["./"], "extensions": [] }
```

Local check / install:

```bash
pi -e . --help          # loads this package for one invocation without changing settings
pi install .            # adds the local package to ~/.pi/agent/settings.json
pi list
```

`/reload` after installing. Pi discovers `SKILL.md` at the package root through the explicit `pi.skills` path.

## Claude Code

`plugins/claude/.claude-plugin/plugin.json` names the plugin; `plugins/claude/skills/arch-storyboard/` contains symlinks to the root `SKILL.md`, `references/`, `scripts/` and `assets/`.

```bash
claude plugin validate ./plugins/claude
claude --plugin-dir ./plugins/claude       # one session, no global install
```

Skills from a plugin are prefixed with the plugin name, so invoke it as `/arch-storyboard:arch-storyboard`. For the already-installed local skill (outside this plugin) the command is `/arch-storyboard`.

```bash
node scripts/package-plugins.mjs
claude plugin validate ./dist/claude-plugin
```

The repository is public and MIT-licensed. Validate the marketplace from the repo root with `claude plugin validate .`; install with `/plugin install arch-storyboard --marketplace bassemZohdy/arch-storyboard`.

## OpenCode

`opencode.jsonc` at the repository root loads the local plugin directory. The plugin registers `/arch-storyboard`, which prompts the agent to follow the root `SKILL.md`.

```bash
npm install                                  # installs @opencode/plugin for local checks
node --check plugins/opencode/index.js
opencode                                     # project config loads ./plugins/opencode
```

Use `/reload` after editing plugin code. OpenCode's own skill discovery is separate: the installed skill lives in `~/.config/opencode/skills/arch-storyboard`. For npm publication, `npm pack --dry-run` from `plugins/opencode` checks the self-contained package.

## Adding another provider

Keep the same pattern: a manifest plus generated self-contained artifact, never a hand-maintained second copy of `SKILL.md`. Ask before adding plugin manifests for providers not listed here.
