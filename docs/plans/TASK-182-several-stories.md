# TASK-182: several stories on one diagram

Design, 2026-12-24. Status: waiting for approval; no code yet. A system is best explained by more than one request: a normal one, a hard one, one that runs on a schedule, one that fails. Today a page plays one list of steps, so such stories need several diagrams, or one long list.

## What the reader gets

- A **story menu** in the top bar, next to the title. Stories can sit under headings, such as "You ask", "It runs by itself" and "Something goes wrong".
- The step numbers, Back, Next, the seek bar and Loop work on the chosen story. The caption line says "Hard request · step 4 of 10".
- **Only the links of the chosen story are drawn.** Cards it does not use stay in place, dimmed, so the reader keeps the map of the whole system.
- The footer lists the **step titles** of the story, each a button, in place of "What we add".
- Next on the last step opens the next story, and Back on the first step the previous one, so a presenter can go through all of them with one key. Loop repeats the chosen story.
- A part that breaks shows a red **FAILED** badge and outline until the end of the story, or until a later step gives it another badge.
- A link opens one story: `?story=a-task-fails&step=3`.
- In the card panel, "Used in" names the stories and their steps.

## The spec

`stories` takes the place of `steps`. A diagram has one or the other.

```json
"stories": [
  { "id": "hard-request", "title": "Hard request", "group": "You ask",
    "about": "Tools, a strong model and your approval",
    "steps": [ { "title": "Chat comes in", "caption": "...", "journeys": [ ... ] } ] },
  { "id": "a-task-fails", "title": "A task fails", "group": "Something goes wrong",
    "steps": [ { "title": "The payment gets no answer", "caption": "...",
                 "badges": { "biz": "failed" }, "journeys": [ ... ] } ] }
]
```

- `id` is used in links to the page and in export file names. `group` and `about` are optional.
- A step is the step of today, unchanged: journeys, chips, checkpoints, focus, zoom, badges, `appear`, `ghost`.
- `focus` is on by default in a story.
- `layer` may be left out: cards are then placed by the order in which the stories use them. The code for this exists (`assignLayers`); entity, class and swimlane diagrams use it.
- Fields that count steps for the whole diagram (`from`, `newAt`, `ghost` and `badges` on a card, `from_step` on a link, `closed` on a boundary, `badgeRules`, `checklist`) are refused with `stories`: "from step 2" has no meaning when every story starts at 1. A diagram that shows how a system changes over time stays a diagram with `steps`.
- `failed` becomes a badge name in every diagram, also without stories.
- Layered and deployment diagrams only. In a sequence diagram every story would be a different list of messages, so it stays one diagram per story.

## How many fit

Steps cost little: about 0.25 KB each and no room in the picture. Links decide. Measured with the parts and requests of the 3D sample, top to bottom, on today's layout:

| Stories | Cards | Links | Steps | Result |
|---|---|---|---|---|
| 3, rows copied from the sample | 23 | 35 | 28 | refused, 2.0 screens |
| 4, placed by the order of use | 24 | 38 | 35 | builds, 92 KB, 1 crossing |
| 5 | 25 | 39 | 41 | builds, 94 KB, 1 crossing |
| 7 | 26 | 42 | 59 | builds, 100 KB, 4 crossings |
| 8 | 27 | 45 | 65 | builds, 102 KB, 4 crossings |
| 10 | 29 | 49 | 79 | refused, 2.0 screens |
| a different 5, which share few links | 25 | 34 | 38 | refused, 1.8 screens |

- The first estimate, three to five stories, was too low: it came from placing the cards by hand. What matters is that the stories share their links.
- So there is no fixed limit. The build refuses a picture that is too large, as today, and its message says to drop the story with the most links of its own. `validate` warns above 8 stories, and above 12 steps in one story.
- The other density warnings (24 cards, 40 links) become 30 and 50 with `stories`, because only one story's links are drawn at a time.

## Size

The page limit is 150 KB with `stories`, next to 100 KB without and 250 KB with `3d`. Eight stories take 102 KB before card texts. The code for the menu and the step list is about 4 KB and goes only into pages with stories, like voice and the 3D view.

## Exports, checks and other features

| Part | With stories |
|---|---|
| Step SVG and PNG | one folder per story: `out/a-task-fails/step-03.svg` |
| Document profile (one still or animated SVG) and GIF | one story: `--story <id>`, the first one when left out |
| `verify.py` | every step of every story; the loop time is judged per story |
| `diff` | compares stories by `id` |
| Voice, 3D view, card panel, zoom, folding | work as they are; they act on the shown step |

Inside, the build joins all steps into one list and keeps the range of each story. The code that reads the list of steps (some 50 lines in a dozen files), and `?step=N` as the tools use it, then stay as they are. This is also how the prototype works.

## Not part of it

- A layout of its own per story: cards would jump when the reader changes story, and the map would be lost.
- Different cards per story, beyond dimming.
- Playing all stories in a row without a key press.
- A permanent side panel, as in the 3D sample: it takes a quarter of the width from the picture. The menu and the footer list do the same job.

## Work

1. **TASK-182.1**: `stories` in the schema, validator, formatter, diff and build; `layer` optional; the limits and messages.
2. **TASK-182.2**: the page: menu, steps of one story, hidden links, dimmed cards, step list, `?story=`, card panel. On a phone the menu and the list work by touch.
3. **TASK-182.3**: the `failed` badge, on the page and in the exports.
4. **TASK-182.4**: exports, GIF and `verify.py` with `--story`.
5. **TASK-182.5**: an example with four stories, one of them a failure; an `init stories` template; the reference docs; all examples verified.

The docs for this ship in the plugin, so it goes out with the next release like the features before it.
