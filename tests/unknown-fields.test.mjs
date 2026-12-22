// TASK-172: a key the spec format does not define has no effect, so validate warns with the closest known field.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { closest } from '../scripts/unknown-fields.mjs';
import { TEMPLATES } from '../scripts/types.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bin = join(root, 'bin/arch-storyboard.mjs');
const spec = (n = '01-monolith-to-services') => JSON.parse(readFileSync(join(root, 'examples', n, 'spec.json'), 'utf8'));
const unknown = (s) => validate(s).filter((w) => /^unknown field/.test(w.problem));
const warning = (s, path) => unknown(s).find((w) => w.path === path);
const renameTo = (name) => `rename it to "${name}", or delete it`;
// Adds a misspelled key to `o` after removing the correct one, so the typo is the only candidate left.
const typo = (o, wrong, right) => { delete o[right]; o[wrong] = 1; };

test('a misspelled node field names the closest known field', () => {
  const s = spec(); typo(s.nodes[0], 'grup', 'group');
  const w = warning(s, '$.nodes[0].grup');
  assert.equal(w.problem, 'unknown field "grup"; it has no effect');
  assert.equal(w.fix, renameTo('group'));
});
test('a misspelled link field form_step names from_step', () => {
  const s = spec(); typo(s.links[2], 'form_step', 'from_step');
  const w = warning(s, '$.links[2].form_step');
  assert.equal(w.problem, 'unknown field "form_step"; it has no effect');
  assert.equal(w.fix, renameTo('from_step'));
});
test('a misspelled step field names the closest known field', () => {
  const s = spec('01-monolith-to-services'); typo(s.steps[0], 'chps', 'chips');
  assert.equal(warning(s, '$.steps[0].chps').fix, renameTo('chips'));
});
test('a misspelled journey field names the closest known field', () => {
  const s = spec('07-checkout-sequence'); const j = s.steps.find((st) => st.journeys?.length).journeys[0];
  typo(j, 'rountTrip', 'roundTrip');
  const path = `$.steps[${s.steps.findIndex((st) => st.journeys?.includes(j))}].journeys[0].rountTrip`;
  assert.equal(warning(s, path).fix, renameTo('roundTrip'));
});
test('a misspelled group field names the closest known field', () => {
  const s = spec('14-deployment-regions'); typo(s.groups[0], 'titel', 'title');
  assert.equal(warning(s, '$.groups[0].titel').fix, renameTo('title'));
});
test('a misspelled root field names the closest known field', () => {
  const s = spec(); s.diagrm = 'layered';
  assert.equal(warning(s, '$.diagrm').fix, renameTo('diagram'));
});
test('a misspelled chip field names the closest known field', () => {
  const s = spec(); const st = s.steps.find((x) => x.chips?.length); const c = st.chips[0];
  typo(c, 'tnoe', 'tone');
  assert.equal(warning(s, `$.steps[${s.steps.indexOf(st)}].chips[0].tnoe`).fix, renameTo('tone'));
});
test('a misspelled checkpoint field names the closest known field', () => {
  const s = spec('40-chat-agent'); const st = s.steps.find((x) => x.checkpoints?.length);
  typo(st.checkpoints[0], 'optinal', 'optional');
  assert.equal(warning(s, `$.steps[${s.steps.indexOf(st)}].checkpoints[0].optinal`).fix, renameTo('optional'));
});
test('misspelled entries in kinds, traffic and edgeKinds name the closest known field', () => {
  const s = spec('07-checkout-sequence');
  const k = Object.keys(s.kinds)[0]; typo(s.kinds[k], 'ligth', 'light');
  const t = Object.keys(s.traffic)[0]; typo(s.traffic[t], 'trial', 'trail');
  const e = Object.keys(s.edgeKinds)[0]; typo(s.edgeKinds[e], 'dsh', 'dash');
  assert.equal(warning(s, `$.kinds.${k}.ligth`).fix, renameTo('light'));
  assert.equal(warning(s, `$.traffic.${t}.trial`).fix, renameTo('trail'));
  assert.equal(warning(s, `$.edgeKinds.${e}.dsh`).fix, renameTo('dash'));
});
test('an extra key in a legend item, badge rule or checklist entry lists the fields it accepts', () => {
  const s = spec('01-monolith-to-services');
  s.legend = [{ kind: Object.keys(s.traffic)[0], label: 'Request', titel: 'x' }];
  s.badgeRules = [{ from: 2, kinds: [Object.keys(s.kinds)[0]], badge: 'new', fro: 1 }];
  s.checklist = [{ step: 1, label: 'Start', titel: 'x' }];
  const legend = unknown(s).find((w) => w.path === '$.legend[0].titel');
  assert.ok(legend && legend.fix === 'delete it; the fields this accepts are kind, label', legend?.fix);
  assert.ok(unknown(s).find((w) => w.path === '$.badgeRules[0].fro').fix.includes('kinds, badge'));
  assert.ok(unknown(s).find((w) => w.path === '$.checklist[0].titel').fix.startsWith('delete it; the fields this accepts are step, label'));
});
test('a field with no close match is deleted, and the fix lists the known names', () => {
  const s = spec(); s.nodes[0].zzqqxx = 1;
  const w = warning(s, '$.nodes[0].zzqqxx');
  assert.match(w.fix, /^delete it; the fields this accepts are id, kind, title/);
  assert.ok(!w.fix.includes('rename'));
});
test('a camel-case or capitalised key finds its snake-case or lower-case field', () => {
  const s = spec('07-checkout-sequence'); const l = s.links[1]; delete l.from_step; l.fromStep = 2;
  assert.equal(warning(s, '$.links[1].fromStep').fix, renameTo('from_step'));
  const n = spec(); delete n.nodes[0].from; n.nodes[0].From = 2;
  assert.equal(warning(n, '$.nodes[0].From').fix, renameTo('from'));
});
test('a misspelled key never suggests a field the object already has', () => {
  const s = spec('07-checkout-sequence'); s.links[1].from_step = 1; s.links[1].form_step = 1;
  const w = warning(s, '$.links[1].form_step');
  assert.ok(!w.fix.includes('"from_step"'), w.fix);
  assert.match(w.fix, /^delete it; the fields this accepts are /);
});
test('closest() counts a swapped pair as one edit and breaks ties by schema order', () => {
  assert.equal(closest('form_step', ['from_step', 'to']), 'from_step');
  assert.equal(closest('fromStep', ['from_step']), 'from_step');
  assert.equal(closest('From', ['from']), 'from');
  assert.equal(closest('zzqq', ['from', 'to']), null);
  assert.equal(closest('ab', ['ac', 'ad']), 'ac');
  assert.equal(closest('ab', ['ba']), 'ba');
});
test('$schema and $comment keys are never reported', () => {
  const s = spec(); s.$schema = 'x'; s.nodes[0].$comment = 'why this node';
  assert.deepEqual(unknown(s), []);
});
test('user-defined names in kinds, edgeKinds, theme and badges are not reported', () => {
  const s = spec();
  s.kinds['read-model'] = { color: '#112233' };
  s.edgeKinds.custom = { color: '#112233', light: '#ffffff' };
  s.theme = { bg: '#000000', line: '#111111' };
  s.nodes[0].badges = { 2: 'new' };
  assert.deepEqual(unknown(s), []);
});
test('fields the code reads but the schema used to omit (light, titleTop) are not reported', () => {
  const s = spec('14-deployment-regions'); s.groups[0].titleTop = true;
  const k = Object.keys(s.kinds)[0]; s.kinds[k].light = '#ffffff';
  assert.deepEqual(unknown(s), []);
});
test('prototype-like keys are reported as unknown and never crash the check', () => {
  const s = spec(); const n = s.nodes[0];
  Object.defineProperty(n, '__proto__', { value: 1, enumerable: true, configurable: true, writable: true });
  n.constructor = 1; n.toString = 1;
  const paths = unknown(s).map((w) => w.path);
  for (const k of ['__proto__', 'constructor', 'toString']) assert.ok(paths.includes(`$.nodes[0].${k}`), k);
});
test('a field that already fails keeps failing with the same message', () => {
  const s = spec(); s.nodes[0].x = 10;
  assert.throws(() => validate(s), /Invalid spec at \$\.nodes\[0\]\.x: specs contain no coordinates\./);
});
test('a spec edited after one validation is read again on the next', () => {
  const s = spec(); assert.deepEqual(unknown(s), []);
  s.nodes[0].grup = 'x';
  assert.ok(warning(s, '$.nodes[0].grup'));
});
test('validate --strict exits 1 and names the misspelled field; without --strict it passes', () => {
  const s = spec(); typo(s.links[0], 'form_step', 'from_step');
  const dir = mkdtempSync(join(tmpdir(), 'unknown-fields-'));
  const file = join(dir, 'spec.json');
  writeFileSync(file, JSON.stringify(s));
  const strict = spawnSync(process.execPath, [bin, 'validate', file, '--strict'], { encoding: 'utf8' });
  assert.equal(strict.status, 1, strict.stdout + strict.stderr);
  assert.match(strict.stdout, /FAILED/);
  assert.match(strict.stdout, /Warning at \$\.links\[0\]\.form_step: unknown field "form_step"; it has no effect\. Fix: rename it to "from_step", or delete it/);
  const plain = spawnSync(process.execPath, [bin, 'validate', file], { encoding: 'utf8' });
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /form_step/);
});
test('the starter spec of every diagram type validates with no warning', () => {
  const dir = mkdtempSync(join(tmpdir(), 'starter-'));
  for (const name of Object.keys(TEMPLATES)) {
    const file = join(dir, `${name}.json`);
    const made = spawnSync(process.execPath, [bin, 'init', name, file], { encoding: 'utf8' });
    assert.equal(made.status, 0, `${name}: ${made.stderr}`);
    const checked = spawnSync(process.execPath, [bin, 'validate', file, '--strict'], { encoding: 'utf8' });
    assert.equal(checked.status, 0, `${name}: ${checked.stdout}`);
  }
});
