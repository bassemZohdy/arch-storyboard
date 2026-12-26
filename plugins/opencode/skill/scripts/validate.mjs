// Hand-written spec validator: every failure names the JSON path and the fix.
import { journeyResolver } from './journeys.mjs';
import { isMain } from './main.mjs';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { textWidth } from './metrics.mjs';
import { NODE_SHAPES } from './shapes.mjs';
import { TYPES, NAMES } from './types.mjs';
import { MARKER_NAMES } from './markers.mjs';
import { contentHeight, sectionLines, autoSize } from './sections.mjs';
import { verdict, failure } from './verdict.mjs';
import { parseSpec } from './read-spec.mjs';
import { unknownFields } from './unknown-fields.mjs';
import { checkClosed } from './closed-check.mjs';
import { checkStories, expandStories, storyWarnings, stepTotal, locate } from './stories.mjs';
import { CALM, namedPath, calmWarnings } from './calm.mjs';
import { textRoom } from './sections.mjs';

const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const hasKey = (map, key) => typeof key === 'string' && Object.hasOwn(map, key);
const hex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
const SHAPES = ['circle', 'square', 'diamond', 'triangle'];
export const BADGES = { new: 'NEW', changed: 'CHANGED', unchanged: 'UNCHANGED', ghost: 'NOT YET', failed: 'FAILED', gone: 'GONE' };
// Icon names the page can draw: the symbols in assets/icons.txt.
const ICONS = new Set([...readFileSync(new URL('../assets/icons.txt', import.meta.url), 'utf8').matchAll(/<symbol id="i-([^"]+)"/g)].map((m) => m[1]));

// A source is a URL, or a repository path with an optional #L<n> line.
const SOURCE = /^(https?:\/\/\S+|[^\s#][^\s#]*(#L\d+)?)$/;
const isUrl = (v) => /^https?:\/\//.test(v);
// Chip tones the page styles (.chip.t-def ... in style.css); anything else would draw an unstyled chip.
const TONES = ['def', 'ok', 'warn', 'idle'];

// Optional page features (TASK-184): "3d" and "voice", each once. "3d" needs a diagram the view supports. A language tag
// (BCP 47 shape only) goes into <html lang>. Both are read here, after the diagram name is known.
export const FEATURES = ['3d', 'voice'], FEATURE_DIAGRAMS = ['layered', 'deployment'];
const checkFeatures = (s, ok) => {
  ok(s.lang === undefined || (typeof s.lang === 'string' && /^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/.test(s.lang)), '$.lang',
    'must be a language tag such as "en", "en-GB" or "ar"', 'use a BCP 47 tag with hyphens, for example "en-GB"');
  if (s.features === undefined) return;
  ok(Array.isArray(s.features), '$.features', 'must be an array of feature names', `list names from ${FEATURES.join(', ')}, or omit it`);
  s.features.forEach((f, i) => ok(FEATURES.includes(f), `$.features[${i}]`, `unknown feature "${f}"`, `use ${FEATURES.map((x) => `"${x}"`).join(' or ')}, or remove it`));
  ok(new Set(s.features).size === s.features.length, '$.features', 'names must be unique', 'remove the repeated name');
  ok(!s.features.includes('3d') || FEATURE_DIAGRAMS.includes(s.diagram ?? 'layered'), '$.features', `"3d" is for layered and deployment diagrams, not ${s.diagram}`, 'remove "3d" from features');
};

// Group parents nest boxes in every diagram type, so the check runs for all of them, before the type's own checks: a parent
// must name a group, a group cannot be its own parent, and no chain may loop (build walks the chain for layer spans, and ELK
// fails on a loop).
const checkGroupParents = (s, ok) => {
  const groups = s.groups || [], ids = new Set(groups.map((g) => g.id));
  groups.forEach((g, i) => {
    const p = `$.groups[${i}]`;
    ok(g.parent === undefined || ids.has(g.parent), `${p}.parent`, `unknown parent group "${g.parent}"`, 'name a group from groups[] or omit parent');
    if (g.parent === undefined) return;
    ok(g.parent !== g.id, `${p}.parent`, `group "${g.id}" is its own parent`, 'name another group as the parent, or omit parent');
    const seen = [g.id];
    for (let c = groups.find((x) => x.id === g.parent); c; c = groups.find((x) => x.id === c.parent)) {
      ok(!seen.includes(c.id), `${p}.parent`, `groups nest in a loop: ${[...seen, c.id].join(' > ')}`, 'remove one parent link');
      seen.push(c.id);
    }
  });
};

// Returns warnings (never failures): with opts.root, a source path that no longer exists. A part that arrives
// after step 1 (from or from_step above 1) is target state, so a missing path is expected and skipped.
// With stories the checks run on one flat list of steps (expandStories); a message names the story and step the author wrote.
export function validate(authored, opts = {}) {
  let expanded = null;
  const place = (p, m) => { const [q, n] = expanded ? locate(p, m, expanded.stories) : [p, m]; return [authored?.[CALM] ? namedPath(authored, q) : q, n]; };
  const fail = (p, m, f) => { const [q, n] = place(p, m); throw new Error(`Invalid spec at ${q}: ${n}. Fix: ${f}`); };
  const ok = (c, p, m, f) => { if (!c) fail(p, m, f); };
  ok(authored !== null && typeof authored === 'object' && !Array.isArray(authored), '$', 'expected a JSON object', 'write a JSON object with version, title, nodes, links and steps');
  checkStories(authored, ok);
  let s = expanded = expandStories(authored);
  const fits = []; // text-fit failures are collected so one run reports every card that needs a change
  const fit = (c, p, m, f) => { if (!c) fits.push([p, m, f]); };
  ok(s.version === 1, '$.version', 'must be 1', 'set "version": 1');
  ok(typeof s.title === 'string' && s.title.length, '$.title', 'must be a non-empty string', 'add a title');
  const T = TYPES[s.diagram ?? 'layered'] || TYPES.layered;
  // Shapes first, so every later check (and every type hook) can read fields without a raw TypeError.
  const list = (v, p, what) => { ok(v === undefined || Array.isArray(v), p, 'must be an array', `write ${p.replace(/^.*[.]/, '')} as a JSON array`);
    (v || []).forEach((x, i) => ok(!what || (what === 'object' ? obj(x) : typeof x === what), `${p}[${i}]`, `must be ${what === 'object' ? 'an object' : `a ${what}`}`, `replace it with ${what === 'object' ? 'a JSON object' : `a ${what}`} or delete it`)); };
  const stepNo = (v, p) => ok(v === undefined || (Number.isInteger(v) && v >= 1), p, 'must be a step number', 'use a whole step number from 1 upward or omit it');
  const stepList = (v, p) => { ok(v === undefined || Array.isArray(v), p, 'must be an array of step numbers', 'list step numbers like [1, 2] or omit it'); (v || []).forEach((x, i) => stepNo(x ?? null, `${p}[${i}]`)); };
  for (const key of ['nodes', 'links', 'steps', 'groups', 'frames', 'phases', 'badgeRules', 'checklist']) list(s[key], `$.${key}`, 'object');
  (s.nodes || []).forEach((n, i) => ok(n.sub === undefined || (Array.isArray(n.sub) && n.sub.every((x) => typeof x === 'string')), `$.nodes[${i}].sub`, 'must be an array of strings', 'use [] or short single-line strings'));
  list(s.legend, '$.legend');
  for (const key of ['kinds', 'edgeKinds', 'traffic']) {
    ok(s[key] === undefined || obj(s[key]), `$.${key}`, 'must be an object', 'map each kind name to its settings');
    for (const [k, v] of Object.entries(s[key] || {})) {
      // A kind name becomes an SVG marker id and a CSS variable name in the page.
      ok(/^[A-Za-z0-9_-]+$/.test(k), `$.${key}.${k}`, 'a kind name may only use letters, digits, - and _', 'rename the kind, for example "read-model"');
      ok(obj(v), `$.${key}.${k}`, 'must be an object', 'give the kind at least a color');
      ok(v.light === undefined || hex(v.light), `$.${key}.${k}.light`, 'must be #rrggbb', 'use a six-digit hex colour or omit it');
    }
  }
  for (const key of ['theme', 'lightTheme']) {
    ok(s[key] === undefined || obj(s[key]), `$.${key}`, 'must be an object', 'use {bg, panel, card, ink, muted} hex colours or omit it');
    for (const [k, v] of Object.entries(s[key] || {})) ok(hex(v), `$.${key}.${k}`, 'must be #rrggbb', 'use a six-digit hex colour');
  }
  ok(s.pacing === undefined || obj(s.pacing), '$.pacing', 'must be an object', 'use {speed, minHop, dwell, tail} or omit it');
  (s.steps || []).forEach((st, i) => {
    for (const key of ['journeys', 'chips', 'checkpoints']) list(st[key], `$.steps[${i}].${key}`, 'object');
    for (const key of ['appear', 'ghost']) list(st[key], `$.steps[${i}].${key}`, 'string');
    ok(st.badges === undefined || obj(st.badges), `$.steps[${i}].badges`, 'must be an object', 'map node ids to badge names or omit it');
  });
  const unknown = unknownFields(authored); // read as the author wrote it, before prep and the checks below add generated fields
  T.prep?.(s); // defaults first: a type may derive its links
  for (const key of ['nodes', 'links', 'steps']) ok(Array.isArray(s[key]) && (s[key].length || (key === 'links' && TYPES[s.diagram]?.emptyLinks)), `$.${key}`, 'must be a non-empty array', `add at least one ${key.slice(0, -1)}`);

  const flat = T.flat, seq = s.diagram === 'sequence';
  const kinds = s.kinds || {}, edgeKinds = s.edgeKinds || {}, traffic = s.traffic || {};
  ok(s.diagram === undefined || NAMES.includes(s.diagram), '$.diagram', `must be one of ${NAMES.map((x) => `"${x}"`).join(', ')}`, 'omit it for an architecture or flow diagram, or name another type');
  checkFeatures(s, ok);
  checkGroupParents(s, ok);
  T.spec?.(s, ok);
  ok(s.direction === undefined || ['RIGHT', 'DOWN'].includes(s.direction), '$.direction', 'must be "RIGHT" or "DOWN"', 'use RIGHT for left-to-right or DOWN for top-to-bottom');
  const checkShape = (path, name) => ok(name === undefined || name === 'card' || hasKey(NODE_SHAPES, name), path, `unknown shape "${name}"`, `use card, ${Object.keys(NODE_SHAPES).join(', ')}`);
  const checkIcon = (path, name) => ok(name === undefined || ICONS.has(name), path, `unknown icon "${name}"`, `use one of ${[...ICONS].join(', ')}`);
  for (const [k, v] of Object.entries(kinds)) { ok(hex(v.color), `$.kinds.${k}.color`, 'must be #rrggbb', 'use a six-digit hex colour'); checkIcon(`$.kinds.${k}.icon`, v.icon); checkShape(`$.kinds.${k}.shape`, v.shape); }
  for (const [k, v] of Object.entries(edgeKinds)) {
    ok(hex(v.color), `$.edgeKinds.${k}.color`, 'must be #rrggbb', 'use a six-digit hex colour');
    ok(v.dash === undefined || typeof v.dash === 'string', `$.edgeKinds.${k}.dash`, 'must be a string', 'use a CSS dash array like "7 4" or omit it');
    for (const which of ['start', 'end']) ok(v[which] === undefined || MARKER_NAMES.includes(v[which]), `$.edgeKinds.${k}.${which}`, `unknown marker "${v[which]}"`, `use one of ${MARKER_NAMES.join(', ')}`);
    ok(v.width === undefined || (typeof v.width === 'number' && v.width > 0), `$.edgeKinds.${k}.width`, 'must be a positive number', 'use a stroke width number or omit it');
  }
  for (const [k, v] of Object.entries(traffic)) {
    checkIcon(`$.traffic.${k}.icon`, v.icon);
    ok(hex(v.color), `$.traffic.${k}.color`, 'must be #rrggbb', 'use a six-digit hex colour');
    ok(SHAPES.includes(v.shape), `$.traffic.${k}.shape`, `must be one of ${SHAPES.join(', ')}`, 'choose a listed shape');
    ok(typeof v.filled === 'boolean', `$.traffic.${k}.filled`, 'must be a boolean', 'set filled true or false');
    ok(v.trail === undefined || (typeof v.trail === 'number' && v.trail > 0), `$.traffic.${k}.trail`, 'must be a positive number', 'use a trail width number or omit it');
  }
  if (traffic.request && traffic.response) ok(traffic.request.shape !== traffic.response.shape || traffic.request.filled !== traffic.response.filled,
    '$.traffic', 'request and response must differ by shape or fill, not colour alone', 'set response.filled=false or give it a different shape');
  (s.legend || []).forEach((item, i) => {
    const p = `$.legend[${i}]`, k = typeof item === 'string' ? item : obj(item) ? item.kind : undefined;
    ok(typeof item === 'string' || (obj(item) && typeof item.label === 'string'), p, 'must be a kind name or {kind, label}', 'name a traffic or edge kind, or use {"kind": "...", "label": "..."}');
    ok(typeof k === 'string' && (Object.hasOwn(traffic, k) || Object.hasOwn(edgeKinds, k)), typeof item === 'string' ? p : `${p}.kind`, `unknown kind "${k}"`, `use a key from traffic or edgeKinds: ${[...Object.keys(traffic), ...Object.keys(edgeKinds)].join(', ')}`);
  });
  const pacing = s.pacing || {};
  for (const k of ['speed', 'minHop', 'dwell', 'tail']) ok(pacing[k] === undefined || (typeof pacing[k] === 'number' && pacing[k] > 0), `$.pacing.${k}`, 'must be a positive number', 'use a positive number or omit it');
  (s.badgeRules || []).forEach((r, i) => {
    const p = `$.badgeRules[${i}]`;
    ok(Number.isInteger(r.from) && r.from >= 1, `${p}.from`, 'must be a step number', 'use a step number from 1 upward');
    ok(Array.isArray(r.kinds) && r.kinds.every((k) => hasKey(kinds, k)), `${p}.kinds`, 'unknown node kind', 'use keys from kinds');
    ok(Object.hasOwn(BADGES, r.badge), `${p}.badge`, 'unknown badge', `use ${Object.keys(BADGES).join(', ')}`);
  });

  const checkSource = (path, v) => ok(v === undefined || (typeof v === 'string' && SOURCE.test(v)), path, 'must be a repository path (optionally #L<n>) or a URL', 'use a path like src/api.js#L10 or https://…, or omit it');
  const ids = new Set();
  const groupIds = new Set((s.groups || []).map((g) => g.id));
  s.nodes.forEach((n, i) => {
    const p = `$.nodes[${i}]`;
    ok(n.group === undefined || groupIds.has(n.group), `${p}.group`, `unknown group "${n.group}"`, 'declare it in groups or remove group from the node');
    ok(typeof n.id === 'string' && n.id.length && !ids.has(n.id), `${p}.id`, 'missing or duplicate node id', 'use a unique string id');
    // The page writes the cards as an object literal, where __proto__ would set the prototype instead of a card.
    ok(n.id !== '__proto__', `${p}.id`, 'the id __proto__ cannot name a card', 'rename the card, for example to proto-card');
    if (!flat || T.wired) ok(!n.id.includes('.'), `${p}.id`, 'a dot separates the node id from its port', 'use a dash or underscore in the node id');
    ids.add(n.id);
    for (const bad of ['x', 'y', 'cx', 'cy', 'pos', 'position']) ok(!(bad in n), `${p}.${bad}`, 'specs contain no coordinates', 'delete it; ELK decides geometry from layer/order/ports');
    ok(typeof n.kind === 'string' && n.kind.length, `${p}.kind`, 'must be a string', 'name a key from kinds or add one');
    // Kinds are optional, but once a spec declares some, a node's kind must be one of them.
    ok(!Object.keys(kinds).length || hasKey(kinds, n.kind), `${p}.kind`, `unknown node kind "${n.kind}"`, `use one of ${Object.keys(kinds).join(', ')} or add it to kinds`);
    checkIcon(`${p}.icon`, n.icon); checkShape(`${p}.shape`, n.shape);
    checkSource(`${p}.source`, n.source);
    // The card panel's text (TASK-181): what the part does and what to be careful about.
    for (const key of ['about', 'watch']) ok(n[key] === undefined || (typeof n[key] === 'string' && n[key].trim().length > 0), `${p}.${key}`, 'must be a non-empty string', `write a short sentence for ${key}, or omit it`);
    stepNo(n.from, `${p}.from`); stepNo(n.newAt, `${p}.newAt`); stepList(n.ghost, `${p}.ghost`);
    ok(n.badges === undefined || obj(n.badges), `${p}.badges`, 'must be an object', 'map step numbers to badge names, like {"2": "changed"}, or omit it');
    for (const [k, b] of Object.entries(n.badges || {})) {
      ok(/^[1-9]\d*$/.test(k), `${p}.badges.${k}`, 'the key must be a step number', 'use a step number from 1 upward as the key');
      ok(Object.hasOwn(BADGES, b), `${p}.badges.${k}`, `unknown badge "${b}"`, `use ${Object.keys(BADGES).join(', ')}`);
    }
    T.node?.(n, s, p, ok);
    ok(n.sections === undefined || (Array.isArray(n.sections) && n.sections.every((x) => obj(x) && Array.isArray(x.lines) && x.lines.every((t) => typeof t === 'string') && (x.title === undefined || typeof x.title === 'string'))),
      `${p}.sections`, 'must be an array of {title?, lines: [strings]}', 'give each section a lines array of short strings');
    if (n.sections) { n.sub ??= []; if (n.size === undefined && Array.isArray(n.sub)) n.size = autoSize(n); } // size follows the text unless given
    ok(typeof n.title === 'string' && n.title.length, `${p}.title`, 'must be a non-empty string', 'add a short title');
    ok(Array.isArray(n.sub) && n.sub.every((x) => typeof x === 'string'), `${p}.sub`, 'must be an array of strings', 'use [] or short single-line strings');
    ok(Array.isArray(n.size) && n.size.length === 2 && n.size.every((v) => typeof v === 'number' && v > 0), `${p}.size`, 'must be [width, height]', 'give a positive [w,h] size hint');
    ok(Number.isInteger(n.layer) && n.layer >= 0, `${p}.layer`, 'must be a non-negative integer', 'set the layout intent layer (column) as 0, 1, 2, ...');
    ok(n.order === undefined || Number.isFinite(n.order), `${p}.order`, 'must be a number', 'use a number that sorts the card within its layer, or omit it');
    ok(n.gap === undefined || (Number.isFinite(n.gap) && n.gap > 0), `${p}.gap`, 'must be a positive number', 'use a row gap in pixels, or omit it');
    ok(n.ports === undefined || Array.isArray(n.ports), `${p}.ports`, 'must be an array of "SIDE:name" strings', 'list ports like ["W:in", "E:out"] or omit them');
    n.ports ??= []; // ports are optional: a layered spec that names none gets bundled wires at build time
    ok(n.ports.every((v) => typeof v === 'string' && /^[EWNS]:[\w-]+$/.test(v)), `${p}.ports`, 'ports must be "SIDE:name"', 'list ports like ["W:in", "E:out"]');
    ok(new Set(n.ports.map((v) => v.slice(2))).size === n.ports.length, `${p}.ports`, 'duplicate port', 'give each port a unique name');
    const avail = textRoom(n.size[0], n.shape || kinds[n.kind]?.shape, !!(n.icon || kinds[n.kind]?.icon));
    fit(textWidth(n.title, 13) <= avail, `${p}.title`, `needs ${textWidth(n.title, 13)} px but ${avail} px fit`, 'shorten the title or widen the node');
    n.sub.forEach((t, j) => fit(textWidth(t, 12) <= avail, `${p}.sub[${j}]`, `needs ${textWidth(t, 12)} px but ${avail} px fit`, 'shorten the line or widen the node'));
    (n.sections || []).forEach((sec, k) => sectionLines({ sections: [sec] })[0].forEach((t, j) => fit(textWidth(t, 12) <= avail, `${p}.sections[${k}].lines[${j - (sec.title ? 1 : 0)}]`, `needs ${textWidth(t, 12)} px but ${avail} px fit`, 'shorten the line or widen the node')));
    fit(contentHeight(n) <= n.size[1] - 8, `${p}.size`, 'text is taller than the card', 'increase height or remove a sub-line');
  });
  if (fits.length) { const [fp, fm, ff] = fits[0], more = fits.slice(1).map(([q, m]) => `${authored?.[CALM] ? namedPath(authored, q) : q}: ${m}`);
    fail(fp, fm, ff + (more.length ? `. ${more.length} more to fix in the same run: ${more.join('; ')}` : '')); }
  T.nodes?.(s, ok);
  const portOf = (ref) => {
    if (typeof ref !== 'string') return null;
    if (flat) return ids.has(ref) ? ref : null;
    const [id, pn, extra] = ref.split('.');
    if (extra !== undefined || pn === '') return null;
    const n = s.nodes.find((x) => x.id === id);
    if (!n) return null;
    if (!pn) return n.ports.length ? null : id; // a node that lists no ports takes plain ids; the build wires the ports
    return n.ports.some((p) => p === pn || p.endsWith(':' + pn)) ? id : null;
  };
  const linkIds = new Set();
  const linkKeys = new Set();
  s.links.forEach((l, i) => {
    const p = `$.links[${i}]`;
    ok(typeof l.id === 'string' && !linkIds.has(l.id), `${p}.id`, 'missing or duplicate link id', 'use a unique string id');
    checkSource(`${p}.source`, l.source);
    stepNo(l.from_step, `${p}.from_step`); stepList(l.ghost, `${p}.ghost`); stepList(l.hidden, `${p}.hidden`);
    linkIds.add(l.id);
    const where = flat ? `use a ${T.noun} id from nodes[]` : 'use an existing node.port from nodes[].ports, or a plain node id when the node lists no ports';
    ok(portOf(l.from), `${p}.from`, flat ? `unknown ${T.noun} "${l.from}"` : `unknown port "${l.from}"`, where);
    ok(portOf(l.to), `${p}.to`, flat ? `unknown ${T.noun} "${l.to}"` : `unknown port "${l.to}"`, where);
    ok(l.label === undefined || (typeof l.label === 'string' && textWidth(l.label, 12) <= 220), `${p}.label`, 'must be a short string', 'use at most about 28 characters');
    ok(hasKey(edgeKinds, l.kind), `${p}.kind`, 'unknown edge kind', `add it to edgeKinds or use ${Object.keys(edgeKinds).join(', ')}`);
    if (!flat) for (const end of ['from', 'to']) l[end] = l[end].replace(/\.[EWNS]:/, '.');
    const declared = JSON.stringify([l.from, l.to, l.kind]);
    ok(seq || !linkKeys.has(declared), p, `link ${l.from} -> ${l.to} (${l.kind}) is declared more than once`, 'delete the repeat, or give it another kind if it means something else');
    linkKeys.add(declared);
    T.link?.(l, s, p, ok);
    const acts = Array.isArray(l.activate) ? l.activate : l.activate !== undefined ? [l.activate] : [];
    acts.forEach((a, k) => ok(ids.has(a), `${p}.activate${Array.isArray(l.activate) ? `[${k}]` : ''}`, `unknown ${T.noun} "${a}"`, `use a ${T.noun} id from nodes[]`));
  });
  const frameIds = new Set();
  (s.frames || []).forEach((f, i) => {
    const p = `$.frames[${i}]`;
    ok(typeof f.id === 'string' && !frameIds.has(f.id), `${p}.id`, 'missing or duplicate frame id', 'use a unique string id');
    frameIds.add(f.id);
    ok(['alt', 'loop', 'opt'].includes(f.kind), `${p}.kind`, `unknown frame kind "${f.kind}"`, 'use alt, loop or opt');
    ok(f.label === undefined || typeof f.label === 'string', `${p}.label`, 'must be a string', 'use a short string or omit it');
    ok(Array.isArray(f.messages) && f.messages.length, `${p}.messages`, 'needs at least one message id', 'list the link ids the frame wraps');
    (f.messages || []).forEach((id, k) => ok(linkIds.has(id), `${p}.messages[${k}]`, `unknown message "${id}"`, 'use an id from links[]'));
    ok(f.from_step === undefined || (Number.isInteger(f.from_step) && f.from_step >= 1), `${p}.from_step`, 'must be a step number', 'use a step number from 1 upward or omit it');
  });
  const seenGroups = new Set();
  (s.groups || []).forEach((g, i) => {
    const p = `$.groups[${i}]`;
    ok(typeof g.id === 'string', `${p}.id`, 'must be a string', 'add a unique group id');
    ok(g.id !== '__proto__', `${p}.id`, 'the id __proto__ cannot name a boundary', 'rename the boundary, for example to proto-group');
    checkIcon(`${p}.icon`, g.icon);
    ok(g.title === undefined || typeof g.title === 'string', `${p}.title`, 'must be a string', 'use a short title or omit it');
    stepNo(g.from, `${p}.from`); stepList(g.hidden, `${p}.hidden`);
    ok(!seenGroups.has(g.id), `${p}.id`, `duplicate group id "${g.id}"`, 'give each group its own id');
    seenGroups.add(g.id);
    ok(!g.spanLayers || g.layer === undefined, `${p}.layer`, 'a layer-spanning group needs no layer', 'remove layer or set spanLayers false');
    ok(g.gapNode === undefined || (typeof g.gapNode === 'number' && g.gapNode > 0), `${p}.gapNode`, 'must be a positive number', 'use a positive row gap or omit it');
    ok(g.gapLayer === undefined || (Number.isFinite(g.gapLayer) && g.gapLayer > 0), `${p}.gapLayer`, 'must be a positive number', 'use a positive column gap or omit it');
    ok(g.padBottom === undefined || (typeof g.padBottom === 'number' && g.padBottom >= 0), `${p}.padBottom`, 'must be a non-negative number', 'use a padding number or omit it');
    if (!g.spanLayers) ok(Number.isInteger(g.layer) && g.layer >= 0, `${p}.layer`, 'must be a non-negative integer', 'set the group layer hint');
    const members = [...s.nodes.filter((n) => n.group === g.id), ...(s.groups || []).filter((c) => c.parent === g.id)];
    ok(members.length, `${p}.id`, 'no nodes belong to this group', 'set group on at least one node or delete the group');
  });
  const warnings = [...unknown], warn = (path, problem, fix) => { const [p, m] = place(path, problem); warnings.push({ path: p, problem: m, fix }); };
  const resolveJourney = journeyResolver(s.links, portOf, T.reversed, ok, warn);
  const nodeById = new Map(s.nodes.map((n) => [n.id, n]));
  s.steps.forEach((st, i) => {
    const p = `$.steps[${i}]`;
    // A node exists at a step from its first step on, while it is ghosted, or when the step's own
    // appear/ghost lists include it for that step.
    const present = (id) => { const n = nodeById.get(id);
      return !n || (n.from || 1) <= i + 1 || (n.ghost || []).includes(i + 1)
        || (st.appear || []).includes(id) || (st.ghost || []).includes(id); };
    const absent = (id) => [`node "${id}" does not exist at step ${i + 1}`, `set its from to ${i + 1} or earlier, or add ${i + 1} to its ghost list`];
    ok(typeof st.title === 'string' && typeof st.caption === 'string', `${p}`, 'title and caption are required strings', 'add both');
    const jids = new Set();
    (st.journeys || []).forEach((j, k) => {
      const q = `${p}.journeys[${k}]`;
      ok(typeof j.id === 'string' && !jids.has(j.id), `${q}.id`, 'missing or duplicate journey id', 'use a unique id within the step');
      ok(hasKey(traffic, j.kind), `${q}.kind`, 'unknown traffic kind', `add it to traffic or use ${Object.keys(traffic).join(', ')}`);
      ok(j.reply === undefined || hasKey(traffic, j.reply), `${q}.reply`, 'unknown traffic kind', 'use a key from traffic');
      for (const flag of ['roundTrip', 'fizzle', 'optional']) ok(j[flag] === undefined || typeof j[flag] === 'boolean',
        `${q}.${flag}`, 'must be a boolean', 'use true or false, or omit it');
      for (const map of ['via', 'replyVia']) {
        ok(j[map] === undefined || obj(j[map]), `${q}.${map}`, 'must be an object', 'map an edgeKind key to a traffic key');
        for (const [ek, tk] of Object.entries(j[map] || {})) ok(hasKey(edgeKinds, ek) && hasKey(traffic, tk),
          `${q}.${map}.${ek}`, 'unknown edge kind or traffic kind', 'map an edgeKind key to a traffic key');
      }
      if (j.links === undefined) {
        ok(Array.isArray(j.route) && j.route.length >= 2, `${q}.route`, 'needs at least two node ids', 'list ordered node ids for the hops, or use links');
        j.route.forEach((id, h) => ok(ids.has(id), `${q}.route[${h}]`, `unknown node "${id}"`, 'use an id from nodes[]'));
        j.route.forEach((id, h) => ok(present(id), `${q}.route[${h}]`, ...absent(id)));
      }
      j.hops = resolveJourney(j, q, i + 1, present);
      const m = typeof j.at === 'string' && /^([\w-]+)\.(start|turn|end)$/.exec(j.at);
      ok(Number.isFinite(j.at) || (m && jids.has(m[1])), `${q}.at`, `bad timing reference "${j.at}"`,
        'use seconds or an earlier journey id plus .start/.turn/.end');
      jids.add(j.id);
      ok(j.offset === undefined || Number.isFinite(j.offset), `${q}.offset`, 'must be a number of seconds', 'use seconds like 0.4 or omit it');
    });
    (st.chips || []).forEach((c, k) => {
      const q = `${p}.chips[${k}]`;
      ok(ids.has(c.node), `${q}.node`, 'unknown node', 'use an id from nodes[]');
      ok(present(c.node), `${q}.node`, ...absent(c.node));
      ok(c.tone === undefined || TONES.includes(c.tone), `${q}.tone`, `unknown tone "${c.tone}"`, `use one of ${TONES.join(', ')} or omit it`);
      ok(typeof c.text === 'string' && textWidth(c.text, 12) <= 240, `${q}.text`, 'chip text is too long for a status pill', 'shorten it to at most about 30 characters');
      ok(c.offset === undefined || Number.isFinite(c.offset), `${q}.offset`, 'must be a number of seconds', 'use seconds like 0.4 or omit it');
      ok(Number.isFinite(c.dur) && c.dur > 0, `${q}.dur`, 'must be a positive number', 'set a duration in seconds');
      const m = typeof c.at === 'string' && /^([\w-]+)\.(start|turn|end)$/.exec(c.at);
      ok(Number.isFinite(c.at) || (m && jids.has(m[1])), `${q}.at`, `bad timing reference "${c.at}"`, 'use seconds or a journey id plus .start/.turn/.end');
    });
    ok(st.focus === undefined || typeof st.focus === 'boolean', `${p}.focus`, 'must be true or false', 'use focus: true to dim what no journey of the step touches, or omit it');
    // Checkpoints: named, seekable moments in a step (the page shows them under the scrub bar and highlights the one playing).
    ok((st.checkpoints || []).length <= 6, `${p}.checkpoints`, `${(st.checkpoints || []).length} checkpoints; more than 6 do not fit one row`, 'keep the 3-5 moments a reader needs, or split the step');
    (st.checkpoints || []).forEach((c, k) => {
      const q = `${p}.checkpoints[${k}]`;
      ok(typeof c.label === 'string' && c.label.trim() && textWidth(c.label, 12) <= 200, `${q}.label`, 'must be a short non-empty string (about 28 characters)', 'name the moment in a few words, such as "Tools, if needed"');
      ok(c.offset === undefined || Number.isFinite(c.offset), `${q}.offset`, 'must be a number of seconds', 'use seconds like 0.4 or omit it');
      ok(c.optional === undefined || typeof c.optional === 'boolean', `${q}.optional`, 'must be true or false', 'use optional: true for a moment that happens only sometimes, or omit it');
      const m = typeof c.at === 'string' && /^([\w-]+)\.(start|turn|end)$/.exec(c.at);
      ok(Number.isFinite(c.at) || (m && jids.has(m[1])), `${q}.at`, `bad timing reference "${c.at}"`, 'use seconds or a journey id plus .start/.turn/.end');
    });
    for (const key of ['appear', 'ghost']) (st[key] || []).forEach((id, k) => ok(ids.has(id), `${p}.${key}[${k}]`, 'unknown node', 'use an id from nodes[]'));
    for (const [id, b] of Object.entries(st.badges || {})) {
      ok(ids.has(id), `${p}.badges.${id}`, 'unknown node', 'use an id from nodes[]');
      ok(present(id), `${p}.badges.${id}`, ...absent(id));
      ok(Object.hasOwn(BADGES, b), `${p}.badges.${id}`, `unknown badge "${b}"`, `use ${Object.keys(BADGES).join(', ')}`);
    }
  });
  (s.checklist || []).forEach((c, i) => {
    ok(Number.isInteger(c.step) && c.step >= 1 && c.step <= s.steps.length, `$.checklist[${i}].step`, 'step out of range', 'use a step number between 1 and the number of steps');
    ok(typeof c.label === 'string' && c.label.length, `$.checklist[${i}].label`, 'must be a non-empty string', 'say in a few words what the step adds');
  });
  T.after?.(s, warn);
  checkClosed(s, ok, warn); // after the steps, so a malformed journey fails there first (closed boundaries, sub lines and zoom)
  storyWarnings(s, warn);
  // A part that starts after the last step is drawn only when a step or its own ghost list brings it in. Otherwise no step
  // shows it, and the reader never sees it: advice only.
  const last = s.steps.length, listed = (id, key) => s.steps.some((st) => (st[key] || []).includes(id));
  s.nodes.forEach((n, i) => { if ((n.from || 1) > last && !(n.ghost || []).some((k) => k <= last) && !listed(n.id, 'appear') && !listed(n.id, 'ghost'))
    warn(`$.nodes[${i}]`, `node "${n.id}" starts at step ${n.from} but no step shows it (the spec has ${last} steps)`, `start it at step ${last} or earlier, list it in a step's appear, or give it a ghost step within range`); });
  s.links.forEach((l, i) => { if ((l.from_step || 1) > last && !(l.ghost || []).some((k) => k <= last))
    warn(`$.links[${i}]`, `link "${l.id}" starts at step ${l.from_step} but no step shows it (the spec has ${last} steps)`, `start it at step ${last} or earlier, or give it a ghost step within range`); });
  (s.groups || []).forEach((g, i) => { if ((g.from || 1) > last)
    warn(`$.groups[${i}]`, `group "${g.id}" starts at step ${g.from} but no step shows it (the spec has ${last} steps)`, `start it at step ${last} or earlier`); });
  // hidden (TASK-197): a link or boundary that no step draws, from its own from, its ghost or its hidden list.
  const steps = Array.from({ length: last }, (_, k) => k + 1);
  s.links.forEach((l, i) => { if (l.hidden?.length && !steps.some((k) => !l.hidden.includes(k) && ((l.from_step || 1) <= k || (l.ghost || []).includes(k))))
    warn(`$.links[${i}]`, `link "${l.id}" is not shown in any of the ${last} steps`, 'show it in a step, or delete hidden'); });
  (s.groups || []).forEach((g, i) => { if (g.hidden?.length && !steps.some((k) => k >= (g.from || 1) && !g.hidden.includes(k)))
    warn(`$.groups[${i}]`, `group "${g.id}" is not shown in any of the ${last} steps`, 'show it in a step, or delete hidden'); });
  // Density budgets and unused definitions: advice only, never a failure.
  // A frame is a box from its first to its last message: a message between them that the frame does not list is drawn inside it.
  if (s.diagram === 'sequence') {
    const at = Object.fromEntries(s.links.map((l, i) => [l.id, i]));
    for (const f of s.frames || []) {
      const idx = f.messages.map((m) => at[m]).filter((i) => i !== undefined), lo = Math.min(...idx), hi = Math.max(...idx);
      const stray = s.links.slice(lo, hi + 1).filter((l) => !f.messages.includes(l.id));
      if (stray.length) warn(`$.frames[${(s.frames).indexOf(f)}]`, `frame ${f.id} also covers ${stray.slice(0, 3).map((l) => l.id).join(', ')}${stray.length > 3 ? ' and more' : ''}, which it does not list (messages are drawn in the order of links)`, 'list those messages in the frame, or move the links so the frame messages sit together');
    }
  }
  if (s.direction !== undefined && T.direction === false) warn('$.direction', `${s.diagram} diagrams ignore direction (they always run the same way)`, 'delete direction');
  const budget = s.stories ? { ...T.budget, nodes: 30, links: 50 } : T.budget; // with stories one story's links are drawn at a time
  if (budget.nodes && s.nodes.length > budget.nodes) warn('$.nodes', `${s.nodes.length} nodes is more than ${budget.nodes}; the picture gets hard to read`, 'split the story into two diagrams, or group nodes');
  if (!seq && s.links.length > budget.links) warn('$.links', `${s.links.length} links is more than ${budget.links}`, 'split the diagram or drop minor links');
  if (!s.stories && s.steps.length > 10) warn('$.steps', `${s.steps.length} steps is more than 10; the loop passes 90 s quickly`, 'merge steps or split the diagram');
  // Sequence height: the header row, 36 px per message (52 for a self-message), 22 px of tab band per frame and 34 px
  // per phase, plus 25 px of margin; the stage at 1280x720 is 588 px high. Over that the page opens at natural size.
  if (s.diagram === 'sequence') { // the height estimate is the budget: it counts frames, phases and self-messages, which a message count cannot
    const head = Math.max(0, ...s.nodes.map((n) => (n.size || [0, 0])[1])) + (s.steps.some((st) => (st.chips || []).length) ? 58 : 34);
    const est = head + s.links.reduce((h, l) => h + (l.from === l.to ? 52 : 36), 0) + 22 * (s.frames || []).length + 34 * (s.phases || []).length + 25 - (s.links.length && s.links[s.links.length - 1].from === s.links[s.links.length - 1].to ? 5 : 0); // a closing self-message ends 5 px sooner than its row
    if (est > 588) warn('$.links', `${s.links.length} messages with ${(s.frames || []).length} frames and ${(s.phases || []).length} phases need about ${est} px; the stage shows 588 px, so the page opens at natural size and scrolls`, 'drop a phase (34 px), a frame (22 px) or a message (36 px), or split the story');
  }
  s.steps.forEach((st, i) => { if (st.caption.length > 220) warn(`$.steps[${i}].caption`, `caption is ${st.caption.length} characters; over 220 it takes four lines or more and pushes the picture up`, 'shorten it, or move detail into a later step'); });
  // Overwiring: the same pair drawn as several same-direction wires reads as one wire drawn twice. (An identical
  // from>to>kind repeat already failed above; a sequence exchanges several messages between two participants, and
  // both directions between one pair make a round trip, so sequence diagrams are excluded.)
  if (!seq) {
    const seen = new Map();
    s.links.forEach((l, i) => {
      // Port-qualified ends make the key: two relationships at distinct ports (a state transition and its other
      // event) are different wires; two at the same attachment really do draw on top of each other.
      const k = `${l.from}>${l.to}`, j = seen.get(k);
      if (j) warn(`$.links[${i}]`, `links "${j.id}" and "${l.id}" both run from "${portOf(l.from)}" to "${portOf(l.to)}"; the pair is overwired`, 'keep one link, or route the second hop through another node');
      else seen.set(k, l);
    });
  }
  // A self-loop between two plain node ids shares one corner with the node's other wires and its arrowhead lands on
  // the return arrow of a neighbour: two ports on one side (N or S) keep the loop clear of them.
  if (!T.flat) s.links.forEach((l, i) => {
    if (typeof l.from === 'string' && l.from === l.to && !l.from.includes('.'))
      warn(`$.links[${i}]`, `link "${l.id}" loops "${l.from}" back to itself with no ports; the loop shares a corner with the node's other wires`, `give "${l.from}" two N ports (or two S ports), for example ["N:loop_out","N:loop_in"], and use "${l.from}.loop_out" and "${l.from}.loop_in" as the link ends`);
  });
  // A pair of links running in opposite directions between two plain cards leaves and enters both on the same
  // attachment points, so the two wires, labels and arrowheads land on top of each other.
  if (!T.flat) s.links.forEach((l, i) => {
    const plain = (v) => typeof v === 'string' && !v.includes('.');
    if (!plain(l.from) || !plain(l.to) || l.from === l.to) return;
    const back = s.links.findIndex((m, j) => j < i && m.from === l.to && m.to === l.from);
    if (back >= 0) warn(`$.links[${i}]`, `links "${s.links[back].id}" and "${l.id}" run between "${l.from}" and "${l.to}" in opposite directions with no ports; they share both attachment points`, `give each card two ports on facing sides (for example ["E:go","E:back"] on one and ["W:go_in","W:back_in"] on the other) and name them in both links`);
  });
  const linked = new Set(s.links.flatMap((l) => [portOf(l.from), portOf(l.to)]));
  s.nodes.forEach((n, i) => { if (T.orphans && !linked.has(n.id)) warn(`$.nodes[${i}]`, `node "${n.id}" has no link`, 'connect it or delete it'); });
  const used = { kinds: new Set(s.nodes.map((n) => n.kind)), edgeKinds: new Set(s.links.map((l) => l.kind)),
    traffic: new Set(s.steps.flatMap((st) => (st.journeys || []).flatMap((j) => [j.kind, j.reply, ...Object.values(j.via || {}), ...Object.values(j.replyVia || {})]))) };
  for (const [group, set] of Object.entries(used)) for (const k of Object.keys(s[group] || {}))
    if (!set.has(k)) warn(`$.${group}.${k}`, `${group.replace(/s$/, '')} "${k}" is declared but never used`, 'delete it, or use it');
  if (opts.root) {
    const check = (path, part, label, later) => {
      if (!part.source || isUrl(part.source) || later) return;
      const file = part.source.split('#')[0];
      if (!existsSync(join(opts.root, file))) warnings.push({ path, problem: `${label} source "${file}" no longer exists under ${opts.root}`, fix: 'update source to the new path, or remove it' });
    };
    s.nodes.forEach((n, i) => check(`$.nodes[${i}].source`, n, `node "${n.id}"`, (n.from || 1) > 1));
    s.links.forEach((l, i) => check(`$.links[${i}].source`, l, `link "${l.id}"`, (l.from_step || 1) > 1));
  }
  return calmWarnings(warnings, authored);
}

if (isMain(import.meta.url)) {
  const argv = process.argv.slice(2), json = argv.includes('--json'), ri = argv.indexOf('--root');
  const root = ri >= 0 ? argv[ri + 1] : undefined;
  const files = argv.filter((a, i) => !a.startsWith('--') && (ri < 0 || i !== ri + 1));
  try {
    if (files.length !== 1 || (ri >= 0 && (!root || root.startsWith('--'))) ||
        argv.some((a) => a.startsWith('--') && !['--json', '--root', '--strict'].includes(a)))
      throw new Error('Usage: arch-storyboard validate <spec.json|architecture.json|timeline.json> [--json] [--root DIR] [--strict]');
    const [file] = files;
    const s = parseSpec(file);
    const warnings = validate(s, { root }), strict = argv.includes('--strict');
    if (json) console.log(JSON.stringify(verdict({ ok: !(strict && warnings.length), nodes: s.nodes.length, links: s.links.length, steps: stepTotal(s), warnings }), null, 2));
    else {
      console.log(`${strict && warnings.length ? 'FAILED' : 'OK'} ${file} (${s.nodes.length} nodes, ${s.links.length} links, ${stepTotal(s)} steps)`);
      for (const w of warnings) console.log(`Warning at ${w.path}: ${w.problem}. Fix: ${w.fix}`);
    }
    if (strict && warnings.length) process.exit(1); // for CI: warnings count as failures
  } catch (e) {
    if (json) console.log(JSON.stringify(failure(e), null, 2)); else console.error(e.message);
    process.exit(1);
  }
}
