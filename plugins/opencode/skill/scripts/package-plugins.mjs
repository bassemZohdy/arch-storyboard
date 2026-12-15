// Materialise provider artifacts from the canonical root skill. dist/ and marketplace/ are generated, not authored.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { toDirectoryDoc, toPluginDoc } from './plugin-docs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skillFiles = ['SKILL.md', 'references', 'scripts', 'assets'];
const copySkill = (to) => skillFiles.forEach((f) => cpSync(join(root, f), join(to, f), { recursive: true }));
const clean = (p) => rmSync(p, { recursive: true, force: true });
const icon = join(root, 'assets/icon.png');

// Committed Claude plugin: Markdown only, so the directory accepts it from any organization. The builder
// ships on npm (bin/arch-storyboard.mjs); the plugin's SKILL.md is authored, its references are generated.
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
const plugin = join(root, 'skills/arch-storyboard');
const pluginSkill = join(plugin, 'skills/arch-storyboard');
clean(join(root, 'marketplace/plugins')); // retired: the marketplace now points at skills/arch-storyboard
clean(join(pluginSkill, 'references'));
clean(join(pluginSkill, 'assets'));
mkdirSync(join(pluginSkill, 'references'), { recursive: true });
mkdirSync(join(pluginSkill, 'assets'), { recursive: true });
for (const f of readdirSync(join(root, 'references')).filter((n) => n.endsWith('.md'))) {
  writeFileSync(join(pluginSkill, 'references', f), toPluginDoc(readFileSync(join(root, 'references', f), 'utf8'), version));
}
cpSync(join(root, 'assets/icons.txt'), join(pluginSkill, 'assets/icons.txt'));
cpSync(join(root, 'assets/plugin-references'), join(pluginSkill, 'references'), { recursive: true }); // plugin-only chapters of the skill

// The Claude plugin directory (the listing at claude.ai) reads its own copy: the plugin folder
// plus the listing links, which that directory reads once, when a listing is created. Its references
// name no version number (toDirectoryDoc), so a release changes only the manifest's version.
const repo = 'https://github.com/bassemZohdy/arch-storyboard';
const edition = join(root, 'directory/claude/arch-storyboard');
clean(edition);
cpSync(plugin, edition, { recursive: true });
const editionRefs = join(edition, 'skills/arch-storyboard/references');
for (const f of readdirSync(editionRefs).filter((n) => n.endsWith('.md'))) {
  const doc = toDirectoryDoc(readFileSync(join(editionRefs, f), 'utf8'), version);
  if (doc.includes(version)) throw new Error(`directory edition: ${f} still names version ${version}; extend toDirectoryDoc`);
  writeFileSync(join(editionRefs, f), doc);
}
const editionManifest = join(edition, '.claude-plugin/plugin.json');
writeFileSync(editionManifest, `${JSON.stringify({
  ...JSON.parse(readFileSync(editionManifest, 'utf8')),
  homepage: repo,
  repository: repo,
  documentationUrl: `${repo}#readme`,
  supportUrl: `${repo}/issues`,
  privacyPolicyUrl: `${repo}/blob/main/PRIVACY.md`,
}, null, 2)}\n`);

// Published npm plugin needs its own skill copy.
const ocSkill = join(root, 'plugins/opencode/skill');
clean(ocSkill);
copySkill(ocSkill);

// Optional local install/validation folders (gitignored).
const dist = join(root, 'dist');
for (const name of ['claude-plugin', 'opencode-plugin']) clean(join(dist, name));
const claude = join(dist, 'claude-plugin');
cpSync(plugin, claude, { recursive: true });

const oc = join(dist, 'opencode-plugin');
mkdirSync(oc, { recursive: true });
cpSync(join(root, 'plugins/opencode/package.json'), join(oc, 'package.json'));
cpSync(join(root, 'plugins/opencode/index.js'), join(oc, 'index.js'));
copySkill(oc);

console.log(`packaged: ${plugin}\npackaged: ${ocSkill}\npackaged: ${claude}\npackaged: ${oc}`);
