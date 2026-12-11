# arch-storyboard Claude Code plugin

This plugin provides one skill, `arch-storyboard`, for building a self-contained offline HTML file that plays a diagram as a story, step by step: an architecture moving from current to target, a process flow, a state machine, a sequence diagram, a project timeline, an entity-relationship or class diagram, a swimlane process, a deployment view, a tree or a mind map. It reads a data-only JSON spec, validates it, runs ELK at build time, bakes the geometry, and plays the result with vanilla Web Animations. Use it for transition walkthroughs, request/response flows, CHANGED/UNCHANGED states and playback controls; not for static diagrams, user stories or editable diagrams.

Invoke it as `/arch-storyboard:arch-storyboard` when installed as a plugin, or `/arch-storyboard:arch-storyboard@arch-storyboard` when installed from this repository's marketplace. Install from the public marketplace with:

```text
/plugin install arch-storyboard --marketplace bassemZohdy/arch-storyboard
```

Development uses symlinks to the repository root; `node scripts/package-plugins.mjs` regenerates the Markdown-only marketplace plugin at `skills/arch-storyboard` (its `SKILL.md` runs `npx arch-storyboard@1.2.0`, Node 20 or later) and a local validation copy at `dist/claude-plugin`.
