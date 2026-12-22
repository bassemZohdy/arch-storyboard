// FEAT-002: the Claude plugin folder is Markdown-only so the directory accepts it from any organization.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pluginDir = join(root, 'skills/arch-storyboard');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  return statSync(p).isDirectory() ? walk(p) : [p];
});
const rel = (p) => relative(pluginDir, p).split(sep).join('/');

// The directory's rule: only Markdown, text, JSON, YAML and common images from a non-Verified organization.
const ALLOWED = new Set(['.md', '.json', '.png', '.txt']);
const FORBIDDEN_NAMES = new Set(['package.json', 'package-lock.json', 'requirements.txt', 'pnpm-workspace.yaml']);

test('FEAT-002.1 the plugin folder exists', () => {
  assert.ok(existsSync(pluginDir), 'skills/arch-storyboard is missing');
});

test('FEAT-002.1 only .md, .json, .png or .txt files, no package manager files', () => {
  const bad = walk(pluginDir).map(rel).filter((f) => {
    const name = f.split('/').pop();
    return !ALLOWED.has(extname(f)) || FORBIDDEN_NAMES.has(name) || f.includes('node_modules/');
  });
  assert.deepEqual(bad, []);
});

test('FEAT-002.1 no file starts with a shebang', () => {
  const bad = walk(pluginDir).filter((f) => extname(f) !== '.png' && readFileSync(f, 'utf8').startsWith('#!')).map(rel);
  assert.deepEqual(bad, []);
});

test('FEAT-002.1 .claude-plugin holds only plugin.json and the icon', () => {
  const files = readdirSync(join(pluginDir, '.claude-plugin')).sort();
  assert.deepEqual(files, ['icon.png', 'plugin.json']);
});

test('FEAT-002.1 plugin.json names the plugin at the package version', () => {
  const plugin = JSON.parse(readFileSync(join(pluginDir, '.claude-plugin/plugin.json'), 'utf8'));
  assert.equal(plugin.name, 'arch-storyboard');
  assert.equal(plugin.version, pkg.version);
  assert.equal(plugin.license, 'MIT');
  assert.ok(plugin.description && plugin.description.length > 20, 'description missing');
  assert.ok(plugin.author?.name, 'author.name missing');
});

test('FEAT-002.1 the marketplace points at skills/arch-storyboard', () => {
  const market = JSON.parse(readFileSync(join(root, '.claude-plugin/marketplace.json'), 'utf8'));
  assert.equal(market.plugins.length, 1);
  assert.equal(market.plugins[0].name, 'arch-storyboard');
  assert.equal(market.plugins[0].source, './skills/arch-storyboard');
});

// FEAT-002.2: the skill runs the tool through a pinned npx and asks before downloading.
const skillPath = join(pluginDir, 'skills/arch-storyboard/SKILL.md');
const skillOnly = () => readFileSync(skillPath, 'utf8');
// The skill reads as one text: SKILL.md plus its two plugin-only chapters.
const skillText = () => ['SKILL.md', 'references/running.md', 'references/workflow.md']
  .map((f) => readFileSync(join(pluginDir, 'skills/arch-storyboard', f), 'utf8')).join('\n');
const frontmatter = (text) => {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(m, 'SKILL.md has no frontmatter');
  return Object.fromEntries(m[1].split(/\r?\n/).map((l) => l.match(/^([\w-]+):\s*(.*)$/)).filter(Boolean).map((m2) => [m2[1], m2[2]]));
};

test('FEAT-002.2 SKILL.md frontmatter has name, description and compatibility', () => {
  const fm = frontmatter(skillOnly());
  assert.equal(fm.name, 'arch-storyboard');
  assert.ok(fm.description && fm.description.length > 40 && fm.description.length <= 1024, 'description length');
  assert.match(fm.compatibility, /Node 20/); // what the pinned 1.4.1 needs; becomes 22 with the next release (TASK-173)
  assert.match(fm.compatibility, /package runner/);
});

test('FEAT-002.2 the skill pins the package.json version in words', () => {
  const text = skillText();
  assert.ok(text.includes(`exactly version ${pkg.version}`), 'the exact version pin is missing');
  assert.doesNotMatch(text, /arch-storyboard@/, 'a package spec with an at sign reads as an address to the directory check');
  assert.doesNotMatch(text, /npx|npm /, 'the directory text check flags package-manager names');
});

test('FEAT-002.2 it asks before downloading and says what and from where', () => {
  const text = skillText();
  assert.match(text, /ask before fetching/i);
  assert.match(text, /public registry/i);
  assert.match(text, /no-fetch, offline/);
});

test('FEAT-002.2 it names no scripts/ path the plugin does not ship', () => {
  assert.doesNotMatch(skillText(), /scripts\//);
});

// FEAT-002.3: references are generated from the root skill, never hand-copied, so the plugin cannot drift.
const refsDir = join(pluginDir, 'skills/arch-storyboard/references');
const rootRefs = existsSync(join(root, 'references')) ? readdirSync(join(root, 'references')).filter((f) => f.endsWith('.md')) : [];
const toPluginDoc = async (text) => (await import(pathToFileURL(join(root, 'scripts/plugin-docs.mjs')).href)).toPluginDoc(text, pkg.version);

test('FEAT-002.3 every root reference is generated into the plugin', async () => {
  assert.ok(rootRefs.length >= 4, 'expected the four root references');
  for (const f of rootRefs) {
    const have = readFileSync(join(refsDir, f), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(have, await toPluginDoc(readFileSync(join(root, 'references', f), 'utf8')), `${f} drifted from the root`);
  }
});

test('FEAT-002.3 the plugin references name no scripts/ path and run through the pinned npx', () => {
  const all = rootRefs.map((f) => readFileSync(join(refsDir, f), 'utf8')).join('\n');
  assert.doesNotMatch(all, /scripts\//);
  assert.doesNotMatch(all, /python3 verify/);
  assert.ok(all.includes(`arch-storyboard@${pkg.version} build`), 'pinned build command missing');
  assert.doesNotMatch(all, /npx|npm install/);
});

test('FEAT-002.3 assets/icons.txt is copied for the icon names the references cite', () => {
  const copy = join(pluginDir, 'skills/arch-storyboard/assets/icons.txt');
  assert.equal(readFileSync(copy, 'utf8'), readFileSync(join(root, 'assets/icons.txt'), 'utf8'));
});

test('FEAT-002.3 every file SKILL.md points at exists', () => {
  const text = readFileSync(join(pluginDir, 'skills/arch-storyboard/SKILL.md'), 'utf8');
  const refs = [...text.matchAll(/`(references\/[\w.-]+\.md)`/g)].map((m) => m[1]);
  assert.ok(refs.length >= 4, 'SKILL.md should list the four references');
  for (const ref of refs) assert.ok(existsSync(join(pluginDir, 'skills/arch-storyboard', ref)), `${ref} missing`);
});

test('FEAT-002.3 the stale marketplace/plugins copy is gone', () => {
  assert.equal(existsSync(join(root, 'marketplace/plugins')), false);
});

// TASK-003: the READMEs describe the npx flow, not the retired marketplace copy.
const docs = ['README.md', 'plugins/README.md', 'plugins/claude/README.md'];
const doc = (p) => readFileSync(join(root, p), 'utf8');

test('TASK-003 README and plugins/README name the pinned npx, the plugin path and the Node version of package.json', () => {
  const node = pkg.engines.node.match(/\d+/)[0];
  for (const p of ['README.md', 'plugins/README.md']) {
    const text = doc(p);
    assert.ok(text.includes(`npx arch-storyboard@${pkg.version}`), `${p}: pinned npx call missing`);
    assert.ok(text.includes('skills/arch-storyboard'), `${p}: plugin path missing`);
    assert.ok(text.includes(`Node ${node} or later`), `${p}: Node requirement missing`);
  }
});

test('TASK-003 README has the marketplace install line', () => {
  assert.ok(doc('README.md').includes('/plugin install arch-storyboard --marketplace bassemZohdy/arch-storyboard'));
});

test('TASK-003 no README still points at the retired marketplace/plugins copy', () => {
  for (const p of docs) assert.ok(!doc(p).includes('marketplace/plugins'), `${p} still mentions marketplace/plugins`);
});

// CI regenerates the provider copies and fails on drift; this is the same check for a local `npm test`,
// so a stale copy is caught before the push (run `node scripts/package-plugins.mjs` after any root skill edit).
test('the OpenCode skill copy is byte-identical to the root skill', () => {
  const copy = join(root, 'plugins/opencode/skill');
  const files = (base) => ['SKILL.md', ...['references', 'scripts', 'assets'].flatMap((d) => walk(join(base, d)).map((p) => relative(base, p).split(sep).join('/')))]
    .filter((f) => !f.includes('__pycache__') && !f.endsWith('.pyc')).sort();
  assert.deepEqual(files(copy), files(root), 'the copy holds a different set of files: run node scripts/package-plugins.mjs');
  const drifted = files(root).filter((f) => !readFileSync(join(root, f)).equals(readFileSync(join(copy, f))));
  assert.deepEqual(drifted, [], 'stale copies: run node scripts/package-plugins.mjs');
});

test('the Claude directory edition is the plugin folder plus the listing links, with no version in its text', async () => {
  const edition = join(root, 'directory/claude/arch-storyboard');
  const files = (base) => walk(base).map((p) => relative(base, p).split(sep).join('/')).sort();
  assert.deepEqual(files(edition), files(pluginDir), 'different files: run node scripts/package-plugins.mjs');
  const manifest = '.claude-plugin/plugin.json';
  const { toDirectoryDoc } = await import(pathToFileURL(join(root, 'scripts/plugin-docs.mjs')).href);
  const isRef = (f) => f.startsWith('skills/arch-storyboard/references/') && f.endsWith('.md');
  // Text is compared with LF line endings (a Windows checkout may hold CRLF); the PNG is compared byte for byte.
  const comparable = (f, buf) => (f.endsWith('.png') ? buf : Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n')));
  const expected = (f) => comparable(f, isRef(f) ? Buffer.from(toDirectoryDoc(readFileSync(join(pluginDir, f), 'utf8'), pkg.version)) : readFileSync(join(pluginDir, f)));
  const drifted = files(pluginDir).filter((f) => f !== manifest && !expected(f).equals(comparable(f, readFileSync(join(edition, f)))));
  assert.deepEqual(drifted, [], 'stale copies: run node scripts/package-plugins.mjs');
  // The directory refuses a text change in a live plugin, so only the manifest may name the version.
  const naming = files(edition).filter((f) => f !== manifest && /\.(md|txt|json)$/.test(f) && readFileSync(join(edition, f), 'utf8').includes(pkg.version));
  assert.deepEqual(naming, [], 'the directory edition names the version outside its manifest');
  const { homepage, repository, documentationUrl, supportUrl, privacyPolicyUrl, ...rest } = JSON.parse(readFileSync(join(edition, manifest), 'utf8'));
  assert.deepEqual(rest, JSON.parse(readFileSync(join(pluginDir, manifest), 'utf8')));
  for (const link of [homepage, repository, documentationUrl, supportUrl, privacyPolicyUrl]) assert.match(link, /^https:\/\/github\.com\/bassemZohdy\/arch-storyboard/);
});
