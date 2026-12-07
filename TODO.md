# Active Backlog

## 🛤️ Lanes

- main: animated, stepped diagrams as one offline HTML file

## 🌳 Task Tree

### main

- [x] **FEAT-029** (feat): Report layout quality in the build output: edge-to-edge crossings, links that run against the flow direction, total bends, and links that pass through their own group box; write the counts to `verify.json`. Report only: the six build checks in `references/layout-hints.md` still decide pass or fail. Check: `build` prints the counts for every example; a spec with two deliberately crossed links reports more crossings than the same spec uncrossed; a test fails when an example's crossings rise above the value recorded in its `verify.json`.
- [x] **FEAT-030** (feat): `--json` on `validate` and `build`: one JSON verdict with `ok` and, per problem, the JSON path, the problem and the fix text printed today; `build --json` adds the FEAT-029 counts. No repair patches. Check: a broken spec gives the same path and fix as the text output; a passing build gives `ok: true` with the counts; the critique loop in `SKILL.md` names the flag.
- [x] **FEAT-031** (feat): Optional `source` on a node or link: a repository path (with an optional `#L<n>`) or a URL that backs it. `validate --root <dir>` warns, never fails, when a path no longer exists. A part with `from` above 1 is target state, so it is skipped, not reported as missing. Check: an example with `source` on two current-state nodes passes; renaming one file makes `validate --root` warn naming that node; a node with `from: 2` and a missing path produces no warning.

- [x] **FEAT-032** (feat): Density budgets: `validate` warns when a layered spec has more than 24 nodes or 40 links, a sequence more than 12 messages, or any spec more than 10 steps. Check: no example warns; a sequence with 13 messages warns at `$.links`.
- [x] **FEAT-033** (feat): `validate` warns about a node with no link and about a `kinds`, `edgeKinds` or `traffic` key nothing uses. Check: each warns with its JSON path; no example warns.
- [x] **FEAT-034** (feat): `build` prints validation warnings and `build --json` returns them in `warnings`; warnings never fail the build. Check: a spec with an unused edge kind builds with exit 0 and the warning.
- [x] **FEAT-035** (feat): `arch-storyboard init <architecture|streaming|flow|state|sequence> <spec.json>` copies a worked example as a starting spec and never overwrites. Check: each template validates and builds; an existing file is left unchanged.
- [x] **FEAT-036** (feat): `validate --strict` exits 1 when there is any warning, for CI. Check: a spec with an unused edge kind passes without the flag and fails with it; `--json` reports `ok: false`.
- [x] **FEAT-037** (feat): `assets/spec.schema.json`, a JSON Schema listing the spec fields for editor autocompletion (`"$schema"` is accepted in a spec). Check: every example uses only fields the schema lists and has its required ones.
- [x] **TASK-038** (task): Two more worked examples so the set covers the spec features: `08-release-pipeline` (step-level `appear`/`ghost`, `source`, cloud shape, labelled and ghosted links) and `09-retry-sequence` (`loop` and `opt` frames, self-message, activation list). Check: each validates, builds with no warning and passes `verify.py` (loop 45–90 s, deterministic); `tests/example-coverage.test.mjs` fails if a feature loses its example.
- [x] **FEAT-039** (feat): Timeline (Gantt-style) diagram type: `"diagram": "timeline"` with task bars (`start`, `end`, `row`), a generated axis and forward-only dependency links, revealed step by step. Check: `10-project-timeline` validates, builds, passes `verify.py` (loop 45–90 s); the validator names a bad date, a row overlap, a backward dependency and a label; `init timeline` works.
- [x] **FIX-040** (fix): A spec with no `checklist` showed an empty "What we add" heading. The panel is now hidden. Found while testing entity-relationship and class diagrams built from the layered type. Check: a test reads the rule; an entity-relationship style spec and a class style spec validate.
- [x] **FIX-041** (fix): Short line before an arrowhead. A link label now sits beside a short line instead of cutting a gap in it (inline only when 44 px of line stays on each side); 1-5 px steps ELK leaves in a route are removed; ELK keeps 30 px between an edge and a card so every link ends in a straight run longer than its arrowhead (14 px); timeline rows are 36 px apart. Check: a test builds every example and fails on a final segment under 14 px or a step under 6 px.

### Diagram types (reusable foundation first, then one type at a time)

- [x] **TASK-042** (task): Diagram-type registry. One table (`scripts/types.mjs`) holds what differs per type (what a node and a link reference are called, whether ports are used, budgets, extra validation, layout, axis or lane expansion), so `validate.mjs`, `build.mjs`, `layout.mjs` and `quality.mjs` stop testing `seq` and `tl` by hand. Existing types (layered, sequence, timeline) move onto it with no change in output. Check: every example builds byte-identical to before; a new type is added by one registry entry plus its layout.
- [x] **TASK-043** (task): Sectioned node. A node may carry `sections` (a header plus named lists of lines, each list with a divider), drawn by one shared routine in the page and in the SVG export. Entity and class types reuse it. Check: a layered spec with `sections` builds, its text fits the box and the validator names a section line that is too long.
- [x] **TASK-044** (task): Link end markers as data. `edgeKinds[k].end` and `.start` take `arrow`, `one`, `many`, `zero-one`, `zero-many`, `triangle`, `diamond`, `diamond-filled`, `none`, drawn by one marker table in the page and the export. Check: each marker has a swatch in a test page and the legend can show it.
- [x] **FEAT-045** (feat): Entity-relationship type (`"diagram": "entity"`): entities with typed fields and PK/FK flags (built on TASK-043), relationships with crow's-foot ends (TASK-044) and a cardinality label. Check: example `11-shop-data-model` validates, builds and passes `verify.py`; a relationship to an unknown field fails with its path.
- [x] **FEAT-046** (feat): Class type (`"diagram": "class"`): classes and interfaces with attribute and method sections, inheritance, implementation, association, aggregation and composition. Check: example `12-payment-classes` passes `verify.py`; an `implements` link to a class that is not an interface warns.
- [x] **FEAT-047** (feat): Swimlane flow (`"diagram": "swimlane"`): a process flow whose steps sit in named lanes (one row per actor), with hand-offs between lanes. Check: example `13-support-handoff` passes `verify.py`; a step with no lane fails.
- [x] **FEAT-048** (feat): Network and deployment view (`"diagram": "deployment"`): nested boxes (region, cluster, node) with components placed inside and links between them, reusing groups. Check: example `14-deployment-regions` passes `verify.py`; nesting deeper than three levels fails.
- [x] **FEAT-049** (feat): Sequence phases: named bands (`phases`) across a sequence diagram that reveal with their messages. Check: example `09-retry-sequence` gains two phases and still passes `verify.py`.
- [x] **FEAT-050** (feat): Mind map or tree type (`"diagram": "tree"`): one root and nested children laid out left to right, revealed level by level. Check: example `15-product-areas` passes `verify.py`; a cycle fails with its path.

### Quality and reach (next)

- [x] **TASK-051** (task): Move the dejog comment out of the sequence comment block in `layout.mjs`. Check: tests pass.
- [x] **FEAT-052** (feat): Swimlane rework loop: a link back to an earlier column runs under the cards. Add a step to example 13 where a rejected answer goes back to the agent. Check: example 13 passes `verify.py` with 0 crossings and the back link is drawn.
- [x] **TASK-053** (task): Explain the remaining crossings in examples 02, 03 and 05. Finding: 02 is two sources each feeding two targets (K2,2: one crossing is the minimum in a layered drawing); 03 has a policy feedback loop (one link must run against the flow); 05 has a shortcut (`small` to `pay`) that must pass the `okq` no-branch. All are inherent to the story, so the recorded counts stay as they are.
- [x] **FEAT-054** (feat): Two-sided mind map: a tree option `"side": "both"` that puts alternate first-level branches left of the root. Check: example `16-mind-map` passes `verify.py`.
