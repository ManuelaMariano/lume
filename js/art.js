// lume. — ilustrações vetoriais originais (logo, estrela cromada, câmera Y2K).
// Todas desenhadas para este projeto; sem uso de imagens de terceiros.

export const STAR_PATH = 'M50 0C54 34 66 46 100 50 66 54 54 66 50 100 46 66 34 54 0 50 34 46 46 34 50 0Z';

let gid = 0;
/** Estrela cromada de quatro pontas em SVG (size = lado em px do viewBox de destino). */
export function chromeStarDefs(id) {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset=".28" stop-color="#b9b9c6"/>
    <stop offset=".5" stop-color="#ffffff"/><stop offset=".72" stop-color="#7c7c8c"/>
    <stop offset="1" stop-color="#e9e9f2"/></linearGradient>`;
}
export function chromeStarSVG({ x = 0, y = 0, size = 40, id } = {}) {
  const g = id || `cs${++gid}`;
  const k = size / 100;
  return `<g transform="translate(${x} ${y}) scale(${k})"><defs>${chromeStarDefs(g)}</defs>
    <path d="${STAR_PATH}" fill="url(#${g})" stroke="#6f6f80" stroke-width="${1.6 / Math.max(k, .2)}" stroke-opacity=".55"/>
    <path d="M50 10C52 36 60 44 84 50 60 48 52 40 50 10Z" fill="#fff" opacity=".7"/></g>`;
}
export function chromeStarIcon(size = 40) {
  return `<svg class="chrome-star" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">${chromeStarSVG({ size: 100 })}</svg>`;
}

export function logoSVG({ title = 'lume.' } = {}) {
  const id = `lg${++gid}`;
  return `<svg class="logo" viewBox="0 0 420 150" role="img" aria-label="${title}">
  <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a1fd6"/><stop offset="1" stop-color="#5a0796"/></linearGradient></defs>
  <ellipse cx="196" cy="88" rx="188" ry="44" transform="rotate(-9 196 88)" fill="none" stroke="#b892ef" stroke-width="2.4"/>
  <text x="26" y="114" font-family="Poppins, sans-serif" font-style="italic" font-weight="900" font-size="112" letter-spacing="-5" fill="url(#${id})">lume.</text>
  ${chromeStarSVG({ x: 316, y: 4, size: 64 })}
</svg>`;
}

export function cameraSVG() {
  const p = `cam${++gid}`;
  return `<svg class="camera-art" viewBox="0 0 400 300" aria-hidden="true" focusable="false">
<defs>
  <linearGradient id="${p}body" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f4f3f8"/><stop offset=".35" stop-color="#c7c5d2"/><stop offset=".6" stop-color="#e9e8f0"/><stop offset="1" stop-color="#9c99ab"/></linearGradient>
  <pattern id="${p}brush" width="400" height="3" patternUnits="userSpaceOnUse"><rect width="400" height="1" fill="#fff" opacity=".18"/></pattern>
  <radialGradient id="${p}lens" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#d6b8ff"/><stop offset=".35" stop-color="#7a3fc4"/><stop offset=".75" stop-color="#2a0b47"/><stop offset="1" stop-color="#14051f"/></radialGradient>
  <linearGradient id="${p}ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#9d9aac"/><stop offset="1" stop-color="#e6e4ee"/></linearGradient>
  <linearGradient id="${p}flash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dcd6ea"/></linearGradient>
  <radialGradient id="${p}gem" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#f3e8ff"/><stop offset=".5" stop-color="#b98af0"/><stop offset="1" stop-color="#7d3fc8"/></radialGradient>
</defs>
<g class="camera-art__strap">
  <path d="M120 96 C 104 120, 96 150, 98 176" fill="none" stroke="#bfbfcc" stroke-width="3"/>
  ${[118, 136, 154].map((cy, i) => `<circle cx="${99 - i * .6}" cy="${cy}" r="8" fill="url(#${p}gem)" opacity=".9"/>`).join('')}
  <g transform="translate(64 166) rotate(-12)"><path d="M36 0 46 22 70 25 52 41 57 66 36 54 15 66 20 41 2 25 26 22Z" fill="url(#${p}gem)" opacity=".92" stroke="#8a52d0" stroke-width="1.5"/><path d="M30 14 36 6 40 16Z" fill="#fff" opacity=".7"/></g>
</g>
<g transform="rotate(-7 250 150)">
  <rect x="112" y="72" width="270" height="168" rx="26" fill="url(#${p}body)" stroke="#8d8a9c" stroke-width="2"/>
  <rect x="112" y="72" width="270" height="168" rx="26" fill="url(#${p}brush)"/>
  <rect x="150" y="60" width="44" height="16" rx="5" fill="url(#${p}ring)" stroke="#8d8a9c"/>
  <rect x="200" y="96" width="64" height="30" rx="5" fill="url(#${p}flash)" stroke="#9f9bb0" stroke-width="2"/>
  <path d="M206 101h52M206 107h52M206 113h52M206 119h52" stroke="#c7c2d6" stroke-width="1.2"/>
  <circle cx="280" cy="108" r="6" fill="#3a2350" stroke="#9f9bb0"/>
  <ellipse cx="160" cy="168" rx="13" ry="30" fill="#b48ce8" stroke="#8d62cc" stroke-width="2"/>
  <ellipse cx="156" cy="156" rx="4" ry="10" fill="#fff" opacity=".55"/>
  <circle cx="300" cy="170" r="58" fill="url(#${p}ring)" stroke="#8d8a9c" stroke-width="2"/>
  <circle cx="300" cy="170" r="46" fill="#3b3646"/>
  <circle cx="300" cy="170" r="40" fill="url(#${p}ring)"/>
  <circle cx="300" cy="170" r="31" fill="url(#${p}lens)"/>
  <circle cx="288" cy="157" r="8" fill="#fff" opacity=".55"/>
  <circle cx="312" cy="184" r="3" fill="#fff" opacity=".35"/>
  <path d="M128 86c30-8 80-10 120-8" stroke="#fff" stroke-width="3" opacity=".6" fill="none" stroke-linecap="round"/>
</g>
<g class="camera-art__flare"><path d="M232 82l3 11 11 3-11 3-3 11-3-11-11-3 11-3z" fill="#fff"/></g>
</svg>`;
}
