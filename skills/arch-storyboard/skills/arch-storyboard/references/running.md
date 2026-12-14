# Running arch-storyboard

Part of the skill in `SKILL.md`; read it before the first command.

## Find the package

Every command runs the package through the package runner that ships with Node 20 or later. Where this file shows `arch-storyboard <command>`, run that package at exactly version 1.3.1 through the runner (never an unpinned one), with its yes option (it accepts the one-time fetch) and its quiet log level. Every option named below is the long flag of the same name. Find the package where it already is, once, before the first command. Read the project's root `package.json` first.

- **The project's own.** When `package.json` lists arch-storyboard, run that one, with the runner's no-fetch, offline options in place of its yes option. When it is older than `1.0.1`, say so, with the project's own way to upgrade it to `1.3.1` as a development dependency, and stop. If the runner says it is missing, ask the user to set up the project's own dependencies first, and stop.
- **This version, already on the machine:**

  Ask the package for its version through the runner with its no-fetch, offline and quiet options.

  It uses no network. When it prints `1.3.1`, run the commands as written.
- **Not there: ask before fetching.** Say what and from where: version 1.3.1 of the package and its one dependency `elkjs` (the layout engine, used only at build time), about 8 MB unpacked, from the public package registry. Offer to add it to the project as a development dependency with the project's own package manager, or to let the runner fetch it once, and do neither until the user picks one.
