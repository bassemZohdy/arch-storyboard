#!/usr/bin/env node
// arch-storyboard CLI: runs the packaged scripts so `npx arch-storyboard@<version> <command>` works.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// command -> script, interpreter and the arguments it needs
const commands = {
  validate: { script: 'scripts/validate.mjs', min: 1, args: '<spec.json>' },
  build: { script: 'scripts/build.mjs', min: 2, args: '<spec.json> <out-dir>' },
};

const usage = () => `Usage: arch-storyboard <command> [args]\n\n${Object.entries(commands)
  .map(([name, c]) => `  ${name} ${c.args}`).join('\n')}\n`;
const fail = (message) => { process.stderr.write(`${message}\n`); process.exit(2); };

const [name, ...args] = process.argv.slice(2);
const command = commands[name];
if (!command) fail(`${name ? `Unknown command: ${name}\n` : ''}${usage()}`);
if (args.length < command.min) fail(`Missing arguments for ${name}.\n${usage()}`);

const run = spawnSync(process.execPath, [join(root, command.script), ...args], { stdio: 'inherit' });
if (run.error) fail(`arch-storyboard could not run ${command.script}: ${run.error.message}`);
process.exit(run.status ?? 1);
