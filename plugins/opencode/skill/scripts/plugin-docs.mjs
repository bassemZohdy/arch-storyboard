// The Claude plugin ships Markdown only; its copy of the reference docs calls the npm package, not repo scripts.
const rules = (version) => {
  const npx = `npx arch-storyboard@${version}`;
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

export const toPluginDoc = (text, version) => rules(version).reduce((t, [from, to]) => t.replace(from, to), text);
