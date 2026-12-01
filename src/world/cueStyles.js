// The six special cues, drawn procedurally: a colour map along the cue (tip -> butt) and a glow
// map for the lit inlays. No image assets.

const W = 4096, H = 256;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const cv = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };

/** A jagged, branching vein running along the cue. */
function vein(g, r, x, y, len, width, depth = 0) {
  g.beginPath(); g.moveTo(x, y);
  const pts = [[x, y]]; let cx = x, cy = y;
  const steps = Math.max(4, Math.floor(len / 36));
  for (let i = 0; i < steps; i++) { cx += 22 + r() * 34; cy += (r() - 0.5) * 46; cy = Math.max(10, Math.min(H - 10, cy)); g.lineTo(cx, cy); pts.push([cx, cy]); }
  g.lineWidth = width; g.stroke();
  if (depth < 2) for (let i = 2; i < pts.length - 1; i++) if (r() < 0.22) vein(g, r, pts[i][0], pts[i][1], len * 0.35, width * 0.6, depth + 1);
}

function grip(g, u0, u1, color, alpha = 0.3) {
  g.save(); g.beginPath(); g.rect(W * u0, 0, W * (u1 - u0), H); g.clip();
  g.strokeStyle = color; g.globalAlpha = alpha; g.lineWidth = 2;
  for (let x = W * u0 - H; x < W * u1 + H; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + H, H); g.moveTo(x + H, 0); g.lineTo(x, H); g.stroke(); }
  g.restore();
}

function rings(g, color, list = [[0.745, 16], [0.765, 8], [0.965, 14], [0.982, 7]]) { g.fillStyle = color; for (const [u, w] of list) g.fillRect(W * u, 0, w, H); }

const STYLES = {
  inferno(c, e, r) {
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a1a14'); gr.addColorStop(0.5, '#120a08'); gr.addColorStop(1, '#241612'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (const ctx of [g, ge]) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
    for (let i = 0; i < 26; i++) {
      const x = r() * W * 0.97, y = 20 + r() * (H - 40);
      g.strokeStyle = '#ff7a1c'; g.shadowColor = '#ff5a00'; g.shadowBlur = 14; const sd = 7e3 + i; vein(g, rng(sd), x, y, 380 + r() * 520, 3.4);
      ge.strokeStyle = '#ff8a2a'; ge.shadowColor = '#ff6a00'; ge.shadowBlur = 18; vein(ge, rng(sd), x, y, 380 + r() * 520, 4);
    }
    g.shadowBlur = 0; ge.shadowBlur = 0;
    grip(g, 0.8, 0.95, '#000', 0.55); rings(g, '#d9b15c');
    ge.fillStyle = '#ff7a1c'; ge.beginPath(); ge.arc(W * 0.992, H / 2, 20, 0, 6.3); ge.fill();   // the flame at the end cap
  },
  voltage(c, e, r) {
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#142033'); gr.addColorStop(0.5, '#080e18'); gr.addColorStop(1, '#101a2a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (const ctx of [g, ge]) { ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
    for (let i = 0; i < 30; i++) {
      const x = r() * W * 0.97, y = 20 + r() * (H - 40), sd = 9e3 + i;
      g.strokeStyle = '#7fd2ff'; g.shadowColor = '#1f9bff'; g.shadowBlur = 16; vein(g, rng(sd), x, y, 300 + r() * 560, 3);
      ge.strokeStyle = '#9fe0ff'; ge.shadowColor = '#1f9bff'; ge.shadowBlur = 20; vein(ge, rng(sd), x, y, 300 + r() * 560, 4);
    }
    g.shadowBlur = 0; ge.shadowBlur = 0; grip(g, 0.8, 0.95, '#000', 0.5); rings(g, '#bcd2e6');
  },
  phantom(c, e, r) {
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a2236'); gr.addColorStop(0.5, '#0f0c18'); gr.addColorStop(1, '#221a30'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 16; i++) {                       // drifting smoke
      const y0 = 30 + r() * (H - 60), amp = 14 + r() * 30, ph = r() * 6, f = 0.004 + r() * 0.006, u0 = r() * 0.6;
      for (const [ctx, col, w] of [[g, 'rgba(210,200,240,.55)', 3], [ge, 'rgba(190,170,255,.8)', 4]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.shadowColor = '#a78bff'; ctx.shadowBlur = 12; ctx.beginPath();
        for (let x = W * u0; x < W * (u0 + 0.38); x += 14) { const y = y0 + Math.sin(x * f + ph) * amp; x === W * u0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
        ctx.stroke(); ctx.shadowBlur = 0;
      }
    }
    grip(g, 0.8, 0.95, '#000', 0.45); rings(g, '#c9bde8');
  },
  frostbite(c, e, r) {
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#d8eefc'); gr.addColorStop(0.5, '#8fbfe0'); gr.addColorStop(1, '#bfe0f5'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {                       // fractured ice
      const x = r() * W, y = r() * H, a = r() * Math.PI, l = 40 + r() * 200;
      for (const [ctx, col, w] of [[g, 'rgba(255,255,255,.7)', 2], [ge, 'rgba(200,235,255,.7)', 2]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.4); ctx.stroke(); }
    }
    g.fillStyle = '#3a5a78'; g.fillRect(W * 0.8, 0, W * 0.2, H); grip(g, 0.8, 0.95, '#cfe8ff', 0.35); rings(g, '#e8f4ff');
  },
  gravity(c, e, r) {
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1c1230'); gr.addColorStop(0.5, '#08040f'); gr.addColorStop(1, '#170d28'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) {                        // orbital rings around the cue
      const cx = W * (0.08 + i * 0.09), cy = H / 2 + (r() - 0.5) * 40;
      for (let k = 0; k < 3; k++) for (const [ctx, col] of [[g, 'rgba(196,120,255,.75)'], [ge, 'rgba(170,90,255,.9)']]) { ctx.strokeStyle = col; ctx.lineWidth = 3 - k * 0.7; ctx.shadowColor = '#9b4dff'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.ellipse(cx, cy, 120 - k * 26, 60 - k * 12, (r() - 0.5) * 0.8, 0, 6.3); ctx.stroke(); ctx.shadowBlur = 0; }
    }
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.5})`; g.fillRect(r() * W * 0.8, r() * H, 2, 2); }
    grip(g, 0.8, 0.95, '#000', 0.5); rings(g, '#b88cf0');
  },
  royal(c, e, r) {
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1a1508'); gr.addColorStop(0.5, '#070604'); gr.addColorStop(1, '#17120a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (const [ctx, col, w] of [[g, '#d9b15c', 3], [ge, '#f0c860', 3]]) {                  // gold scrollwork
      ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round';
      for (let u = 0.02; u < 0.96; u += 0.07) { ctx.beginPath(); ctx.moveTo(W * u, H * 0.5); ctx.bezierCurveTo(W * (u + 0.02), H * 0.1, W * (u + 0.05), H * 0.1, W * (u + 0.05), H * 0.4); ctx.bezierCurveTo(W * (u + 0.05), H * 0.62, W * (u + 0.03), H * 0.62, W * (u + 0.03), H * 0.5); ctx.stroke(); ctx.beginPath(); ctx.moveTo(W * u, H * 0.5); ctx.bezierCurveTo(W * (u + 0.02), H * 0.9, W * (u + 0.05), H * 0.9, W * (u + 0.05), H * 0.6); ctx.stroke(); }
    }
    grip(g, 0.8, 0.95, '#d9b15c', 0.22); rings(g, '#e8c466');
  },
};

export const SPECIAL_CUES = {
  inferno: { name: 'Inferno', glow: 1.6, glowColor: 0xffffff, rough: 0.3 },
  voltage: { name: 'Voltage', glow: 1.5, glowColor: 0xffffff, rough: 0.28 },
  phantom: { name: 'Phantom', glow: 1.1, glowColor: 0xffffff, rough: 0.2 },
  frostbite: { name: 'Frostbite', glow: 0.35, glowColor: 0xffffff, rough: 0.12 },
  gravity: { name: 'Gravity', glow: 1.3, glowColor: 0xffffff, rough: 0.25 },
  royal: { name: 'Royal', glow: 0.9, glowColor: 0xffffff, rough: 0.2 },
};

const cache = {};
/** { map: canvas, glow: canvas } for a special cue id (cached). */
export function specialCueCanvases(id) {
  if (cache[id]) return cache[id];
  const c = cv(), e = cv(), eg = e.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H);
  STYLES[id](c, e, rng(31 + id.length * 7));
  return (cache[id] = { map: c, glow: e });
}
