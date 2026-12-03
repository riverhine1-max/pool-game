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

// ---- personal looks: each player gets a ball number and a backdrop (colour + pattern) that always come from their name -------------------------------

const hash = (str) => { let h = 2166136261; for (const ch of String(str || '').toUpperCase()) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
/** The ball a name always gets: 1 to 15 (never the cue ball), different from `avoid` so two players never share one. */
export function ballFor(name, avoid = 0) { let n = (hash(name) % 15) + 1; if (n === avoid) n = (n % 15) + 1; return n; }

/** Curated backdrop colours (glow, mid, deep) and the line / dot patterns that go with them (see `.vs-half.pat-N` in style.css). */
const PALETTES = [
  { name: 'emerald', c: ['#2f8a56', '#0f3a25', '#04120b'], rim: 0x7fe0a8 }, { name: 'burgundy', c: ['#9a2f43', '#43101a', '#17050b'], rim: 0xff9aa8 },
  { name: 'sapphire', c: ['#3568c4', '#112c66', '#050f26'], rim: 0x8fb4ff }, { name: 'amber', c: ['#c5802c', '#5a3209', '#200f03'], rim: 0xffcf86 },
  { name: 'violet', c: ['#7444b8', '#301662', '#100722'], rim: 0xc9a0ff }, { name: 'teal', c: ['#22979a', '#0b4247', '#031819'], rim: 0x86eef0 },
  { name: 'crimson', c: ['#c0302e', '#521010', '#1b0404'], rim: 0xff9c8a }, { name: 'slate', c: ['#5f6f8a', '#222c3c', '#090c13'], rim: 0xbcd0f0 },
];
const PATTERNS = 6;
/** A player's backdrop from their name: { c: [glow, mid, deep], pat, rim, mono }. `other` (the other player's look) is avoided so the two sides never match. */
export function lookFor(name, other = null) {
  const h = hash(name); let pi = h % PALETTES.length, pat = (h >>> 5) % PATTERNS;
  const fam = { emerald: 'g', teal: 'g', burgundy: 'r', crimson: 'r', sapphire: 'b', slate: 'b', amber: 'o', violet: 'v' };
  if (other) for (let k = 0; k < PALETTES.length && fam[PALETTES[pi].name] === fam[other.name]; k++) pi = (pi + 1) % PALETTES.length;       // never the same colour family as the other side
  if (other && other.pat === pat) pat = (pat + 2) % PATTERNS;
  const P = PALETTES[pi]; return { name: P.name, c: P.c, rim: P.rim, pat, mono: initial(name) };
}
