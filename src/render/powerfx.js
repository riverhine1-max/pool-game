// Canvas drawings for the four powers, drawn on the cloth around a ball. They follow the power icons:
//   Explosion: a flame-star around the ball   Ghost Shot: translucent violet copies trailing the ball
//   Pocket Pull: a vortex swirling into the pocket   Second Chance: a blue circular arrow and a clock dial
// Everything is a few strokes or fills with additive blending (no shadow blur, no per-frame gradients on the hot
// paths), so it costs next to nothing per frame. The particle show lives in fx.js.

const TAU = Math.PI * 2;

/** Clip to everything except the ball itself, so an effect draws around the ball and never over it. */
function outsideBall(g, cx, cy, r) { g.beginPath(); g.rect(cx - r * 12, cy - r * 12, r * 24, r * 24); g.arc(cx, cy, r * 1.0, 0, TAU, true); g.clip('evenodd'); }

/** A soft glow disc using a stroke fan instead of a gradient (cheap enough to call every frame). */
function haze(g, cx, cy, r0, r1, rgb, a) {
  for (let i = 0; i < 4; i++) { const k = i / 3; g.strokeStyle = `rgba(${rgb},${a * (1 - k) * 0.5})`; g.lineWidth = (r1 - r0) / 3 + 1; g.beginPath(); g.arc(cx, cy, r0 + (r1 - r0) * k, 0, TAU); g.stroke(); }
}

/** A jagged orange-yellow flame-star around a ball (Explosion). r is the ball radius in pixels. */
export function flameStar(g, cx, cy, r, t, alpha = 1, spin = 0.4) {
  g.save(); outsideBall(g, cx, cy, r); g.globalCompositeOperation = 'lighter';
  haze(g, cx, cy, r * 1.1, r * 3, '255,140,30', alpha);
  const n = 13, rot = t * spin;
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU + rot, long = i % 2 === 0;
    const rad = long ? r * (2.4 + 0.9 * (((i * 7) % 5) / 4)) * (1 + 0.09 * Math.sin(t * 11 + i * 1.7)) : r * 1.45;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
  g.fillStyle = `rgba(255,150,30,${0.62 * alpha})`; g.fill();
  g.strokeStyle = `rgba(255,222,130,${0.85 * alpha})`; g.lineWidth = Math.max(1, r * 0.12); g.stroke();
  g.fillStyle = `rgba(255,235,160,${0.45 * alpha})`;                                   // a hotter core ring right at the ball
  g.beginPath(); g.arc(cx, cy, r * 1.5, 0, TAU); g.fill();
  for (let i = 0; i < 5; i++) {                                                         // shards flung off the star
    const a = rot * 1.7 + i * 1.26 + 0.6, d = r * (2.7 + 0.3 * Math.sin(t * 3 + i)), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, s = r * 0.22;
    g.fillStyle = `rgba(255,175,55,${0.9 * alpha})`; g.beginPath(); g.moveTo(x, y - s * 1.5); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.5); g.lineTo(x - s, y); g.closePath(); g.fill();
  }
  g.restore();
}

/** Cold glass copies trailing behind a ball, and a glowing cyan rim on it (Ghost Shot). (dx, dy) is the direction of travel in screen space. */
export function ghostCopies(g, cx, cy, r, dx, dy, alpha = 1, n = 3) {
  g.save(); g.save(); outsideBall(g, cx, cy, r); g.globalCompositeOperation = 'lighter';
  for (let i = n; i >= 1; i--) {
    const x = cx - dx * r * 1.25 * i, y = cy - dy * r * 1.25 * i, a = (0.42 - i * 0.09) * alpha;
    g.fillStyle = `rgba(80,200,255,${a})`; g.beginPath(); g.arc(x, y, r * 1.02, 0, TAU); g.fill();
    g.strokeStyle = `rgba(200,248,255,${a * 1.4})`; g.lineWidth = Math.max(1, r * 0.1); g.beginPath(); g.arc(x, y, r * 0.98, 0, TAU); g.stroke();
  }
  g.restore();
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = `rgba(70,190,255,${0.35 * alpha})`; g.lineWidth = r * 0.55; g.beginPath(); g.arc(cx, cy, r * 1.18, 0, TAU); g.stroke();
  g.strokeStyle = `rgba(170,235,255,${0.95 * alpha})`; g.lineWidth = Math.max(1.5, r * 0.16); g.beginPath(); g.arc(cx, cy, r * 1.04, 0, TAU); g.stroke();
  g.restore();
}

/** A bright purple vortex swirling into a pocket (Pocket Pull): a glow, three spiral arms and a white-hot core. `rad` is its outer radius in pixels. */
export function pocketSwirl(g, px, py, rad, t, alpha = 1, power = 1) {
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt'; g.lineJoin = 'round';
  haze(g, px, py, rad * 0.2, rad * 1.5, '190,100,255', alpha * (0.6 + 0.4 * power));
  const a0 = t * (3 + power * 2.5), N = 28;
  for (let k = 0; k < 3; k++) {                                                     // each arm is one smooth tapering ribbon wound inward
    const base = a0 + (k * TAU) / 3;
    for (let i = 0; i < N; i++) {
      const q0 = i / N, q1 = (i + 1) / N, an0 = base + q0 * 3.1, an1 = base + q1 * 3.1, r0 = rad * (1 - 0.84 * q0), r1 = rad * (1 - 0.84 * q1);
      g.strokeStyle = `rgba(${215 - 50 * q0 | 0},${130 + 40 * q0 | 0},255,${(1 - q0 * 0.85) * 0.7 * alpha})`; g.lineWidth = Math.max(2, rad * 0.2 * (1 - q0 * 0.7));
      g.beginPath(); g.moveTo(px + Math.cos(an0) * r0, py + Math.sin(an0) * r0); g.lineTo(px + Math.cos(an1) * r1, py + Math.sin(an1) * r1); g.stroke();
    }
  }
  g.fillStyle = `rgba(255,235,255,${0.5 * alpha})`; g.beginPath(); g.arc(px, py, rad * 0.2, 0, TAU); g.fill();
  g.fillStyle = `rgba(210,140,255,${0.4 * alpha})`; g.beginPath(); g.arc(px, py, rad * 0.4, 0, TAU); g.fill();
  g.restore();
}

/** A curved purple tendril from a ball to the pocket, wobbling like a tractor beam. */
export function tendril(g, bx, by, px, py, t, alpha = 1, w = 4) {
  const mx = (bx + px) / 2, my = (by + py) / 2, dx = px - bx, dy = py - by, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  const bow = len * 0.22 * Math.sin(t * 5), cx1 = mx + nx * bow, cy1 = my + ny * bow;
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  g.strokeStyle = `rgba(170,90,255,${0.3 * alpha})`; g.lineWidth = w * 3; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(cx1, cy1, px, py); g.stroke();
  g.strokeStyle = `rgba(230,180,255,${0.9 * alpha})`; g.lineWidth = Math.max(1.5, w * 0.7); g.setLineDash([w * 2.2, w * 1.6]); g.lineDashOffset = -t * w * 14;
  g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(cx1, cy1, px, py); g.stroke();
  g.restore();
}

/** A blue counter-clockwise arrow circling a ball with speed streaks behind it (Second Chance). k runs 0..1 over the effect. */
export function rewindArrow(g, cx, cy, r, k, alpha = 1) {
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  const R2 = r * 2.4, sweep = Math.PI * 1.55, start = -Math.PI * 0.15 - k * Math.PI * 1.6;      // the arrow chases its tail counter-clockwise
  g.strokeStyle = `rgba(60,200,255,${0.35 * alpha})`; g.lineWidth = Math.max(4, r * 1.3); g.beginPath(); g.arc(cx, cy, R2, start, start - sweep, true); g.stroke();
  const grd = g.createLinearGradient(cx - R2, cy, cx + R2, cy); grd.addColorStop(0, `rgba(90,215,255,${alpha})`); grd.addColorStop(1, `rgba(40,120,255,${0.85 * alpha})`);
  g.strokeStyle = grd; g.lineWidth = Math.max(2, r * 0.6); g.beginPath(); g.arc(cx, cy, R2, start, start - sweep, true); g.stroke();
  const ea = start - sweep, ex = cx + Math.cos(ea) * R2, ey = cy + Math.sin(ea) * R2, tx = Math.sin(ea), ty = -Math.cos(ea);    // arrowhead at the end, pointing along the sweep
  g.fillStyle = `rgba(150,235,255,${alpha})`; g.beginPath();
  g.moveTo(ex + tx * r * 1.3, ey + ty * r * 1.3); g.lineTo(ex - ty * r * 1.05 - tx * r * 0.2, ey + tx * r * 1.05 - ty * r * 0.2); g.lineTo(ex + ty * r * 1.05 - tx * r * 0.2, ey - tx * r * 1.05 - ty * r * 0.2); g.closePath(); g.fill();
  for (let i = 0; i < 3; i++) {                                              // speed streaks trailing the ball
    g.strokeStyle = `rgba(110,215,255,${(0.7 - i * 0.15) * alpha})`; g.lineWidth = Math.max(1, r * 0.14);
    g.beginPath(); g.moveTo(cx + r * 1.1, cy + (i - 1) * r * 0.5); g.lineTo(cx + r * (2.2 + i * 0.5), cy + (i - 1) * r * 0.5); g.stroke();
  }
  g.restore();
}

/** A big cyan clock dial that its hand sweeps backwards round (Second Chance's rewind). `turn` runs 0..1. */
export function clockDial(g, cx, cy, rad, turn, alpha = 1) {
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  g.strokeStyle = `rgba(60,200,255,${0.25 * alpha})`; g.lineWidth = rad * 0.06; g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.stroke();
  g.strokeStyle = `rgba(150,235,255,${0.8 * alpha})`; g.lineWidth = Math.max(1.5, rad * 0.012); g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.stroke();
  g.beginPath(); g.arc(cx, cy, rad * 0.9, 0, TAU); g.lineWidth = 1; g.strokeStyle = `rgba(120,215,255,${0.4 * alpha})`; g.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU - Math.PI / 2, big = i % 5 === 0, r0 = rad * (big ? 0.82 : 0.9), r1 = rad * 0.97;
    g.strokeStyle = `rgba(160,235,255,${(big ? 0.9 : 0.45) * alpha})`; g.lineWidth = big ? Math.max(2, rad * 0.014) : 1;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
  const ha = -Math.PI / 2 - turn * TAU * 2.4, hb = -Math.PI / 2 - turn * TAU * 0.2;          // the long hand races backwards, the short one drifts
  g.strokeStyle = `rgba(190,245,255,${alpha})`; g.lineWidth = Math.max(2.5, rad * 0.022); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ha) * rad * 0.82, cy + Math.sin(ha) * rad * 0.82); g.stroke();
  g.lineWidth = Math.max(3.5, rad * 0.034); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(hb) * rad * 0.5, cy + Math.sin(hb) * rad * 0.5); g.stroke();
  g.fillStyle = `rgba(220,250,255,${alpha})`; g.beginPath(); g.arc(cx, cy, rad * 0.035, 0, TAU); g.fill();
  const sweep = g.createRadialGradient(cx, cy, 0, cx, cy, rad);                                 // a pale wedge following the long hand
  sweep.addColorStop(0, `rgba(80,210,255,${0.28 * alpha})`); sweep.addColorStop(1, 'rgba(80,210,255,0)');
  g.fillStyle = sweep; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, rad * 0.95, ha, ha + 0.9); g.closePath(); g.fill();
  g.restore();
}

/** Second Chance's rewind: a tape bar along the table with an amber playhead running back toward the shot. `p` runs 0..1. */
export function tapeBar(g, x0, x1, y, h, p, alpha = 1) {
  g.save(); g.lineCap = 'round';
  g.strokeStyle = `rgba(239,233,218,${0.55 * alpha})`; g.lineWidth = Math.max(2, h * 0.07); g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke();
  g.lineWidth = Math.max(1, h * 0.04);
  for (let i = 0; i <= 18; i++) { const x = x0 + (x1 - x0) * i / 18, t = h * (i % 3 ? 0.18 : 0.34); g.beginPath(); g.moveTo(x, y - t); g.lineTo(x, y + t); g.stroke(); }
  const hx = x1 - (x1 - x0) * p;                                                  // the playhead starts at the end of the shot and runs back to its start
  g.strokeStyle = `rgba(255,154,60,${0.95 * alpha})`; g.lineWidth = Math.max(3, h * 0.12); g.beginPath(); g.moveTo(x1, y); g.lineTo(hx, y); g.stroke();
  g.fillStyle = `rgba(255,154,60,${alpha})`; g.beginPath(); g.moveTo(hx, y - h * 0.5); g.lineTo(hx - h * 0.3, y - h * 1.0); g.lineTo(hx + h * 0.3, y - h * 1.0); g.closePath(); g.fill();
  g.globalCompositeOperation = 'lighter';
  const gl = g.createRadialGradient(hx, y, 0, hx, y, h * 1.6); gl.addColorStop(0, `rgba(255,150,50,${0.5 * alpha})`); gl.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = gl; g.fillRect(hx - h * 1.6, y - h * 1.6, h * 3.2, h * 3.2);
  g.restore();
}
