// The 3D scene, wearing the old Scene's interface so the controller, HUD and input code do not
// change. The WebGL world draws the table, balls and cue; the 2D canvas on top (the same one the
// pointer events land on) draws the aim guide, power ring, pocket hints and effects. In the
// overhead gameplay view both use exactly the same pixel mapping, so they line up.

import * as THREE from 'three';
import { Scene } from './scene.js';
import { FX3D } from '../world/fx3d.js';
import { World } from '../world/world.js';
import { planToThree } from '../world/table3d.js';
import { R } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';
import { CUSHION_W, RAIL_TOP } from '../world/dims.js';

export class Scene3D {
  constructor(container) {
    this.world = new World();
    container.appendChild(this.world.canvas);
    this.world.canvas.id = 'world';
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'game';
    container.appendChild(this.canvas);
    this.overlay = new Scene(this.canvas, { overlayOnly: true });
    this.container = container; this.fx = this.overlay.fx; this._shake = null;
    this.fx.gpu = true; this.fx3d = new FX3D(this.world.scene);          // the power particles are drawn on the GPU, in the 3D scene
    this.margin = this.overlay.margin;
    this.view = this.overlay.view;
    this._buttDir = new THREE.Vector3();
    this.zoomWanted = false; this._z = 1; this._zf = { x: TABLE.L / 2, y: TABLE.W / 2 }; this.zoomMax = 2.1;
    this.overlayOn = true;       // only the gameplay view draws guides
    this._last = 0; this._ema = 16; this._frames = 0; this._slow = 0; this._overlayBlank = false;
    this.onQualityChange = null;
  }

  resize() {
    const base = Math.min(window.devicePixelRatio || 1, 2);
    this.overlay.dprCap = Math.min(base, this.world.tier.dpr);      // the 2D layer follows the same pixel budget
    this.overlay.resize();
    this.view = this.overlay.view;
    this.world.setSize(window.innerWidth, window.innerHeight, base);
    this.world.setOverheadFrame(this.view);
  }

  /** Watch real frame times; if they stay slow, step the quality down (never back up). */
  _watchFrameRate() {
    const w = this.world, now = performance.now();
    if (this._last) {
      const dt = now - this._last;
      if (dt < 250 && !document.hidden && !w.state.anim) {
        this._ema = this._ema * 0.9 + dt * 0.1;
        this._frames++;
        if (w.auto && this._frames > 90 && this._ema > 30 && w.quality > 1) {
          if (++this._slow > (this._ema > 50 ? 15 : 40)) {                 // a really slow device steps down faster
            this._slow = 0; this._frames = 0; this._ema = 16;
            w.setQuality(w.quality - 1); this.resize();
            if (this.onQualityChange) this.onQualityChange(w.quality);
          }
        } else this._slow = 0;
      }
    }
    this._last = now;
  }

  /** Shake the whole table view (3D and overlay together): amp in pixels, dur in seconds. A bigger shake replaces a smaller one. */
  shake(amp = 10, dur = 0.5) {
    if (this.calmShake) return;
    const cur = this._shake, now = performance.now();
    if (cur && cur.amp * Math.max(0, 1 - (now - cur.t0) / cur.dur) > amp) return;
    this._shake = { amp, t0: now, dur: dur * 1000 };
  }
  _tickShake() {
    const sh = this._shake; if (!sh) return;
    const k = (performance.now() - sh.t0) / sh.dur;
    if (k >= 1) { this._shake = null; this.container.style.transform = ''; return; }
    const a = sh.amp * (1 - k) * (1 - k);
    this.container.style.transform = `translate(${((Math.random() - 0.5) * 2 * a).toFixed(1)}px, ${((Math.random() - 0.5) * 2 * a).toFixed(1)}px)`;
  }
  /** Cheer in the stands, where there is a crowd. */
  cheer(fraction, dur) { this.world.cheer(fraction, dur); }
  get hasCrowd() { return this.world.hasCrowd; }
  get crowdCheering() { return this.world.crowdCheering; }
  /** Flash the 3D table with a coloured light at plan position (x, y). */
  /** Calm Mode and Reduce Flashing: { lights, crowd, shake, flash } (flash 0..1 scales light pulses and screen washes). */
  setCalm({ lights = false, crowd = false, shake = false, flash = 1 } = {}) {
    this.calmShake = shake;
    if (this.world) this.world.calm = { lights, crowd, flash };
    if (this.fx) this.fx.flashScale = flash;
  }
  light(x, y, color, peak, dur) { this.world.pulseLight(x, y, color, peak, dur); }

  get base() { return this.overlay.base; }
  get zoom() { return this._z; }

  /** Ease the overhead zoom toward the shot: in on the cue ball and the first thing it will hit, out again when the shot is taken. */
  _tickZoom(f, inPlay) {
    if (!inPlay) { if (this._z !== 1) { this._z = 1; this._zf.x = TABLE.L / 2; this._zf.y = TABLE.W / 2; this.overlay.setZoom(1, TABLE.L / 2, TABLE.W / 2); this.world.setOverheadFrame(this.overlay.view); } return; }
    const aiming = inPlay && f.engine && f.engine.cue && !f.engine.cue.pocketed && f.canZoom;
    // how far to zoom: as far as keeps the cue ball and the end of the aim line inside the middle of the screen, clear of the side panels
    let want = 1, ex = 0, ey = 0;
    if (this.zoomWanted && aiming) {
      const c = f.engine.cue, g = f.guide, a = f.aimPose ? f.aimPose.angle : 0;
      ex = g && g.end ? g.end.x : c.x + Math.cos(a) * 0.8; ey = g && g.end ? g.end.y : c.y + Math.sin(a) * 0.8;
      const v = this.overlay.base, sx = Math.abs(ex - c.x) * v.s, sy = Math.abs(ey - c.y) * v.s;
      const fit = Math.min((v.width * 0.6) / Math.max(sx, 1), (v.height * 0.6) / Math.max(sy, 1));
      want = Math.max(1.3, Math.min(this.zoomMax, fit));
    }
    const dt = Math.min(0.05, f.dt || 1 / 60);
    const k = 1 - Math.exp(-dt * 9);
    let z = this._z + (want - this._z) * k;
    if (Math.abs(z - want) < 0.003) z = want;
    let tx = TABLE.L / 2, ty = TABLE.W / 2;
    if (want > 1 && aiming) {
      const c = f.engine.cue;
      tx = c.x + (ex - c.x) * 0.5; ty = c.y + (ey - c.y) * 0.5;
      const v = this.overlay.base, hw = (v.width / 2) / (v.s * want), hh = (v.height / 2) / (v.s * want);     // visible half-extent in metres
      tx = Math.min(Math.max(tx, Math.min(hw * 0.75, TABLE.L / 2)), Math.max(TABLE.L - hw * 0.75, TABLE.L / 2));
      ty = Math.min(Math.max(ty, Math.min(hh * 0.75, TABLE.W / 2)), Math.max(TABLE.W - hh * 0.75, TABLE.W / 2));
    }
    const fk = want > 1 ? k : 1 - Math.exp(-dt * 6);
    const fr = this._zf;
    if (want === 1 && z === 1) { fr.x = TABLE.L / 2; fr.y = TABLE.W / 2; } else { fr.x += (tx - fr.x) * fk; fr.y += (ty - fr.y) * fk; }
    if (z !== this._z || want > 1 || this._z !== 1) {
      const t = (z - 1) / (this.zoomMax - 1);                                       // glide the focus in as the zoom grows
      this._z = z;
      this.overlay.setZoom(z, TABLE.L / 2 + (fr.x - TABLE.L / 2) * Math.min(1, t * 1.6), TABLE.W / 2 + (fr.y - TABLE.W / 2) * Math.min(1, t * 1.6));
      this.world.setOverheadFrame(this.overlay.view);
    }
  }

  toWorld(x, y) { return this.overlay.toWorld(x, y); }
  toClient(x, y) { return this.overlay.toClient(x, y); }

  draw(f) {
    const w = this.world;
    const inPlay = w.state.view === 'gameplay' && !w.state.anim;
    if (inPlay || this._z !== 1) this._tickZoom(f, inPlay);
    if (f.aimPose) w.setAimPose(f.aimPose.x, f.aimPose.y, f.aimPose.angle);
    if (w.state.view === 'aim3d') w.setAimGuide(f.guide3d || null, f.engine, f.spinPath, !!f.hiGuides, f.english || null);
    // table contents mirror the engine
    w.balls.sync(f.engine, { pocketAnims: f.pocketAnims || [], time: f.time || 0, ghost: inPlay ? f.ghostCue : null });
    w.balls.setCueFx(f.cueFx || {}, f.time || 0);
    this._cue(f);
    if (f.water && f.water.pool) { f.water.paint(); w.setWater(f.water.canvas); } else w.setWater(null);
    w.update(f.dt || 1 / 60);
    this._tickShake();
    this.fx3d.sync(inPlay ? this.fx : { active: false }, f.time || 0);
    this._watchFrameRate();
    w.render();
    if (inPlay) { this._overlayBlank = false; this.overlay.draw(f); }
    else if (!this._overlayBlank) { this.overlay.draw({ engine: null, time: f.time }); this._overlayBlank = true; }   // clear once, then leave it
  }

  _cue(f) {
    const w = this.world, c = f.cue, eng = f.engine;
    if (!c || !c.visible || !eng || !eng.cue || eng.cue.pocketed || (w.state.view !== 'gameplay' && w.state.view !== 'aim3d')) { w.cue.group.visible = false; return; }
    const ball = c.at || eng.cue;
    const dx = Math.cos(c.angle), dy = Math.sin(c.angle);
    const sx = dy, sy = -dx;
    const tipDist = R + (c.gap != null ? c.gap : 0.012) + (c.pull || 0);
    const off = (c.offsetX || 0) * R;
    const tx = ball.x - dx * tipDist + sx * off, ty = ball.y - dy * tipDist + sy * off;
    w.cue.group.position.copy(planToThree(tx, ty, R + 0.003));
    // the butt trails behind the aim line and rides a few degrees high, like a real stroke
    // ...and near a rail it rides high enough to pass OVER the wood (a real player raises the butt there), instead of cutting through the rail top
    const ux = -dx, uy = -dy, far = 99;
    const dWood = Math.min(ux > 1e-6 ? (TABLE.L + CUSHION_W - tx) / ux : ux < -1e-6 ? (tx + CUSHION_W) / -ux : far, uy > 1e-6 ? (TABLE.W + CUSHION_W - ty) / uy : uy < -1e-6 ? (ty + CUSHION_W) / -uy : far);
    const view3d = w.state.view === 'aim3d';
    const slope = view3d ? 0.085 : Math.min(0.78, Math.max(0.085, (RAIL_TOP + 0.016 - (R + 0.003)) / Math.max(0.03, dWood)));          // (in the 3D view the camera sits behind the cue: no raising it into the picture)
    this._buttDir.set(-dx, slope, dy).normalize();
    w.cue.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this._buttDir);
    // in the 3D view the cue runs back toward the camera, so it is drawn faint while aiming (it would hide the table) and solid for the stroke
    const a3 = (c.alpha == null ? 1 : c.alpha) * (view3d ? 0.3 + 0.7 * Math.min(1, (c.pull || 0) / 0.08) : 1);
    w.cue.setOpacity(a3);
    w.cue.group.visible = a3 > 0.02;
    w._cueWanted = true;
  }
}
