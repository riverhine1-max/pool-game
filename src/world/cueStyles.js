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
  // ---- campaign cues -----------------------------------------------------------------------------------
  petes(c, e, r) {                                          // a worn maple: warm grain, scratches, a leather-wrapped grip and brass rings
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#d9a45c'); gr.addColorStop(0.5, '#efc27c'); gr.addColorStop(1, '#c58a44'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(${90 + r() * 40 | 0},${50 + r() * 30 | 0},20,${0.05 + r() * 0.12})`; g.lineWidth = 1 + r() * 2; const y = r() * H, x = r() * W; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 120 + r() * 520, y + (r() - 0.5) * 8); g.stroke(); }
    g.fillStyle = '#4a2a14'; g.fillRect(W * 0.55, 0, W * 0.45, H);                                                     // the darker butt sleeve
    for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(255,220,170,${0.04 + r() * 0.08})`; g.lineWidth = 1; const y = r() * H, x = W * 0.55 + r() * W * 0.45; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60 + r() * 200, y); g.stroke(); }
    for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(255,240,210,.35)'; g.lineWidth = 1.4; const x = r() * W, y = r() * H, a = (r() - 0.5) * 1.2, l = 30 + r() * 120; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.5); g.stroke(); }   // old scratches
    grip(g, 0.8, 0.95, '#1a0e06', 0.5); rings(g, '#cfa24a');
  },
  lucky(c, e, r) {                                          // denim blue with a row of lucky gold coins and stitching
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a4a7a'); gr.addColorStop(0.5, '#1a3258'); gr.addColorStop(1, '#223e6a'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,20'},${0.03 + r() * 0.05})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1); }     // woven denim
    g.strokeStyle = '#e6c46a'; g.lineWidth = 3; g.setLineDash([16, 12]); for (const y of [30, H - 30]) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } g.setLineDash([]);
    for (let i = 0; i < 9; i++) {
      const cx = W * (0.12 + i * 0.09), cy = H / 2;
      for (const [ctx, col, ring] of [[g, '#e8c25a', '#a07a1c'], [ge, '#ffd36a', '#ffd36a']]) { ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(cx, cy, 48, 0, 6.3); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, 6.3); ctx.fill(); ctx.fillStyle = ring; ctx.fillRect(cx - 5, cy - 24, 10, 48); ctx.fillRect(cx - 24, cy - 5, 48, 10); }
    }
    grip(g, 0.8, 0.95, '#06101e', 0.5); rings(g, '#e8c25a'); ge.fillStyle = '#ffd36a'; for (const [u, w] of [[0.745, 16], [0.965, 14]]) ge.fillRect(W * u, 0, w, H);
  },
  twofingers(c, e, r) {                                     // a pinstripe waistcoat, with a band of green banknote wrap
    const g = c.getContext('2d'), ge = e.getContext('2d');
    g.fillStyle = '#16181e'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(225,215,190,.5)'; g.lineWidth = 2; for (let y = 14; y < H; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(W * 0.78, y); g.stroke(); }
    g.fillStyle = '#2a5a3a'; g.fillRect(W * 0.78, 0, W * 0.2, H);                                                     // the cash wrap
    g.strokeStyle = 'rgba(200,235,190,.5)'; g.lineWidth = 3; for (let x = W * 0.78; x < W * 0.98; x += 64) { g.strokeRect(x + 6, 24, 52, H - 48); g.beginPath(); g.arc(x + 32, H / 2, 20, 0, 6.3); g.stroke(); }
    g.fillStyle = '#16181e'; g.fillRect(W * 0.98, 0, W * 0.02, H);
    rings(g, '#d9b15c', [[0.745, 16], [0.775, 8], [0.975, 12]]);
    ge.fillStyle = '#d9b15c'; ge.fillRect(W * 0.745, 0, 16, H);
  },
  strikezone(c, e, r) {                                     // retro bowling alley: cream with pink and cyan stripes, neon in the glow map
    const g = c.getContext('2d'), ge = e.getContext('2d');
    g.fillStyle = '#efe6d2'; g.fillRect(0, 0, W, H);
    const bands = [[0.5, '#e63ca0', '#ff5ab8'], [0.54, '#2ad8e6', '#5af0ff'], [0.62, '#e63ca0', '#ff5ab8'], [0.66, '#2ad8e6', '#5af0ff'], [0.9, '#e63ca0', '#ff5ab8'], [0.94, '#2ad8e6', '#5af0ff']];
    g.fillStyle = '#12142e'; g.fillRect(W * 0.7, 0, W * 0.3, H);
    for (const [u, col, glow] of bands) { g.fillStyle = col; g.fillRect(W * u, 0, W * 0.025, H); ge.fillStyle = glow; ge.fillRect(W * u, 0, W * 0.025, H); }
    for (let i = 0; i < 10; i++) { const cx = W * (0.04 + i * 0.045); g.fillStyle = i % 2 ? '#e63ca0' : '#2ad8e6'; g.beginPath(); g.moveTo(cx, H * 0.2); g.lineTo(cx + 26, H * 0.5); g.lineTo(cx, H * 0.8); g.lineTo(cx - 26, H * 0.5); g.fill(); }     // little diamonds
    grip(g, 0.74, 0.88, '#000', 0.35); g.fillStyle = '#f4d24a'; g.fillRect(W * 0.745, 0, 16, H);
  },
  angle(c, e, r) {                                          // a blueprint: graph paper, angle arcs and a ruled line, the lines lit
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#12305a'); gr.addColorStop(1, '#0a1e3c'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (const [ctx, col] of [[g, 'rgba(150,200,255,.28)'], [ge, 'rgba(120,200,255,.5)']]) { ctx.strokeStyle = col; ctx.lineWidth = 1.5; for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); } for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); } }
    for (let i = 0; i < 12; i++) {
      const x = W * (0.06 + i * 0.07), y = H / 2, a = (0.25 + r() * 0.9);
      for (const [ctx, col] of [[g, '#cfe8ff'], [ge, '#9fe0ff']]) { ctx.strokeStyle = col; ctx.lineWidth = 3.4; ctx.shadowColor = '#4ac8ff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 140, y); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 140, y - Math.sin(a) * 140 * 0.7); ctx.stroke(); ctx.beginPath(); ctx.arc(x, y, 70, -a, 0); ctx.stroke(); ctx.shadowBlur = 0; }
    }
    grip(g, 0.8, 0.95, '#000', 0.4); rings(g, '#cfe8ff');
  },
  comet(c, e, r) {                                          // black as space, a bright comet streaking along it with sparks
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#142a5a'); bg.addColorStop(0.5, '#0a1430'); bg.addColorStop(1, '#101e44'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.6})`; g.fillRect(r() * W, r() * H, 2, 2); }
    for (const [ctx, a0] of [[g, 1], [ge, 1]]) {
      const tr = ctx.createLinearGradient(W * 0.95, 0, W * 0.1, 0); tr.addColorStop(0, `rgba(255,255,255,${a0})`); tr.addColorStop(0.18, `rgba(150,230,255,${0.9 * a0})`); tr.addColorStop(1, 'rgba(60,120,255,0)');
      ctx.fillStyle = tr; ctx.beginPath(); ctx.moveTo(W * 0.95, H / 2 - 38); ctx.lineTo(W * 0.08, H / 2 - 6); ctx.lineTo(W * 0.08, H / 2 + 6); ctx.lineTo(W * 0.95, H / 2 + 38); ctx.fill();
      for (let i = 0; i < 60; i++) { const x = W * (0.12 + r() * 0.8), y = H / 2 + (r() - 0.5) * 70; ctx.fillStyle = `rgba(190,240,255,${0.25 + r() * 0.5})`; ctx.fillRect(x, y, 2 + r() * 4, 2); }
      ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#7fe0ff'; ctx.shadowBlur = 26; ctx.beginPath(); ctx.arc(W * 0.955, H / 2, 20, 0, 6.3); ctx.fill(); ctx.shadowBlur = 0;
    }
    grip(g, 0.8, 0.95, '#000', 0.5); rings(g, '#9ad8f0', [[0.745, 12], [0.765, 6]]);
  },
  blast(c, e, r) {                                          // obsidian with gold ball-shaped studs and an ember glow rising to the butt
    const g = c.getContext('2d'), ge = e.getContext('2d');
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#0e0c10'); gr.addColorStop(0.7, '#14100e'); gr.addColorStop(1, '#3a1608'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 80; i++) { const x = W * (0.3 + r() * 0.7), y = r() * H, s = 1.5 + r() * 3; for (const [ctx, col] of [[g, '#ff8a2a'], [ge, '#ff9a3a']]) { ctx.fillStyle = col; ctx.shadowColor = '#ff6a00'; ctx.shadowBlur = 10; ctx.fillRect(x, y, s, s); ctx.shadowBlur = 0; } }       // embers
    for (let i = 0; i < 8; i++) { const cx = W * (0.1 + i * 0.1), cy = H / 2; for (const [ctx, col] of [[g, '#e8bd55'], [ge, '#ffd070']]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, 6.3); ctx.fill(); } g.fillStyle = '#14100e'; g.beginPath(); g.arc(cx, cy, 12, 0, 6.3); g.fill(); }   // gold ball studs
    grip(g, 0.8, 0.95, '#000', 0.5); rings(g, '#e8bd55');
    ge.fillStyle = '#ff7a1c'; ge.beginPath(); ge.arc(W * 0.992, H / 2, 20, 0, 6.3); ge.fill();
  },
};

export const SPECIAL_CUES = {
  inferno: { name: 'Inferno', glow: 1.6, glowColor: 0xffffff, rough: 0.3 },
  voltage: { name: 'Voltage', glow: 1.5, glowColor: 0xffffff, rough: 0.28 },
  phantom: { name: 'Phantom', glow: 1.1, glowColor: 0xffffff, rough: 0.2 },
  frostbite: { name: 'Frostbite', glow: 0.35, glowColor: 0xffffff, rough: 0.12 },
  gravity: { name: 'Gravity', glow: 1.3, glowColor: 0xffffff, rough: 0.25 },
  royal: { name: 'Royal', glow: 0.9, glowColor: 0xffffff, rough: 0.2 },
  petes: { name: "Pete's Old Maple", glow: 0, glowColor: 0xffffff, rough: 0.32 },
  lucky: { name: 'Lucky Charm', glow: 0.5, glowColor: 0xffffff, rough: 0.28 },
  twofingers: { name: 'Two-Finger Pinstripe', glow: 0.35, glowColor: 0xffffff, rough: 0.24 },
  strikezone: { name: 'Strike Zone', glow: 1.3, glowColor: 0xffffff, rough: 0.18 },
  angle: { name: 'Angle of Attack', glow: 1.0, glowColor: 0xffffff, rough: 0.22 },
  comet: { name: 'Comet Tail', glow: 1.4, glowColor: 0xffffff, rough: 0.16 },
  blast: { name: 'The Blast', glow: 1.2, glowColor: 0xffffff, rough: 0.22 },
};

const cache = {};
/** { map: canvas, glow: canvas } for a special cue id (cached). */
export function specialCueCanvases(id) {
  if (cache[id]) return cache[id];
  const c = cv(), e = cv(), eg = e.getContext('2d'); eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H);
  STYLES[id](c, e, rng(31 + id.length * 7));
  return (cache[id] = { map: c, glow: e });
}
