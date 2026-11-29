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
  const skill = read('skills/arch-storyboard/skills/arch-storyboard/SKILL.md');
  const step1 = skill.split(/\r?\n/).find((l) => /^1\.\s/.test(l)) || '';
  assert.ok(step1.includes('references/interview.md'), 'plugin SKILL.md step 1 does not link the interview');
  assert.ok(existsSync(join(root, 'skills/arch-storyboard/skills/arch-storyboard/references/interview.md')));
});
