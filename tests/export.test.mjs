// FEAT-004: static export of each step as one standalone SVG.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bakedData } from '../scripts/export.mjs';
import { stepTotal } from '../scripts/stories.mjs';
import { parseSpec } from '../scripts/read-spec.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const exporter = join(root, 'scripts/export.mjs');

// Minimal XML well-formedness check: balanced tags, quoted attributes, no stray ampersands.
export const wellFormed = (xml) => {
  const stack = [];
  const tag = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>/g;
  const stripped = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  let last = 0, m;
  while ((m = tag.exec(stripped))) {
    const between = stripped.slice(last, m.index);
    assert.ok(!/[<>]/.test(between), `stray angle bracket near: ${between.slice(0, 40)}`);
    assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(between + m[3]), 'unescaped ampersand');
    last = tag.lastIndex;
    if (m[4]) continue;
    if (m[1]) assert.equal(stack.pop(), m[2], `mismatched </${m[2]}>`);
    else stack.push(m[2]);
  }
  assert.deepEqual(stack, [], 'unclosed tags');
  return true;
};

const svgsUnder = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? svgsUnder(join(dir, d.name)).map((f) => join(d.name, f))
  : d.name.endsWith('.svg') ? [d.name] : []));
const exportExample = (name, ...extra) => {
  const spec = join(root, `examples/${name}/spec.json`);
  const out = join(mkdtempSync(join(tmpdir(), 'as-export-')), 'svg');
  const r = spawnSync(process.execPath, [exporter, spec, out, ...extra], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  // A diagram with stories writes one folder per story (TASK-182.4): the files are listed with their folder.
  const steps = stepTotal(parseSpec(spec)); // the finished spec: a spec with calm takes its steps from the second file and its CALM file
  const files = svgsUnder(out).sort();
  return { out, steps, files, read: (f) => readFileSync(join(out, f), 'utf8') };
};
const nodeCount = (svg) => (svg.match(/<g class="node[ "]/g) || []).length;

for (const [name, expected] of [['04-smart-city-agent', 6], ['03-building-access-policy', 4]]) {
  test(`FEAT-004.1 ${name} exports one SVG per step`, () => {
    const { steps, files } = exportExample(name);
    assert.equal(steps, expected);
    assert.deepEqual(files, Array.from({ length: steps }, (_, i) => `step-${i + 1}.svg`));
  });

  test(`FEAT-004.1 ${name} SVGs are well-formed, standalone and script-free`, () => {
    const { files, read } = exportExample(name);
    for (const f of files) {
      const svg = read(f);
      assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]* viewBox="[-\d. ]+"/, `${f}: root element`);
      assert.ok(wellFormed(svg), f);
      assert.doesNotMatch(svg, /<script/i, `${f}: script element`);
      assert.doesNotMatch(svg, /(?:href|src)="(?!#)/i, `${f}: external href`);
      assert.doesNotMatch(svg, /url\(\s*['"]?(?!#)/i, `${f}: external url()`);
      assert.doesNotMatch(svg, /@import/i, `${f}: @import`);
    }
  });
}

test('FEAT-004.1 the smart city example grows from the first step to the last', () => {
  const { files, read } = exportExample('04-smart-city-agent');
  assert.ok(nodeCount(read(files.at(-1))) > nodeCount(read(files[0])), 'later steps show more nodes');
});

test('FEAT-004.1 a bad spec exits non-zero and writes no SVG', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'as-export-')), 'svg');
  const bad = join(mkdtempSync(join(tmpdir(), 'as-export-')), 'bad.json');
  spawnSync(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(bad)}, '{}')`]);
  const r = spawnSync(process.execPath, [exporter, bad, out], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /Invalid spec at/);
});

test('FEAT-004.1 badges carry the page styling: centred text on a filled pill', () => {
  const { files, read } = exportExample('04-smart-city-agent');
  const svg = read(files.at(-1));
  assert.match(svg, /<g class="bdg changed"/);
  const css = svg.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(css, /\.bdg text[^{]*\{[^}]*text-anchor:middle/, 'badge text is not centred');
  assert.match(css, /\.bdg\.changed rect\{[^}]*fill:var\(--chg\)/, 'changed badge has no fill');
  assert.match(css, /:root\{[^}]*--chg:#facc15/, 'the changed colour is not defined');
  assert.match(svg, /<g class="bdg changed"[^>]*><rect[^>]* fill="#facc15"/, 'the pill fill is not inlined');
});

// FEAT-004.2: text renders without the page CSS, and the geometry equals the page's.
const bakedFor = (name) => {
  const tmp = mkdtempSync(join(tmpdir(), 'as-baked-'));
  const r = spawnSync(process.execPath, [join(root, 'scripts/build.mjs'), join(root, `examples/${name}/spec.json`), tmp], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return bakedData(readFileSync(join(tmp, 'index.html'), 'utf8'));
};
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];
const withoutCss = (svg) => svg.replace(/<style>[\s\S]*?<\/style>/, '');

for (const name of ['04-smart-city-agent', '03-building-access-policy']) {
  test(`FEAT-004.2 ${name} every text element carries its own fill, font-size and font-family`, () => {
    const { files, read } = exportExample(name);
    let texts = 0;
    for (const f of files) {
      for (const [tag] of withoutCss(read(f)).matchAll(/<text [^>]*>/g)) {
        texts++;
        for (const a of ['fill', 'font-size', 'font-family']) assert.ok(attr(tag, a), `${f}: ${tag} has no ${a}`);
        assert.match(attr(tag, 'font-size'), /^\d+(\.\d+)?$/);
      }
    }
    assert.ok(texts > 10, 'expected text elements to check');
  });

  test(`FEAT-004.2 ${name} node and edge geometry equals the page's within 1 px`, () => {
    const data = bakedFor(name);
    const { files, read } = exportExample(name);
    files.forEach((f, i) => {
      const svg = read(f), step = i + 1;
      let nodesChecked = 0, edgesChecked = 0;
      for (const [, id, x, y, body] of svg.matchAll(/<g class="node[^"]*" data-id="([^"]+)"[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"[^>]*>([\s\S]*?)<\/g>/g)) {
        const n = data.nodes.find((q) => q.id === id), card = body.match(/<rect class="card" width="([\d.]+)" height="([\d.]+)"/);
        assert.ok(Math.abs(x - n.x) <= 1 && Math.abs(y - n.y) <= 1, `${f}: node ${id} position`);
        // A shaped node is one path drawn inside the same box; a plain card is a rect of the baked size.
        if (n.shape) assert.match(body, /<path class="card" d="M/, `${f}: node ${id} has no shape path`);
        else assert.ok(Math.abs(card[1] - n.w) <= 1 && Math.abs(card[2] - n.h) <= 1, `${f}: node ${id} size`);
        nodesChecked++;
      }
      for (const [, id, d] of svg.matchAll(/<g class="edge" data-id="([^"]+)"[^>]*><path d="([^"]+)"/g)) {
        const e = data.edges.find((q) => q.id === id), nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
        const [first, last] = [e.pts[0], e.pts.at(-1)];
        assert.ok(Math.abs(nums[0] - first[0]) <= 1 && Math.abs(nums[1] - first[1]) <= 1, `${f}: edge ${id} start`);
        assert.ok(Math.abs(nums.at(-2) - last[0]) <= 1 && Math.abs(nums.at(-1) - last[1]) <= 1, `${f}: edge ${id} end`);
        edgesChecked++;
      }
      // Every node and edge the SVG draws must have been compared, so the loops cannot pass on zero matches.
      assert.equal(nodesChecked, (svg.match(/<g class="node[ "]/g) || []).length, `${f}: nodes compared`);
      assert.equal(edgesChecked, (svg.match(/<g class="edge"/g) || []).length, `${f}: edges compared`);
      assert.ok(nodesChecked > 0 && step === i + 1, `${f}: no nodes`);
    });
  });
}

// TASK-007: shapes carry their own presentation attributes, so the SVG survives tools that ignore <style>.
const tags = (svg, re) => [...withoutCss(svg).matchAll(re)].map((m) => m[0]);

for (const name of ['04-smart-city-agent', '03-building-access-policy']) {
  test(`TASK-007 ${name} cards, bars, groups and badges carry their own fill and stroke`, () => {
    const { files, read } = exportExample(name);
    let cards = 0, groups = 0, badges = 0;
    for (const f of files) {
      const svg = read(f);
      for (const tag of tags(svg, /<rect class="card"[^>]*>/g)) { cards++; assert.ok(attr(tag, 'fill') && attr(tag, 'stroke') && attr(tag, 'stroke-width'), `${f}: ${tag}`); }
      for (const tag of tags(svg, /<rect class="bar"[^>]*>/g)) assert.ok(attr(tag, 'fill'), `${f}: ${tag}`);
      for (const [, body] of withoutCss(svg).matchAll(/<g class="group"[^>]*>(<rect[^>]*>)/g)) { groups++; assert.ok(attr(body, 'fill') && attr(body, 'stroke') && attr(body, 'stroke-dasharray'), `${f}: group ${body}`); }
      for (const [, body] of withoutCss(svg).matchAll(/<g class="bdg [^"]*"[^>]*>(<rect[^>]*>)/g)) { badges++; assert.ok(attr(body, 'fill'), `${f}: badge ${body}`); }
      for (const tag of tags(svg, /<path d="[^"]*" stroke="[^"]*"[^>]*>/g)) assert.equal(attr(tag, 'fill'), 'none', `${f}: edge path must not be filled`);
    }
    assert.ok(cards > 0 && badges > 0, 'expected cards and badges to check');
    if (name === '04-smart-city-agent') assert.ok(groups > 0, 'expected groups to check');
  });
}

test('TASK-007 colours come from the page: the card stroke is the node colour, a changed node is yellow', () => {
  const data = bakedFor('04-smart-city-agent');
  const { files, read } = exportExample('04-smart-city-agent');
  const svg = read(files.at(-1));
  const first = data.nodes.find((n) => svg.includes(`data-id="${n.id}"`) && !svg.includes(`class="node changed" data-id="${n.id}"`));
  const m = svg.match(new RegExp(`data-id="${first.id}"[^>]*>(<rect class="card"[^>]*>)`));
  assert.equal(attr(m[1], 'stroke').toLowerCase(), data.vars.dark[first.color.slice(4, -1)].toLowerCase());
  const changed = svg.match(/<g class="node changed"[^>]*>(<rect class="card"[^>]*>)/);
  assert.ok(changed, 'the smart city example last step has a changed node');
  assert.equal(attr(changed[1], 'stroke'), '#facc15');
  assert.equal(attr(changed[1], 'stroke-width'), '2.5');
});

test('TASK-007 a ghost node is dashed and dimmed by attributes too', () => {
  const { files, read } = exportExample('04-smart-city-agent');
  const svg = withoutCss(read(files[1])); // step 2 shows agent as a ghost
  const ghost = svg.match(/<g class="node" data-id="agent" data-state="ghost"([^>]*)>(<rect class="card"[^>]*>)/);
  assert.ok(ghost, 'agent is a ghost at step 2');
  assert.equal(attr(ghost[1], 'opacity'), '.42');
  assert.ok(attr(ghost[2], 'stroke-dasharray'), 'ghost card is dashed');
});

test('TASK-007 the page styling stays: the style block is still in the file', () => {
  const { files, read } = exportExample('03-building-access-policy');
  assert.match(read(files[0]), /<style>[\s\S]*\.node \.card/);
});

// Light theme: the export resolves every colour for the chosen theme, and no var() is left in an attribute.
test('export --theme light uses the light palette and inlines resolved colours', () => {
  const data = bakedFor('04-smart-city-agent');
  const dark = exportExample('04-smart-city-agent'), light = exportExample('04-smart-city-agent', '--theme', 'light');
  const d = dark.read(dark.files.at(-1)), l = light.read(light.files.at(-1));
  assert.ok(l.includes(`fill="${data.vars.light['--bg']}"`), 'light background missing');
  assert.ok(d.includes(`fill="${data.vars.dark['--bg']}"`), 'dark background missing');
  for (const svg of [d, l]) assert.ok(!/="[^"]*var\(/.test(svg.replace(/<style>[\s\S]*?<\/style>/, '')), 'an attribute still holds var()');
});

test('export draws shapes, link labels and lifelines with resolved colours', () => {
  const flow = exportExample('05-refund-process-flow'), seq = exportExample('07-checkout-sequence', '--theme', 'light');
  const f = flow.read(flow.files.at(-1)), s = seq.read(seq.files.at(-1));
  assert.match(f, /<path class="card" d="M[^"]+"/, 'no shaped card in the flow export');
  assert.match(f, /<text class="lb"[^>]*>yes<\/text>/, 'link label missing');
  assert.match(s, /<path class="life"/, 'lifeline missing');
  for (const svg of [f, s]) { assert.ok(wellFormed(svg)); assert.ok(!/="[^"]*var\(/.test(svg.replace(/<style>[\s\S]*?<\/style>/, ''))); }
});

// TASK-062: every example, whatever its type, exports one clean SVG per step in both themes.
for (const dir of readdirSync(join(root, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)) {
  test(`TASK-062 ${dir} exports every step in both themes without external references`, () => {
    for (const theme of ['light', 'dark']) {
      const { steps, files, read } = exportExample(dir, '--theme', theme);
      assert.equal(files.length, steps, `${theme}: one SVG per step`);
      for (const f of files) {
        const svg = read(f);
        assert.ok(wellFormed(svg), `${dir} ${theme} ${f}`);
        assert.doesNotMatch(svg, /<script|@import|(?:href|src)="(?!#)|url\(\s*['"]?(?!#)/i, `${dir} ${theme} ${f}`);
      }
    }
  });
}

// The static export's command line and output: unknown options and themes are refused, a shorter export removes the step
// files an earlier longer one left, the document profile names its files without folders, and the bin refuses --png with it.
const cli = (...args) => spawnSync(process.execPath, [exporter, ...args], { encoding: 'utf8' });
const four = join(root, 'examples/03-building-access-policy/spec.json');
test('export rejects an unknown option, an unknown or missing theme and --animated without the document profile, exit 2', () => {
  for (const args of [['--bogus'], ['--theme', 'purple'], ['--theme'], ['--animated']]) {
    const r = cli(four, mkdtempSync(join(tmpdir(), 'as-export-')), ...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, /^export: .*Fix: /m, args.join(' '));
  }
});
test('a shorter export removes the step SVGs an earlier longer export left, and their PNGs; other files stay', () => {
  const out = mkdtempSync(join(tmpdir(), 'as-export-'));
  assert.equal(cli(four, out).status, 0);
  writeFileSync(join(out, 'step-4.png'), 'old'); writeFileSync(join(out, 'step-2.png'), 'kept'); writeFileSync(join(out, 'step-5.png'), 'orphan');
  writeFileSync(join(out, 'notes.txt'), 'mine');
  const s = JSON.parse(readFileSync(four, 'utf8')); s.steps = s.steps.slice(0, 2); s.checklist = [];
  const short = join(mkdtempSync(join(tmpdir(), 'as-export-')), 'short.json'); writeFileSync(short, JSON.stringify(s));
  const r = cli(short, out);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(readdirSync(out).filter((f) => /^step-\d+\.svg$/.test(f)).sort(), ['step-1.svg', 'step-2.svg']);
  assert.equal(existsSync(join(out, 'step-4.png')), false, 'the PNG of a removed SVG goes');
  assert.equal(existsSync(join(out, 'step-2.png')), true, 'a PNG whose SVG stays is kept');
  assert.equal(existsSync(join(out, 'step-5.png')), true, 'a PNG without any SVG is not touched');
  assert.equal(readFileSync(join(out, 'notes.txt'), 'utf8'), 'mine');
  assert.match(r.stdout, /removed step-3\.svg, step-4\.svg, step-4\.png/);
});
test('the document profile names its files without their folder', () => {
  const r = cli(four, mkdtempSync(join(tmpdir(), 'as-export-')), '--profile', 'document');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, / -> diagram\.svg, summary\.md in /);
});
