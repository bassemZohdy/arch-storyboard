# TASK-197: a CALM timeline as a diagram that shows how a system changes

Design, 2026-12-25, approved the same day; all three stages are built. Builds on [TASK-186](TASK-186-calm.md). A CALM timeline lists versions of one architecture, called moments. This task plays them as steps: what is new, what changed and what is gone. It is not the existing `"diagram": "timeline"`, which draws task bars on an axis; the guide has to keep the two apart.

## What a timeline file looks like

- `moments` is an ordered list. A moment has a `unique-id`, `name`, `description`, sometimes a date (`valid-from`), and in `details.detailed-architecture` the path of a complete CALM architecture. `current-moment` names the one that is true today; the moments after it are planned.
- `calm diff` matches parts and relationships between versions by `unique-id`, and so do we.
- The CALM project keeps such a file about itself: five versions, 6 to 14 nodes. One part arrives in version 3 and is retired in version 4; version 5 adds five.

## How to ask for it

The timeline file is the input, as an architecture is today:

```bash
arch-storyboard build calm.timeline.json out/
```

The architectures are read from the paths in the file, relative to its folder, under the rules `calm` has in a second file. A web address is refused and never followed, although CALM allows one. The moments need no flow.

## The picture

One layered picture holds every part of every version, and each part keeps its place, so the eye finds the difference. One step for each moment, in the order of the file:

| In this version | On the picture |
|---|---|
| A part that was not in the version before | Appears, with the badge NEW (not in the first step) |
| A part whose name, type, description or boundary changed | Badge CHANGED |
| A part that is no longer there | Dimmed, with a new badge GONE; after this step it is not shown |
| A wire or boundary that comes or goes | Fades in, or is not shown |

- **The contract: at every step the visible cards, wires and boundaries are those of that version read alone**, plus the cards that are just leaving. This is the main test.
- The title of the step is the name of the moment. The caption is its description, after `Now, since 2026-11-10.`, `From 2025-09-30.` or `Planned.`, as `current-moment` and `valid-from` say. Without `current-moment` nothing is called now or planned. A `current-moment` that names no moment is refused. A date that does not exist (an official test file has 2030-13-01) is left out, with a warning.
- A step lasts five seconds when it plays, to leave time to read. A second file can change that with `pacing`.
- The empty heading LEGEND, which every page without traffic shows, goes away.

## How it is made

Each architecture is read on its own by today's reader, so a problem names that file. The results are merged, not the files: parts and boundaries by `unique-id`, wires by their two ends. Merging the files first was tried and is wrong: a wire whose ends change is then drawn with its later ends from the start, and two versions together can look like containers that hold each other.

Rules of the merge:

- **Ids.** Parts are matched by the `unique-id` as written, and the ids of the diagram are given out once, after the merge. Given out per file, `a.b` and `a-b` could swap theirs between two versions.
- **NEW and GONE follow the parts of a version, not its cards.** A container without a wire has no card. When it gets one, it is not new.
- **A boundary whose parts all stand in another one in their latest version has nothing left to hold.** It is not drawn, in any step, and a warning says so. This is the one exception to the contract.
- **A wire that turns round** is drawn in its latest direction, with a warning. Both arrows would show a wire no version has.
- **Flows are taken out before a file is read,** so a mistake in a flow that is never played stops nothing.
- Today's date is never read: the same files give the same page on any day.

Cards need nothing new: a step can already show, dim and badge a card that is not always there (`appear`, `ghost`, `badges`), also one that comes back. Missing in our format are two things, and both are useful in any spec:

- `hidden: [steps]` on a link or a boundary: the steps in which it is not shown, as `ghost` lists those in which it is dimmed. Today a wire can start late but never end while both its cards stay.
- The badge `gone`.

**Cost.** About ten lines in the ten engine files, which have 61 lines left under their limit. The code and the badge list are in every page, so all 45 examples are built again. Their pictures must stay the same; only the page files change.

## Limits

- A card has one text and one place on the page. Its latest name, type and description are shown from the first step, and a part that moved stands in its latest boundary; a warning names the parts whose name, type or boundary differs. A part that becomes a container leaves as a card without the badge GONE, since its boundary takes over.
- CHANGED is about what the picture shows. A change to interfaces, controls or details gets no badge, so `calm diff` reports more. None of these texts reaches the page, as today.
- A wire has no badge. A new wire between two old parts only fades in.
- The flows of the versions are not played. For those, build the architecture of one version.
- Every part is drawn. The rule that leaves out unused parts in a large architecture is about flows, and does not apply here.

## Tried

A throwaway copy of the code, outside this repository, turned eight timelines into pages: the one of the CALM project, its small test file, four cut from official architectures, one with awkward cases (a rename, a wire that changes ends, a part that returns, a part that becomes a container) and one of 29 cards.

- All eight built. The CALM project's own has 13 cards and is an 80 KB page; the one of 29 cards is 91 KB, and small to read.
- In the browser 28 of 29 steps showed exactly the parts of their version. The other had a boundary that left and came back, for which the trial had only a last step. `hidden` as a list covers it.
- `verify`, `export` and `gif` were tried on two of them after the approval, and pass.
- That count looked at solid cards and wires only. The test of the real feature also counts the dimmed ones.

The finished feature was checked again: all 29 steps of the same eight timelines in the browser, and every step of 235 random timelines in the exported pictures. All of them show the parts, wires and boundaries of their version. Five more random ones were refused: three had no wire at all, two were too wide for the screen.

## Refused, with a message

A timeline with fewer than two moments; a moment without `detailed-architecture`, or with a pattern in its place; a web address or a path outside the rules; a file that is missing or not a CALM architecture; two moments with one `unique-id`.

## Stages

1. **`hidden` and the badge `gone`** for any spec, with the schema, `validate`, `export` and the guide; the examples built again.
2. **The timeline file as input** for `validate`, `build`, `export`, `verify` and `diff`, with the guide, README, SKILL and changelog. Then a stop, to look at the result.
3. **A second file** over a timeline: titles, colours, and own titles and captions for the steps by moment. Built on 2026-12-26, after the look at stage 2.

Rules of stage 3:

- `calm` names the timeline, and `steps` is laid over its moments by their `unique-id`, as `nodes` is laid over the parts. It never leaves out or reorders a moment.
- A step takes only `moment`, `title` and `caption`. Whatever changes what a step shows is refused, so the contract above also holds with a second file. Checked on 126 timelines (8 real, 118 random): in each of the 452 steps the cards, wires, boundaries and badges are the same with a second file as without.
- A wire answers to the id of every relationship that draws it in any version. The ids given out per version are not used: after the merge they can name another wire.
- `closed` on a boundary is refused too: it folds cards away in a step, and with them what is new or gone. A reader can still fold a boundary.
- The moments' paths start at the timeline's folder, also when the second file lies elsewhere.

Left out: two chosen moments side by side, flows inside a timeline, and a new example.
