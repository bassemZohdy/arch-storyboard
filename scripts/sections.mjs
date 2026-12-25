// Sectioned node: a title, optional sub-lines, then named blocks of lines separated by rules.
// Used by the build (positions), the validator (fit) and, through the baked `lines` and `rules`, the page and the export.
import { textWidth } from './metrics.mjs';
import { NODE_SHAPES } from './shapes.mjs';

export const TITLE_H = 16, LINE_H = 15, GAP = 9;
export const sectionLines = (n) => (n.sections || []).map((s) => [...(s.title ? [s.title] : []), ...(s.lines || [])]);
export const contentHeight = (n) => TITLE_H + LINE_H * (n.sub || []).length + sectionLines(n).reduce((a, ls) => a + GAP + LINE_H * ls.length, 0);
export const allTexts = (n) => [n.title, ...(n.sub || []), ...sectionLines(n).flat()];

// The width a card's text may use: the card less its side padding, the icon (20 px) unless the shape is a centred one, and the
// shape's own padding and fit. validate and the CALM reader both measure with it.
export const textRoom = (w, shape, hasIcon) => { const sx = NODE_SHAPES[shape] || {}; return Math.floor((w - 20 - (!sx.mid && hasIcon ? 20 : 0) - (sx.pad || 0)) * (sx.fit || 1)); };

// Smallest box that holds the text, with the same side padding the plain card uses.
export const autoSize = (n, minW = 120) => [Math.max(minW, Math.ceil(Math.max(...allTexts(n).map((t) => textWidth(t, 13))) + 40)), contentHeight(n) + 16];

// Baked lines and rule positions for a node of height h, text starting at x.
export function layoutNode(n, h, x, dy = 0) {
  const lines = [{ text: n.title, cls: 't', h: TITLE_H }, ...(n.sub || []).map((t) => ({ text: t, cls: 's', h: LINE_H }))];
  const rules = [];
  let y = (h - contentHeight(n)) / 2 + dy;
  const out = [];
  lines.forEach((l) => { y += l.h; out.push({ ...l, y: y - 4, x }); });
  (n.sections || []).forEach((s) => {
    rules.push(y + GAP / 2 - 1); y += GAP;
    [...(s.title ? [{ text: s.title, cls: 'sh' }] : []), ...(s.lines || []).map((t) => ({ text: t, cls: 's' }))]
      .forEach((l) => { y += LINE_H; out.push({ ...l, h: LINE_H, y: y - 4, x }); });
  });
  return { lines: out, rules };
}
