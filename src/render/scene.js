// The scene: owns the canvas, the camera (table -> pixels) and draws every frame.

import { TABLE } from '../physics/table.js';
import { flameStar, rewindArrow, pocketSwirl, tendril, tapeBar } from './powerfx.js';
import { FX } from './fx.js';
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
    this.fx = new FX();                 // the power effects' particle system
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
    // the live view is mutable (zoom changes s/ox/oy in place); `base` is the un-zoomed layout the HUD is placed against
    const mk = (o) => { const v = { width, height, dpr, s: o.s, ox: o.ox, oy: o.oy }; v.X = (x) => v.ox + x * v.s; v.Y = (y) => v.oy - y * v.s; v.worldX = (px) => (px - v.ox) / v.s; v.worldY = (py) => (v.oy - py) / v.s; return v; };
    this.base = mk({ s, ox, oy });
    this.view = mk({ s, ox, oy });
    this.zoom = 1;
    this.balls.setRadius(R * s);
    if (this.overlayOnly) return;
    const g = this.bg.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    paintTable(g, this.view);
    paintLamps(g, this.view);
  }

  /** Magnify the table by z (1 = the normal fit) around the table point (fx, fy), keeping that point where the table centre normally sits. */
  setZoom(z, fx, fy) {
    const b = this.base, v = this.view;
    const cxS = b.X(TABLE.L / 2), cyS = b.Y(TABLE.W / 2);
    v.s = b.s * z; v.ox = cxS - fx * v.s; v.oy = cyS + fy * v.s; this.zoom = z;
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

    if (f.guide && f.guideStyle !== 'off') { this._hi = !!f.hiGuides; this._guide(g, v, f.guide, f.guideStyle, f.legalFirst); if (f.spinPath) this._spinLine(g, v, f.spinPath); }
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

    this._dt = f.dt || 1 / 60;
    if (f.effects) for (const e of f.effects) this._effect(g, v, e, f.time || 0);
    this.fx.update(this._dt); this.fx.draw(g, v);
    if (f.charge && eng && eng.cue && !eng.cue.pocketed) this._chargeRing(g, v, eng.cue, f.charge.p);
    if (f.cue && f.cue.visible && eng && eng.cue && !eng.cue.pocketed && !this.overlayOnly) this._cue(g, v, eng.cue, f.cue);
    if (f.overlay) f.overlay(g, v, this.fx, this._dt);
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
    const HW = this._hi ? 2.3 : 1;                       // High-visibility guides: thicker, brighter lines
    // main aim line (starts at the ball's edge)
    const len = Math.hypot(ex - cx, ey - cy);
    const sx = cx + (ex - cx) / (len || 1) * rr * 1.05, sy = cy + (ey - cy) / (len || 1) * rr * 1.05;
    const grad = g.createLinearGradient(sx, sy, ex, ey);
    grad.addColorStop(0, `rgba(255,255,255,${this._hi ? 0.5 : 0.20})`);
    grad.addColorStop(0.2, `rgba(255,255,255,${this._hi ? 1 : 0.72})`);
    grad.addColorStop(1, `rgba(255,255,255,${this._hi ? 1 : 0.88})`);
    g.strokeStyle = grad;
    g.lineWidth = Math.max(1.2, 1.5 * v.dpr) * HW;
    if (len > rr * 1.05) { g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke(); }

    if (gd.type === 'ball') {
      const ok = legalFirst ? legalFirst(gd.ballId) : true;
      const col = ok ? '255,255,255' : '255,110,90';
      // ghost ball
      g.fillStyle = `rgba(${col},0.07)`;
      g.strokeStyle = `rgba(${col},0.9)`;
      g.lineWidth = Math.max(1.2, 1.6 * v.dpr) * HW;
      g.beginPath(); g.arc(ex, ey, rr, 0, Math.PI * 2); g.fill(); g.stroke();
      if (!ok) { // little cross on the ghost = foul warning
        const k = rr * 0.45;
        g.beginPath(); g.moveTo(ex - k, ey - k); g.lineTo(ex + k, ey + k); g.moveTo(ex + k, ey - k); g.lineTo(ex - k, ey + k); g.stroke();
      }
      if (style === 'pro') {
        // where the object ball goes (round rails, to the ball it meets, or into a pocket), the cue ball's line after contact, the contact point and the cut
        if (gd.objPath) this._path(g, v, gd.objPath, '255,225,150', 0.96, 0.5, 2.1 * HW);
        if (gd.cuePath && gd.cueLen > 0.04) this._path(g, v, gd.cuePath, '255,255,255', 0.7, 0.12, 1.3 * HW, true);
        const kx = v.X(gd.ghost.x + gd.objDir.x * R), ky = v.Y(gd.ghost.y + gd.objDir.y * R), ks = rr * 0.42;      // the contact point on the object ball
        g.strokeStyle = 'rgba(255,225,150,0.95)'; g.lineWidth = Math.max(1, 1.3 * v.dpr) * HW;
        g.beginPath(); g.moveTo(kx - ks, ky); g.lineTo(kx + ks, ky); g.moveTo(kx, ky - ks); g.lineTo(kx, ky + ks); g.stroke();
        const deg = Math.acos(Math.max(-1, Math.min(1, gd.cutCos))) * 180 / Math.PI;
        if (deg >= 1) {                                                                                           // the cut angle, off to the side of the ghost ball
          const sg = (gd.dx * gd.objDir.y - gd.dy * gd.objDir.x) > 0 ? -1 : 1, lx = ex + (-gd.dy) * sg * rr * 2.4, ly = ey - gd.dx * sg * rr * 2.4;
          g.font = `600 ${Math.round(11 * v.dpr)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = 3 * v.dpr; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(Math.round(deg) + '°', lx, ly); g.fillStyle = 'rgba(255,240,200,0.95)'; g.fillText(Math.round(deg) + '°', lx, ly);
        }
      }
    } else {
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath(); g.arc(ex, ey, 2.2 * v.dpr, 0, Math.PI * 2); g.fill();
      if (style === 'pro' && gd.railPath) this._path(g, v, gd.railPath, '255,255,255', 0.6, 0.35, 1.4 * HW, false, true);
    }
    g.restore();
  }

  /**
   * A traced path as a polyline that fades along its length, with a dot at each rail bounce and a mark where it ends: a green ring for a pocket,
   * a ring for the ball it meets (a ghost ball when it is the cue ball's own line, `ghost`), nothing for an open end.
   */
  _path(g, v, tr, rgb, a0, a1, w, thin = false, ghost = false) {
    const pts = tr.pts; if (!pts || pts.length < 2) return;
    let total = 0; for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    let run = 0; g.lineCap = 'round'; g.lineWidth = Math.max(1, w * v.dpr);
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y), x0 = v.X(pts[i - 1].x), y0 = v.Y(pts[i - 1].y), x1 = v.X(pts[i].x), y1 = v.Y(pts[i].y);
      const ga = g.createLinearGradient(x0, y0, x1, y1), k0 = run / (total || 1), k1 = (run + d) / (total || 1);
      ga.addColorStop(0, `rgba(${rgb},${(a0 + (a1 - a0) * k0).toFixed(3)})`); ga.addColorStop(1, `rgba(${rgb},${(a0 + (a1 - a0) * k1).toFixed(3)})`);
      g.strokeStyle = ga; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); run += d;
      if (i < pts.length - 1) { g.fillStyle = `rgba(${rgb},0.9)`; g.beginPath(); g.arc(x1, y1, Math.max(1.6, 2.2 * v.dpr), 0, 7); g.fill(); }              // a bounce
    }
    const e = pts[pts.length - 1], ex = v.X(e.x), ey = v.Y(e.y), rr = R * v.s, end = tr.end || {};
    if (end.type === 'pocket') { g.strokeStyle = 'rgba(120,255,150,0.95)'; g.lineWidth = Math.max(1.6, 2.2 * v.dpr); g.beginPath(); g.arc(ex, ey, rr * 1.15, 0, 7); g.stroke(); g.fillStyle = 'rgba(120,255,150,0.25)'; g.fill(); }
    else if (end.type === 'ball') { g.strokeStyle = ghost ? 'rgba(255,255,255,0.9)' : `rgba(${rgb},0.9)`; g.lineWidth = Math.max(1.2, 1.5 * v.dpr); g.beginPath(); g.arc(ex, ey, rr, 0, 7); g.stroke(); }
  }

  /** The cue ball's path after contact with the dialled-in spin: a dotted cyan line with a small arrow. */
  _spinLine(g, v, pts) {
    const W = this._hi ? 2.2 : 1;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(3, 4.4 * v.dpr) * W; g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(v.X(p.x), v.Y(p.y)) : g.moveTo(v.X(p.x), v.Y(p.y)))); g.stroke();
    g.strokeStyle = 'rgba(122,232,255,0.95)'; g.lineWidth = Math.max(1.8, 2.4 * v.dpr) * W; g.setLineDash([7 * v.dpr, 6 * v.dpr]); g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(v.X(p.x), v.Y(p.y)) : g.moveTo(v.X(p.x), v.Y(p.y)))); g.stroke(); g.setLineDash([]);
    const a = pts[pts.length - 2], b = pts[pts.length - 1], ang = Math.atan2(v.Y(b.y) - v.Y(a.y), v.X(b.x) - v.X(a.x)), ah = 9 * v.dpr * W, bx = v.X(b.x), by = v.Y(b.y);
    g.fillStyle = 'rgba(122,232,255,0.95)'; g.beginPath(); g.moveTo(bx + Math.cos(ang) * ah * 0.6, by + Math.sin(ang) * ah * 0.6);
    g.lineTo(bx + Math.cos(ang + 2.5) * ah, by + Math.sin(ang + 2.5) * ah); g.lineTo(bx + Math.cos(ang - 2.5) * ah, by + Math.sin(ang - 2.5) * ah); g.closePath(); g.fill();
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
      // Explosion: the particle show is in fx.js; here, a flame-star that collapses around the blast point
      // (the GPU particles draw the blast; nothing flat on the overlay)
    } else if (e.kind === 'pull') {
      // Pocket Pull: a big vortex over the pocket, and a curved tractor beam from every ball it is drawing in
      const px = v.X(Math.min(TABLE.L, Math.max(0, e.x))), py = v.Y(Math.min(TABLE.W, Math.max(0, e.y))), fade = k < 0.06 ? k / 0.06 : Math.max(0, 1 - (k - 0.65) / 0.35);
      const live = e.live ? e.live() : [], power = Math.min(1.5, 0.6 + live.length * 0.4);
      pocketSwirl(g, px, py, 0.19 * v.s, t * 1 + e.t0, fade, power);
      for (const b of live) {
        const bx = v.X(b.x), by = v.Y(b.y);
        tendril(g, bx, by, px, py, t + b.id, fade, R * v.s * 0.55);
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(220,160,255,${0.9 * fade})`; g.lineWidth = R * v.s * 0.2; g.beginPath(); g.arc(bx, by, R * v.s * 1.18, 0, Math.PI * 2); g.stroke(); g.restore();
      }
    } else if (e.kind === 'rewind') {
      // Second Chance: a clock dial winds backwards over the table, and every ball is dragged back along the path it took
      const p = Math.min(1, k * 1.25), fade = 1 - k * k, W2 = TABLE.W * 0.5;
      const wash = Math.sin(Math.min(1, k * 1.3) * Math.PI);
      g.save(); g.fillStyle = `rgba(70,92,112,${0.3 * wash})`; g.fillRect(0, 0, v.width, v.height);                                              // the cloth drains of colour
      g.fillStyle = `rgba(0,0,0,${0.07 * wash})`; for (let y = Math.floor(this.time * 30) % 6; y < v.height; y += 6 * v.dpr) g.fillRect(0, y, v.width, 2 * v.dpr); g.restore();   // scanlines
      tapeBar(g, v.X(TABLE.L * 0.18), v.X(TABLE.L * 0.82), v.Y(0.09), 18 * v.dpr, p, Math.sin(Math.min(1, k * 1.15) * Math.PI));        // a tape bar runs back, not a clock
      g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
      for (const pr of e.pairs) {
        const path = pr.path;
        if (path && path.length > 1) {                                                       // the real route, wound back from where the ball ended
          const head = Math.max(1, Math.round((1 - p) * (path.length - 1)));
          for (let pass = 0; pass < 2; pass++) {
            g.strokeStyle = pass ? `rgba(200,250,255,${0.85 * fade})` : `rgba(60,200,255,${0.35 * fade})`; g.lineWidth = (pass ? 0.35 : 1.1) * R * v.s;
            g.beginPath(); g.moveTo(v.X(path[path.length - 1].x), v.Y(path[path.length - 1].y));
            for (let i = path.length - 2; i >= head; i--) g.lineTo(v.X(path[i].x), v.Y(path[i].y));
            g.stroke();
          }
        }
        const hx = pr.from.x + (pr.to.x - pr.from.x) * p, hy = pr.from.y + (pr.to.y - pr.from.y) * p;
        for (let i = 1; i <= 4; i++) {                                                       // ghost copies of the ball, spaced back along its way
          const q = Math.max(0, p - i * 0.06), cx = v.X(pr.from.x + (pr.to.x - pr.from.x) * q), cy = v.Y(pr.from.y + (pr.to.y - pr.from.y) * q);
          const aa = 0.22 * (1 - i / 5) * fade, rr = R * v.s * (1 - i * 0.05), sp = 7 * v.dpr;
          g.fillStyle = `rgba(255,80,80,${aa})`; g.beginPath(); g.arc(cx - sp, cy, rr, 0, Math.PI * 2); g.fill();                     // colour split: red ahead, blue behind
          g.fillStyle = `rgba(70,150,255,${aa})`; g.beginPath(); g.arc(cx + sp, cy, rr, 0, Math.PI * 2); g.fill();
        }
        if (this._fxRewind !== e) { this._fxRewind = e; }
        this.fx.rewindSparks(hx, hy, this._dt);
      }
      g.restore();
    } else if (e.kind === 'starburst') {
      // Second Chance, the moment it fires: the blue arrow sweeps round the cue ball
      const cx = v.X(e.x), cy = v.Y(e.y), a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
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
    const at = c.at || cueBall;                                // after the hit the stick stays where it struck
    const tx = at.x - dx * tipDist + sx * off, ty = at.y - dy * tipDist + sy * off;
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
