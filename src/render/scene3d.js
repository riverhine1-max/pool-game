// The 3D scene, wearing the old Scene's interface so the controller, HUD and input code do not
// change. The WebGL world draws the table, balls and cue; the 2D canvas on top (the same one the
// pointer events land on) draws the aim guide, power ring, pocket hints and effects. In the
// overhead gameplay view both use exactly the same pixel mapping, so they line up.

import * as THREE from 'three';
import { Scene } from './scene.js';
import { World } from '../world/world.js';
import { planToThree } from '../world/table3d.js';
import { R } from '../physics/constants.js';

export class Scene3D {
  constructor(container) {
    this.world = new World();
    container.appendChild(this.world.canvas);
    this.world.canvas.id = 'world';
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'game';
    container.appendChild(this.canvas);
    this.overlay = new Scene(this.canvas, { overlayOnly: true });
    this.margin = this.overlay.margin;
    this.view = this.overlay.view;
    this._buttDir = new THREE.Vector3();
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
          if (++this._slow > 40) {
            this._slow = 0; this._frames = 0; this._ema = 16;
            w.setQuality(w.quality - 1); this.resize();
            if (this.onQualityChange) this.onQualityChange(w.quality);
          }
        } else this._slow = 0;
      }
    }
    this._last = now;
  }

  toWorld(x, y) { return this.overlay.toWorld(x, y); }
  toClient(x, y) { return this.overlay.toClient(x, y); }

  draw(f) {
    const w = this.world;
    const inPlay = w.state.view === 'gameplay' && !w.state.anim;
    // table contents mirror the engine
    w.balls.sync(f.engine, { pocketAnims: f.pocketAnims || [], time: f.time || 0, ghost: inPlay ? f.ghostCue : null });
    w.balls.setCueFx(f.cueFx || {}, f.time || 0);
    this._cue(f);
    if (f.water && f.water.pool) { f.water.paint(); w.setWater(f.water.canvas); } else w.setWater(null);
    w.update(f.dt || 1 / 60);
    this._watchFrameRate();
    w.render();
    if (inPlay) { this._overlayBlank = false; this.overlay.draw(f); }
    else if (!this._overlayBlank) { this.overlay.draw({ engine: null, time: f.time }); this._overlayBlank = true; }   // clear once, then leave it
  }

  _cue(f) {
    const w = this.world, c = f.cue, eng = f.engine;
    if (!c || !c.visible || !eng || !eng.cue || eng.cue.pocketed || w.state.view !== 'gameplay') { w.cue.group.visible = false; return; }
    const ball = eng.cue;
    const dx = Math.cos(c.angle), dy = Math.sin(c.angle);
    const sx = dy, sy = -dx;
    const tipDist = R + (c.gap != null ? c.gap : 0.012) + (c.pull || 0);
    const off = (c.offsetX || 0) * R;
    const tx = ball.x - dx * tipDist + sx * off, ty = ball.y - dy * tipDist + sy * off;
    w.cue.group.position.copy(planToThree(tx, ty, R + 0.003));
    // the butt trails behind the aim line and rides a few degrees high, like a real stroke
    this._buttDir.set(-dx, 0.085, dy).normalize();
    w.cue.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this._buttDir);
    w.cue.setOpacity(c.alpha == null ? 1 : c.alpha);
    w.cue.group.visible = (c.alpha == null ? 1 : c.alpha) > 0.02;
    w._cueWanted = true;
  }
}
