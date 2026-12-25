// TASK-186.4: example 45 (the shop pair), `init calm`, the gallery and the package ship the CALM example together with its spec.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATES, ABOUT } from '../scripts/types.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const example = join(root, 'examples/45-calm-shop');
const pair = join(root, 'tests/fixtures/calm/pair');
const tmp = () => mkdtempSync(join(tmpdir(), 'asb-ex45-'));
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const run = (args, cwd = root) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });

test('TASK-186.4 example 45 is the shop pair: the architecture file and the spec beside it, the same bytes as the fixture', () => {
  for (const name of ['shop.architecture.json', 'spec.json']) {
    assert.equal(existsSync(join(example, name)), true, name);
    assert.equal(readFileSync(join(example, name), 'utf8'), readFileSync(join(pair, name), 'utf8'), `${name} matches the pair`);
  }
  assert.equal(json(join(example, 'spec.json')).calm, 'shop.architecture.json');
});

test('TASK-186.4 the architecture file of example 45 builds on its own', () => {
  const out = tmp();
  const r = run([join(root, 'scripts/build.mjs'), join(example, 'shop.architecture.json'), out]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(join(out, 'index.html')), true);
});

test('TASK-186.4 example 45 has a built page, a verify.json with every gate passing, screenshots of every step in light and dark, and an animation of provider-down', () => {
  assert.equal(existsSync(join(example, 'index.html')), true);
  const verify = json(join(example, 'verify.json'));
  assert.equal(verify.ok, true);
  assert.deepEqual(verify.failed, []);
  assert.deepEqual(verify.console_errors, []);
  assert.deepEqual(verify.external_requests, []);
  for (const st of verify.stories) {
    for (let k = 1; k <= st.steps; k++) {
      for (const dir of [join(example, 'screenshots'), join(example, 'screenshots', 'dark')]) {
        assert.equal(existsSync(join(dir, `${st.id}-step-${k}.png`)), true, `${dir} ${st.id} step ${k}`);
      }
    }
  }
  const gif = join(example, 'animation.gif');
  assert.equal(existsSync(gif), true);
  assert.equal(readFileSync(gif).subarray(0, 3).toString(), 'GIF');
  assert.ok(statSync(gif).size > 1000);
  assert.ok(verify.stories.some((st) => st.id === 'provider-down'));
});

test('TASK-186.4 init calm writes the second file and shop.architecture.json beside it, and says what to run next', () => {
  const dir = tmp();
  const file = join(dir, 'my.json');
  const r = run([join(root, 'scripts/init.mjs'), 'calm', file]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(existsSync(file), true);
  assert.equal(existsSync(join(dir, 'shop.architecture.json')), true);
  assert.match(r.stdout, /my\.json/);
  assert.match(r.stdout, /shop\.architecture\.json/);
  assert.match(r.stdout, /validate/);
  assert.equal(json(file).calm, 'shop.architecture.json');
  const v = run([join(root, 'scripts/validate.mjs'), file, '--json']);
  assert.equal(v.status, 0, v.stdout);
  assert.equal(JSON.parse(v.stdout).ok, true);
});

test('TASK-186.4 init calm refuses when either file exists, names the one that exists, and writes nothing', () => {
  const a = tmp();
  writeFileSync(join(a, 'my.json'), '{}');
  const ra = run([join(root, 'scripts/init.mjs'), 'calm', join(a, 'my.json')]);
  assert.equal(ra.status, 1);
  assert.match(ra.stderr, /my\.json already exists/);
  assert.equal(existsSync(join(a, 'shop.architecture.json')), false);
  const b = tmp();
  writeFileSync(join(b, 'shop.architecture.json'), '{}');
  const rb = run([join(root, 'scripts/init.mjs'), 'calm', join(b, 'my.json')]);
  assert.equal(rb.status, 1);
  assert.match(rb.stderr, /shop\.architecture\.json already exists/);
  assert.equal(existsSync(join(b, 'my.json')), false);
});

test('TASK-186.4 the template calm is in TEMPLATES and in the layered row of ABOUT', () => {
  assert.equal(TEMPLATES.calm, '45-calm-shop');
  assert.match(ABOUT.layered[1], /\bcalm\b/);
});

test('TASK-186.4 the gallery counts the parts, links and steps of the finished spec of example 45', () => {
  const out = tmp();
  const dir = join(out, 'examples');
  mkdirSync(join(dir, '45-calm-shop'), { recursive: true });
  for (const name of ['shop.architecture.json', 'spec.json']) copyFileSync(join(example, name), join(dir, '45-calm-shop', name));
  const r = run([join(root, 'scripts/gallery.mjs'), dir, join(out, 'index.html')]);
  assert.equal(r.status, 0, r.stderr);
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const card = html.split('\n').find((l) => l.includes('href="45-calm-shop/index.html"'));
  assert.ok(card, 'the card is listed');
  assert.match(card, /11 nodes · 10 links · 8 steps/);
});

test('TASK-186.4 the packed package ships the architecture file, and init calm then validate work in the packed copy', (t) => {
  // Unpacked inside the repository's ignored dist/, so Node finds its node_modules in a parent folder. Never link node_modules into
  // a folder that is deleted afterwards.
  mkdirSync(join(root, 'dist'), { recursive: true });
  const dest = mkdtempSync(join(root, 'dist', 'packed-'));
  t.after(() => rmSync(dest, { recursive: true, force: true }));
  const pack = spawnSync('npm', ['pack', '--pack-destination', dest, '--json'], { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' });
  assert.equal(pack.status, 0, pack.stderr);
  const tgz = readdirSync(dest).find((f) => f.endsWith('.tgz'));
  assert.ok(tgz, 'a tarball is made');
  // Relative names: a Windows tar reads a drive letter such as C: as a remote host.
  const tar = spawnSync('tar', ['-xzf', tgz], { cwd: dest, encoding: 'utf8' });
  assert.equal(tar.status, 0, tar.stderr);
  const pkg = join(dest, 'package');
  assert.equal(existsSync(join(pkg, 'examples/45-calm-shop/shop.architecture.json')), true);
  const work = join(dest, 'work');
  const init = spawnSync(process.execPath, [join(pkg, 'bin/arch-storyboard.mjs'), 'init', 'calm', join(work, 'my.json')], { encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const v = spawnSync(process.execPath, [join(pkg, 'bin/arch-storyboard.mjs'), 'validate', join(work, 'my.json')], { encoding: 'utf8' });
  assert.equal(v.status, 0, v.stdout + v.stderr);
});
