# Quality gates

## Text measurement decision (fixed metrics, deterministic)
Node has no DOM. The build uses `scripts/metrics.mjs`: a fixed table of conservative per-glyph advance widths in em for the pinned `Arial, Helvetica, sans-serif` stack, rounded up with a 2 px safety margin. Each spec text string is rendered as **one line**, so there is no runtime wrapping or measurement. `validate.mjs` fails with the JSON path and fix if a title/sub-line cannot fit its `size`. Badge and chip widths are computed with the same table and baked into the HTML.

A second build check computes the stage scale at **1280×720** (1272×588 available — 36 px header, 88 px footer, 8 px padding) and **1920×1080**: `scale = min(stageW/viewW, stageH/viewH)`. The scale is baked into the page. At 1 or more the picture fits and opens scaled to the stage, with text at 12 px or larger. Under 1 the page opens at natural size (12 px text, scrolling on both axes) and the Fit button gives the scaled overview. Under 0.6 (about two screens) the build fails and asks you to split the story.

The build also fails if `legend` has more than 6 entries (3 rows × 2), keeping the legend inside the 88 px footer budget; the footer itself now grows with the checklist (compact rows keep 4–5 entries visible) and the text probe does not catch clipping.

Alternatives rejected: headless-browser measurement (browser/font-version dependence) and a loose constant estimate (over-wide cards).

## Commands
```bash
npm install                                  # once; elkjs runs at build time only (EPL-2.0)
node scripts/validate.mjs examples/01-monolith-to-services/spec.json
node scripts/build.mjs   examples/01-monolith-to-services/spec.json examples/01-monolith-to-services
python3 scripts/verify.py examples/01-monolith-to-services/spec.json examples/01-monolith-to-services --shots examples/01-monolith-to-services/screenshots
```
`verify.py` needs Python Playwright, Pillow, NumPy and a browser: `CHROME_PATH` wins, then an installed Chrome or Chromium, then Playwright's own Chromium. `--browser firefox` or `--browser webkit` runs the same gates in Playwright's own build of that engine, which has to be installed first. It writes `verify.json` in the output folder (paths in it are relative to that folder) and exits 1 when a hard gate fails, listing the gates under `failed`: `offline`, `pause`, `controls`, `boundaries`, `follow`, `mode`, `themes`, `determinism`, `visible`, `exports`. The loop length and the text size at 1920 px are targets and stay report-only. `verify-all.py` (next to it) runs it over every example and exits 1 when any fails. It verifies the page that is already in the output folder — rebuild (`node scripts/build.mjs`) after a runtime change or it verifies stale HTML.

## Layout quality counts

`build` prints, and writes under `layout` in `verify.json`, four counts: `crossings` (edge-to-edge), `againstFlow` (links that run against `direction`), `bends` (total) and `groupPass` (links that run through a group box neither end belongs to). Changing the HTML clears the old verification verdict even if the counts stay the same. Run verification again to record a fresh verdict. The counts are report only and the checks above still decide pass or fail. `tests/layout-quality.test.mjs` fails when an example's crossings rise above its recorded value.

## Warnings

`validate` and `build` print `Warning at <path>` lines, and `--json` returns them in `warnings`, for:

- **Fields**: a field the format does not know, which has no effect (the closest known name is suggested; keys that start with `$` are left alone), a `direction` on a type that ignores it, a `kinds`, `edgeKinds` or `traffic` key nothing uses, and a `source` path that is gone (with `--root DIR`).
- **Never shown**: a node, link or group that starts after the last step and that no step brings in.
- **Hidden by a closed boundary**: a journey hop or a chip in a step where the boundary that holds it is closed, and `sub` lines on a boundary that is never closed.
- **Size**: more nodes or links than the diagram type's budget (24 nodes and 40 links on a layered diagram), a sequence whose messages, frames and phases are taller than the 588 px stage (there is no limit on the number of messages), more than 10 steps, and a caption over 220 characters.
- **Links**: a node with no link, two links running the same way between one pair of nodes (overwired), two links running opposite ways between one pair with no ports, a self-loop drawn with no ports, and an ambiguous journey between visible parallel links.
- **One type only**: a sequence frame that covers messages it does not list, two linked timeline tasks in one row with no room for the arrow, a class that is implemented but is not an interface, a swimlane with no steps or with an empty row, a deployment group that only wraps one other group, and a tree more than four levels deep.

Warnings never fail the build; `validate --strict` exits 1 on any of them, for CI.

## What verify checks
- 0 console/page errors and 0 external requests from a `file://` load.
- Pause freezes motion: two screenshots 2.2 s apart are pixel-identical (<0.0005 differing pixels) and 0 animations are running; resume moves again.
- Back, Next and jumps to step 2 / last step work **while playing**.
- Text size on the last step **after 11 s of playback** (not on a paused step), at 1280 px and 1920 px: ≥12 px effective for every character; scroll need at 1280×720 is 0 px for a picture that fits.
- Picture mode: which mode the page opened in (fit / natural, from the baked `scale`), and the ≥12 px gate re-measured in **both** modes — for a large picture (scale under 1) the fit overview is a scaled map, so its smaller text is reported, not failed.
- Boundaries: every foldable group folds from its title row (box shrinks, member cards and the wires between them hide, wires to the outside are redrawn to the strip) and expands again. A boundary the spec draws closed opens and closes at its full size.
- Exports: the real exports of the spec are run and every frame is opened at its own size: the per-step SVGs (what `--png` draws), and the document profile's still and animated SVG. No drawn text may leave the frame, no boundary may be cut by it, and each boundary box must enclose its child boundaries and its cards and cover no outside card. For the GIF, every step of the page in fit mode at the capture size (1280×720) must show the whole caption and keep every card and boundary inside the stage (`gif_frames`). `gif.py` prints the same findings when it records.
- Visible: at 1280, 1400, 1920 and 390 px, for every step, the caption, legend, title, additions and checkpoint row are not clipped and the stage keeps at least 300 px at widths from 900 px.
- Following: in natural mode the stage follows the packet on both axes while playing (`followed_to`), and a manual wheel scroll wins for the rest of the step (`manual_respected`). Reported as `applies: false` when the picture fits with no scrolling, or when no wire reaches 20 px past the first screen (`wire_overflow_px`): a packet only travels to a card edge, so a card body that spills over needs no follow.
- Navigation: the step dots are a labelled group of labelled buttons with exactly one `aria-current=step`, and the arrow keys move a step (`nav_ok`, `arrow_next`).
- Loop length: sum of step durations and an observed wrap at 8× playback; target 45–90 s at 1× for the example.
- Stories: on a page with `stories` every step of every story runs through these gates, the loop length is reported per story, and in each story exactly its own links are drawn, the cards it does not use are dimmed, and the menu, the step buttons and the step list agree with the spec.
- Determinism: two independent rebuilds must hash identically to the delivered HTML.
- Themes: `?theme=light` and `?theme=dark` both apply, the button switches, the light page is visibly lighter, and every header control is drawn in the colours of its theme.
- With `--shots`, one screenshot per step plus a contact sheet, in light (`DIR/`) and dark (`DIR/dark/`).

## Targets
| Item | Target |
|---|---|
| `SKILL.md` | ≤ 150 lines |
| Build + layout + runtime + CSS + template + theme (+ icons/metrics/validator) | ≤ 2000 lines (700 at first; raised on 2026-11-30 to 1000 for themes, then to 2000 for shapes, flows and sequence diagrams; raise it only with a reason recorded in the CHANGELOG) |
| Example HTML | ≤ 100 KB, ≤ 150 KB with `stories`, ≤ 250 KB when the spec lists the `3d` feature (60 KB until the page gained folding, following and the picture modes). `build` warns over the limit and does not fail (TASK-184) |
| `node scripts/build.mjs` | < 3 s |
| Smallest text at 1280 / 1920 | ≥ 12 px |
| Loop at 1× | 45–90 s |
| Critique loop | ≤ 3 rounds |

## Interpreting verify output
- `after_11s_playing: false` is expected when the last step is shorter than 11 s and loop was switched off for the measurement; the text probe still runs on that last step. It is not a failure.
- A screenshot pass is one critique round. Stop when no defect is visible or after 3 rounds; report what remains rather than tuning forever.
- The delivered artifact is `OUT/index.html`; copy it to the caller's requested path after verification.

## Claim limits
One build-time ELK run per option was measured in the source report, with one run per option and a more prescriptive brief for the hybrid. The building access example demonstrates a cycle, a group and no lane hints — not arbitrary graphs. Every example is verified in headless Chrome, and four pages also in Firefox and WebKit (the engine of Safari); the gates above are measured at 1280 and 1920 px, and narrower widths have layout tests for the controls but no text-size gate. Safari itself and phones are not tested. The `exports` gate checks exported frames for cut text and boundaries, not for how they look in other viewers. An editor UI and video export are out of scope. ELK (EPL-2.0) is the one dependency, runs at build time and is not shipped inside the HTML; no GSAP, D3 or runtime layout library is used.
