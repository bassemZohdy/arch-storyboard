// Print the CHANGELOG section for one version, for the release workflow's GitHub release notes.
// Falls back to the Unreleased section when the version has none yet (an un-changelogged tag).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const version = process.argv[2];
if (!version) { console.error('usage: node scripts/release-notes.mjs <version>'); process.exit(1); }
const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'CHANGELOG.md'), 'utf8');
const sections = text.split(/^## /m).slice(1); // each entry starts with "[1.1.0] - date" or "[Unreleased]"
const pick = (head) => sections.find((s) => s.startsWith(head));
const section = pick(`[${version}]`) ?? pick('[Unreleased]');
if (!section) { console.error(`CHANGELOG has no [${version}] section and no [Unreleased]`); process.exit(1); }
process.stdout.write(section.trimEnd() + '\n');
