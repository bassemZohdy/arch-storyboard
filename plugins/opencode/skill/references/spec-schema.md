# Spec schema (arch-storyboard/1)

The spec is **data only**. It contains no x/y, no viewBox and no drawn routes. It is JSON; `scripts/validate.mjs` is a small hand-written validator that reports `Invalid spec at $.path: problem. Fix: …`. It checks the shape of every field first (a list where a list belongs, a number where a number belongs), so a malformed spec gets a path and a fix and never a stack trace.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `version` | yes | must be `1` |
| `calm` | no | path of a CALM file, from the folder of this spec, with `/` between folders. The CALM file then gives the cards, boundaries, links and stories, and this spec only what is laid over them; see `references/calm.md` |
| `parts` | no, only with `calm` | `"all"` or `"used"`: draw every part of the architecture, or only those its stories use. Left out: every part, but only the used ones with more than 24 cards or more than 8 unused ones |
| `title` | yes, not with `calm` | page title |
| `lang` | no | language tag of the text, such as `"en"`, `"en-GB"` or `"ar"`; written to the page's `<html lang>` and used by the voice feature. Default `"en"` |
| `features` | no | optional page features, a unique list from `"3d"` and `"voice"`; see "Optional page features" below |
| `diagram` | no | `"layered"` (default: architecture, flow, state machine), `"sequence"`, `"timeline"`, `"entity"`, `"class"`, `"swimlane"`, `"deployment"` or `"tree"` (also mind maps). `references/types.md` says when to use each; the sections below give their fields |
| `direction` | no | `"RIGHT"` (default) or `"DOWN"`; layers become rows in `DOWN` |
| `theme` | no | `{bg, panel, card, ink, muted}` hex colours for the dark theme |
| `lightTheme` | no | the same keys for the light theme |
| `pacing` | no | `{speed, minHop, dwell, tail}`; defaults 330 px/s, 0.34 s, 0.5 s, 1.2 s |
| `kinds` | no | node kind → `{color, icon, shape?, light?}`; `color` is for the dark theme and `light` overrides the derived light colour (also on `edgeKinds` and `traffic`); icon names come from `assets/icons.txt`. A kind name (here and in `edgeKinds`, `traffic`) uses only letters, digits, `-` and `_`; every colour is `#rrggbb` |
| `edgeKinds` | yes in practice | edge kind → `{color, dash?, width?, start?, end?}`; `dash` is a CSS dash string, `width` is above 0, `start`/`end` are link end markers (see below) |
| `traffic` | yes in practice | traffic kind → `{color, shape, filled, icon?, trail?}`; shape is `circle|square|diamond|triangle`; `trail` is above 0 |
| `legend` | no | list of traffic/edge kind keys, or `{kind, label}` objects; each must name a declared kind (at most 6) |
| `groups` | no | group definitions (see below) |
| `badgeRules` | no | `[{from: step, kinds: [...], badge: '…'}]` applies badges from a step onward |
| `nodes` | yes, not with `calm` | cards |
| `links` | yes, not with `calm` | connections between node ports |
| `steps` | yes, or `stories`; neither with `calm` when all its flows are to play | storyboard |
| `stories` | no | several stories on one diagram, in place of `steps`; see "Several stories" below |
| `checklist` | no | `[{label, step}]`; each item jumps to its step |

## Node

```json
{"id":"mobile","kind":"user","icon":"phone","title":"Mobile app","sub":["phone + tablet"],
 "size":[140,48],"layer":0,"order":1,"group":"users","ports":["E:out"],"from":1,
 "ghost":[2],"newAt":2,"badges":{"3":"unchanged"},"gap":30,"spread":false}
```

| Field | Meaning |
|---|---|
| `id` | unique non-empty string used by journeys and chips. In layered, tree, entity, class and deployment diagrams, reserve dots for ports |
| `kind` | key from `kinds`; supplies colour and default icon |
| `icon`, `title`, `sub` | icon name, one-line title, array of short single-line sub-lines |
| `shape` | `card` (default), `database`, `queue`, `device`, `document`, `cloud`, `decision` or `terminal`; overrides the kind's `shape`. Drawn inside the same `size` box. `cloud`, `decision` and `terminal` centre the text, show no icon and leave less width for text (72 %, 56 % and 86 %) |
| `size` | `[width, height]` **hint only** (still no position) |
| `layer` | non-negative integer: partitions/columns, left → right. In a layered diagram with `steps` or `stories` it may be left out: the build places the card (TASK-186.1). A layer you write is kept |
| `order` | model order within a layer; lower first |
| `group` | group id; omit for a plain node |
| `ports` | `["SIDE:name"]` where SIDE is `E|W|N|S`; names are referenced by links |
| `from` | first step in which the node exists (default 1) |
| `sections` | optional: `[{title?, lines: [...]}]`, blocks of short lines under the title with a rule above each (fields, methods). Leave `size` out and the box follows the text |
| `source` | optional: repository path (with optional `#L<n>`) or URL that backs the node; `validate --root DIR` warns when the path is gone, and skips a node with `from` above 1 (target state) |
| `about` | optional: one sentence on what the part does. The page shows it in the card's panel (click the card, or focus it and press Enter or Space); a non-empty string |
| `watch` | optional: what to be careful about with the part, shown under "Watch for" in the same panel; a non-empty string |
| `ghost` | steps where the node is shown ghosted |
| `newAt` | step where it gets a NEW badge |
| `badges` | `{stepNumber: "new|changed|unchanged|ghost|failed|gone"}` |
| `gap` | per-node `spacing.individual` hint in ELK |
| `spread` | ELK `DISTRIBUTED` port alignment on a tall box |

Text rules enforced at build: title is 13 px, sub-lines 12 px, each must fit the card width minus padding and icon; total line height must fit `size[1]`. Shorten text or widen the card; never lower the font size.

## Group

```json
{"id":"agentlayer","title":"Agent layer","icon":"robot","from":2,"spanLayers":true}
```

- `spanLayers: true` — ELK cannot keep a compound in several partitions, so the build computes the box from member cards with padding. Do **not** add `layer`.
- Otherwise give `layer`; ELK creates the compound box. In a layered diagram, give neither: the build sets `spanLayers` and places the boundary by its cards, as it does for stories (TASK-186.1).
- On the page a boundary folds: its title row is a button that hides the member cards, their badges and chips and the wires that run between them, and shrinks the box to the title (a nested group folds with its parent). A wire from a folded card to a card outside stays drawn and is redrawn to end on the folded title strip. Sequence phases have no cards and never fold. The fold is page-only state; the export and the verifier draw the expanded picture.
- `from` is the first visible step.
- `hidden: [steps]` lists the steps in which the box is not drawn at all. Its cards stay. A boundary that a step hides cannot be `closed` or `zoom`ed to in that step, and the check says so.
- `closed: [steps]` lists the steps in which the boundary is drawn as one solid box at its full size, with its icon, title and `sub` lines in the middle. Its cards, their badges and chips, its inner boundaries and the wires between them are hidden, and a wire to the outside ends at the edge of the box. The layout is always the one with everything open. It is part of the story, so the exports draw it too. On the page the box is a button: it opens and zooms in, its title row closes it again, and the next step returns to the spec.
- `sub: ["[Software system]", ...]` gives the lines under the title of a closed box. They show only while it is closed.
- Spacing inside a box ELK lays out (no `spanLayers`): `gapNode` is the space between rows (default 42), `gapLayer` the space between columns (default 36) and `padBottom` the space under the last card (default 28). `gapLayer` matters only when the box holds more than one column, as in a deployment diagram: raise it when a link label or chip needs room, lower it when the picture is too wide.
- `titleTop: true` puts the title at the top of such a box instead of the bottom. Deployment boundaries and `spanLayers` groups have it at the top already.

### Large diagrams and evidence discipline

- A diagram may exceed the density warnings (24 nodes, 40 links on the layered types; less on others — the `Warning at $.nodes` / `$.links` lines name the exact budget) only when it still passes the build checks; prefer splitting it into two diagrams or grouping components into boundaries. A picture that does not fit 1280×720 at readable size opens at natural size with two-axis scrolling and the Fit overview button; past about two screens (baked `scale` under 0.6) the build fails and asks you to split.
- Every node and link must trace to the confirmed inventory; an undocumented detail is either omitted or explicitly marked undefined (chip/caption wording). Layout crossings the build reports go to the user, never hidden.

## Link

```json
{"id":"a_g","from":"agent.out_gw","to":"gw.in_agent","kind":"agent","from_step":3,"ghost":[2]}
```

`from`/`to` are `nodeId.portName` (use `api.in` or `api.W:in` for a port declared as `W:in`. Each port name must be unique on its node); a node that lists no ports also accepts the plain node id. `kind` must exist in `edgeKinds`. `from_step`/`ghost` control connector visibility. `source` (optional) works as on a node, and is skipped when `from_step` is above 1. `label` (optional, short) is drawn on the link: "yes"/"no" on a decision, an event on a transition, a message name.

`hidden: [steps]` lists the steps in which the link is not drawn at all (TASK-197). It wins over `ghost` and `from_step`: a hidden link is neither drawn nor dimmed in those steps, and no journey may travel it there. Use it when a wire ends; `ghost` only dims it.

Ports are optional on a layered spec. When no node lists a port, the build draws **bundled wires**: the links leaving one card (or arriving at one) share a trunk that splits near the ends, so a fan-out or fan-in reads as one wire instead of several parallel ones. Hand-author ports for a precise attachment side or order; a spec with any port keeps one port per link end instead, and links that cross at a card are untangled by swapping those ports (the same applies once every link names a port).

Two links running the same direction between one pair of nodes warn as **overwired** (advice only, never a failure; sequence messages between the same two participants are normal): the pair reads as one wire drawn twice. Keep one link, or route the second hop through another node; when both must stay, journeys name them with `links`.

## Sequence diagram (`"diagram": "sequence"`)

```json
{"nodes":[{"id":"shop","kind":"svc","title":"Web shop","sub":[],"size":[140,40],"order":1},
          {"id":"orders","kind":"svc","title":"Order service","sub":[],"size":[140,40],"order":2}],
 "links":[{"id":"m1","from":"shop","to":"orders","kind":"call","label":"create order","activate":"orders"},
          {"id":"m2","from":"orders","to":"shop","kind":"reply","label":"confirmed","from_step":2}],
 "frames":[{"id":"retry","kind":"alt","label":"low risk","messages":["m2"],"from_step":2}],
 "steps":[{"title":"…","caption":"…","journeys":[{"id":"a","kind":"request","at":0.4,"links":["m1"]}]}]}
```

- Nodes are participants, placed left to right by `order`; they need no `layer` or `ports`. Each gets a lifeline.
- Links are messages, drawn top to bottom in array order; `from`/`to` are participant ids. A link from a participant to itself is a self-message. The same pair may appear many times.
- A message that arrives in a later step uses `from_step`; add `ghost` to show it dimmed before that, so the rows do not look empty.
- `frames` (optional): `[{id, kind, label?, messages: [linkId, ...], from_step?}]` draws a dashed rounded box around the listed messages with a tab holding the kind and label. `kind` is `alt`, `loop` or `opt`; the listed messages may sit anywhere between the participants (nested calls). The box runs from the first to the last listed message in link order, so list every message between them (a branch of an `alt` included) or `validate` warns that the frame covers messages it does not list. Frames may nest: list the inner frame's messages in the outer one too, and the inner box is drawn 6 px inside. The frame shows from its `from_step`, or from the earliest `from_step` among its messages when omitted.
- `links[].activate` (optional): a participant id, or an array of ids, draws a slim activation bar under each of them, from the message's row to the last row where that participant sends or receives. A bar shows from the activating message's `from_step`, so it reveals with the call.
- Journeys use `links`, one message each, chained with `at: "previous.end"`. There is no `roundTrip`: a reply is its own message.
- Not drawn: notes. Height budget at 1280×720 (stage 588 px): header row (about 74 px), 36 px per message (52 for a self-message), 22 px per frame, 34 px per phase, 25 px margin. 11 messages with two frames and one phase are 587 px and fit; a second phase makes 621 px. `validate` warns with the estimate when it is over 588 (there is no message count limit: 12 plain messages under a 40 px header are 561 px and fit, a 13th makes 597 px); the page then opens at natural size and scrolls, and past about two screens the build fails.

## Step, journey and chip

```json
{
  "title":"Add the agent runtime",
  "caption":"The agent calls existing proxies as tools.",
  "appear":[], "ghost":[], "badges":{"gw":"changed"},
  "journeys":[{"id":"a","kind":"agent-request","reply":"agent-response","roundTrip":true,
    "at":"w.end","offset":0.2,"route":["agent","gw","p_permit","hub","e_permit"],
    "via":{"proxy":"proxy","hub":"hub"},"replyVia":{"proxy":"response"}}],
  "chips":[{"node":"e_permit","text":"tool call","at":"a.turn","dur":1.4,"tone":"ok"}]
}
```

- `journeys[].links` is the alternative to `route`: an ordered list of **link ids**, each travelled in its own direction. Use it when two links join the same pair of nodes (a transition and its way back) and always in a sequence diagram.
- `journeys[].route` is an ordered list of **node ids**; the build resolves consecutive pairs to links and bakes `[linkId, direction]` hops. Every pair must have a visible link in that step. The resolver prefers the direction of travel and can traverse a reverse link when needed. If several visible links match in that direction, the first wins and validation warns. Use `links` to make the choice explicit.
- Both forms require the link and both endpoints to be present. A dimmed link or node counts as present. Step-level `appear` and `ghost` affect nodes only. A hidden link needs its own `from_step` or `ghost` adjustment.
- `kind` is the outbound traffic key; `reply` is the return traffic key when `roundTrip` is true. `via`/`replyVia` map an **edge kind** to a traffic key per hop (this is how proxy/hub traffic differs from front-door traffic). All keys must exist.
- `at` is seconds, or `"journeyId.start|turn|end"`; `offset` shifts it (may be negative). A journey may reference only an earlier journey in the same step. Chips can reference any journey in their step.
- `fizzle: true` stops packets at 72 % of the last edge — useful for “no consumer yet”.
- `chips[].node` is a node id; `tone` is `def|ok|warn|idle`; `dur` is seconds. Chips with overlapping times stack downward; the build reserves that space.
- `badges` on a step override node badges for that step. `"failed"` (a red badge and outline) stays on the card in the steps that follow, until the end of the story or until a step gives the card another badge.
- `"gone"` (a GONE badge on a dashed red outline, the card dimmed) marks a card that is removed. Put the card in the step's `ghost` list as well. To take the card off after that step, give it a `from` past the last step and list it in `appear` of every step that has it: a card shows only in the steps that name it then.
- `appear` and `ghost` list **node ids** shown, or shown dimmed, at this step only: for that step they override the node's own `from`/`ghost` (a node in `appear` is fully shown even if `from` is later; a node in `ghost` is dimmed to 42 % opacity even if it is already on). At every other step the node's own rules resume. A step-level `ghost` node is dimmed and dashed but carries **no NOT YET badge** — use node-level `ghost` when the badge is wanted. Connected links follow the endpoints: a link is on only when both endpoints are shown, and ghost when any endpoint is dimmed.

## Optional page features

`"features"` adds a feature to the page only when the spec lists it, so every other page is unchanged.

- `"voice"`: a Voice button that speaks each step's title and caption with a local voice of the page's `lang`. Off on every load. The button is hidden when the browser has no local voice in that language. See `references/visual-language.md`.
- `"3d"`: adds a 3D view button (layered and deployment diagrams). The picture turns about 28 degrees (a left-to-right diagram rises to the right) and tilts about 42, its cards stand up as slabs and the boundary titles stay clear of them. Off on load; `?view=3d` opens it on; key `3` switches. Only those two diagram types accept it; another type is a validation error.

`build <spec.json> <out-dir> --features 3d,voice` adds the names for one build without changing the spec file. The page size limit is 100 KB, 150 KB with `stories` and 250 KB with `"3d"`; a larger page builds with a warning.

## Several stories

`stories` takes the place of `steps` when one system is best explained by more than one request. Layered and deployment diagrams only.

```json
"groups": [{"id":"shop","title":"The shop"}],
"stories": [
  {"id":"an-order","title":"An order","group":"A customer buys","about":"The normal way","steps":[
    {"title":"The order comes in","caption":"…","journeys":[{"id":"a","kind":"request","at":0.4,"route":["customer","api","orders"]}]}]},
  {"id":"provider-down","title":"The provider is down","group":"Something goes wrong","steps":[
    {"title":"No answer","caption":"…","badges":{"provider":"failed"},
     "journeys":[{"id":"a","kind":"error","fizzle":true,"at":0.4,"route":["orders","payments","provider"]}]}]}]
```

- At least two stories. `id` uses letters, digits and hyphens: it is the `?story=` in the page's address and the folder name in an export. `group` is a heading in the menu; stories of one group stand together. `about` is one line on the story.
- A step is written as usual. `focus` is on by default.
- **Leave out `layer` and `order`**: the build places the cards. What a link leads to stands below (or right of) where it comes from, so write a link in the direction of the call; an answer travels the same link back. A boundary gets rows of its own and needs only `id` and `title`. A `layer` you write is kept.
- Fields that count the steps of the whole diagram have no meaning here and are refused: `from` (other than 1), `newAt`, `ghost` and `badges` on a card, `from_step` on a link, `closed` on a boundary, `badgeRules`, `checklist`. A system that changes over time is a diagram with `steps`.
- Links decide how many stories fit, steps cost little. Stories that share their links fit well: ten stories with 29 cards and 49 links did. When the picture is too large, the build names the story to drop or split. `validate` warns above 8 stories, above 12 steps in one story, and about cards and links no story uses.
- `export` writes one folder per story; `--story ID` picks one, also with `--profile document` and for `gif.py`.

See `examples/44-shop-stories`, or start with `init stories spec.json`.

## Minimal valid example

```json
{"version":1,"title":"Minimal story",
 "kinds":{"client":{"color":"#38bdf8"},"api":{"color":"#a5b4fc"}},
 "edgeKinds":{"front":{"color":"#64748b","width":2}},
 "traffic":{"request":{"color":"#38bdf8","shape":"circle","filled":true},
            "response":{"color":"#4ade80","shape":"circle","filled":false}},
 "nodes":[
  {"id":"app","kind":"client","title":"App","sub":["client"],"size":[120,44],"layer":0,"ports":["E:out"],"from":1},
  {"id":"api","kind":"api","title":"API","sub":["service"],"size":[120,44],"layer":1,"ports":["W:in"],"from":1}],
 "links":[{"id":"l","from":"app.out","to":"api.in","kind":"front"}],
 "steps":[{"title":"Call","caption":"App calls the API.","journeys":[
   {"id":"j","kind":"request","reply":"response","roundTrip":true,"at":0.3,"route":["app","api"]}]}]}
```

## Worked examples

Complete specs with their built pages and step screenshots are in the repository's `examples/` folder. Start from `01-monolith-to-services`: 8 nodes, 7 links, 4 steps, no groups. `02-batch-to-streaming` adds one-way traffic and a retired path. `05-refund-process-flow` is a process flow with decisions and labelled links, `06-order-state-machine` a top-to-bottom state machine, `07-checkout-sequence` a sequence diagram.

## Authoring defaults (not enforced, but use these to avoid guessing)
- **Flow**: put end-user/channel nodes in layer 0, the front door in layer 1, shared services in the middle, providers in the last layer. Additional layers are fine when a cycle needs them. Or leave `layer` out of every card and boundary: the build places them from the journeys of the steps, the same as with stories (TASK-186.1).
- **Reverse traffic**: do **not** add a reverse link. A journey's reply or `roundTrip` travels the same links backwards; links are drawn once in the caller's direction.
- **Step introduction**: nodes that exist from the start use `from:1`. A node added at step N uses `from:N` plus `newAt:N`; before that it may be `ghost:[N-1]`. Hide its link with `from_step:N`.
- **Badge precedence**: `newAt` → ghost → step-level `badges` → node-level `badges` → `badgeRules`. Use `badgeRules` for "everything of this kind stays UNCHANGED from step N"; use step badges for one-off CHANGED.
- **Traffic taxonomy**: start with `request`, `response`, and one kind per genuinely different actor/protocol (e.g. `agent-request`, `agent-response`, `proxy`, `hub`, `trace`). Request/response must differ by fill or shape; all others are free choices.
- **Pacing**: default speed 330 px/s is a starting point. If the loop is under 45 s, lower `speed` or increase journey offsets/dwell; if over 90 s, raise `speed` or remove redundant journeys. Recompute with `verify.py`, not by hand.
- **Sizes and gaps**: cards 120–180 px wide and 42–64 px tall; one short sub-line per 15 px of height. `gap:30–50` clears neighbours for chips/badges; group `gapNode` (default 42) controls row pitch and `padBottom` (default 28) leaves room for the group title.
- **Timing**: make a journey's `at` refer to an earlier journey's `.start/.turn/.end` with a small `offset` (0.1–1.5 s) rather than hand-computing absolute seconds. Chip durations of 1.2–2.2 s read well.
- **Checklist**: one item per story addition, not per step; wording can mirror step titles. `groups` are optional; omit them for small graphs.
- **Delivery**: the built file is `OUT/index.html`; copy it to whatever path the caller asks for. Keep `spec.json` beside it.

## Failure examples
- `$.nodes[3].sub[0]: needs 129 px but 110 px fit. Fix: shorten the line or widen the node`
- `$.steps[1].journeys[0].route[2]: no link between a and b. Fix: add the link or fix the route order`
- `$.traffic: request and response must differ by shape or fill, not colour alone. Fix: set response.filled=false`

Build-stage failures (not validator failures) name the geometry or readability problem and tell you which hint to change; see `references/layout-hints.md` and `references/quality-gates.md`.

## Editor support
`assets/spec.schema.json` is a JSON Schema for the fields above; point an editor at it (`"$schema"` in the spec, or the editor's schema mapping) for completion. The validator stays the authority on values and text fit.

## Timeline diagrams (Gantt-style)
Set `"diagram": "timeline"`. A node is a task bar: `start` and `end` in your own time units (weeks, say), and `row` (0 is the first line under the axis). Its width is `(end - start) * unit` (`unit` is optional, default 44 px per time unit) and its height is fixed, so the title must fit the bar. Two tasks in one row may not overlap. The axis is drawn for you, one cell per unit; `axis.labels` (optional) names the cells, such as `["W1", "W2"]`. A link is a dependency: `from` and `to` are task ids, the target may not start before the source ends, and a link has no label. Steps, badges, `from`, `ghost`, `newAt`, chips and journeys (by `links`) work as in the other diagrams. See `examples/10-project-timeline`.

## Entity-relationship and class diagrams
Entity-relationship diagrams have their own type, `"diagram": "entity"` (next section). Class diagrams have their own type, `"diagram": "class"`. Prefer those two types: they draw the field and method blocks and the crow's-foot and UML link ends for you. A plain layered spec can still sketch one: list fields or methods as the node's `sub` lines (`id PK`, `charge()`), put the cardinality or relation on the link `label` (`1 : N`, `implements`), and give the `edgeKinds` entry a dash and the link end markers below. Keep to about 150 px wide nodes and five lines each, so a six-entity model fits 1280 px.

## Link end markers
An `edgeKinds` entry may set `end` (default `arrow`) and `start` (default `none`) to one of: `arrow`, `arrow-open`, `triangle` (inheritance), `diamond` (aggregation), `diamond-filled` (composition), `one`, `many`, `zero-one`, `zero-many` (crow's foot), `none`. The legend line for a kind shows its markers when it sets either. The marker belongs to the kind, so one kind per relationship type (`inherits`, `one-to-many`) keeps a spec readable.

## Entity diagrams
Set `"diagram": "entity"`. A node is an entity: `title` and `fields: [{name, type?, key?}]` with `key` one of `PK`, `FK`, `UK`; the fields are drawn as a block under the title, and `size` may be left out (the box follows the text; give one and every line must fit). `layer` is optional: an entity goes one column right of the entities that point at it. A link is a relationship from the "one" side to the "many" side: `from` and `to` are entity ids, `card` is `<from>:<to>` using `1`, `0..1`, `N` or `0..N` (such as `1:N`), and optional `fk` names the field of the `to` entity that holds the key. The `card` chooses the crow's-foot marker at each end, so `kind` is optional (default `rel`, set its colour in `edgeKinds.rel`). Steps, `from`, `ghost`, `newAt`, badges and journeys (by `route`) work as elsewhere. See `examples/11-shop-data-model`.

## Class diagrams
Set `"diagram": "class"`. A node is a class: `title`, optional `stereotype` (`interface`, `abstract` or `enum`, shown as «stereotype»), `attributes: [lines]` and `methods: [lines]`, drawn as two blocks under the title; write each line as you want it read (`- total: money`, `+ pay(p: Payment): void`). `size` may be left out. The picture runs top to bottom (`direction` defaults to `DOWN`) and a class goes one row below what it extends or implements. A link has `from`, `to` and `rel`: `inherits` and `implements` (from the child to the parent, hollow triangle at the parent, dashed for `implements`), `association` (open arrow at `to`), `aggregation` and `composition` (hollow or filled diamond at `from`, the whole), `dependency` (dashed open arrow). `implements` toward something that is not an `interface` warns. `kind` is optional (default `rel`; set its colour in `edgeKinds.rel`). See `examples/12-payment-classes`.

## Swimlane diagrams
Set `"diagram": "swimlane"`. List `lanes: [{id, title, icon?}]` (two or more, drawn top to bottom as full-width bands) and give every step a `lane` and optionally a `row` (default 0; use 1 to stack a second step in the same lane and column). Columns come from the links, left to right; a link between lanes is a vertical hop in the gap before its target, and a link back to an earlier column runs under the cards. A rework loop (a link that closes a cycle) does not add columns, and its label slides along the link until it is clear of other links. `row` only stacks steps: a lane is as tall as its highest row, so use row 1 for a branch and never as progress (`validate` warns when a row has no step above it in the lane). Two steps may not share lane, column and row. Optional `gap` sets the pixels between columns (default 64, minimum 30); with 7 columns use `size: [120, 44]` and `gap: 44` to stay readable at 1280 px. See `examples/13-support-handoff`.

## Deployment diagrams
Set `"diagram": "deployment"`. Declare `groups` and give a nested one a `parent` (another group id): `eu` > `eu_cluster` > ... at most three levels, a parent loop or deeper nesting fails with its path. Put each component in its innermost group with `group`; a parent group holds only child groups and components. Group titles sit at the top of their box and outer groups are drawn first. Layers come from the links and no `layer` is needed. A link that joins two regions stretches the picture to the side: keep nodes about 112 px wide and the view to two regions. See `examples/14-deployment-regions`.

## Sequence phases
In a `"diagram": "sequence"` spec, `phases: [{id, title, messages: [link ids], from_step?}]` draws a labelled band across all lifelines behind consecutive messages ("Save the order", "Send the receipt"). A message belongs to at most one phase and a phase lists consecutive messages in order. A band appears at `from_step` (default: the earliest `from_step` of its messages). Each phase adds about 34 px of height, so keep to two or three phases. See `examples/09-retry-sequence`.

## Tree diagrams
Set `"diagram": "tree"`. Every node but the root names its `parent`; no `links` are needed (they are derived, kind `branch`, and may be omitted). Exactly one root; a parent cycle fails with its path (`a > b > a`). Levels read left to right, and a topic appears at step depth + 1 unless it sets `from` (so give `steps` that match the levels, or set `from` yourself). Journeys follow parent-child links. About 16 topics of 130 x 34 px fit 1280 x 720 at 12 px. See `examples/15-product-areas`.

## Mind maps
In a `"diagram": "tree"` spec, `"side": "both"` puts the first-level branches alternately right and left of the root (a first-level node may set `"side": "left"` or `"right"`; its descendants follow it). Each half is laid out as a normal tree and the left half is mirrored, so the picture is about half as tall. See `examples/16-mind-map`.

## Checkpoints, focus and nested boundaries

- `steps[].checkpoints`: up to 6 `{label, at, offset?, optional?}`. `at` is a time in seconds or `journeyId.start|turn|end`. They render as buttons under the scrubber; a click seeks there. `?step=N&cp=M` in the page URL opens step N at its Mth checkpoint (both count from 1); add `&paused` to hold it there. `optional: true` marks a branch that happens only sometimes (dashed button).
- `journeys[].optional: true`: drawn dashed with a fainter packet (a parallel or conditional branch).
- `steps[].zoom: "group id"`: the camera moves to that boundary in the first 0.9 s of the step, at most twice the size of the whole picture; a step without it shows the whole picture. The boundary must have appeared and may not sit inside a closed one. Start the step's first journey at `1` or later. At natural size the page scrolls to the boundary instead, and the SVG and PNG exports always show the whole picture.
- `steps[].focus: true`: cards and wires the step's journeys do not touch are dimmed, not hidden.
- A `spanLayers` group may be the `parent` of other groups (spanning or not). Its box wraps the child boxes and never an outside card.
