// The scene: owns the canvas, the camera (table -> pixels) and draws every frame.

import { TABLE } from '../physics/table.js';
import { flameStar, rewindArrow, pocketSwirl } from './powerfx.js';
import { R } from '../physics/constants.js';
import { BallRenderer } from './ballSprite.js';
import { paintTable, paintLamps } from './tableArt.js';
import { BORDER } from '../world/dims.js';

const CUE_LEN = 1.45;

export class Scene {
  constructor(canvas, { overlayOnly = false } = {}) {
    this.overlayOnly = overlayOnly;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.balls = new BallRenderer();
    this.bg = document.createElement('canvas');
    this.view = null;
    this.margin = { top: 92, bottom: 30, left: 20, right: 20 };
    this.resize();
  }

  /** Recompute the camera and repaint the static art. Call on window resize. */
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap || 2);
    const cssW = window.innerWidth, cssH = window.innerHeight;
    const width = Math.round(cssW * dpr), height = Math.round(cssH * dpr);
    this.canvas.width = width; this.canvas.height = height;
    this.canvas.style.width = cssW + 'px'; this.canvas.style.height = cssH + 'px';
    this.bg.width = width; this.bg.height = height;

    const mg = this.margin;
    const availW = cssW - mg.left - mg.right, availH = cssH - mg.top - mg.bottom;
    const totalW = TABLE.L + 2 * BORDER, totalH = TABLE.W + 2 * BORDER;
    const s = Math.min(availW / totalW, availH / totalH) * dpr;
    const ox = (mg.left * dpr) + (availW * dpr - totalW * s) / 2 + BORDER * s;
    const oy = (mg.top * dpr) + (availH * dpr - totalH * s) / 2 + (BORDER + TABLE.W) * s;
    this.view = {
      width, height, dpr, s,
      X: (x) => ox + x * s,
      Y: (y) => oy - y * s,
      worldX: (px) => (px - ox) / s,
      worldY: (py) => (oy - py) / s,
    };
    this.balls.setRadius(R * s);
    if (this.overlayOnly) return;
    const g = this.bg.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    paintTable(g, this.view);
    paintLamps(g, this.view);
  }

  /** Client (CSS) pixel -> table metres. */
  toWorld(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const px = (clientX - r.left) * (this.canvas.width / r.width);
    const py = (clientY - r.top) * (this.canvas.height / r.height);
    return { x: this.view.worldX(px), y: this.view.worldY(py) };
  }

  /** Table metres -> client (CSS) pixel. */
  toClient(x, y) {
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (this.view.X(x) / this.canvas.width) * r.width, y: r.top + (this.view.Y(y) / this.canvas.height) * r.height };
  }

  /**
   * Draw one frame.
   * f = { engine, cue, guide, ghostCue, placement, calledPocket, pocketAnims, effects, overlay, time }
   */
  draw(f) {
    const g = this.ctx, v = this.view;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    if (this.overlayOnly) g.clearRect(0, 0, v.width, v.height); else g.drawImage(this.bg, 0, 0);

    if (f.overlayUnder && !this.overlayOnly) f.overlayUnder(g, v);
    if (f.placement && f.placement.kitchen) this._kitchen(g, v);

    const rr = R * v.s;
    const eng = f.engine;

    // shadows first so every ball sits on top of every shadow
    if (eng && !this.overlayOnly) {
      for (const b of eng.balls) {
        if (b.pocketed) continue;
        this._shadow(g, v.X(b.x), v.Y(b.y), rr, 1);
      }
    }
    if (f.ghostCue && !this.overlayOnly) this._shadow(g, v.X(f.ghostCue.x), v.Y(f.ghostCue.y), rr, 0.6);

    if (f.guide && f.guideStyle !== 'off') this._guide(g, v, f.guide, f.guideStyle, f.legalFirst);
    if (f.calledPocket != null) this._calledPocket(g, v, TABLE.pockets[f.calledPocket], f.time || 0);
    if (f.pocketHints) for (const i of f.pocketHints) this._pocketHint(g, v, TABLE.pockets[i], f.time || 0, i === f.calledPocket);

    if (eng && !this.overlayOnly) {
      // draw in id order so overlaps are stable
      for (const b of eng.balls) {
        if (b.pocketed) continue;
        this.balls.draw(g, b, v.X(b.x), v.Y(b.y));
      }
    }
    if (f.ghostCue && eng) {
      if (!this.overlayOnly) {
        g.globalAlpha = f.ghostCue.valid ? 0.85 : 0.35;
        this.balls.draw(g, eng.cue || { id: 0, qw: 1, qx: 0, qy: 0, qz: 0 }, v.X(f.ghostCue.x), v.Y(f.ghostCue.y));
        g.globalAlpha = 1;
      }
      if (!f.ghostCue.valid) {
        g.strokeStyle = 'rgba(255,90,70,0.9)'; g.lineWidth = 2 * v.dpr;
        g.beginPath(); g.arc(v.X(f.ghostCue.x), v.Y(f.ghostCue.y), rr * 1.05, 0, Math.PI * 2); g.stroke();
      }
    }

    // pocket drop animations
    if (f.pocketAnims && !this.overlayOnly) for (const a of f.pocketAnims) this._pocketAnim(g, v, a, f.time || 0);

    if (f.effects) for (const e of f.effects) this._effect(g, v, e, f.time || 0);
    if (f.charge && eng && eng.cue && !eng.cue.pocketed) this._chargeRing(g, v, eng.cue, f.charge.p);
    if (f.cue && f.cue.visible && eng && eng.cue && !eng.cue.pocketed && !this.overlayOnly) this._cue(g, v, eng.cue, f.cue);
    if (f.overlay) f.overlay(g, v);
  }

  // -- pieces --------------------------------------------------------------------------------

  _shadow(g, v, x, y, rr, k) { /* signature shim; real impl below */ }

  _kitchen(g, v) {
    const x = v.X(TABLE.headStringX);
    g.save();
    g.beginPath(); g.rect(v.X(0), v.Y(TABLE.W), x - v.X(0), v.Y(0) - v.Y(TABLE.W)); g.clip();
    g.fillStyle = 'rgba(255,230,160,0.06)';
    g.fillRect(v.X(0), v.Y(TABLE.W), x - v.X(0), v.Y(0) - v.Y(TABLE.W));
    g.restore();
    g.strokeStyle = 'rgba(255,230,160,0.35)';
    g.setLineDash([6 * v.dpr, 6 * v.dpr]);
    g.lineWidth = 1.5 * v.dpr;
    g.beginPath(); g.moveTo(x, v.Y(0)); g.lineTo(x, v.Y(TABLE.W)); g.stroke();
    g.setLineDash([]);
  }

  _guide(g, v, gd, style, legalFirst) {
    const cx = v.X(gd.cue.x), cy = v.Y(gd.cue.y);
    const ex = v.X(gd.end.x), ey = v.Y(gd.end.y);
    const rr = R * v.s;
    g.save();
    g.lineCap = 'round';
    // main aim line (starts at the ball's edge)
    const len = Math.hypot(ex - cx, ey - cy);
    const sx = cx + (ex - cx) / (len || 1) * rr * 1.05, sy = cy + (ey - cy) / (len || 1) * rr * 1.05;
    const grad = g.createLinearGradient(sx, sy, ex, ey);
    grad.addColorStop(0, 'rgba(255,255,255,0.20)');
    grad.addColorStop(0.2, 'rgba(255,255,255,0.72)');
    grad.addColorStop(1, 'rgba(255,255,255,0.88)');
    g.strokeStyle = grad;
    g.lineWidth = Math.max(1.2, 1.5 * v.dpr);
    if (len > rr * 1.05) { g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke(); }

    if (gd.type === 'ball') {
      const ok = legalFirst ? legalFirst(gd.ballId) : true;
      const col = ok ? '255,255,255' : '255,110,90';
      // ghost ball
      g.fillStyle = `rgba(${col},0.07)`;
      g.strokeStyle = `rgba(${col},0.9)`;
      g.lineWidth = Math.max(1.2, 1.6 * v.dpr);
      g.beginPath(); g.arc(ex, ey, rr, 0, Math.PI * 2); g.fill(); g.stroke();
      if (!ok) { // little cross on the ghost = foul warning
        const k = rr * 0.45;
        g.beginPath(); g.moveTo(ex - k, ey - k); g.lineTo(ex + k, ey + k); g.moveTo(ex + k, ey - k); g.lineTo(ex - k, ey + k); g.stroke();
      }
      if (style === 'pro') {
        // object-ball direction (solid, tapering) and cue-ball tangent (thinner)
        const olen = 0.34 * v.s * (0.55 + 0.45 * Math.max(0, gd.cutCos));
        const ox = v.X(gd.objDir ? gd.ghost.x + gd.objDir.x * 2 * R : 0), oy = v.Y(gd.ghost.y + gd.objDir.y * 2 * R);
        const dx = gd.objDir.x, dy = -gd.objDir.y;
        const og = g.createLinearGradient(ox, oy, ox + dx * olen, oy + dy * olen);
        og.addColorStop(0, 'rgba(255,225,150,0.95)'); og.addColorStop(1, 'rgba(255,225,150,0)');
        g.strokeStyle = og; g.lineWidth = Math.max(1.4, 2 * v.dpr);
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(ox + dx * olen, oy + dy * olen); g.stroke();
        if (gd.cueLen > 0.04) {
          const clen = 0.24 * v.s * Math.min(1, gd.cueLen * 1.3);
          const ccx = gd.cueDir.x, ccy = -gd.cueDir.y;
          const cg = g.createLinearGradient(ex, ey, ex + ccx * clen, ey + ccy * clen);
          cg.addColorStop(0, 'rgba(255,255,255,0.7)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
          g.strokeStyle = cg; g.lineWidth = Math.max(1, 1.2 * v.dpr);
          g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + ccx * clen, ey + ccy * clen); g.stroke();
        }
      }
    } else {
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath(); g.arc(ex, ey, 2.2 * v.dpr, 0, Math.PI * 2); g.fill();
      if (style === 'pro' && gd.bounce) {
        const blen = 0.3 * v.s;
        const bx = gd.bounce.x, by = -gd.bounce.y;
        const bg = g.createLinearGradient(ex, ey, ex + bx * blen, ey + by * blen);
        bg.addColorStop(0, 'rgba(255,255,255,0.45)'); bg.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = bg; g.lineWidth = Math.max(1, 1.2 * v.dpr);
        g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex + bx * blen, ey + by * blen); g.stroke();
      }
    }
    g.restore();
  }

  _calledPocket(g, v, p, t) {
    const x = v.X(p.x), y = v.Y(p.y), r = (p.r + 0.012) * v.s;
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    g.save();
    g.strokeStyle = `rgba(255,214,120,${0.7 + 0.3 * pulse})`;
    g.lineWidth = 3 * v.dpr;
    g.shadowColor = 'rgba(255,200,90,0.9)'; g.shadowBlur = (10 + 10 * pulse) * v.dpr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  _pocketHint(g, v, p, t, selected) {
    if (selected) return;
    const x = v.X(p.x), y = v.Y(p.y), r = (p.r + 0.012) * v.s;
    g.save();
    g.strokeStyle = 'rgba(255,214,120,0.35)';
    g.setLineDash([5 * v.dpr, 5 * v.dpr]);
    g.lineWidth = 1.5 * v.dpr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.restore();
  }

  _pocketAnim(g, v, a, t) {
    const k = Math.min(1, (t - a.t0) / a.dur);
    if (k >= 1) return;
    const ease = k * k;
    const p = TABLE.pockets[a.pocket];
    const x = a.x + (p.x - a.x) * ease, y = a.y + (p.y - a.y) * ease;
    const sc = 1 - 0.45 * ease;
    g.save();
    this.balls.draw(g, a.ball, v.X(x), v.Y(y), sc, 1 - 0.85 * ease);
    g.restore();
  }

  _effect(g, v, e, t) {
    const k = (t - e.t0) / e.dur;
    if (k < 0 || k > 1) return;
    if (e.kind === 'spark') {
      g.save();
      g.globalCompositeOperation = 'lighter';
      const r = (R * (0.7 + 1.4 * k) * e.strength) * v.s;
      const gr = g.createRadialGradient(v.X(e.x), v.Y(e.y), 0, v.X(e.x), v.Y(e.y), r);
      gr.addColorStop(0, `rgba(255,248,225,${0.5 * (1 - k) * e.strength})`);
      gr.addColorStop(1, 'rgba(255,248,225,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(v.X(e.x), v.Y(e.y), r, 0, Math.PI * 2); g.fill();
      g.restore();
    } else if (e.kind === 'blast') {
      // Explosion: a compact white-hot burst, sparks, a little smoke and an orange ring
      const cx = v.X(e.x), cy = v.Y(e.y), rr = e.radius * v.s * (0.15 + 0.85 * Math.min(1, k * 1.7));
      g.save();
      for (let i = 0; i < 6; i++) {                                    // smoke: soft grey puffs that drift out and fade
        const a = i * 1.047 + 0.4, d = rr * (0.25 + 0.55 * k) * (0.6 + 0.4 * ((i * 5) % 3) / 2), pr = R * v.s * (1.1 + 1.6 * k);
        const gr = g.createRadialGradient(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0, cx + Math.cos(a) * d, cy + Math.sin(a) * d, pr);
        gr.addColorStop(0, `rgba(120,112,105,${0.28 * (1 - k)})`); gr.addColorStop(1, 'rgba(120,112,105,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, pr, 0, Math.PI * 2); g.fill();
      }
      flameStar(g, cx, cy, R * v.s * 1.3, t * 3, Math.max(0, 1 - k * 1.6), 0);
      g.globalCompositeOperation = 'lighter';
      const core = g.createRadialGradient(cx, cy, 0, cx, cy, R * v.s * 2.6);
      core.addColorStop(0, `rgba(255,255,245,${Math.min(1, 1.3 * (1 - k * 1.4))})`); core.addColorStop(0.4, `rgba(255,214,140,${0.7 * (1 - k)})`); core.addColorStop(1, 'rgba(255,120,20,0)');
      g.fillStyle = core; g.beginPath(); g.arc(cx, cy, R * v.s * 2.6, 0, Math.PI * 2); g.fill();
      g.strokeStyle = `rgba(255,150,50,${0.9 * (1 - k)})`; g.lineWidth = (3.5 - 2.2 * k) * v.dpr; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.stroke();
      for (let i = 0; i < 18; i++) {                                    // sparks
        const a = (i / 18) * 6.283 + 0.2 * Math.sin(i * 3.1), r0 = rr * (0.35 + 0.4 * k), r1 = rr * (0.7 + 0.5 * ((i * 7) % 4) / 3) * (0.6 + 0.6 * k);
        g.strokeStyle = `rgba(255,${190 + (i * 13) % 60},90,${0.85 * (1 - k)})`; g.lineWidth = 1.4 * v.dpr;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
      }
      g.restore();
    } else if (e.kind === 'ember') {
      // Explosion on release: a comet of orange sparks streaming behind the cue ball
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (let i = 1; i < e.pts.length; i++) {
        const a = e.pts[i - 1], p = e.pts[i], age = (t - p.t) / 0.5; if (age < 0 || age > 1) continue;
        g.strokeStyle = `rgba(255,${130 + 90 * (1 - age)},50,${0.55 * (1 - age)})`; g.lineWidth = R * v.s * (0.9 - 0.7 * age);
        g.beginPath(); g.moveTo(v.X(a.x), v.Y(a.y)); g.lineTo(v.X(p.x), v.Y(p.y)); g.stroke();
        if (i % 2 === 0) { g.fillStyle = `rgba(255,${190 + (i * 13) % 60},90,${0.8 * (1 - age)})`; g.beginPath(); g.arc(v.X(p.x) + ((i * 13) % 9 - 4) * v.dpr, v.Y(p.y) + ((i * 7) % 9 - 4) * v.dpr, Math.max(0.8, 1.6 * v.dpr * (1 - age)), 0, Math.PI * 2); g.fill(); }
      }
      g.restore();
    } else if (e.kind === 'afterimage') {
      // Ghost Shot: a blurred violet streak where the cue ball passed through, fading quickly
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (let i = 1; i < e.pts.length; i++) {
        const a = e.pts[i - 1], b = e.pts[i], age = (t - b.t) / 0.7; if (age < 0 || age > 1) continue;
        g.strokeStyle = `rgba(170,120,255,${0.42 * (1 - age)})`; g.lineWidth = R * v.s * (1.7 - 0.7 * age);
        g.beginPath(); g.moveTo(v.X(a.x), v.Y(a.y)); g.lineTo(v.X(b.x), v.Y(b.y)); g.stroke();
      }
      g.restore();
    } else if (e.kind === 'pull') {
      // Pocket Pull: tight purple orbital rings at the pocket and a short curved trail behind the bent ball
      const cx = v.X(Math.min(TABLE.L, Math.max(0, e.x))), cy = v.Y(Math.min(TABLE.W, Math.max(0, e.y))), fade = k < 0.1 ? k * 10 : Math.max(0, 1 - (k - 0.55) / 0.45);
      g.save(); g.globalCompositeOperation = 'lighter';
      pocketSwirl(g, cx, cy, 0.17 * v.s, t * 1 + e.t0, fade);
      if (e.live) for (const b of e.live()) {                                   // every ball being drawn in gets a purple streak toward the pocket
        const bx = v.X(b.x), by = v.Y(b.y), dxp = cx - bx, dyp = cy - by, dl = Math.hypot(dxp, dyp) || 1, len = Math.min(dl, R * v.s * 3.2);
        const gr = g.createLinearGradient(bx, by, bx + dxp / dl * len, by + dyp / dl * len); gr.addColorStop(0, `rgba(215,150,255,${0.95 * fade})`); gr.addColorStop(1, 'rgba(180,90,255,0)');
        g.strokeStyle = gr; g.lineWidth = R * v.s * 0.9; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + dxp / dl * len, by + dyp / dl * len); g.stroke();
      }
      g.setLineDash([]);
      if (e.pts && e.pts.length > 1) { g.lineCap = 'round'; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], q = i / e.pts.length; g.strokeStyle = `rgba(190,120,255,${0.65 * q * fade})`; g.lineWidth = (1 + 4 * q) * v.dpr; g.beginPath(); g.moveTo(v.X(a.x), v.Y(a.y)); g.lineTo(v.X(b.x), v.Y(b.y)); g.stroke(); } }
      g.restore();
    } else if (e.kind === 'ghostpass') {
      const cx = v.X(e.x), cy = v.Y(e.y);
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(190,140,255,${0.8 * (1 - k)})`; g.lineWidth = 2 * v.dpr;
      g.beginPath(); g.arc(cx, cy, R * v.s * (1 + 2 * k), 0, Math.PI * 2); g.stroke(); g.restore();
    } else if (e.kind === 'rewind') {
      // Second Chance: each ball leaves a cyan trail and a few fading copies as it is wound back to where it was
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      const p = Math.min(1, k * 1.25), fade = 1 - k;
      for (const pr of e.pairs) {
        const hx = pr.from.x + (pr.to.x - pr.from.x) * p, hy = pr.from.y + (pr.to.y - pr.from.y) * p;
        const grd = g.createLinearGradient(v.X(pr.from.x), v.Y(pr.from.y), v.X(hx), v.Y(hy));
        grd.addColorStop(0, 'rgba(40,220,255,0)'); grd.addColorStop(1, `rgba(120,240,255,${0.55 * fade})`);
        g.strokeStyle = grd; g.lineWidth = R * v.s * 1.1; g.beginPath(); g.moveTo(v.X(pr.from.x), v.Y(pr.from.y)); g.lineTo(v.X(hx), v.Y(hy)); g.stroke();
        for (let i = 1; i <= 4; i++) {                                          // the copies, closer together near the ball
          const q = Math.max(0, p - i * 0.07), cx = v.X(pr.from.x + (pr.to.x - pr.from.x) * q), cy = v.Y(pr.from.y + (pr.to.y - pr.from.y) * q);
          g.fillStyle = `rgba(110,225,255,${0.2 * (1 - i / 5) * fade})`; g.beginPath(); g.arc(cx, cy, R * v.s * (1 - i * 0.05), 0, Math.PI * 2); g.fill();
        }
      }
      g.restore();
    } else if (e.kind === 'starburst') {
      // Second Chance, the moment it fires: the blue arrow sweeps round the cue ball
      const cx = v.X(e.x), cy = v.Y(e.y), a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R * v.s * 4); gr.addColorStop(0, `rgba(190,245,255,${0.55 * a})`); gr.addColorStop(1, 'rgba(40,160,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * v.s * 4, 0, Math.PI * 2); g.fill(); g.restore();
      rewindArrow(g, cx, cy, R * v.s, k, Math.max(0, a));
    } else if (e.kind === 'chalk') {
      g.save();
      for (const p of e.parts) {
        const px = e.x + p.vx * k * 0.3, py = e.y + p.vy * k * 0.3;
        g.fillStyle = `rgba(150,190,225,${0.5 * (1 - k)})`;
        g.beginPath(); g.arc(v.X(px), v.Y(py), p.r * v.dpr * (0.6 + k), 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
  }

  _cue(g, v, cueBall, c) {
    // tip sits `gap` behind the ball surface; pull draws it back. offsetX moves the tip sideways.
    const dx = Math.cos(c.angle), dy = Math.sin(c.angle);
    const sx = dy, sy = -dx;                                  // "right" of the aim direction
    const off = (c.offsetX || 0) * R;
    const tipDist = R + (c.gap != null ? c.gap : 0.012) + (c.pull || 0);
    const tx = cueBall.x - dx * tipDist + sx * off, ty = cueBall.y - dy * tipDist + sy * off;
    const px = v.X(tx), py = v.Y(ty);
    const ang = Math.atan2(-dy, dx);                          // screen angle of the aim direction
    const s = v.s * 1.28;                                     // a touch oversized so it reads at table scale
    g.save();
    g.globalAlpha = c.alpha == null ? 1 : c.alpha;
    g.translate(px, py);
    g.rotate(ang);
    // cast shadow on the cloth
    g.save();
    g.translate(s * 0.010, s * 0.020);
    g.fillStyle = 'rgba(0,0,0,0.30)';
    g.filter = `blur(${Math.max(1, s * 0.006)}px)`;
    this._cuePath(g, s, -CUE_LEN, 0.0125, 0.0305); g.fill();
    g.restore();

    const L = CUE_LEN;
    const seg = (x0, x1, w0, w1, fill) => {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-x0 * s, -w0 * s / 2); g.lineTo(-x1 * s, -w1 * s / 2);
      g.lineTo(-x1 * s, w1 * s / 2); g.lineTo(-x0 * s, w0 * s / 2);
      g.closePath(); g.fill();
    };
    const wShaft = (x) => 0.0118 + (0.0205 - 0.0118) * (x / 0.80);
    const grad = (x0, x1, w0, w1, stops) => {
      const wmid = Math.max(w0, w1) * s / 2;
      const gr = g.createLinearGradient(0, -wmid, 0, wmid);
      for (const [o, col] of stops) gr.addColorStop(o, col);
      return gr;
    };
    const maple = grad(0, 0, 0.02, 0.02, [[0, '#f3dba8'], [0.35, '#e5bf7d'], [0.5, '#f7e6bd'], [0.75, '#cf9f5c'], [1, '#a77638']]);
    const ebony = grad(0, 0, 0.03, 0.03, [[0, '#4d3a30'], [0.3, '#241811'], [0.5, '#3b2a20'], [1, '#0d0806']]);
    seg(0, 0.007, 0.0115, 0.0115, '#7ea3c4');                  // chalked tip
    seg(0.007, 0.0045 + 0.03, 0.0118, 0.0120, '#f4efe4');      // ferrule
    seg(0.034, 0.80, wShaft(0.034), wShaft(0.80), maple);      // maple shaft
    seg(0.80, 0.815, 0.0205, 0.0215, '#d9b15c');               // joint collar
    seg(0.815, 1.32, 0.0225, 0.0305, ebony);                   // ebony butt
    seg(1.0, 1.016, 0.0265, 0.0268, '#d9b15c');                // brass ring
    seg(1.32, 1.34, 0.0305, 0.0305, '#d9b15c');
    seg(1.34, L, 0.0305, 0.0298, '#1b120d');                   // rubber bumper
    // diamond inlay
    g.fillStyle = '#efe6cf';
    for (const x of [0.92, 1.1]) {
      g.beginPath(); g.moveTo(-(x - 0.025) * s, 0); g.lineTo(-x * s, -0.0045 * s); g.lineTo(-(x + 0.025) * s, 0); g.lineTo(-x * s, 0.0045 * s); g.closePath(); g.fill();
    }
    // varnish highlight along the top of the stick
    const hl = g.createLinearGradient(0, -0.012 * s, 0, 0.012 * s);
    hl.addColorStop(0, 'rgba(255,255,255,0.28)'); hl.addColorStop(0.35, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = hl;
    g.beginPath(); g.moveTo(-0.034 * s, -0.006 * s); g.lineTo(-L * s, -0.0149 * s); g.lineTo(-L * s, 0.0149 * s); g.lineTo(-0.034 * s, 0.006 * s); g.closePath(); g.fill();
    g.restore();
  }

  /** A ring around the cue ball that fills as power builds: green -> amber -> red. */
  _chargeRing(g, v, cueBall, p) {
    if (p <= 0.005) return;
    const cx = v.X(cueBall.x), cy = v.Y(cueBall.y), r = R * v.s * 2.5;
    const col = p < 0.5 ? `rgb(${Math.round(80 + 250 * p)},210,120)` : `rgb(240,${Math.round(210 - 300 * (p - 0.5))},80)`;
    g.save();
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 5 * v.dpr;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = col; g.lineWidth = 3.2 * v.dpr;
    g.shadowColor = col; g.shadowBlur = 8 * v.dpr;
    g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); g.stroke();
    g.shadowBlur = 0;
    g.fillStyle = '#fff'; g.font = `600 ${Math.round(13 * v.dpr)}px Oswald, Arial Narrow, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(Math.round(p * 100), cx, cy - r - 11 * v.dpr);
    g.restore();
  }

  _cuePath(g, s, len, w0, w1) {
    g.beginPath();
    g.moveTo(0, -w0 * s / 2); g.lineTo(len * s, -w1 * s / 2); g.lineTo(len * s, w1 * s / 2); g.lineTo(0, w0 * s / 2); g.closePath();
  }
}

// ball contact shadow (kept out of the class body for clarity)
Scene.prototype._shadow = function shadow(g, x, y, rr, k) {
  const ox = rr * 0.20, oy = rr * 0.28;
  const gr = g.createRadialGradient(x + ox, y + oy, rr * 0.2, x + ox, y + oy, rr * 1.35);
  gr.addColorStop(0, `rgba(0,0,0,${0.55 * k})`);
  gr.addColorStop(0.55, `rgba(0,0,0,${0.28 * k})`);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.beginPath(); g.arc(x + ox, y + oy, rr * 1.35, 0, Math.PI * 2); g.fill();
};
