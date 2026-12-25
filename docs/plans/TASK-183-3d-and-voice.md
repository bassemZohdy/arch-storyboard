# TASK-183: a 3D view and spoken captions

Evaluation, 2026-12-24. Starting point: a hand-made 3D page of an AI agent architecture (31 parts, ten requests played step by step, Three.js), and the question whether arch-storyboard should offer the same. Everything below was measured on Windows 11 with Chrome; Firefox and WebKit were not tried.

## Verdicts

| Idea | Verdict | Why |
|---|---|---|
| 3D with a WebGL library | Drop | The library alone is larger than a 250 KB page, and every shape and position is written by hand. |
| A 3D view of the diagram we already have | Build, as a button | Same layout, plain SVG, about 4 KB. The flat picture stays the default because the text gets smaller. |
| Spoken captions | Build, off by default | About 1 KB by estimate, works offline, and 119 of 136 example steps already last longer than their caption takes to say. |
| Page limit of 250 KB | Only for pages with the 3D view | The heaviest flat page we can foresee is about 120 KB, and only with several stories on it. |

## Decisions (2026-12-24)

- **Voice and the 3D view are options, chosen when a diagram is generated.** The spec lists them, `"features": ["3d", "voice"]`, and `build --features 3d,voice` adds them for one build without touching the spec. A page carries the code and the button of a feature only when it asked for it, so every other page stays as it is, apart from the few hooks the features attach to.
- **Two size limits.** 100 KB for a page, as today, and 250 KB for a page with `3d`. The build warns when a page is over its limit. The view needs about 5 KB, so the higher limit is room to grow, not a need; it does not make room for Three.js.
- Built the same day as TASK-184 (the options and voice, 3 KB on the page) and TASK-185 (the 3D view, 5 KB). What came out differently from the design below: boundaries stay on the ground and their titles move up instead, and at natural size the 3D picture is enlarged so that its text is as tall as in the flat view.
- Several stories (TASK-182) got a limit of their own, 150 KB.
- The two small ideas are accepted: the route of a step in words (TASK-187) and a link that opens one card (TASK-188). The rest is under Not planned in `TODO.md`.

## 3D

### With a library

| Library | Size |
|---|---|
| Three.js 0.147, minified (the one in the sample) | 608 KB |
| Three.js 0.188, core and module, not minified (no minified build is published) | 2,125 KB |
| regl 2.1, minified (drawing calls only, no scene or text) | 85 KB |
| Zdog 1.1, minified (flat-shaded shapes, on a canvas or as SVG, no text) | 29 KB |

A limit of 250 KB does not make room for Three.js. regl would fit, but it draws on a canvas, so the page would lose what it gets from SVG today: text that can be searched and spoken by a screen reader, sharp zoom, cards that take keyboard focus, and one drawing shared by the page, the exports and the checks. Zdog keeps SVG but draws no text, and we would redraw every card, wire and icon for it.

The sample also shows what the third dimension is worth. All 31 parts stand at depth zero: it is a flat grid of eight rows, seen by a camera turned about 11 degrees. The depth is decoration. In step 4 of its "Hard request", 25 of the 31 names are visible. The same request, built by arch-storyboard from the same data, takes 76 KB instead of 783 KB and has no crossing wires.

### Without a library

A parallel (isometric) projection is one matrix on the group that holds the whole picture. Wires, packets, chips and badges follow it by themselves. Each card is raised and gets two side faces. The layout does not change and nothing is written by hand, so every existing layered diagram gets the view.

The prototype did this to two built pages from the outside, in both themes:

| | Result |
|---|---|
| Code | 3.8 KB, about 3 KB squeezed |
| Speed | 60 frames a second, 31 cards, with a real graphics card |
| Picture size, isometric against flat | smart city: scale 0.94 against 0.98; 31 parts: 0.72 against 0.72 |
| Card title, 13 px in the flat view | 7.5 px at 35 degrees, 10 px at 50 degrees |

What it needs to become a feature:

- **Text.** It lies on the cards and drops under the 12 px rule, so the view can only be the reader's choice, never the default. Text that faces the reader was tried and rejected: it no longer sits on a turned card.
- **Camera.** `zoom` and the closed boundaries work out a `viewBox` in flat coordinates; both have to go through the matrix.
- **Titles of boundaries.** A raised card can cover the title row. Raising each boundary by its nesting depth would fix this and give the height a meaning: how deep a part sits.
- **Checks.** The gates measure the flat page. The view needs its own test: every card visible, nothing outside the picture, the same step after switching.
- **Scope.** Layered and deployment diagrams first. A sequence diagram or a timeline reads worse when turned.
- **Exports** stay flat.

## Spoken captions

The browser's own speech (`speechSynthesis`) needs no library and no network.

| Question | Measured |
|---|---|
| Offline | Works. The three voices on this machine are local, and they speak with the network off. |
| Does the page know when a voice is done? | Yes, the end is reported; a 445-character text ran for 27.5 s without being cut. |
| Fits the story? | 136 steps in 43 examples: the animation lasts 16.9 s on average, the title and caption take 9.8 s to say. In 17 steps the voice needs longer. |
| Very long captions | 3 steps are over 15 s. Chrome has been reported to cut some voices off at about that point; it did not happen here. |

Design:

- A "Voice" button, off by default. Chrome documents that it refuses speech until the reader has used the page (<https://www.chromestatus.com/feature/5687444770914304>; an automated browser cannot show this), and a page that starts talking is unwelcome.
- A step says its title and caption. It moves on when both the animation and the voice are done, so the 17 long steps wait and the others do not change.
- Pause, a step change and closing the page stop the voice. The speed control also sets the speaking rate, within what a voice can do.
- Local voices only. Some browsers also list online voices, which send the text to a server; a page that promises to be offline must not use them.
- The voice must match the language of the text. This machine has English voices only, so an Arabic caption would be read wrongly or not at all. The spec has no language today and the page always says `lang="en"`: a `lang` field comes with this feature, and the button hides when no local voice fits.
- The captions stay on screen. The exports and the GIF have no sound.
- A screen reader already announces each caption, another reason for "off by default".

## What else the sample does

| Feature | Verdict | Why |
|---|---|---|
| Click a part to learn about it | Built (TASK-181) | The strongest use of data we already have. |
| Several requests on one diagram | Planned (TASK-182) | The sample's main strength. All ten add only 19 KB of steps; what does not fit is the layout of their 49 links. |
| The route of a step in words: "Chat agent, MCP gateway, MCP servers" | Build, small | It comes from the journeys, helps readers who cannot follow the motion, and each name can open its card. |
| A failed part turns red and stays red | Build with TASK-182 | Failure stories need it. Today a card can only be new, changed, unchanged or not yet there. |
| Step titles in a list | With TASK-182 | Our steps are numbers with the title in a tooltip. |
| A link that opens one part | Build, one line | `?step=N` exists; `?card=ID` would match it. |
| Hide everything but the picture, for presenting | Later | Useful on a projector, but nobody has asked for it. |
| A hand-made 3D shape per part | Drop | Our icons do this without work per diagram. |
| A phone screen inside the picture | Drop | One product's screen; a chip says the same. |
| Zoom buttons and a free camera | Drop | Free zoom and pan are out of scope. |
| Remembering the theme | Drop | The page follows the system, and `?theme=` fixes it. |

## Page size

| Part | KB |
|---|---|
| Our largest example with card details in it (04, smart city; 82 before) | 91 |
| Card texts as long as the sample's, for 31 cards | 8 |
| Ten stories instead of one | 19 |
| 3D view | 4 |
| Voice (estimate) | 1 |
| Total, everything at once | 123 |

The 100 KB in `references/quality-gates.md` is a target for the examples, not something the build enforces. 150 KB would cover everything at once with room to spare.

## Proposed tasks, in this order

1. **The route in words** and `?card=ID`: small, built on the card details.
2. **Spoken captions**, with the `lang` field.
3. **3D view** as a button for layered and deployment diagrams.
4. **TASK-182, several stories**, with the failed state and the list of step titles. The largest, and it needs its design agreed first.
