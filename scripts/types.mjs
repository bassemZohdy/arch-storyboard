// Diagram types: what differs from one type to the next, in one table. validate.mjs, build.mjs, layout.mjs and
// quality.mjs read this instead of testing the type by hand. This file never imports ELK, so validation stays light.
//
// Entry fields (all optional except noun):
//   noun         what a node is called in messages ("task", "participant")
//   flat         no ports: a link names a node id, not node.port
//   direction    false: the type ignores `direction` (sequence rows, a time axis, lanes); validate warns when it is set
//   flow         links have a direction of travel worth checking (false: sequence rows, timelines)
//   orphans      warn about a node with no link
//   emptyLinks   a spec may have no links at all
//   budget       {nodes?, links?, linkWord?} density limits that warn
//   layerGap     pixels between layers in the layered layout (default 34); wider for long link end markers
//   prep(s)      fills defaults before any check (a missing kind, a layer)
//   spec(s, ok)  checks on the whole spec, before nodes
//   node(n, s, p, ok)  fills defaults and checks one node (runs before the shared node checks)
//   nodes(s, ok)       checks across all nodes
//   after(s, warn)     advisory warnings once nodes and links are valid
//   fixHints      {room, crosses} wording for build errors about cards and links, for types without layer/order hints
//   link(l, s, p, ok)  checks one link
//   reversed(l)        whether layout reverses this link relative to its declared direction
//   expand(spec)       adds generated nodes (axis cells, lane labels) after validation, before layout
import { barSize, unitOf, expandTimeline } from './timeline.mjs';
import { entity } from './entity.mjs';
import { classType } from './class.mjs';
import { swimlane } from './swimlane.mjs';
import { deployment } from './deployment.mjs';
import { tree } from './tree.mjs';

const defaults = (n) => { n.layer ??= 0; n.ports ??= []; };
const byId = (s, id) => s.nodes.find((x) => x.id === id);

export const TYPES = {
  layered: { noun: 'node', flat: false, flow: true, orphans: true, budget: { nodes: 24, links: 40 } },
  sequence: { noun: 'participant', direction: false, flat: true, flow: false, orphans: true, bands: true, budget: { links: 12 }, node: defaults,
    spec: (s, ok) => {
      const ids = s.links.map((l) => l.id), seen = new Set(), bands = new Set((s.groups || []).map((g) => g.id));
      (s.phases || []).forEach((f, i) => {
        const p = `$.phases[${i}]`;
        ok(typeof f.id === 'string' && f.id.length, `${p}.id`, 'missing phase id', 'use a unique string id');
        ok(!bands.has(f.id), `${p}.id`, 'duplicate phase or group id', 'give each phase its own id');
        bands.add(f.id);
        ok(f.from_step === undefined || (Number.isInteger(f.from_step) && f.from_step >= 1), `${p}.from_step`, 'must be a step number', 'use a step number from 1 upward or omit it');
        ok(typeof f.title === 'string' && f.title.length, `${p}.title`, 'must be a non-empty string', 'name the phase');
        ok(Array.isArray(f.messages) && f.messages.length, `${p}.messages`, 'needs at least one message id', 'list the link ids the phase covers');
        const at = (f.messages || []).map((id) => ids.indexOf(id));
        (f.messages || []).forEach((id, k) => { ok(at[k] >= 0, `${p}.messages[${k}]`, `unknown message "${id}"`, 'use an id from links[]');
          ok(!seen.has(id), `${p}.messages[${k}]`, `message "${id}" is already in another phase`, 'a message belongs to one phase'); seen.add(id); });
        ok(at.every((v, k) => k === 0 || v === at[k - 1] + 1), `${p}.messages`, 'a phase covers messages that follow one another', 'list consecutive messages in order');
      });
    },
    expand: (spec) => { // a phase is drawn as a full-width band behind its messages: a group with no cards
      spec.groups = [...(spec.groups || []), ...(spec.phases || []).map((f) => ({ id: f.id, title: f.title, titleTop: true, phase: true,
        from: f.from_step || Math.min(...f.messages.map((id) => spec.links.find((l) => l.id === id).from_step || 1)) }))];
      return spec;
    } },
  timeline: {
    fixHints: { room: 'give a task another row', crosses: 'give one of the two tasks (or the one the link passes) another row, so the link has a clear column' },
    noun: 'task', direction: false, flat: true, flow: false, orphans: false, emptyLinks: true, budget: { nodes: 30, links: 30 }, expand: expandTimeline,
    spec(s, ok) {
      ok(s.unit === undefined || (Number.isFinite(s.unit) && s.unit >= 20), '$.unit', 'must be a number of at least 20', 'give the pixel width of one time unit, or omit it');
      ok(s.axis === undefined || (s.axis && typeof s.axis === 'object' && !Array.isArray(s.axis)), '$.axis', 'must be an object', 'use {labels: [strings]} or omit it');
      const labels = s.axis?.labels;
      ok(labels === undefined || (Array.isArray(labels) && labels.every((v) => typeof v === 'string')), '$.axis.labels', 'must be an array of strings', 'provide one label per time unit');
    },
    node: (n, s, p, ok) => {
      ok(Number.isFinite(n.start) && Number.isFinite(n.end) && n.end > n.start, `${p}.end`, 'start and end must be numbers with end after start', 'give start and end in time units, such as weeks');
      ok(Number.isInteger(n.row) && n.row >= 0, `${p}.row`, 'must be a non-negative integer', 'set the row (0 is the first line under the axis)');
      defaults(n); n.sub ??= []; n.size ??= barSize(n, s);
    },
    nodes(s, ok) {
      // Reject an impossible view before allocating an axis cell for every time unit.
      const lo = Math.floor(Math.min(...s.nodes.map((n) => n.start))), hi = Math.ceil(Math.max(...s.nodes.map((n) => n.end)));
      ok(Number.isSafeInteger(lo) && Number.isSafeInteger(hi) && (hi - lo) * unitOf(s) <= 1272 / 0.6,
        '$.nodes', 'timeline exceeds the readable width', 'use larger time intervals, lower unit or split the timeline');
      s.nodes.forEach((n, i) => {
        ok(!/^_t(0|[1-9]\d*)$/.test(n.id) || Number(n.id.slice(2)) >= hi - lo, `$.nodes[${i}].id`,
          'task id conflicts with an axis cell', 'choose a task id other than _t followed by a cell number');
        s.nodes.slice(i + 1).forEach((m, j) => ok(n.row !== m.row || n.end <= m.start || m.end <= n.start,
          `$.nodes[${i + 1 + j}].row`, `tasks "${n.id}" and "${m.id}" overlap in row ${n.row}`, 'move one to another row or change its dates'));
      });
    },
    link: (l, s, p, ok) => {
      const a = byId(s, l.from), b = byId(s, l.to);
      ok(l.label === undefined, `${p}.label`, 'a timeline draws no link labels', 'remove the label');
      ok(b.start >= a.end, p, `task "${l.to}" starts before "${l.from}" ends`, 'a dependency must run forward in time: move the start or the link');
    },
    // Two bars of one row that touch leave no room to draw the link between them (the arrow would be 0 px long).
    after: (s, warn) => s.links.forEach((l, i) => {
      const a = byId(s, l.from), b = byId(s, l.to);
      if (a.row === b.row && b.start - a.end * 1 < 0.4) warn(`$.links[${i}]`, `tasks "${l.from}" and "${l.to}" share row ${a.row} and are ${(b.start - a.end).toFixed(2)} units apart, so link ${l.id} has no room for its arrow`, 'leave a gap of at least 0.4 units between them, or put the second task in another row');
    }),
  },
};

TYPES.entity = entity;
TYPES.class = classType;
TYPES.swimlane = swimlane;
TYPES.deployment = deployment;
TYPES.tree = tree;

export const NAMES = Object.keys(TYPES);
export const typeOf = (s) => TYPES[s.diagram ?? 'layered'];

// What each type is for, and the example `init` copies. `types` prints this; a test checks it covers every type.
export const ABOUT = {
  layered: ['Architecture, process flow or state machine on layers and ports', 'architecture, streaming, c4, flow, state, stories, calm', 'nodes (layer, ports), links (from, to, kind), steps'],
  sequence: ['Participants, lifelines and messages in order, with frames and phases', 'sequence', 'nodes (participants), links (messages), frames?, phases?, steps'],
  timeline: ['Tasks as bars on a time axis with dependencies', 'timeline', 'nodes (start, end, row), unit?, steps'],
  entity: ['Entities with typed fields and crow\'s-foot relationships', 'entity', 'nodes (fields), links (card), steps'],
  class: ['Classes and interfaces with UML relationships', 'class', 'nodes (attributes, methods, stereotype?), links (rel), steps'],
  swimlane: ['A process whose steps sit in one lane per actor', 'swimlane', 'lanes, nodes (lane, row?), links, steps'],
  deployment: ['Nested boxes (region, cluster, zone) with components and links', 'deployment', 'groups (parent?), nodes (group), links, steps'],
  tree: ['One root and nested children; side "both" makes a mind map', 'tree, mindmap', 'nodes (parent), side?, steps'],
};
export const TEMPLATES = { architecture: '01-monolith-to-services', calm: '45-calm-shop', streaming: '02-batch-to-streaming', c4: '41-agent-c4-levels', flow: '05-refund-process-flow', state: '06-order-state-machine', sequence: '07-checkout-sequence', timeline: '10-project-timeline', entity: '11-shop-data-model', class: '12-payment-classes', swimlane: '13-support-handoff', deployment: '14-deployment-regions', tree: '15-product-areas', mindmap: '16-mind-map', stories: '44-shop-stories' };
