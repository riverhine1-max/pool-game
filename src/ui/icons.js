import { ICON_ART } from './iconart.js';

// Small SVG icons for the four powers, used in the match HUD, the Power Locker and the cue panel.

const rays = (n, r0, r1, w) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return `<line x1="${32 + Math.cos(a) * r0}" y1="${32 + Math.sin(a) * r0}" x2="${32 + Math.cos(a) * r1}" y2="${32 + Math.sin(a) * r1}" stroke-width="${w}"/>`; }).join('');

export function powerIcon(id, size = 40) {
  if (ICON_ART[id]) return `<img class="pico" src="${ICON_ART[id]}" width="${size}" height="${size}" alt="" draggable="false">`;
  const head = `<svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">`;
  if (id === 'explosion') return `${head}<defs><radialGradient id="ex${size}" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff2c8"/><stop offset=".45" stop-color="#ffa63a"/><stop offset="1" stop-color="#ff5a00" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="30" fill="url(#ex${size})"/><g stroke="#ff9a2e" stroke-linecap="round">${rays(14, 14, 28, 2.6)}</g><circle cx="32" cy="32" r="9" fill="#f6e7c8"/></svg>`;
  if (id === 'ghost') return `${head}<circle cx="16" cy="34" r="11" fill="#9a6cff" fill-opacity=".25"/><circle cx="29" cy="32" r="12" fill="#a77bff" fill-opacity=".45"/><circle cx="46" cy="30" r="13" fill="#f4f0ff"/><circle cx="46" cy="30" r="13" fill="none" stroke="#c9b2ff" stroke-width="1.6"/></svg>`;
  if (id === 'pull') return `${head}<ellipse cx="32" cy="40" rx="20" ry="9" fill="#120a1c" stroke="#d9b15c" stroke-width="2.2"/><g fill="none" stroke="#c07cff" stroke-linecap="round" stroke-width="2.4"><path d="M10 26c4-12 26-16 40-8"/><path d="M16 22c8-7 22-6 30 0" stroke-opacity=".75"/><path d="M54 20c-3 8-12 12-20 14" stroke-opacity=".6"/></g></svg>`;
  if (id === 'second') return `${head}<path d="M42 14c10 2 16 10 14 20-2 9-10 15-20 14H20" fill="none" stroke="#4aa8ff" stroke-width="7" stroke-linecap="round"/><path d="M28 36L14 48l14 12" fill="none" stroke="#7cc4ff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" transform="translate(0,-8)"/></svg>`;
  return '';
}
