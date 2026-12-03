// The artwork on a chapter's shelf: the five things you can play (an 8-ball, a 9-ball, a trophy, and the two balls in laurel wreaths for the
// Hard matches), each standing on a little brass plinth. Drawn as inline SVG so it stays crisp at any size and needs no image files.

const plinth = (id) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1d58a"/><stop offset=".5" stop-color="#b98a2e"/><stop offset="1" stop-color="#6e4d14"/></linearGradient></defs>
<ellipse cx="50" cy="112" rx="30" ry="5" fill="#000" opacity=".4"/><rect x="25" y="103" width="50" height="9" rx="3" fill="url(#${id})"/><rect x="31" y="100" width="38" height="4" rx="2" fill="url(#${id})"/>`;

const ball8 = (id) => `<defs><radialGradient id="${id}" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#6a6a6a"/><stop offset=".3" stop-color="#1b1b1b"/><stop offset="1" stop-color="#000"/></radialGradient></defs>
<circle cx="50" cy="62" r="34" fill="url(#${id})"/><circle cx="50" cy="58" r="14.5" fill="#f3e9cf"/><text x="50" y="65.5" text-anchor="middle" font-family="Georgia,serif" font-size="21" font-weight="700" fill="#101010">8</text>
<ellipse cx="38" cy="42" rx="10" ry="5.5" fill="#fff" opacity=".34" transform="rotate(-32 38 42)"/>`;

const ball9 = (id) => `<defs><radialGradient id="${id}a" cx=".36" cy=".3" r=".9"><stop offset="0" stop-color="#fffbe8"/><stop offset="1" stop-color="#cdbf94"/></radialGradient>
<radialGradient id="${id}b" cx=".36" cy=".3" r=".9"><stop offset="0" stop-color="#ffe27a"/><stop offset=".6" stop-color="#e8a91c"/><stop offset="1" stop-color="#a86f08"/></radialGradient><clipPath id="${id}c"><circle cx="50" cy="62" r="34"/></clipPath></defs>
<circle cx="50" cy="62" r="34" fill="url(#${id}a)"/><g clip-path="url(#${id}c)"><rect x="10" y="40" width="80" height="44" fill="url(#${id}b)"/></g>
<circle cx="50" cy="62" r="34" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="1.2"/><circle cx="50" cy="62" r="14.5" fill="#f6efd9"/><text x="50" y="69.5" text-anchor="middle" font-family="Georgia,serif" font-size="21" font-weight="700" fill="#101010">9</text>
<ellipse cx="38" cy="42" rx="10" ry="5.5" fill="#fff" opacity=".4" transform="rotate(-32 38 42)"/>`;

const trophy = (id) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a5f14"/><stop offset=".3" stop-color="#f4d680"/><stop offset=".55" stop-color="#d9a73a"/><stop offset="1" stop-color="#7d5410"/></linearGradient>
<linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7a4a22"/><stop offset="1" stop-color="#3b200c"/></linearGradient></defs>
<g fill="none" stroke="url(#${id})" stroke-width="4.5" stroke-linecap="round"><path d="M30 26 C6 24 8 56 36 60"/><path d="M70 26 C94 24 92 56 64 60"/></g>
<path d="M27 18 H73 C73 52 64 62 54 66 V80 H66 V90 H34 V80 H46 V66 C36 62 27 52 27 18 Z" fill="url(#${id})"/>
<ellipse cx="50" cy="19" rx="23" ry="3.2" fill="#fbe7a6" opacity=".7"/>
<g stroke="#7a5412" stroke-width="2" stroke-linecap="round" opacity=".8"><path d="M40 30 L60 50"/><path d="M60 30 L40 50"/></g><circle cx="50" cy="40" r="3.2" fill="#fff4cf" stroke="#7a5412" stroke-width="1"/>
<rect x="30" y="89" width="40" height="12" rx="2" fill="url(#${id}w)"/>`;

function wreath(id) {
  let leaves = '';
  for (const side of [-1, 1]) for (let k = 0; k < 8; k++) {                 // eight leaves up each side of the ball, tilting inward at the top
    const t = k / 7, a = (-70 + t * 150) * Math.PI / 180, x = 50 + side * 40 * Math.cos(a), y = 66 - 40 * Math.sin(a), tilt = side * (-30 + t * 110);
    leaves += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3.3" ry="8.4" fill="url(#${id})" transform="rotate(${tilt.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dd90"/><stop offset=".6" stop-color="#c8963a"/><stop offset="1" stop-color="#7d5410"/></linearGradient></defs>${leaves}
<path d="M30 96 C42 104 58 104 70 96" fill="none" stroke="url(#${id})" stroke-width="3.5" stroke-linecap="round"/>`;
}

const hardBall = (id, nine) => wreath(id + 'w') + `<g transform="translate(50 60) scale(.8) translate(-50 -62)">${nine ? ball9(id + 'n') : ball8(id + 'e')}</g>`;

const lock = (id) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d684"/><stop offset="1" stop-color="#a87a22"/></linearGradient></defs>
<g transform="translate(50 84)"><circle r="14" fill="#000" opacity=".35"/><path d="M-5 -2 v-5 a5 5 0 0 1 10 0 v5" fill="none" stroke="url(#${id})" stroke-width="3"/><rect x="-8" y="-2" width="16" height="12" rx="2.5" fill="url(#${id})"/><circle cy="3.5" r="1.8" fill="#4a3208"/></g>`;

/** One shelf item's SVG. `mode` is 'eight' | 'nine' | 'challenge' | 'eightHard' | 'nineHard'. */
export function shelfArt(mode, { locked = false } = {}) {
  const k = 'sa' + mode;
  const body = mode === 'eight' ? ball8(k) : mode === 'nine' ? ball9(k) : mode === 'challenge' ? trophy(k) : mode === 'eightHard' ? hardBall(k, false) : hardBall(k, true);
  return `<svg viewBox="0 0 100 120" aria-hidden="true" focusable="false">${plinth(k + 'p')}${body}${locked ? lock(k + 'l') : ''}</svg>`;
}
