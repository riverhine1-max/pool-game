// Static art: the room and the table, painted once per resize into an offscreen canvas.
// Style: dark lounge, walnut rails with real-looking grain, brass corner caps / side plates /
// diamond sights, deep teal cloth under a warm overhead lamp.

import { TABLE } from '../physics/table.js';
import { R, POCKETS } from '../physics/constants.js';

export const CUSHION_W = 0.05;   // rubber + cloth, nose to base
export const WOOD_W = 0.082;     // wooden rail top
export const BORDER = CUSHION_W + WOOD_W;

export const PALETTE = {
  roomCenter: '#15201d', roomEdge: '#050706',
  woodDark: '#3a190b', woodMid: '#5c2a13', woodLight: '#8c4a22',
  brassHi: '#f6e3a4', brassMid: '#d4ab55', brassLo: '#8f6a25', brassDeep: '#5a3f12',
  clothCenter: '#13706a', clothMid: '#0f5f5a', clothEdge: '#093f3c',
  cushionNose: '#167a73', cushionBase: '#0a4a46',
};

// deterministic noise so the art is identical on every resize
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function roundRectPath(g, x, y, w, h, r) {
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function brassGradient(g, x0, y0, x1, y1) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, '#f1dc9c');
  gr.addColorStop(0.22, '#c99a47');
  gr.addColorStop(0.5, '#7c5a1f');
  gr.addColorStop(0.72, '#b98a3b');
  gr.addColorStop(1, '#efd48c');
  return gr;
}

let clothNoise = null;
function clothPattern(g) {
  if (!clothNoise) {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const n = c.getContext('2d');
    const img = n.createImageData(160, 160);
    const r = rng(1234);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = r();
      const k = v < 0.5 ? 0 : 255;
      img.data[i] = k; img.data[i + 1] = k; img.data[i + 2] = k;
      img.data[i + 3] = Math.abs(v - 0.5) * 34;
    }
    n.putImageData(img, 0, 0);
    clothNoise = c;
  }
  return g.createPattern(clothNoise, 'repeat');
}

/**
 * Paint the room + table.
 * @param {CanvasRenderingContext2D} g   target (device pixels)
 * @param {object} view  { width, height, s (px per metre), X(x), Y(y) }
 */
export function paintTable(g, view) {
  const { s, X, Y, width, height } = view;
  const L = TABLE.L, W = TABLE.W;
  const B = BORDER, cw = CUSHION_W;
  const m = (v) => v * s;

  // ---------------------------------------------------------------- room
  const room = g.createRadialGradient(width / 2, height * 0.55, 0, width / 2, height * 0.55, Math.hypot(width, height) * 0.62);
  room.addColorStop(0, PALETTE.roomCenter);
  room.addColorStop(1, PALETTE.roomEdge);
  g.fillStyle = room;
  g.fillRect(0, 0, width, height);
  // warm lamp glow spilling from above the table ends
  for (const fx of [0.17, 0.83]) {
    const lx = width * fx, ly = -height * 0.02;
    const glow = g.createRadialGradient(lx, ly, 0, lx, ly, height * 0.6);
    glow.addColorStop(0, 'rgba(255,196,120,0.22)');
    glow.addColorStop(0.45, 'rgba(255,170,90,0.06)');
    glow.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, width, height);
  }

  // frame geometry in px
  const fx0 = X(-B), fy0 = Y(W + B), fw = m(L + 2 * B), fh = m(W + 2 * B), fr = m(0.06);
  const cx0 = X(-cw), cy0 = Y(W + cw), cwPx = m(L + 2 * cw), chPx = m(W + 2 * cw);

  // ---------------------------------------------------------------- table shadow
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.75)';
  g.shadowBlur = m(0.16);
  g.shadowOffsetY = m(0.05);
  g.fillStyle = '#1c0d06';
  g.beginPath(); roundRectPath(g, fx0, fy0, fw, fh, fr); g.fill();
  g.restore();

  // ---------------------------------------------------------------- wooden rails
  g.save();
  g.beginPath(); roundRectPath(g, fx0, fy0, fw, fh, fr); g.clip();
  const wood = g.createLinearGradient(0, fy0, 0, fy0 + fh);
  wood.addColorStop(0, PALETTE.woodMid);
  wood.addColorStop(0.5, PALETTE.woodDark);
  wood.addColorStop(1, PALETTE.woodMid);
  g.fillStyle = wood;
  g.fillRect(fx0, fy0, fw, fh);

  // grain: long rails horizontal, end rails vertical
  const rnd = rng(77);
  const grain = (x, y, w, h, horizontal) => {
    g.save();
    g.beginPath(); g.rect(x, y, w, h); g.clip();
    const count = Math.round((horizontal ? h : w) / Math.max(1, m(0.0018)));
    for (let i = 0; i < count; i++) {
      const t = rnd();
      const light = rnd() < 0.55;
      g.strokeStyle = light ? `rgba(176,96,46,${0.05 + rnd() * 0.16})` : `rgba(26,9,3,${0.08 + rnd() * 0.2})`;
      g.lineWidth = Math.max(0.6, m(0.0006 + rnd() * 0.0022));
      g.beginPath();
      const amp = m(0.002 + rnd() * 0.006), freq = 0.8 + rnd() * 3, ph = rnd() * 6;
      const steps = 40;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        if (horizontal) {
          const px = x + u * w, py = y + t * h + Math.sin(u * freq * 6.28 + ph) * amp;
          k ? g.lineTo(px, py) : g.moveTo(px, py);
        } else {
          const py = y + u * h, px = x + t * w + Math.sin(u * freq * 6.28 + ph) * amp;
          k ? g.lineTo(px, py) : g.moveTo(px, py);
        }
      }
      g.stroke();
    }
    g.restore();
  };
  grain(fx0, fy0, fw, m(B), true);
  grain(fx0, Y(-cw), fw, m(B), true);
  grain(fx0, fy0 + m(B), m(B), fh - 2 * m(B), false);
  grain(X(L + cw), fy0 + m(B), m(B), fh - 2 * m(B), false);

  // varnish: a soft sheen on the outer half of each rail and a bright lip on the outer edge
  const sheen = (x0, y0, x1, y1) => {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    gr.addColorStop(0, 'rgba(255,214,170,0.20)');
    gr.addColorStop(0.35, 'rgba(255,214,170,0.05)');
    gr.addColorStop(1, 'rgba(0,0,0,0.18)');
    return gr;
  };
  g.fillStyle = sheen(0, fy0, 0, Y(W + cw)); g.fillRect(fx0, fy0, fw, m(B));
  g.fillStyle = sheen(0, fy0 + fh, 0, Y(-cw)); g.fillRect(fx0, Y(-cw), fw, m(B));
  g.fillStyle = sheen(fx0, 0, X(-cw), 0); g.fillRect(fx0, fy0, m(B), fh);
  g.fillStyle = sheen(fx0 + fw, 0, X(L + cw), 0); g.fillRect(X(L + cw), fy0, m(B), fh);
  g.restore();

  g.strokeStyle = 'rgba(255,215,170,0.30)';
  g.lineWidth = Math.max(1, m(0.0025));
  g.beginPath(); roundRectPath(g, fx0 + m(0.004), fy0 + m(0.004), fw - m(0.008), fh - m(0.008), fr * 0.92); g.stroke();

  // ---------------------------------------------------------------- cloth
  g.save();
  g.beginPath(); g.rect(cx0, cy0, cwPx, chPx); g.clip();
  const cloth = g.createRadialGradient(X(L / 2), Y(W / 2), 0, X(L / 2), Y(W / 2), m(L * 0.62));
  cloth.addColorStop(0, PALETTE.clothCenter);
  cloth.addColorStop(0.55, PALETTE.clothMid);
  cloth.addColorStop(1, PALETTE.clothEdge);
  g.fillStyle = cloth;
  g.fillRect(cx0, cy0, cwPx, chPx);
  g.globalAlpha = 0.55;
  g.fillStyle = clothPattern(g);
  g.fillRect(cx0, cy0, cwPx, chPx);
  g.globalAlpha = 1;

  // spots
  g.fillStyle = 'rgba(220,240,230,0.22)';
  for (const p of [TABLE.footSpot, TABLE.headSpot]) { g.beginPath(); g.arc(X(p.x), Y(p.y), Math.max(1.5, m(0.0055)), 0, Math.PI * 2); g.fill(); }
  g.restore();

  // ---------------------------------------------------------------- cushions
  const a = POCKETS.cornerSetBack, sp = POCKETS.sideHalfMouth;
  const isSideEnd = (wall, sv) => wall.n[1] !== 0 && (Math.abs(sv - (L / 2 - sp)) < 1e-6 || Math.abs(sv - (L / 2 + sp)) < 1e-6);
  for (const wall of TABLE.walls) {
    const [nx, ny] = wall.n, [tx, ty] = wall.t;
    const P = (sv, off) => [X(nx * (wall.c - off) + tx * sv), Y(ny * (wall.c - off) + ty * sv)];
    const ext0 = isSideEnd(wall, wall.s0) ? cw * 0.35 : cw * 0.95;
    const ext1 = isSideEnd(wall, wall.s1) ? cw * 0.35 : cw * 0.95;
    const n0 = P(wall.s0, 0), n1 = P(wall.s1, 0), b1 = P(wall.s1 + ext1, cw), b0 = P(wall.s0 - ext0, cw);
    const mid0 = P((wall.s0 + wall.s1) / 2, 0), mid1 = P((wall.s0 + wall.s1) / 2, cw);
    const gr = g.createLinearGradient(mid0[0], mid0[1], mid1[0], mid1[1]);
    gr.addColorStop(0, PALETTE.cushionNose);
    gr.addColorStop(0.25, '#12655f');
    gr.addColorStop(1, PALETTE.cushionBase);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(...n0); g.lineTo(...n1); g.lineTo(...b1); g.lineTo(...b0); g.closePath(); g.fill();
    g.globalAlpha = 0.5; g.fillStyle = clothPattern(g); g.fill(); g.globalAlpha = 1;
    // bright nose line and the shadow the cushion throws onto the bed
    g.strokeStyle = 'rgba(150,235,215,0.28)';
    g.lineWidth = Math.max(1, m(0.0022));
    g.beginPath(); g.moveTo(...n0); g.lineTo(...n1); g.stroke();
    const sh0 = P((wall.s0 + wall.s1) / 2, 0), sh1 = P((wall.s0 + wall.s1) / 2, -0.03);
    const sg = g.createLinearGradient(sh0[0], sh0[1], sh1[0], sh1[1]);
    sg.addColorStop(0, 'rgba(0,0,0,0.30)');
    sg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sg;
    const q0 = P(wall.s0, 0), q1 = P(wall.s1, 0), q2 = P(wall.s1, -0.03), q3 = P(wall.s0, -0.03);
    g.beginPath(); g.moveTo(...q0); g.lineTo(...q1); g.lineTo(...q2); g.lineTo(...q3); g.closePath(); g.fill();
  }
  // rounded rubber knuckles
  for (const k of TABLE.knuckles) {
    g.fillStyle = PALETTE.cushionNose;
    g.beginPath(); g.arc(X(k.x), Y(k.y), m(k.r), 0, Math.PI * 2); g.fill();
  }

  // ---------------------------------------------------------------- brass corner caps & side plates
  const railOnly = () => { // clip to the wooden rail ring (outside the cloth)
    g.beginPath();
    roundRectPath(g, fx0, fy0, fw, fh, fr);
    g.rect(cx0 + cwPx, cy0, -cwPx, chPx); // reversed winding -> hole with nonzero
    g.clip('evenodd');
  };
  const capLen = 0.108;
  for (const p of TABLE.pockets) {
    g.save();
    railOnly();
    g.beginPath();
    if (p.kind === 'corner') {
      const sx = p.x < L / 2 ? -1 : 1, sy = p.y < W / 2 ? -1 : 1;
      const xa = sx < 0 ? -B : L + B, xb = sx < 0 ? capLen : L - capLen;
      const ya = sy < 0 ? -B : W + B, yb = sy < 0 ? capLen : W - capLen;
      g.rect(Math.min(X(xa), X(xb)), Math.min(Y(ya), Y(yb)), Math.abs(X(xb) - X(xa)), Math.abs(Y(yb) - Y(ya)));
      g.clip();
      g.fillStyle = brassGradient(g, X(xa), Y(ya), X(xb), Y(yb));
    } else {
      const sy = p.y < W / 2 ? -1 : 1;
      const ya = sy < 0 ? -B : W + B, yb = sy < 0 ? -cw : W + cw;
      const half = 0.095;
      g.rect(X(L / 2 - half), Math.min(Y(ya), Y(yb)), m(2 * half), Math.abs(Y(yb) - Y(ya)));
      g.clip();
      g.fillStyle = brassGradient(g, X(L / 2 - half), 0, X(L / 2 + half), 0);
    }
    g.fillRect(0, 0, width, height);
    // engraved bevel line around the cap
    g.strokeStyle = 'rgba(70,45,10,0.55)';
    g.lineWidth = Math.max(1, m(0.003));
    g.beginPath(); g.arc(X(p.x), Y(p.y), m(p.r + 0.022), 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(255,240,200,0.45)';
    g.lineWidth = Math.max(1, m(0.0015));
    g.beginPath(); g.arc(X(p.x), Y(p.y), m(p.r + 0.026), 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  // ---------------------------------------------------------------- pocket holes
  for (const p of TABLE.pockets) {
    const r = m(p.r + 0.004);
    const hx = X(p.x), hy = Y(p.y);
    const hole = g.createRadialGradient(hx, hy, r * 0.1, hx, hy, r);
    hole.addColorStop(0, '#000');
    hole.addColorStop(0.75, '#050404');
    hole.addColorStop(1, '#1d130c');
    g.fillStyle = hole;
    g.beginPath(); g.arc(hx, hy, r, 0, Math.PI * 2); g.fill();
    // leather liner lip
    g.strokeStyle = 'rgba(60,36,20,0.9)';
    g.lineWidth = Math.max(1, m(0.005));
    g.beginPath(); g.arc(hx, hy, r - m(0.0025), 0, Math.PI * 2); g.stroke();
  }

  // ---------------------------------------------------------------- diamond sights (brass studs)
  const studR = Math.max(1.6, m(0.0075));
  const stud = (x, y) => {
    const px = X(x), py = Y(y);
    const gr = g.createRadialGradient(px - studR * 0.35, py - studR * 0.35, studR * 0.1, px, py, studR);
    gr.addColorStop(0, '#fff3c8'); gr.addColorStop(0.5, PALETTE.brassMid); gr.addColorStop(1, PALETTE.brassDeep);
    g.fillStyle = gr;
    g.beginPath(); g.arc(px, py, studR, 0, Math.PI * 2); g.fill();
  };
  const off = cw + WOOD_W * 0.5;
  for (const k of [1, 2, 3, 5, 6, 7]) { stud((L / 8) * k, -off); stud((L / 8) * k, W + off); }
  for (const k of [1, 2, 3]) { stud(-off, (W / 4) * k); stud(L + off, (W / 4) * k); }

  // ---------------------------------------------------------------- overhead lamp light on the cloth
  g.save();
  g.beginPath(); g.rect(cx0, cy0, cwPx, chPx); g.clip();
  g.globalCompositeOperation = 'screen';
  for (const fxl of [0.3, 0.7]) {
    const lx = X(L * fxl), ly = Y(W * 0.55);
    const pool = g.createRadialGradient(lx, ly, 0, lx, ly, m(0.75));
    pool.addColorStop(0, 'rgba(255,236,190,0.10)');
    pool.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = pool;
    g.fillRect(cx0, cy0, cwPx, chPx);
  }
  g.restore();
}

/** Brass pendant lamps hanging into the top of the frame (drawn above the scene, below the HUD). */
export function paintLamps(g, view) {
  const { width, height } = view;
  const w = Math.min(width * 0.16, 300), h = w * 0.36;
  for (const fx of [0.11, 0.89]) {
    const cx = width * fx, cy = -h * 0.28;
    const glow = g.createRadialGradient(cx, cy + h, 0, cx, cy + h, w * 0.9);
    glow.addColorStop(0, 'rgba(255,214,140,0.35)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = glow;
    g.fillRect(cx - w, cy, w * 2, w * 1.4);
    // dome
    const dome = g.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
    dome.addColorStop(0, '#5a3f12'); dome.addColorStop(0.3, '#d9b15c'); dome.addColorStop(0.5, '#f7e3a5');
    dome.addColorStop(0.75, '#b8893a'); dome.addColorStop(1, '#4a330e');
    g.fillStyle = dome;
    g.beginPath();
    g.moveTo(cx - w / 2, cy + h);
    g.bezierCurveTo(cx - w / 2, cy + h * 0.2, cx - w * 0.2, cy, cx, cy);
    g.bezierCurveTo(cx + w * 0.2, cy, cx + w / 2, cy + h * 0.2, cx + w / 2, cy + h);
    g.closePath();
    g.fill();
    // lit underside
    const under = g.createRadialGradient(cx, cy + h, 0, cx, cy + h, w / 2);
    under.addColorStop(0, '#fff6d8'); under.addColorStop(0.6, '#ffd890'); under.addColorStop(1, '#c58a3a');
    g.fillStyle = under;
    g.beginPath(); g.ellipse(cx, cy + h, w / 2, h * 0.14, 0, 0, Math.PI * 2); g.fill();
  }
}

export { R };
