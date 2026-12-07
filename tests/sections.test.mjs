// TASK-043: sectioned nodes (a title, then blocks of lines separated by rules).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { bakedData } from '../scripts/export.mjs';
import { autoSize, contentHeight } from '../scripts/sections.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = () => JSON.parse(readFileSync(join(root, 'examples/01-monolith-to-services/spec.json'), 'utf8'));
const withSections = () => { const s = base(); Object.assign(s.nodes[1], { sub: [], size: [170, 120], sections: [{ lines: ['id PK', 'email'] }, { title: 'METHODS', lines: ['save()'] }] }); return s; };
const build = (s) => { const dir = mkdtempSync(join(tmpdir(), 'asb-sec-')); writeFileSync(join(dir, 's.json'), JSON.stringify(s));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(dir, 's.json'), dir]); return bakedData(readFileSync(join(dir, 'index.html'), 'utf8')); };

test('a sectioned node bakes its lines in order with one rule per section, all inside the box', () => {
  const data = build(withSections()), n = data.nodes[1];
  assert.deepEqual(n.lines.map((l) => l.text), [n.title, 'id PK', 'email', 'METHODS', 'save()']);
  assert.equal(n.rules.length, 2);
  for (const l of n.lines) assert.ok(l.y > 0 && l.y < n.h, `${l.text} at ${l.y} is outside 0..${n.h}`);
  for (const y of n.rules) assert.ok(y > 0 && y < n.h);
  assert.ok(n.rules[0] < n.lines[1].y && n.lines[2].y < n.rules[1], 'a rule sits between the blocks');
});
test('a plain node bakes no rules', () => assert.equal(build(base()).nodes[0].rules, undefined));
test('the size follows the text when a sectioned node gives none', () => {
  const s = withSections(); delete s.nodes[1].size; validate(s);
  assert.deepEqual(s.nodes[1].size, autoSize(s.nodes[1])); assert.equal(s.nodes[1].size[1], contentHeight(s.nodes[1]) + 16);
});
test('the validator names a section line that is too long, and a section that is not shaped right', () => {
  const s = withSections(); s.nodes[1].sections[0].lines[1] = 'a very long attribute name that cannot fit the box';
  assert.throws(() => validate(s), /\$\.nodes\[1\]\.sections\[0\]\.lines\[1\]: needs \d+ px but \d+ px fit/);
  const t = withSections(); t.nodes[1].sections[0] = { lines: 'id' };
  assert.throws(() => validate(t), /\$\.nodes\[1\]\.sections/);
  const u = withSections(); u.nodes[1].size = [170, 50];
  assert.throws(() => validate(u), /text is taller than the card/);
});
