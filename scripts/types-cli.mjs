// `arch-storyboard types`: the diagram types, what each is for, and the `init` templates that start one.
import { ABOUT, TYPES, TEMPLATES } from './types.mjs';
const pad = (s, n) => s + ' '.repeat(Math.max(1, n - s.length));
const rows = Object.keys(TYPES).map((t) => [t === 'layered' ? '(default)' : t, ABOUT[t][0], ABOUT[t][1]]);
console.log(rows.map(([t, d, i]) => `${pad(t, 12)}${pad(d, 66)}init: ${i}`).join('\n'));
console.log(`\n${Object.keys(TEMPLATES).length} templates: ${Object.keys(TEMPLATES).join(', ')}`);
