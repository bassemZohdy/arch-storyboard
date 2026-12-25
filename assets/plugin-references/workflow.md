# Workflow and export

Part of the skill in `SKILL.md`; follow it after `running.md`.

## Workflow
1. **Gather** the nodes, connections and story from the user, or from the code/docs they point to. Settle the open story questions first with `references/interview.md`. Decide layout *intent* yourself: `layer`, `order`, `ports`, `group`, `size`, `spread`, `gap`.
2. **Write** `spec.json` (data only — never coordinates or routes as x/y). `arch-storyboard init <template> spec.json` writes a worked spec to start from, and `arch-storyboard types` lists the templates for each diagram type. See `references/spec-schema.md`.
3. **Validate**: `arch-storyboard validate spec.json` — names the failing JSON path and the fix. The json option prints one verdict for a program to read, the strict option makes warnings fail, and the root option with a folder checks each `source` path. `fmt spec.json` tidies a spec and `diff old.json new.json` compares two (the full option adds the story and settings, the json option prints the comparison for a program).
4. **Build**: `arch-storyboard build spec.json out/` — validates, runs ELK once, checks geometry and text, writes `out/index.html`. The json option prints the verdict with the layout counts (`crossings`, `againstFlow`, `bends`, `groupPass`).
5. **Verify** (optional): `arch-storyboard verify spec.json out/` with the shots option and a folder for the screenshots — headless Chrome at 1280 px, or Firefox or WebKit with the browser option; it writes `verify.json` and exits 1 when a hard gate fails, naming the gates under `failed`; see `references/quality-gates.md`. It needs Python 3 with Pillow, numpy and playwright, and Chrome. Ask before adding any of them, and skip the step when the user declines; report that the build passed its own geometry and text checks but was not verified in a browser.
6. **Deliver** `out/index.html` (copy it to the caller's requested path) plus the spec. Never patch generated HTML to hide a defect: fix the spec, a hint or the runtime, then rebuild.

## Export (optional)
`arch-storyboard export spec.json svg/` writes one standalone SVG per step (`step-1.svg`, `step-2.svg`, ...) for documents and slides; the files carry their own styling and make no external request. A diagram with several stories gets one folder per story, named by its id, and the story option with an id exports one of them. Add the png option for a PNG per step: it needs Python 3 with playwright and Chrome, so ask before adding either, and deliver the SVGs when the user declines.
