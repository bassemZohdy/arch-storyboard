# Visual language (all data-driven)

No colour or shape lives in the runtime source. `style.css` is structural; everything semantic comes from the spec and is baked into `DATA`.

## Traffic kinds (`traffic`)

```json
"request":       {"color":"#38bdf8","shape":"circle","filled":true,"trail":4.5},
"response":      {"color":"#4ade80","shape":"circle","filled":false,"trail":4.5},
"agent-request": {"color":"#fb923c","shape":"square","filled":true,"icon":"robot","trail":5}
```

- `shape`: `circle | square | diamond | triangle`.
- `filled: true` draws a solid packet; `filled: false` draws a ring (background fill, coloured stroke). Request vs response **must** differ by shape or fill, not only colour; the validator enforces this.
- `icon` optionally places an icon inside the packet (robot for agent traffic).
- `trail` is the stroke width of the fading path behind the packet.
- A packet kind is attached to a journey by `kind`, `reply`, `via` and `replyVia`. Adding a new kind needs only spec entries — no runtime or CSS edit.

Icon names available in `assets/icons.txt`: `robot`, `model` (language model), `tool`, `user`, `phone`, `globe`, `chat`, `check`, `bolt`, `shield`, `clock`, `key`, `lock`, `eye`, `database`, `cloud`, `gear`, `server`, `building`. Use them for node `icon`, kind `icon` or packet `icon`; add an icon to the asset file if none fits.

## Edges, nodes, badges, chips
- `edgeKinds`: `{color, dash, width, start, end}`; markers are generated per kind from the same colour. `end` defaults to an arrow and `start` to none; the other markers (open arrow, triangle, diamonds, crow's foot) are listed in `references/spec-schema.md`.
- `kinds`: `{color, icon, shape}`. A node's `icon` and `shape` override its kind's.
- Shapes: `database` (cylinder), `queue` (pipe), `device` (screen on a stand), `document` (wavy bottom edge), `cloud` (external system), `decision` (diamond), `terminal` (pill: start, end or state). Each is drawn inside the card's box and keeps the kind's colour. A card has a coloured bar on its left edge; a shape does not. `cloud`, `decision` and `terminal` centre their text and show no icon.
- Link labels: 12 px text on a background patch, placed on the link by the layout; the build fails if a label touches a card.
- Sequence diagrams: a participant is a card (or a shape) with a dashed lifeline below it; a message is a horizontal link with its label above it; a self-message is a small loop with its label beside it. `frames` draw dashed rounded boxes around their messages with a small tab holding the kind (`alt`/`loop`/`opt`) and label; `links[].activate` draws a slim activation bar in the participant's kind colour over its lifeline, from the activating message's row to the end of its involvement. Frames and bars reveal with the `from_step` of the message they belong to, on the page and in the SVG export alike.
- Badges: `new` (orange), `changed` (yellow outline + yellow badge), `unchanged` (muted), `ghost` (NOT YET, dashed), `failed` (red outline + red FAILED badge; it stays to the end of its story), `gone` (GONE, a dashed red outline on the dimmed card). They sit above the right edge of a card and never cover its title.
- Chips: short status pills below a card; overlapping times stack in 21 px slots. `tone: def|ok|warn|idle`.
- Boundaries fold: a group with cards shows a fold control on its title row; clicking it (or focusing it and pressing Enter/Space) hides the member cards, their badges and chips and the wires that run between them, and shrinks the box to a title pill with the hidden-card count. Nested groups fold with their parent. A wire to a card outside stays drawn and ends on the title pill. The fold is page-only state: the SVG/PNG export and the verifier always draw the expanded picture.
- Closed boundaries: in the steps a group lists in `closed` it is a solid box with its icon, title and `sub` lines, and nothing inside it shows. This is part of the story, so the exports draw it. `steps[].zoom` moves the camera to a boundary. Together they tell C4 levels in one picture: see `references/c4.md`.
- Groups: dashed rounded boxes; `spanLayers` groups keep their title at the top, ELK compounds put it at the bottom. With tight `padBottom`, the build moves the title just below the last card and grows the group box to keep it visible.
- Legend: `legend` lists traffic or edge kind keys; `{kind, label}` overrides the generated label. The footer keeps an 88 px minimum and fits **at most 6 legend entries (3 rows × 2)**; the build fails if there are more. Prefer traffic kinds, then at most two edge kinds. The checklist grows with the footer; its compact rows keep 4–5 entries visible without scaling text down.

## State and motion
- `from`, `ghost`, `newAt`, `badges`, step `badges` and the step-level `appear`/`ghost` lists define what appears, fades in, ghosts or highlights at each step. A step's `appear`/`ghost` lists override the node's own `from`/`ghost` for that step only; a step-level ghost node is dimmed (42 %) and dashed without the NOT YET badge, and its links follow the endpoints' states.
- A journey becomes a sequence of hop animations along baked ELK geometry. Duration per hop = `max(minHop, pathLength / speed)`; the reverse path is the reply.
- All motion uses `element.animate` with `endDelay`, `fill: 'forwards'`. A hidden master animation's `finish` event advances the step or loops.
- Pause sets `currentTime` on every animation and pauses `document.getAnimations()`; seek uses the same `currentTime`. No CSS transitions carry motion.

## Accessibility and repetition
- Buttons have aria labels; step dots expose `aria-current="step"`; the SVG has a role/label; checklist items are clickable buttons in disguise (`li` with pointer cursor).
- Focus rings are visible on every control.
- `prefers-reduced-motion` starts paused; the user can still play explicitly.
- Responsive: above 900 px the picture scales to fit with no page scroll (checked at 1280x720 and 1920x1080); the controls grow 1.2x from 1800 px and 1.6x from 2400 px wide. At 900 px or less the header wraps, the footer stacks, and the picture keeps its natural size inside a stage you pan sideways, so text stays 12 px or larger. While it plays, the stage scrolls to keep the moving packet in view. Swiping the caption or header left or right changes step. The Fit button, offered at every width, (or `?fit`) shows the whole picture on screen instead; a picture too large for 1280x720 opens at natural size on a wide screen too. Touch screens get 40 px buttons.
- Voice (`"features": ["voice"]`): the Voice button speaks the step's title, then each sentence of its caption, with a local voice whose language matches `lang`; an online voice is never used. When it is on, a step moves on only when its animation and its speech are both done; a manual step, a pause, the card panel, scrubbing or switching off cuts the speech at once. The page reads the speed select as the speaking rate (0.5 to 2). The caption's live region is silent while it is on.
- Stories (`stories` in place of `steps`): a menu next to the title picks one. Only its links are drawn, and the cards it does not use stay in place, dimmed, so the map of the system never moves. The footer lists its step titles in place of "What we add". Next and Back go on into the next or previous story; Loop repeats the chosen one. The card panel names the other stories that use a card.
- Route in words: the Route button (key `r`) opens the side panel with every move of the step in time order, named by its cards (`Customer → Shop API → Orders`), with link labels, `and back` for a round trip, `only sometimes` for an optional branch, `but it does not arrive` for one that fizzles, and the chips in between; a step in which nothing moves says so. Screen readers get it as text after the caption. So a caption need not repeat who calls whom.
- Cards open a panel: a click, or Enter or Space on a focused card, shows its `about`, `watch`, connected cards, steps and `source`; it pauses a playing story, and Escape or Close resumes it only if the panel paused it. Page-only, like folding.
- 3D view (`"features": ["3d"]`): the 3D view button turns the same layout about 28 degrees (a left-to-right diagram rises to the right) and tilts it 42, its cards stand up with two visible side faces and its open boundary titles move up clear of them; the camera, the step, the clock and the play state carry over. At natural size the picture is enlarged so the card titles stay as tall as in the flat view. Off on every load; `?view=3d` starts in 3D.
- Keys: Left and Right (step), Home and End (first and last step), Space (play or pause), Escape (close the side panel), `r` (the step's route in words), `l` (loop), `t` (theme), `v` (voice, on a page with the `voice` feature), `3` (3D view, on a page with the `3d` feature). A key pressed with Ctrl, Cmd or Alt is left to the browser. On a button reached with Tab, Space presses that button; after a mouse click or a touch it stays play or pause.
- `?step=N` and `?step=N&paused&t=<seconds>` make screenshots and tests repeatable.
- Light and dark: the page follows the system setting and opens light when there is none; the Dark/Light button switches, and `?theme=light|dark` fixes it. Write spec colours for the dark theme. The build derives the light variant of each kind, edge and traffic colour by darkening it until it has 3:1 contrast on a white card; set `light` on a kind to choose it yourself.
