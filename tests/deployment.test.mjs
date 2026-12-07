// FEAT-048: deployment views with nested groups.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validate } from '../scripts/validate.mjs';
import { bakedData } from '../scripts/export.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const spec = () => JSON.parse(readFileSync(join(root, 'examples/14-deployment-regions/spec.json'), 'utf8'));
const bad = (change, pattern) => { const s = spec(); change(s); assert.throws(() => validate(s), pattern); };
const built = (s) => { const dir = mkdtempSync(join(tmpdir(), 'asb-dp-')); writeFileSync(join(dir, 's.json'), JSON.stringify(s));
  execFileSync('node', [join(root, 'scripts/build.mjs'), join(dir, 's.json'), dir]); return bakedData(readFileSync(join(dir, 'index.html'), 'utf8')); };

test('a child group sits inside its parent and outer groups are drawn first', () => {
  const d = built(spec()), g = Object.fromEntries(d.groups.map((x) => [x.id, x])), at = (id) => d.groups.findIndex((x) => x.id === id);
  for (const [c, p] of [['eu_k', 'eu'], ['eu_d', 'eu'], ['us_k', 'us']]) {
    assert.ok(g[c].x >= g[p].x && g[c].y >= g[p].y && g[c].x + g[c].w <= g[p].x + g[p].w && g[c].y + g[c].h <= g[p].y + g[p].h, `${c} in ${p}`);
    assert.ok(at(p) < at(c), `${p} before ${c}`);
  }
});
test('a component sits inside its group and every parent above it', () => {
  const d = built(spec()), g = Object.fromEntries(d.groups.map((x) => [x.id, x])), n = d.nodes.find((x) => x.id === 'api');
  for (const id of ['eu_k', 'eu']) assert.ok(n.x >= g[id].x && n.x + n.w <= g[id].x + g[id].w && n.y >= g[id].y && n.y + n.h <= g[id].y + g[id].h, id);
});
test('the validator names an unknown parent, a loop and nesting deeper than three levels', () => {
  bad((s) => { s.groups[1].parent = 'nowhere'; }, /\$\.groups\[1\]\.parent: unknown parent group "nowhere"/);
  bad((s) => { s.groups[0].parent = 'eu_k'; }, /groups nest in a loop: eu > eu_k > eu|groups nest in a loop/);
  bad((s) => { s.groups.push({ id: 'rack', title: 'Rack', parent: 'eu_k' }, { id: 'slot', title: 'Slot', parent: 'rack' }); s.nodes[2].group = 'slot'; },
    /\$\.groups\[7\]\.parent: nests 4 levels deep \(eu > eu_k > rack > slot\); at most 3 allowed/);
});

test('links that meet one card leave it in the order of where they go, whatever order they are listed in', () => {
  const s = spec(), ids = s.links.map((l) => l.id), swap = (a, b) => { const i = ids.indexOf(a), j = ids.indexOf(b); [s.links[i], s.links[j]] = [s.links[j], s.links[i]]; };
  swap('h', 'i');
  const d = built(s), seg = (pts) => pts.slice(1).map((q, k) => [pts[k], q]);
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const cross = ([a, b], [c, e]) => o(a, b, c) * o(a, b, e) < 0 && o(c, e, a) * o(c, e, b) < 0;
  const h = d.edges.find((e) => e.id === 'h').pts, i = d.edges.find((e) => e.id === 'i').pts;
  assert.ok(!seg(h).some((a) => seg(i).some((b) => cross(a, b))), 'the two links into the replica do not cross');
});
