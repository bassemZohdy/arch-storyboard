// TASK-142: only cards, boundary headers and controls take clicks. Wires, trails, packets, chips and link labels
// are decoration: one lying over a boundary's fold button would block the click (verify.py timed out on it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts/style.css'), 'utf8');
test('decoration layers do not take pointer events', () => {
  for (const id of ['L-edges', 'L-trail', 'L-packets', 'L-chips']) assert.match(css, new RegExp(`#${id}[^{]*\\{[^}]*pointer-events:none`), id);
  assert.match(css, /\.edge \.lb,\.edge \.lbg\{pointer-events:none\}/);
});
