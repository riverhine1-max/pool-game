// Balls and the cue as 3D meshes, driven by the physics engine.

import * as THREE from 'three';
import { R } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';
import { planToThree } from './table3d.js';

const HALF_L = TABLE.L / 2, HALF_W = TABLE.W / 2;
import { ballTexture, cueTexture, cueGlowTexture, CUE_FINISHES } from './textures.js';

const CUE_LEN = 1.47;

/** Orange cracks on a black field: the cue ball's glow map while Explosion is armed (also used for the Powers On card). */
export function crackTexture() {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256); g.lineCap = 'round'; g.lineJoin = 'round';
    let a = 12345; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    for (let i = 0; i < 26; i++) {                       // thin jagged veins that branch once or twice
      let x = r() * 512, y = r() * 256, ang = r() * 6.28;
      const walk = (x0, y0, a0, len, w, depth) => {
        g.strokeStyle = '#ff8a1c'; g.lineWidth = w; g.shadowColor = '#ff6a00'; g.shadowBlur = 5; g.beginPath(); g.moveTo(x0, y0);
        let cx = x0, cy = y0, ca = a0;
        for (let k = 0; k < len; k++) { ca += (r() - 0.5) * 1.1; cx += Math.cos(ca) * 9; cy += Math.sin(ca) * 9; g.lineTo(cx, cy); if (depth < 2 && r() < 0.12) walk(cx, cy, ca + (r() < 0.5 ? 0.8 : -0.8), len * 0.5, w * 0.7, depth + 1); }
        g.stroke();
      };
      walk(x, y, ang, 9 + (r() * 8) | 0, 1.8, 0);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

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

  _crackTexture() { return crackTexture(); }

  /** Swap every ball's colour map for a colorblind-safe look ('off' | 'patterns' | 'contrast'). */
  setStyle(style) {
    for (let id = 1; id < 16; id++) { const m = this.meshes[id].material; m.map = ballTexture(id, style); m.needsUpdate = true; }
  }

  /**
   * The cue ball is plain white in ordinary play. This layers on the power looks:
   *   fx.armed   'explosion' thin orange cracks glow | 'ghost' a violet shimmer
   *   fx.passing translucent violet while it slips through the chosen ball
   *   fx.flash   0..1 icy blue flash (Second Chance)
   * and eases everything back to white when they end.
   */
  setCueFx(fx = {}, t = 0) {
    const m = this.meshes[0].material, st = this._cueSt || (this._cueSt = { ghost: 0, flash: 0, crack: 0, shimmer: 0 });
    if (!this._crackTex) { this._crackTex = this._crackTexture(); m.emissiveMap = this._crackTex; m.emissive.setRGB(0, 0, 0); m.needsUpdate = true; }
    const ease = (a, b, k) => a + (b - a) * k;
    st.ghost = ease(st.ghost, fx.passing ? 1 : 0, fx.passing ? 0.35 : 0.2);
    st.flash = fx.flash || 0;
    st.crack = ease(st.crack, fx.armed === 'explosion' ? 1 : 0, 0.25);
    st.shimmer = ease(st.shimmer, fx.armed === 'ghost' ? 1 : 0, 0.25);
    const any = st.ghost > 0.01 || st.flash > 0.01 || st.crack > 0.01 || st.shimmer > 0.01;
    if (!any) {
      if (this._cueDirty) { m.transparent = false; m.opacity = 1; m.color.setRGB(1, 1, 1); m.emissive.setRGB(0, 0, 0); m.emissiveIntensity = 1; this._cueDirty = false; }
      return;
    }
    this._cueDirty = true;
    let cr = 1, cg = 1, cb = 1, er = 0, eg = 0, eb = 0, op = 1;
    if (st.crack > 0.01) { const p = st.crack * (0.6 + 0.4 * Math.sin(t * 5.5)); er += p; eg += p; eb += p; m.emissiveIntensity = 1.4; }           // the glow map is orange: white emissive shows it as is
    if (st.shimmer > 0.01) { const p = st.shimmer * (0.12 + 0.12 * Math.sin(t * 6)); cr -= 0.2 * st.shimmer; cg -= 0.04 * st.shimmer; er += 0.1 * p; eg += 0.7 * p; eb += 1.0 * p; }
    if (st.ghost > 0.01) { op = 1 - 0.66 * st.ghost; cr -= 0.42 * st.ghost; cg -= 0.18 * st.ghost; er += 0.12 * st.ghost; eg += 0.5 * st.ghost; eb += 0.7 * st.ghost; m.emissiveIntensity = 1; }      // glass: mostly see-through, lit cool from inside
    if (st.flash > 0.01) { const f = st.flash; cr -= 0.55 * f; cg -= 0.18 * f; er += 0.1 * f; eg += 0.55 * f; eb += 0.75 * f; }
    if (st.crack <= 0.01) m.emissiveIntensity = 1;
    m.transparent = op < 0.999; m.opacity = op;
    m.color.setRGB(Math.max(0, cr), Math.max(0, cg), Math.max(0, cb)); m.emissive.setRGB(Math.min(1, er), Math.min(1, eg), Math.min(1, eb));
  }

  /** Fade every ball together (the match balls melt away as the winning pair arrives in the results shot). a = 1 restores them. */
  setFade(a) {
    if (this._fade === a) return; this._fade = a;
    for (const mesh of this.meshes) { const m = mesh.material; m.transparent = a < 0.999; m.opacity = a; }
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
      let sp = Math.hypot(vx, vy);
      const tx = pk.x - a.x, ty = pk.y - a.y, td = Math.hypot(tx, ty) || 1;
      if (sp < 0.7) { const k = sp > 1e-3 ? 0.7 / sp : 0; vx = sp > 1e-3 ? vx * k : (tx / td) * 0.7; vy = sp > 1e-3 ? vy * k : (ty / td) * 0.7; }
      // a ball that is pocketed hard hits the back of the cup and stays in it: its speed is capped, and it can never end up farther from the
      // pocket's centre than where it dropped in (before this, a 9 m/s ball slid right across the table's edge)
      sp = Math.hypot(vx, vy); if (sp > 1.5) { vx *= 1.5 / sp; vy *= 1.5 / sp; }
      const d0 = Math.hypot(a.x - pk.x, a.y - pk.y);
      let x = a.x, y = a.y;
      const h = 1 / 120;
      for (let u = 0; u < t; u += h) {
        const dt = Math.min(h, t - u);
        const dx = pk.x - x, dy = pk.y - y, d = Math.hypot(dx, dy) || 1;
        const pull = 14;                                    // the cup funnels the ball in
        vx += (dx / d) * pull * dt; vy += (dy / d) * pull * dt;
        const damp = Math.exp((d < 0.045 ? -9 : -4) * dt); vx *= damp; vy *= damp;
        if (d < 0.01) { vx *= 0.2; vy *= 0.2; }             // hits the back of the cup and stops
        x += vx * dt; y += vy * dt;
        const dd = Math.hypot(x - pk.x, y - pk.y);
        if (dd > d0 + 0.004) { const f = (d0 + 0.004) / dd; x = pk.x + (x - pk.x) * f; y = pk.y + (y - pk.y) * f; vx *= 0.3; vy *= 0.3; }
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
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0059, 0.007, 24), tipMat); tip.position.y = -0.0035; tip.castShadow = true; this.tipMat = tipMat;
    const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0063, 0.026, 24), new THREE.MeshPhysicalMaterial({ color: 0xf2ede0, roughness: 0.35, clearcoat: 0.6 })); ferrule.position.y = 0.013;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0152, 0.0152, 0.012, 40), new THREE.MeshStandardMaterial({ color: 0xd2a850, metalness: 1, roughness: 0.22 })); cap.position.y = CUE_LEN + 0.004;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0118, 0.0118, 0.012, 32), new THREE.MeshStandardMaterial({ color: 0xd2a850, metalness: 1, roughness: 0.25 })); collar.position.y = 1.095;
    this.group.add(tip, ferrule, cap, collar);
    this.setFinish(finishId);
  }

  /** The chalked tip's colour (an earned chalk look). */
  setTipColor(hex) { if (!this.tipMat) return; if (hex == null) { this.tipMat.color.setHex(0x6f93b6); this.tipMat.emissiveIntensity = 0; } else { this.tipMat.color.setHex(hex); this.tipMat.emissive.setHex(hex); this.tipMat.emissiveIntensity = 0.12; } }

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
