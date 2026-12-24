// Start a spec from a worked example: `init <template> <spec.json>`. Never overwrites a file.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
import { TEMPLATES } from './types.mjs';
export { TEMPLATES };
const [name, out] = process.argv.slice(2);
// A name starting with "-" is a flag (--help, --force), never a file name.
if (!Object.hasOwn(TEMPLATES, name) || !out || out.startsWith('-')) { console.error(`Usage: arch-storyboard init <${Object.keys(TEMPLATES).join('|')}> <spec.json>`); process.exit(2); }
if (existsSync(out)) { console.error(`${out} already exists; not overwriting it. Fix: choose another file name`); process.exit(1); }
mkdirSync(dirname(out), { recursive: true });
copyFileSync(join(root, 'examples', TEMPLATES[name], 'spec.json'), out);
console.log(`Wrote ${out} from the ${name} example. Edit it, then run: arch-storyboard validate ${out}`);
