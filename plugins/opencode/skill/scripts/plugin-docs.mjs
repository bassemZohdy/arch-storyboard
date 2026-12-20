// The Claude plugin ships Markdown only; its copy of the reference docs calls the npm package, not repo scripts.
const rules = (version) => {
  const npx = `arch-storyboard@${version}`;
  return [
    [/^npm install[^\n]*\n/gm, ''],
    [/node scripts\/validate\.mjs\s+examples\/01-monolith-to-services\/spec\.json/g, `${npx} validate spec.json`],
    [/node scripts\/build\.mjs\s+examples\/01-monolith-to-services\/spec\.json examples\/01-monolith-to-services/g, `${npx} build spec.json out/`],
    [/python3 scripts\/verify\.py examples\/01-monolith-to-services\/spec\.json examples\/01-monolith-to-services --shots examples\/01-monolith-to-services\/screenshots/g, `${npx} verify spec.json out/ --shots shots/`],
    [/`node scripts\/build\.mjs`/g, '`arch-storyboard build`'],
    [/`verify\.py` needs/g, '`verify` needs'],
    [/`scripts\/metrics\.mjs`/g, 'its text-metrics module'],
    [/`scripts\/validate\.mjs`/g, 'the packaged validator'],
  ];
};

// Generated docs are always LF, whatever the checkout's line endings (core.autocrlf writes CRLF on Windows).
const toLf = (text) => text.replace(/\r\n/g, '\n');

export const toPluginDoc = (text, version) => rules(version).reduce((t, [from, to]) => t.replace(from, to), toLf(text));

// The Claude plugin directory refuses an update that changes a live plugin's text, so its edition names no
// version number: the agent reads it from the plugin manifest, the one file a release has to change.
const WHERE = "This plugin's version is the `version` field of its plugin manifest, the JSON file in the hidden manifest folder at the top of this plugin (the plugin's top folder is two folders above this skill). Read it once, before the first command, and use that exact number wherever this skill says \"this plugin's version\" or shows `VERSION`.";
export const toDirectoryDoc = (input, version) => {
  const text = toLf(input);
  const v = version.replace(/[.+]/g, '\\$&');
  const out = text
    .replace(new RegExp(`arch-storyboard@${v}`, 'g'), 'arch-storyboard@VERSION')
    .replace(new RegExp(`exactly version ${v}\\b`, 'g'), "exactly this plugin's version")
    .replace(new RegExp(`version ${v} of the package`, 'g'), "this plugin's version of the package")
    .replace(new RegExp(`\`${v}\``, 'g'), "this plugin's version");
  if (out === text) return text;
  return out
    .replace(/^## Find the package\n/m, `## Find the package\n\n${WHERE}\n`)
    .replace(/^## Commands\n/m, "## Commands\n`VERSION` is this plugin's version; `running.md` says where to read it.\n");
};
