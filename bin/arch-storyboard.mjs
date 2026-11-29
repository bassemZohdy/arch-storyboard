#!/usr/bin/env node
// arch-storyboard CLI: runs the packaged scripts so `npx arch-storyboard@<version> <command>` works.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;

// command -> script, interpreter candidates and the arguments it needs
const python = () => {
  if (process.env.ARCH_STORYBOARD_PYTHON) return [[process.env.ARCH_STORYBOARD_PYTHON]];
  return [['python3'], ['python'], ...(process.platform === 'win32' ? [['py', '-3']] : [])];
};
const commands = {
  validate: { script: 'scripts/validate.mjs', min: 1, args: '<spec.json>', interpreters: () => [[process.execPath]] },
  build: { script: 'scripts/build.mjs', min: 2, args: '<spec.json> <out-dir>', interpreters: () => [[process.execPath]] },
  verify: {
    script: 'scripts/verify.py', min: 2, args: '<spec.json> <out-dir> [--shots DIR] [--label NAME] [--no-determinism]',
    interpreters: python,
    missing: 'arch-storyboard verify needs python3 with Pillow, numpy and playwright and a Chrome install '
      + '(pip install pillow numpy playwright). Set ARCH_STORYBOARD_PYTHON to use a specific interpreter.',
  },
};

const usage = () => `Usage: arch-storyboard <command> [args]\n\n${Object.entries(commands)
  .map(([name, c]) => `  ${name} ${c.args}`).join('\n')}\n\n  --help, --version\n`;
const fail = (message) => { process.stderr.write(`${message}\n`); process.exit(2); };

const [name, ...args] = process.argv.slice(2);
if (name === '--version' || name === '-v') { process.stdout.write(`${version}\n`); process.exit(0); }
if (name === '--help' || name === '-h') { process.stdout.write(usage()); process.exit(0); }
const command = commands[name];
if (!command) fail(`${name ? `Unknown command: ${name}\n` : ''}${usage()}`);
// `verify --help` goes to the script's own parser; the others need their positional arguments.
if (args.length < command.min && !(name === 'verify' && args.includes('--help'))) fail(`Missing arguments for ${name}.\n${usage()}`);

for (const [exe, ...pre] of command.interpreters()) {
  const run = spawnSync(exe, [...pre, join(root, command.script), ...args], { stdio: 'inherit' });
  if (run.error?.code === 'ENOENT') continue; // interpreter not found: try the next one
  if (run.error) fail(`arch-storyboard could not run ${command.script}: ${run.error.message}`);
  process.exit(run.status ?? 1);
}
fail(command.missing || `arch-storyboard could not find an interpreter for ${command.script}`);
