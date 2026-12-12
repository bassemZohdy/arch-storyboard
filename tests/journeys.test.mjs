import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validate } from '../scripts/validate.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(import.meta.dirname, '..');
const example = (name = '01-monolith-to-services') => JSON.parse(readFileSync(join(root, 'examples', name, 'spec.json'), 'utf8'));
function build(s) {
  const dir = mkdtempSync(join(tmpdir(), 'asb-hop-')), file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(s));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), file, dir]);
  return bakedData(readFileSync(join(dir, 'index.html'), 'utf8'));
}

test('policy requests and replies use their own wires, regardless of declaration order', () => {
  const s = example('03-building-access-policy');
  for (const steps of [build(s).steps, build({ ...s, links: s.links.toReversed() }).steps]) {
    const hops = (i, id) => steps[i].journeys.find((j) => j.id === id).hops;
    assert.deepEqual(hops(1, 'p1'), [['a_p', 1]]);
    assert.deepEqual(hops(3, 'r2'), [['p_a', 1]]);
  }
  const lane = build(example('13-support-handoff'));
  assert.deepEqual(lane.steps[2].journeys[0].hops.at(-1), ['l8', 1]);
});

test('a route can travel a visible reverse link but cannot use a hidden one', () => {
  const s = example();
  s.links[0].from_step = 2;
  assert.throws(() => validate(s), /journeys\[0\].route\[1\]: no visible link.*Fix:/);
  s.links.push({ id: 'back', from: 'door.in', to: 'web.out', kind: 'front' });
  validate(s);
  assert.deepEqual(s.steps[0].journeys[0].hops[0], ['back', -1]);
  assert.deepEqual(s.steps[1].journeys[0].hops[0], ['w_d', 1]);
});

test('explicit journeys require their link and endpoints, including step-level previews', () => {
  const s = example('08-release-pipeline'), j = s.steps[0].journeys[0];
  j.links = ['l7'];
  assert.throws(() => validate(s), /links\[0\]: node "alerts".*step 1.*Fix:/);
  s.steps[0].appear = ['alerts'];
  assert.throws(() => validate(s), /links\[0\]: link "l7" is hidden.*Fix:/);
  s.links.find((l) => l.id === 'l7').ghost = [1];
  validate(s);
  assert.deepEqual(j.hops, [['l7', 1]]);
});

test('ambiguous routes warn and explicit link ids disambiguate', () => {
  const s = example();
  s.links.push({ ...s.links[0], kind: 'legacy', id: 'other' });
  assert.ok(validate(s).some((w) => w.path === '$.steps[0].journeys[0].route[1]' && w.fix.includes('journey.links')));
  const j = s.steps[0].journeys[0];
  delete j.route;
  j.links = ['other'];
  validate(s);
  assert.deepEqual(j.hops, [['other', 1]]);
});

test('explicit class journeys follow the authored direction when UML layout flips a link', () => {
  const s = example('12-payment-classes');
  s.steps.at(-1).journeys = [{ id: 'payment', at: 0, links: ['b_p'], kind: 'call' }];
  const data = build(s);
  assert.equal(data.edges.find((e) => e.id === 'b_p').a, 'payment');
  assert.deepEqual(data.steps.at(-1).journeys[0].hops, [['b_p', -1]]);
});

test('self timing references, wrong flag types and undeclared traffic fail at the journey field', () => {
  for (const [field, value] of [['at', 'a.end'], ['at', ['a.start']], ['kind', 'constructor'], ['roundTrip', 'false'], ['via', []]]) {
    const s = example();
    s.steps[0].journeys[0][field] = value;
    assert.throws(() => validate(s), (e) => e.message.startsWith('Invalid spec at $.steps[0].journeys[0].' + field + ':') && e.message.includes('Fix:'));
  }
});

test('a side-qualified port builds like a short name, invalid references never reach ELK', () => {
  const s = example();
  const port = s.nodes[0].ports.find((p) => p.endsWith(':out'));
  s.links[0].from = 'web.' + port;
  assert.equal(build(s).edges[0].a, 'web');
  for (const bad of ['web.out.extra', ['web.out'], 'web.']) {
    s.links[0].from = bad;
    assert.throws(() => validate(s), /links\[0\].from: unknown port/);
  }
});
