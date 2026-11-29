// FEAT-002: the Claude plugin folder is Markdown-only so the directory accepts it from any organization.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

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
const skillText = () => readFileSync(skillPath, 'utf8');
const frontmatter = (text) => {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(m, 'SKILL.md has no frontmatter');
  return Object.fromEntries(m[1].split(/\r?\n/).map((l) => l.match(/^([\w-]+):\s*(.*)$/)).filter(Boolean).map((m2) => [m2[1], m2[2]]));
};

test('FEAT-002.2 SKILL.md frontmatter has name, description and compatibility', () => {
  const fm = frontmatter(skillText());
  assert.equal(fm.name, 'arch-storyboard');
  assert.ok(fm.description && fm.description.length > 40 && fm.description.length <= 1024, 'description length');
  assert.match(fm.compatibility, /Node 20/);
  assert.match(fm.compatibility, /npx/);
});

test('FEAT-002.2 every npx call pins the package.json version', () => {
  const text = skillText();
  const pins = [...text.matchAll(/arch-storyboard@([0-9][\w.+-]*)/g)].map((m) => m[1]);
  assert.ok(pins.length >= 3, `expected pinned npx calls, found ${pins.length}`);
  assert.deepEqual([...new Set(pins)], [pkg.version]);
  assert.doesNotMatch(text, /npx\s+(?:--?[\w-]+\s+)*arch-storyboard(?!@)/, 'an npx call is not pinned');
});

test('FEAT-002.2 it asks before downloading and says what and from where', () => {
  const text = skillText();
  assert.match(text, /ask before downloading/i);
  assert.match(text, /npm registry/i);
  assert.match(text, /--no --offline/);
});

test('FEAT-002.2 it names no scripts/ path the plugin does not ship', () => {
  assert.doesNotMatch(skillText(), /scripts\//);
});
