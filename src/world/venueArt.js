// Top-down "floor plan" paintings of each venue. The overhead camera is orthographic, so walls and
// furniture can't be seen from the side there; instead the strip of room around the table is a
// painted plane (booths, rugs, tables, stands) lying just above the floor. One draw call, no
// extra lights, so gameplay stays cheap.

import * as THREE from 'three';

const PXM = 300;                         // pixels per metre in the painting
export const ART_W = 6.4, ART_H = 3.6;   // metres covered (the table sits in the middle)

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
}
function glow(g, x, y, r, rgb, a = 0.5) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function text(g, s, x, y, size, color, spacing = 0.12, weight = 600) {
  g.font = `${weight} ${size}px Oswald, "Arial Narrow", sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = `${size * spacing}px`;
  g.fillText(s, x, y);
}

/** Convert metres (x east, n north, table centre = 0,0) to painting pixels. */
function frame(g, W, H) {
  return { X: (m) => W / 2 + m * PXM, Y: (n) => H / 2 - n * PXM, S: PXM };
}

function tableShadow(g, { X, Y, S }) {
  g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = 38; g.shadowOffsetY = 10;
  g.fillStyle = '#000'; rr(g, X(-1.42), Y(0.78), 2.84 * S, 1.56 * S, 22); g.fill(); g.restore();
}

function tufted(g, x, y, w, h, base, hi) {
  rr(g, x, y, w, h, Math.min(w, h) * 0.18); g.fillStyle = base; g.fill();
  const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, hi); gr.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 2; g.stroke();
  g.fillStyle = 'rgba(0,0,0,.4)';
  const step = Math.min(w, h) / 4.2;
  for (let i = step; i < w - step * 0.4; i += step) for (let j = step; j < h - step * 0.4; j += step) { g.beginPath(); g.arc(x + i, y + j, 2.6, 0, 6.3); g.fill(); }
}

function roundTable(g, x, y, r, { rim = '#d2a850', top = '#6b4a1c', glowRgb = '255,190,100' } = {}) {
  glow(g, x, y, r * 3.2, glowRgb, 0.35);
  g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fillStyle = rim; g.fill();
  g.beginPath(); g.arc(x, y, r * 0.88, 0, 6.3);
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r); gr.addColorStop(0, '#f1d489'); gr.addColorStop(1, top); g.fillStyle = gr; g.fill();
  glow(g, x, y, r * 0.5, '255,220,150', 0.9);
  g.beginPath(); g.arc(x, y, r * 0.09, 0, 6.3); g.fillStyle = '#fff4d0'; g.fill();
}

// ---------------------------------------------------------------------------------- the venues

function paintWalnut(g, W, H) {
  const f = frame(g, W, H), { X, Y, S } = f, r = rng(7);
  g.fillStyle = '#1a0c06'; g.fillRect(0, 0, W, H);
  // herringbone parquet
  const bw = 56, bh = 17;
  for (let y = -bh; y < H + bh; y += bh) for (let x = -bw; x < W + bw; x += bw) {
    const k = ((x / bw | 0) + (y / bh | 0)) & 1;
    g.save(); g.translate(x + (k ? 0 : bw / 2), y); g.rotate(k ? Math.PI / 4 : -Math.PI / 4);
    const t = 0.55 + r() * 0.45; g.fillStyle = `rgb(${54 * t | 0},${28 * t | 0},${14 * t | 0})`; g.fillRect(0, 0, bw * 0.7, bh * 0.8);
    g.restore();
  }
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, W, H);
  // a rug that runs well past the table
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 22;
  g.fillStyle = '#22110a'; rr(g, X(-2.15), Y(1.15), 4.3 * S, 2.3 * S, 10); g.fill(); g.restore();
  g.strokeStyle = '#7a3322'; g.lineWidth = 12; rr(g, X(-2.05), Y(1.05), 4.1 * S, 2.1 * S, 6); g.stroke();
  g.strokeStyle = '#c9a24a'; g.lineWidth = 2.5; rr(g, X(-1.97), Y(0.97), 3.94 * S, 1.94 * S, 4); g.stroke();
  for (let i = -9; i <= 9; i++) for (let j = -4; j <= 4; j++) {
    g.save(); g.translate(X(i * 0.22), Y(j * 0.22)); g.rotate(Math.PI / 4); g.fillStyle = (i + j) & 1 ? 'rgba(122,51,34,.55)' : 'rgba(40,60,70,.5)'; g.fillRect(-9, -9, 18, 18); g.restore();
  }
  g.strokeStyle = 'rgba(201,162,74,.55)'; g.lineWidth = 2;
  for (let i = 0; i < 60; i++) { const x = X(-2.15) + (i / 59) * 4.3 * S; g.beginPath(); g.moveTo(x, Y(1.15)); g.lineTo(x, Y(1.15) - 11); g.moveTo(x, Y(-1.15)); g.lineTo(x, Y(-1.15) + 11); g.stroke(); }
  tableShadow(g, f);
  // north: two booths and brass tables, a sign and a picture
  tufted(g, X(-2.1), Y(1.7), 1.2 * S, 0.8 * S, '#4d1d10', '#7a3320');
  tufted(g, X(-0.9), Y(1.7), 1.2 * S, 0.8 * S, '#4d1d10', '#7a3320');
  tufted(g, X(0.35), Y(1.7), 1.2 * S, 0.8 * S, '#4d1d10', '#7a3320');
  tufted(g, X(1.55), Y(1.7), 1.2 * S, 0.8 * S, '#4d1d10', '#7a3320');
  roundTable(g, X(-0.45), Y(1.0), 0.19 * S); roundTable(g, X(1.2), Y(1.0), 0.19 * S);
  g.fillStyle = '#3a1a0c'; rr(g, X(-1.95), Y(1.62), 0.8 * S, 0.7 * S, 8); g.fill(); g.strokeStyle = '#8a6a2a'; g.lineWidth = 4; g.stroke(); text(g, 'EXPLODING', X(-1.55), Y(1.42), 26, '#d9b15c', 0.06); text(g, 'POOL', X(-1.55), Y(1.2), 34, '#d9b15c', 0.1);
  g.fillStyle = '#12100e'; rr(g, X(1.2), Y(1.62), 0.7 * S, 0.62 * S, 6); g.fill(); g.strokeStyle = '#a98a45'; g.lineWidth = 6; g.stroke();
  // plants and the corner furniture south of the table
  for (const [px, py] of [[-1.7, 0.85], [1.72, 0.9]]) { glow(g, X(px), Y(py), 0.4 * S, '40,90,40', 0.5); g.fillStyle = '#1f5a26'; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(X(px) + Math.cos(i) * 22, Y(py) + Math.sin(i * 1.7) * 22, 26, 9, i, 0, 6.3); g.fill(); } }
  tufted(g, X(-2.0), Y(-0.92), 0.95 * S, 0.7 * S, '#4d1d10', '#7a3320'); tufted(g, X(1.05), Y(-0.92), 0.95 * S, 0.7 * S, '#4d1d10', '#7a3320');
  roundTable(g, X(-1.62), Y(-1.0), 0.22 * S); roundTable(g, X(1.62), Y(-1.0), 0.22 * S);
  roundTable(g, X(-1.64), Y(0.98), 0.2 * S); roundTable(g, X(1.66), Y(0.98), 0.2 * S);
}

function paintBreakRoom(g, W, H) {
  const f = frame(g, W, H), { X, Y, S } = f, r = rng(11);
  g.fillStyle = '#3a2112'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 46) {                                // long planks
    for (let x = -r() * 300; x < W; x += 210 + r() * 160) { const t = 0.7 + r() * 0.5; g.fillStyle = `rgb(${86 * t | 0},${50 * t | 0},${26 * t | 0})`; g.fillRect(x, y, 200 + r() * 150, 44); }
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, y + 44, W, 2);
  }
  // brick wall corners (the room's walls meet the floor at the back left and right)
  const brick = (x0, y0, w, h) => { g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = '#5a2a1b'; g.fillRect(x0, y0, w, h);
    for (let y = y0; y < y0 + h; y += 22) for (let x = x0 - (((y - y0) / 22) & 1) * 30; x < x0 + w; x += 60) { const t = 0.7 + r() * 0.6; g.fillStyle = `rgb(${130 * t | 0},${62 * t | 0},${40 * t | 0})`; g.fillRect(x + 2, y + 2, 56, 18); }
    g.restore(); };
  brick(0, 0, X(-2.4), Y(1.2)); brick(X(2.55), 0, W - X(2.55), Y(0.9));
  g.fillStyle = '#16100d'; g.fillRect(0, Y(1.5), W, 0);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, W, 8);
  // a rug at the bottom
  g.fillStyle = '#16151e'; rr(g, X(-1.45), Y(-0.95), 2.9 * S, 1.2 * S, 8); g.fill();
  g.strokeStyle = '#5a2b2b'; g.lineWidth = 10; rr(g, X(-1.38), Y(-1.0), 2.76 * S, 1.1 * S, 6); g.stroke();
  for (let i = -6; i <= 6; i++) { g.save(); g.translate(X(i * 0.22), Y(-1.18)); g.rotate(Math.PI / 4); g.fillStyle = i & 1 ? 'rgba(150,70,50,.6)' : 'rgba(60,80,110,.6)'; g.fillRect(-9, -9, 18, 18); g.restore(); }
  tableShadow(g, f);
  // caged pendant lamps (glows) and distant bar tables with stools at the back
  for (const [x, n, rad] of [[-0.75, 1.12, 0.24], [1.0, 1.1, 0.2]]) { glow(g, X(x), Y(n), 1.2 * S, '255,170,80', 0.45); g.beginPath(); g.arc(X(x), Y(n), rad * S * 0.55, 0, 6.3); g.fillStyle = '#2b1a0c'; g.fill(); glow(g, X(x), Y(n), rad * S * 0.4, '255,225,160', 1); }
  for (const x of [-0.3, 0.55, 1.45, -1.2]) { g.fillStyle = '#6b4224'; g.beginPath(); g.arc(X(x), Y(1.2), 0.19 * S, 0, 6.3); g.fill(); g.fillStyle = '#1c1612'; g.beginPath(); g.arc(X(x - 0.28), Y(1.02), 0.07 * S, 0, 6.3); g.arc(X(x + 0.28), Y(1.02), 0.07 * S, 0, 6.3); g.fill(); }
  g.fillStyle = '#0f0d0c'; rr(g, X(-1.95), Y(1.6), 0.7 * S, 0.62 * S, 5); g.fill(); g.strokeStyle = '#8c6a3a'; g.lineWidth = 6; g.stroke();
  // wooden bar tables and steel chairs in the bottom corners
  const roundWood = (px, py, rad) => { glow(g, X(px), Y(py), rad * S * 2.6, '255,190,100', 0.3); g.beginPath(); g.arc(X(px), Y(py), rad * S, 0, 6.3); const gr = g.createRadialGradient(X(px) - 15, Y(py) - 15, 2, X(px), Y(py), rad * S); gr.addColorStop(0, '#b8793e'); gr.addColorStop(1, '#6d3f1e'); g.fillStyle = gr; g.fill(); g.strokeStyle = '#2a170a'; g.lineWidth = 4; g.stroke(); glow(g, X(px) + 10, Y(py) + 4, 26, '255,190,90', 0.9); };
  roundWood(-1.7, -1.0, 0.4); roundWood(1.72, -1.0, 0.38); roundWood(-1.72, 0.95, 0.3); roundWood(1.72, 0.95, 0.3);
  g.fillStyle = '#111'; for (const [cx, cy] of [[-1.05, -0.95], [1.0, -0.95], [-2.0, -0.2]]) { rr(g, X(cx), Y(cy), 0.4 * S, 0.36 * S, 8); g.fill(); }
}

function paintProHall(g, W, H) {
  const f = frame(g, W, H), { X, Y, S } = f, r = rng(19);
  g.fillStyle = '#16171d'; g.fillRect(0, 0, W, H);
  const tile = 0.6 * S;
  for (let y = 0; y < H; y += tile) for (let x = 0; x < W; x += tile) { const t = 0.8 + r() * 0.4; g.fillStyle = `rgb(${34 * t | 0},${36 * t | 0},${44 * t | 0})`; g.fillRect(x + 1.5, y + 1.5, tile - 3, tile - 3); }
  g.strokeStyle = 'rgba(190,190,210,.07)'; g.lineWidth = 1.5; for (let i = 0; i < 90; i++) { g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; g.lineTo(x, y); } g.stroke(); }
  // black arena mat under the table
  g.save(); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 26; g.fillStyle = '#101218'; rr(g, X(-1.85), Y(1.02), 3.7 * S, 2.04 * S, 40); g.fill(); g.restore();
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 3; rr(g, X(-1.78), Y(0.95), 3.56 * S, 1.9 * S, 32); g.stroke();
  tableShadow(g, f);
  // seating tiers and the purple edge light
  for (let row = 0; row < 3; row++) {
    g.fillStyle = `rgba(${26 + row * 8},${30 + row * 8},${60 + row * 12},1)`; g.fillRect(0, Y(1.5 + row * 0.35), W, 0.35 * S);
    for (let x = 0; x < W; x += 44) { g.fillStyle = `rgba(${30 + row * 12},${36 + row * 12},${86 + row * 20},1)`; rr(g, x + 4, Y(1.5 + row * 0.35) + 6, 34, 0.35 * S - 14, 6); g.fill(); }
  }
  const purple = g.createLinearGradient(0, Y(1.42), 0, Y(1.1)); purple.addColorStop(0, 'rgba(150,70,255,.9)'); purple.addColorStop(1, 'rgba(150,70,255,0)');
  g.fillStyle = purple; g.fillRect(0, Y(1.42), W, 0.32 * S);
  // overhead light bar
  glow(g, X(0), Y(1.3), 2.4 * S, '210,225,255', 0.28);
  g.fillStyle = '#eef4ff'; rr(g, X(-1.2), Y(1.05), 2.4 * S, 0.1 * S, 6); g.fill();
  for (const sx of [-1, 1]) { g.fillStyle = '#0f0f13'; rr(g, X(sx * 1.45 - 0.42), Y(1.62), 0.84 * S, 0.5 * S, 6); g.fill(); g.strokeStyle = '#8c7a46'; g.lineWidth = 3; g.stroke(); text(g, 'EXPLODING POOL', X(sx * 1.45), Y(1.4), 22, '#d9d0b8', 0.05); }
  for (const sx of [-1, 1]) { g.fillStyle = '#2a6a3a'; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(X(sx * 1.66) + Math.cos(i) * 20, Y(0.95) + Math.sin(i * 1.7) * 20, 24, 8, i, 0, 6.3); g.fill(); } }
  g.strokeStyle = 'rgba(150,70,255,.85)'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, Y(-1.05) + 40); g.quadraticCurveTo(W / 2, Y(-1.35) + 140, W, Y(-1.05) + 40); g.stroke();
}

function paintArena(g, W, H) {
  const f = frame(g, W, H), { X, Y, S } = f, r = rng(29);
  g.fillStyle = '#0b0c10'; g.fillRect(0, 0, W, H);
  // polished black marble
  for (let i = 0; i < 160; i++) { g.strokeStyle = `rgba(200,200,220,${0.02 + r() * 0.05})`; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * W, y = r() * H; g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (r() - 0.3) * 120; y += (r() - 0.5) * 100; g.lineTo(x, y); } g.stroke(); }
  glow(g, X(0), Y(0), 3.4 * S, '40,90,255', 0.16);
  tableShadow(g, f);
  // the stands: tiered rows of spectators, lit from the stage
  for (let row = 0; row < 5; row++) {
    const yy = Y(1.2 + row * 0.24);
    g.fillStyle = `rgb(${14 + row * 3},${16 + row * 4},${28 + row * 6})`; g.fillRect(0, yy, W, 0.24 * S);
    for (let x = 6; x < W; x += 15 + r() * 6) { g.fillStyle = `rgba(${40 + r() * 60 | 0},${46 + r() * 60 | 0},${82 + r() * 70 | 0},1)`; g.beginPath(); g.arc(x, yy + 0.1 * S + r() * 8, 6.5, 0, 6.3); g.fill(); }
  }
  g.strokeStyle = '#f0c660'; g.lineWidth = 4; g.shadowColor = '#f0c660'; g.shadowBlur = 14; g.beginPath(); g.moveTo(0, Y(1.18)); g.lineTo(W, Y(1.18)); g.stroke(); g.shadowBlur = 0;
  // trusses and spotlights across the top
  for (const x of [-2.3, -1.2, -0.1, 1.0, 2.1]) { glow(g, X(x), Y(1.55), 0.9 * S, '255,255,255', 0.7); g.fillStyle = '#ffffff'; rr(g, X(x) - 52, Y(1.55) - 16, 104, 32, 6); g.fill(); }
  // banners and trophies at the sides
  for (const sx of [-1, 1]) {
    g.fillStyle = '#12131a'; rr(g, X(sx * 2.75) - 50, Y(1.9), 100, 0.62 * S, 4); g.fill(); g.strokeStyle = '#c9a24a'; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.arc(X(sx * 2.75), Y(1.65), 30, 0, 6.3); g.strokeStyle = '#c9a24a'; g.stroke();
    glow(g, X(sx * 1.6), Y(0.55), 0.45 * S, '255,200,90', 0.5); g.fillStyle = '#e0b448'; g.beginPath(); g.arc(X(sx * 1.6), Y(0.55), 24, 0, 6.3); g.fill(); g.fillStyle = '#2a2220'; rr(g, X(sx * 1.6) - 34, Y(0.55) + 28, 68, 50, 5); g.fill();
  }
  // curved gold light line and the front row
  g.strokeStyle = '#f0c660'; g.lineWidth = 5; g.shadowColor = '#f0c660'; g.shadowBlur = 16; g.beginPath(); g.moveTo(0, Y(-1.1) + 60); g.quadraticCurveTo(W / 2, Y(-1.5) + 150, W, Y(-1.1) + 60); g.stroke(); g.shadowBlur = 0;
  for (let x = 20; x < W; x += 56) { const yy = Y(-1.5) + Math.abs(x - W / 2) * 0.12 + 90; g.fillStyle = '#05060a'; g.beginPath(); g.arc(x, yy, 22, 0, 6.3); g.fill(); g.fillRect(x - 24, yy, 48, 60); }
}

const PAINTERS = { walnut: paintWalnut, break: paintBreakRoom, prohall: paintProHall, arena: paintArena };

/** The painted floor strip for a venue, as a texture. */
export function venueArtTexture(id) {
  const c = document.createElement('canvas'); c.width = Math.round(ART_W * PXM); c.height = Math.round(ART_H * PXM);
  PAINTERS[id](c.getContext('2d'), c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
