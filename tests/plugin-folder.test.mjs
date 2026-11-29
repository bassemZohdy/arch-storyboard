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
