# Active Backlog

## 🛤️ Lanes

- main: animated, stepped diagrams as one offline HTML file

## 🌳 Task Tree

### main

- [ ] **FEAT-029** (feat): Report layout quality in the build output: edge-to-edge crossings, links that run against the flow direction, total bends, and links that pass through their own group box; write the counts to `verify.json`. Report only: the six build checks in `references/layout-hints.md` still decide pass or fail. Check: `build` prints the counts for every example; a spec with two deliberately crossed links reports more crossings than the same spec uncrossed; a test fails when an example's crossings rise above the value recorded in its `verify.json`.
- [ ] **FEAT-030** (feat): `--json` on `validate` and `build`: one JSON verdict with `ok` and, per problem, the JSON path, the problem and the fix text printed today; `build --json` adds the FEAT-029 counts. No repair patches. Check: a broken spec gives the same path and fix as the text output; a passing build gives `ok: true` with the counts; the critique loop in `SKILL.md` names the flag.
- [ ] **FEAT-031** (feat): Optional `source` on a node or link: a repository path (with an optional `#L<n>`) or a URL that backs it. `validate --root <dir>` warns, never fails, when a path no longer exists. A part with `from` above 1 is target state, so it is skipped, not reported as missing. Check: an example with `source` on two current-state nodes passes; renaming one file makes `validate --root` warn naming that node; a node with `from: 2` and a missing path produces no warning.
