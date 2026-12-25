// Start a spec from a worked example: `init <template> <spec.json>`. Never overwrites a file.
// `init calm` (TASK-186.4) writes two files: the second file under the given name, and the CALM architecture it names beside it.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
import { TEMPLATES } from './types.mjs';
export { TEMPLATES };
const CALM_ARCHITECTURE = 'shop.architecture.json';
const [name, out] = process.argv.slice(2);
// A name starting with "-" is a flag (--help, --force), never a file name.
if (!Object.hasOwn(TEMPLATES, name) || !out || out.startsWith('-')) { console.error(`Usage: arch-storyboard init <${Object.keys(TEMPLATES).join('|')}> <spec.json>`); process.exit(2); }
const example = join(root, 'examples', TEMPLATES[name]);
// Every file the template writes, checked before any is written: nothing is written when one of them exists.
const files = name === 'calm' ? [[out, join(example, 'spec.json')], [join(dirname(out), CALM_ARCHITECTURE), join(example, CALM_ARCHITECTURE)]] : [[out, join(example, 'spec.json')]];
const taken = files.find(([file]) => existsSync(file));
if (taken) { console.error(`${taken[0]} already exists; not overwriting it. Fix: choose another file name, or move the file out of the way`); process.exit(1); }
mkdirSync(dirname(out), { recursive: true });
for (const [file, from] of files) copyFileSync(from, file);
if (name === 'calm') console.log(`Wrote ${out} and ${join(dirname(out), CALM_ARCHITECTURE)} from the calm example. The spec names ${CALM_ARCHITECTURE} in its calm field, so keep the two together. Edit them, then run: arch-storyboard validate ${out}`);
else console.log(`Wrote ${out} from the ${name} example. Edit it, then run: arch-storyboard validate ${out}`);
