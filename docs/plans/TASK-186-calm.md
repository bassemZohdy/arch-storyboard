# TASK-186: a CALM file as the source of a diagram

Plan, proposed 2026-12-25. Nothing in it is decided or built; the decisions are at the end. [CALM](https://calm.finos.org/) is an open JSON format of FINOS for describing an architecture (Apache-2.0, schema 1.4). The idea: arch-storyboard takes the architecture from a CALM file, and only the presentation from a file of its own.

## Answers

| Question | Proposed answer | Why |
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
| `connects`, `interacts` | A wire. Several in one direction between the same two parts become one. |
| `flows` | A story each, or the steps of the diagram when there is only one. |
| `transitions` | A step each, in the order of `sequence-number`; equal numbers share a step. The description is the caption, the two names are the title ("Shop API → Orders"). An answer right after its request joins that step: 102 transitions become 89 steps. |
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
    { "id": "place-an-order", "title": "An order" },
    { "id": "provider-down", "title": "The card provider is down",
      "steps": [ { "title": "The payment fails", "caption": "...",
                   "badges": { "card-provider": "failed" }, "journeys": [ ... ] } ] }
  ]
}
```

- An entry with an id from the CALM file is laid over what CALM gives. The field written here wins, but only for presentation: title, texts, look, size and place. The ends of a wire, the boundary of a part and anything else that says what the architecture is are refused here, or the picture could contradict the CALM file.
- `stories` names the flows to play, in this order; without it, all of them play. An entry with `steps` of its own is a new story. CALM cannot say that something fails or happens only sometimes, so those stories live here.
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

## Not solved yet

- Step titles made from two names get long and are cut in a list of more than five steps. A story entry should be able to give a flow's steps their own titles. Not tried.
- A file with one flow needs cards placed by the build without `stories`. Today a layered spec with `steps` must give every card its `layer`.
- CALM allows three things that none of the 17 files does, so they are designed but not tried: transitions with equal numbers, a part in two containers (`composed-of` one and `deployed-in` another, while our boundaries form a tree), and a transition over an `interacts` with several parts.
- Only official examples were tried, and `calm validate` was not run, because that would have meant a download.

Left for later: a CALM timeline (versions of an architecture) as a diagram that shows how a system changes, a flow as a sequence diagram, and writing a CALM file from a spec.

## Proposed tasks, in this order

1. `layer` may be left out in every layered diagram, not only with stories. Useful without CALM too. Small.
2. `build` and `validate` accept a CALM file. A new `scripts/calm.mjs` turns it into the cards, boundaries, wires and stories of a spec. Medium.
3. The field `calm`, resolved in `scripts/read-spec.mjs`, the one place where `build`, `validate` and `diff` read a spec. Medium.
4. Docs, an `init calm` template and one example with generic names. Small.

After task 2 a CALM file with a flow already becomes a diagram, so that is the point to look at the result before the second file is built.

## Decisions needed

1. **Direction:** CALM beside today's spec, as proposed, or CALM as the only input?
2. **A CALM file without a flow:** refuse it with a clear message, as proposed, or draw a still picture? Refusing turns away 11 of the 17 official files until someone writes steps for them. A still picture would add nothing to what CALM's own tools draw, and it is out of our scope today.

Sources, read 2026-12-25: the [CALM reference](https://calm.finos.org/reference/), the published schemas 1.0 to 1.4, and the examples in [finos/architecture-as-code](https://github.com/finos/architecture-as-code).
