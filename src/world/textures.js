// Procedural textures (canvas -> THREE.CanvasTexture). No image assets: everything is generated
// at startup, so the game stays a single zero-asset file.

import * as THREE from 'three';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function tex(c, { srgb = true, repeat = null, aniso = 8, wrap = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  return t;
}

/** Long-grain wood. `dir` 'x' = grain runs along the texture's x axis. */
export function woodTexture({ w = 1024, h = 512, base = '#4a2111', dark = '#1d0a04', light = '#8a4a24', seed = 5, figure = 1, dir = 'x', repeat = null } = {}) {
  const c = canvas(w, h), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,200,140,0.07)'); grad.addColorStop(0.5, 'rgba(0,0,0,0.10)'); grad.addColorStop(1, 'rgba(255,200,140,0.05)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  const lines = Math.round(h * 1.1);
  for (let i = 0; i < lines; i++) {
    const y0 = r() * h, lightLine = r() < 0.5;
    g.strokeStyle = lightLine ? light : dark;
    g.globalAlpha = (lightLine ? 0.05 : 0.07) + r() * (lightLine ? 0.16 : 0.22) * figure;
    g.lineWidth = 0.5 + r() * 2.6;
    const amp = 1 + r() * 6 * figure, f1 = 0.4 + r() * 2.2, f2 = 2 + r() * 7, ph = r() * 6.28;
    g.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y = y0 + Math.sin((x / w) * f1 * 6.283 + ph) * amp + Math.sin((x / w) * f2 * 6.283 + ph * 2) * amp * 0.25;
      x === 0 ? g.moveTo(x, y) : g.lineTo(x, y);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  // a few pores / knots
  for (let i = 0; i < w * h / 4000; i++) { g.fillStyle = `rgba(10,3,0,${0.1 + r() * 0.25})`; g.fillRect(r() * w, r() * h, 2 + r() * 14, 0.8 + r() * 1.2); }
  if (dir === 'y') { const c2 = canvas(h, w), g2 = c2.getContext('2d'); g2.translate(h, 0); g2.rotate(Math.PI / 2); g2.drawImage(c, 0, 0); return tex(c2, { repeat }); }
  return tex(c, { repeat });
}

/** Napped billiard cloth: colour map and a bump map from the same weave. */
export function clothTextures({ color = [0, 68, 82], size = 512, repeat = [6, 3] } = {}) {
  const c = canvas(size, size), g = c.getContext('2d'), b = canvas(size, size), gb = b.getContext('2d');
  const img = g.createImageData(size, size), imb = gb.createImageData(size, size), r = rng(42);
  const field = new Float32Array(size * size);
  for (let i = 0; i < field.length; i++) field[i] = r();
  const at = (x, y) => field[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const n = (at(x, y) + at(x + 1, y) * 0.5 + at(x, y + 1) * 0.5 + at(x - 1, y - 1) * 0.35) / 2.35;
    const weave = 0.5 + 0.5 * Math.sin(x * 2.1) * Math.sin(y * 2.1);
    const v = 0.78 + n * 0.30 + weave * 0.06;
    const o = (y * size + x) * 4;
    img.data[o] = Math.min(255, color[0] * v); img.data[o + 1] = Math.min(255, color[1] * v); img.data[o + 2] = Math.min(255, color[2] * v); img.data[o + 3] = 255;
    const h = Math.min(255, 70 + n * 150 + weave * 40);
    imb.data[o] = imb.data[o + 1] = imb.data[o + 2] = h; imb.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); gb.putImageData(imb, 0, 0);
  return { map: tex(c, { repeat }), bump: tex(b, { srgb: false, repeat }) };
}

export function leatherTexture({ base = '#2a1209', seed = 9, repeat = null, w = 512 } = {}) {
  const c = canvas(w, w), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '120,70,40'},${0.03 + r() * 0.08})`; g.beginPath(); g.arc(r() * w, r() * w, 1 + r() * 4, 0, 6.3); g.fill(); }
  return tex(c, { repeat });
}

/** Chesterfield button-tufting normal-ish pattern for the sofa leather. */
export function tuftedLeather({ base = '#3b160c', w = 1024, h = 512 } = {}) {
  const c = canvas(w, h), g = c.getContext('2d'), r = rng(31);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  const cell = 64;
  for (let y = -cell; y < h + cell; y += cell) for (let x = -cell; x < w + cell; x += cell) {
    const ox = ((y / cell) % 2 ? cell / 2 : 0);
    const cx = x + ox, cy = y;
    const gr = g.createRadialGradient(cx, cy, 2, cx, cy, cell * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0.65)'); gr.addColorStop(0.25, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.7, 'rgba(255,190,140,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, cell * 0.8, 0, 6.3); g.fill();
    g.fillStyle = '#7b5a2c'; g.beginPath(); g.arc(cx, cy, 3, 0, 6.3); g.fill();
  }
  for (let i = 0; i < 8000; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.05})`; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3); }
  return tex(c);
}

// ---------------------------------------------------------------------------------- balls

import { paintPattern, HC_COLORS } from './ballstyle.js';
const BALL_BASE = { 1: '#f5c518', 2: '#1852be', 3: '#d4302b', 4: '#5c2e92', 5: '#ee7a1c', 6: '#108048', 7: '#801c2e', 8: '#0b0b0d' };
/** Ball sets (cosmetic palettes for the object balls; the cue ball is never recoloured). Solid/stripe and numbers are unchanged. */
const BALL_SETS = {
  classic: BALL_BASE,
  neon: { 1: '#fff200', 2: '#1e5bff', 3: '#ff2a4d', 4: '#a43cff', 5: '#ff8a00', 6: '#00e08a', 7: '#ff3aa8', 8: '#0b0b0d' },
  jewel: { 1: '#e8b923', 2: '#1c3f9a', 3: '#b0122e', 4: '#6a2a9a', 5: '#d86a14', 6: '#0c7a4a', 7: '#7a1040', 8: '#0b0b0d' },
  pastel: { 1: '#f6e27a', 2: '#7aa6e8', 3: '#f08a8a', 4: '#b79ae0', 5: '#f5b27a', 6: '#7fd1a0', 7: '#d58aa0', 8: '#2a2a30' },
  ocean: { 1: '#f4d35e', 2: '#0b5cad', 3: '#ee6c4d', 4: '#3d348b', 5: '#f18f01', 6: '#06a77d', 7: '#7b2d54', 8: '#08121a' },
  sunset: { 1: '#ffd23f', 2: '#3a5fcd', 3: '#ff4d4d', 4: '#9b3dcc', 5: '#ff8a00', 6: '#2fbf71', 7: '#c2185b', 8: '#1a0c10' },
  mono: { 1: '#d9d9de', 2: '#b4b4bc', 3: '#8f8f98', 4: '#6c6c76', 5: '#4c4c56', 6: '#383842', 7: '#26262e', 8: '#08080a' },
};
let ballSet = 'classic';
/** Choose the ball set; returns true when it changed (callers then re-apply the textures). */
export function setBallSet(name) { const n = BALL_SETS[name] ? name : 'classic'; if (n === ballSet) return false; ballSet = n; return true; }
/** The ball set in use now (part of the key for anything cached from a ball's look). */
export const getBallSet = () => ballSet;
const ivory = '#f4efe0';
const ballCache = new Map();

/**
 * Equirectangular map for a ball. The sphere's polar axis is the stripe axis: a stripe is a band
 * around the equator, and the two number discs sit on the equator at opposite sides.
 */
export function ballTexture(id, style = 'off') {
  const key = (ballSet === 'classic' ? '' : ballSet + '|') + (style === 'off' ? id : id + ':' + style);
  if (ballCache.has(key)) return ballCache.get(key);
  const big = id === 1 || id === 8 || id === 9;          // the menu / board / results close-ups
  const W = big ? 2048 : 1024, H = W / 2;
  const c = canvas(W, H), g = c.getContext('2d');
  const n = id > 8 ? id - 8 : id, hc = style === 'contrast' && id !== 0;
  const color = id === 0 ? ivory : hc ? HC_COLORS[n] : BALL_SETS[ballSet][n];
  const stripe = id > 8;
  g.fillStyle = stripe ? ivory : color; g.fillRect(0, 0, W, H);
  if (stripe) { g.fillStyle = color; g.fillRect(0, H * 0.5 - H * 0.2, W, H * 0.4); }
  if (style === 'patterns' && id !== 0) { const s = W * 0.045; if (stripe) paintPattern(g, n, 0, H * 0.3, W, H * 0.4, s); else paintPattern(g, n, 0, 0, W, H, s); }
  if (hc && stripe) { g.fillStyle = '#000'; for (const yy of [H * 0.3, H * 0.7 - H * 0.012]) g.fillRect(0, yy, W, H * 0.012); }
  if (id !== 0) {
    for (const lon of [0.25, 0.75]) {
      const cx = lon * W, cy = H / 2, rr = H * (hc ? 0.15 : 0.115);
      g.save();
      g.translate(cx, cy);
      g.fillStyle = ivory; g.beginPath(); g.ellipse(0, 0, rr, rr, 0, 0, 6.3); g.fill();
      if (hc) { g.strokeStyle = '#000'; g.lineWidth = rr * 0.12; g.stroke(); }
      g.fillStyle = '#121212'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const txt = String(id);
      g.font = `700 ${txt.length > 1 ? rr * 1.25 : rr * 1.6}px "Oswald","Arial Narrow",Arial,sans-serif`;
      g.fillText(txt, 0, rr * 0.07);
      if (id === 6 || id === 9) g.fillRect(-rr * 0.25, rr * 0.62, rr * 0.5, rr * 0.07);
      g.restore();
    }
  }
  const t = tex(c, { wrap: false, aniso: 16 });
  t.wrapS = THREE.RepeatWrapping;
  ballCache.set(key, t);
  return t;
}

// ---------------------------------------------------------------------------------- cues
import { SPECIAL_CUES, specialCueCanvases } from './cueStyles.js';

export const CUE_FINISHES = [
  { id: 'maple', name: 'Classic Maple', swatch: ['#f5e1b0', '#d9a860'], shaft: { base: '#ecc88a', dark: '#b07a3a', light: '#fbe9c0' }, butt: { base: '#1a0e0a', dark: '#050201', light: '#3a2218' }, accent: '#e8d9b0' },
  { id: 'padauk', name: 'Padauk Heritage', swatch: ['#c0501c', '#6e2208'], shaft: { base: '#d89a5a', dark: '#9a5a2a', light: '#f0c890' }, butt: { base: '#7a2a0c', dark: '#3a0f03', light: '#b2481c' }, accent: '#f0d8a8' },
  { id: 'ebony', name: 'Midnight Ebony', swatch: ['#3a2418', '#120804'], shaft: { base: '#e2bb7c', dark: '#a8742e', light: '#f6dfa8' }, butt: { base: '#120806', dark: '#020100', light: '#2a1812' }, accent: '#d9b15c' },
  ...Object.entries(SPECIAL_CUES).map(([id, v]) => ({ id, name: v.name, special: v })),
];
const cueMapCache = {};

/** Colour map for a cue, mapped along its length (u) and around (v). Maple shaft, dark butt, inlays. */
export function cueTexture(finish) {
  if (finish.special) { if (!cueMapCache[finish.id]) cueMapCache[finish.id] = tex(specialCueCanvases(finish.id).map, { wrap: false, aniso: 16 }); return cueMapCache[finish.id]; }
  const W = 4096, H = 256;
  const c = canvas(W, H), g = c.getContext('2d'), r = rng(77);
  const f = finish;
  // shaft: u 0 .. 0.57; wrap collar; butt beyond
  const shaftEnd = 0.73, buttStart = 0.745;
  const shaft = woodTexture({ w: 2048, h: 256, ...f.shaft, seed: 21, figure: 1.6 }).image;
  g.drawImage(shaft, 0, 0, W * shaftEnd, H);
  // curly maple "bird's-eye" flecks
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(120,70,20,${0.1 + r() * 0.2})`; g.beginPath(); g.arc(r() * W * shaftEnd, r() * H, 1 + r() * 3.5, 0, 6.3); g.fill(); }
  g.fillStyle = f.accent; g.fillRect(W * shaftEnd, 0, W * (buttStart - shaftEnd), H);
  const butt = woodTexture({ w: 2048, h: 256, ...f.butt, seed: 8, figure: 0.8 }).image;
  g.drawImage(butt, W * buttStart, 0, W * (1 - buttStart), H);
  // points: dark veneers sweeping into the maple
  g.fillStyle = f.butt.base;
  for (let k = 0; k < 4; k++) {
    const cy = (k + 0.5) * (H / 4);
    g.beginPath(); g.moveTo(W * buttStart, cy - 26); g.lineTo(W * (shaftEnd - 0.085), cy); g.lineTo(W * buttStart, cy + 26); g.closePath(); g.fill();
  }
  // brass rings + diamond inlays on the butt
  const ring = (u, wpx) => { g.fillStyle = '#d9b15c'; g.fillRect(W * u, 0, wpx, H); };
  ring(0.757, 14); ring(0.774, 8); ring(0.968, 12); ring(0.982, 6);
  for (const u of [0.835, 0.92]) {
    const cx = W * u, cy = H * 0.5;
    g.fillStyle = '#d9b15c'; g.beginPath(); g.moveTo(cx - 70, cy); g.lineTo(cx, cy - 46); g.lineTo(cx + 70, cy); g.lineTo(cx, cy + 46); g.closePath(); g.fill();
    g.fillStyle = '#efe6cf'; g.beginPath(); g.moveTo(cx - 58, cy); g.lineTo(cx, cy - 35); g.lineTo(cx + 58, cy); g.lineTo(cx, cy + 35); g.closePath(); g.fill();
  }
  return tex(c, { wrap: false, aniso: 16 });
}

/** The glow map for a special cue (null for the wood finishes). */
export function cueGlowTexture(finish) {
  if (!finish.special) return null;
  const k = finish.id + ':glow';
  if (!cueMapCache[k]) cueMapCache[k] = tex(specialCueCanvases(finish.id).glow, { wrap: false, aniso: 16 });
  return cueMapCache[k];
}

// ---------------------------------------------------------------------------------- set dressing

/** Monochrome "photograph" for picture frames (a rack of balls / a lone ball). */
export function photoTexture(kind = 'rack') {
  const c = canvas(256, 320), g = c.getContext('2d'), r = rng(kind === 'rack' ? 3 : 4);
  const bg = g.createLinearGradient(0, 0, 0, 320); bg.addColorStop(0, '#2b2b2b'); bg.addColorStop(1, '#0c0c0c');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 320);
  const n = kind === 'rack' ? 9 : 3;
  for (let i = 0; i < n; i++) {
    const x = 60 + (i % 3) * 62 + r() * 10, y = 150 + Math.floor(i / 3) * 52 + r() * 6, rad = 26 - Math.floor(i / 3) * 3;
    const gr = g.createRadialGradient(x - 8, y - 10, 2, x, y, rad);
    gr.addColorStop(0, '#d0d0d0'); gr.addColorStop(0.5, '#6a6a6a'); gr.addColorStop(1, '#141414');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 6.3); g.fill();
  }
  return tex(c, { wrap: false });
}

/** A soft round bokeh sprite for distant lights. */
export function bokehSprite() {
  const c = canvas(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,220,160,0.95)'); gr.addColorStop(0.7, 'rgba(255,190,110,0.55)'); gr.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(64, 64, 62, 0, 6.3); g.fill();
  return tex(c, { wrap: false });
}

/** Engraved-lettering board face for the game-selection sign. */
export function signBoardTexture({ w = 2048, h = 1024 } = {}) {
  const t = woodTexture({ w, h, base: '#3a170b', dark: '#150602', light: '#7a3a1a', seed: 17, figure: 1.4 });
  return t;
}
