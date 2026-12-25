# Privacy

arch-storyboard collects no data. It has no server, no account, no analytics and no telemetry.

## What it does with your data

- `validate`, `build` and `export` read the spec file you name, and the local CALM file that a spec names in `calm`, and write local files (an HTML page, SVG files). From a CALM file the page gets the names, types and descriptions of its parts and flows; interfaces, controls and metadata are left out. `init` writes a starter spec, `fmt` rewrites the spec you name, and `diff` and `types` only print. None of them makes a network request.
- `validate --root DIR` checks whether the files named in the spec's `source` fields exist under `DIR`. It does not read them.
- The HTML file it writes is self-contained. It loads nothing from the network and sends nothing.
- `verify` and `export --png` open your own build in a headless Chrome on your machine, through Python and Playwright. They do not send the page anywhere.
- Nothing is stored beyond the files you ask it to write.

## What touches the network

Only the package manager, and only when you install or first run the package: `npx` or `npm` downloads `arch-storyboard` and its one dependency, `elkjs`, from the npm registry. That download is governed by npm's own privacy terms. The plugin asks you before it downloads anything.

## Personal data

The plugin does not look for, read or keep personal data. It reads only the spec and the code or documents you point it at, to describe an architecture. What those files contain is up to you.

## Contact

Questions or concerns: open an issue at https://github.com/bassemZohdy/arch-storyboard/issues
