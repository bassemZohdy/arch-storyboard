// True when the module at `url` is the script Node was started with. Both sides are resolved to real paths:
// Node resolves the entry script's symlinks in import.meta.url but not in process.argv[1], so a plain comparison
// fails through a symlinked install (and the command would then do nothing and exit 0), and on Windows separators.
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const isMain = (url) => {
  try { return !!process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url)); } catch { return false; }
};
