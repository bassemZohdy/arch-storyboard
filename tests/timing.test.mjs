// scripts/timing.mjs is the step timeline as data (the animated SVG export reads it); the page computes the same
// numbers itself. They must agree, or an exported animation would move packets at other times than the page does.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bakedData } from '../scripts/export.mjs';
import { stepTimeline } from '../scripts/timing.mjs';
import { buildExample, launch, skip, url } from './helpers-browser.mjs';

for (const name of ['05-refund-process-flow', '18-oauth-login', '40-chat-agent']) {
  test(`timing.mjs matches the page's hops, step by step: ${name}`, { skip }, async () => {
    const dir = buildExample(name), data = bakedData(readFileSync(join(dir, 'index.html'), 'utf8')), browser = await launch();
    try {
      const page = await browser.newPage();
      await page.goto(url(dir, '?paused'));
      for (let i = 0; i < data.steps.length; i++) {
        await page.evaluate((k) => window.__storyboard.go(k), i);
        const live = await page.evaluate(() => window.__storyboard.hops()), model = stepTimeline(data, i).hops;
        assert.equal(live.length, model.length, `step ${i + 1}: same number of hops`);
        live.forEach((h, k) => {
          assert.equal(h.edge, model[k].edge); assert.equal(h.dir, model[k].dir); assert.equal(h.kind, model[k].kind);
          assert.ok(Math.abs(h.start - model[k].start) < 1e-6 && Math.abs(h.dur - model[k].dur) < 1e-6, `step ${i + 1} hop ${k}: ${h.start}+${h.dur} vs ${model[k].start}+${model[k].dur}`);
          assert.equal(h.optional, model[k].optional);
        });
        const total = (await page.evaluate(() => window.__storyboard.duration())) / 1000;
        assert.ok(Math.abs(total - stepTimeline(data, i).total) < 0.002, `step ${i + 1}: ${total} s vs ${stepTimeline(data, i).total} s`);
      }
    } finally { await browser.close(); }
  });
}
