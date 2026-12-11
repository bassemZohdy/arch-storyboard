# Quality gates

## Text measurement decision (fixed metrics, deterministic)
Node has no DOM. The build uses `scripts/metrics.mjs`: a fixed table of conservative per-glyph advance widths in em for the pinned `Arial, Helvetica, sans-serif` stack, rounded up with a 2 px safety margin. Each spec text string is rendered as **one line**, so there is no runtime wrapping or measurement. `validate.mjs` fails with the JSON path and fix if a title/sub-line cannot fit its `size`. Badge and chip widths are computed with the same table and baked into the HTML.

A second build check computes the stage scale at **1280×720** (1272×588 available — 36 px header, 88 px footer, 8 px padding) and **1920×1080**: `scale = min(stageW/viewW, stageH/viewH)`. It requires effective 12 px text to stay ≥12 px (i.e. scale ≥1) and fails with reflow suggestions. The page never scales text down to fit; it does not scroll.

The build also fails if `legend` has more than 6 entries (3 rows × 2), keeping the legend inside the 88 px footer budget; the footer itself now grows with the checklist (compact rows keep 4–5 entries visible) and the text probe does not catch clipping.

Alternatives rejected: headless-browser measurement (browser/font-version dependence) and a loose constant estimate (over-wide cards).

## Commands
```bash
npm install                                  # once; elkjs is build-time only (EPL-2.0)
node scripts/validate.mjs examples/01-monolith-to-services/spec.json
node scripts/build.mjs   examples/01-monolith-to-services/spec.json examples/01-monolith-to-services
python3 scripts/verify.py examples/01-monolith-to-services/spec.json examples/01-monolith-to-services --shots examples/01-monolith-to-services/screenshots
```
`verify.py` needs Python Playwright, Pillow, NumPy and a browser: `CHROME_PATH` wins, then an installed Chrome or Chromium, then Playwright's own Chromium. It writes `verify.json` in the output folder (paths in it are relative to that folder) and exits 1 when a hard gate fails, listing the gates under `failed`: `offline`, `pause`, `controls`, `boundaries`, `follow`, `mode`, `themes`, `determinism`. The loop length and the text size at 1920 px are targets and stay report-only. `verify-all.py` (next to it) runs it over every example and exits 1 when any fails. It verifies the page that is already in the output folder — rebuild (`node scripts/build.mjs`) after a runtime change or it verifies stale HTML.

## Layout quality counts

`build` prints, and writes under `layout` in `verify.json`, four counts: `crossings` (edge-to-edge), `againstFlow` (links that run against `direction`), `bends` (total) and `groupPass` (links that run through a group box neither end belongs to). They are report only; the checks above still decide pass or fail. `tests/layout-quality.test.mjs` fails when an example's crossings rise above its recorded value.

## Warnings

`validate` and `build` print `Warning at <path>` lines, and `--json` returns them in `warnings`, for: more than 24 nodes, 40 links or 10 steps (12 messages in a sequence), a node with no link, and a `kinds`, `edgeKinds` or `traffic` key nothing uses. They never fail the build.

## What verify checks
- 0 console/page errors and 0 external requests from a `file://` load.
- Pause freezes motion: two screenshots 2.2 s apart are pixel-identical (<0.0005 differing pixels) and 0 animations are running; resume moves again.
- Back, Next and jumps to step 2 / last step work **while playing**.
- Text size on the last step **after 11 s of playback** (not on a paused step), at 1280 px and 1920 px: ≥12 px effective for every character; scroll need at 1280×720 is 0 px for a picture that fits.
- Picture mode: which mode the page opened in (fit / natural, from the baked `scale`), and the ≥12 px gate re-measured in **both** modes — for a large picture (scale under 1) the fit overview is a scaled map, so its smaller text is reported, not failed.
- Boundaries: every foldable group folds from its title row (box shrinks, member cards and their wires hide) and expands again.
- Following: in natural mode the stage follows the packet on both axes while playing (`followed_to`), and a manual wheel scroll wins for the rest of the step (`manual_respected`). Reported as `applies: false` when the picture fits with no scrolling.
- Navigation: the step dots are a labelled group of labelled buttons with exactly one `aria-current=step`, and the arrow keys move a step (`nav_ok`, `arrow_next`).
- Loop length: sum of step durations and an observed wrap at 8× playback; target 45–90 s at 1× for the example.
- Determinism: two independent rebuilds must hash identically to the delivered HTML.
- Themes: `?theme=light` and `?theme=dark` both apply, the button switches, and the light page is visibly lighter.
- With `--shots`, one screenshot per step plus a contact sheet, in light (`DIR/`) and dark (`DIR/dark/`).

## Targets
| Item | Target |
|---|---|
| `SKILL.md` | ≤ 150 lines |
| Build + layout + runtime + CSS + template + theme (+ icons/metrics/validator) | ≤ 2000 lines (700 at first; raised on 2026-11-30 to 1000 for themes, then to 2000 for shapes, flows and sequence diagrams; raise it only with a reason recorded in the CHANGELOG) |
| Example HTML | ≤ 60 KB |
| `node scripts/build.mjs` | < 3 s |
| Smallest text at 1280 / 1920 | ≥ 12 px |
| Loop at 1× | 45–90 s |
| Critique loop | ≤ 3 rounds |

## Interpreting verify output
- `after_11s_playing: false` is expected when the last step is shorter than 11 s and loop was switched off for the measurement; the text probe still runs on that last step. It is not a failure.
- A screenshot pass is one critique round. Stop when no defect is visible or after 3 rounds; report what remains rather than tuning forever.
- The delivered artifact is `OUT/index.html`; copy it to the caller's requested path after verification.

## Claim limits
One build-time ELK run per option was measured in the source report, with one run per option and a more prescriptive brief for the hybrid. The building access example demonstrates a cycle, a group and no lane hints — not arbitrary graphs. Tested browser: headless Chrome only, at 1280/1920 px. Firefox/Safari, viewports below 1280 px, SVG/PNG export and editor UI are out of scope. ELK (EPL-2.0) is a devDependency and is not shipped inside the HTML; no GSAP, D3 or runtime layout library is used.
