# Interview: settle the story before writing a spec

Use this at workflow step 1, before any JSON. A brief that says "show how X changes" leaves most of the story open, and every open point becomes a guess in the spec. Ask what the brief and the code do not already answer, in one message of at most five questions; where the user cannot say, propose a default, build with it and list it as a guess in your reply.

## Inventory before you write

- Before any JSON, inventory every component and every relationship from the material the user pointed at (code, docs, interviews): each node (id, title, kind) and each connection (from, to, what carries it). The spec may only contain items from that inventory.
- Use the sources the user confirmed, in the order they confirmed them. When two sources disagree about a component or connection, ask which wins; never merge both silently into one node or wire.
- Never silently combine components: two documented systems stay two nodes even when one wraps the other; show the wrapper as a group/boundary instead. Never invent a connection to make the layout work; a missing wire stays missing.
- Undocumented details are undefined: a sub-line, a flow direction, an owner that nothing documents is left out or marked as such (a chip or caption like "ownership undefined"), never guessed.

→ `nodes` (from the inventory), `links` (only inventory'd relationships), `groups` for wrappers (`spanLayers`), `chips[].text` for undefined marks.

## 0. Which diagram

- What is the story about: a system's parts (architecture), the steps of a procedure (process or activity flow), the states one thing moves through (state machine), who calls whom in what order (sequence), tasks over time (timeline), the data and its relationships (entity), classes and interfaces (class), a procedure split by who does each step (swimlane), where things run (deployment), or one topic broken into parts (tree or mind map)? `references/types.md` lists each type with the fields it needs and its starting template.
- One story or several? Several requests over the same parts (a normal one, a hard one, one at night, one that fails) are one diagram with `stories`: ask for their names, what each one shows, and what breaks. A system that changes from today to a target is one story with `steps`.
- One story, one diagram type. A story that needs two (the architecture and then the call order) is two specs.
- Does it read left to right (the default, and it fits more) or top to bottom (about four rows fit)?

→ `diagram` (omit it for architecture, flows and state machines; else `sequence`, `timeline`, `entity`, `class`, `swimlane`, `deployment` or `tree`), `direction`. Sections 1 to 6 apply to all types; section 7 says what changes for each.

## 1. Entities (nodes)

- Which parts does the story show? One short title each, and at most two short sub-lines (technology, role).
- Which kind is each part (user, front end, gateway, service, store, agent...)? Parts of one kind share a colour and an icon.
- Does a part have a common shape: a database, a queue, a device, a document, an external system (`cloud`)? Everything else is a card.
- Which belong together in a box (a team, a layer, a trust boundary)? That is a `group`; a group that crosses columns uses `spanLayers`.
- Which parts are new in the target? They get `from` and `newAt` at the step where they appear.

→ `nodes[].title`, `sub`, `kind`, `shape`, `group`, `from`, `newAt`; `kinds`; `groups`.

## 2. Current and target state

- What does the first step show: the current state, exactly as it is today?
- What does the last step show: the target state, once everything has landed?
- Between the two: what is added, what is changed, what stays as it is? A part the viewer should expect but that does not exist yet can be shown `ghost` one step before it appears.

→ `from`, `ghost`, `newAt`, `links[].from_step`.

## 3. Steps

- How many steps? Four to seven read well; each one should add one idea.
- For each step: a short `title`, and a `caption` of one or two sentences saying what the viewer should notice.
- What appears in the step, and which journey (the ordered route a request takes through the nodes) plays?
- Is the order of reveal the order of the argument (problem, then change, then result)?

→ `steps[].title`, `caption`, `journeys`, `checklist`.

## 4. Traffic kinds

- What moves between the parts: requests, responses, events, agent actions, files?
- Which of them are round trips, and which are fire-and-forget?
- Request and response must differ by shape or fill, not colour alone. How else do the kinds differ?
- Keep the legend to the kinds the viewer needs; the build refuses more than six entries.

→ `traffic` (colour, shape, filled, icon), `edgeKinds`, `legend`.

## 5. Badges

- Which parts carry NEW, CHANGED, UNCHANGED or NOT YET, and from which step?
- Is a badge a rule ("every gateway is CHANGED from step 3") or a single part? A rule is a `badgeRules` entry; a single part is `badges`.

→ `badgeRules`, `nodes[].badges`, `steps[].badges`.

## 6. Chip wording

- Which moments need a small text label over a part while the animation runs ("consent checked", "tool call")?
- Chip wording is a few words, one line, no sentences. Pick the tone that matches the meaning: `ok` for success, `warn` for a refusal or a limit, `idle` for waiting, `def` for neutral.
- When does each chip appear relative to the journey (`at`, `offset`) and for how long (`dur`, 1.2–2.2 s reads well)?

→ `steps[].chips` (`node`, `text`, `at`, `dur`, `tone`).

## 7. What changes for each diagram type

- **Process or activity flow:** where does it start and end (`terminal` shapes)? Which steps are decisions (`decision` shape), and what is the label on each branch ("yes", "no")? Which path is the old one and which is new?
- **State machine:** which states exist, and which event moves one to the next (the link `label`)? Which states are final? Where two states have a transition each way, the journeys name link ids (`links`).
- **Sequence diagram:** who takes part, left to right? Which messages are sent, in order, and what is each called? Which messages are replies? Which messages arrive in a later step? About 12 messages fit.

- **Timeline:** which tasks, from when to when, in which unit (weeks, sprints)? Which task waits for which? Which tasks share a row?
- **Entity-relationship:** which entities, with which fields and keys (PK, FK, UK)? For each relationship, which side is "one" and which is "many", and which field holds the key?
- **Class:** which classes, interfaces and enums, with which attributes and methods? Which extends, implements, owns or uses which?
- **Swimlane:** who are the actors (one lane each)? Which step belongs to whom, and where does work pass from one lane to the next?
- **Deployment:** which boxes hold which (region, cluster, zone; at most three levels)? Which component runs in which innermost box?
- **Tree or mind map:** what is the root, and what are its branches, level by level? One side or both?

→ `nodes[].shape`, `links[].label`, `journeys[].links`; for a sequence, `links` in message order with `from`/`to` as participant ids; `start`/`end`/`row` for a timeline; `fields` and `links[].card` for entities; `attributes`, `methods` and `links[].rel` for classes; `lanes` and `nodes[].lane` for a swimlane; `groups[].parent` for a deployment; `nodes[].parent` and `side` for a tree.

## After the answers

Write the spec from the answers, validate, build and verify. In the reply, list each default you chose without asking as a guess, so the user can correct the story and not the diagram.
