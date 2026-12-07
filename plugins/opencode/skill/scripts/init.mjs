// Start a spec from a worked example: `init <template> <spec.json>`. Never overwrites a file.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TEMPLATES = { architecture: '01-monolith-to-services', streaming: '02-batch-to-streaming', flow: '05-refund-process-flow', state: '06-order-state-machine', sequence: '07-checkout-sequence', timeline: '10-project-timeline', entity: '11-shop-data-model', class: '12-payment-classes', swimlane: '13-support-handoff', deployment: '14-deployment-regions', tree: '15-product-areas' };
const [name, out] = process.argv.slice(2);
if (!TEMPLATES[name] || !out) { console.error(`Usage: arch-storyboard init <${Object.keys(TEMPLATES).join('|')}> <spec.json>`); process.exit(2); }
if (existsSync(out)) { console.error(`${out} already exists; not overwriting it. Fix: choose another file name`); process.exit(1); }
mkdirSync(dirname(out), { recursive: true });
copyFileSync(join(root, 'examples', TEMPLATES[name], 'spec.json'), out);
console.log(`Wrote ${out} from the ${name} example. Edit it, then run: arch-storyboard validate ${out}`);
