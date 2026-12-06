// One JSON verdict for `validate --json` and `build --json`: the same path, problem and fix the text output prints.
export function problemOf(message) {
  let m = /^Invalid spec at (.+?): (.*?)\. Fix: (.*)$/s.exec(message);
  if (m) return { path: m[1], problem: m[2], fix: m[3] };
  m = /^Build check failed: (.*?)\. Fix: (.*)$/s.exec(message);
  if (m) return { path: '$', problem: m[1], fix: m[2] };
  return { path: '$', problem: message, fix: 'read the message and correct the spec' };
}
export const verdict = (extra = {}) => ({ ok: true, problems: [], ...extra });
export const failure = (e) => ({ ok: false, problems: [problemOf(e.message)] });
