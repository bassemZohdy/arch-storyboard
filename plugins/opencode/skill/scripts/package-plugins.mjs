// Materialise provider artifacts from the canonical root skill. dist/ and marketplace/ are generated, not authored.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skillFiles = ['SKILL.md', 'references', 'scripts', 'assets'];
const copySkill = (to) => skillFiles.forEach((f) => cpSync(join(root, f), join(to, f), { recursive: true }));
const clean = (p) => rmSync(p, { recursive: true, force: true });
const icon = join(root, 'assets/icon.png');

// Committed Claude marketplace artifact: self-contained, no out-of-folder symlinks.
const market = join(root, 'marketplace/plugins/arch-storyboard');
clean(market);
mkdirSync(join(market, '.claude-plugin'), { recursive: true });
cpSync(join(root, 'plugins/claude/.claude-plugin/plugin.json'), join(market, '.claude-plugin/plugin.json'));
cpSync(join(root, 'plugins/claude/README.md'), join(market, 'README.md'));
cpSync(icon, join(market, '.claude-plugin/icon.png'));
copySkill(market);
if (existsSync(join(root, 'LICENSE'))) cpSync(join(root, 'LICENSE'), join(market, 'LICENSE'));

// Published npm plugin needs its own skill copy.
const ocSkill = join(root, 'plugins/opencode/skill');
clean(ocSkill);
copySkill(ocSkill);

// Optional local install/validation folders (gitignored).
const dist = join(root, 'dist');
for (const name of ['claude-plugin', 'opencode-plugin']) clean(join(dist, name));
const claude = join(dist, 'claude-plugin');
mkdirSync(join(claude, '.claude-plugin'), { recursive: true });
cpSync(join(market, '.claude-plugin/plugin.json'), join(claude, '.claude-plugin/plugin.json'));
cpSync(join(market, '.claude-plugin/icon.png'), join(claude, '.claude-plugin/icon.png'));
cpSync(join(market, 'README.md'), join(claude, 'README.md'));
mkdirSync(join(claude, 'skills/arch-storyboard'), { recursive: true });
copySkill(join(claude, 'skills/arch-storyboard'));

const oc = join(dist, 'opencode-plugin');
mkdirSync(oc, { recursive: true });
cpSync(join(root, 'plugins/opencode/package.json'), join(oc, 'package.json'));
cpSync(join(root, 'plugins/opencode/index.js'), join(oc, 'index.js'));
copySkill(oc);

console.log(`packaged: ${market}\npackaged: ${ocSkill}\npackaged: ${claude}\npackaged: ${oc}`);
