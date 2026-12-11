// Writes references/types.md from the registry: one table of every type, its required fields and the template to copy.
// Usage: node scripts/types-doc.mjs [out-file]
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain } from './main.mjs';
import { ABOUT, TYPES, TEMPLATES } from './types.mjs';

export const typesDoc = () => `# Diagram types

Generated from the type registry; do not edit by hand (maintainers regenerate it with the types-doc script).

| \`diagram\` | Use it for | Fields you write | Start from |
|---|---|---|---|
${Object.keys(TYPES).map((t) => `| ${t === 'layered' ? '(omit)' : `\`${t}\``} | ${ABOUT[t][0]} | ${ABOUT[t][2]} | ${ABOUT[t][1].split(', ').map((n) => `\`init ${n}\` (examples/${TEMPLATES[n]})`).join(', ')} |`).join('\n')}

Field details are in \`spec-schema.md\`.
`;
if (isMain(import.meta.url)) {
  const out = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..', 'references', 'types.md');
  writeFileSync(out, typesDoc()); console.log(`wrote ${out}`);
}
