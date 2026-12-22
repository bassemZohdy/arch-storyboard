// FEAT-068: arch-storyboard fmt puts a spec in reading order, changes no content and is idempotent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { format } from '../scripts/fmt.mjs';

const bin = (...a) => spawnSync(process.execPath, [join(import.meta.dirname, '../bin/arch-storyboard.mjs'), ...a], { encoding: 'utf8' });
const messy = JSON.stringify({ steps: [{ title: 't', caption: 'c' }], nodes: [{ title: 'A', kind: 'k', id: 'a' }], title: 'T', version: 1, links: [] });

test('top-level keys and item keys come out in reading order, content unchanged', () => {
  const out = format(messy), o = JSON.parse(out);
  assert.deepEqual(Object.keys(o), ['version', 'title', 'nodes', 'links', 'steps']);
  assert.deepEqual(Object.keys(o.nodes[0]), ['id', 'kind', 'title']);
  assert.deepEqual(o, JSON.parse(messy)); assert.ok(out.endsWith('}\n'));
  assert.equal(format(out), out, 'idempotent');
});
test('--check fails on an unformatted file and passes after fmt', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'asb-fmt-')), 's.json'); writeFileSync(f, messy);
  assert.equal(bin('fmt', f, '--check').status, 1);
  assert.equal(bin('fmt', f).status, 0);
  assert.equal(bin('fmt', f, '--check').status, 0);
  assert.equal(readFileSync(f, 'utf8'), format(messy));
});
test('a file that is not JSON exits 1 and names the fix', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'asb-fmt-')), 's.json'); writeFileSync(f, '{nope');
  const r = bin('fmt', f); assert.equal(r.status, 1); assert.match(r.stderr, /Fix: make the file valid JSON/);
});

test('a typo in --check or a non-object input cannot overwrite the file', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'asb-fmt-')), 's.json');
  for (const [input, ...args] of [[messy, '--chek'], [messy, '--check', 'extra'], ['[1,2]'], ['"abc"']]) {
    writeFileSync(f, input);
    assert.notEqual(bin('fmt', f, ...args).status, 0);
    assert.equal(readFileSync(f, 'utf8'), input);
  }
});
test('--check treats CRLF and LF as the same; writing keeps LF', () => {
  const f = join(mkdtempSync(join(tmpdir(), 'asb-fmt-')), 's.json');
  writeFileSync(f, format(messy).replace(/\n/g, '\r\n'));
  assert.equal(bin('fmt', f, '--check').status, 0, 'a CRLF checkout of a formatted file passes');
  assert.equal(bin('fmt', f).status, 0);
  assert.equal(readFileSync(f, 'utf8'), format(messy), 'written with LF');
});
