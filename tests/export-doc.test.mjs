// The document export profile: a cropped still, a flow summary and an opt-in self-contained animated SVG that works as a
// Markdown image, stays still under reduced motion, and keeps every text inside the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bakedData } from '../scripts/export.mjs';
import { renderAnimated } from '../scripts/export-doc.mjs';
import { launch, root, skip } from './helpers-browser.mjs';
import { findPython } from './helpers-python.mjs';

const python = findPython(['PIL', 'playwright']);

const spec = join(root, 'examples/40-chat-agent/spec.json');
const out = mkdtempSync(join(tmpdir(), 'asb-doc-'));
execFileSync(process.execPath, [join(root, 'scripts/export.mjs'), spec, out, '--profile', 'document', '--animated']);
const still = readFileSync(join(out, 'diagram.svg'), 'utf8'), anim = readFileSync(join(out, 'diagram-animated.svg'), 'utf8'), md = readFileSync(join(out, 'summary.md'), 'utf8');

test('summary.md embeds the still, links the animation and lists every step as a flow', () => {
  assert.match(md, /!\[[^\]]*\]\(diagram\.svg\)/);
  assert.match(md, /diagram-animated\.svg/);
  assert.match(md, /^1\. .*Model/m);
  assert.match(md, /^2\. /m);
});

test('the animated SVG is self-contained, scriptless and within budget', () => {
  assert.doesNotMatch(anim, /<script|href="https?:|url\(https?:|<foreignObject/i);
  assert.ok(statSync(join(out, 'diagram-animated.svg')).size < 200 * 1024);
  assert.ok(statSync(join(out, 'diagram.svg')).size < 100 * 1024);
  assert.match(anim, /prefers-reduced-motion:reduce/);
  assert.match(anim, /infinite/);
});

test('every text of the still lies inside its picture (measured in a browser)', { skip }, async () => {
  assert.match(still, /Flow:/);
  const b = await launch(), p = await b.newPage();
  try {
    for (const f of ['diagram.svg', 'diagram-animated.svg']) {
      await p.setContent(readFileSync(join(out, f), 'utf8'));
      const bad = await p.evaluate(() => {
        const s = document.querySelector('svg'), [vx, vy, w, h] = s.getAttribute('viewBox').split(/\s+/).map(Number), o = [];
        for (const t of s.querySelectorAll('text')) { const r = t.getBoundingClientRect(), q = s.getBoundingClientRect(); if (r.width && (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 1 || r.bottom > q.bottom + 1)) o.push(t.textContent.slice(0, 40)); }
        return o;
      });
      assert.deepEqual(bad, [], `${f}: text outside the picture`);
    }
  } finally { await b.close(); }
});

test('without --profile the export is unchanged and writes no document files', () => {
  const d = mkdtempSync(join(tmpdir(), 'asb-plain-'));
  execFileSync(process.execPath, [join(root, 'scripts/export.mjs'), spec, d]);
  assert.throws(() => statSync(join(d, 'diagram-animated.svg')));
});

test('as a Markdown image the animated SVG moves, and under reduced motion it rests on the still frame', { skip }, async () => {
  const shot = async (args, wait) => {
    const b = await launch(args), p = await b.newPage({ viewport: { width: 900, height: 700 } });
    const file = join(out, 'doc.html'); writeFileSync(file, '<body style="margin:0;background:#fff"><img src="diagram-animated.svg" style="width:900px">');
    await p.goto(pathToFileURL(file).href); await p.waitForTimeout(wait[0]);
    const a = await p.screenshot(); await p.waitForTimeout(wait[1]); const c = await p.screenshot(); await b.close(); return [a, c];
  };
  const [a, c] = await shot([], [300, 2500]);
  assert.ok(!a.equals(c), 'frames differ over time');
  const [r1, r2] = await shot(['--force-prefers-reduced-motion'], [300, 2500]);
  assert.ok(r1.equals(r2), 'reduced motion holds still');
});

test('gif.py respects its size budget', { skip: skip || (!python && 'python deps missing') }, () => {
  const g = join(out, 'a.gif');
  const html = join(root, 'examples/05-refund-process-flow/index.html');
  execFileSync(python, [join(root, 'scripts/gif.py'), html, g, '--max-kb', '500'], { env: process.env });
  assert.ok(statSync(g).size <= 520 * 1024);
});

// Spec text reaches the animated SVG as markup: a chip tone is escaped even though validation rejects such a tone (this
// calls renderAnimated on baked data, bypassing validate), and a packet's traffic icon is drawn and its symbol defined.
const built = (name) => {
  const dir = mkdtempSync(join(tmpdir(), 'asb-doc-built-'));
  execFileSync(process.execPath, [join(root, 'scripts/build.mjs'), join(root, 'examples', name, 'spec.json'), dir]);
  return bakedData(readFileSync(join(dir, 'index.html'), 'utf8'));
};
test('a hostile chip tone cannot add an attribute to the animated SVG', () => {
  const data = built('03-building-access-policy');
  let chips = 0;
  data.steps.forEach((st) => (st.chips || []).forEach((c) => { c.tone = 'x" onload="y'; chips++; }));
  assert.ok(chips > 0, 'the example has chips to test');
  const svg = renderAnimated(data, 'light');
  assert.doesNotMatch(svg, /onload="/, "no raw quote turns the tone into an attribute");
  assert.match(svg, /<g class="chip t-x&quot; onload=&quot;y /);
});
test('the animated SVG draws a packet icon inside the packet and defines its symbol once', () => {
  const svg = renderAnimated(built('03-building-access-policy'), 'light');
  assert.equal((svg.match(/<symbol id="i-robot"/g) || []).length, 1, 'the symbol is defined once');
  assert.ok(svg.indexOf('<symbol id="i-robot"') < svg.indexOf('</defs>'), 'the symbol is in defs');
  const packets = svg.match(/<g class="pk [^"]+">[\s\S]*?<\/g>/g) || [];
  assert.ok(packets.some((p) => /<use href="#i-robot" [^>]*color="#[0-9a-fA-F]{6}"/.test(p)), 'a packet carries the robot icon in its colour');
});
