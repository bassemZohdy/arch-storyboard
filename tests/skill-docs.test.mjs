// TASK-005: the interview reference settles the story before a spec is written.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('TASK-005 references/interview.md exists and covers the six topics', () => {
  assert.ok(existsSync(join(root, 'references/interview.md')), 'references/interview.md is missing');
  const text = read('references/interview.md');
  const topics = {
    entities: /entit(?:y|ies)/i, 'current state': /current/i, 'target state': /target/i,
    steps: /\bsteps?\b/i, 'traffic kinds': /traffic kinds?/i, badges: /badges?/i, 'chip wording': /chip wording/i,
  };
  for (const [name, re] of Object.entries(topics)) assert.match(text, re, `interview.md does not cover ${name}`);
});

test('TASK-005 each topic maps to the spec fields it fills', () => {
  const text = read('references/interview.md');
  for (const field of ['newAt', 'ghost', 'badgeRules', 'traffic', 'legend', 'chips', 'tone', 'caption']) {
    assert.ok(text.includes(field), `interview.md never names the spec field ${field}`);
  }
});

test('TASK-005 SKILL.md step 1 links the interview and stays within 150 lines', () => {
  const skill = read('SKILL.md');
  const step1 = skill.split(/\r?\n/).find((l) => /^1\.\s/.test(l)) || '';
  assert.ok(step1.includes('references/interview.md'), 'step 1 does not link references/interview.md');
  assert.ok(skill.split(/\r?\n/).length <= 150, 'SKILL.md is over the 150-line limit in RESULT.md');
});

test('TASK-005 the Claude plugin skill links it too, and the generated copy exists', () => {
  const skill = read('skills/arch-storyboard/skills/arch-storyboard/references/workflow.md');
  const step1 = skill.split(/\r?\n/).find((l) => /^1\.\s/.test(l)) || '';
  assert.ok(step1.includes('references/interview.md'), 'plugin workflow step 1 does not link the interview');
  assert.ok(existsSync(join(root, 'skills/arch-storyboard/skills/arch-storyboard/references/interview.md')));
});

// TASK-008: both SKILL.md files document the export command.
const pkg = JSON.parse(read('package.json'));

test('TASK-008 root SKILL.md documents export and stays within 150 lines', () => {
  const skill = read('SKILL.md');
  assert.match(skill, /scripts\/export\.mjs/, 'root SKILL.md does not name scripts/export.mjs');
  assert.match(skill, /step-N\.svg|one standalone SVG per step/i, 'root SKILL.md does not say what export writes');
  assert.match(skill, /--png/, 'root SKILL.md does not mention --png');
  assert.ok(skill.split(/\r?\n/).length <= 150, 'SKILL.md is over the 150-line limit');
});

test('TASK-008 the plugin SKILL.md documents export through the pinned package runner call', () => {
  const skill = ['SKILL.md', 'references/running.md', 'references/workflow.md'].map((f) => read(`skills/arch-storyboard/skills/arch-storyboard/${f}`)).join('\n');
  assert.ok(skill.includes('`arch-storyboard export spec.json svg/`'), 'export command missing');
  assert.ok(skill.includes(`exactly version ${pkg.version}`), 'version pin missing');
  assert.match(skill, /png option/, 'plugin SKILL.md does not mention the png option');
  assert.doesNotMatch(skill, /scripts\//, 'plugin SKILL.md names a scripts/ path it does not ship');
  assert.match(skill, /ask before adding/i, 'plugin SKILL.md must keep asking before adding Python or Chrome');
});

test('TASK-008 the opencode copy of the skill matches the root', () => {
  assert.equal(read('plugins/opencode/skill/SKILL.md'), read('SKILL.md'));
});

// TASK-009: RESULT.md keeps its measurements but no longer calls export and the plugin wrappers out of scope.
test('TASK-009 RESULT.md no longer lists SVG/PNG export and plugin manifests as out of scope', () => {
  const text = read('docs/RESULT.md');
  assert.doesNotMatch(text, /SVG\/PNG\/GIF export, editor UI, multiple diagram types, plugin manifests — all out of scope and not added/);
  const row = text.split(/\r?\n/).find((l) => l.startsWith('| 18 |')) || '';
  assert.match(row, /after this run|since this run/i, 'row 18 must say the later additions came after the measured run');
});

test('TASK-009 RESULT.md says SVG and PNG export and the provider plugins exist and names their tests', () => {
  const text = read('docs/RESULT.md');
  assert.match(text, /per-step SVG and PNG export/i);
  assert.match(text, /provider plugin/i);
  assert.ok(text.includes('tests/export.test.mjs'), 'does not name tests/export.test.mjs');
  assert.ok(text.includes('tests/plugin-folder.test.mjs'), 'does not name tests/plugin-folder.test.mjs');
});

test('the editor UI stays out of scope and GIF export is in, the same in every doc; flows, state machines and sequence diagrams are in', () => {
  assert.match(read('docs/RESULT.md'), /An editor UI[^\n]*out of scope/);
  // scripts/gif.py ships, so no doc may still list GIF export as out of scope or not planned.
  for (const f of ['README.md', 'TODO.md', 'docs/plans/PROJECT.md', 'docs/RESULT.md', 'references/quality-gates.md']) assert.doesNotMatch(read(f), /(video or GIF export|GIF and video export|GIF export and an editor UI)/, f);
  assert.match(read('README.md'), /animated GIF of the whole loop/);
  for (const f of ['SKILL.md', 'skills/arch-storyboard/skills/arch-storyboard/SKILL.md']) assert.match(read(f), /state machines and sequence diagrams/);
});

// TASK-176: CI runs the gates in three engines, so the skill may not say that only Chrome is tested.
test('TASK-176 the skill docs name the tested browsers and what is still untested', () => {
  for (const f of ['SKILL.md', 'skills/arch-storyboard/skills/arch-storyboard/SKILL.md', 'references/quality-gates.md']) {
    const text = read(f);
    assert.match(text, /Firefox and (?:in )?WebKit/, `${f} does not name Firefox and WebKit`);
    assert.match(text, /Safari itself[^.]*not tested/, `${f} does not say that Safari itself is untested`);
    assert.doesNotMatch(text, /other browsers are not tested|headless Chrome only/, f);
  }
});

test('the skill description names every diagram family, so it triggers for them', () => {
  const d = read('SKILL.md').split('\n').find((l) => l.startsWith('description:'));
  for (const w of ['architecture', 'state machines', 'sequence', 'timelines', 'entity-relationship', 'class', 'swimlanes', 'deployment', 'mind maps']) assert.ok(d.includes(w), w);
  assert.ok(d.length < 1024, 'description stays under 1024 characters');
});
