// The build is deterministic (same spec, same bytes) and the page is offline: no external references.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const build = (spec) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-det-'));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), spec, dir]);
  return join(dir, 'index.html');
};
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

test('two builds of the same spec produce byte-identical pages', () => {
  const spec = join(root, 'examples/03-building-access-policy/spec.json'); // groups, a cycle, ports
  assert.equal(sha(build(spec)), sha(build(spec)));
});

test('every built page is self-contained: no external src/href or url() reference', () => {
  for (const name of readdirSync(join(root, 'examples'))) {
    const html = readFileSync(build(join(root, 'examples', name, 'spec.json')), 'utf8');
    const checkedIn = readFileSync(join(root, 'examples', name, 'index.html'), 'utf8').replace(/\r\n/g, '\n'); // a CRLF checkout holds the same page
    assert.ok(html === checkedIn, `${name}: rebuild the checked-in page before testing it`);
    assert.doesNotMatch(html, /(?:src|href)\s*=\s*["']?https?:/i, `${name}: external reference`);
    assert.doesNotMatch(html, /url\(\s*["']?https?:/i, `${name}: external url()`);
    assert.doesNotMatch(html, /<link\s/i, `${name}: external stylesheet link`);
  }
});
