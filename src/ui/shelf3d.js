// The chapter shelf's five trophies as real 3D objects: a lit, reflective 8-ball and 9-ball, a gold cup on a wooden base, and the two Hard
// balls inside gilt laurel wreaths, each standing on a brass plinth. One transparent WebGL canvas sits over the shelf; every item is placed
// over its DOM slot (so layout, clicks and labels stay ordinary HTML) and turns slowly, lifting when picked or hovered.
import * as THREE from 'three';
import { buildEnvironment } from '../world/world.js';
import { ballTexture } from '../world/textures.js';

const MODES = ['eight', 'nine', 'challenge', 'eightHard', 'nineHard'];

export class Shelf3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0); this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene(); this.scene.environment = buildEnvironment(this.renderer); this.scene.environmentIntensity = 1.6;
    this.cam = new THREE.OrthographicCamera(0, 100, 100, 0, -4000, 4000);
    const key = new THREE.DirectionalLight(0xffe2b8, 3.6); key.position.set(-1.2, 2.2, 2.4); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffc880, 1.1); rim.position.set(2, 1, -1.5); this.scene.add(rim);
    this.scene.add(new THREE.HemisphereLight(0xffeedd, 0x2a1608, 0.55));
    const gold = (c = 0xdcab3c, r = 0.26) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: r, envMapIntensity: 2.2, emissive: 0x6a4608, emissiveIntensity: 0.9 });
    this.brass = gold(); this.goldM = gold(0xe8b94a, 0.22); this.leafM = gold(0xd4a237, 0.3);
    this.wood = new THREE.MeshPhysicalMaterial({ color: 0x5a3416, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.3 });
    this.halo = this._haloTexture();
    this.items = {}; this.w = 0; this.h = 0; this.t = 0;
    const built = { eight: () => this._ball(8), nine: () => this._ball(9), challenge: () => this._trophy(), eightHard: () => this._wreath(8), nineHard: () => this._wreath(9) };
    for (const m of MODES) this.items[m] = this._wrap(built[m](), m);
  }

  // ---- parts
  _haloTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,214,130,.9)'); r.addColorStop(0.45, 'rgba(255,190,90,.3)'); r.addColorStop(1, 'rgba(255,170,70,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  _lathe(pts, mat, seg = 40) { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat); return m; }
  _plinth(r = 0.56) {
    return this._lathe([[0, 0], [r, 0], [r * 1.04, 0.03], [r * 1.04, 0.07], [r * 0.9, 0.1], [r * 0.78, 0.12], [r * 0.6, 0.15], [r * 0.52, 0.2], [0, 0.2]], this.brass);
  }
  _ballMesh(id, radius) {
    const mat = new THREE.MeshPhysicalMaterial({ map: ballTexture(id), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.1 });
    const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 36), mat); m.userData.ball = true; return m;
  }
  _ball(id) {
    const g = new THREE.Group(); g.add(this._plinth());
    const b = this._ballMesh(id, 0.56); b.position.y = 0.2 + 0.5; b.userData.spin = true; b.userData.face = id; g.add(b);
    g.userData.top = 1.3; return g;
  }
  _trophy() {
    const g = new THREE.Group();
    const base = this._lathe([[0, 0], [0.5, 0], [0.5, 0.1], [0.44, 0.17], [0.36, 0.2], [0, 0.2]], this.wood); g.add(base);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.02, 8, 48), this.brass); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring);
    const cup = this._lathe([[0, 0.2], [0.24, 0.2], [0.27, 0.25], [0.13, 0.33], [0.075, 0.46], [0.075, 0.7], [0.15, 0.8], [0.31, 0.9], [0.44, 1.08], [0.49, 1.34], [0.46, 1.5], [0.43, 1.5], [0.4, 1.34], [0.33, 1.12], [0.2, 1.02], [0, 1.0]], this.goldM, 56);
    cup.material = this.goldM.clone(); cup.material.side = THREE.DoubleSide; g.add(cup);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.445, 0.022, 10, 56), this.goldM); lip.rotation.x = Math.PI / 2; lip.position.y = 1.5; g.add(lip);
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.042, 12, 28, Math.PI * 1.25), this.goldM); h.position.set(s * 0.43, 1.2, 0);
      h.rotation.z = s > 0 ? -Math.PI * 0.625 : Math.PI - Math.PI * 0.625; h.scale.set(1, 1.15, 1); g.add(h);
    }
    const em = document.createElement('canvas'); em.width = em.height = 128; const c = em.getContext('2d');
    const gg = c.createRadialGradient(50, 44, 4, 64, 64, 62); gg.addColorStop(0, '#fff0b8'); gg.addColorStop(1, '#b8861e'); c.fillStyle = gg; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill();
    c.strokeStyle = '#7a5410'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 50, 0, 7); c.stroke();
    c.fillStyle = '#1a1208'; c.beginPath(); c.arc(64, 64, 34, 0, 7); c.fill(); c.fillStyle = '#f3e9cf'; c.beginPath(); c.arc(64, 64, 17, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = '700 26px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('8', 64, 66);
    const et = new THREE.CanvasTexture(em); et.colorSpace = THREE.SRGBColorSpace;
    const emb = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), new THREE.MeshStandardMaterial({ map: et, metalness: 0.7, roughness: 0.3, envMapIntensity: 1, polygonOffset: true, polygonOffsetFactor: -2 })); emb.position.set(0, 1.17, 0.452); emb.rotation.x = -0.0; g.add(emb);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.02), this.brass); plate.position.set(0, 0.09, 0.47); g.add(plate);
    g.userData.top = 1.6; g.userData.sway = true; return g;
  }
  _wreath(id) {
    const g = new THREE.Group(); g.add(this._plinth(0.6));
    const cy = 0.2 + 0.62, R = 0.78;
    const leafGeo = new THREE.SphereGeometry(1, 14, 10); const leaves = new THREE.Group(); g.add(leaves);
    for (const s of [-1, 1]) for (let row = 0; row < 2; row++) for (let k = 0; k < 9; k++) {
      const th = (-1.3 + (k + row * 0.5) / 9 * 2.55) , rr = R * (row ? 0.92 : 1.04);
      const x = s * rr * Math.cos(th), y = cy + rr * Math.sin(th) * 0.98 - 0.02;
      const tx = s * -Math.sin(th), ty = Math.cos(th);                         // the way the branch runs here
      const leaf = new THREE.Mesh(leafGeo, this.leafM); leaf.scale.set(0.062, 0.17, 0.02);
      leaf.position.set(x, y, row ? -0.04 : 0.02); leaf.rotation.z = -Math.atan2(tx, ty) + s * (row ? -0.45 : 0.45); leaf.rotation.y = s * 0.35; leaves.add(leaf);
    }
    for (const s of [-1, 1]) {                                                 // the stem each branch grows from, and a pair of berries
      const pts = []; for (let k = 0; k <= 16; k++) { const th = -1.38 + k / 16 * 2.6; pts.push(new THREE.Vector3(s * R * 0.98 * Math.cos(th), cy + R * 0.96 * Math.sin(th) - 0.02, -0.01)); }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.014, 6), this.leafM));
      for (const [th, o] of [[0.2, 0.06], [0.75, -0.05]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), this.goldM); b.position.set(s * (R * 0.8) * Math.cos(th) + o, cy + R * 0.8 * Math.sin(th), 0.06); g.add(b); }
    }
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 10, 24), this.goldM); bow.position.set(0, 0.34, 0.05); g.add(bow);
    const b = this._ballMesh(id, 0.46); b.position.y = cy + 0.02; b.userData.spin = true; b.userData.face = id; g.add(b);
    g.userData.top = 1.7; g.userData.wide = true; g.userData.lockY = 0.5; return g;
  }
  _checkBadge() {                                                              // a gold seal with a check: the mark of a match you have won
    const g = new THREE.Group(), c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#1b3a1f'; x.beginPath(); x.arc(64, 64, 52, 0, 7); x.fill(); x.strokeStyle = '#f6f0c8'; x.lineWidth = 13; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(36, 66); x.lineTo(56, 87); x.lineTo(94, 42); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 36), this.goldM); disc.rotation.x = Math.PI / 2; g.add(disc);
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.19, 32), new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.2 })); face.position.z = 0.032; face.userData.noDim = true; g.add(face);
    g.userData.noDim = true; return g;
  }
  _padlock() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.32, 0.14), this.brass); g.add(body);
    for (const s of [-1, 1]) for (const t of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.14, 12), this.brass); c.rotation.x = Math.PI / 2; c.position.set(s * 0.185, t * 0.145, 0); g.add(c); }
    const sh = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.036, 12, 28, Math.PI), this.brass); sh.position.set(0, 0.16, 0); g.add(sh);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.04, 16), new THREE.MeshBasicMaterial({ color: 0x120a02 })); hole.position.set(0, 0.02, 0.072); g.add(hole);
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.1), new THREE.MeshBasicMaterial({ color: 0x120a02 })); slot.position.set(0, -0.05, 0.072); g.add(slot);
    return g;
  }
  _wrap(model, mode) {
    const pivot = new THREE.Group(), tilt = new THREE.Group(), lift = new THREE.Group(); pivot.add(tilt); tilt.add(lift); lift.add(model);
    tilt.rotation.x = 0.3;                                                       // a little above the shelf, so the plinths show their tops
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: this.halo, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    halo.position.set(0, 0.8, -0.5); tilt.add(halo);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd777, transparent: true, opacity: 0, toneMapped: false, depthWrite: false });
    const selRing = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.028, 8, 64), ringMat); selRing.rotation.x = Math.PI / 2; selRing.position.y = 0.02; selRing.userData.noDim = true; tilt.add(selRing);
    const badge = this._checkBadge(); badge.position.set(model.userData.wide ? 0.72 : 0.5, (model.userData.top || 1.3) - 0.12, 0.7); badge.scale.setScalar(0.0001); lift.add(badge);
    let lock = null; if (model.userData.wide) { lock = this._padlock(); lock.position.set(0, model.userData.lockY, 0.55); lock.visible = false; lift.add(lock); }
    const mats = new Set(); model.traverse((o) => { if (o.material && !o.userData.noDim && o.material.color && o.material.type !== 'MeshBasicMaterial') mats.add(o.material); });
    if (lock) lock.traverse((o) => { if (o.material && o.material.type !== 'MeshBasicMaterial') mats.add(o.material); });
    for (const m of mats) m.userData.base = m.color.clone();
    this.scene.add(pivot); pivot.visible = false;
    return { mode, pivot, tilt, lift, model, halo, lock, mats, selRing, ringMat, badge, bp: 0, sel: 0, up: 0, glow: 0, dim: 0, wantDim: 0, spin: Math.random() * 6, phase: Math.random() * 6 };
  }

  // ---- per frame
  /** `state`: { rects: {mode: {x, y, w, h}} relative to the canvas, pick, hover, locked: {mode: bool}, dt }. */
  frame(state) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.max(1, Math.round(state.width)), H = Math.max(1, Math.round(state.height));
    if (W !== this.w || H !== this.h || dpr !== this.dpr) { this.w = W; this.h = H; this.dpr = dpr; this.renderer.setPixelRatio(dpr); this.renderer.setSize(W, H, false); this.cam.left = 0; this.cam.right = W; this.cam.top = H; this.cam.bottom = 0; this.cam.updateProjectionMatrix(); }
    const dt = Math.min(0.1, state.dt || 0.016); this.t += dt;
    for (const m of MODES) {
      const it = this.items[m], r = state.rects[m]; if (!r || r.w < 8) { it.pivot.visible = false; continue; }
      it.pivot.visible = true;
      const sc = r.w / 1.9;                                                    // the widest item (a wreath) spans ~1.9 model units
      it.pivot.scale.setScalar(sc); it.pivot.position.set(r.x + r.w / 2, H - (r.y + r.h) + sc * 0.04, 0);
      const picked = state.pick === m && !state.locked[m], hov = state.hover === m && !state.locked[m];
      const k = 1 - Math.exp(-dt * 7);
      it.up += ((picked ? 0.26 : hov ? 0.13 : 0) - it.up) * k; it.glow += ((picked ? 1 : hov ? 0.5 : 0) - it.glow) * k; it.sel += ((picked ? 1 : 0) - it.sel) * k;
      it.ringMat.opacity = it.sel * (0.65 + 0.3 * Math.sin(this.t * 3 + it.phase)); it.selRing.scale.setScalar(1 + 0.05 * Math.sin(this.t * 3 + it.phase) * it.sel);
      it.pivot.scale.multiplyScalar(1 + 0.07 * it.sel);
      const doneNow = !!(state.done && state.done[m]); it.bp += ((doneNow ? 1 : 0) - it.bp) * (1 - Math.exp(-dt * 6)); it.badge.scale.setScalar(Math.max(0.0001, it.bp * (1 + 0.15 * Math.sin(Math.min(1, it.bp) * Math.PI)))); it.badge.rotation.y = Math.sin(this.t * 1.4 + it.phase) * 0.3;
      it.lift.position.y = it.up; it.halo.material.opacity = it.glow * (0.8 + 0.2 * Math.sin(this.t * 2 + it.phase));
      const lockedNow = !!state.locked[m]; it.wantDim = lockedNow ? 1 : 0; it.dim += (it.wantDim - it.dim) * k;
      if (it.lock) it.lock.visible = lockedNow;
      for (const mt of it.mats) { if (!mt.userData.base) continue; mt.color.copy(mt.userData.base).lerp(DIM_TO, it.dim * 0.55).multiplyScalar(1 - it.dim * 0.5); }
      const sw = Math.sin(this.t * 0.7 + it.phase);
      it.tilt.rotation.y = it.model.userData.sway ? sw * 0.45 : (picked || hov ? Math.sin(this.t * 0.9 + it.phase) * 0.28 : sw * 0.14);
      it.model.traverse((o) => { if (o.userData.spin) { o.rotation.y = FACE[o.userData.face] + sw * 0.55 + (picked || hov ? this.t * 0.5 : 0); o.rotation.x = -0.3; } });
      if (it.lock) it.lock.rotation.y = Math.sin(this.t * 1.1 + it.phase) * 0.15;
    }
    this.renderer.render(this.scene, this.cam);
  }
  dispose() { this.renderer.dispose(); }
}
const DIM_TO = new THREE.Color(0x6a6458);
const FACE = { 8: -0.75, 9: -0.75 };                                          // turns the number toward the viewer (adjusted by eye)
