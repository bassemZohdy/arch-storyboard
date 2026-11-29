# arch-storyboard

A lean Agent Skill that turns a data-only spec into **one self-contained, offline HTML file** telling a current-to-target architecture story step by step. ELK runs at build time; the browser runtime is vanilla JS + Web Animations.

- Skill entry: [`SKILL.md`](SKILL.md)
- Spec schema and examples: [`references/spec-schema.md`](references/spec-schema.md)
- Evidence and measured results: [`RESULT.md`](RESULT.md)
- Provider plugin packaging: [`plugins/README.md`](plugins/README.md)

Tests: `node --test tests/*.test.mjs`

## Quick start

```bash
npm install                                   # elkjs is a build-time dependency only
node scripts/validate.mjs tests/fixture-a/spec.json
node scripts/build.mjs   tests/fixture-a/spec.json tests/out/a
python3 scripts/verify.py tests/fixture-a/spec.json tests/out/a --shots tests/screenshots/a
```

The built `tests/out/a/index.html` works from `file://` with no network. See `tests/README.md` for fixture B, the change test and screenshots.

## Use it from npm

The npm package ships a CLI, so no clone is needed (Node 20 or later):

```bash
npx arch-storyboard@1.0.1 validate spec.json
npx arch-storyboard@1.0.1 build spec.json out/
npx arch-storyboard@1.0.1 verify spec.json out/ --shots shots/   # optional: Python 3 with Pillow, numpy, playwright, and Chrome
npx arch-storyboard@1.0.1 export spec.json svg/ [--png]            # one standalone SVG per step; --png needs Python 3 with playwright and Chrome
```

## Install the Claude Code plugin

```text
/plugin install arch-storyboard --marketplace bassemZohdy/arch-storyboard
```

The plugin lives in `skills/arch-storyboard/` and holds only Markdown, JSON, PNG and text files: a `SKILL.md` that runs the pinned `npx arch-storyboard@1.0.1` above (asking before it downloads anything) and the reference docs. The first run needs network and Node 20 or later; the HTML it builds works offline.

## Provider packages

This repository is the single source of truth. The provider wrappers live in `plugins/` and point back here:

| Provider | Manifest | Resource |
|---|---|---|
| Pi | `package.json` → `pi.skills: ["./"]` | root `SKILL.md` |
| Claude Code | `.claude-plugin/marketplace.json` → `skills/arch-storyboard/` | Markdown-only plugin, builder from npm |
| OpenCode | `opencode.jsonc` → `plugins/opencode` | plugin registers `/arch-storyboard` |

Install/check commands are in `plugins/README.md`. No provider manifest installs anything globally by itself.

## Submission artifacts

- Public repo: `https://github.com/bassemZohdy/arch-storyboard`.
- Claude Code marketplace manifest: `.claude-plugin/marketplace.json`, with a Markdown-only plugin at `skills/arch-storyboard/` (its references are generated from the root skill).
- OpenCode npm plugin: `plugins/opencode/` with its own generated `skill/` copy.
- Pi package: root `package.json` with `pi.skills: ["./"]` and the `pi-package` keyword.
- Regenerate all committed artifacts with `node scripts/package-plugins.mjs` after editing the root skill.

## Licensing and dependencies

- MIT (`LICENSE`), author Bassem Reda Zohdy.
- `elkjs@0.12.0` is EPL-2.0 and is a build-time dependency; it is **not** in the generated HTML.
- No D3, GSAP, CDN, framework or runtime layout library.

## Scope

Static diagrams, UML/sequence charts, user stories, editor UIs and video or GIF export are out of scope. Per-step SVG and PNG export is supported (`arch-storyboard export`). Free-form graphs beyond fixture B are not claimed as verified.
