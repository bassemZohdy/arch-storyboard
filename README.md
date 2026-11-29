# arch-storyboard

A lean Agent Skill that turns a data-only spec into **one self-contained, offline HTML file** telling a current-to-target architecture story step by step. ELK runs at build time; the browser runtime is vanilla JS + Web Animations.

- Skill entry: [`SKILL.md`](SKILL.md)
- Spec schema and examples: [`references/spec-schema.md`](references/spec-schema.md)
- Evidence and measured results: [`RESULT.md`](RESULT.md)
- Provider plugin packaging: [`plugins/README.md`](plugins/README.md)

## Quick start

```bash
npm install                                   # elkjs is a build-time dependency only
node scripts/validate.mjs tests/fixture-a/spec.json
node scripts/build.mjs   tests/fixture-a/spec.json tests/out/a
python3 scripts/verify.py tests/fixture-a/spec.json tests/out/a --shots tests/screenshots/a
```

The built `tests/out/a/index.html` works from `file://` with no network. See `tests/README.md` for fixture B, the change test and screenshots.

## Provider packages

This repository is the single source of truth. The provider wrappers live in `plugins/` and point back here:

| Provider | Manifest | Resource |
|---|---|---|
| Pi | `package.json` → `pi.skills: ["./"]` | root `SKILL.md` |
| Claude Code | `plugins/claude/.claude-plugin/plugin.json` | symlinked `skills/arch-storyboard/` |
| OpenCode | `opencode.jsonc` → `plugins/opencode` | plugin registers `/arch-storyboard` |

Install/check commands are in `plugins/README.md`. No provider manifest installs anything globally by itself.

## Licensing and dependencies

- `elkjs@0.12.0` is EPL-2.0 and is a build-time dependency; it is **not** in the generated HTML.
- No D3, GSAP, CDN, framework or runtime layout library.
- No project licence is asserted here; choose one before publishing.

## Scope

Static diagrams, UML/sequence charts, user stories, editor UIs and export formats are out of scope. Free-form graphs beyond fixture B are not claimed as verified.
