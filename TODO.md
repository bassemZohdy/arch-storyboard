# Active Backlog

## 🛤️ Lanes

- main: the animated current-to-target storyboard, one offline HTML file
- carry-over: features taken from archnime (archived 2026-11-29) that serve the storyboard

## 🌳 Task Tree

### main

- [ ] **TASK-014** (task): Step-level `appear` and `ghost` lists are accepted by the validator and described in `references/spec-schema.md`, but the runtime and the export ignore them. Either implement them (a node shown or dimmed for one step only, without the NOT YET badge) or remove them from the schema and the validator. Check: an example that uses a step-level `ghost` shows the node dimmed at that step only, in the page and in the exported SVG; or the validator rejects the field.
- [ ] **FIX-019** (fix): The footer shows three checklist rows; a fourth is clipped (`04-smart-city-agent`, both themes). The build already rejects a legend that does not fit; do the same for the checklist, or let the footer grow. Check: a spec with four checklist items shows all four at 1280x720, or the build names the limit.
