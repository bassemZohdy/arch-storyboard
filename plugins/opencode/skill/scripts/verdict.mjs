// One JSON verdict for `validate --json` and `build --json`: the same path, problem and fix the text output prints.
export function problemOf(message) {
  let m = /^Invalid CALM file (.+?) at (\$\S*): (.*?)\. Fix: (.*)$/s.exec(message);
  if (m) return { file: m[1], path: m[2], problem: m[3], fix: m[4] };
  m = /^Invalid spec at (.+?): (.*?)\. Fix: (.*)$/s.exec(message);
  if (m) return { path: m[1], problem: m[2], fix: m[3] };
  m = /^Build check failed: (.*?)\. Fix: (.*)$/s.exec(message);
  if (m) return { path: '$', problem: m[1], fix: m[2] };
  m = /^(.*?)\. Fix: (.*)$/s.exec(message); // a file or JSON problem from read-spec.mjs, which names its file
  if (m) return { path: '$', problem: m[1], fix: m[2] };
  return { path: '$', problem: message, fix: 'read the message and correct the spec' };
}
// An error the tools expect (a spec problem, a failed build check, an unreadable file): its message is the whole report.
// Anything else is a bug or an unexpected failure, which prints its stack.
export const expected = (e) => /^(Invalid spec at |Build check failed: |Cannot read |Invalid JSON in |Invalid CALM file )/.test(e?.message ?? '');
export const verdict = (extra = {}) => ({ ok: true, problems: [], ...extra });
export const failure = (e) => ({ ok: false, problems: [problemOf(e.message)] });
