# Interview: settle the story before writing a spec

Use this at workflow step 1, before any JSON. A brief that says "show how X changes" leaves most of the story open, and every open point becomes a guess in the spec. Ask what the brief and the code do not already answer, in one message of at most five questions; where the user cannot say, propose a default, build with it and list it as a guess in your reply.

## 1. Entities (nodes)

- Which parts does the story show? One short title each, and at most two short sub-lines (technology, role).
- Which kind is each part (user, front end, gateway, service, store, agent...)? Parts of one kind share a colour and an icon.
- Which belong together in a box (a team, a layer, a trust boundary)? That is a `group`; a group that crosses columns uses `spanLayers`.
- Which parts are new in the target? They get `from` and `newAt` at the step where they appear.

→ `nodes[].title`, `sub`, `kind`, `group`, `from`, `newAt`; `kinds`; `groups`.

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

## After the answers

Write the spec from the answers, validate, build and verify. In the reply, list each default you chose without asking as a guess, so the user can correct the story and not the diagram.
