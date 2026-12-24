// Dark and light palettes as CSS variables. Spec colours are written for dark; light variants are derived.
const NAMES = 'bg panel card ink mute line ctl ctlb hover dot acc acci ok oki sub li box new newi chg chgi ghi unc cok cokt cwn cwnt cid cdf cdfs cdft k0 fail faili'.split(' ');
const DARK = '#0a0f1d #111827 #131c31 #e5e9f2 #9aa6bd #1e293b #1e293b #3b4a63 #27364f #0f172a #38bdf8 #04121c #4ade80 #04140a #cbd5e1 #17233a #64748b #fb923c #1c0b00 #facc15 #1c1500 #fdba74 #94a3b8 #052e1a #bbf7d0 #3b2a05 #fde68a #1e293b #172554 #60a5fa #dbeafe #94a3b8 #f87171 #1c0505'.split(' ');
const LIGHT = '#f3f5f9 #ffffff #ffffff #0f172a #4b5a73 #d5dbe6 #eef1f6 #b3bdcd #e1e7f0 #ffffff #0369a1 #ffffff #15803d #ffffff #334155 #eef1f6 #64748b #c2410c #ffffff #a16207 #ffffff #9a3412 #64748b #dcfce7 #14532d #fef9c3 #713f12 #eef1f6 #dbeafe #1d4ed8 #1e3a8a #64748b #b91c1c #ffffff'.split(' ');
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => { const [r, g, b] = rgb(h).map((c) => (c /= 255) <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
// Darken a dark-mode colour until it has 3:1 contrast on a white card.
export const onLight = (h) => { let c = h; for (let k = .95; 1.05 / (lum(c) + .05) < 3 && k > 0; k -= .05) c = '#' + rgb(h).map((v) => Math.round(v * k).toString(16).padStart(2, '0')).join(''); return c; };
const name = (p, k) => `--${p}-${k.replace(/[^\w-]/g, '_')}`;
export const ref = (p, k) => `var(${name(p, k)})`;
// spec.theme / spec.lightTheme override {bg, panel, card, ink, muted}; kinds may carry their own `light` colour.
export function palettes(spec) {
  const base = (vals, over = {}) => Object.fromEntries(NAMES.map((n, i) => ['--' + n, over[n === 'mute' ? 'muted' : n] || vals[i]]));
  const dark = base(DARK, spec.theme), light = base(LIGHT, spec.lightTheme);
  for (const [p, set] of [['k', spec.kinds], ['e', spec.edgeKinds], ['t', spec.traffic]]) for (const [k, v] of Object.entries(set || {})) {
    dark[name(p, k)] = v.color; light[name(p, k)] = v.light || onLight(v.color);
  }
  return { dark, light };
}
export const css = (vars) => { const block = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(';'); return `:root{${block(vars.light)}}:root[data-theme=dark]{${block(vars.dark)}}`; };
