# Spec schema (arch-storyboard/1)

The spec is **data only**. It contains no x/y, no viewBox and no drawn routes. It is JSON; the packaged validator is a small hand-written validator that reports `Invalid spec at $.path: problem. Fix: …`.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `version` | yes | must be `1` |
| `title` | yes | page title |
| `theme` | no | `{bg, panel, card, ink, muted}` hex colours for the dark theme |
| `lightTheme` | no | the same keys for the light theme |
| `pacing` | no | `{speed, minHop, dwell, tail}`; defaults 330 px/s, 0.34 s, 0.5 s, 1.2 s |
| `kinds` | no | node kind → `{color, icon, light?}`; `color` is for the dark theme and `light` overrides the derived light colour (also on `edgeKinds` and `traffic`); icon names come from `assets/icons.txt` |
| `edgeKinds` | yes in practice | edge kind → `{color, dash?, width?}`; `dash` is a CSS dash string |
| `traffic` | yes in practice | traffic kind → `{color, shape, filled, icon?, trail?}`; shape is `circle|square|diamond|triangle` |
| `legend` | no | list of traffic/edge kind keys, or `{kind, label}` objects |
| `groups` | no | group definitions (see below) |
| `badgeRules` | no | `[{from: step, kinds: [...], badge: '…'}]` applies badges from a step onward |
| `nodes` | yes | cards |
| `links` | yes | connections between node ports |
| `steps` | yes | storyboard |
| `checklist` | no | `[{label, step}]`; each item jumps to its step |

## Node

```json
{"id":"mobile","kind":"user","icon":"phone","title":"Mobile app","sub":["phone + tablet"],
 "size":[140,48],"layer":0,"order":1,"group":"users","ports":["E:out"],"from":1,
 "ghost":[2],"newAt":2,"badges":{"3":"unchanged"},"gap":30,"spread":false}
```

| Field | Meaning |
|---|---|
| `id` | unique string; used by journeys and chips |
| `kind` | key from `kinds`; supplies colour and default icon |
| `icon`, `title`, `sub` | icon name, one-line title, array of short single-line sub-lines |
| `size` | `[width, height]` **hint only** (still no position) |
| `layer` | non-negative integer: partitions/columns, left → right |
| `order` | model order within a layer; lower first |
| `group` | group id; omit for a plain node |
| `ports` | `["SIDE:name"]` where SIDE is `E|W|N|S`; names are referenced by links |
| `from` | first step in which the node exists (default 1) |
| `ghost` | steps where the node is shown ghosted |
| `newAt` | step where it gets a NEW badge |
| `badges` | `{stepNumber: "new|changed|unchanged|ghost"}` |
| `gap` | per-node `spacing.individual` hint in ELK |
| `spread` | ELK `DISTRIBUTED` port alignment on a tall box |

Text rules enforced at build: title is 13 px, sub-lines 12 px, each must fit the card width minus padding and icon; total line height must fit `size[1]`. Shorten text or widen the card; never lower the font size.

## Group

```json
{"id":"agentlayer","title":"Agent layer","icon":"robot","from":2,"spanLayers":true}
```

- `spanLayers: true` — ELK cannot keep a compound in several partitions, so the build computes the box from member cards with padding. Do **not** add `layer`.
- Otherwise give `layer`; ELK creates the compound box.
- `from` is the first visible step.

## Link

```json
{"id":"a_g","from":"agent.out_gw","to":"gw.in_agent","kind":"agent","from_step":3,"ghost":[2]}
```

`from`/`to` are `nodeId.portName` (the side prefix is optional in the name). `kind` must exist in `edgeKinds`. `from_step`/`ghost` control connector visibility.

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

- `journeys[].route` is an ordered list of **node ids**; the build resolves consecutive pairs to links and bakes `[linkId, direction]` hops. Every consecutive pair must have a link.
- `kind` is the outbound traffic key; `reply` is the return traffic key when `roundTrip` is true. `via`/`replyVia` map an **edge kind** to a traffic key per hop (this is how proxy/hub traffic differs from front-door traffic). All keys must exist.
- `at` is seconds, or `"journeyId.start|turn|end"`; `offset` shifts it (may be negative). Referenced journey ids must be in the same step.
- `fizzle: true` stops packets at 72 % of the last edge — useful for “no consumer yet”.
- `chips[].node` is a node id; `tone` is `def|ok|warn|idle`; `dur` is seconds. Chips with overlapping times stack downward; the build reserves that space.
- `badges` on a step override node badges for that step. `appear`/`ghost` are extra per-step node lists.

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

Complete specs with their built pages and step screenshots are in the repository's `examples/` folder (https://github.com/bassemZohdy/arch-storyboard/tree/main/examples). Start from `01-monolith-to-services`: 8 nodes, 7 links, 4 steps, no groups. `02-batch-to-streaming` adds one-way traffic and a retired path.

## Authoring defaults (not enforced, but use these to avoid guessing)
- **Flow**: put end-user/channel nodes in layer 0, the front door in layer 1, shared services in the middle, providers in the last layer. Additional layers are fine when a cycle needs them.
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
