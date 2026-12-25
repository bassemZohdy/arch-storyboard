# TASK-186: a CALM file as the source of a diagram

Plan, approved and built 2026-12-25; the decisions are at the end. How to use it is in `references/calm.md`. [CALM](https://calm.finos.org/) is an open JSON format of FINOS for describing an architecture (Apache-2.0, schema 1.4). The idea: arch-storyboard takes the architecture from a CALM file, and only the presentation from a file of its own.

## Answers

| Question | Answer | Why |
|---|---|---|
| Does today's spec stay, or does CALM become the only input? | Today's spec stays. CALM becomes a second source, for architecture diagrams. | 24 of our 44 examples are process flows, state machines, or entity, class, tree, timeline and swimlane diagrams. CALM has no way to write those. |
| Is a CALM file enough on its own? | Yes, when it holds a flow. | That is 6 of the 17 architectures tried, all from the CALM project's own repository. The layout works for all 17, but the other 11 have no flow, so they need steps in the second file. |
| What is the second file? | Today's spec with one new field, `calm`, that names the CALM file. | One format, one validator, one set of docs. It adds what CALM has no place for. |
| Do our extra rules go into the CALM file as metadata? | No. | CALM accepts anything in `metadata` and checks none of it. The rules it enforces live in its standards and patterns. |
| Does one tool then validate and draw? | For everything that is drawn, yes. For the rest of CALM, no. | See "Checks". |

## What was tried

A throwaway converter outside this repository turned the 17 files into specs, and today's code built them. No rows, colours or texts were added by hand. The 11 files without a flow got one empty stand-in step, only to see whether their layout works.

| | Result |
|---|---|
| Layout and build | 17 of 17, about 3 seconds for all, after the converter learned to widen cards for long type names and to draw parallel relationships once |
| Page size | 72 to 94 KB |
| Size of the picture | 9 fit one screen at full text size; 8 are larger than the screen and scroll |
| Crossing wires | none in 16 pictures, one in the other |

The placement built for several stories (TASK-182) is what makes this possible: a CALM file says nothing about rows or columns.

What the files hold decides the rest of the design:

- 191 parts, 237 relationships, 21 flows with 102 transitions. The largest file has 20 parts, the longest flow 11 transitions.
- **11 of the 17 files have no flow**, 2 have one, 4 have between two and eight.
- The references are clean: no transition points at something missing, and no part sits in two containers.

## From CALM to a diagram

| CALM | Diagram |
|---|---|
| `nodes`: `name`, `node-type`, `description` | A card: its title, the line under it, the text of its panel. The type sets colour and icon; a type we do not know, such as `ai:agent`, gets a neutral look. |
| `composed-of`, `deployed-in` | A boundary around the parts. A container that has wires of its own also gets a card inside its boundary (1 of 16). |
| `connects`, `interacts` | A wire, or one per part when an `interacts` names several. All relationships between the same two parts become one wire, with an arrowhead at both ends when they point both ways. |
| `flows` | A story each, or the steps of the diagram when there is only one. |
| `transitions` | A step each, in the order of `sequence-number`; equal numbers share a step. The description is the caption, the two names are the title ("Shop API → Orders"). An answer right after its request joins that step: 102 transitions become 89 steps. A move against the direction of its relationship is drawn as an answer. |
| `interfaces`, `controls`, `metadata` | Not in the page, see "Safety". |

The definitions we would read are the same in all five published versions, 1.0 to 1.4, with one slip: the 1.0 schema does not enforce the required fields of a transition. Our own check has to.

A file without a flow has no story, and still pictures are out of scope. The build says so and names the two ways out: add a flow to the CALM file, or write steps in the second file.

## The second file

```json
{
  "version": 1,
  "calm": "shop.architecture.json",
  "title": "An online shop",
  "kinds": { "service": { "color": "#2dd4bf", "icon": "bolt" } },
  "nodes": [ { "id": "payments", "watch": "Waits for another company." } ],
  "stories": [
    { "id": "place-an-order", "title": "An order",
      "steps": [ { "transitions": [1], "title": "The order comes in" },
                 { "transitions": [2, 3], "title": "Is it in stock?" } ] },
    { "id": "provider-down", "title": "The card provider is down",
      "steps": [ { "title": "The payment fails", "caption": "...",
                   "badges": { "card-provider": "failed" }, "journeys": [ ... ] } ] }
  ]
}
```

- An entry with an id from the CALM file is laid over what CALM gives. The field written here wins, but only for presentation: title, texts, look, size and place. The ends of a wire, the boundary of a part and anything else that says what the architecture is are refused here, or the picture could contradict the CALM file.
- `stories` names the flows to play, in this order; without it, all of them play. An entry whose id is not a flow is a new story and brings its own `steps`. CALM cannot say that something fails or happens only sometimes, so those stories live here.
- In the story of a flow, a step may name `transitions` by their numbers in place of `journeys`. It takes their moves and descriptions, and may set its own `title`, `caption`, chips and badges. That solves the long titles made from two names. A flow whose entry has no `steps` keeps one step per transition.
- A second file may also have plain `steps`, for a CALM file without a flow. A second file that names one story ends as `steps` too.
- New parts and links go into the CALM file, never here.
- An id the CALM file does not have is an error that names the closest one, so the two files cannot drift apart unnoticed.

Tried on the CALM project's trading example: 1.6 KB of second file picks two of its seven flows, gives them better titles and adds a story in which one part is down.

Other places for the same content:

| Place | Verdict | Why |
|---|---|---|
| `metadata` in the CALM file | No | A better step title would become a change of the architecture, for everyone who uses that file. |
| A CALM decorator | Later, if someone asks | It is CALM's own way to attach data from outside, and its `data` could hold this same content. Today it would add a wrapper but no check: `calm validate` takes architectures, patterns and timelines. |

## Checks

- **We check what we draw**, with our usual messages: every id once, every wire and flow points at something that exists, every text fits. A flow that names a missing relationship is a hard error in CALM too.
- **The full rules of CALM stay with `calm validate`**, to be run before the build. Its command line is 5 MB and brings Mermaid and a browser driver. We have one dependency, and the plugin's open appeal says so.
- **Rules about the architecture**, such as "every part has an owner", belong in a CALM standard or pattern, where every CALM tool enforces them. **Rules about the picture** belong in the second file, which our validator checks already.

## Safety

- No network. `calm` names a local file; `$schema`, `detailed-architecture` and other addresses are never followed.
- A page is made to be shared, so interfaces, controls and metadata are not copied into it. 113 of the 191 parts list interfaces, and those can hold hosts, ports and user names.
- A CALM file is untrusted input, like a spec.

## What CALM's own tools draw

The command line writes documentation, as Markdown or a website, with Mermaid pictures: blocks, sequences, C4. CALM Hub and the VS Code extension show an interactive diagram; in the Hub a click on a transition highlights its relationship, and a presentation mode enlarges the text. Their docs name nothing that plays a flow as a story with captions, or that shows what happens when a part fails. arch-storyboard would add that, as one offline page, a GIF or slides. It would stand next to those tools, not replace them.

## Limits

- CALM allows three things that none of the 17 files does, so they rest on our own test files only: transitions with equal numbers (one step, all moves at once), a transition over an `interacts` with several parts (the same), and a part in two containers. Our boundaries form a tree, so such a part is drawn in the one it is `composed-of`, and a warning names the other.
- Only official examples were tried, and `calm validate` was not run, because that would have meant a download.

Left for later: flows kept in documents of their own (some official architectures without a flow have them beside), a CALM timeline (versions of an architecture) as a diagram that shows how a system changes, and writing a CALM file from a spec. (A flow as a sequence diagram was on this list and became [TASK-195](TASK-195-calm-sequence.md).)

## Rules

- **Ids.** A diagram id may hold letters, digits, `-` and `_`; any other character of a CALM id becomes `-` (a flow id also loses `_`, because it names files). The second file uses the ids of the diagram. Two ids that end up the same get a number.
- **Messages.** A problem in the CALM file names that file and the place in it: `Invalid CALM file shop.architecture.json at $.flows[0].transitions[2]: ... Fix: ...`. Everything checked later names a part by its id, `$.nodes["payments"].title`, because a position in the merged list means nothing to the author of either file.
- **Structure stays in CALM.** In a second file `nodes`, `links` and `groups` only touch entries that exist, and `group`, `from`, `to` and `parent` are refused there.
- **Sizes** follow the texts, after the second file is laid over.
- **Transitions** play in the order in which a step lists them, each after the one before. A number listed again later in the same step is refused, and a flow's transitions that no step of its story uses get a warning.
- **Large architectures.** With more than 24 cards, or more than 8 that no story uses, only the used parts are drawn, and a warning says how many are left out. `"parts": "all"` or `"parts": "used"` in the second file decides it by hand. Added while building, after a measurement: of 80 random CALM files with 25 to 50 parts, 77 were refused as too large with every part drawn, and none with the used ones. Parts that no story uses stand side by side in one row: up to 8 of them always fit, and the official files have at most 5.
- **The path in `calm`** starts at the folder of the second file. Addresses, absolute paths and paths with a backslash are refused: on Windows some of them would reach a network share.
- **`options`**, the fifth type of relationship, is not drawn; a warning says so. A move over a containment has no wire: its step keeps the caption and nothing moves.
- **Kinds.** The name of a kind is the `node-type` with the same rule as an id (`ai:agent` is `ai-agent`). Entries under `kinds` are laid over the built-in looks.
- **Warnings** about parts and wires that no story uses are left out: they belong to the architecture.
- A CALM pattern, timeline or flow document is recognised and refused by name, with a hint to pass the architecture.
- `fmt` refuses a CALM file, because it would rewrite someone else's document.

## Tasks

| Id | What |
|---|---|
| TASK-186.1 | Room first: the layout checks move from `build.mjs` into a module of their own, because the ten engine files stand at 1999 of 2000 lines. Then `layer` may be left out in every layered diagram, and a boundary needs only its id and title there. |
| TASK-186.2 | `scripts/calm.mjs`: `build`, `validate`, `export` and the others accept a CALM file. |
| TASK-186.3 | The field `calm`: a second file laid over the CALM file, resolved in `scripts/read-spec.mjs`. |
| TASK-186.4 | `references/calm.md`, an `init calm` template and an example with generic names. |

After TASK-186.2 a CALM file with a flow already becomes a diagram, so that is the point to look at the result.

## Decisions (2026-12-25)

- CALM comes beside today's spec, not in its place.
- A CALM file without a flow is refused with a clear message, unless a second file brings the steps. That turns away 11 of the 17 official files until someone writes steps for them; a still picture would add nothing to what CALM's own tools draw.
- Our extra rules go into the second file, not into CALM's `metadata`.

Sources, read 2026-12-25: the [CALM reference](https://calm.finos.org/reference/), the published schemas 1.0 to 1.4, and the examples in [finos/architecture-as-code](https://github.com/finos/architecture-as-code).
