// Link end markers, one table for the page and the SVG export. Each is drawn pointing along +x with its tip at x = w
// (where the line meets the card), in a box w x 10 and scaled by the link's stroke width like any marker.
// Names: arrow (default end), arrow-open, triangle (inheritance), diamond (aggregation), diamond-filled (composition),
// one, many, zero-one, zero-many (crow's foot), none.
const S = (c, extra = '') => `stroke="${c}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" ${extra}`;
const foot = (x0, w, c) => `<path d="M${x0} 5L${w} 0.6M${x0} 5L${w} 5M${x0} 5L${w} 9.4" fill="none" ${S(c)}/>`;
export const MARKERS = {
  arrow: { w: 10, draw: (c) => `<path d="M0 1l9 4-9 4z" fill="${c}"/>`, ref: 9 },
  'arrow-open': { w: 10, draw: (c) => `<path d="M1 0.8L9.5 5L1 9.2" fill="none" ${S(c)}/>`, ref: 9.5 },
  triangle: { w: 11, draw: (c, bg) => `<path d="M0.8 0.8L10.2 5L0.8 9.2z" fill="${bg}" ${S(c)}/>`, ref: 10.2 },
  diamond: { w: 13, draw: (c, bg) => `<path d="M0.8 5L6.5 0.8L12.2 5L6.5 9.2z" fill="${bg}" ${S(c)}/>`, ref: 12.2 },
  'diamond-filled': { w: 13, draw: (c) => `<path d="M0.8 5L6.5 0.8L12.2 5L6.5 9.2z" fill="${c}" ${S(c)}/>`, ref: 12.2 },
  one: { w: 9, draw: (c) => `<path d="M3 0.6V9.4M6.5 0.6V9.4" fill="none" ${S(c)}/>`, ref: 8.5 },
  many: { w: 10, draw: (c) => foot(0.6, 9.4, c), ref: 9.4 },
  'zero-one': { w: 14, draw: (c, bg) => `<circle cx="4" cy="5" r="2.6" fill="${bg}" ${S(c)}/><path d="M10 0.6V9.4" fill="none" ${S(c)}/>`, ref: 13.5 },
  'zero-many': { w: 16, draw: (c, bg) => `<circle cx="3.4" cy="5" r="2.6" fill="${bg}" ${S(c)}/>${foot(6.6, 15.4, c)}`, ref: 15.4 },
};
export const MARKER_NAMES = [...Object.keys(MARKERS), 'none'];
// Markup of one <marker> element. `which` is "end" or "start"; a start marker is drawn mirrored by the renderer.
export const markerMarkup = (id, name, color, bg, which = 'end') => {
  const m = MARKERS[name];
  return `<marker id="${id}" viewBox="0 0 ${m.w} 10" refX="${m.ref}" refY="5" markerWidth="${+(.7 * m.w).toFixed(2)}" markerHeight="7" orient="${which === 'start' ? 'auto-start-reverse' : 'auto'}">${m.draw(color, bg)}</marker>`;
};
export const endsOf = (kind) => ({ end: kind.end ?? 'arrow', start: kind.start ?? 'none' });
