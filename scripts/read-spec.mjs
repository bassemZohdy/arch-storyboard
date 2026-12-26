// Reads a spec file for every command. Windows PowerShell writes a UTF-8 byte-order mark, which JSON.parse rejects, so it is
// stripped here; a missing file or invalid JSON becomes an error that names the file and says how to fix it.
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { calmKind } from './calm.mjs';
import { specFromCalm } from './calm-spec.mjs';
import { peekCalm, specFromSecond } from './calm-second.mjs';
import { specFromTimeline, specFromSecondTimeline } from './calm-timeline.mjs';

export const stripBom = (text) => text.replace(/^\uFEFF/, '');
const isSecond = (json) => json !== null && typeof json === 'object' && !Array.isArray(json) && Object.hasOwn(json, 'calm');

// A second file over a CALM timeline (TASK-197.3) is read by its own reader; over an architecture it is specFromSecond. peekCalm reads the
// calm file without throwing: any problem with it is named by the reader that follows, so the messages stay as they were.
const secondSpec = (json, folder) => {
  const timeline = peekCalm(json, folder);
  return calmKind(timeline) === 'timeline' ? specFromSecondTimeline(json, folder, timeline) : specFromSecond(json, folder);
};
// The raw text, byte-order mark included: fmt --check must see a BOM to report it.
export const readSpecText = (file) => {
  try { return readFileSync(file, 'utf8'); }
  catch (e) { throw new Error(`Cannot read ${file}: ${e.code === 'ENOENT' ? 'the file does not exist' : e.message}. Fix: pass the path of an existing spec file`); }
};
export const parseSpec = (file, text = readSpecText(file)) => {
  let json;
  try { json = JSON.parse(stripBom(text)); }
  catch (e) { throw new Error(`Invalid JSON in ${file}: ${e.message}. Fix: make the file valid JSON`); }
  // A CALM architecture (TASK-186.2) becomes a spec here, so every command that reads a spec reads it too. A second file with a calm
  // field (TASK-186.3) is laid over the CALM file it names, which is read from the folder of the second file.
  // A CALM timeline (TASK-197) is read from its own folder: its moments name architectures beside it.
  if (calmKind(json) === 'timeline') return specFromTimeline(json, basename(file), dirname(file));
  if (calmKind(json)) return specFromCalm(json, basename(file));
  return isSecond(json) ? secondSpec(json, dirname(file)) : json;
};
