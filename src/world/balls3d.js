// Balls and the cue as 3D meshes, driven by the physics engine.

import * as THREE from 'three';
import { R } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';
import { planToThree } from './table3d.js';

const HALF_L = TABLE.L / 2, HALF_W = TABLE.W / 2;
import { ballTexture, cueTexture, CUE_FINISHES } from './textures.js';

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
      const k = Math.min(1, (time - a.t0) / a.dur);
      if (k >= 1) continue;
      const m = this.meshes[a.ball.id];
      const ease = k * k, p = TABLE.pockets[a.pocket];
      m.visible = true;
      m.position.copy(planToThree(a.x + (p.x - a.x) * ease, a.y + (p.y - a.y) * ease, R - ease * 0.11));
      q.set(a.ball.qx, a.ball.qz, -a.ball.qy, a.ball.qw); m.quaternion.copy(q);
    }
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
    this.body.material = new THREE.MeshPhysicalMaterial({ map: cueTexture(f), roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });
  }
}

export { CUE_LEN };
