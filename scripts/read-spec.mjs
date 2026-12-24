// Reads a spec file for every command. Windows PowerShell writes a UTF-8 byte-order mark, which JSON.parse rejects, so it is
// stripped here; a missing file or invalid JSON becomes an error that names the file and says how to fix it.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { calmKind, specFromCalm } from './calm.mjs';

export const stripBom = (text) => text.replace(/^\uFEFF/, '');
// The raw text, byte-order mark included: fmt --check must see a BOM to report it.
export const readSpecText = (file) => {
  try { return readFileSync(file, 'utf8'); }
  catch (e) { throw new Error(`Cannot read ${file}: ${e.code === 'ENOENT' ? 'the file does not exist' : e.message}. Fix: pass the path of an existing spec file`); }
};
export const parseSpec = (file, text = readSpecText(file)) => {
  let json;
  try { json = JSON.parse(stripBom(text)); }
  catch (e) { throw new Error(`Invalid JSON in ${file}: ${e.message}. Fix: make the file valid JSON`); }
  // A CALM architecture (TASK-186.2) becomes a spec here, so every command that reads a spec reads it too.
  return calmKind(json) ? specFromCalm(json, basename(file)) : json;
};
