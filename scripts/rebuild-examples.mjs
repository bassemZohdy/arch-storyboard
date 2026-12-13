#!/usr/bin/env node
// Rebuilds every examples/*/spec.json and exits 1 if any build fails (all are attempted).
import { readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
for (const d of readdirSync(join(root, 'examples')).sort()) {
  const spec = join(root, 'examples', d, 'spec.json');
  if (!existsSync(spec)) continue;
  try { execFileSync('node', [join(root, 'scripts/build.mjs'), spec, join(root, 'examples', d)], { stdio: ['ignore', 'ignore', 'pipe'] }); console.log('ok  ', d); }
  catch (e) { bad++; console.log('FAIL', d, String(e.stderr || e.message).trim().split('\n').pop()); }
}
process.exit(bad ? 1 : 0);
