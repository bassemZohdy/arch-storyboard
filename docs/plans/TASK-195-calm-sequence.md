# TASK-195: a CALM flow as a sequence diagram

Design, built 2026-12-25. How to use it is in `references/calm.md`. Builds on [TASK-186](TASK-186-calm.md). A flow in a CALM file says who calls whom and in what order. Today it plays on the architecture picture; this task also draws it as a sequence diagram: the parts of the flow side by side, one row for each message.

## How to ask for it

`"diagram": "sequence"` in the second file, which was refused until now. No new field and no option on the command line.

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

One picture shows one flow: the only flow of the CALM file, or the one entry of `stories`. Without `steps` the flow plays its own steps, as on the architecture picture. With exactly one flow, plain `steps` work too.

## From the flow to the picture

| CALM | Sequence diagram |
|---|---|
| Parts the messages touch | Participants, in the order they first appear; an `order` in the second file wins. Look, texts and card details as on the architecture picture. |
| Transition | A message. Its id is `t` and the sequence number (`t4`); a second message of the same number is `t4-2`. |
| Move against the direction of the relationship | An answer: a dashed green line. |
| Equal numbers, or `interacts` with several parts | A message each, all starting together |
| Transition over a containment or over options | No message; the step keeps its caption |
| Boundaries | Not drawn |

- **Answers.** On the architecture picture a request and its answer are one round trip. Here each is a message of its own, so `t5` exists and `t4.end` is the moment the request has arrived.
- **Only what plays is drawn.** Messages that no step uses are left out, in the order of the flow for the rest. That is how a long flow is made shorter; the note about unused transitions stays.
- **Labels.** The description of a transition is the label when it fits over the arrow without making the picture wider, and is at most 220 px long. If not, the label is the sequence number, and one note lists these messages. The caption of the step has the full text. Tried: official descriptions are 40 to 80 characters long, and cut-off text ("Orders asks for…") says nothing. The author writes short labels under `links`, by message id.
- **Title.** The title of the second file, else the title of the story, else the name of the flow.
- `frames` and `phases` work as in any sequence diagram and name messages by id (`t4`).

## Refused, each with the way out

- several flows and none chosen (the message names the flows), more than one story, a story that is not a flow, a CALM file without a flow
- a flow whose steps draw no message
- `parts` and `groups`: a sequence diagram has neither, and ignoring them would hide a mistake
- `from` and `to` under `links`, as on the architecture picture, and an id that is no message of the picture (names the closest)
- an entry under `nodes`, a chip or a badge for a part that no message reaches

Any other value of `diagram` stays refused.

## Not in this task

An option to draw a sequence without a second file, activation bars by default (CALM does not say how long a part is busy; the author can write `activate`), and several flows in one page (stories need the architecture picture).
