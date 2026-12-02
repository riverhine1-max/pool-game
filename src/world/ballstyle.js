// Colorblind-safe ball looks. 'patterns' gives every ball its own pattern on top of its colour (so balls tell apart without colour);
// 'contrast' pushes the colours apart and rings every number. One painter draws both the 3D ball maps and the Settings preview.

export const BALL_STYLES = ['off', 'patterns', 'contrast'];
/** High-contrast colours: far apart in hue and brightness. */
export const HC_COLORS = { 1: '#ffd60a', 2: '#0a3cff', 3: '#ff2020', 4: '#9b30ff', 5: '#ff8a00', 6: '#00b858', 7: '#b00040', 8: '#000000' };

/** Paint pattern number `n` (1..8: the ball's colour number) inside the box, with `s` pixels between pattern features. */
export function paintPattern(g, n, x, y, w, h, s) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const L = 'rgba(255,255,255,0.62)', D = 'rgba(0,0,0,0.42)';
  g.lineCap = 'round'; g.lineJoin = 'round';
  switch (n) {
    case 1: {                                            // diagonal bars
      g.strokeStyle = D; g.lineWidth = s * 0.34;
      for (let k = -h; k < w + h; k += s * 1.05) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); g.stroke(); }
      break;
    }
    case 2: {                                            // polka dots
      g.fillStyle = L;
      for (let j = 0; y + j * s * 0.9 < y + h + s; j++) for (let i = 0; i * s * 0.9 < w + s; i++) { g.beginPath(); g.arc(x + i * s * 0.9 + (j % 2) * s * 0.45, y + j * s * 0.9, s * 0.2, 0, 6.3); g.fill(); }
      break;
    }
    case 3: {                                            // zigzag
      g.strokeStyle = L; g.lineWidth = s * 0.16;
      for (let yy = y + s * 0.5; yy < y + h + s; yy += s * 0.9) { g.beginPath(); for (let xx = 0, k = 0; xx <= w + s; xx += s * 0.6, k++) g.lineTo(x + xx, yy + (k % 2 ? s * 0.2 : -s * 0.2)); g.stroke(); }
      break;
    }
    case 4: {                                            // diamonds
      g.fillStyle = D;
      for (let j = 0; j * s * 0.7 < h + s; j++) for (let i = 0; i * s * 1.4 < w + s; i++) {
        const cx = x + i * s * 1.4 + (j % 2) * s * 0.7, cy = y + j * s * 0.7, d = s * 0.36;
        g.beginPath(); g.moveTo(cx, cy - d); g.lineTo(cx + d, cy); g.lineTo(cx, cy + d); g.lineTo(cx - d, cy); g.closePath(); g.fill();
      }
      break;
    }
    case 5: {                                            // stars
      g.fillStyle = L;
      for (let j = 0; y + j * s * 1.0 < y + h + s; j++) for (let i = 0; i * s * 1.0 < w + s; i++) {
        const cx = x + i * s + (j % 2) * s * 0.5, cy = y + j * s, ro = s * 0.3, ri = s * 0.13;
        g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? ri : ro; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.closePath(); g.fill();
      }
      break;
    }
    case 6: {                                            // waves
      g.strokeStyle = L; g.lineWidth = s * 0.15;
      for (let yy = y + s * 0.4; yy < y + h + s; yy += s * 0.7) { g.beginPath(); for (let xx = 0; xx <= w; xx += s * 0.12) g.lineTo(x + xx, yy + Math.sin(xx / s * 4.2) * s * 0.18); g.stroke(); }
      break;
    }
    case 7: {                                            // crosshatch
      g.strokeStyle = L; g.lineWidth = s * 0.12;
      for (let k = -h; k < w + h; k += s * 0.6) { g.beginPath(); g.moveTo(x + k, y + h); g.lineTo(x + k + h, y); g.moveTo(x + k, y); g.lineTo(x + k + h, y + h); g.stroke(); }
      break;
    }
    case 8: {                                            // checkerboard
      g.fillStyle = 'rgba(255,255,255,0.30)';
      for (let j = 0; y + j * s * 0.5 < y + h; j++) for (let i = 0; i * s * 0.5 < w; i++) if ((i + j) % 2) g.fillRect(x + i * s * 0.5, y + j * s * 0.5, s * 0.5, s * 0.5);
      break;
    }
  }
  g.restore();
}

/** A round ball face for flat pictures (the Settings preview). */
export function drawBallFace(g, id, style, cx, cy, r) {
  const n = id > 8 ? id - 8 : id, stripe = id > 8;
  const BASE = { 1: '#f5c518', 2: '#1852be', 3: '#d4302b', 4: '#5c2e92', 5: '#ee7a1c', 6: '#108048', 7: '#801c2e', 8: '#0b0b0d' };
  const col = style === 'contrast' ? HC_COLORS[n] : BASE[n], ivory = '#f4efe0';
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.clip();
  g.fillStyle = stripe ? ivory : col; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  if (stripe) { g.fillStyle = col; g.fillRect(cx - r, cy - r * 0.55, 2 * r, r * 1.1); }
  if (style === 'patterns') { if (stripe) paintPattern(g, n, cx - r, cy - r * 0.55, 2 * r, r * 1.1, r * 0.5); else paintPattern(g, n, cx - r, cy - r, 2 * r, 2 * r, r * 0.5); }
  if (style === 'contrast' && stripe) { g.fillStyle = '#000'; g.fillRect(cx - r, cy - r * 0.6, 2 * r, r * 0.07); g.fillRect(cx - r, cy + r * 0.53, 2 * r, r * 0.07); }
  const dr = r * (style === 'contrast' ? 0.5 : 0.4);
  g.fillStyle = ivory; g.beginPath(); g.arc(cx, cy, dr, 0, 6.3); g.fill();
  if (style === 'contrast') { g.strokeStyle = '#000'; g.lineWidth = r * 0.07; g.stroke(); }
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${dr * (String(id).length > 1 ? 1.05 : 1.35)}px "Oswald","Arial Narrow",Arial,sans-serif`; g.fillText(String(id), cx, cy + dr * 0.06);
  // light shading so it reads as a ball
  const sh = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = sh; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  g.restore();
}
