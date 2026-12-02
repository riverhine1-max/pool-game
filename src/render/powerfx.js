// Canvas drawings for the four powers, drawn on the cloth around a ball. They follow the power icons:
//   Explosion: a flame-star around the ball, with a few shards   Ghost Shot: translucent violet copies trailing the ball
//   Pocket Pull: a purple swirl curling into the pocket          Second Chance: a blue circular arrow and speed streaks
// Everything is a handful of paths with additive blending, so it costs next to nothing per frame.

/** Clip to everything except the ball itself, so an effect draws around the ball and never over it. */
function outsideBall(g, cx, cy, r) { g.beginPath(); g.rect(cx - r * 8, cy - r * 8, r * 16, r * 16); g.arc(cx, cy, r * 1.0, 0, Math.PI * 2, true); g.clip('evenodd'); }

/** A jagged orange-yellow flame-star around a ball (Explosion). r is the ball radius in pixels. */
export function flameStar(g, cx, cy, r, t, alpha = 1, spin = 0.4) {
  g.save(); outsideBall(g, cx, cy, r); g.globalCompositeOperation = 'lighter';
  const halo = g.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 2.6);
  halo.addColorStop(0, `rgba(255,190,70,${0.5 * alpha})`); halo.addColorStop(1, 'rgba(255,90,0,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, r * 2.6, 0, Math.PI * 2); g.fill();
  const n = 13, rot = t * spin;
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 + rot, long = i % 2 === 0;
    const rad = long ? r * (2.4 + 0.9 * (((i * 7) % 5) / 4)) * (1 + 0.06 * Math.sin(t * 9 + i)) : r * 1.45;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
  const fire = g.createRadialGradient(cx, cy, r, cx, cy, r * 2.4);
  fire.addColorStop(0, `rgba(255,236,150,${0.95 * alpha})`); fire.addColorStop(0.55, `rgba(255,150,30,${0.8 * alpha})`); fire.addColorStop(1, `rgba(255,80,0,${0.5 * alpha})`);
  g.fillStyle = fire; g.fill();
  g.strokeStyle = `rgba(255,214,120,${0.7 * alpha})`; g.lineWidth = Math.max(1, r * 0.1); g.stroke();
  for (let i = 0; i < 4; i++) {                                              // a few shards flung off the star
    const a = rot * 1.7 + i * 1.57 + 0.6, d = r * (2.5 + 0.25 * Math.sin(t * 3 + i)), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, s = r * 0.22;
    g.fillStyle = `rgba(255,170,50,${0.85 * alpha})`; g.beginPath(); g.moveTo(x, y - s * 1.5); g.lineTo(x + s, y); g.lineTo(x, y + s * 1.5); g.lineTo(x - s, y); g.closePath(); g.fill();
  }
  g.restore();
}

/** Two translucent violet copies trailing behind a ball, and a violet rim on the ball (Ghost Shot). (dx, dy) is the direction of travel in screen space. */
export function ghostCopies(g, cx, cy, r, dx, dy, alpha = 1) {
  g.save(); g.save(); outsideBall(g, cx, cy, r); g.globalCompositeOperation = 'lighter';
  for (let i = 2; i >= 1; i--) {
    const x = cx - dx * r * 1.15 * i, y = cy - dy * r * 1.15 * i, a = (i === 1 ? 0.34 : 0.2) * alpha;
    const gr = g.createRadialGradient(x, y, r * 0.2, x, y, r * 1.05);
    gr.addColorStop(0, `rgba(190,150,255,${a})`); gr.addColorStop(0.85, `rgba(160,100,255,${a * 1.2})`); gr.addColorStop(1, 'rgba(150,90,255,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 1.05, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(190,120,255,${0.9 * alpha})`; g.lineWidth = Math.max(1.5, r * 0.16);
  g.shadowColor = '#b36cff'; g.shadowBlur = r * 0.9; g.beginPath(); g.arc(cx, cy, r * 1.04, 0, Math.PI * 2); g.stroke();
  g.restore();
}

/** A bright purple vortex swirling into a pocket (Pocket Pull): a glowing disc, three spiral arms and a white-hot core. `rad` is its outer radius. */
export function pocketSwirl(g, px, py, rad, t, alpha = 1) {
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  const glow = g.createRadialGradient(px, py, 0, px, py, rad * 1.35);
  glow.addColorStop(0, `rgba(235,170,255,${0.85 * alpha})`); glow.addColorStop(0.45, `rgba(170,90,255,${0.5 * alpha})`); glow.addColorStop(1, 'rgba(140,60,255,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(px, py, rad * 1.35, 0, Math.PI * 2); g.fill();
  const a0 = t * 3.2;
  for (let k = 0; k < 3; k++) {                                              // spiral arms that wind inward, each fading toward its tail
    const base = a0 + (k * Math.PI * 2) / 3;
    for (let i = 0; i < 22; i++) {
      const q = i / 22, a = base + q * 2.9, rr = rad * (1 - 0.82 * q);
      g.strokeStyle = `rgba(${225 - 40 * q | 0},${150 + 30 * q | 0},255,${Math.min(1, (1 - q * 0.75) * 1.25) * alpha})`;
      g.lineWidth = Math.max(2, rad * 0.2 * (1 - q * 0.6));
      g.shadowColor = '#c27dff'; g.shadowBlur = rad * 0.3;
      g.beginPath(); g.arc(px, py, rr, a, a + 0.2); g.stroke();
    }
  }
  g.shadowBlur = 0;
  const core = g.createRadialGradient(px, py, 0, px, py, rad * 0.35); core.addColorStop(0, `rgba(255,240,255,${0.9 * alpha})`); core.addColorStop(1, 'rgba(210,140,255,0)');
  g.fillStyle = core; g.beginPath(); g.arc(px, py, rad * 0.35, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** A blue counter-clockwise arrow circling a ball with speed streaks behind it (Second Chance). k runs 0..1 over the effect. */
export function rewindArrow(g, cx, cy, r, k, alpha = 1) {
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  const R2 = r * 2.4, sweep = Math.PI * 1.55, start = -Math.PI * 0.15 - k * Math.PI * 0.9;      // the arrow chases its tail counter-clockwise
  const grd = g.createLinearGradient(cx - R2, cy, cx + R2, cy); grd.addColorStop(0, `rgba(60,200,255,${alpha})`); grd.addColorStop(1, `rgba(30,110,255,${0.8 * alpha})`);
  g.strokeStyle = grd; g.lineWidth = Math.max(2, r * 0.6); g.shadowColor = '#41d8ff'; g.shadowBlur = r * 1.1;
  g.beginPath(); g.arc(cx, cy, R2, start, start - sweep, true); g.stroke();
  const ea = start - sweep, ex = cx + Math.cos(ea) * R2, ey = cy + Math.sin(ea) * R2, tx = Math.sin(ea), ty = -Math.cos(ea);    // arrowhead at the end, pointing along the sweep
  g.fillStyle = `rgba(110,225,255,${alpha})`; g.beginPath();
  g.moveTo(ex + tx * r * 1.1, ey + ty * r * 1.1); g.lineTo(ex - ty * r * 0.9 - tx * r * 0.2, ey + tx * r * 0.9 - ty * r * 0.2); g.lineTo(ex + ty * r * 0.9 - tx * r * 0.2, ey - tx * r * 0.9 - ty * r * 0.2); g.closePath(); g.fill();
  g.shadowBlur = 0;
  for (let i = 0; i < 3; i++) {                                              // speed streaks trailing the ball
    g.strokeStyle = `rgba(90,200,255,${(0.7 - i * 0.15) * alpha})`; g.lineWidth = Math.max(1, r * 0.14);
    g.beginPath(); g.moveTo(cx + r * 1.1, cy + (i - 1) * r * 0.5); g.lineTo(cx + r * (2.2 + i * 0.5), cy + (i - 1) * r * 0.5); g.stroke();
  }
  g.restore();
}
