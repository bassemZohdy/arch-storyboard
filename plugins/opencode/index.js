// Thin OpenCode wrapper: one command that tells the agent to follow the canonical skill.
import { Plugin } from '@opencode/plugin';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// In-repo: ../../SKILL.md. npm package: ./skill/SKILL.md. Materialised dist: ./SKILL.md.
const candidates = ['../../SKILL.md', './skill/SKILL.md', './SKILL.md'].map((p) => fileURLToPath(new URL(p, import.meta.url)));
const skill = candidates.find((p) => existsSync(p)) || candidates[0];
const instruction = (text) => `Use the arch-storyboard skill. Read ${skill} and its referenced docs first, then follow its workflow: gather the story, write a data-only spec, validate, build, verify, deliver the HTML. Request:\n\n${text}`;

export default Plugin.define({
  id: 'arch-storyboard',
  async setup(ctx) {
    await ctx.command.transform((editor) => {
      editor.add({
        name: 'arch-storyboard',
        description: 'Build an offline animated diagram told step by step: architecture, process flow, state machine or sequence',
        execute: async ({ sessionID, prompt, delivery }) => {
          await ctx.session.prompt({ ...prompt, sessionID, text: instruction(prompt.text), delivery });
        },
      });
    });
  },
});
