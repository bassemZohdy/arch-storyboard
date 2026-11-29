# arch-storyboard Claude Code plugin

This plugin provides one skill, `arch-storyboard`, for building a self-contained offline HTML file that animates a current-to-target architecture story step by step. It reads a data-only JSON spec, validates it, runs ELK at build time, bakes the geometry, and plays the result with vanilla Web Animations. Use it for transition walkthroughs, request/response flows, CHANGED/UNCHANGED states and playback controls; not for static, UML or sequence diagrams.

Invoke it as `/arch-storyboard:arch-storyboard` when installed as a plugin. Development uses symlinks to the repository root; run `node scripts/package-plugins.mjs` to materialise a self-contained folder in `dist/claude-plugin` for installation or validation.
