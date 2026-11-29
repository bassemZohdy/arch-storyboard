// Materialise self-contained provider plugins from the canonical root skill.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const skillFiles = ['SKILL.md', 'references', 'scripts', 'assets'];
const copySkill = (to) => skillFiles.forEach((f) => cpSync(join(root, f), join(to, f), { recursive: true }));

for (const name of ['claude-plugin', 'opencode-plugin']) rmSync(join(dist, name), { recursive: true, force: true });
const claude = join(dist, 'claude-plugin');
mkdirSync(join(claude, '.claude-plugin'), { recursive: true });
mkdirSync(join(claude, 'skills/arch-storyboard'), { recursive: true });
cpSync(join(root, 'plugins/claude/.claude-plugin/plugin.json'), join(claude, '.claude-plugin/plugin.json'));
cpSync(join(root, 'plugins/claude/README.md'), join(claude, 'README.md'));
copySkill(join(claude, 'skills/arch-storyboard'));
if (existsSync(join(root, 'LICENSE'))) cpSync(join(root, 'LICENSE'), join(claude, 'LICENSE'));

const oc = join(dist, 'opencode-plugin');
mkdirSync(oc, { recursive: true });
cpSync(join(root, 'plugins/opencode/package.json'), join(oc, 'package.json'));
cpSync(join(root, 'plugins/opencode/index.js'), join(oc, 'index.js'));
copySkill(oc);

console.log(`packaged: ${claude}\npackaged: ${oc}`);
