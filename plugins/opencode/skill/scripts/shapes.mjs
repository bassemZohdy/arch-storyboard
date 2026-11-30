// Node outlines drawn inside the same w x h box as a card, so layout and overlap checks do not change.
// mid: text is centred and the icon is dropped; dy: text shift; fit: share of the width text may use; pad: extra side padding.
export const NODE_SHAPES = { database: { dy: 5 }, queue: { pad: 10 }, device: { dy: -5 }, document: { dy: -4 },
  cloud: { mid: 1, dy: 4, fit: .72 }, decision: { mid: 1, fit: .56 }, terminal: { mid: 1, fit: .86 } };
export const outline = (s, w, h) => { const r = 7, m = h / 2; return ({
  database: `M0 ${r}A${w / 2} ${r} 0 0 1 ${w} ${r}V${h - r}A${w / 2} ${r} 0 0 1 0 ${h - r}ZM0 ${r}A${w / 2} ${r} 0 0 0 ${w} ${r}`,
  queue: `M${r} 0H${w - r}A${r} ${m} 0 0 1 ${w - r} ${h}H${r}A${r} ${m} 0 0 1 ${r} 0ZM${w - r} 0A${r} ${m} 0 0 0 ${w - r} ${h}`,
  device: `M6 0H${w - 6}Q${w} 0 ${w} 6V${h - 15}Q${w} ${h - 9} ${w - 6} ${h - 9}H6Q0 ${h - 9} 0 ${h - 15}V6Q0 0 6 0ZM${w / 2} ${h - 9}V${h - 1}M${w / 2 - 20} ${h - 1}H${w / 2 + 20}`,
  document: `M0 0H${w}V${h - 7}Q${.75 * w} ${h - 16} ${w / 2} ${h - 7}T0 ${h - 7}Z`,
  cloud: `M${.2 * w} ${h}C0 ${h} 0 ${.45 * h} ${.16 * w} ${.42 * h}C${.14 * w} ${.1 * h} ${.42 * w} 0 ${.52 * w} ${.2 * h}C${.66 * w} 0 ${.96 * w} ${.12 * h} ${.86 * w} ${.46 * h}C${w} ${.5 * h} ${w} ${h} ${.82 * w} ${h}Z`,
  decision: `M${w / 2} 0L${w} ${m}L${w / 2} ${h}L0 ${m}Z`,
  terminal: `M${m} 0H${w - m}A${m} ${m} 0 0 1 ${w - m} ${h}H${m}A${m} ${m} 0 0 1 ${m} 0Z`,
})[s]; };
