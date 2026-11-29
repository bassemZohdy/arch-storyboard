// TASK-006: semantic validation, by evidence only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const docPath = join(root, 'docs/plans/TASK-006-semantic-rules.md');
const validatorSource = readFileSync(join(root, 'scripts/validate.mjs'), 'utf8');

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

test('TASK-006.1 an enforced row quotes text that really is in scripts/validate.mjs', () => {
  for (const [rule, , , status, evidence] of rows().filter((r) => r[3] === 'enforced')) {
    const quoted = evidence.match(/^`(.+)`$/);
    assert.ok(quoted, `${rule}: evidence must be one backticked string from validate.mjs`);
    assert.ok(validatorSource.includes(quoted[1]), `${rule}: "${quoted[1]}" is not in scripts/validate.mjs`);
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
