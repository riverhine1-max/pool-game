// 3D dressing for the three rooms beyond the Walnut Room (that one is room.js), plus the table
// "themes" that re-skin the same table geometry for each venue. No extra lights anywhere: the
// look comes from emissive surfaces and the shared key light, so every venue costs the same.

import * as THREE from 'three';
import { FLOOR_Y } from './dims.js';
import { woodTexture, bokehSprite, clothTextures } from './textures.js';
import { canvasTex, buildLamp, buildPlant, buildCueRack, glowPlane } from './room.js';
import { BG, BG_META } from './venuebg.js';
import { VenueLife } from './venuelife.js';
import { buildVenue2, redressBackRoom } from './venues2.js';

export const std = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
export const glowMat = (r, g, b, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r * k, g * k, b * k), toneMapped: false });
export const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };

/** Mark a mesh/group as hanging over the table: it fades out on the way up to the overhead view. */
export function fadeProp(v, obj) {
  obj.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.userData.baseOpacity = o.material.opacity; } });
  (v.fades || (v.fades = [])).push(obj); return obj;
}

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function brickTexture() {
  return canvasTex(512, 512, (c, w, h) => {
    const r = rng(3); c.fillStyle = '#2a1812'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) for (let x = -(((y / 32) & 1) * 40); x < w; x += 80) { const t = 0.65 + r() * 0.55; c.fillStyle = `rgb(${128 * t | 0},${58 * t | 0},${38 * t | 0})`; c.fillRect(x + 2, y + 2, 76, 28); c.fillStyle = `rgba(0,0,0,${r() * 0.25})`; c.fillRect(x + 2, y + 2, 76, 28); }
  }, { repeat: [5, 2.2] });
}

export function marbleTexture(base, vein, seed) {
  return canvasTex(1024, 1024, (c, w, h) => {
    const r = rng(seed); c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { c.strokeStyle = vein.replace('A', (0.03 + r() * 0.08).toFixed(2)); c.lineWidth = 1 + r() * 2.5; c.beginPath(); let x = r() * w, y = r() * h; c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.35) * 150; y += (r() - 0.5) * 120; c.lineTo(x, y); } c.stroke(); }
    c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 3; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * w / 4, 0); c.lineTo(i * w / 4, h); c.moveTo(0, i * h / 4); c.lineTo(w, i * h / 4); c.stroke(); }
  }, { repeat: [5, 5] });
}

export function chair(color = 0x15110e) {
  const g = new THREE.Group(); const m = std(color, 0.5, 0.4);
  g.add(box(0.42, 0.04, 0.42, m, 0, 0.46, 0));
  g.add(box(0.42, 0.42, 0.03, m, 0, 0.68, -0.2));
  for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) g.add(box(0.025, 0.46, 0.025, m, x, 0.23, z));
  return g;
}
export function stool(color = 0x15110e) {
  const g = new THREE.Group(); const m = std(color, 0.5, 0.5);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 24), std(0x5a3418, 0.5)); seat.position.y = 0.68; g.add(seat);
  for (let i = 0; i < 3; i++) { const a = i * 2.09; const l = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.68, 8), m); l.position.set(Math.cos(a) * 0.11, 0.34, Math.sin(a) * 0.11); g.add(l); }
  return g;
}
export function barTable(r = 0.4, h = 0.9) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.045, 36), new THREE.MeshPhysicalMaterial({ map: woodTexture({ seed: 31, w: 512, h: 512, base: '#6b3f1f', light: '#b8793e' }), roughness: 0.35, clearcoat: 0.6 })); top.position.y = h; g.add(top);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, h, 12), std(0x15110e, 0.5, 0.6)); post.position.y = h / 2; g.add(post);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.03, 24), std(0x15110e, 0.5, 0.6)); foot.position.y = 0.015; g.add(foot);
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 12), new THREE.MeshPhysicalMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 2.4, roughness: 0.3 })); candle.position.set(0.1, h + 0.055, 0.05); g.add(candle);
  return g;
}

/** One row of seats: a repeating strip of rounded seat backs and cushions. */
function seatStripTexture(hex, repeatX) {
  return canvasTex(256, 128, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const x = i * 64, g = c.createLinearGradient(0, 8, 0, 100); g.addColorStop(0, hex); g.addColorStop(1, 'rgba(0,0,0,.55)');
      c.fillStyle = hex; c.beginPath(); c.roundRect(x + 7, 8, 50, 76, 12); c.fill(); c.fillStyle = g; c.fill();
      c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.roundRect(x + 5, 80, 54, 30, 9); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 2; c.beginPath(); c.roundRect(x + 9, 10, 46, 72, 10); c.stroke();
    }
  }, { repeat: [repeatX, 1] });
}

/** One row of spectators: soft dark silhouettes (head and shoulders) with a rim of stage light. */
function crowdStripTexture(seed, repeatX) {
  return canvasTex(512, 160, (c, w, h) => {
    const r = rng(seed); c.clearRect(0, 0, w, h);
    const tints = ['#1f2540', '#2a2f52', '#33283a', '#212f48', '#3a2c40', '#1d3044'];
    for (let i = 0; i < 9; i++) {
      const cx = (i + 0.5) * (w / 9) + (r() - 0.5) * 10, hy = 48 + r() * 12, sc = 0.9 + r() * 0.25, tint = tints[(r() * tints.length) | 0];
      c.fillStyle = tint; c.beginPath(); c.ellipse(cx, h - 4, 23 * sc, 50 * sc, 0, Math.PI, 0); c.lineTo(cx + 23 * sc, h); c.lineTo(cx - 23 * sc, h); c.fill();      // shoulders
      c.beginPath(); c.arc(cx, hy + 6, 14 * sc, 0, 6.3); c.fillStyle = '#4a4046'; c.fill();                                                                           // head
      const rim = c.createLinearGradient(cx, hy - 16 * sc, cx, hy + 6); rim.addColorStop(0, 'rgba(190,205,255,.55)'); rim.addColorStop(1, 'rgba(190,205,255,0)');
      c.fillStyle = rim; c.beginPath(); c.arc(cx, hy + 6, 14 * sc, Math.PI * 1.1, Math.PI * 1.9); c.fill();                                                           // light from above
      if (r() < 0.25) { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(cx + 18 * sc, hy + 8 * sc, 3, 3); }                                                       // a phone screen
    }
  }, { repeat: [repeatX, 1] });
}

/** Tiered stands climbing away from the table. Rows are textured strips, so a whole crowd costs a handful of draw calls. */
function stands({ x0, x1, z0, rows = 6, rise = 0.28, run = 0.5, seat = '#1c2f8a', back = 0x0b0e1c, glowRows = null, crowd = 0, seed = 1 }) {
  const g = new THREE.Group();
  const step = new THREE.MeshStandardMaterial({ color: back, roughness: 0.8, metalness: 0.1 });
  const w = x1 - x0, cx = (x0 + x1) / 2;
  for (let i = 0; i < rows; i++) {
    g.add(box(w, rise, run, step, cx, FLOOR_Y + rise * (i + 0.5), z0 - run * (i + 0.5)));
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.62), crowd
      ? new THREE.MeshBasicMaterial({ map: crowdStripTexture(seed * 31 + i, w / 3.6), transparent: true, alphaTest: 0.1, toneMapped: true, color: new THREE.Color(0.8 + (i % 3) * 0.12, 0.8 + (i % 3) * 0.1, 1) })
      : new THREE.MeshStandardMaterial({ map: seatStripTexture(seat, w / 1.0), transparent: true, alphaTest: 0.4, roughness: 0.7, metalness: 0.05 }));
    strip.position.set(cx, FLOOR_Y + rise * (i + 1) + 0.31, z0 - run * (i + 0.75) + 0.12);
    g.add(strip);
    if (glowRows) g.add(box(w, 0.012, 0.02, glowMat(...glowRows), cx, FLOOR_Y + rise * (i + 1) + 0.006, z0 - run * i - 0.01));
  }
  return g;
}

// ------------------------------------------------------------------------------------------------

export function base(id, { floorMat, wallColor, bg = id, tint = null, meta = null, paint = null }) {
  const g = new THREE.Group(); g.name = 'venue-' + id;
  const dress = new THREE.Group(); dress.name = 'dressing'; g.add(dress);
  // floor and floor art: `floorBase` shows in the cinematic views, `art` in the overhead view
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(1, FLOOR_Y, 0); floor.receiveShadow = true;
  const floorBase = new THREE.Group(); floorBase.add(floor); g.add(floorBase);
  // the overhead background is the arena's own picture (see venuebg.js), sized to the screen and lined up with the table in world.js
  const art = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x08080a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  const tintColor = new THREE.Color(tint == null ? 0xffffff : tint);
  const useTex = (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; art.material.map = t; art.material.color.copy(tintColor); art.material.needsUpdate = true; };
  if (paint) useTex(new THREE.CanvasTexture(paint())); else new THREE.TextureLoader().load(BG[bg], useTex);
  art.rotation.x = -Math.PI / 2; art.position.set(0, FLOOR_Y + 0.012, 0); art.visible = false; art.renderOrder = -1; g.add(art);
  const life = new VenueLife(art, id);
  const wallMat = std(wallColor, 0.8);
  return { group: g, dress, floorBase, art, life, bgMeta: meta || BG_META[bg], wallMat, lamps: [], hanging: [] };
}

export function buildBreakRoom(back = false) {
  const v = base(back ? 'backroom' : 'break', { bg: 'break', tint: back ? 0x8dbf9c : null, floorMat: new THREE.MeshStandardMaterial({ map: woodTexture({ w: 1024, h: 1024, base: '#3a2112', dark: '#150a04', light: '#7a4a28', seed: 61, repeat: [5, 5], figure: 1.2 }), roughness: 0.5, color: 0x8a7a6c }), wallColor: 0x0d0b0a });
  const d = v.dress;
  const brick = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.6), new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9, color: back ? 0xa8c8b0 : 0xe6c6b0 }));
  brick.position.set(1, 1.85, -2.7); d.add(brick);
  const wain = new THREE.Mesh(new THREE.PlaneGeometry(16, 1.4), std(0x100c0a, 0.55)); wain.position.set(1, -0.1, -2.69); d.add(wain);
  d.add(box(16, 0.06, 0.05, std(0x2a2018, 0.4, 0.6), 1, 0.61, -2.67));
  const west = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), new THREE.MeshStandardMaterial({ map: brickTexture(), roughness: 0.9, color: back ? 0x6a8470 : 0x8a7468 })); west.rotation.y = Math.PI / 2; west.position.set(-5.2, 1.2, 0); d.add(west);
  const south = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), v.wallMat); south.rotation.y = Math.PI; south.position.set(1, 1.2, 4.6); d.add(south);
  const east = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), v.wallMat); east.rotation.y = -Math.PI / 2; east.position.set(8.7, 1.2, 0); d.add(east);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), std(0x070606, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.set(1, 3.2, 0); ceil.userData.ceiling = true; d.add(ceil);
  // dark timber pillar and the framed crossed cues
  d.add(box(0.28, 4, 0.2, std(0x120c08, 0.5), -0.95, 1.2, -2.6));
  d.add(box(0.8, 0.95, 0.04, std(0x0a0807, 0.5), -0.35, 1.2, -2.66));
  const cues = canvasTex(256, 320, (c, w, h) => { c.fillStyle = '#0b0908'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8a45a'; c.lineWidth = 6; c.beginPath(); c.moveTo(40, 50); c.lineTo(216, 280); c.moveTo(216, 50); c.lineTo(40, 280); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(128, 165, 52, 0, 6.3); c.stroke(); });
  const cp = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.84), new THREE.MeshBasicMaterial({ map: cues, toneMapped: false })); cp.position.set(-0.35, 1.2, -2.635); d.add(cp);
  // warm light pools on the brick under each pendant
  for (const [x, w, a] of [[-0.55, 2.2, 0.75], [1.35, 1.8, 0.6], [2.3, 1.6, 0.5]]) { const gp = glowPlane(w, 1.7, [255, 150, 60], a); gp.position.set(x, 1.45, -2.66); d.add(gp); }
  { const gp = glowPlane(1.6, 1.3, [255, 190, 110], 0.5); gp.position.set(-0.35, 1.2, -2.64); d.add(gp); }
  // bar tables, stools, steel chairs
  for (const [x, z, s] of [[1.45, -2.1, 1], [2.3, -2.2, 1], [3.2, -1.9, 1]]) { const t = barTable(0.32, 1.0); t.position.set(x, FLOOR_Y, z); d.add(t); for (const a of [0, 2.1, 4.2]) { const st = stool(); st.position.set(x + Math.cos(a) * 0.5, FLOOR_Y, z + Math.sin(a) * 0.5); d.add(st); } }
  const bt = barTable(0.5, 0.78); bt.position.set(-2.0, FLOOR_Y, 0.9); d.add(bt); for (const [dx, dz, ry] of [[-0.6, 0.1, 1.2], [0.55, 0.25, -1.5], [0.1, 0.65, 3.1]]) { const c = chair(); c.position.set(-2.0 + dx, FLOOR_Y, 0.9 + dz); c.rotation.y = ry; d.add(c); }
  // shelf with trophies and cue rack
  d.add(box(0.9, 0.04, 0.22, std(0x2a1a0e, 0.5), 3.9, 1.2, -2.58)); const rack = buildCueRack(5); rack.position.set(5.0, FLOOR_Y + 0.55, -2.64); d.add(rack);
  const plant = buildPlant(0.9); plant.position.set(3.0, FLOOR_Y, -2.4); d.add(plant);
  // caged pendant lamps: black dome, glowing cage, no light of their own
  const shade = new THREE.MeshStandardMaterial({ color: back ? 0x0b3a22 : 0x0b0b0b, roughness: 0.4, metalness: 0.7, side: THREE.DoubleSide });
  for (const [x, y, z, r] of [[-0.55, 1.22, -0.78, 0.23], [1.35, 1.34, -1.5, 0.15], [2.3, 1.4, -1.8, 0.13]]) {
    const gr = new THREE.Group();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 36, 12, 0, Math.PI * 2, 0, Math.PI / 2), shade); dome.position.y = 0.0; gr.add(dome);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(r * 0.96, 36), (back ? glowMat(0.42, 1, 0.5, 1.1) : glowMat(1, 0.78, 0.45, 1.1))); inner.rotation.x = Math.PI / 2; inner.position.y = 0.002; gr.add(inner);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(r * 0.28, 16, 12), glowMat(1, 0.9, 0.6, 2)); bulb.position.y = 0.02; gr.add(bulb);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 3.2 - y, 6), std(0x0a0a0a)); cord.position.y = r + (3.2 - y) / 2; gr.add(cord);
    gr.position.set(x, y, z); d.add(gr); v.hanging.push(gr);
  }
  const sprite = new THREE.SpriteMaterial({ map: bokehSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.45 });
  const r = rng(5); for (let i = 0; i < 18; i++) { const s = new THREE.Sprite(sprite); s.position.set(-1 + r() * 7, 0.3 + r() * 1.6, -2.55); s.scale.setScalar(0.06 + r() * 0.1); d.add(s); }
  return v;
}

function buildProHall() {
  const v = base('prohall', { floorMat: new THREE.MeshStandardMaterial({ map: marbleTexture('#17181e', 'rgba(210,210,230,A)', 8), roughness: 0.22, metalness: 0.3, color: 0xb0b0c0 }), wallColor: 0x07080c });
  const d = v.dress;
  for (const [w, ry, x, z] of [[18, 0, 1, -6.2], [14, Math.PI / 2, -5.2, 0], [16, Math.PI, 1, 4.6], [16, -Math.PI / 2, 8.7, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 5), v.wallMat); m.rotation.y = ry; m.position.set(x, 1.2, z); d.add(m); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), std(0x040508, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.set(1, 3.4, 0); ceil.userData.ceiling = true; d.add(ceil);
  // seating tiers behind the far rail, blue-lit, with a purple edge light
  const tiers = stands({ x0: -5.2, x1: 8, z0: -2.7, rows: 6, rise: 0.3, run: 0.55, seat: '#3a5cff', back: 0x0b0e1c, glowRows: [0.35, 0.2, 1.0, 1.2], seed: 4 });
  tiers.position.z = 0; d.add(tiers);
  const stripMat = glowMat(0.62, 0.28, 1.0, 1.7);
  d.add(box(16, 0.03, 0.03, stripMat, 1, FLOOR_Y + 0.5, -2.74)); d.add(box(0.03, 0.03, 9, stripMat, 8.2, FLOOR_Y + 0.5, 0));
  // truss and the rectangular light frame hanging over the table
  const truss = std(0x0c0c10, 0.5, 0.7);
  d.add(fadeProp(v, box(8, 0.12, 0.12, truss, 0.8, 2.55, -1.4))); d.add(fadeProp(v, box(8, 0.12, 0.12, truss, 0.8, 2.55, 1.2)));
  for (const x of [-3, -1, 1, 3]) d.add(fadeProp(v, box(0.12, 0.12, 2.6, truss, x, 2.55, -0.1)));
  const led = glowMat(0.92, 0.96, 1.0, 2.2);
  const fw = 2.5, fd = 1.35, fy = 1.3;
  const ledBars = [box(fw, 0.045, 0.045, led, 0, fy, -fd / 2 - 0.35), box(fw, 0.045, 0.045, led, 0, fy, fd / 2 - 0.35), box(0.045, 0.045, fd, led, -fw / 2, fy, -0.35), box(0.045, 0.045, fd, led, fw / 2, fy, -0.35)];
  for (const o of ledBars) d.add(fadeProp(v, o));
  for (const [x, z] of [[-fw / 2, -fd / 2 - 0.35], [fw / 2, -fd / 2 - 0.35], [-fw / 2, fd / 2 - 0.35], [fw / 2, fd / 2 - 0.35]]) d.add(fadeProp(v, box(0.008, 2.55 - fy, 0.008, std(0x111111), x, (2.55 + fy) / 2, z)));
  // spot rows up on the truss
  const spot = glowMat(0.8, 0.9, 1.0, 2.4);
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), spot); s.position.set(-1.8 + i * 0.7, 2.44, -1.4); d.add(fadeProp(v, s)); }
  { const wash = glowPlane(16, 4.4, [60, 90, 255], 0.5); wash.position.set(1.4, 1.1, -5.2); d.add(wash); }
  { const spill = glowPlane(3.4, 1.9, [190, 215, 255], 0.3, { floor: true }); spill.position.set(0, 0.006, -0.35); d.add(spill); }
  // signs and plants
  const sign = canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#0d0d11'; c.fillRect(0, 0, w, h); c.strokeStyle = '#9a8750'; c.lineWidth = 5; c.strokeRect(10, 10, w - 20, h - 20); c.fillStyle = '#e4dcc4'; c.font = '600 46px Oswald, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXPLODING POOL', w / 2, h / 2 + 8); c.fillStyle = '#c9a24a'; c.beginPath(); c.moveTo(w / 2 - 40, 52); c.lineTo(w / 2 - 25, 30); c.lineTo(w / 2, 50); c.lineTo(w / 2 + 25, 30); c.lineTo(w / 2 + 40, 52); c.fill(); });
  for (const x of [-1.4, 2.6]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: sign, toneMapped: false })); s.position.set(x, 1.0, -2.67); d.add(s); }
  for (const x of [-0.5, 1.7]) { const p = buildPlant(0.8); p.position.set(x, FLOOR_Y, -2.4); d.add(p); }
  return v;
}

function buildChampionship() {
  const v = base('arena', { floorMat: new THREE.MeshStandardMaterial({ map: marbleTexture('#0a0b10', 'rgba(220,220,240,A)', 12), roughness: 0.16, metalness: 0.35, color: 0xc0c0d0 }), wallColor: 0x05060a });
  const d = v.dress;
  for (const [w, ry, x, z] of [[18, 0, 1, -5.6], [16, Math.PI / 2, -5.2, 0], [16, Math.PI, 1, 5.5], [16, -Math.PI / 2, 8.7, 0]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 5), v.wallMat); m.rotation.y = ry; m.position.set(x, 1.7, z); d.add(m); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), std(0x030408, 0.9)); ceil.rotation.x = Math.PI / 2; ceil.position.set(1, 4.2, 0); ceil.userData.ceiling = true; d.add(ceil);
  // crowd tiers
  const st = stands({ x0: -5.2, x1: 8, z0: -2.7, rows: 8, rise: 0.32, run: 0.55, back: 0x0a0c18, crowd: 1, seed: 9, glowRows: [1.0, 0.72, 0.28, 1.4] });
  d.add(st);
  const gold = glowMat(1.0, 0.74, 0.28, 1.7);
  d.add(box(16, 0.04, 0.04, gold, 1, FLOOR_Y + 0.1, -2.72));
  // the stage platform with steps at the back and a banner above it
  d.add(box(3.0, 0.3, 0.9, std(0x0a0a10, 0.4, 0.5), 1.2, FLOOR_Y + 0.15, -2.2)); d.add(box(3.0, 0.02, 0.02, gold, 1.2, FLOOR_Y + 0.3, -1.76));
  const banner = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#07080d'; c.fillRect(0, 0, w, h); const gd = c.createRadialGradient(w / 2, h * 0.5, 10, w / 2, h * 0.5, w * 0.5); gd.addColorStop(0, 'rgba(240,200,110,.28)'); gd.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gd; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#d9b15c'; c.lineWidth = 7; c.fillStyle = '#d9b15c';
    c.beginPath(); c.arc(w / 2, 210, 74, 0, 6.3); c.fill(); c.fillStyle = '#07080d'; c.beginPath(); c.arc(w / 2, 210, 56, 0, 6.3); c.fill();
    c.fillStyle = '#e8c466'; c.beginPath(); c.moveTo(w / 2 - 34, 170); c.lineTo(w / 2 + 34, 170); c.lineTo(w / 2 + 20, 240); c.lineTo(w / 2 + 8, 252); c.lineTo(w / 2 + 8, 275); c.lineTo(w / 2 + 28, 288); c.lineTo(w / 2 - 28, 288); c.lineTo(w / 2 - 8, 275); c.lineTo(w / 2 - 8, 252); c.lineTo(w / 2 - 20, 240); c.closePath(); c.fill();
    c.fillStyle = '#d9b15c'; c.font = '600 54px Oswald, sans-serif'; c.textAlign = 'center'; c.fillText('WORLD CHAMPIONSHIP', w / 2, 400);
  });
  const bn = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), new THREE.MeshBasicMaterial({ map: banner, toneMapped: false })); bn.position.set(1.2, 1.6, -2.66); d.add(bn);
  // ring truss of spotlights
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.05, 8, 64), std(0x0c0c10, 0.5, 0.7)); ring.rotation.x = Math.PI / 2; ring.position.set(0, 2.6, -0.2); d.add(fadeProp(v, ring));
  const lamp = glowMat(1.0, 0.82, 0.5, 2.6);
  const spheres = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 10, 8), lamp, 36); const m4 = new THREE.Matrix4();
  for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2; m4.makeTranslation(Math.cos(a) * 2.3, 2.52, -0.2 + Math.sin(a) * 2.3); spheres.setMatrixAt(i, m4); }
  d.add(fadeProp(v, spheres));
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.03, 8, 64), glowMat(1.0, 0.76, 0.35, 1.6)); ring2.rotation.x = Math.PI / 2; ring2.position.set(0, 2.45, -0.2); d.add(fadeProp(v, ring2));
  { const wash = glowPlane(10, 3.6, [70, 100, 255], 0.35); wash.position.set(1.4, 1.3, -4.2); d.add(wash); }
  { const gold = glowPlane(4.6, 2.2, [255, 190, 80], 0.45); gold.position.set(1.2, 1.55, -2.62); d.add(gold); }
  { const spill = glowPlane(3.6, 2.0, [255, 230, 190], 0.2, { floor: true }); spill.position.set(0, 0.006, -0.35); d.add(spill); }
  // trophies on plinths
  for (const x of [-1.6, 3.9]) { d.add(box(0.5, 0.55, 0.5, std(0x15151b, 0.4, 0.4), x, FLOOR_Y + 0.28, -2.25)); const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.06, 0.28, 18), new THREE.MeshStandardMaterial({ color: 0xe0b448, metalness: 1, roughness: 0.25, emissive: 0x3a2a08 })); cup.position.set(x, FLOOR_Y + 0.7, -2.25); d.add(cup); }
  // big screens either side, blue
  for (const x of [-3.6, 5.9]) d.add(box(2.0, 0.9, 0.05, glowMat(0.18, 0.4, 1.0, 1.1), x, 1.3, -2.65));
  return v;
}

export function buildVenue(id) {
  if (id === 'break') return buildBreakRoom();
  if (id === 'backroom') return redressBackRoom(buildBreakRoom(true));
  if (id === 'cornerbar' || id === 'bowling' || id === 'rooftop') return buildVenue2(id);
  if (id === 'prohall') return buildProHall();
  if (id === 'arena') return buildChampionship();
  return null;
}

// ------------------------------------------------------------------------------------------------
// table themes

const clothCache = {};

/** Brushed charcoal rail: fine horizontal streaks, like the black rails in the references. */
function brushedTexture() {
  return canvasTex(1024, 512, (c, w, h) => {
    const r = rng(77); c.fillStyle = '#1b1c20'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) { const y = r() * h, x = r() * w, l = 80 + r() * 380; c.strokeStyle = r() < 0.6 ? `rgba(200,205,215,${0.02 + r() * 0.07})` : `rgba(0,0,0,${0.05 + r() * 0.1})`; c.lineWidth = 0.6 + r() * 1.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + l, y + (r() - 0.5) * 1.5); c.stroke(); }
  }, { repeat: [1.6, 1.6] });
}
let brushedTex = null;
const darkWoods = {};

/** Re-skin the one table for a venue: cloth colour, rail material, hardware metal, sights. */
export function applyTableTheme(table, arena, clothOverride = null, look = null) {
  if (look && (look.rail || look.hardware)) arena = { ...arena, rail: look.rail || arena.rail, hardware: look.hardware || arena.hardware };       // earned rails and hardware replace the room's own
  const m = table.userData.mats;
  const color = clothOverride || arena.cloth;                      // a cloth earned in the campaign replaces the room's own
  const key = color.join(',');
  if (!clothCache[key]) clothCache[key] = clothTextures({ color, repeat: [8, 8] });
  const c = clothCache[key];
  m.cloth.map = c.map; m.cloth.bumpMap = c.bump; m.cloth.needsUpdate = true;
  const rails = { walnut: null, ebony: { map: 'ebony', color: 0x6a5a54, rough: 0.6, metal: 0, coat: 0.1, env: 0.3 }, carbon: { map: 'brushed', color: 0xffffff, rough: 0.5, metal: 0.45, coat: 0, env: 0.3 },
    maple: { map: 'maple', color: 0xf0e0c8, rough: 0.36, metal: 0, coat: 0.9, env: 0.9 }, cherry: { map: 'cherry', color: 0xf0d0c4, rough: 0.34, metal: 0, coat: 0.9, env: 0.9 }, ivory: { map: null, color: 0xefe7d2, rough: 0.3, metal: 0, coat: 1, env: 0.8 } }[arena.rail];
  if (!rails) { m.wood.envMapIntensity = m.side.envMapIntensity = 1; m.wood.clearcoat = 0.8; m.side.clearcoat = 0.6; m.wood.map = m.woodMap; m.side.map = m.sideMap; m.wood.color.setHex(0x8c6c5c); m.side.color.setHex(0x8c6c5c); m.wood.metalness = 0; m.side.metalness = 0; m.wood.roughness = 0.32; m.side.roughness = 0.4; }
  else {
    if (rails.map === 'ebony') { darkWoods.a = darkWoods.a || woodTexture({ w: 1024, h: 512, base: '#1a0f0a', dark: '#050201', light: '#4a2a1c', seed: 83, repeat: [1.4, 1.4], figure: 1.3 }); m.wood.map = m.side.map = darkWoods.a; }
    else if (rails.map === 'brushed') { brushedTex = brushedTex || brushedTexture(); m.wood.map = m.side.map = brushedTex; }
    else if (rails.map === 'maple') { darkWoods.m = darkWoods.m || woodTexture({ w: 1024, h: 512, base: '#c89a5a', dark: '#8a5e2a', light: '#e8c48a', seed: 31, repeat: [1.4, 1.4], figure: 0.8 }); m.wood.map = m.side.map = darkWoods.m; }
    else if (rails.map === 'cherry') { darkWoods.c = darkWoods.c || woodTexture({ w: 1024, h: 512, base: '#7a2a14', dark: '#3a1008', light: '#b0502a', seed: 57, repeat: [1.4, 1.4], figure: 1.1 }); m.wood.map = m.side.map = darkWoods.c; }
    else { m.wood.map = m.side.map = null; }
    m.wood.color.setHex(rails.color); m.side.color.setHex(rails.color);
    m.wood.metalness = m.side.metalness = rails.metal; m.wood.roughness = m.side.roughness = rails.rough; m.wood.clearcoat = m.side.clearcoat = rails.coat == null ? 0.8 : rails.coat; m.wood.envMapIntensity = m.side.envMapIntensity = rails.env == null ? 1 : rails.env;
  }
  m.wood.needsUpdate = m.side.needsUpdate = true;
  const metal = { brass: [0xd2a850, 0.3], gold: [0xe8bd55, 0.24], nickel: [0xa9acb2, 0.34], chrome: [0xc2c7cd, 0.24], copper: [0xc4805a, 0.3], gunmetal: [0x6e737c, 0.32], rosegold: [0xe0a48e, 0.26] }[arena.hardware] || [0xd2a850, 0.3];
  m.brass.color.setHex(metal[0]); m.brass.roughness = metal[1];
  const warm = ['brass', 'gold', 'copper', 'rosegold'].includes(arena.hardware);
  for (const pm of [m.plate, m.sidePlate]) { pm.color.setHex(warm ? metal[0] : (arena.hardware === 'chrome' ? 0xf2f6fb : arena.hardware === 'gunmetal' ? 0x8c9199 : 0xe2e5e9)); pm.roughness = metal[1] + 0.05; pm.metalness = warm ? 0.95 : 0.6; pm.envMapIntensity = warm ? 1.4 : 0.7; }
  m.studs.color.setHex(arena.sights); m.studs.metalness = arena.hardware === 'brass' ? 1 : 0.4; m.studs.roughness = 0.3;
  m.apron.color.setHex(arena.apron);
}
