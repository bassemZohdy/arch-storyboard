# Diagram types

Generated from the type registry; do not edit by hand (maintainers regenerate it with the types-doc script).

| `diagram` | Use it for | Fields you write | Start from |
|---|---|---|---|
| (omit) | Architecture, process flow or state machine on layers and ports | nodes (layer, ports), links (from, to, kind), steps | `init architecture` (examples/01-monolith-to-services), `init streaming` (examples/02-batch-to-streaming), `init c4` (examples/41-agent-c4-levels), `init flow` (examples/05-refund-process-flow), `init state` (examples/06-order-state-machine), `init stories` (examples/44-shop-stories), `init calm` (examples/45-calm-shop) |
| `sequence` | Participants, lifelines and messages in order, with frames and phases | nodes (participants), links (messages), frames?, phases?, steps | `init sequence` (examples/07-checkout-sequence) |
| `timeline` | Tasks as bars on a time axis with dependencies | nodes (start, end, row), unit?, steps | `init timeline` (examples/10-project-timeline) |
| `entity` | Entities with typed fields and crow's-foot relationships | nodes (fields), links (card), steps | `init entity` (examples/11-shop-data-model) |
| `class` | Classes and interfaces with UML relationships | nodes (attributes, methods, stereotype?), links (rel), steps | `init class` (examples/12-payment-classes) |
| `swimlane` | A process whose steps sit in one lane per actor | lanes, nodes (lane, row?), links, steps | `init swimlane` (examples/13-support-handoff) |
| `deployment` | Nested boxes (region, cluster, zone) with components and links | groups (parent?), nodes (group), links, steps | `init deployment` (examples/14-deployment-regions) |
| `tree` | One root and nested children; side "both" makes a mind map | nodes (parent), side?, steps | `init tree` (examples/15-product-areas), `init mindmap` (examples/16-mind-map) |

Field details are in `spec-schema.md`.
