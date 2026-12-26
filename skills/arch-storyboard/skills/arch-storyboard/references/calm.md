# CALM files as the source of a diagram

Read this when the user has an architecture in CALM, the Common Architecture Language Model of FINOS (<https://calm.finos.org/reference/>), or asks for one. A CALM file says what the architecture is. arch-storyboard plays its flows as stories.

## From a CALM file alone

`validate`, `build`, `export`, `verify` and `diff` take the CALM file where they take a spec (`fmt` does not: it would rewrite the file):

```bash
arch-storyboard validate shop.architecture.json
arch-storyboard build shop.architecture.json out/
```

| CALM | Diagram |
|---|---|
| node: `name`, `node-type`, `description` | card: title, line under it, text of its panel |
| `composed-of`, `deployed-in` | boundary around its parts |
| `connects`, `interacts` | wire; all relationships between two parts are one wire |
| flow | story; a single flow becomes the steps of the diagram |
| transition | step; the description is its caption, and an answer right after its request joins it |

The build places the cards. Nothing else is needed.

- **A file without a flow is refused.** It has nothing to play. List its flow files in a second file, add a flow to the CALM file, or write steps in a second file.
- Parts the flows do not use are drawn and dimmed. Wires that no flow uses are not drawn when there are several flows.
- With more than 24 cards, or more than 8 that no flow uses, only the used parts are drawn, and a warning says how many are left out.
- Schema versions 1.0 to 1.4 work. Patterns and flow files are refused by name when they are passed alone: pass the architecture. For a history of versions, pass the timeline file (see below).

## A timeline: how a system changes

A CALM timeline lists versions of one architecture, its moments, in order. Pass the timeline file itself, as the architecture:

```bash
arch-storyboard build calm.timeline.json out/
```

Each moment is one step. Every part of every moment is drawn in its place, so the eye finds what changed:

| In this moment | On the picture |
|---|---|
| A part that was not in the moment before | Appears, with the badge NEW (not in the first step) |
| A part whose name, type, description or boundary changed | Badge CHANGED |
| A part that is no longer there | Dimmed, with the badge GONE, in its step only |
| A wire or boundary that comes or goes | Fades in, or is not shown |

- A moment's `details.detailed-architecture` is the path of a complete CALM architecture, from the timeline's folder. A web address is refused. A moment that names only a pattern is refused, since a pattern is not an architecture.
- The step's title is the moment's name. Its caption is the description, after `Now, since 2026-11-10.`, `From 2025-09-30.`, `Planned.` or `Planned, from 2027-01-01.`, as `current-moment` and `valid-from` say. A date that does not exist is left out, with a warning. Without `current-moment` nothing is called now or planned.
- A timeline needs no flow and no second file. Its steps have no legend, and each keeps five seconds of tail after its last event.
- For your own titles, captions and colours, write a second file over the timeline (see below).
- It is not `"diagram": "timeline"`, which draws task bars on a time axis.

Limits:

- A card has one name, one type and one place on the page. The latest moment's name, type and description are shown in every step, and a part that moved stands in its latest boundary. Each kind of change gets one warning that names every part: those that were renamed, retyped or moved (a boundary that moved counts too).
- A boundary whose parts all stand in another boundary in the latest moment is not drawn. A warning says so.
- A changed interface, control or detail gets no badge. A wire has no badge, and a new wire between old parts only fades in.
- A wire drawn in two directions is drawn in its latest direction, with a warning.
- The flows of the moments are not played. To play a flow, build the architecture of one moment.
- Every part is drawn. A picture that is too large needs fewer moments.

## A second file for the presentation

Write one when the user wants shorter titles, a failure story, other colours or more than the CALM file says. It is a spec with `calm` in it, the path of the CALM file from its own folder, with `/` between folders:

```json
{
  "version": 1,
  "calm": "shop.architecture.json",
  "title": "An online shop",
  "kinds": { "queue": { "color": "#c084fc", "shape": "queue" } },
  "nodes": [ { "id": "payments", "watch": "Waits for another company." } ],
  "stories": [
    { "id": "place-an-order", "title": "An order", "steps": [
      { "transitions": [1, 2, 3], "title": "The order comes in" },
      { "transitions": [4, 5], "title": "The goods are kept",
        "chips": [ { "node": "stock", "text": "for 15 min", "at": "t4.end", "dur": 2 } ] },
      { "transitions": [6, 7, 8], "title": "The card is charged" },
      { "transitions": [9, 10], "title": "Written down, mail waiting" } ] },
    { "id": "provider-down", "title": "The card provider is down", "steps": [
      { "title": "No answer", "caption": "Payments waits and then stops.",
        "badges": { "card-provider": "failed" },
        "journeys": [ { "id": "ask", "kind": "request", "at": 0.3, "route": ["orders", "payments", "card-provider"], "fizzle": true } ] } ] }
  ]
}
```

Start from this one with `init calm my-shop.json`, which writes both files.

- **Structure stays in CALM.** `nodes`, `links` and `groups` here only touch entries the CALM file has, by their id, and never `group`, `ports`, `parent`, `from` or `to`. A new part or link belongs in the CALM file.
- **`stories`** names the flows to play, in this order. Without it all flows play. A story whose id is not a flow brings its own `steps`: CALM cannot say that something fails or happens only sometimes. One story alone is played as the steps of the diagram, without a menu, so its title is not shown.
- **`transitions`** in a step of a flow's story names moves by their `sequence-number`. The step takes their moves and descriptions; `title`, `caption`, chips and badges are yours. Their journeys are called `t1`, `t2` and so on, so a chip can start `"at": "t4.end"`. They play in the order written.
- **`steps`** in place of `stories` tells one story, for a CALM file without a flow. With exactly one flow they may name its `transitions` too.
- **`parts`**: `"all"` draws every part of a large architecture, `"used"` only those the stories use, also in a small one.
- **Kinds** have the name of the `node-type`; other characters than letters, digits, `-` and `_` become `-`, so `ai:agent` is `ai-agent`. The same holds for ids.
- Traffic is `request` and `answer`. Add kinds of your own under `traffic`.

### Over a timeline

`calm` may name a timeline too. The second file then gives the picture your own looks, and a moment its own title and caption:

```json
{
  "version": 1,
  "calm": "calm.timeline.json",
  "title": "How the shop grew",
  "kinds": { "service": { "color": "#22c55e" } },
  "nodes": [ { "id": "payments", "title": "Card payments" } ],
  "steps": [
    { "moment": "v2", "title": "Payments move out", "caption": "Cards are now charged by a service of their own." }
  ]
}
```

- **`steps`** changes the text of the moments it names, by their `unique-id`, and accepts only `moment`, `title` and `caption`. The other moments keep theirs. It cannot leave a moment out or change the order: that belongs in the timeline file.
- A caption you write replaces the whole caption, also its start, such as `Now, since 2026-11-10.`
- `title`, `kinds`, `edgeKinds`, `nodes`, `links`, `groups`, `pacing` and page settings such as `features` work as over an architecture. Name a wire by the id of any relationship that draws it, in any moment.
- **What comes, changes and goes stays in the CALM files.** Fields that show, hide or mark something in a step are refused here (`from`, `hidden`, `closed`, `ghost`, `badges` and the like), and so are `stories`, `flows`, `parts`, `traffic` and `"diagram": "sequence"`.

## Flows kept in files of their own

Some projects keep each flow in its own file, a document with `transitions` at the top. List them in the second file, by their path from its folder; nothing is copied:

```json
{
  "version": 1,
  "calm": "shop.architecture.json",
  "flows": ["place-an-order.flow.json", "refund.flow.json"]
}
```

- They play after the flows of the architecture, in this order, and work like any other flow: in `stories`, in `transitions` and as a sequence diagram.
- A flow file does not say which architecture it belongs to. The relationship ids in its transitions tell: an `unknown relationship` error often means that the flow was listed beside the wrong architecture.
- A flow that is also written inside the architecture is refused as a duplicate. Keep it in one place.

## One flow as a sequence diagram

When the question is who calls whom and in what order, set `diagram` in the second file. The parts of one flow stand side by side, and each transition is a message:

```json
{
  "version": 1,
  "calm": "shop.architecture.json",
  "diagram": "sequence",
  "stories": [ { "id": "place-an-order", "steps": [
    { "transitions": [1, 2, 3], "title": "The order comes in" },
    { "transitions": [4, 5], "title": "The goods are kept" } ] } ],
  "links": [ { "id": "t4", "label": "keep the goods" }, { "id": "t5", "label": "kept" } ]
}
```

- **One picture, one flow.** Name it as the only entry of `stories`; leave `stories` out when the CALM file has one flow. Without `steps` it plays the flow's own steps. For two flows build two pages.
- **`links`** here name messages, not wires: `t4` is transition 4, and a second message with the same number is `t4-2`. An answer is a message of its own, so `t4.end` is the moment the request has arrived.
- **Write short labels.** A description that is too long for its arrow is replaced by the number of the transition, and `validate` lists those messages. Two to four words are enough; the caption keeps the full text.
- Only messages that a step uses are drawn, so leave transitions out to shorten a long flow. `order` under `nodes` moves a participant.
- `frames`, `phases` and `activate` work as in any sequence diagram (`references/spec-schema.md`) and take the same ids.
- Boundaries are not drawn; `parts` and `groups` are refused, and so is an entry, chip or badge for a part that no message reaches.

## What to check with whom

- `calm validate` checks the rules of CALM, and rules of an organisation belong in a CALM standard or pattern. Suggest running it first; arch-storyboard does not replace it.
- `arch-storyboard validate` checks what is drawn. A problem in the CALM file is reported with that file's name and path; later messages name parts by their id, `$.nodes["payments"].title`.
- Nothing about hosts, ports, users, controls or metadata goes into the page. The names and descriptions do: read them before the page is shared.
