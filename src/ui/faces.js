// Small helpers shared by the scoreboard and the versus intro: the little ball "faces" used where a player has no portrait, and text that
// always shows in full (it shrinks to fit its box, and breaks onto a second line when it must, instead of ending in "...").

/** The first letter or digit of a name, upper case. */
export const initial = (name) => { const m = String(name || '').trim().match(/[A-Za-z0-9]/); return m ? m[0].toUpperCase() : '?'; };

let uidN = 0;
/** A glossy pool ball carrying a letter in its white spot: the black eight ('eight') or the yellow nine ('nine'). Inline SVG, so it is crisp at any size. */
export function ballArt(letter, kind = 'eight') {
  const id = 'fb' + (uidN++), eight = kind === 'eight';
  const body = eight ? ['#6a6a6a', '#1b1b1b', '#000'] : ['#ffe27a', '#e8a91c', '#a86f08'];
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false"><defs><radialGradient id="${id}" cx=".36" cy=".3" r=".9"><stop offset="0" stop-color="${body[0]}"/><stop offset=".45" stop-color="${body[1]}"/><stop offset="1" stop-color="${body[2]}"/></radialGradient></defs>
<circle cx="50" cy="50" r="49" fill="url(#${id})"/><circle cx="50" cy="48" r="23" fill="#f6efd9"/><text x="50" y="${eight ? 58 : 58}" text-anchor="middle" font-family="Georgia,serif" font-size="30" font-weight="700" fill="#101010">${String(letter).replace(/[<&]/g, '')}</text><ellipse cx="34" cy="26" rx="15" ry="8" fill="#fff" opacity=".4" transform="rotate(-32 34 26)"/></svg>`;
}

/**
 * Make `el`'s text fit its width without being cut: it shrinks (down to `minScale` of its normal size); past that it breaks onto up to `maxLines`
 * lines, shrinking further if it has to. Call again whenever the text or the box changes.
 */
export function fitText(el, { minScale = 0.62, maxLines = 2 } = {}) {
  if (!el) return;
  el.style.fontSize = ''; el.style.whiteSpace = 'nowrap'; el.style.lineHeight = '';
  const w = el.clientWidth; if (!w) return;
  const base = parseFloat(getComputedStyle(el).fontSize) || 16;
  if (el.scrollWidth <= w + 1) return;
  const k = w / el.scrollWidth;
  if (k >= minScale) { el.style.fontSize = (base * k * 0.97).toFixed(1) + 'px'; return; }
  el.style.whiteSpace = 'normal'; el.style.lineHeight = '1.04';
  let fs = base * 0.84; el.style.fontSize = fs.toFixed(1) + 'px';
  for (let n = 0; n < 16; n++) { if (el.scrollWidth <= w + 1 && el.scrollHeight <= fs * 1.04 * maxLines + 3) break; fs *= 0.93; el.style.fontSize = fs.toFixed(1) + 'px'; }
}
