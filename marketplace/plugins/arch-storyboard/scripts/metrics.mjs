// Fixed, conservative advance widths (em) for the pinned sans-serif stack. No DOM, no browser, deterministic.
const adv = (c) => /[iljtfr.,:;'!|]/.test(c) ? .36 : /[mwMW@#%&]/.test(c) ? .82 : /[A-Z0-9]/.test(c) ? .72 : /[a-z]/.test(c) ? .56 : .6;
export const textWidth = (s, px) => Math.ceil([...String(s)].reduce((a, c) => a + adv(c), 0) * px) + 2;
