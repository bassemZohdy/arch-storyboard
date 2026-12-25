# Layout hints and ELK behaviour

The build translates the spec to one ELK layered graph, calls ELK **once**, and flattens the result. No hand-typed positions or routes exist anywhere in the spec or the runtime.

## Hints that work

| Hint | Effect |
|---|---|
| `layer` | `partitioning.partition` — one column per integer, left to right in `direction: RIGHT` |
| `order` | model order inside a layer; `forceNodeModelOrder=true` and `considerModelOrder.strategy=NODES_AND_EDGES` keep it |
| `ports: ["E:name", "W:name"]` | `portConstraints: FIXED_ORDER` with explicit `port.side`; side indexes are reversed for W and N because ELK orders ports clockwise |
| `spread: true` | `portAlignment.default: DISTRIBUTED` on a tall node; size its height to the neighbour pitch (for 5 rows at 42 px + 42 px gaps, height = 5 × 84) so ports align with the rows |
| `gap` | per-node `spacing.individual` (`nodeNode`: value); used to clear a crowded neighbour. Where two `spanLayers` boxes would lie over each other, the build raises it by itself |
| group `gapNode` | compound row gap (default 42); raise for chip/badge clearance, lower to fit more rows |
| group `gapLayer` | compound column gap (default 36); only for a compound with more than one column, as in a deployment diagram |
| group `padBottom` | compound bottom padding (default 28); room for the group title (the build drops the title below the last card and grows the box if this is too small) |
| `group` | ELK compound for a single-layer group; `spanLayers` group is computed from member cards in the build |
| `size: [w,h]` | node dimensions; also the text-fit check's budget |

Root settings: `layered` / `RIGHT` / `ORTHOGONAL`, partition activation, `edgeNodeBetweenLayers=16`, node spacing 26, layer spacing 34, padding 10, `json.shapeCoords=ROOT`, `json.edgeCoords=ROOT`. Compound groups use padding `[top=26,left=10,bottom=padBottom,right=10]` (default 28) and node spacing `gapNode` (default 42), so status chips and badges clear the next row and the group title sits below the last card. Stage height budget is 588 px at 1280×720.

## Lessons paid for (do not re-discover)

- **List ports in reading order**: top to bottom on `E` and `W`, left to right on `N` and `S`. (ELK orders ports clockwise, so the build reverses `W` and `S`.)
- **Two nodes joined by a link cannot share a layer.** ELK moves one of them to another layer and the rows stop matching the spec. Put the second node in the next layer and use `order` to place it.
- **`"direction": "DOWN"` is tall.** A row with a labelled link below it costs about 125 px, and the stage is 588 px high, so about four rows fit. A wider flow fits better left to right.
- **A labelled link needs room**: the label sits on the link between two layers and widens that gap by the label's width (or height in `DOWN`).

- A compound node spanning several layers **breaks layering**. ELK ignores the root partitions for its children and invents extra layers. Compute that group's box from its member cards, padded, in the build.
- **Do not put nodes that must sit below a layer-spanning group into a separate ELK compound.** They stay at the top of their partition and the computed group box will overlap them. Leave them as root nodes and use `order` + `gap` instead.
- `spacing.portPort` and generic `margins` were ignored. Use `DISTRIBUTED` alignment plus a height sized to the neighbour pitch.
- A layered spec that names no ports draws **bundled wires**: `layered.mergeEdges` merges the links that leave one card (or arrive at one) into a trunk that splits near the ends. A spec with any hand-authored port, a port-qualified link end or a `spread` node is left exactly as written — every link end then gets its own port and the untangle pass can swap the two ports of a card whose links cross. (Per-link ports pin each edge to its own attachment point, so they cannot merge; that is the escape hatch when a trunk must not bundle links of different kinds.) A bundled fan-out of mixed kinds reads fine when its targets sit close (`19-iot-telemetry`), but when they are far apart the trunk runs a long way with two colours on top of each other: give that one card ports for each kind and name them in its links (`28-saas-platform`: `orders.to_bus`, `orders.to_pay`; once a card lists ports, every link end on it must name one, including incoming links).
- Port coordinates were double-counted once when converting ELK output. With `json.shapeCoords: ROOT` and `json.edgeCoords: ROOT`, take `sections[0].startPoint/bendPoints/endPoint` verbatim.
- Use `offset-rotate: 0deg` on packets; use `endDelay` on **every** WAAPI effect so all effects in a step finish together and pause/seek is exact.

## State machines: loops and return transitions

A state machine is a cycle, and a layered layout draws a cycle awkwardly without help: a self-loop leaves and enters the same corner, and a return transition (`half-open` back to `closed`) shares an attachment point with the forward wire next to it. List ports by hand for the states that have either:

- **Self-loop**: two ports on one side, `["N:loop_out","N:loop_in"]`, and a link `closed.loop_out` to `closed.loop_in`. The loop then rises above the card and lands on the other end of the same side.
- **Return transition**: leave the forward wire on `E` and `W` as usual and put the way back on the other axis: `S:heal` on the source and `S:heal_in` on the target, or `N` for a second way back. The wire runs under (or over) the cards instead of beside the forward wire.
- Give every state in the cycle its ports, not just the one with the loop: a spec with any port keeps one port per link end, and a node with none keeps a bundled trunk that lands on the same point.
- `validate` warns when a link loops a node back to itself with no ports.

`examples/17-circuit-breaker` is the worked case: three states, a self-loop, a way forward and two ways back.

## Build checks (throw; never move things silently)
1. no card overlaps another card;
2. no group box overlaps a foreign card;
3. no edge segment crosses a foreign card;
4. no badge or stacked chip box touches a foreign card, and no chip a badge that another card shows in the same step;
5. text fits at 13/12 px with the fixed metrics table;
6. the picture is at most about two screens at 1280×720 (baked scale 0.6 or more). One that fits opens scaled to the stage with text at 12 px or larger; a larger one opens at natural size and scrolls.

Each failure names the ids and says which hint to change: `layer`, `order`, port sides, `gap`, `size`, group membership or text length.

## Free-form graphs
Layered ELK handles cycles and non-uniform node sizes; the building access example has 9 nodes, a cycle and a layer-spanning group with mixed port sides. It is **not** a proof for arbitrary free-form graphs. If a new graph cannot pass the checks, report that rather than moving cards by hand.

A link label is cut into the line only when at least 44 px of line stays visible on each side; on a shorter link it is drawn above (or beside) the line. ELK keeps 30 px between an edge and a card, so a link ends in a straight run longer than its 14 px arrowhead.

A return transition between two cards (`pause` and `resume`, `request` and `reply`) needs ports on both cards, one pair per direction, on facing sides (`dl.pause` to `pa.pause_in`, `pa.resume` to `dl.resume_in`). Without them both wires use the same two attachment points and `validate` warns. The two cards must sit in different layers (`39-download-states`).
