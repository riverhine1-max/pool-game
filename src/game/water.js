// "Pool Pool" and "Wavepool".
//
//  Pool Pool  - the table is a shallow pool. Every ball that moves sends ripples across a
//               real 2-D wave simulation, and the water drags on the balls so they glide to a
//               stop much sooner.
//  Wavepool   - a wave machine at the head of the table sends swells down the length of it.
//               The slope of the water pushes moving balls around (it will bend shots), and the
//               machine winds down as the shot goes on so the table can settle for the rules.

import { TABLE } from '../physics/table.js';

const GX = 192, GY = 96;
const DX = TABLE.L / GX;
const C = 1.1;                 // wave speed (m/s)
const STEP = 1 / 180;          // fixed solver step: stable (Courant number ~0.46) whatever the frame time
const MAX_SUB = 6;

export class Water {
  constructor() {
    this.h = new Float32Array(GX * GY);
    this.p = new Float32Array(GX * GY);     // previous step
    this.pool = false; this.wave = false;
    this.machine = 0;                        // wave machine amplitude, decays after each shot
    this.phase = 0;
    this.canvas = document.createElement('canvas');
    this.canvas.width = GX; this.canvas.height = GY;
    this.cx = this.canvas.getContext('2d');
    this.img = this.cx.createImageData(GX, GY);
  }

  configure(pool, wave) {
    this.pool = pool; this.wave = wave;
    if (!pool) { this.h.fill(0); this.p.fill(0); this.machine = 0; }
  }

  /** Drop a disturbance at a table position. */
  splash(x, y, amp = 0.004, radius = 0.05) {
    const gx = x / DX, gy = y / DX, r = Math.ceil(radius / DX) + 1;
    for (let j = Math.max(1, Math.floor(gy) - r); j <= Math.min(GY - 2, Math.floor(gy) + r); j++) {
      for (let i = Math.max(1, Math.floor(gx) - r); i <= Math.min(GX - 2, Math.floor(gx) + r); i++) {
        const d2 = ((i - gx) ** 2 + (j - gy) ** 2) * DX * DX;
        this.h[j * GX + i] += amp * Math.exp(-d2 / (radius * radius * 0.5));
      }
    }
  }

  /** Called when a shot is struck: wake the wave machine. */
  shotStarted() { if (this.wave) this.machine = 1; }

  update(dt, game) {
    if (!this.pool) return;
    const eng = game.engine;
    // balls stir the water
    if (eng && (game.phase === 'rolling' || game.phase === 'resolve')) {
      for (const b of eng.balls) {
        if (b.pocketed) continue;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > 0.04) this.splash(b.x, b.y, 0.00055 * Math.min(sp, 6) * dt * 60, 0.035);
      }
    }
    if (this.wave) this.machine *= Math.exp(-dt / 7);
    const c2 = (C * STEP) ** 2 / (DX * DX);
    const damp = 0.9935;
    this.acc = Math.min((this.acc || 0) + dt, STEP * MAX_SUB);
    let s = 0;
    for (; this.acc >= STEP; this.acc -= STEP, s++) {
      const h = this.h, p = this.p;
      for (let j = 1; j < GY - 1; j++) {
        const row = j * GX;
        for (let i = 1; i < GX - 1; i++) {
          const k = row + i;
          const lap = h[k - 1] + h[k + 1] + h[k - GX] + h[k + GX] - 4 * h[k];
          p[k] = (2 * h[k] - p[k] + c2 * lap) * damp;
        }
      }
      // the wave machine drives the head end; everywhere else reflects
      if (this.wave && this.machine > 0.01) {
        this.phase += STEP * 9.5;
        const a = 0.014 * this.machine * Math.sin(this.phase);
        for (let j = 1; j < GY - 1; j++) p[j * GX + 1] = a;
      }
      for (let j = 0; j < GY; j++) { p[j * GX] = p[j * GX + 1]; p[j * GX + GX - 1] = p[j * GX + GX - 2]; }
      for (let i = 0; i < GX; i++) { p[i] = p[GX + i]; p[(GY - 1) * GX + i] = p[(GY - 2) * GX + i]; }
      this.h = p; this.p = h;
    }
  }

  /** Acceleration the water slope puts on a ball (Wavepool only). */
  force(b, t) {
    if (!this.wave || this.machine < 0.02) return null;
    const gx = Math.max(1, Math.min(GX - 2, Math.round(b.x / DX)));
    const gy = Math.max(1, Math.min(GY - 2, Math.round(b.y / DX)));
    const k = gy * GX + gx, h = this.h;
    const sx = (h[k + 1] - h[k - 1]) / (2 * DX), sy = (h[k + GX] - h[k - GX]) / (2 * DX);
    const K = 3.2;
    const ax = -K * sx, ay = -K * sy;
    const resting = b.vx === 0 && b.vy === 0;
    if (resting && Math.hypot(ax, ay) < 0.16) return null;   // static friction holds resting balls
    return [ax, ay];
  }

  /** Refresh the water texture (used directly by the 3D water plane). */
  paint() {
    const d = this.img.data, h = this.h;
    for (let j = 0; j < GY; j++) {
      for (let i = 0; i < GX; i++) {
        const k = j * GX + i;
        const sx = i > 0 && i < GX - 1 ? h[k + 1] - h[k - 1] : 0;
        const sy = j > 0 && j < GY - 1 ? h[k + GX] - h[k - GX] : 0;
        const light = (-sx * 0.8 - sy * 0.6) * 55;                 // lamp up-left of the viewer
        const caustic = Math.max(0, light);
        const shade = Math.max(0, -light);
        const o = k * 4;
        d[o] = 150 + caustic * 160; d[o + 1] = 215 + caustic * 100; d[o + 2] = 240;
        d[o + 3] = Math.min(255, 34 + caustic * 330 + shade * 40 + Math.abs(h[k]) * 900);
      }
    }
    this.cx.putImageData(this.img, 0, 0);
  }

  /** Paint the water over the cloth (2D fallback renderer). */
  draw(g, v) {
    if (!this.pool) return;
    this.paint();
    g.save();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const x0 = v.X(0), y0 = v.Y(TABLE.W), w = v.X(TABLE.L) - x0, hh = v.Y(0) - y0;
    g.beginPath(); g.rect(x0, y0, w, hh); g.clip();
    // blue-green tint of the water body
    g.fillStyle = 'rgba(30,120,170,0.20)';
    g.fillRect(x0, y0, w, hh);
    g.drawImage(this.canvas, x0, y0, w, hh);
    g.restore();
  }
}
