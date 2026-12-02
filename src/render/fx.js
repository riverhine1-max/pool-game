// The particle and effect engine behind the powers. One pooled system on the 2D layer above the table: glow
// sprites, spark streaks, smoke, shards, ghost-ball copies, shock rings and flashes, all additive-blended from a
// handful of pre-rendered sprites. Positions are in table metres; a hard cap keeps it cheap (no per-frame gradients,
// no shadow blur, nothing allocated while it runs).

import { R } from '../physics/constants.js';

const CAP = 900;
const TAU = Math.PI * 2;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));

// ---------------------------------------------------------------------------------------------- sprites
const spriteCache = new Map();
function sprite(key, size, draw) {
  let c = spriteCache.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size); spriteCache.set(key, c); }
  return c;
}
const rgbKey = (c) => `${c[0] | 0},${c[1] | 0},${c[2] | 0}`;
/** A soft glow: bright centre fading to the colour and then to nothing. */
function glow(col) {
  return sprite('g' + rgbKey(col), 64, (g, s) => {
    const m = (v) => Math.round(v + (255 - v) * 0.55);
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, `rgba(${m(col[0])},${m(col[1])},${m(col[2])},1)`); gr.addColorStop(0.3, `rgba(${col[0]},${col[1]},${col[2]},.7)`); gr.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
}
const smokeSprite = () => sprite('smoke', 64, (g, s) => { const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); gr.addColorStop(0, 'rgba(78,70,66,.6)'); gr.addColorStop(0.6, 'rgba(60,54,52,.28)'); gr.addColorStop(1, 'rgba(50,46,44,0)'); g.fillStyle = gr; g.fillRect(0, 0, s, s); });
/** A ball-sized translucent disc with a bright rim: the ghost copies. */
const ghostSprite = (col) => sprite('gh' + rgbKey(col), 96, (g, s) => {
  const c = s / 2, gr = g.createRadialGradient(c, c, 0, c, c, c * 0.92);
  gr.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},.22)`); gr.addColorStop(0.8, `rgba(${col[0]},${col[1]},${col[2]},.5)`); gr.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
  g.fillStyle = gr; g.beginPath(); g.arc(c, c, c * 0.92, 0, TAU); g.fill();
  g.strokeStyle = `rgba(255,255,255,.75)`; g.lineWidth = s * 0.035; g.beginPath(); g.arc(c, c, c * 0.62, 0, TAU); g.stroke();
});

export const COLORS = {
  white: [255, 226, 190], yellow: [255, 176, 70], orange: [255, 120, 28], red: [255, 62, 14],
  violet: [180, 110, 255], lilac: [220, 170, 255], cyan: [80, 220, 255], ice: [190, 245, 255], blue: [50, 140, 255],
  purple: [200, 100, 255], teal: [60, 230, 170], mint: [190, 255, 225], magenta: [255, 90, 200], pink: [255, 170, 230], lime: [190, 255, 80], limeLight: [235, 255, 170],
};

// ---------------------------------------------------------------------------------------------- system
const K = { GLOW: 0, STREAK: 1, SMOKE: 2, SHARD: 3, GHOST: 4, SCORCH: 5 };

export class FX {
  constructor() {
    this.p = Array.from({ length: CAP }, () => ({ on: false }));
    this.n = 0;
    this.rings = [];       // expanding or contracting shock rings
    this.rays = [];        // radiating light spikes
    this.flashes = [];     // a screen-wide wash of colour
    this.acc = {};         // emission accumulators for continuous emitters (by key)
    this.gpu = false;      // true when src/world/fx3d.js draws the particles in the 3D scene; the 2D layer then only paints screen flashes
  }
  clear() { for (const q of this.p) q.on = false; this.n = 0; this.rings.length = 0; this.rays.length = 0; this.flashes.length = 0; this.acc = {}; }
  get active() { return this.n > 0 || this.rings.length > 0 || this.rays.length > 0 || this.flashes.length > 0; }

  /** Spawn one particle. o: { x, y, vx, vy, ttl, size (m), grow (m/s), col, a, drag, kind, rot, vrot, tx, ty, pull, delay, len, pow } */
  add(o) {
    if (this.n >= CAP) return null;
    let q = null; for (let i = 0; i < CAP; i++) if (!this.p[i].on) { q = this.p[i]; break; }
    if (!q) return null;
    q.on = true; q.kind = o.kind ?? K.GLOW; q.x = o.x; q.y = o.y; q.vx = o.vx || 0; q.vy = o.vy || 0; q.ttl = o.ttl || 0.8; q.age = -(o.delay || 0);
    q.size = o.size ?? 0.03; q.grow = o.grow || 0; q.col = o.col || COLORS.white; q.a = o.a ?? 1; q.drag = o.drag || 0; q.rot = o.rot || 0; q.vrot = o.vrot || 0;
    q.tx = o.tx; q.ty = o.ty; q.pull = o.pull || 0; q.len = o.len || 0.045; q.pow = o.pow ?? 1.3; q.flick = o.flick || 0; q.ramp = !!o.ramp;
    this.n++; return q;
  }
  ring(o) { this.rings.push({ x: o.x, y: o.y, r0: o.r0 ?? 0.02, r1: o.r1 ?? 0.3, ttl: o.ttl ?? 0.5, age: -(o.delay || 0), col: o.col || COLORS.white, w: o.w ?? 0.012, a: o.a ?? 1, pow: o.pow ?? 0.6 }); }
  rayBurst(o) { this.rays.push({ x: o.x, y: o.y, n: o.n ?? 12, len: o.len ?? 0.5, ttl: o.ttl ?? 0.35, age: 0, col: o.col || COLORS.yellow, rot: rnd(TAU), spin: o.spin ?? 1.2, a: o.a ?? 0.8 }); }
  flash(o) { this.flashes.push({ col: o.col || COLORS.white, a: (o.a ?? 0.3) * (this.flashScale ?? 1), ttl: o.ttl ?? 0.3, age: 0 }); }

  // ---- stepping and drawing
  update(dt) {
    dt = Math.min(dt, 0.05);
    for (let i = 0; i < CAP; i++) {
      const q = this.p[i]; if (!q.on) continue;
      q.age += dt; if (q.age < 0) continue;
      if (q.age >= q.ttl) { q.on = false; this.n--; continue; }
      if (q.drag) { const d = Math.exp(-q.drag * dt); q.vx *= d; q.vy *= d; }
      if (q.pull) {                                                  // drawn toward a point, faster the closer it gets
        const dx = q.tx - q.x, dy = q.ty - q.y, d = Math.hypot(dx, dy) || 1e-6;
        const a = q.pull * (0.4 + 1.4 / (0.12 + d));
        q.vx += (dx / d) * a * dt; q.vy += (dy / d) * a * dt;
        if (d < 0.03) { q.on = false; this.n--; continue; }
      }
      q.x += q.vx * dt; q.y += q.vy * dt; q.size += q.grow * dt; q.rot += q.vrot * dt;
    }
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.age += dt; if (r.age >= r.ttl) this.rings.splice(i, 1); }
    for (let i = this.rays.length - 1; i >= 0; i--) { const r = this.rays[i]; r.age += dt; if (r.age >= r.ttl) this.rays.splice(i, 1); }
    for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.age += dt; if (f.age >= f.ttl) this.flashes.splice(i, 1); }
  }

  draw(g, v) {
    if (!this.active) return;
    const s = v.s, dpr = v.dpr;
    g.save();
    if (!this.gpu) {
    // smoke first, in normal blending, so the light sits on top of it
    for (let i = 0; i < CAP; i++) {
      const q = this.p[i]; if (!q.on || q.age < 0 || q.kind !== K.SMOKE) continue;
      const k = q.age / q.ttl, a = q.a * (k < 0.15 ? k / 0.15 : (1 - k)) ;
      g.globalAlpha = Math.max(0, a); const r = q.size * s; g.drawImage(smokeSprite(), v.X(q.x) - r, v.Y(q.y) - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'lighter';
    for (const r of this.rays) {                                                     // spiking light rays
      const k = r.age / r.ttl, cx = v.X(r.x), cy = v.Y(r.y), len = r.len * s * (0.35 + 0.65 * Math.sqrt(k)), a = r.a * (1 - k) * (1 - k);
      g.fillStyle = `rgba(${r.col[0]},${r.col[1]},${r.col[2]},${a})`;
      for (let i = 0; i < r.n; i++) {
        const an = r.rot + r.age * r.spin + (i / r.n) * TAU, w = 0.055 * (i % 2 ? 0.6 : 1), l = len * (i % 3 === 0 ? 1 : 0.62);
        g.beginPath(); g.moveTo(cx + Math.cos(an - w) * 4 * dpr, cy + Math.sin(an - w) * 4 * dpr); g.lineTo(cx + Math.cos(an) * l, cy + Math.sin(an) * l); g.lineTo(cx + Math.cos(an + w) * 4 * dpr, cy + Math.sin(an + w) * 4 * dpr); g.closePath(); g.fill();
      }
    }
    for (let i = 0; i < CAP; i++) {
      const q = this.p[i]; if (!q.on || q.age < 0 || q.kind === K.SMOKE) continue;
      const k = q.age / q.ttl, fade = Math.pow(1 - k, q.pow) * (k < 0.06 ? k / 0.06 : 1);
      let a = q.a * fade; if (q.flick) a *= 0.7 + 0.3 * Math.sin(q.age * q.flick + i);
      if (a <= 0.01) continue;
      const x = v.X(q.x), y = v.Y(q.y);
      if (q.kind === K.GLOW) { const r = Math.max(1, q.size * s); g.globalAlpha = Math.min(1, a); g.drawImage(glow(q.col), x - r, y - r, r * 2, r * 2); }
      else if (q.kind === K.GHOST) { const r = q.size * s; g.globalAlpha = Math.min(1, a); g.drawImage(ghostSprite(q.col), x - r, y - r, r * 2, r * 2); }
      else if (q.kind === K.STREAK) {
        const sp = Math.hypot(q.vx, q.vy) || 1e-6, L = Math.min(q.len * 4, sp * q.len) * s, ux = (v.X(q.x + q.vx / sp * 0.01) - x) / (0.01 * s), uy = (v.Y(q.y + q.vy / sp * 0.01) - y) / (0.01 * s);
        g.globalAlpha = Math.min(1, a); g.strokeStyle = `rgb(${q.col[0]},${q.col[1]},${q.col[2]})`; g.lineWidth = Math.max(1, q.size * s); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - ux * L, y - uy * L); g.stroke();
        const r = q.size * s * 1.8; g.globalAlpha = Math.min(1, a * 0.8); g.drawImage(glow(q.col), x - r, y - r, r * 2, r * 2);
      } else if (q.kind === K.SHARD) {
        const r = q.size * s; g.globalAlpha = Math.min(1, a); g.fillStyle = `rgb(${q.col[0]},${q.col[1]},${q.col[2]})`;
        g.save(); g.translate(x, y); g.rotate(q.rot); g.beginPath(); g.moveTo(r * 1.5, 0); g.lineTo(-r * 0.6, r * 0.7); g.lineTo(-r, -r * 0.5); g.closePath(); g.fill(); g.restore();
      }
    }
    g.globalAlpha = 1; g.lineCap = 'round';
    for (const r of this.rings) {                                                    // shock rings: a bright thin line over a soft wide one
      if (r.age < 0) continue;
      const k = r.age / r.ttl, e = 1 - Math.pow(1 - k, 2.2), rad = (r.r0 + (r.r1 - r.r0) * e) * s, a = r.a * Math.pow(1 - k, r.pow + 0.6), cx = v.X(r.x), cy = v.Y(r.y);
      if (rad < 1) continue;
      g.strokeStyle = `rgba(${r.col[0]},${r.col[1]},${r.col[2]},${a * 0.35})`; g.lineWidth = Math.max(2, r.w * s * 3 * (1 - k * 0.5)); g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.stroke();
      g.strokeStyle = `rgba(${Math.min(255, r.col[0] + 60)},${Math.min(255, r.col[1] + 60)},${Math.min(255, r.col[2] + 60)},${a})`; g.lineWidth = Math.max(1, r.w * s * (1 - k * 0.6)); g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.stroke();
    }
    }
    g.globalCompositeOperation = 'lighter';
    for (const f of this.flashes) {                                                  // a wash of light over the whole table
      const k = f.age / f.ttl; g.fillStyle = `rgba(${f.col[0]},${f.col[1]},${f.col[2]},${f.a * (1 - k) * (1 - k)})`; g.fillRect(0, 0, v.width, v.height);
    }
    g.restore();
  }

  // ---------------------------------------------------------------------------------------------- recipes
  /** Continuous emission helper: returns how many to emit this frame for `rate` per second (keeps the remainder). */
  count(key, rate, dt) { const a = (this.acc[key] || 0) + rate * dt; const n = Math.floor(a); this.acc[key] = a - n; return Math.min(n, 12); }

  // ---- Explosion
  /** The whole detonation at (x, y): flash, fireball, shock rings, rays, sparks, embers, smoke and shards. `radius` is the blast reach in metres. */
  explosion(x, y, radius = 0.4, power = 1) {
    // 1. the flash: a white-hot core and a wash of light over the whole table, gone in a tenth of a second
    this.flash({ col: COLORS.white, a: 0.3 * power, ttl: 0.14 });
    this.flash({ col: COLORS.orange, a: 0.16 * power, ttl: 0.5 });
    this.add({ x, y, ttl: 0.12, size: 0.5 * power, col: COLORS.white, a: 0.95, kind: K.GLOW });
    // 2. the fireball: overlapping puffs that run white, yellow, orange, red, soot as they age
    for (let i = 0; i < 16; i++) { const a = rnd(TAU), d = rnd(0.02, 0.1) * power, sp = rnd(0.3, 1.1); this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.35, 0.9), size: rnd(0.1, 0.2) * power, grow: rnd(0.35, 0.8), drag: 2.2, col: COLORS.orange, a: 0.9, kind: K.GLOW, ramp: true, pow: 1.6 }); }
    // 3. the shockwave: a bright front, a lagging red band, and a pale ring of dust shaken off the cloth
    this.ring({ x, y, r0: 0.04, r1: radius * 1.4, ttl: 0.55, col: COLORS.yellow, w: 0.014, a: 0.9 });
    this.ring({ x, y, r0: 0.02, r1: radius * 1.15, ttl: 0.7, col: COLORS.red, w: 0.01, delay: 0.05, a: 0.55 });
    this.ring({ x, y, r0: 0.02, r1: radius * 1.9, ttl: 1.0, col: [235, 235, 220], w: 0.02, delay: 0.08, a: 0.22, pow: 0.9 });
    this.rayBurst({ x, y, n: 12, len: radius * 1.35, ttl: 0.3, col: COLORS.yellow, a: 0.7 });
    // 4. sparks with streaks, then slower embers that hang and flicker
    for (let i = 0; i < 90; i++) { const a = rnd(TAU), sp = rnd(2, 8.5); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.4, 1.1), size: rnd(0.003, 0.006), drag: 2.6, col: [COLORS.white, COLORS.yellow, COLORS.orange][i % 3], kind: K.STREAK, len: 0.05 }); }
    for (let i = 0; i < 40; i++) { const a = rnd(TAU), sp = rnd(0.3, 2.2); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(1.4, 3.2), size: rnd(0.008, 0.02), drag: 1.5, col: i % 2 ? COLORS.orange : COLORS.yellow, kind: K.GLOW, flick: rnd(14, 26), a: 0.9 }); }
    for (let i = 0; i < 16; i++) { const a = rnd(TAU), sp = rnd(1.5, 5.2); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.7, 1.5), size: rnd(0.006, 0.014), drag: 1.8, rot: rnd(TAU), vrot: rnd(-14, 14), col: COLORS.orange, kind: K.SHARD }); }
    // 5. smoke: big soft puffs, lit orange from inside at first, drifting up and thinning for seconds
    for (let i = 0; i < 24; i++) { const a = rnd(TAU), sp = rnd(0.15, 1.1); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(2.2, 4.2), size: rnd(0.08, 0.14) * power, grow: rnd(0.12, 0.3), drag: 1.2, a: 0.78, kind: K.SMOKE, delay: rnd(0, 0.35) }); }
    // 6. the scorch: a dark burn on the cloth that stays for the rest of the shot and fades slowly, with soot flecks around it
    this.add({ x, y, ttl: 7, size: 0.2 * power, grow: 0.01, col: [8, 5, 3], a: 0.62, kind: K.SCORCH, pow: 0.3, rot: rnd(TAU) });
    for (let i = 0; i < 12; i++) { const a = rnd(TAU), d = rnd(0.06, 0.2) * power; this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, ttl: 7, size: rnd(0.012, 0.03), col: [8, 5, 3], a: 0.5, kind: K.SCORCH, pow: 0.3, delay: 0.1 }); }
  }
  /** A comet of fire behind a moving ball (the Explosion cue ball in flight). */
  emberTrail(x, y, vx, vy, dt) {
    const sp = Math.hypot(vx, vy) || 1e-6;
    for (let i = this.count('ember', 150, dt); i > 0; i--) { const j = rnd(-0.6, 0.6); this.add({ x: x + rnd(-0.008, 0.008), y: y + rnd(-0.008, 0.008), vx: -vx / sp * rnd(0.2, 1.1) + rnd(-0.35, 0.35), vy: -vy / sp * rnd(0.2, 1.1) + rnd(-0.35, 0.35), ttl: rnd(0.35, 0.8), size: rnd(0.008, 0.02), drag: 1.8, col: j > 0 ? COLORS.orange : COLORS.yellow, flick: 24, kind: K.GLOW, a: 0.9 }); }
    for (let i = this.count('emberS', 70, dt); i > 0; i--) { this.add({ x, y, vx: -vx * rnd(0.05, 0.2) + rnd(-1.2, 1.2), vy: -vy * rnd(0.05, 0.2) + rnd(-1.2, 1.2), ttl: rnd(0.25, 0.55), size: 0.004, drag: 2, col: COLORS.yellow, kind: K.STREAK, len: 0.04 }); }
    for (let i = this.count('emberSm', 24, dt); i > 0; i--) this.add({ x, y, vx: rnd(-0.1, 0.1), vy: rnd(-0.1, 0.1), ttl: rnd(0.8, 1.4), size: 0.035, grow: 0.12, a: 0.5, kind: K.SMOKE });
  }
  /** Rising embers around the armed Explosion cue ball. */
  emberAura(x, y, dt) {
    for (let i = this.count('aura', 44, dt); i > 0; i--) { const a = rnd(TAU), d = rnd(R * 0.9, R * 1.7); this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: Math.cos(a) * rnd(0.04, 0.2), vy: Math.sin(a) * rnd(0.04, 0.2), ttl: rnd(0.5, 1.1), size: rnd(0.005, 0.013), drag: 0.6, col: Math.random() < 0.5 ? COLORS.orange : COLORS.yellow, flick: 26, kind: K.GLOW, a: 0.9 }); }
  }
  /** Sparks and embers shed by a ball the blast threw (call each frame for a second or so). */
  heat(x, y, vx, vy, dt) {
    const sp = Math.hypot(vx, vy); if (sp < 0.25) return;
    for (let i = this.count('heat' + ((x * 97) | 0), 60, dt); i > 0; i--) this.add({ x, y, vx: -vx * rnd(0.05, 0.2) + rnd(-0.4, 0.4), vy: -vy * rnd(0.05, 0.2) + rnd(-0.4, 0.4), ttl: rnd(0.3, 0.7), size: rnd(0.006, 0.014), drag: 2, col: Math.random() < 0.5 ? COLORS.orange : COLORS.yellow, kind: K.GLOW, flick: 22 });
  }

  // ---- Ghost Shot
  /** Violet motes and a soft aura drifting around the armed cue ball. */
  ghostAura(x, y, dt, t) {
    for (let i = this.count('gaura', 34, dt); i > 0; i--) { const a = rnd(TAU), d = rnd(R * 1.0, R * 1.8); this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: -Math.sin(a) * 0.12 + rnd(-0.03, 0.03), vy: Math.cos(a) * 0.12 + rnd(-0.03, 0.03), ttl: rnd(0.8, 1.5), size: rnd(0.006, 0.016), drag: 0.4, col: Math.random() < 0.7 ? COLORS.cyan : COLORS.ice, kind: K.GLOW, a: 0.9 }); }
  }
  /** The cue ball slips into (or out of) a ball: phase ripples, motes and a chromatic split. */
  ghostPass(x, y, dx, dy, exit = false) {
    this.ring({ x, y, r0: 0.02, r1: 0.26, ttl: 0.55, col: COLORS.cyan, w: 0.012 });
    this.ring({ x, y, r0: 0.01, r1: 0.2, ttl: 0.45, col: COLORS.cyan, w: 0.007, delay: 0.05, a: 0.8 });
    this.ring({ x: x + dx * 0.012, y: y + dy * 0.012, r0: 0.01, r1: 0.32, ttl: 0.7, col: COLORS.ice, w: 0.006, delay: 0.1, a: 0.6 });
    this.add({ x, y, ttl: 0.35, size: 0.2, grow: 0.5, col: COLORS.cyan, a: 0.7, kind: K.GLOW });
    for (let i = 0; i < 30; i++) { const a = rnd(TAU), sp = rnd(0.2, 1.5); this.add({ x, y, vx: Math.cos(a) * sp + dx * 0.5, vy: Math.sin(a) * sp + dy * 0.5, ttl: rnd(0.5, 1.2), size: rnd(0.006, 0.016), drag: 1.4, col: i % 3 ? COLORS.cyan : COLORS.cyan, kind: K.GLOW, a: 0.9 }); }
    for (let i = 0; i < 10; i++) { const a = Math.atan2(dy, dx) + rnd(-0.5, 0.5), sp = rnd(2, 5); this.add({ x, y, vx: Math.cos(a) * sp * (exit ? 1 : -0.4), vy: Math.sin(a) * sp * (exit ? 1 : -0.4), ttl: rnd(0.25, 0.5), size: 0.004, drag: 3, col: COLORS.ice, kind: K.STREAK }); }
    if (exit) this.flash({ col: COLORS.cyan, a: 0.1, ttl: 0.25 });
  }
  /** A fading translucent copy of the ball left in the air behind it. */
  ghostCopy(x, y, a = 1) { this.add({ x, y, ttl: 0.7, size: R * 1.05, col: COLORS.cyan, kind: K.GHOST, a: 0.7 * a, pow: 1.2 }); }
  ghostDust(x, y, vx, vy, dt) {
    for (let i = this.count('gdust', 90, dt); i > 0; i--) this.add({ x: x + rnd(-0.01, 0.01), y: y + rnd(-0.01, 0.01), vx: -vx * 0.06 + rnd(-0.25, 0.25), vy: -vy * 0.06 + rnd(-0.25, 0.25), ttl: rnd(0.4, 0.9), size: rnd(0.005, 0.013), drag: 1.2, col: Math.random() < 0.6 ? COLORS.cyan : COLORS.ice, kind: K.GLOW });
    for (let i = this.count('gmist', 22, dt); i > 0; i--) this.add({ x: x + rnd(-0.015, 0.015), y: y + rnd(-0.015, 0.015), vx: -vx * 0.03 + rnd(-0.12, 0.12), vy: -vy * 0.03 + rnd(-0.12, 0.12), ttl: rnd(0.9, 1.6), size: rnd(0.03, 0.06), grow: 0.08, drag: 1.4, col: COLORS.ice, a: 0.4, kind: K.SMOKE });      // cold mist peeling off behind it
  }

  // ---- Pocket Pull
  /** Motes spiralling into the pocket from all around its reach. rate scales with how strongly it is working. */
  vortex(px, py, reach, dt, rate = 50) {
    for (let i = this.count('vort', rate, dt); i > 0; i--) {
      const a = rnd(TAU), d = reach * rnd(0.35, 1), sp = rnd(0.25, 0.7);
      this.add({ x: px + Math.cos(a) * d, y: py + Math.sin(a) * d, vx: -Math.sin(a) * sp, vy: Math.cos(a) * sp, ttl: rnd(0.9, 1.7), size: rnd(0.006, 0.016), col: Math.random() < 0.7 ? COLORS.purple : COLORS.lilac, kind: K.GLOW, tx: px, ty: py, pull: 2.2, a: 0.95 });
    }
  }
  /** The felt dips toward the pocket: a dark soft bowl under the vortex and rings that slide in toward the opening. */
  pullBowl(px, py, reach, dt) {
    for (let i = this.count('bowl', 9, dt); i > 0; i--) this.add({ x: px, y: py, ttl: 0.5, size: reach * 0.8, col: [14, 6, 40], a: 0.5, kind: K.SMOKE, pow: 1 });
    for (let i = this.count('prings', 2.6, dt); i > 0; i--) this.ring({ x: px, y: py, r0: reach, r1: 0.05, ttl: 0.85, col: COLORS.violet, w: 0.012, a: 0.5, pow: 0.4 });
  }
  /** A tractor stream from a ball being drawn in to the pocket. */
  tractor(bx, by, px, py, dt) {
    for (let i = this.count('tract' + ((bx * 131) | 0), 90, dt); i > 0; i--) { const t = Math.random(), x = bx + (px - bx) * t * 0.5 + rnd(-0.015, 0.015), y = by + (py - by) * t * 0.5 + rnd(-0.015, 0.015); this.add({ x, y, vx: (px - bx) * rnd(0.6, 1.4), vy: (py - by) * rnd(0.6, 1.4), ttl: rnd(0.25, 0.5), size: rnd(0.005, 0.012), col: Math.random() < 0.5 ? COLORS.purple : COLORS.lilac, kind: K.GLOW, tx: px, ty: py, pull: 1.4 }); }
  }
  /** A ball drops into a pulled pocket: the vortex collapses and bursts. */
  implosion(px, py) {
    this.ring({ x: px, y: py, r0: 0.3, r1: 0.02, ttl: 0.35, col: COLORS.purple, w: 0.014 });
    this.ring({ x: px, y: py, r0: 0.02, r1: 0.5, ttl: 0.6, col: COLORS.lilac, w: 0.012, delay: 0.3 });
    this.add({ x: px, y: py, ttl: 0.5, size: 0.4, col: COLORS.purple, kind: K.GLOW, delay: 0.28 });
    this.flash({ col: COLORS.purple, a: 0.14, ttl: 0.35 });
    for (let i = 0; i < 36; i++) { const a = rnd(TAU), sp = rnd(1.2, 4.2); this.add({ x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.4, 0.9), size: 0.004, drag: 2.5, col: i % 2 ? COLORS.lilac : COLORS.purple, kind: K.STREAK, delay: 0.3 }); }
  }

  // ---- Second Chance
  /** Cyan motes streaming off a ball being wound back. */
  rewindSparks(x, y, dt) {
    for (let i = this.count('rw' + ((x * 53) | 0), 70, dt); i > 0; i--) this.add({ x: x + rnd(-0.01, 0.01), y: y + rnd(-0.01, 0.01), vx: rnd(-0.3, 0.3), vy: rnd(-0.3, 0.3), ttl: rnd(0.35, 0.8), size: rnd(0.005, 0.013), drag: 1.5, col: Math.random() < 0.6 ? COLORS.cyan : COLORS.ice, kind: K.GLOW, a: 0.9 });
  }
  /** The moment of activation. */
  timeBurst(x, y) {
    this.flash({ col: COLORS.cyan, a: 0.22, ttl: 0.5 });
    this.add({ x, y, ttl: 0.4, size: 0.45, grow: 0.9, col: COLORS.ice, kind: K.GLOW });
    for (let i = 0; i < 3; i++) this.ring({ x, y, r0: 0.02, r1: 0.5 + i * 0.35, ttl: 0.55 + i * 0.12, col: i % 2 ? COLORS.blue : COLORS.cyan, w: 0.012 - i * 0.002, delay: i * 0.09 });
    for (let i = 0; i < 28; i++) { const a = rnd(TAU), sp = rnd(1.5, 4.5); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.35, 0.8), size: 0.004, drag: 2.6, col: i % 2 ? COLORS.cyan : COLORS.ice, kind: K.STREAK }); }
  }
  /** A ball is back in its place. */
  restored(x, y) {
    this.ring({ x, y, r0: R * 0.8, r1: 0.16, ttl: 0.5, col: COLORS.cyan, w: 0.008 });
    this.add({ x, y, ttl: 0.35, size: 0.1, grow: 0.25, col: COLORS.ice, kind: K.GLOW, a: 0.8 });
    for (let i = 0; i < 9; i++) { const a = rnd(TAU), sp = rnd(0.2, 0.8); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.1, ttl: rnd(0.5, 1), size: rnd(0.005, 0.011), drag: 1.5, col: COLORS.ice, kind: K.GLOW }); }
  }

  // ---- Curve Shot
  /** A lime comet behind the cue ball while it bends: a bright core trail, sparks, and a faint electric flicker. */
  curveTrail(x, y, vx, vy, dt, bending) {
    const sp = Math.hypot(vx, vy) || 1e-6;
    for (let i = this.count('curve', bending ? 160 : 70, dt); i > 0; i--) { const j = rnd(-0.5, 0.5); this.add({ x: x + rnd(-0.006, 0.006), y: y + rnd(-0.006, 0.006), vx: -vx / sp * rnd(0.3, 1.2) + rnd(-0.3, 0.3), vy: -vy / sp * rnd(0.3, 1.2) + rnd(-0.3, 0.3) + j * 0.1, ttl: rnd(0.25, 0.6), size: rnd(0.008, 0.018), drag: 2.2, col: Math.random() < 0.6 ? COLORS.lime : COLORS.limeLight, kind: K.GLOW, a: 0.9 }); }
    for (let i = this.count('curveS', bending ? 60 : 20, dt); i > 0; i--) this.add({ x, y, vx: -vx * rnd(0.05, 0.2) + rnd(-1.4, 1.4), vy: -vy * rnd(0.05, 0.2) + rnd(-1.4, 1.4), ttl: rnd(0.2, 0.45), size: 0.0035, drag: 2, col: COLORS.limeLight, kind: K.STREAK, len: 0.04 });
  }
  /** The moment the bend starts: a lime ring and a flick of sparks. */
  curveKick(x, y) {
    this.ring({ x, y, r0: R * 0.9, r1: 0.22, ttl: 0.45, col: COLORS.lime, w: 0.01, a: 0.8 });
    this.add({ x, y, ttl: 0.25, size: 0.16, col: COLORS.limeLight, a: 0.7, kind: K.GLOW });
  }
  /** Lime motes around the armed cue ball. */
  curveAura(x, y, dt) {
    for (let i = this.count('curveA', 30, dt); i > 0; i--) { const a = rnd(TAU), d = rnd(R * 1.0, R * 1.6); this.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: -Math.sin(a) * 0.35, vy: Math.cos(a) * 0.35, ttl: rnd(0.4, 0.8), size: rnd(0.006, 0.012), col: COLORS.lime, kind: K.GLOW, a: 0.8 }); }
  }

  // ---- Shield
  /** The shield goes up: a teal ring races out, a soft glow settles, motes rise. */
  shieldUp(x, y) {
    this.ring({ x, y, r0: R, r1: 0.3, ttl: 0.6, col: COLORS.teal, w: 0.012, a: 0.9 });
    this.ring({ x, y, r0: R, r1: 0.2, ttl: 0.45, col: COLORS.mint, w: 0.007, delay: 0.06, a: 0.7 });
    this.add({ x, y, ttl: 0.5, size: 0.2, grow: 0.3, col: COLORS.teal, a: 0.7, kind: K.GLOW });
    for (let i = 0; i < 22; i++) { const a = rnd(TAU), sp = rnd(0.3, 1.4); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.5, 1.1), size: rnd(0.006, 0.014), drag: 1.8, col: i % 2 ? COLORS.teal : COLORS.mint, kind: K.GLOW }); }
  }
  /** A pocket tried to take the shielded ball: a hard ring, a flash and a spray of sparks turn it away. */
  shieldHit(x, y) {
    this.ring({ x, y, r0: R, r1: 0.26, ttl: 0.4, col: COLORS.teal, w: 0.014, a: 1 });
    this.add({ x, y, ttl: 0.2, size: 0.3, col: COLORS.mint, a: 0.9, kind: K.GLOW });
    this.flash({ col: COLORS.teal, a: 0.1, ttl: 0.25 });
    for (let i = 0; i < 30; i++) { const a = rnd(TAU), sp = rnd(1.5, 5); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.3, 0.7), size: 0.004, drag: 2.4, col: i % 2 ? COLORS.mint : COLORS.teal, kind: K.STREAK, len: 0.045 }); }
  }

  // ---- Swap
  /** Two balls trade places: a magenta flash and ring at each spot, and glass copies that fly across to the other one. */
  swapBurst(ax, ay, bx, by) {
    for (const [x, y] of [[ax, ay], [bx, by]]) {
      this.ring({ x, y, r0: R, r1: 0.24, ttl: 0.5, col: COLORS.magenta, w: 0.012, a: 0.9 });
      this.ring({ x, y, r0: 0.02, r1: 0.16, ttl: 0.4, col: COLORS.pink, w: 0.007, delay: 0.08, a: 0.7 });
      this.add({ x, y, ttl: 0.35, size: 0.24, grow: 0.4, col: COLORS.magenta, a: 0.8, kind: K.GLOW });
      for (let i = 0; i < 16; i++) { const a = rnd(TAU), sp = rnd(0.4, 2.2); this.add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, ttl: rnd(0.4, 0.9), size: rnd(0.005, 0.012), drag: 1.8, col: i % 2 ? COLORS.pink : COLORS.magenta, kind: K.GLOW }); }
    }
    const T = 0.38;
    for (let k = 0; k < 4; k++) {
      this.add({ x: ax, y: ay, vx: (bx - ax) / T, vy: (by - ay) / T, ttl: T, size: R * 1.05, col: COLORS.magenta, kind: K.GHOST, a: 0.75 - k * 0.15, delay: k * 0.035, pow: 0.6 });
      this.add({ x: bx, y: by, vx: (ax - bx) / T, vy: (ay - by) / T, ttl: T, size: R * 1.05, col: COLORS.magenta, kind: K.GHOST, a: 0.75 - k * 0.15, delay: k * 0.035, pow: 0.6 });
    }
    this.flash({ col: COLORS.magenta, a: 0.1, ttl: 0.3 });
  }
}
