// Exported frames keep their text and their boundaries: scripts/frame_checks.py passes the real exports of an example
// with nested boundaries, and it says so when a frame cuts a text, a boundary leaves a card out, or a caption is clipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { root } from './helpers-browser.mjs';

const py = process.env.ARCH_STORYBOARD_PYTHON || 'python3';
const skip = spawnSync(py, ['-c', 'import playwright, PIL']).status !== 0 && 'python playwright not installed';
const ex = join(root, 'examples/40-chat-agent'), page = join(ex, 'index.html');
// The driver exits 3 when no browser can be started: the test then skips (t.skip) instead of failing.
const run = (t, ...args) => {
  const r = spawnSync(py, [join(root, 'tests/frame_checks_driver.py'), ...args], { encoding: 'utf8' });
  if (r.status === 3) { t.skip(r.stderr.trim()); return null; }
  if (r.status !== 0) throw new Error(`frame_checks_driver exited ${r.status}: ${r.stderr}`);
  return JSON.parse(r.stdout);
};

test('the real exports of the nested-boundary example pass, and broken frames are reported', { skip }, (t) => {
  const out = mkdtempSync(join(tmpdir(), 'asb-fr-'));
  execFileSync(process.execPath, [join(root, 'scripts/export.mjs'), join(ex, 'spec.json'), out]);
  execFileSync(process.execPath, [join(root, 'scripts/export.mjs'), join(ex, 'spec.json'), join(out, 'doc'), '--profile', 'document', '--animated']);
  const step = readFileSync(join(out, 'step-1.svg'), 'utf8');
  // A frame cropped too tight cuts the cards on the right.
  const [, vx, vy, vw, vh] = /viewBox="([\d.-]+) ([\d.-]+) ([\d.]+) ([\d.]+)"/.exec(step);
  writeFileSync(join(out, 'cropped.svg'), step.replace(`viewBox="${vx} ${vy} ${vw} ${vh}" width="${vw}"`, `viewBox="${vx} ${vy} ${vw - 300} ${vh}" width="${vw - 300}"`));
  // A cluster box that stops short leaves a namespace outside.
  const os = /(data-group="os"[^>]*><rect x="[\d.-]+" y="[\d.-]+" width=")([\d.]+)/.exec(step);
  writeFileSync(join(out, 'short.svg'), step.replace(os[0], os[1] + (os[2] - 400)));
  // A cluster box that reaches too far swallows an outside service.
  writeFileSync(join(out, 'wide.svg'), step.replace(os[0], os[1] + (+os[2] + 250)));
  const r = run(t, 'svg', page, join(out, 'step-1.svg'), join(out, 'step-2.svg'), join(out, 'doc/diagram.svg'), join(out, 'doc/diagram-animated.svg'), join(out, 'cropped.svg'), join(out, 'short.svg'), join(out, 'wide.svg'));
  if (!r) return;
  for (const f of ['step-1.svg', 'step-2.svg', 'diagram.svg', 'diagram-animated.svg']) { assert.deepEqual(r[f].problems, [], f); assert.ok(r[f].texts > 10, f); }
  assert.ok(r['cropped.svg'].problems.some((p) => /text outside the frame/.test(p)), JSON.stringify(r['cropped.svg']));
  assert.ok(r['short.svg'].problems.some((p) => /boundary os does not enclose/.test(p)), JSON.stringify(r['short.svg']));
  assert.ok(r['wide.svg'].problems.some((p) => /boundary os covers outside card/.test(p)), JSON.stringify(r['wide.svg']));
});

test('GIF frames: the page in fit mode shows the whole caption and picture, and a clipped caption is reported', { skip }, (t) => {
  const fit = run(t, 'fit', page);
  if (!fit) return;
  assert.deepEqual(fit, []);
  const bad = run(t, 'fit', page, '#captext{min-height:0!important;max-height:14px;overflow:hidden}');
  assert.ok(bad.some((p) => /clipped #captext/.test(p)), JSON.stringify(bad));
  const cut = run(t, 'fit', page, '.node[data-id="lk"]{transform:translate(4000px,0)!important}');
  assert.ok(cut.some((p) => /outside the stage: lk/.test(p)), JSON.stringify(cut));
});

// Windows decodes text with the ANSI code page unless told otherwise: every text read, text write and text-mode subprocess
// in the Python checks passes encoding='utf8', so non-ASCII node and group ids match and the boundary checks do not pass by accident.
test('the Python checks read, write and decode text as UTF-8', () => {
  for (const f of ['verify.py', 'verify-all.py', 'frame_checks.py']) {
    readFileSync(join(root, 'scripts', f), 'utf8').split('\n').forEach((line, i) => {
      if (/\.(read_text|write_text)\(|text=True/.test(line)) assert.match(line, /encoding=['"]utf-?8['"]/, `${f}:${i + 1}: ${line.trim()}`);
    });
  }
});
