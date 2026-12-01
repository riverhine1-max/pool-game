// Balls and the cue as 3D meshes, driven by the physics engine.

import * as THREE from 'three';
import { R } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';
import { planToThree } from './table3d.js';

const HALF_L = TABLE.L / 2, HALF_W = TABLE.W / 2;
import { ballTexture, cueTexture, cueGlowTexture, CUE_FINISHES } from './textures.js';

const CUE_LEN = 1.47;

export class Balls3D {
  constructor() {
    this.group = new THREE.Group(); this.group.name = 'balls';
    this.meshes = new Array(16).fill(null);
    const geo = new THREE.SphereGeometry(R, 36, 26);   // ~28 px across in play: this is plenty
    geo.rotateY(Math.PI / 2);                  // number discs at +-X, stripe axis is Y
    for (let id = 0; id < 16; id++) {
      const mat = new THREE.MeshPhysicalMaterial({
        map: ballTexture(id), roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.1, color: 0xffffff,
      });
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true; m.receiveShadow = false; m.visible = false; m.name = 'ball' + id;
      this.meshes[id] = m; this.group.add(m);
    }
    this.ghost = new THREE.Mesh(geo, this.meshes[0].material.clone());
    this.ghost.material.transparent = true; this.ghost.visible = false;
    this.group.add(this.ghost);
  }

  /** Ghost Shot: the cue ball turns translucent violet while it passes through a ball, then quickly returns to white. */
  setCueGhost(on) {
    const m = this.meshes[0].material, k = (this._ghostK = (this._ghostK || 0) + ((on ? 1 : 0) - (this._ghostK || 0)) * (on ? 0.35 : 0.22));
    if (k < 0.01 && !on) { if (m.transparent) { m.transparent = false; m.opacity = 1; m.color.setRGB(1, 1, 1); m.emissive.setRGB(0, 0, 0); } return; }
    m.transparent = true; m.opacity = 1 - 0.5 * k; m.color.setRGB(1 - 0.35 * k, 1 - 0.6 * k, 1); m.emissive.setRGB(0.25 * k, 0.08 * k, 0.5 * k);
  }

  /** Mirror the engine: positions, orientations, pocket drop animations, placement ghost. */
  sync(engine, { pocketAnims = [], time = 0, ghost = null } = {}) {
    const q = this._q || (this._q = new THREE.Quaternion());
    for (const m of this.meshes) m.visible = false;
    if (engine) {
      for (const b of engine.balls) {
        const m = this.meshes[b.id];
        if (b.pocketed) continue;
        m.visible = true;
        m.position.set(b.x - HALF_L, R, HALF_W - b.y);
        q.set(b.qx, b.qz, -b.qy, b.qw);       // physics (x,y,z) -> three (X, Z-up, -Y)
        m.quaternion.copy(q);
        m.scale.setScalar(1);
      }
    }
    for (const a of pocketAnims) {
      const t = time - a.t0;
      if (t >= a.dur) continue;
      const m = this.meshes[a.ball.id], pk = TABLE.pockets[a.pocket];
      // The ball keeps the velocity it had at the lip, is pulled toward the middle of the cup, and
      // drops under gravity once it is over the hole: it rolls in and falls, it is not dragged.
      let vx = a.vx || 0, vy = a.vy || 0;
      const sp = Math.hypot(vx, vy);
      const tx = pk.x - a.x, ty = pk.y - a.y, td = Math.hypot(tx, ty) || 1;
      if (sp < 0.7) { const k = sp > 1e-3 ? 0.7 / sp : 0; vx = sp > 1e-3 ? vx * k : (tx / td) * 0.7; vy = sp > 1e-3 ? vy * k : (ty / td) * 0.7; }
      let x = a.x, y = a.y;
      const h = 1 / 120;
      for (let u = 0; u < t; u += h) {
        const dt = Math.min(h, t - u);
        const dx = pk.x - x, dy = pk.y - y, d = Math.hypot(dx, dy) || 1;
        const pull = 14;                                    // the cup funnels the ball in
        vx += (dx / d) * pull * dt; vy += (dy / d) * pull * dt;
        const damp = Math.exp(-3 * dt); vx *= damp; vy *= damp;
        if (d < 0.01) { vx *= 0.2; vy *= 0.2; }             // hits the back of the cup and stops
        x += vx * dt; y += vy * dt;
      }
      const fall = Math.max(0, t - 0.03);
      const z = R - 0.5 * 9.81 * fall * fall;
      const k = Math.min(1, t / a.dur);
      m.visible = true;
      m.position.copy(planToThree(x, y, z));
      q.set(a.ball.qx, a.ball.qz, -a.ball.qy, a.ball.qw); m.quaternion.copy(q);
      m.scale.setScalar(1 - 0.14 * k);
      m.material.color.setScalar(1 - 0.85 * k * k);         // down into the dark
      (this._dark || (this._dark = new Set())).add(m);
    }
    if (this._dark && this._dark.size) for (const m of this._dark) if (!pocketAnims.some((a) => this.meshes[a.ball.id] === m && time - a.t0 < a.dur)) { m.material.color.setScalar(1); this._dark.delete(m); }
    if (ghost) {
      this.ghost.visible = true;
      this.ghost.position.copy(planToThree(ghost.x, ghost.y, R));
      this.ghost.material.opacity = ghost.valid ? 0.8 : 0.3;
    } else this.ghost.visible = false;
  }
}

// ---------------------------------------------------------------------------- the cue

function cueGeometry() {
  // radius profile along the length: tip -> ferrule -> shaft -> joint -> butt
  const pts = [[0.0, 0.0059], [0.012, 0.0062], [0.06, 0.0064], [1.08, 0.0125], [1.10, 0.0129], [1.36, 0.0153], [CUE_LEN - 0.012, 0.0158], [CUE_LEN, 0.0152]];
  const rings = 120, seg = 40;
  const radiusAt = (l) => { for (let i = 0; i < pts.length - 1; i++) { if (l <= pts[i + 1][0]) { const t = (l - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; } } return pts[pts.length - 1][1]; };
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const v = j / rings, l = v * CUE_LEN, r = radiusAt(l);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a) * r, l, Math.sin(a) * r);
      uv.push(v, i / seg);
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = j * (seg + 1) + i, b = a + seg + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A cue lying along +Y with its tip at the origin; rotate/position the group to use it. */
export class Cue3D {
  constructor(finishId = 'maple') {
    this.group = new THREE.Group(); this.group.name = 'cue';
    this.body = new THREE.Mesh(cueGeometry(), null);
    this.body.castShadow = true; this.body.receiveShadow = true;
    this.group.add(this.body);

    const tipMat = new THREE.MeshStandardMaterial({ color: 0x6f93b6, roughness: 0.95 });
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0059, 0.007, 24), tipMat); tip.position.y = -0.0035; tip.castShadow = true;
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0063, 0.026, 24), new THREE.MeshPhysicalMaterial({ color: 0xf2ede0, roughness: 0.35, clearcoat: 0.6 })); ferrule.position.y = 0.013;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0152, 0.0152, 0.012, 40), new THREE.MeshStandardMaterial({ color: 0xd2a850, metalness: 1, roughness: 0.22 })); cap.position.y = CUE_LEN + 0.004;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0118, 0.0118, 0.012, 32), new THREE.MeshStandardMaterial({ color: 0xd2a850, metalness: 1, roughness: 0.25 })); collar.position.y = 1.095;
    this.group.add(tip, ferrule, cap, collar);
    this.setFinish(finishId);
  }

  /** Fade the whole cue (used as it follows through after a shot). */
  setOpacity(a) {
    this.group.visible = a > 0.02;
    this.group.traverse((o) => { if (o.material) { o.material.transparent = a < 0.999; o.material.opacity = a; } });
  }

  setFinish(id) {
    const f = CUE_FINISHES.find((x) => x.id === id) || CUE_FINISHES[0];
    this.finish = f;
    const glow = cueGlowTexture(f);
    this.body.material = new THREE.MeshPhysicalMaterial({ map: cueTexture(f), roughness: f.special ? f.special.rough : 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, ...(glow ? { emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: f.special.glow } : {}) });
  }
}

export { CUE_LEN };
