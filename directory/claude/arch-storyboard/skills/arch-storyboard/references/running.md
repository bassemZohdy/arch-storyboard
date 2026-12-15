# Running arch-storyboard

Part of the skill in `SKILL.md`; read it before the first command.

## Find the package

This plugin's version is the `version` field of its plugin manifest, the JSON file in the hidden manifest folder at the top of this plugin (the plugin's top folder is two folders above this skill). Read it once, before the first command, and use that exact number wherever this skill says "this plugin's version" or shows `VERSION`.

Every command runs the package through the package runner that ships with Node 20 or later. Where this file shows `arch-storyboard <command>`, run that package at exactly this plugin's version through the runner (never an unpinned one), with its yes option (it accepts the one-time fetch) and its quiet log level. Every option named below is the long flag of the same name. Find the package where it already is, once, before the first command. Read the project's root dependency list first.

- **The project's own.** When that dependency list names arch-storyboard, run that one, with the runner's no-fetch, offline options in place of its yes option. When it is older than `1.0.1`, say so, with the project's own way to upgrade it to this plugin's version as a dev-only dependency, and stop. If the runner says it is missing, ask the user to set up the project's own dependencies first, and stop.
- **This version, already on the machine:**

  Ask the package for its version through the runner with its no-fetch, offline and quiet options.

  It uses no network. When it prints this plugin's version, run the commands as written.
- **Not there: ask before fetching.** Say what and from where: this plugin's version of the package and its one dependency `elkjs` (the layout engine, used only at build time), about 8 MB unpacked, from the public registry. Offer to add it to the project as a dev-only dependency with the project's own installer, or to let the runner fetch it once, and do neither until the user picks one.
