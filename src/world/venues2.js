// The campaign's own venues: the Corner Bar, the Bowling Lounge and the Rooftop, plus the Back Room (the Break Room redressed).
// Same rules as venues.js: no extra real lights, emissive surfaces and glow planes only. Each room has
//   - 3D dressing for the cinematic views (entrance, results, intros),
//   - a painted overhead background for gameplay (drawn here on a canvas, so no image files),
//   - an idle-life `tick(dt, calm)` that keeps it moving: flickering candles, twinkling bulbs, a rolling bowling ball,
//     rain on the glass. Nothing pops: everything eases, fades or loops.

import * as THREE from 'three';
import { FLOOR_Y } from './dims.js';
import { woodTexture, bokehSprite } from './textures.js';
import { canvasTex, glowPlane, buildPlant } from './room.js';
import { std, glowMat, box, fadeProp, rng, brickTexture, stool, barTable, base } from './venues.js';

const TAU = Math.PI * 2;
const W = 1536, H = 1024;
export const CAMPAIGN_BG_META = { cornerbar: { cx: 768, cy: 545, tw: 1300 }, bowling: { cx: 768, cy: 545, tw: 1300 }, rooftop: { cx: 768, cy: 545, tw: 1300 }, backroom: { cx: 770, cy: 545, tw: 1300 } };

// ------------------------------------------------------------------------------------------------
// small painting helpers (2D canvas, 1536 x 1024)

const newCanvas = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
function glowDot(c, x, y, rad, rgb, a) { const g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
function planks(c, x0, y0, x1, y1, [r, g, b], seed, rowH = 38, vary = 0.28) {
  const rd = rng(seed);
  for (let y = y0; y < y1; y += rowH) {
    for (let x = x0 - rd() * 200; x < x1; x += 180 + rd() * 260) {
      const t = 1 - vary / 2 + rd() * vary; c.fillStyle = `rgb(${r * t | 0},${g * t | 0},${b * t | 0})`; c.fillRect(Math.max(x0, x), y, 240 + rd() * 200, rowH - 1.5);
    }
    c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x0, y + rowH - 1.5, x1 - x0, 1.5);
  }
  c.save(); c.globalAlpha = 0.07; c.strokeStyle = '#000'; for (let i = 0; i < 160; i++) { const y = y0 + rd() * (y1 - y0), x = x0 + rd() * (x1 - x0); c.beginPath(); c.moveTo(x, y); c.lineTo(x + 60 + rd() * 140, y + (rd() - 0.5) * 2); c.stroke(); } c.restore();
}
function bricks(c, x0, y0, x1, y1, [r, g, b], seed, bh = 22, bw = 54) {
  const rd = rng(seed); c.fillStyle = '#150a07'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let y = y0, row = 0; y < y1; y += bh, row++) for (let x = x0 - (row & 1) * bw / 2; x < x1; x += bw) { const t = 0.6 + rd() * 0.6; c.fillStyle = `rgb(${r * t | 0},${g * t | 0},${b * t | 0})`; c.fillRect(x + 1, y + 1, bw - 2, bh - 2); }
}
function vignette(c, a = 0.55) { const g = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`); c.fillStyle = g; c.fillRect(0, 0, W, H); }
function roundTop(c, x, y, rad, wood = '#5a3318', candle = true) {
  c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.ellipse(x + 8, y + 12, rad + 4, rad, 0, 0, TAU); c.fill();
  const g = c.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 2, x, y, rad); g.addColorStop(0, '#9a6a3c'); g.addColorStop(1, wood); c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(255,220,170,.25)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, rad - 3, 0, TAU); c.stroke();
  if (candle) { glowDot(c, x, y, rad * 1.1, '255,170,70', 0.32); c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(x, y, 7, 0, TAU); c.fill(); c.fillStyle = '#fff4d8'; c.beginPath(); c.arc(x, y, 3.2, 0, TAU); c.fill(); }
}
function stoolTop(c, x, y, rad, col = '#6a2a1c') {
  c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(x + 5, y + 8, rad + 1, 0, TAU); c.fill();
  const g = c.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 1, x, y, rad); g.addColorStop(0, '#b4705a'); g.addColorStop(1, col); c.fillStyle = g; c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 2; c.stroke();
}
function bottleRow(c, x0, x1, y, rd, scale = 1) {
  const cols = ['#c8873a', '#2f7a4a', '#2a4f9a', '#a8322a', '#d8c27a', '#7a3a8a', '#9ab8c8'];
  for (let x = x0; x < x1; x += 15 * scale) {
    const col = cols[(rd() * cols.length) | 0], h = (26 + rd() * 14) * scale;
    c.fillStyle = col; c.fillRect(x, y - h, 9 * scale, h); c.fillRect(x + 3 * scale, y - h - 9 * scale, 3 * scale, 10 * scale);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x + 1.5 * scale, y - h + 3, 1.6 * scale, h - 8);
  }
}

// ------------------------------------------------------------------------------------------------
// CORNER BAR  (overhead background)

function paintCornerBar() {
  const cv = newCanvas(), c = cv.getContext('2d'), rd = rng(21);
  planks(c, 0, 0, W, H, [64, 38, 22], 5, 38);
  // the long worn rug the table stands on
  c.fillStyle = 'rgba(70,16,20,.5)'; c.fillRect(70, 215, 1396, 700); c.strokeStyle = 'rgba(200,150,80,.25)'; c.lineWidth = 6; c.strokeRect(86, 230, 1364, 670);
  // back wall: dark brick with a wood dado
  bricks(c, 0, 0, W, 150, [118, 52, 34], 7);
  c.fillStyle = '#1a0f09'; c.fillRect(0, 150, W, 44); c.fillStyle = '#3a2314'; c.fillRect(0, 148, W, 4);
  // the back bar (right): shelves of bottles over a counter
  c.fillStyle = '#120a06'; c.fillRect(960, 12, 470, 132);
  for (const y of [52, 96, 140]) { c.fillStyle = '#4a2c16'; c.fillRect(960, y, 470, 5); bottleRow(c, 970, 1420, y, rd, 1); }
  c.fillStyle = 'rgba(255,190,110,.12)'; c.fillRect(960, 12, 470, 132);
  c.fillStyle = '#2a1608'; c.fillRect(940, 150, 510, 40); c.fillStyle = '#7a4a24'; c.fillRect(940, 150, 510, 8); c.fillStyle = '#c9a050'; c.fillRect(940, 184, 510, 4);   // counter and brass rail
  for (const x of [1010, 1060, 1110, 1160]) { c.fillStyle = '#d2a850'; c.fillRect(x - 3, 138, 6, 16); c.beginPath(); c.arc(x, 138, 6, 0, TAU); c.fill(); }                     // brass taps
  for (let i = 0; i < 9; i++) { const x = 1000 + i * 48 + rd() * 14; c.fillStyle = 'rgba(210,230,240,.55)'; c.beginPath(); c.arc(x, 172, 7, 0, TAU); c.fill(); }          // glasses on the counter
  // the dartboard cabinet (left of centre) and the neon sign (centre)
  c.fillStyle = '#1a0f08'; c.fillRect(250, 18, 170, 126); c.strokeStyle = '#7a4a24'; c.lineWidth = 5; c.strokeRect(250, 18, 170, 126);
  const dx = 335, dy = 82; for (const [rad, col] of [[52, '#111'], [46, '#e8d9a8'], [34, '#1b1b1b'], [28, '#b02828'], [16, '#e8d9a8'], [9, '#2c7a3c'], [4, '#b02828']]) { c.fillStyle = col; c.beginPath(); c.arc(dx, dy, rad, 0, TAU); c.fill(); }
  c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 1.2; for (let a = 0; a < 20; a++) { c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx + Math.cos(a * TAU / 20) * 52, dy + Math.sin(a * TAU / 20) * 52); c.stroke(); }
  glowDot(c, 768, 80, 190, '255,60,120', 0.22);
  c.strokeStyle = '#ff6aa8'; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(768, 82, 46, 0, TAU); c.stroke(); c.strokeStyle = '#7ad8ff'; c.lineWidth = 6; c.beginPath(); c.moveTo(700, 128); c.lineTo(836, 128); c.stroke();
  c.fillStyle = '#ffd9ef'; c.beginPath(); c.arc(768, 82, 20, 0, TAU); c.fill();
  // string lights across the top and along the bottom
  for (const [y0, y1, sag] of [[26, 26, 26], [992, 992, -22]]) {
    c.strokeStyle = '#080605'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 60; i++) { const k = i / 60, x = 60 + k * 1416, y = y0 + Math.sin(k * Math.PI * 4) * sag * 0.55 + (y1 - y0) * k; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
  }
  for (let i = 0; i < 14; i++) { const k = (i + 0.5) / 14, x = 60 + k * 1416, y = 26 + Math.sin(k * Math.PI * 4) * 26 * 0.55; glowDot(c, x, y + 8, 22, '255,200,110', 0.5); c.fillStyle = '#fff1c8'; c.beginPath(); c.arc(x, y + 8, 4, 0, TAU); c.fill(); }
  // the jukebox on the left wall
  c.fillStyle = '#0c0705'; c.fillRect(0, 300, 112, 250); c.fillStyle = '#4a2418'; c.beginPath(); c.roundRect(6, 306, 100, 238, [40, 8, 8, 40]); c.fill();
  for (let i = 0; i < 6; i++) { const col = ['#ff5a5a', '#ffb23a', '#7aff9a', '#4ad8ff', '#a06aff', '#ff6ac8'][i]; c.fillStyle = col; c.globalAlpha = 0.85; c.fillRect(24 + i * 11, 330, 7, 190); } c.globalAlpha = 1;
  glowDot(c, 56, 424, 150, '255,170,80', 0.25);
  // tables with candles and stools in the four corners
  for (const [x, y] of [[100, 120], [1436, 120], [86, 905], [1450, 905]]) { for (const [sx, sy] of [[-60, 40], [58, 52]]) stoolTop(c, x + sx, y + sy, 26); roundTop(c, x, y, 52); }
  // a booth along the bottom right
  c.fillStyle = '#3a1710'; c.beginPath(); c.roundRect(1130, 952, 340, 72, 18); c.fill(); c.fillStyle = '#6a2a1c'; c.beginPath(); c.roundRect(1138, 962, 324, 54, 14); c.fill();
  for (let i = 0; i < 7; i++) { c.strokeStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.moveTo(1138 + i * 54, 962); c.lineTo(1138 + i * 54, 1016); c.stroke(); }
  // stools along the bottom left
  for (const x of [290, 380, 470]) stoolTop(c, x, 975, 27);
  vignette(c, 0.5);
  return cv;
}

// ------------------------------------------------------------------------------------------------
// BOWLING LOUNGE  (overhead background)

function paintBowling() {
  const cv = newCanvas(), c = cv.getContext('2d'), rd = rng(33);
  // swirl carpet: deep navy with teal and magenta shapes
  c.fillStyle = '#0c1030'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = rd() * W, y = rd() * H, s = 14 + rd() * 26, k = rd();
    c.strokeStyle = k < 0.4 ? 'rgba(30,200,210,.22)' : k < 0.75 ? 'rgba(230,60,160,.2)' : 'rgba(240,200,60,.14)'; c.lineWidth = 3;
    c.beginPath(); c.arc(x, y, s, 0, TAU * (0.5 + rd() * 0.4)); c.stroke();
    c.fillStyle = k < 0.5 ? 'rgba(30,200,210,.18)' : 'rgba(230,60,160,.16)'; c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x, y - 9); c.lineTo(x + 6, y); c.lineTo(x, y + 9); c.fill();     // little diamonds
  }
  // lanes along the top: long light wood boards with gutters, arrows and the pin decks
  c.fillStyle = '#05060f'; c.fillRect(0, 0, W, 176);
  for (let i = 0; i < 5; i++) {
    const x0 = 150 + i * 250, wlane = 210; planks(c, x0, 0, x0 + wlane, 168, [214, 160, 96], 40 + i, 9, 0.18);
    c.fillStyle = '#0a0a12'; c.fillRect(x0 - 12, 0, 12, 170); c.fillRect(x0 + wlane, 0, 12, 170);
    c.fillStyle = 'rgba(120,60,20,.6)'; for (let a = 0; a < 7; a++) { const ax = x0 + 30 + a * 25; c.beginPath(); c.moveTo(ax, 118 - Math.abs(a - 3) * 6); c.lineTo(ax - 5, 130 - Math.abs(a - 3) * 6); c.lineTo(ax + 5, 130 - Math.abs(a - 3) * 6); c.fill(); }
    c.fillStyle = '#f4f1e6'; for (const [px, py] of [[0, 0], [-14, -12], [14, -12], [-28, -24], [0, -24], [28, -24], [-42, -36], [-14, -36], [14, -36], [42, -36]]) { c.beginPath(); c.arc(x0 + wlane / 2 + px * 1.2, 52 - py * 1.0, 4.2, 0, TAU); c.fill(); c.fillStyle = '#d2342c'; c.fillRect(x0 + wlane / 2 + px * 1.2 - 4, 50 - py, 8, 2); c.fillStyle = '#f4f1e6'; }
    glowDot(c, x0 + wlane / 2, 6, 120, '255,235,210', 0.2);
  }
  c.fillStyle = '#10142e'; c.fillRect(0, 168, W, 26); c.fillStyle = '#e63ca0'; c.fillRect(0, 192, W, 4); c.fillStyle = '#2ad8e6'; c.fillRect(0, 186, W, 3);        // the divider with neon trim
  for (let i = 0; i < 5; i++) { c.fillStyle = '#18a0b0'; c.beginPath(); c.arc(150 + i * 250 + 105, 178, 7, 0, TAU); c.fill(); }                                           // ball returns
  // neon arch outlines left and right
  for (const x of [12, W - 12]) { c.strokeStyle = '#e63ca0'; c.lineWidth = 7; c.beginPath(); c.moveTo(x, 210); c.lineTo(x, 860); c.stroke(); c.strokeStyle = '#2ad8e6'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + (x < 100 ? 18 : -18), 210); c.lineTo(x + (x < 100 ? 18 : -18), 860); c.stroke(); glowDot(c, x, 540, 160, x < 100 ? '230,60,160' : '40,216,230', 0.15); }
  // the pin shelf (left) and the scoreboard screen (right) in the side bands
  c.fillStyle = '#1a1030'; c.fillRect(30, 250, 70, 190); for (let r = 0; r < 4; r++) { c.fillStyle = '#4a3a70'; c.fillRect(30, 250 + r * 48, 70, 4); for (let i = 0; i < 3; i++) { c.fillStyle = '#f4f1e6'; c.beginPath(); c.ellipse(46 + i * 20, 234 + r * 48 + 40, 6, 13, 0, 0, TAU); c.fill(); } }
  c.fillStyle = '#04121a'; c.fillRect(1440, 300, 80, 200); c.fillStyle = '#2ad8e6'; for (let r = 0; r < 6; r++) c.fillRect(1448, 312 + r * 30, 20 + rd() * 48, 10);
  // teal leather booths in the lower corners, round bar tables
  for (const [x, y, flip] of [[40, 760, 1], [1370, 760, -1]]) { c.fillStyle = '#082c30'; c.beginPath(); c.roundRect(x, y, 126, 250, 28); c.fill(); c.fillStyle = '#0e6a70'; c.beginPath(); c.roundRect(x + (flip > 0 ? 8 : 20), y + 10, 98, 230, 22); c.fill(); for (let i = 0; i < 4; i++) { c.strokeStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.moveTo(x + 14, y + 20 + i * 58); c.lineTo(x + 112, y + 20 + i * 58); c.stroke(); } }
  for (const [x, y] of [[200, 950], [1336, 950]]) { c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(x + 6, y + 8, 46, 0, TAU); c.fill(); c.fillStyle = '#ebe6da'; c.beginPath(); c.arc(x, y, 44, 0, TAU); c.fill(); c.strokeStyle = '#e63ca0'; c.lineWidth = 5; c.stroke(); glowDot(c, x, y, 90, '230,60,160', 0.2); }
  for (const x of [330, 420, 1110, 1200]) stoolTop(c, x, 985, 26, '#b02878');
  vignette(c, 0.5);
  return cv;
}

// ------------------------------------------------------------------------------------------------
// ROOFTOP  (overhead background)

function paintRooftop() {
  const cv = newCanvas(), c = cv.getContext('2d'), rd = rng(47);
  // wet deck boards with dark puddle patches that pick up the neon
  planks(c, 0, 0, W, H, [38, 36, 42], 9, 46, 0.35);
  for (let i = 0; i < 16; i++) { const x = rd() * W, y = 220 + rd() * 700, rx = 60 + rd() * 140, ry = 20 + rd() * 40; const g = c.createRadialGradient(x, y, 2, x, y, rx); const hue = rd() < 0.5 ? '60,120,200' : '210,70,150'; g.addColorStop(0, `rgba(${hue},.30)`); g.addColorStop(1, `rgba(${hue},0)`); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }
  // far edge: the skyline seen beyond a glass balustrade (top band)
  const sky = c.createLinearGradient(0, 0, 0, 190); sky.addColorStop(0, '#0a0c24'); sky.addColorStop(1, '#2a1838'); c.fillStyle = sky; c.fillRect(0, 0, W, 190);
  for (const [layer, col, hMin, hMax, win] of [[0, '#10122c', 40, 110, 0.5], [1, '#070816', 60, 150, 0.8]]) {
    for (let x = layer * 40 - 30; x < W; ) { const bw = 50 + rd() * 70, bh = hMin + rd() * (hMax - hMin); c.fillStyle = col; c.fillRect(x, 190 - bh - 8, bw, bh + 8);
      for (let wy = 190 - bh; wy < 180; wy += 11) for (let wx = x + 6; wx < x + bw - 8; wx += 12) if (rd() < win * 0.55) { c.fillStyle = rd() < 0.7 ? 'rgba(255,214,140,.85)' : 'rgba(150,200,255,.8)'; c.fillRect(wx, wy, 5, 6); }
      x += bw + 4 + rd() * 14; }
  }
  c.fillStyle = 'rgba(120,200,255,.22)'; c.fillRect(0, 186, W, 3);
  c.fillStyle = 'rgba(180,220,255,.16)'; c.fillRect(0, 190, W, 22); c.strokeStyle = '#8fa0b2'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 212); c.lineTo(W, 212); c.stroke();       // glass balustrade and its steel cap
  c.fillStyle = '#ff2e4a'; c.beginPath(); c.arc(1180, 64, 4, 0, TAU); c.fill(); glowDot(c, 1180, 64, 60, '255,46,74', 0.4);                                                         // beacon on the tallest tower
  // string lights along the top and bottom
  for (const [y, sag] of [[236, 20], [1000, -18]]) { c.strokeStyle = '#06060a'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 60; i++) { const k = i / 60, x = 40 + k * 1456, yy = y + Math.sin(k * Math.PI * 5) * sag * 0.5; i ? c.lineTo(x, yy) : c.moveTo(x, yy); } c.stroke(); }
  for (let i = 0; i < 18; i++) { const k = (i + 0.5) / 18, x = 40 + k * 1456, y = 236 + Math.sin(k * Math.PI * 5) * 10; glowDot(c, x, y + 6, 20, '255,200,120', 0.45); c.fillStyle = '#fff0c8'; c.beginPath(); c.arc(x, y + 6, 3.6, 0, TAU); c.fill(); }
  // patio heaters (glowing ring seen from above) in the four corners, planters, lounge chairs
  for (const [x, y] of [[70, 280], [1466, 280], [70, 880], [1466, 880]]) { glowDot(c, x, y, 120, '255,140,50', 0.3); c.fillStyle = '#20202a'; c.beginPath(); c.arc(x, y, 26, 0, TAU); c.fill(); c.strokeStyle = '#ff9a3a'; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 18, 0, TAU); c.stroke(); c.fillStyle = '#ffc070'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill(); }
  for (const [x, y] of [[240, 262], [1296, 262]]) { c.fillStyle = '#17171d'; c.fillRect(x - 55, y - 20, 110, 40); for (let i = 0; i < 9; i++) { c.fillStyle = `hsl(${120 + rd() * 30},45%,${22 + rd() * 14}%)`; c.beginPath(); c.arc(x - 46 + i * 11.5, y - 10 + rd() * 10, 11 + rd() * 6, 0, TAU); c.fill(); } }
  for (const x of [260, 360, 1170, 1270]) { c.fillStyle = '#2a2a34'; c.beginPath(); c.roundRect(x - 38, 940, 76, 70, 14); c.fill(); c.fillStyle = '#d8d0c0'; c.beginPath(); c.roundRect(x - 32, 946, 64, 58, 10); c.fill(); }
  for (const [x, y] of [[120, 560], [1416, 560]]) { c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.arc(x + 5, y + 8, 40, 0, TAU); c.fill(); c.fillStyle = '#2a2a32'; c.beginPath(); c.arc(x, y, 38, 0, TAU); c.fill(); glowDot(c, x, y, 70, '255,160,80', 0.28); c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill(); }
  vignette(c, 0.45);
  return cv;
}

// ------------------------------------------------------------------------------------------------
// 3D helpers

function shell(d, v, { zN = -2.7, ceilY = 3.2, north = null, west, east, south, ceil }) {
  if (north !== false) { const n = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), north || v.wallMat); n.position.set(1, 1.2, zN); d.add(n); }
  const w = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), west || v.wallMat); w.rotation.y = Math.PI / 2; w.position.set(-5.2, 1.2, 0); d.add(w);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), south || v.wallMat); s.rotation.y = Math.PI; s.position.set(1, 1.2, 4.6); d.add(s);
  const e = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), east || v.wallMat); e.rotation.y = -Math.PI / 2; e.position.set(8.7, 1.2, 0); d.add(e);
  if (ceil !== false) { const cl = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), ceil || std(0x070606, 0.9)); cl.rotation.x = Math.PI / 2; cl.position.set(1, ceilY, 0); cl.userData.ceiling = true; d.add(cl); }
}

/** An instanced row of glowing bulbs strung on a sagging wire. `tw(i, t)` -> brightness 0..1 each frame. */
function stringLights(v, d, a, b, { n = 22, sag = 0.22, size = 0.032, colors = [[1, 0.78, 0.45]], twinkle = 1, seed = 3 } = {}) {
  const pts = [], rd = rng(seed);
  for (let i = 0; i <= 60; i++) { const k = i / 60; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (b[2] - a[2]) * k)); }
  d.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x0a0807 })));
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), n);
  const base = [], ph = [], mx = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const p = pts[Math.round(((i + 0.5) / n) * 60)]; mx.makeTranslation(p.x, p.y - size, p.z); m.setMatrixAt(i, mx); const col = colors[i % colors.length]; base.push(new THREE.Color(col[0] * 1.3, col[1] * 1.3, col[2] * 1.3)); ph.push(rd() * TAU); m.setColorAt(i, base[i]); }
  m.instanceColor.setUsage(THREE.DynamicDrawUsage); d.add(fadeProp(v, m));
  const tmp = new THREE.Color();
  (v.ticks || (v.ticks = [])).push((dt, t, calm) => {
    const k = (1 - 0.75 * calm.ck);
    for (let i = 0; i < n; i++) { const s = 0.78 + 0.22 * Math.sin(t * (1.2 + (i % 5) * 0.31) + ph[i]); const tw = 1 - twinkle * k * 0.18 * (0.5 + 0.5 * Math.sin(t * 3.1 + ph[i] * 3)); tmp.copy(base[i]).multiplyScalar(s * tw); m.setColorAt(i, tmp); }
    m.instanceColor.needsUpdate = true;
  });
  return m;
}

/** Slow dust motes drifting through the light. */
function motes(v, d, { box: [x0, x1, y0, y1, z0, z1], n = 60, color = 0xffd9a0, size = 0.012, op = 0.5, rise = 0.02 } = {}) {
  const rd = rng(9), pos = new Float32Array(n * 3), sd = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = x0 + rd() * (x1 - x0); pos[i * 3 + 1] = y0 + rd() * (y1 - y0); pos[i * 3 + 2] = z0 + rd() * (z1 - z0); sd[i] = rd() * TAU; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ map: bokehSprite(), color, size, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  p.frustumCulled = false; d.add(fadeProp(v, p));
  (v.ticks || (v.ticks = [])).push((dt, t) => {
    const a = g.attributes.position.array;
    for (let i = 0; i < n; i++) { a[i * 3 + 1] += rise * dt * (0.6 + 0.4 * Math.sin(sd[i] + t * 0.3)); a[i * 3] += Math.sin(t * 0.17 + sd[i]) * 0.006 * dt * 8; if (a[i * 3 + 1] > y1) a[i * 3 + 1] = y0; }
    g.attributes.position.needsUpdate = true;
  });
}

/** Candles (or any emissive material) that breathe and flicker. */
function flicker(v, mats, { base: b = 2.2, amp = 0.55 } = {}) {
  const ph = mats.map((_, i) => i * 1.7 + 0.3);
  (v.ticks || (v.ticks = [])).push((dt, t) => { mats.forEach((m, i) => { m.emissiveIntensity = b + amp * (0.6 * Math.sin(t * 7.3 + ph[i] * 5) + 0.4 * Math.sin(t * 11.9 + ph[i] * 2.3)) * 0.5; }); });
}

function candleOf(g) { const c = g.children[g.children.length - 1]; return c && c.material && c.material.emissiveIntensity != null ? c.material : null; }

/** A flat-shaded neon tube sign: draw(c) paints the tubes in bright colour on transparent; it breathes. */
function neonSign(v, d, w, h, draw, pos, { breathe = 0.22, speed = 1.1, phase = 0 } = {}) {
  const tex = canvasTex(512, Math.round(512 * h / w), (c, cw, ch) => { c.clearRect(0, 0, cw, ch); draw(c, cw, ch); });
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); s.position.set(...pos); d.add(s);
  const halo = glowPlane(w * 1.9, h * 2.2, [255, 70, 140], 0.28); halo.position.set(pos[0], pos[1], pos[2] + 0.004); d.add(halo);
  (v.ticks || (v.ticks = [])).push((dt, t, calm) => { const k = 1 - (1 - 0.4 * calm.ck) * breathe * (0.5 + 0.5 * Math.sin(t * speed + phase)); m.color.setScalar(k * 1.1); halo.material.opacity = 0.28 * k * (v.dfa == null ? 1 : v.dfa); });
  return s;
}

const finish = (v) => { v.ck = 0; v.tick = (dt, calmIn) => { v.t = (v.t || 0) + dt; v.ck += ((calmIn && calmIn.lights ? 1 : 0) - v.ck) * (1 - Math.exp(-dt * 3)); const calm = { lights: v.ck > 0.5, ck: v.ck }; for (const f of v.ticks || []) f(dt, v.t, calm); }; return v; };

// ------------------------------------------------------------------------------------------------
// CORNER BAR

function buildCornerBar() {
  const v = base('cornerbar', { floorMat: new THREE.MeshStandardMaterial({ map: woodTexture({ w: 1024, h: 1024, base: '#4a2a16', dark: '#1a0d06', light: '#8a5430', seed: 71, repeat: [5, 5], figure: 1.1 }), roughness: 0.55, color: 0x9a8070 }), wallColor: 0x160d09, paint: paintCornerBar, meta: CAMPAIGN_BG_META.cornerbar });
  const d = v.dress, rd = rng(12);
  const brickMat = new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9, color: 0xd8a890 });
  shell(d, v, { north: brickMat, west: brickMat, east: new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9, color: 0x8a7468 }), south: v.wallMat,
    ceil: new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#1c130c'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(190,150,90,.28)'; c.lineWidth = 3; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.strokeRect(i * 64 + 6, j * 64 + 6, 52, 52); c.beginPath(); c.arc(i * 64 + 32, j * 64 + 32, 14, 0, TAU); c.stroke(); } }, { repeat: [6, 5] }), roughness: 0.7, color: 0x9a8878 }) });
  // dark wood dado along the north wall
  const dado = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.1), std(0x1a0e08, 0.55)); dado.position.set(1, FLOOR_Y + 0.55, -2.69); d.add(dado);
  d.add(box(16, 0.05, 0.06, std(0xb08a44, 0.35, 0.8), 1, FLOOR_Y + 1.12, -2.66));
  // back bar: counter, backlit shelves and instanced bottles
  const woodDark = std(0x2a1608, 0.5), top = std(0x6a3c1a, 0.35, 0.05, { clearcoat: 0.6 });
  d.add(box(5.0, 1.0, 0.55, woodDark, 4.9, FLOOR_Y + 0.5, -2.2)); d.add(box(5.1, 0.06, 0.66, top, 4.9, FLOOR_Y + 1.03, -2.2)); d.add(box(5.0, 0.04, 0.05, std(0xc9a050, 0.3, 1), 4.9, FLOOR_Y + 0.28, -1.9));
  { const mir = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.5), new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a1c0a'); g.addColorStop(0.5, '#7a4218'); g.addColorStop(1, '#2a1206'); c.fillStyle = g; c.fillRect(0, 0, w, h); }), toneMapped: false })); mir.position.set(4.9, 1.15, -2.67); d.add(mir); }       // backlit mirror glow
  const shelfM = std(0x3a2210, 0.5);
  const bottleGeo = new THREE.CylinderGeometry(0.026, 0.032, 0.2, 10);
  const bottles = new THREE.InstancedMesh(bottleGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.1, emissive: 0x2a1408, emissiveIntensity: 0.6 }), 120);
  const bcols = [0xc8873a, 0x2f7a4a, 0x2a4f9a, 0xa8322a, 0xd8c27a, 0x7a3a8a, 0x9ab8c8], mx = new THREE.Matrix4(), cc = new THREE.Color(); let bi = 0;
  for (const y of [0.7, 1.1, 1.5]) { d.add(box(4.6, 0.03, 0.18, shelfM, 4.9, y, -2.58)); for (let i = 0; i < 40 && bi < 120; i++, bi++) { mx.makeTranslation(2.7 + i * 0.112 + rd() * 0.01, y + 0.115, -2.58); const s = 0.85 + rd() * 0.4; mx.scale(new THREE.Vector3(1, s, 1)); bottles.setMatrixAt(bi, mx); bottles.setColorAt(bi, cc.setHex(bcols[(rd() * bcols.length) | 0])); } }
  d.add(bottles);
  // taps and a row of glasses on the counter
  for (let i = 0; i < 4; i++) { const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 10), std(0xd2a850, 0.25, 1)); tap.position.set(3.6 + i * 0.22, FLOOR_Y + 1.14, -2.28); d.add(tap); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), std(0x8a1c1c, 0.4)); knob.position.set(3.6 + i * 0.22, FLOOR_Y + 1.25, -2.28); d.add(knob); }
  const glassM = new THREE.MeshPhysicalMaterial({ color: 0xdff2ff, transmission: 0, transparent: true, opacity: 0.4, roughness: 0.05 });
  for (let i = 0; i < 9; i++) { const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.024, 0.09, 12), glassM); gl.position.set(4.2 + i * 0.2 + rd() * 0.04, FLOOR_Y + 1.1, -2.05 + rd() * 0.12); d.add(gl); }
  // stools along the counter
  for (let i = 0; i < 6; i++) { const st = stool(0x15110e); st.position.set(3.0 + i * 0.62, FLOOR_Y, -1.55); d.add(st); }
  // neon sign: a ring around an eight-ball and an underline, over the counter
  neonSign(v, d, 1.5, 0.8, (c, w, h) => { c.lineCap = 'round'; c.strokeStyle = '#ff7ab4'; c.lineWidth = 12; c.beginPath(); c.arc(w * 0.5, h * 0.42, h * 0.34, 0, TAU); c.stroke(); c.strokeStyle = '#8fe2ff'; c.lineWidth = 10; c.beginPath(); c.moveTo(w * 0.22, h * 0.9); c.lineTo(w * 0.78, h * 0.9); c.stroke(); c.fillStyle = '#ffe3f1'; c.beginPath(); c.arc(w * 0.5, h * 0.42, h * 0.16, 0, TAU); c.fill(); }, [4.9, 2.2, -2.64]);
  // dartboard cabinet on the wall, a leather jukebox against it
  d.add(box(0.8, 0.9, 0.08, std(0x1a0f08, 0.5), 0.55, 1.15, -2.64)); d.add(box(0.86, 0.96, 0.03, std(0x7a4a24, 0.4, 0.4), 0.55, 1.15, -2.66));
  const dbTex = canvasTex(256, 256, (c, w, h) => { const cx = w / 2; for (const [r, col] of [[120, '#111'], [108, '#e8d9a8'], [80, '#1b1b1b'], [66, '#b02828'], [38, '#e8d9a8'], [20, '#2c7a3c'], [9, '#b02828']]) { c.fillStyle = col; c.beginPath(); c.arc(cx, cx, r, 0, TAU); c.fill(); } c.strokeStyle = 'rgba(0,0,0,.6)'; for (let a = 0; a < 20; a++) { c.beginPath(); c.moveTo(cx, cx); c.lineTo(cx + Math.cos(a * TAU / 20) * 120, cx + Math.sin(a * TAU / 20) * 120); c.stroke(); } });
  const db = new THREE.Mesh(new THREE.CircleGeometry(0.34, 40), new THREE.MeshStandardMaterial({ map: dbTex, roughness: 0.6, emissive: 0x2a1a0a, emissiveMap: dbTex, emissiveIntensity: 0.5 })); db.position.set(0.55, 1.15, -2.595); d.add(db);
  { const gp = glowPlane(1.8, 1.4, [255, 170, 80], 0.4); gp.position.set(0.55, 1.15, -2.6); d.add(gp); }
  const jb = new THREE.Group();
  const jbody = std(0x4a2014, 0.35, 0.1, { clearcoat: 0.8 });
  jb.add(box(0.78, 0.95, 0.42, jbody, 0, 0.475, 0));
  const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.42, 32, 1, false, 0, Math.PI), jbody); arch.rotation.z = Math.PI / 2; arch.rotation.y = -Math.PI / 2; arch.rotation.set(0, 0, 0); arch.rotation.x = Math.PI / 2; arch.position.set(0, 0.95, 0); jb.add(arch);
  const jglow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.82), new THREE.MeshBasicMaterial({ map: canvasTex(128, 256, (c, w, h) => { c.fillStyle = '#120806'; c.fillRect(0, 0, w, h); for (let i = 0; i < 7; i++) { c.fillStyle = ['#ff5a5a', '#ffb23a', '#7aff9a', '#4ad8ff', '#a06aff', '#ff6ac8', '#ffe66a'][i]; c.fillRect(8 + i * 17, 20, 11, h - 70); } c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, h - 44, w, 44); }), toneMapped: false }));
  jglow.position.set(0, 0.55, 0.215); jb.add(jglow);
  const arcBulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 11); const jcols = [new THREE.Color(1, 0.35, 0.3), new THREE.Color(1, 0.8, 0.25), new THREE.Color(0.3, 1, 0.6), new THREE.Color(0.3, 0.8, 1)];
  for (let i = 0; i < 11; i++) { const a = Math.PI * (i / 10); mx.makeTranslation(Math.cos(a) * 0.33, 0.95 + Math.sin(a) * 0.33, 0.225); arcBulbs.setMatrixAt(i, mx); arcBulbs.setColorAt(i, jcols[i % 4]); }
  arcBulbs.instanceColor.setUsage(THREE.DynamicDrawUsage); jb.add(arcBulbs);
  jb.position.set(-2.55, FLOOR_Y, -2.4); d.add(jb);
  { const gp = glowPlane(2.4, 2.0, [255, 150, 80], 0.38); gp.position.set(-2.55, 0.1, -2.65); d.add(gp); }
  const jtmp = new THREE.Color();
  v.ticks = v.ticks || [];
  v.ticks.push((dt, t, calm) => { for (let i = 0; i < 11; i++) { const k = (1 - 0.6 * calm.ck) * (0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.0 - i * 0.7), 2)); jtmp.copy(jcols[i % 4]).multiplyScalar(k * 1.4); arcBulbs.setColorAt(i, jtmp); } arcBulbs.instanceColor.needsUpdate = true; jglow.material.color.setScalar(0.85 + 0.15 * Math.sin(t * 2.3)); });
  // round tables with candles and a leather booth on the east side
  const candles = [];
  for (const [x, z] of [[6.4, 0.6], [6.9, 2.4], [5.2, 3.3]]) { const t = barTable(0.42, 0.95); t.position.set(x, FLOOR_Y, z); d.add(t); const cm = candleOf(t); if (cm) candles.push(cm); for (const a of [0.6, 2.7, 4.4]) { const s = stool(); s.position.set(x + Math.cos(a) * 0.62, FLOOR_Y, z + Math.sin(a) * 0.62); d.add(s); } }
  { const t = barTable(0.34, 1.05); t.position.set(-3.6, FLOOR_Y, 1.4); d.add(t); const cm = candleOf(t); if (cm) candles.push(cm); }
  const leather = std(0x5a1f14, 0.45, 0.05, { clearcoat: 0.3 });
  d.add(box(0.6, 0.45, 2.6, leather, 8.3, FLOOR_Y + 0.22, -0.3)); d.add(box(0.2, 0.9, 2.6, leather, 8.55, FLOOR_Y + 0.55, -0.3));
  flicker(v, candles, { base: 2.0, amp: 0.9 });
  // a window onto the rainy street on the east wall: rain streaks scroll down the glass
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), new THREE.MeshBasicMaterial({ map: canvasTex(256, 192, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#10122a'); g.addColorStop(1, '#2a1a30'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = rd() * w, y = rd() * h, col = ['255,170,90', '255,90,140', '120,200,255'][i % 3]; const gd = c.createRadialGradient(x, y, 0, x, y, 14 + rd() * 16); gd.addColorStop(0, `rgba(${col},.8)`); gd.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gd; c.fillRect(x - 40, y - 40, 80, 80); } }), toneMapped: false }));
  win.rotation.y = -Math.PI / 2; win.position.set(8.66, 1.2, 1.8); d.add(win);
  const rainTex = canvasTex(128, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(200,225,255,.55)'; c.lineCap = 'round'; for (let i = 0; i < 34; i++) { const x = rd() * w, y = rd() * h, l = 18 + rd() * 50; c.lineWidth = 0.8 + rd() * 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 1.2, y + l); c.stroke(); } }, { repeat: [1, 1] });
  rainTex.wrapT = THREE.RepeatWrapping;
  const rain = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), new THREE.MeshBasicMaterial({ map: rainTex, transparent: true, toneMapped: false, depthWrite: false, opacity: 0.7 })); rain.rotation.y = -Math.PI / 2; rain.position.set(8.655, 1.2, 1.8); d.add(rain);
  d.add(box(0.06, 1.62, 2.52, std(0x1a0f08, 0.5), 8.68, 1.2, 1.8)); d.add(box(0.07, 0.04, 2.5, std(0x1a0f08, 0.5), 8.65, 1.2, 1.8));
  v.ticks.push((dt) => { rainTex.offset.y = (rainTex.offset.y - dt * 0.35) % 1; });
  // string lights over the bar and across the room, warm glass pendants over the table
  stringLights(v, d, [2.4, 2.75, -2.55], [7.5, 2.75, -2.55], { n: 26, sag: 0.28, seed: 4, colors: [[1, 0.78, 0.45], [1, 0.55, 0.3], [1, 0.9, 0.65]] });
  stringLights(v, d, [-3.2, 2.7, -2.55], [1.9, 2.7, -2.55], { n: 20, sag: 0.22, seed: 7 });
  const shade = new THREE.MeshStandardMaterial({ color: 0x1a4a2a, roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  for (const [x, z] of [[-0.55, -0.1], [0.75, -0.1]]) {
    const gr = new THREE.Group(); const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 12, 0, TAU, 0, Math.PI / 2), shade); gr.add(dome);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.19, 28), glowMat(1, 0.78, 0.42, 1.1)); inner.rotation.x = Math.PI / 2; inner.position.y = 0.002; gr.add(inner);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), glowMat(1, 0.92, 0.65, 2)); bulb.position.y = 0.02; gr.add(bulb);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.6, 6), std(0x0a0a0a)); cord.position.y = 0.2 + 0.8; gr.add(cord);
    gr.position.set(x, 1.3, z); fadeProp(v, gr); d.add(gr); v.hanging.push(gr);
  }
  { const gp = glowPlane(3.0, 1.0, [255, 170, 80], 0.2); gp.position.set(0.1, 1.5, -2.62); d.add(gp); }
  for (const [x, y, w, a] of [[-1.35, 0.9, 2.4, 0.28], [2.2, 0.95, 2.4, 0.22]]) { const gp = glowPlane(w, 1.6, [255, 150, 70], a); gp.position.set(x, y, -2.66); d.add(gp); }
  { const gp = glowPlane(3.6, 2.0, [255, 190, 120], 0.16, { floor: true }); gp.position.set(0.1, FLOOR_Y + 0.01, -0.2); d.add(gp); }
  motes(v, d, { box: [-2, 5, -0.5, 2.6, -2.3, -0.3], n: 40, op: 0.22, size: 0.008 });
  return finish(v);
}

// ------------------------------------------------------------------------------------------------
// BOWLING LOUNGE

function pinGeometry() {
  const pts = [[0, 0], [0.024, 0], [0.029, 0.03], [0.034, 0.1], [0.029, 0.17], [0.018, 0.22], [0.016, 0.26], [0.022, 0.3], [0.026, 0.34], [0.021, 0.38], [0.0, 0.39]].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 12);
}

function buildBowling() {
  const v = base('bowling', { floorMat: new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (c, w, h) => { const rd = rng(5); c.fillStyle = '#0c1030'; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const x = rd() * w, y = rd() * h, s = 10 + rd() * 22, k = rd(); c.strokeStyle = k < 0.4 ? 'rgba(30,200,210,.45)' : k < 0.75 ? 'rgba(230,60,160,.4)' : 'rgba(240,200,60,.3)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, s, 0, TAU * (0.5 + rd() * 0.4)); c.stroke(); } }, { repeat: [6, 6] }), roughness: 0.85, color: 0xa0a0c0 }), wallColor: 0x0a0c24, paint: paintBowling, meta: CAMPAIGN_BG_META.bowling });
  const d = v.dress, rd = rng(14);
  const padded = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#0a0e2a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(40,216,230,.25)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { c.beginPath(); c.moveTo(i * 64 + 32, j * 64); c.lineTo(i * 64 + 64, j * 64 + 32); c.lineTo(i * 64 + 32, j * 64 + 64); c.lineTo(i * 64, j * 64 + 32); c.closePath(); c.stroke(); } }, { repeat: [8, 3] }), roughness: 0.8, color: 0x9090b8 });
  shell(d, v, { north: false, west: padded, east: padded, south: v.wallMat, ceil: std(0x04050c, 0.9) });
  // north side: a low glass divider, then four lanes running away to the pinsetters
  const divider = new THREE.Group();
  divider.add(box(16, 0.78, 0.12, std(0x10142e, 0.5, 0.1), 1, FLOOR_Y + 0.39, -2.7));
  divider.add(box(16, 0.04, 0.06, glowMat(0.9, 0.22, 0.62, 1.4), 1, FLOOR_Y + 0.8, -2.66)); divider.add(box(16, 0.025, 0.04, glowMat(0.16, 0.85, 0.9, 1.4), 1, FLOOR_Y + 0.76, -2.66));
  d.add(divider);
  const laneX = [0.1, 1.45, 2.8, 4.15], laneW = 1.04, LZ0 = -2.8, LZ1 = -9.4, LY = -0.02;      // the lanes sit on a raised deck, level with the table, so they read over the divider
  const laneTex = canvasTex(256, 512, (c, w, h) => { const r = rng(2); for (let x = 0; x < w; x += 6) { const t = 0.9 + r() * 0.2; c.fillStyle = `rgb(${224 * t | 0},${178 * t | 0},${112 * t | 0})`; c.fillRect(x, 0, 6, h); } c.fillStyle = 'rgba(110,60,20,.55)'; for (let a = 0; a < 7; a++) { const ax = 40 + a * 29; c.beginPath(); c.moveTo(ax, 150 - Math.abs(a - 3) * 12); c.lineTo(ax - 6, 168 - Math.abs(a - 3) * 12); c.lineTo(ax + 6, 168 - Math.abs(a - 3) * 12); c.fill(); } }, { repeat: [1, 1] });
  const laneMat = new THREE.MeshStandardMaterial({ map: laneTex, roughness: 0.2, metalness: 0.05, color: 0xe0d0b8, emissive: 0x6a4a28, emissiveMap: laneTex, emissiveIntensity: 0.55 });
  for (const x of laneX) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(laneW, LZ0 - LZ1), laneMat); ln.rotation.x = -Math.PI / 2; ln.position.set(x, LY, (LZ0 + LZ1) / 2); d.add(ln); for (const s of [-1, 1]) d.add(box(0.16, 0.03, LZ0 - LZ1, std(0x07080f, 0.6), x + s * (laneW / 2 + 0.08), LY - 0.01, (LZ0 + LZ1) / 2)); }
  d.add(box(16, 0.8, 7.2, std(0x070816, 0.8), 1, LY - 0.41, -6.4));   // the deck the lanes sit on
  for (const x of laneX) { const lg = glowPlane(1.5, 5.5, [255, 215, 160], 0.2, { floor: true }); lg.position.set(x, LY + 0.01, -6.0); d.add(lg); }
  // pins, instanced (10 per lane) so they can topple and rise again
  const pinGeo = pinGeometry(), pinMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.25, emissive: 0x303030, emissiveIntensity: 0.4 });
  const pins = new THREE.InstancedMesh(pinGeo, pinMat, laneX.length * 10);
  const slots = [[0, 0], [-0.075, 0.13], [0.075, 0.13], [-0.15, 0.26], [0, 0.26], [0.15, 0.26], [-0.225, 0.39], [-0.075, 0.39], [0.075, 0.39], [0.225, 0.39]];
  const pinState = []; // per pin: standing 0..1, fall, vel
  laneX.forEach((x, li) => slots.forEach(([dx, dz], si) => pinState.push({ x: x + dx, z: LZ1 + 0.5 - dz, lane: li, up: 1, fall: 0, vx: 0, vz: 0, spin: 0, delay: si * 0.02 })));
  d.add(pins);
  // pinsetter masking unit with a big glowing screen strip
  d.add(box(16, 2.4, 0.3, std(0x0c1030, 0.5), 1, LY + 1.2, LZ1 - 0.35));
  d.add(box(16, 0.05, 0.05, glowMat(0.9, 0.22, 0.62, 1.4), 1, LY + 0.45, LZ1 - 0.18)); d.add(box(16, 0.04, 0.05, glowMat(0.16, 0.85, 0.9, 1.4), 1, LY + 2.1, LZ1 - 0.18));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 0.55), new THREE.MeshBasicMaterial({ map: canvasTex(512, 64, (c, w, h) => { c.fillStyle = '#05121a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 18; i++) { c.fillStyle = ['#2ad8e6', '#e63ca0', '#f6d23a'][i % 3]; c.fillRect(12 + i * 27, 12, 20, h - 24); } }), toneMapped: false })); scr.position.set(1.9, LY + 1.25, LZ1 - 0.19); d.add(scr);
  { const gp = glowPlane(9, 2.4, [40, 216, 230], 0.32); gp.position.set(1.9, LY + 0.9, LZ1 - 0.15); d.add(gp); }
  { const gp = glowPlane(16, 3, [230, 60, 160], 0.3); gp.position.set(1, LY + 1.3, LZ1 - 0.2); d.add(gp); }
  // neon arches over the lanes: magenta and cyan tubes, chasing
  const tubeSegs = 40, tubes = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.035, 0.035), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), tubeSegs * 2);
  const tcols = [new THREE.Color(1.5, 0.3, 1.0), new THREE.Color(0.25, 1.4, 1.5)], mx = new THREE.Matrix4(), q = new THREE.Quaternion();
  for (let k = 0; k < 2; k++) for (let i = 0; i < tubeSegs; i++) { const x = -3.2 + i * 0.34 + (k ? 0.17 : 0), y = k ? 2.46 : 2.52; mx.makeTranslation(x + 0.9 * 0, y, -2.58 - k * 0.0); tubes.setMatrixAt(k * tubeSegs + i, mx); tubes.setColorAt(k * tubeSegs + i, tcols[k]); }
  tubes.instanceColor.setUsage(THREE.DynamicDrawUsage); d.add(fadeProp(v, tubes));
  const ttmp = new THREE.Color();
  v.ticks = v.ticks || [];
  v.ticks.push((dt, t, calm) => { const lo = (0.18 + 0.37 * calm.ck); for (let k = 0; k < 2; k++) for (let i = 0; i < tubeSegs; i++) { const wave = 0.5 + 0.5 * Math.sin(t * (k ? 2.4 : -2.0) - i * 0.5); ttmp.copy(tcols[k]).multiplyScalar(lo + (1 - lo) * wave); tubes.setColorAt(k * tubeSegs + i, ttmp); } tubes.instanceColor.needsUpdate = true; });
  for (const [x, c] of [[-1.5, [230, 60, 160]], [3.6, [40, 216, 230]]]) { const g = glowPlane(4.4, 1.2, c, 0.35); g.position.set(x, 2.45, -2.6); d.add(g); }
  // rolling ball + pin action on a random lane every few seconds
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.108, 20, 16), new THREE.MeshStandardMaterial({ color: 0x3a1a7a, roughness: 0.15, metalness: 0.2, emissive: 0x1a0a40, emissiveIntensity: 0.5 })); ball.visible = false; d.add(ball);
  const dummy = new THREE.Object3D();
  const roll = { lane: 0, t: -1, wait: 2.5, hitDone: false };
  const writePins = () => { pinState.forEach((p, i) => { dummy.position.set(p.x + p.vx * p.fall, LY, p.z + p.vz * p.fall); dummy.rotation.set(p.fall * 1.45 * (p.vz >= 0 ? 1 : -1) * Math.min(1, Math.abs(p.vz) + 0.3), p.spin * p.fall, p.fall * 1.45 * -Math.sign(p.vx || 1) * Math.min(1, Math.abs(p.vx) + 0.3)); dummy.scale.setScalar(Math.max(0.0001, p.up)); dummy.updateMatrix(); pins.setMatrixAt(i, dummy.matrix); }); pins.instanceMatrix.needsUpdate = true; };
  writePins();
  v.debug = { ball, roll, pinState };
  v.ticks.push((dt, t, calm) => {
    if (calm.ck > 0.5 && roll.t < 0) return;       // Calm Mode: no new roll starts, one already under way finishes
    if (roll.t < 0) { roll.wait -= dt; if (roll.wait <= 0) { roll.lane = [0, 1, 0, 1, 2, 3][(Math.random() * 6) | 0]; roll.t = 0; roll.hitDone = false; if (v.emit) v.emit('roll'); ball.scale.setScalar(0.0001); ball.position.set(laneX[roll.lane], LY + 0.108, LZ0); ball.visible = true; } }
    else {
      roll.t += dt; const dur = 2.1, k = Math.min(1, roll.t / dur), z = LZ0 - 0.1 + (LZ1 + 0.45 - (LZ0 - 0.1)) * k, x = laneX[roll.lane] + Math.sin(k * 3.0) * 0.06 * (1 - k);
      ball.position.set(x, LY + 0.108, z); if (!roll.hitDone) { ball.rotation.x -= dt * 9; ball.scale.setScalar(Math.min(1, roll.t / 0.3)); }
      if (!roll.hitDone && k >= 1) { roll.hitDone = true; roll.drop = 0; if (v.emit) v.emit('crash'); for (const p of pinState) if (p.lane === roll.lane) { p.vx = (Math.random() - 0.5) * 0.9; p.vz = -0.2 - Math.random() * 0.5; p.spin = Math.random() * 2; p.fall = 0.001; p.up = 1; p.state = 'fall'; p.t = 0; } roll.sweep = 0; }
      if (roll.hitDone) {
        if (ball.visible) { roll.drop += dt; ball.position.z -= dt * 2.2; ball.position.y -= dt * 1.1; ball.rotation.x -= dt * 9; ball.scale.setScalar(Math.max(0.0001, 1 - roll.drop / 0.45)); if (roll.drop >= 0.45) { ball.visible = false; ball.scale.setScalar(1); } }
        roll.sweep += dt; let alive = false;
        for (const p of pinState) if (p.lane === roll.lane) {
          if (p.state === 'fall') { p.t += dt; p.fall = Math.min(1, p.t / 0.7); if (p.t > 0.7) { p.state = 'wait'; p.t = 0; } alive = true; }
          else if (p.state === 'wait') { p.t += dt; if (p.t > 1.2) { p.state = 'sink'; p.t = 0; if (!roll.reset) { roll.reset = true; if (v.emit) v.emit('reset'); } } alive = true; }
          else if (p.state === 'sink') { p.t += dt; p.up = Math.max(0.0001, 1 - p.t / 0.5); if (p.t > 0.5) { p.state = 'rise'; p.t = -0.4; p.fall = 0; p.vx = p.vz = 0; } alive = true; }
          else if (p.state === 'rise') { p.t += dt; p.up = Math.max(0.0001, Math.min(1, p.t / 0.6)); if (p.t >= 0.6) { p.state = null; p.up = 1; } alive = true; }
        }
        writePins();
        if (!alive) { roll.t = -1; roll.reset = false; roll.wait = 3.5 + Math.random() * 3; }
      }
    }
  });
  // booths and a low table on the east side; a shelf of pins and balls on the east wall
  const teal = std(0x0e6a70, 0.4, 0.05, { clearcoat: 0.5 });
  for (const z of [-0.6, 2.4]) { d.add(box(0.7, 0.45, 2.2, teal, 8.2, FLOOR_Y + 0.22, z)); d.add(box(0.18, 0.95, 2.2, teal, 8.5, FLOOR_Y + 0.55, z)); const t = box(0.9, 0.04, 1.0, std(0xebe6da, 0.35), 7.2, FLOOR_Y + 0.72, z); d.add(t); d.add(box(0.06, 0.72, 0.06, std(0x222233, 0.4, 0.5), 7.2, FLOOR_Y + 0.36, z)); d.add(box(0.92, 0.012, 1.02, glowMat(0.9, 0.22, 0.62, 1.3), 7.2, FLOOR_Y + 0.74, z)); }
  const shelfM = std(0x1a1030, 0.5);
  for (const y of [0.55, 1.0, 1.45]) { d.add(box(0.26, 0.04, 2.6, shelfM, 8.55, y, -1.4)); d.add(box(0.02, 0.03, 2.6, glowMat(0.2, 0.85, 0.9, 1.3), 8.43, y, -1.4)); }
  const sh = new THREE.InstancedMesh(pinGeo, pinMat, 36); let si = 0; for (const y of [0.55, 1.0, 1.45]) for (let i = 0; i < 12; i++, si++) { dummy.position.set(8.55, y + 0.02, -2.5 + i * 0.2); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); sh.setMatrixAt(si, dummy.matrix); } d.add(sh);
  const bl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 0.2 }), 10); const bc = [0xd02888, 0x1ab4c0, 0x5a2aa0, 0xe8a020, 0x2a6ad0]; for (let i = 0; i < 10; i++) { dummy.position.set(8.55, 1.1, -2.5 + i * 0.26); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); bl.setMatrixAt(i, dummy.matrix); bl.setColorAt(i, new THREE.Color(bc[i % 5])); } d.add(bl);
  // retro cone pendants over the table, pink and teal
  for (const [x, col] of [[-0.55, [1, 0.35, 0.7]], [0.75, [0.3, 0.95, 1]]]) {
    const gr = new THREE.Group(); const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 28, 1, true), new THREE.MeshStandardMaterial({ color: new THREE.Color(col[0] * 0.8, col[1] * 0.8, col[2] * 0.8), roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide })); cone.position.y = 0.1; gr.add(cone);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.2, 28), glowMat(col[0], col[1], col[2], 1.1)); inner.rotation.x = Math.PI / 2; gr.add(inner);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.6, 6), std(0x0a0a0a)); cord.position.y = 0.9; gr.add(cord); gr.position.set(x, 1.3, -0.1); fadeProp(v, gr); d.add(gr); v.hanging.push(gr);
  }
  for (const [x, z, ry, c] of [[-5.15, 0, Math.PI / 2, [230, 60, 160]], [8.65, 0, -Math.PI / 2, [40, 216, 230]]]) { const g = glowPlane(8, 2.6, c, 0.34); g.rotation.y = ry; g.position.set(x, 1.0, z); d.add(g); }
  motes(v, d, { box: [-3, 6, -0.5, 2.6, -2.4, -0.3], n: 40, color: 0xb8d8ff, op: 0.3 });
  return finish(v);
}

// ------------------------------------------------------------------------------------------------
// ROOFTOP

function buildRooftop() {
  const v = base('rooftop', { floorMat: new THREE.MeshStandardMaterial({ map: woodTexture({ w: 1024, h: 1024, base: '#2a2a32', dark: '#0e0e14', light: '#4a4a58', seed: 81, repeat: [6, 6], figure: 0.8 }), roughness: 0.16, metalness: 0.25, color: 0xb0b8d0 }), wallColor: 0x080a1c, paint: paintRooftop, meta: CAMPAIGN_BG_META.rooftop });
  const d = v.dress, rd = rng(16);
  // open sky: no ceiling, a dusk gradient and two skyline layers beyond a glass balustrade
  shell(d, v, { north: false, west: false, east: false, south: false, ceil: false });
  const skyTex = canvasTex(32, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#06081c'); g.addColorStop(0.55, '#1c1640'); g.addColorStop(0.85, '#5a2a5a'); g.addColorStop(1, '#c0587a'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  for (const [ry, x, z, w] of [[0, 1, -48, 160], [Math.PI / 2, -40, 0, 160], [-Math.PI / 2, 46, 0, 160], [Math.PI, 1, 40, 160]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w, 60), new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false, fog: false })); s.rotation.y = ry; s.position.set(x, 28, z); d.add(s); }
  const towers = []; const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const makeLayer = (z, n, hMin, hMax, col, winCount, seed) => {
    const r = rng(seed), mesh = new THREE.InstancedMesh(bGeo, new THREE.MeshBasicMaterial({ color: col, toneMapped: false }), n), m4 = new THREE.Matrix4(), s = new THREE.Vector3(), p = new THREE.Vector3(); const bx = [];
    for (let i = 0; i < n; i++) { const w = 3 + r() * 5, h = hMin + r() * (hMax - hMin), x = -40 + (i / n) * 90 + r() * 2; s.set(w, h, 3); p.set(x, FLOOR_Y + h / 2 - 3, z); m4.compose(p, new THREE.Quaternion(), s); mesh.setMatrixAt(i, m4); bx.push({ x, w, h }); }
    d.add(mesh);
    const wm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.12, 0.18), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), winCount), wb = [], ph = [];
    for (let i = 0; i < winCount; i++) { const b = bx[(r() * n) | 0]; p.set(b.x + (r() - 0.5) * (b.w - 0.6), FLOOR_Y - 3 + 0.6 + r() * (b.h - 1.0), z + 1.52); m4.compose(p, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)); wm.setMatrixAt(i, m4); const warm = r() < 0.7; wb.push(warm ? new THREE.Color(1.2, 0.84, 0.5) : new THREE.Color(0.6, 0.8, 1.2)); ph.push(r() * TAU); wm.setColorAt(i, wb[i]); }
    wm.instanceColor.setUsage(THREE.DynamicDrawUsage); d.add(wm); return { wm, wb, ph, n: winCount };
  };
  const l1 = makeLayer(-34, 26, 4, 11, 0x0a0b20, 420, 3), l2 = makeLayer(-24, 24, 2.5, 7, 0x04050e, 300, 5);
  v.ticks = v.ticks || [];
  const wtmp = new THREE.Color();
  v.ticks.push((dt, t, calm) => { for (const L of [l1, l2]) { for (let i = 0; i < L.n; i++) { const on = 0.5 + 0.5 * Math.sin(t * 0.25 + L.ph[i] * 9); const k = on > 0.12 ? 0.72 + 0.28 * Math.sin(t * 1.4 + L.ph[i]) : 0.05; wtmp.copy(L.wb[i]).multiplyScalar(k + (0.9 - k) * calm.ck); L.wm.setColorAt(i, wtmp); } L.wm.instanceColor.needsUpdate = true; } });
  // red beacon on the tallest tower
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2e4a, toneMapped: false })); d.add(box(3.4, 13, 3, new THREE.MeshBasicMaterial({ color: 0x080a1c, toneMapped: false }), 4.2, FLOOR_Y + 2.5, -34)); beacon.position.set(4.2, FLOOR_Y + 9.2, -32.4); d.add(beacon);
  const bh = glowPlane(1.2, 1.2, [255, 40, 70], 0.7); bh.scale.setScalar(3); bh.position.copy(beacon.position); bh.position.z += 0.3; d.add(bh);
  v.ticks.push((dt, t) => { const k = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4), 6); beacon.material.color.setRGB(1.2 * (0.25 + 0.75 * k), 0.18 * k, 0.28 * k); bh.material.opacity = 0.7 * k; });
  // glass balustrade with a steel cap, and a low planter wall
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xaad4ff, transparent: true, opacity: 0.12, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
  const steel = std(0x8a96a6, 0.3, 0.9);
  for (const [w, ry, x, z] of [[16, 0, 1, -2.7], [14, Math.PI / 2, -5.2, 0], [14, -Math.PI / 2, 8.7, 0]]) { const g = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.1), glass); g.rotation.y = ry; g.position.set(x, FLOOR_Y + 0.55, z); d.add(g); const cap = box(ry ? 0.06 : w, 0.05, ry ? w : 0.06, steel, x, FLOOR_Y + 1.1, z); d.add(cap); for (let i = -Math.floor(w / 2); i <= Math.floor(w / 2); i += 2) d.add(box(0.05, 1.1, 0.05, steel, ry ? x : x + i, FLOOR_Y + 0.55, ry ? z + i : z)); }
  // patio heaters, glowing and flickering
  const heaterMats = [];
  for (const [x, z] of [[-3.6, -1.8], [6.9, -1.9], [7.2, 3.2]]) {
    const hg = new THREE.Group(); hg.add(box(0.05, 2.1, 0.05, std(0x2a2a32, 0.4, 0.8), 0, 1.05, 0)); const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.04, 20), std(0x2a2a32, 0.4, 0.8)); base2.position.y = 0.02; hg.add(base2);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.16, 24, 1, true), std(0x3a3a44, 0.3, 0.9, { side: THREE.DoubleSide })); head.position.y = 2.18; hg.add(head);
    const flame = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.7, 0.25), toneMapped: false })); flame.rotation.x = Math.PI / 2; flame.position.y = 2.1; hg.add(flame); heaterMats.push(flame.material);
    hg.position.set(x, FLOOR_Y, z); d.add(hg);
    const halo = glowPlane(2.6, 2.6, [255, 140, 50], 0.34); halo.position.set(x, FLOOR_Y + 2.0, z); halo.userData.heater = true; d.add(halo); heaterMats.push(halo.material);
  }
  v.ticks.push((dt, t, calm) => { heaterMats.forEach((m, i) => { const f = 0.88 + 0.12 * (0.6 * Math.sin(t * 8 + i * 3) + 0.4 * Math.sin(t * 13.7 + i)); if (m.isMeshBasicMaterial && m.map) m.opacity = 0.34 * f * (1 - 0.4 * calm.ck) * (v.dfa == null ? 1 : v.dfa); else m.color.setRGB(1.6 * f, 0.7 * f, 0.25 * f); }); });
  // glass canopy over the table: dark steel beams and a rain-streaked pane that fades with the other overhead things
  const canopy = new THREE.Group();
  canopy.add(box(5.6, 0.09, 0.09, std(0x14161c, 0.4, 0.8), 0.2, 2.75, -1.35)); canopy.add(box(5.6, 0.09, 0.09, std(0x14161c, 0.4, 0.8), 0.2, 2.75, 1.25));
  for (const x of [-2.4, -0.7, 1.0, 2.8]) canopy.add(box(0.07, 0.07, 2.7, std(0x14161c, 0.4, 0.8), x, 2.75, -0.05));
  const rainTex = canvasTex(128, 256, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(200,225,255,.5)'; c.lineCap = 'round'; for (let i = 0; i < 40; i++) { const x = rd() * w, y = rd() * h, l = 16 + rd() * 44; c.lineWidth = 0.8 + rd() * 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 1, y + l); c.stroke(); } for (let i = 0; i < 24; i++) { c.fillStyle = 'rgba(210,232,255,.45)'; c.beginPath(); c.arc(rd() * w, rd() * h, 0.8 + rd() * 1.8, 0, TAU); c.fill(); } });
  rainTex.wrapS = rainTex.wrapT = THREE.RepeatWrapping; rainTex.repeat.set(4, 2);
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.7), new THREE.MeshBasicMaterial({ map: rainTex, transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false })); pane.rotation.x = Math.PI / 2; pane.position.set(0.2, 2.74, -0.05); canopy.add(pane);
  canopy.userData.fadeEarly = true; fadeProp(v, canopy); d.add(canopy);
  v.ticks.push((dt) => { rainTex.offset.y = (rainTex.offset.y - dt * 0.5) % 1; });
  // rain ripples on the wet floor: ring quads that expand and fade (additive, brightness through instanceColor)
  const ringTex = canvasTex(64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 2.4; c.beginPath(); c.arc(w / 2, h / 2, w / 2 - 4, 0, TAU); c.stroke(); });
  const NR = 34, ripples = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), NR);
  const rp = [], m4 = new THREE.Matrix4(), rc = new THREE.Color();
  for (let i = 0; i < NR; i++) rp.push({ x: -4 + rd() * 12, z: -2.2 + rd() * 6, t: rd() * 1.6, dur: 1.2 + rd() * 0.8 });
  ripples.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NR * 3), 3); ripples.instanceColor.setUsage(THREE.DynamicDrawUsage); ripples.frustumCulled = false; d.add(ripples);
  v.ticks.push((dt) => { rp.forEach((r, i) => { r.t += dt; if (r.t > r.dur) { r.t = 0; r.dur = 1.2 + Math.random() * 0.8; r.x = -4 + Math.random() * 12; r.z = -2.2 + Math.random() * 6; } const k = r.t / r.dur, s = 0.04 + k * 0.32; m4.makeRotationX(-Math.PI / 2); m4.setPosition(r.x, FLOOR_Y + 0.012, r.z); m4.scale(new THREE.Vector3(s, s, s)); ripples.setMatrixAt(i, m4); ripples.setColorAt(i, rc.setScalar(0.5 * (1 - k) * (1 - k))); }); ripples.instanceMatrix.needsUpdate = true; ripples.instanceColor.needsUpdate = true; });
  // curtains at the canopy corners swaying in the wind (CPU-displaced planes)
  const curtains = [];
  for (const [x, z] of [[-2.4, -1.4], [3.2, -1.4]]) {
    const geo = new THREE.PlaneGeometry(0.9, 2.4, 6, 12), cm = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xd8d0e0, roughness: 0.9, transparent: true, opacity: 0.55, side: THREE.DoubleSide, emissive: 0x181420, emissiveIntensity: 0.6 }));
    cm.position.set(x, 1.55, z); cm.userData.fadeEarly = true; fadeProp(v, cm); d.add(cm); curtains.push({ geo, base: geo.attributes.position.array.slice(), ph: Math.random() * 6 });
  }
  v.ticks.push((dt, t, calm) => { for (const c of curtains) { const a = c.geo.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const y = c.base[i + 1], k = (1.2 - y) / 2.4; a[i + 2] = Math.sin(t * 1.1 + c.ph + y * 1.6) * 0.1 * k * (1 - 0.6 * calm.ck) + Math.sin(t * 2.3 + c.ph) * 0.03 * k; a[i] = c.base[i] + Math.sin(t * 0.8 + y + c.ph) * 0.04 * k; } c.geo.attributes.position.needsUpdate = true; } });
  stringLights(v, d, [-4.6, 2.55, -2.5], [8.4, 2.55, -2.5], { n: 34, sag: 0.35, seed: 8, colors: [[1, 0.8, 0.5], [1, 0.6, 0.35]] });
  stringLights(v, d, [-4.6, 2.55, 4.3], [8.4, 2.55, 4.3], { n: 34, sag: 0.35, seed: 10 });
  // planters and a couple of lounge cushions
  for (const [x, z] of [[-1.6, -2.4], [4.6, -2.4], [-4.7, 1.4]]) { d.add(box(1.1, 0.4, 0.4, std(0x17171d, 0.7), x, FLOOR_Y + 0.2, z)); const p = buildPlant(0.7); p.position.set(x, FLOOR_Y + 0.4, z); d.add(p); }
  d.add(box(2.2, 0.4, 0.9, std(0x2a2a32, 0.6), 4.6, FLOOR_Y + 0.2, 3.7)); d.add(box(2.2, 0.35, 0.9, std(0xd8d0c0, 0.9), 4.6, FLOOR_Y + 0.58, 3.7)); d.add(box(2.2, 0.55, 0.2, std(0xd8d0c0, 0.9), 4.6, FLOOR_Y + 0.9, 4.05));
  { const g = glowPlane(10, 2.4, [240, 90, 140], 0.22); g.position.set(1, 0.7, -2.65); d.add(g); }
  motes(v, d, { box: [-3, 5, -0.5, 2.6, -2.4, -0.3], n: 40, color: 0xc8e0ff, op: 0.25, rise: -0.25 });
  return finish(v);
}

export function buildVenue2(id) {
  if (id === 'cornerbar') return buildCornerBar();
  if (id === 'bowling') return buildBowling();
  if (id === 'rooftop') return buildRooftop();
  return null;
}

// ------------------------------------------------------------------------------------------------
// THE BACK ROOM: the Break Room, redressed. Green-shaded lamps over a poker table with a roll of cash, and a smoky haze.

export function redressBackRoom(v) {
  const d = v.dress, rd = rng(23);
  const felt = std(0x0e5a34, 0.9);
  const pt = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 36), felt); top.position.y = 0.78; pt.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 10, 40), std(0x2a1608, 0.4)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.8; pt.add(rim);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.78, 12), std(0x15110e, 0.5, 0.5)); leg.position.y = 0.39; pt.add(leg);
  const chips = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), 40); const ccols = [0xd02a2a, 0x1a1a1a, 0xe8e0c8, 0x2a5ad0], m4 = new THREE.Matrix4(), cc = new THREE.Color();
  for (let i = 0; i < 40; i++) { const st = i % 5, k = (i / 5) | 0, a = k * 0.8 + 0.3; m4.makeTranslation(Math.cos(a) * 0.3, 0.815 + st * 0.012, Math.sin(a) * 0.3); chips.setMatrixAt(i, m4); chips.setColorAt(i, cc.setHex(ccols[k % 4])); }
  pt.add(chips); pt.position.set(5.2, FLOOR_Y, -1.2); d.add(pt);
  for (const a of [0.4, 2.5, 4.3]) { const c = (() => { const g = new THREE.Group(); const m = std(0x2a1a12, 0.5, 0.3); g.add(box(0.4, 0.04, 0.4, m, 0, 0.46, 0)); g.add(box(0.4, 0.4, 0.03, m, 0, 0.66, -0.19)); return g; })(); c.position.set(5.2 + Math.cos(a) * 0.95, FLOOR_Y, -1.2 + Math.sin(a) * 0.95); c.rotation.y = -a + Math.PI / 2; d.add(c); }
  { const gp = glowPlane(2.6, 2.6, [60, 220, 110], 0.22, { floor: true }); gp.position.set(5.2, FLOOR_Y + 0.01, -1.2); d.add(gp); }
  // a roll of cash and a stack of notes on the nearest rail (props on the dado shelf instead, so the table stays clean)
  d.add(box(0.26, 0.07, 0.14, std(0x6a8a5a, 0.7), 3.9, 1.26, -2.58)); d.add(box(0.28, 0.012, 0.15, std(0xd8e0c0, 0.6), 3.9, 1.3, -2.58));
  // green wash under the pendants and a drifting haze that curls through the light
  for (const [x, w] of [[-0.55, 2.2], [1.35, 1.8], [2.3, 1.6]]) { const gp = glowPlane(w, 1.7, [60, 230, 120], 0.3); gp.position.set(x, 1.45, -2.64); d.add(gp); }
  const hazeTex = canvasTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(170,200,170,.5)'); g.addColorStop(1, 'rgba(170,200,170,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  const hazes = [];
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.0), new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false })); const bx = -2.5 + i * 1.5; m.position.set(bx, 1.0 + rd() * 1.2, -2.3 + rd() * 0.2); m.userData = { bx, ph: rd() * TAU, sp: 0.04 + rd() * 0.05 }; d.add(fadeProp(v, m)); hazes.push(m); }
  v.ticks = v.ticks || [];
  v.ticks.push((dt, t, calm) => { for (const m of hazes) { const u = m.userData; m.position.x = u.bx + Math.sin(t * u.sp + u.ph) * 0.9; m.position.y += Math.sin(t * 0.3 + u.ph) * 0.0006; m.material.opacity = (0.1 + 0.05 * Math.sin(t * 0.4 + u.ph)) * (1 - 0.5 * calm.ck); } });
  motes(v, d, { box: [-3, 6, -0.4, 2.4, -2.4, -0.3], n: 40, color: 0xc8f0d0, op: 0.16, size: 0.008 });
  return finish(v);
}
