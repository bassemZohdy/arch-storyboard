# TASK-196: CALM flows kept in files of their own

Design, built 2026-12-25. How to use it is in `references/calm.md`. Builds on [TASK-186](TASK-186-calm.md) and [TASK-195](TASK-195-calm-sequence.md). Some CALM projects keep a flow in its own file beside the architecture. Before this task such a file was refused, and the flow had to be copied into the architecture by hand.

## What the official files look like

- A flow file holds one flow: `unique-id`, `name`, `description`, `transitions`. The FluxNova example of the CALM project has two of them, beside six architectures of which none has a flow.
- A flow file does not say which architecture it belongs to; only the relationship ids in its transitions tell. The architecture does not name the file either: in the CALM schema `flows` is a list of whole flows, never of references.

So somebody has to say which files belong together, and the second file is the place for it.

## How to ask for it

`flows` in the second file, next to `calm`: a list of paths from the second file's folder, under the same rules as `calm`.

```json
{
  "version": 1,
  "calm": "shop.architecture.json",
  "flows": ["place-an-order.flow.json", "refund.flow.json"]
}
```

The flows of the architecture come first, then the files in the order listed. From there on a flow from a file is a flow like any other: `stories`, `transitions` in steps, plain `steps` for a single flow, and `"diagram": "sequence"` work unchanged. A flow gives the same picture from a file as from inside the architecture.

## Checks

- A problem in a flow file names that file and the place in it: `Invalid CALM file refund.flow.json at $.transitions[2].relationship-unique-id: ...`. A relationship that is not there also names the architecture, because a flow beside the wrong architecture is the likeliest mistake. The warnings name the file too.
- Refused at `$.flows[i]`: a path that is an address, a drive, absolute or written with a backslash; a file that is missing, cannot be read or is not a CALM flow (an architecture is told to go into `calm`); a file listed twice. Refused at `$.flows`: anything but a list, and an empty list.
- Two flows with one `unique-id` are refused, and the message names both files. That also catches a flow that was copied into the architecture and then listed.
- `flows` in a spec without `calm` has no effect and gets a warning; so does `parts`, which had none.
- Controls, metadata and `requirement-url` of a flow file are not read, and no message prints the content of a file.
- The messages about an architecture without a flow, and about a flow file given in place of a spec, name this way out.

## Left out on purpose

- Finding flow files by itself. In the FluxNova folder it would have to guess which of the six architectures a flow belongs to.
- An option on the command line, a flow file as the input of a command, and following `$id` or any other address.

## Work

1. The reader (`scripts/calm.mjs`), the field (`scripts/calm-second.mjs`), the notes of a sequence diagram by flow and not by place in the file (`scripts/calm-sequence.mjs`), the schema and the key order of `fmt`; tests first.
2. The guide, README, SKILL and the changelog.
