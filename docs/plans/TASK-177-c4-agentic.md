# TASK-177: C4 for agentic systems

Evaluation and plan, 2026-12-23. Source: A. Rausch and S. Wittek, "Describing Agentic AI Systems with C4: Lessons from Industry Projects", IEEE ICSA 2026 Companion, <https://arxiv.org/abs/2603.15021>.

## What the paper asks of a notation

| Level | What it shows | Labels on the links |
|---|---|---|
| Context | the system as one box, its users, external tools, and the language model drawn as a box of its own | the artifacts exchanged |
| Container | what runs inside the system | protocols (HTTP, MCP) |
| Component | agents, their tasks, the artifacts between them, shared memory, quality gates and loops | artifacts and guards |
| Code | tool calls and prompts | the call |

Three of its lessons matter here. The container level loses the artifacts, because its links name protocols. Inputs get drawn twice to keep each task readable. Text stereotypes get heavy, and icons would help.

## Evaluation

| Idea | Verdict | Why |
|---|---|---|
| (a) One picture per level | Keep as one picture with levels inside it | Layered diagrams already draw every box the levels need. Separate pages would break "one offline file". |
| (a) Code level | Drop as a level of the picture | Tool calls and prompts read better as a `sequence` or `class` diagram, which exist. A fourth nested level does not fit one screen at 12 px. |
| (b) Decision loop as a flow plus a state machine | Keep, as an example | Both are layered diagrams already. One picture can hold the two side by side and move them in step. No engine work. |
| (c) Zoom between levels | Keep; the only engine work | Today a boundary folds to a thin title strip, only on a click, and the exports ignore it. A C4 level needs a boundary that a step draws closed, as a box with a name and a type, and a camera that moves into it. |
| (d) Token passed hop by hop | Keep, as an example | A packet with the `key` icon, a second traffic kind after the exchange and a chip at each hop show it today. |
| Text that travels with a packet | Drop | It would cross cards and link labels. Chips say the same thing at a fixed, readable place. They also answer the paper's first lesson: the link names the protocol and the chip names the artifact. |
| Icons | Keep, two of them | `model` and `tool` are missing; `robot`, `key`, `database` and `user` exist. |
| UML stereotypes, segmented object nodes, a C4 diagram type | Drop | The type line of a card (`[Container: Python]`) and the icon carry the stereotype. A new type would repeat the layered one. |

"Zoom" was listed as not planned. What comes into scope is a step or a click that moves between a boundary and what is inside it. Free zoom and pan of the picture stay out.

## Design

**Closed boundaries**

- `groups[].closed: [steps]`: in these steps the boundary is drawn as one solid box, in its own place and at its full size, with its icon, title and `sub` lines in the middle. Its cards, their badges and chips, its inner boundaries and the wires between them are hidden. A wire to the outside ends at the edge of the box.
- `groups[].sub: [lines]`: the lines under the title of a closed box, such as `[Software system]`.
- The layout is always the one with everything open, so nothing moves when a boundary opens.
- A closed box is a button (mouse, Enter, Space). Opening it zooms to it; its title row closes it again. The next step returns to what the spec says.
- A boundary without `closed` keeps today's fold to a title strip.
- Closed is part of the story, not page state, so every export draws it.

**Zoom**

- `steps[].zoom: "group id"`: the camera moves to that boundary at the start of the step, at most twice the size of the whole picture. A step without `zoom` shows the whole picture.
- The camera is the `viewBox`, computed from the step's own clock, so pause, seek and speed work and text stays sharp.
- At natural size the page scrolls to the boundary instead. With reduced motion the camera jumps.
- Step SVGs and the document export always show the whole picture. The GIF records the page, so it shows the zoom.

**Checks**

- Errors: a `closed` step outside the story, `sub` or `closed` on a boundary with nothing inside, a `zoom` to an unknown boundary, to one that has not appeared, or to one inside a closed boundary, and text that does not fit the closed box.
- Warning: a journey or chip in a step where a closed boundary hides it.

## Work

1. TASK-177.1: closed boundaries in the validator, build, page, exports and verifier.
2. TASK-177.2: `zoom` in the same places, and opening a closed box by click zooms to it.
3. TASK-177.3: icons `model` and `tool`; three examples: an agent on three C4 levels, its decision loop as a flow and a state machine, and a user's token passed on hop by hop; an `init c4` template.
4. TASK-177.4: `references/c4.md` (what to draw on each level), the other reference docs, README, changelog, all examples rebuilt and verified.

The reference docs ship in the plugin, which runs a pinned npm version. Merging this to `main` before a release would describe fields that version does not have, so it merges with or after the next release.
