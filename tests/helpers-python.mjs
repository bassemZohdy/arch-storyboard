// Shared by the browser tests that run a Python page check: finds a Python that imports the modules the check needs, runs the
// check with tests/ on its path (so `from page_browser import launch` works), and turns the outcome into a skip or an assert.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { root } from './helpers-browser.mjs';

export const testsDir = join(root, 'tests');

// The first interpreter that imports every module wins: ARCH_STORYBOARD_PYTHON, then python3, then python.
// A program that does not exist simply fails the probe and the next one is tried.
export const findPython = (modules) => [process.env.ARCH_STORYBOARD_PYTHON, 'python3', 'python']
  .filter(Boolean)
  .find((py) => spawnSync(py, ['-c', `import ${modules.join(', ')}`], { stdio: 'ignore' }).status === 0) ?? null;

// Runs an inline Python source (written to a temp file) and returns its stdout. Returns null after t.skip() when no Python has
// the modules or the source exits 3 (no browser); the caller must `return` on null. Any other non-zero exit fails the test.
export const runPython = (t, { modules, source, args = [] }) => {
  const py = findPython(modules);
  // ARCH_STORYBOARD_REQUIRE_BROWSER (set by CI's browsers job) turns a missing interpreter into a failure, not a skip (TASK-185).
  if (!py && process.env.ARCH_STORYBOARD_REQUIRE_BROWSER) assert.fail(`python with ${modules.join(', ')} is required here`);
  if (!py) { t.skip('python deps missing'); return null; }
  const file = join(mkdtempSync(join(tmpdir(), 'asb-py-')), 'check.py');
  writeFileSync(file, source);
  const env = { ...process.env, PYTHONPATH: [testsDir, process.env.PYTHONPATH].filter(Boolean).join(delimiter) };
  const r = spawnSync(py, [file, ...args], { encoding: 'utf8', env });
  if (r.status === 3) { t.skip(r.stderr.trim() || 'no Chrome available'); return null; } // the reason names a bad CHROME_PATH
  assert.equal(r.status, 0, `${r.error || ''} ${r.stderr}`);
  return r.stdout;
};
