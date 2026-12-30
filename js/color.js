// lume. — contas de cor (sem DOM): mistura, contraste e escolha de texto legível.
export const isHex = (v) => typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);
export const toRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const toHex = (rgb) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
/** Mistura a → b (t de 0 a 1). */
export const mix = (a, b, t) => { const x = toRGB(a), y = toRGB(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
export const alpha = (hex, a) => `rgba(${toRGB(hex).join(',')},${Math.round(a * 1000) / 1000})`;
export function luminance(hex) {
  const [r, g, b] = toRGB(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export const isDark = (hex) => luminance(hex) < 0.22;
/** Aproxima a cor do preto ou do branco até alcançar o contraste pedido sobre o fundo. */
export function readable(color, bg, min = 4.5) {
  if (contrast(color, bg) >= min) return color;
  const target = contrast('#FFFFFF', bg) > contrast('#120817', bg) ? '#FFFFFF' : '#120817';
  for (let t = 0.1; t < 1; t += 0.1) { const c = mix(color, target, t); if (contrast(c, bg) >= min) return c; }
  return target;
}
