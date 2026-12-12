# TASK-006 semantic rules: archnime against scripts/validate.mjs

Source of the archnime rules: `skills/archnime-dsl/scripts/validate_transition_diagram.py` in `bassemZohdy/archnime` (its `Finding(...)` codes, read 2026-11-29). This table lists the archnime rules that map onto an arch-storyboard spec. Each row says whether `scripts/validate.mjs` already enforces it. The evidence for an enforced row is a string quoted from `scripts/validate.mjs` or `scripts/journeys.mjs`, and `tests/validate.test.mjs` checks that it is really there.

A rule is added only when an example can break it, as decided in `docs/plans/PROJECT.md` ("by evidence only"). The examples were probed on 2026-11-29: neither the smart city example nor the building access example violates any of the missing rules below, so each added rule needs its own failing spec made from an example.

| Rule | archnime code | Storyboard path | Status | Evidence | Decision |
|---|---|---|---|---|---|
| Node ids are unique | duplicate-id | `$.nodes[].id` | enforced | `missing or duplicate node id` | - |
| Link ids are unique | duplicate-id | `$.links[].id` | enforced | `missing or duplicate link id` | - |
| Journey ids are unique in a step | duplicate-id | `$.steps[].journeys[].id` | enforced | `missing or duplicate journey id` | - |
| A link ends at an existing node port | unknown-catalog-ref | `$.links[].from`, `to` | enforced | `unknown port "${l.from}"` | - |
| A journey route names existing nodes | unknown-catalog-ref | `$.steps[].journeys[].route[]` | enforced | `unknown node "${id}"` | - |
| Consecutive route nodes share a link | flow-step-unknown-edge | `$.steps[].journeys[].route[]` | enforced | `no link between ${a} and ${b}` | - |
| A chip sits on an existing node | step-set-unknown-node | `$.steps[].chips[].node` | enforced | `${q}.node` | - |
| A step badge names an existing node | bad-changed-ref | `$.steps[].badges` | enforced | `${p}.badges.${id}` | - |
| A step appear or ghost list names existing nodes | step-set-unknown-node | `$.steps[].appear`, `ghost` | enforced | `${p}.${key}[${k}]` | - |
| A group has at least one member | schema | `$.groups[].id` | enforced | `no nodes belong to this group` | - |
| Nodes, links and steps are not empty | schema | `$.nodes`, `links`, `steps` | enforced | `must be a non-empty array` | - |
| Edge kinds used by links exist | schema | `$.links[].kind` | enforced | `unknown edge kind` | - |
| Badge rules name existing node kinds | schema | `$.badgeRules[].kinds` | enforced | `unknown node kind` | - |
| A checklist item points at a real step | schema | `$.checklist[].step` | enforced | `step out of range` | - |
| A node's group is declared | unknown-catalog-ref | `$.nodes[].group` | enforced | `unknown group "${n.group}"` | - |
| Group ids are unique | duplicate-boundary-id | `$.groups[].id` | enforced | `duplicate group id "${g.id}"` | - |
| The same link is not declared twice | duplicate-wire | `$.links[]` | enforced | `is declared more than once` | - |
| A journey, chip or badge uses a node that exists at that step | step-set-unknown-node | `$.steps[].journeys[].route[]`, `chips[].node`, `badges` | enforced | `does not exist at step ${i + 1}` | - |
| A node's kind is declared in kinds | schema | `$.nodes[].kind` | enforced | `unknown node kind "${n.kind}"` | - |
| A node, kind, group or traffic icon is a known icon name | schema | `$.nodes[].icon`, `$.kinds.*.icon`, `$.groups[].icon`, `$.traffic.*.icon` | enforced | `unknown icon "${name}"` | - |
| Theme colours have enough contrast | theme-contrast | `$.theme` | missing | - | skip: the theme is optional and no example sets one, so there is no evidence of a broken spec yet |
| A link does not stay visible when an endpoint is absent | step-removes-connected-node | `$.links[].from_step` | missing | - | skip: the runtime already hides a link whose endpoint is off, so the picture is never wrong |

## Notes on the added rules

- The kind check applies only when a spec declares `kinds`: the schema marks `kinds` optional, so a spec without any keeps working and its nodes get the default colour.
- The visibility check treats a node as present at step N when its `from` is at most N or N is in its `ghost` list, because the smart city example routes traffic through a ghosted node on purpose.

## Not applicable: archnime-only diagram features

archnime's validator also checks features an arch-storyboard spec does not have, so none of them gets a row: deployment views (infrastructure nesting, placements, replicas), flow and sequence steps (phases, alt and loop guards, return edges), comparison views, scenarios, navigation targets, packages and the package graph, sources and evidence (source paths), density budgets, the reader contract and YAML wire shorthand. Sequence diagrams and other diagram types are out of scope for arch-storyboard (see `docs/plans/PROJECT.md`).
