// TASK-006: semantic validation, by evidence only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const docPath = join(root, 'docs/plans/TASK-006-semantic-rules.md');
const validatorSource = ['validate.mjs', 'journeys.mjs'].map((file) => readFileSync(join(root, 'scripts', file), 'utf8')).join('\n');

const rows = () => {
  assert.ok(existsSync(docPath), 'docs/plans/TASK-006-semantic-rules.md is missing');
  return readFileSync(docPath, 'utf8').split(/\r?\n/)
    .filter((l) => l.startsWith('|') && !/^\|\s*(Rule|-)/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()))
    .filter((cells) => cells.length >= 6);
};

test('TASK-006.1 every archnime rule that maps onto a spec has a row with a status', () => {
  const table = rows();
  assert.ok(table.length >= 12, `expected at least 12 rules, found ${table.length}`);
  for (const [rule, code, , status] of table) {
    assert.ok(rule && code, `a row has no rule or archnime code: ${rule}`);
    assert.ok(['enforced', 'missing'].includes(status), `${rule}: status must be enforced or missing, got "${status}"`);
  }
});

test('TASK-006.1 the archnime rule codes that matter for a storyboard are all listed', () => {
  const codes = rows().map((r) => r[1]).join(' ');
  for (const code of ['duplicate-id', 'unknown-catalog-ref', 'duplicate-wire', 'bad-changed-ref', 'duplicate-boundary-id', 'step-set-unknown-node']) {
    assert.ok(codes.includes(code), `archnime rule ${code} is not listed`);
  }
});

test('TASK-006.1 an enforced row quotes text that really is in the validator', () => {
  for (const [rule, , , status, evidence] of rows().filter((r) => r[3] === 'enforced')) {
    const quoted = evidence.match(/^`(.+)`$/);
    assert.ok(quoted, `${rule}: evidence must be one backticked string from the validator`);
    assert.ok(validatorSource.includes(quoted[1]), `${rule}: "${quoted[1]}" is not in the validator`);
  }
});

test('TASK-006.1 a missing row says whether to add it or skip it, and why', () => {
  for (const [rule, , , , , decision] of rows().filter((r) => r[3] === 'missing')) {
    assert.match(decision, /^(add|skip): .{12,}/, `${rule}: decision must be "add: ..." or "skip: ..." with a reason`);
  }
});

test('TASK-006.1 the archnime-only diagram features are named as out of scope', () => {
  const text = readFileSync(docPath, 'utf8');
  for (const family of ['deployment', 'flow', 'comparison', 'scenarios', 'navigation', 'packages', 'sources', 'density']) {
    assert.match(text, new RegExp(family, 'i'), `the not-applicable list does not mention ${family}`);
  }
});

// TASK-006.2: the rules the table marks "add", each with a failing spec made from an example.
import { validate } from '../scripts/validate.mjs';
const example = (name) => JSON.parse(readFileSync(join(root, `examples/${name}/spec.json`), 'utf8'));
const invalidAt = (spec, path) => assert.throws(() => validate(spec), (e) => {
  assert.ok(e.message.startsWith(`Invalid spec at ${path}`), `expected a failure at ${path}, got: ${e.message}`);
  assert.match(e.message, /Fix: .{8,}/, 'the message must say how to fix it');
  return true;
});

for (const name of ['04-smart-city-agent', '03-building-access-policy']) {
  test(`TASK-006.2 ${name} still validates with every added rule`, () => {
    assert.doesNotThrow(() => validate(example(name)));
  });
}

test('TASK-006.2.1 a node naming an undeclared group fails at the node', () => {
  const spec = example('04-smart-city-agent');
  const i = spec.nodes.findIndex((n) => n.group);
  spec.nodes[i].group = 'no_such_group';
  invalidAt(spec, `$.nodes[${i}].group`);
});

test('TASK-006.2.1 a repeated group id fails at the repeat', () => {
  const spec = example('04-smart-city-agent');
  const at = spec.groups.length;
  spec.groups.push({ ...spec.groups[0] });
  invalidAt(spec, `$.groups[${at}].id`);
});

test('TASK-006.2.2 a link repeated with the same from, to and kind fails at the repeat', () => {
  const spec = example('04-smart-city-agent');
  const at = spec.links.length;
  spec.links.push({ ...spec.links[0], id: 'repeated_link' });
  invalidAt(spec, `$.links[${at}]`);
});

test('TASK-006.2.2 the reverse direction or another kind is not a repeat', () => {
  const spec = example('04-smart-city-agent');
  const [first] = spec.links;
  spec.links.push({ ...first, id: 'reverse_link', from: first.to, to: first.from });
  assert.doesNotThrow(() => validate(spec));
});

test('TASK-006.2.2 a node that lists no ports takes plain link ids; a ported node still needs node.port', () => {
  const free = example('01-monolith-to-services');
  free.nodes.forEach((n) => { delete n.ports; });
  free.links.forEach((l) => { l.from = l.from.split('.')[0]; l.to = l.to.split('.')[0]; });
  assert.doesNotThrow(() => validate(free)); // the build gives every link end its own port
  const mixed = example('01-monolith-to-services');
  mixed.links[0].from = mixed.links[0].from.split('.')[0]; // plain id at a node that lists ports
  invalidAt(mixed, '$.links[0].from');
});

// TASK-006.2.3: a node must exist at the step that uses it; a ghosted node counts as present.
test('TASK-006.2.3 a journey through a node that is not there yet fails at the route entry', () => {
  const spec = example('04-smart-city-agent');
  spec.nodes.find((n) => n.id === 'agent').ghost = []; // agent appears at step 3, step 2 routes through it
  const stepIndex = spec.steps.findIndex((st) => (st.journeys || []).some((j) => j.route.includes('agent')));
  assert.equal(stepIndex, 1, 'the smart city example step 2 is the first step to route through agent');
  const journeyIndex = spec.steps[stepIndex].journeys.findIndex((j) => j.route.includes('agent'));
  const routeIndex = spec.steps[stepIndex].journeys[journeyIndex].route.indexOf('agent');
  invalidAt(spec, `$.steps[${stepIndex}].journeys[${journeyIndex}].route[${routeIndex}]`);
});

test('TASK-006.2.3 a chip on a node that is not there yet fails at the chip', () => {
  const spec = example('04-smart-city-agent');
  spec.steps[0].chips = [...(spec.steps[0].chips || []), { node: 'deleg', text: 'too early', at: 0, dur: 1 }];
  invalidAt(spec, `$.steps[0].chips[${spec.steps[0].chips.length - 1}].node`);
});

test('TASK-006.2.3 a badge on a node that is not there yet fails at the badge', () => {
  const spec = example('04-smart-city-agent');
  spec.steps[0].badges = { ...(spec.steps[0].badges || {}), deleg: 'new' };
  invalidAt(spec, '$.steps[0].badges.deleg');
});

test('TASK-006.2.3 a ghosted node may be used, which is how the smart city example shows what comes next', () => {
  const spec = example('04-smart-city-agent');
  spec.steps[1].chips = [...(spec.steps[1].chips || []), { node: 'agent', text: 'preview', at: 0, dur: 1 }];
  assert.doesNotThrow(() => validate(spec));
});

// TASK-006.2.4: a node's kind is declared, and icon names are known ones.
test('TASK-006.2.4 a typo in a node kind fails at the node, once the spec declares kinds', () => {
  const spec = example('04-smart-city-agent');
  spec.nodes[0].kind = `${spec.nodes[0].kind}_typo`;
  invalidAt(spec, '$.nodes[0].kind');
});

test('TASK-006.2.4 a spec that declares no kinds at all is still accepted', () => {
  const spec = example('03-building-access-policy');
  delete spec.kinds;
  delete spec.badgeRules; // badge rules name kinds, so they go with them
  for (const n of spec.nodes) delete n.icon;
  assert.doesNotThrow(() => validate(spec));
});

test('TASK-006.2.4 an unknown node icon fails at the node', () => {
  const spec = example('04-smart-city-agent');
  const i = spec.nodes.findIndex((n) => n.icon);
  spec.nodes[i].icon = 'no-such-icon';
  invalidAt(spec, `$.nodes[${i}].icon`);
});

test('TASK-006.2.4 an unknown icon on a kind fails at the kind', () => {
  const spec = example('04-smart-city-agent');
  const kind = Object.keys(spec.kinds).find((k) => spec.kinds[k].icon);
  spec.kinds[kind].icon = 'no-such-icon';
  invalidAt(spec, `$.kinds.${kind}.icon`);
});

test('TASK-006.2.4 an unknown icon on a group fails at the group', () => {
  const spec = example('04-smart-city-agent');
  const i = spec.groups.findIndex((g) => g.icon);
  spec.groups[i].icon = 'no-such-icon';
  invalidAt(spec, `$.groups[${i}].icon`);
});

test('TASK-114 the architecture icons database, cloud, user, gear, server and building are accepted', () => {
  for (const icon of ['database', 'cloud', 'user', 'gear', 'server', 'building']) {
    const spec = example('04-smart-city-agent');
    const kind = Object.keys(spec.kinds).find((k) => spec.kinds[k].icon);
    spec.kinds[kind].icon = icon;
    assert.doesNotThrow(() => validate(spec), icon);
  }
  assert.match(readFileSync(join(root, 'assets/icons.txt'), 'utf8'), /<symbol id="i-database"/);
});

// TASK-116: every text that does not fit is reported in one run.
test('all text-fit failures are listed together', () => {
  const s = JSON.parse(readFileSync(new URL('../examples/20-hospital-triage/spec.json', import.meta.url), 'utf8'));
  s.nodes[0].title = 'An extremely long title that cannot fit'; s.nodes[1].title = 'Another extremely long title that cannot fit';
  assert.throws(() => validate(s), (e) => /nodes\[0\]\.title/.test(e.message) && /1 more to fix in the same run: \$\.nodes\[1\]\.title/.test(e.message));
});

// TASK-192: validate, types and a sequence build load no layout engine. A copy with no node_modules proves it.
test('TASK-192 validate, types and a sequence build run in a copy without node_modules', () => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-task192-'));
  try {
    for (const p of ['package.json', 'scripts', 'assets']) cpSync(join(root, p), join(dir, p), { recursive: true });
    mkdirSync(join(dir, 'seq'));
    cpSync(join(root, 'examples/05-refund-process-flow/spec.json'), join(dir, 'flow.json'));
    cpSync(join(root, 'examples/07-checkout-sequence/spec.json'), join(dir, 'seq', 'spec.json'));
    const runs = [
      [join(dir, 'scripts/validate.mjs'), join(dir, 'flow.json')],
      [join(dir, 'scripts/types-cli.mjs')],
      [join(dir, 'scripts/build.mjs'), join(dir, 'seq', 'spec.json'), join(dir, 'seq')],
    ];
    for (const args of runs) {
      const r = spawnSync(process.execPath, args, { encoding: 'utf8' });
      assert.equal(r.status, 0, `${args[0]} exited ${r.status}: ${r.stderr}`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
