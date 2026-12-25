# TASK-182: several stories on one diagram

Design, approved 2026-12-24; built the same day. A system is best explained by more than one request: a normal one, a hard one, one that runs on a schedule, one that fails. Today a page plays one list of steps, so such stories need several diagrams, or one long list.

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
- `layer` may be left out: the build then places the cards itself, see "Placing the cards".
- A boundary needs only `id` and `title`; `spanLayers` is on by itself.
- Fields that count steps for the whole diagram (`from`, `newAt`, `ghost` and `badges` on a card, `from_step` on a link, `closed` on a boundary, `badgeRules`, `checklist`) are refused with `stories`: "from step 2" has no meaning when every story starts at 1. A diagram that shows how a system changes over time stays a diagram with `steps`.
- `failed` becomes a badge name in every diagram, also without stories.
- Layered and deployment diagrams only. In a sequence diagram every story would be a different list of messages, so it stays one diagram per story.

## How many fit

Steps cost little: about 0.25 KB each and no room in the picture. Links decide. Measured with the parts and requests of the 3D sample, top to bottom, on today's layout:

| Stories | Cards | Links | Steps | Rows copied from the sample | Placed by the build |
|---|---|---|---|---|---|
| 5 | 25 | 39 | 41 | refused, 2.1 screens | builds, 94 KB |
| another 5, which share few links | 25 | 34 | 38 | not tried | builds, 91 KB |
| 8 | 27 | 45 | 65 | not tried | builds, 102 KB |
| 10 | 29 | 49 | 79 | refused, 2.4 screens | builds, 107 KB |

So there is no fixed limit on stories. The build refuses a picture that is too large, as today. `validate` warns above 8 stories, because a longer menu is hard to choose from, and above 12 steps in one story.

### Placing the cards

A card goes one row below the lowest card that leads to it, in the direction in which the link is written (an answer that travels back does not count); a link that would close a loop is left out. Which links close a loop depends on the order in which they are read, and that order decides how many rows there are: the same eight stories needed 10 rows or 15. The build therefore reads the links with each pair of stories first in turn, and keeps the placement with the fewest rows, then the fewest links that point up, then the shortest links. That is 90 tries for ten stories and takes 8 ms, before the layout itself runs once. A `layer` written in the spec is kept.

A boundary gets rows of its own, so no outside card can end up in its box: what leads to it stands above, what it leads to stands below, and boundaries inside it are placed the same way. All ten stories still fit with one boundary around the system (109 KB). Four boundaries, two of them nested, fit with two stories of the sample and not with four: each boundary adds rows.

More links cross in such a compact picture (24 with ten stories and a boundary), but only the links of one story are drawn at a time.

- The other density warnings (24 cards, 40 links) become 30 and 50 with `stories`, because only one story's links are drawn at a time.

## Size

The page limit is 150 KB with `stories`, next to 100 KB without and 250 KB with `3d`. Ten stories take 107 KB before card texts. The code for the menu and the step list is about 4 KB and goes only into pages with stories, like voice and the 3D view.

## Exports, checks and other features

| Part | With stories |
|---|---|
| Step SVG and PNG | one folder per story: `out/a-task-fails/step-3.svg` |
| Document profile (one still or animated SVG) and GIF | one story: `--story <id>`, in a folder of its name; the first one when left out |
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
