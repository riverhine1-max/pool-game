// The billiards room around the table: panelled walls, windows, pendant lamps, a chesterfield,
// side table, plant, framed photograph, cue rack, a second table in the distance, and the
// wooden sign board used by the game-selection screen. All procedural.

import * as THREE from 'three';
import { FLOOR_Y } from './dims.js';
import { woodTexture, tuftedLeather, photoTexture, clothTextures, bokehSprite, cueTexture, CUE_FINISHES } from './textures.js';
import { Cue3D } from './balls3d.js';
import { BG, BG_META } from './venuebg.js';
import { VenueLife } from './venuelife.js';

const mat = (color, rough = 0.6, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
const BRASS = () => new THREE.MeshStandardMaterial({ color: 0xd2a850, metalness: 1, roughness: 0.26 });

export function canvasTex(w, h, draw, { repeat = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

const glowTexCache = {};
/** A soft additive pool of light painted on a plane (wall wash, spill under a lamp, haze). Costs one draw call and no real light. */
export function glowPlane(w, h, rgb, alpha = 0.5, { floor = false } = {}) {
  const key = rgb.join(',');
  if (!glowTexCache[key]) glowTexCache[key] = canvasTex(128, 128, (c, W, H) => { const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.45, `rgba(${rgb},.35)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(0, 0, W, H); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glowTexCache[key], blending: THREE.AdditiveBlending, transparent: true, opacity: alpha, depthWrite: false, toneMapped: false }));
  if (floor) m.rotation.x = -Math.PI / 2;
  m.renderOrder = 1; return m;
}

/** Brass pendant lamp. Returns a group; `.userData.light` is the bulb light. */
export function buildLamp({ radius = 0.26, height = 0.2, drop = 1.0, intensity = 14, glow = 1 } = {}) {
  const g = new THREE.Group();
  const prof = [];
  const n = 18;
  for (let i = 0; i <= n; i++) { const t = i / n; prof.push(new THREE.Vector2(0.03 + (radius - 0.03) * Math.pow(t, 0.65), height * (1 - t))); }
  const shell = new THREE.LatheGeometry(prof, 56);
  const brass = new THREE.MeshStandardMaterial({ color: 0xcfa24a, metalness: 1, roughness: 0.3, side: THREE.DoubleSide, envMapIntensity: 2.2, emissive: 0x3a2208, emissiveIntensity: 0.6 });
  const dome = new THREE.Mesh(shell, brass); dome.castShadow = false;
  const inner = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.98, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.82, 0.52).multiplyScalar(0.85 * glow), toneMapped: false }));
  inner.rotation.x = Math.PI / 2; inner.position.y = 0.002;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.92, 0.7).multiplyScalar(1.4), toneMapped: false }));
  bulb.position.y = 0.05;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, drop, 8), mat(0x15110d, 0.7));
  cord.position.y = height + drop / 2;
  g.add(dome, inner, bulb, cord);
  g.userData.glow = [inner, bulb];
  return g;
}

export function buildPicture(w, h, kind) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.035), new THREE.MeshStandardMaterial({ color: 0x7a5a2c, metalness: 0.7, roughness: 0.38 }));
  const mat1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.9, 0.04), mat(0xcfc7b4, 0.9));
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.7, h * 0.74), new THREE.MeshStandardMaterial({ map: photoTexture(kind), roughness: 0.4 }));
  photo.position.z = 0.0215;
  g.add(frame, mat1, photo);
  return g;
}

export function buildPlant(scale = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.38, 28), new THREE.MeshStandardMaterial({ color: 0xb89240, metalness: 1, roughness: 0.38 }));
  pot.position.y = 0.19; g.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1d4a1f, roughness: 0.6, side: THREE.DoubleSide });
  const leaf = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.06, 0.5, 0, 1.0); s.quadraticCurveTo(-0.06, 0.5, 0, 0); return new THREE.ShapeGeometry(s, 8); })();
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(leaf, leafMat);
    const a = (i / 26) * Math.PI * 2 + i * 0.7, tilt = 0.25 + (i % 5) * 0.16;
    m.rotation.set(-tilt, a, 0, 'YXZ'); m.scale.set(1.3, 1.1 + (i % 4) * 0.28, 1); m.position.y = 0.36;
    g.add(m);
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildSofa() {
  const g = new THREE.Group();
  const leather = new THREE.MeshPhysicalMaterial({ map: tuftedLeather({ base: '#3d180d' }), roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.3, 0.86), leather); seat.position.y = 0.34;
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 0.22), leather); back.position.set(0, 0.7, -0.33);
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.86), mat(0x1c0c06, 0.7)); base.position.y = 0.08;
  g.add(seat, back, base);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.86, 28), leather); arm.rotation.x = Math.PI / 2; arm.position.set(sx * 1.06, 0.55, 0);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.46, 0.86), leather); side.position.set(sx * 1.06, 0.32, 0);
    g.add(arm, side);
  }
  const rollTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.0, 24), leather); rollTop.rotation.z = Math.PI / 2; rollTop.position.set(0, 0.98, -0.33); g.add(rollTop);
  return g;
}

export function buildSideTable() {
  const g = new THREE.Group();
  const b = BRASS();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 40), b); top.position.y = 0.62;
  const shelf = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.016, 40), b); shelf.position.y = 0.2;
  g.add(top, shelf);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 10), b); leg.position.set(Math.cos(a) * 0.22, 0.31, Math.sin(a) * 0.22); g.add(leg); }
  // table lamp: stem + dome shade, glowing
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.34, 12), b); stem.position.y = 0.81;
  const lamp = buildLamp({ radius: 0.15, height: 0.13, drop: 0, intensity: 0.5, glow: 1.1 });
  lamp.position.y = 1.02; lamp.children.find((c) => c.geometry && c.geometry.type === 'CylinderGeometry' && c.geometry.parameters.height === 0)?.removeFromParent();
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.034, 0.09, 24), new THREE.MeshPhysicalMaterial({ color: 0xcfe2e6, transmission: 0.9, thickness: 0.01, roughness: 0.05, transparent: true, opacity: 0.55 }));
  glass.position.set(-0.12, 0.675, 0.06);
  g.add(stem, lamp, glass);
  return g;
}

export function buildCueRack(count = 6) {
  const g = new THREE.Group();
  const b = BRASS();
  for (const y of [0.62, 1.25]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.035, 0.05), b); bar.position.set(0, y, 0); g.add(bar);
  }
  const ids = ['maple', 'padauk', 'ebony'];
  for (let i = 0; i < count; i++) {
    const cue = new Cue3D(ids[i % 3]);
    cue.group.rotation.z = Math.PI;              // tip up
    cue.group.position.set(-0.26 + i * (0.52 / (count - 1)), 1.47 + 0.02, 0.03);
    g.add(cue.group);
  }
  return g;
}

function buildSecondTable() {
  const g = new THREE.Group();
  const { map, bump } = clothTextures({ repeat: [4, 2] });
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.04, 1.28), new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.2, roughness: 0.95 }));
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.1, 1.52), new THREE.MeshPhysicalMaterial({ map: woodTexture({ seed: 4, repeat: [2, 1] }), roughness: 0.35, clearcoat: 0.6 }));
  rail.position.y = -0.05;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.012, 1.38), BRASS()); rim.position.y = 0.012;
  const cue = new THREE.Mesh(new THREE.SphereGeometry(0.0286, 28, 20), new THREE.MeshPhysicalMaterial({ color: 0xf4efe0, roughness: 0.2, clearcoat: 1 })); cue.position.set(0.85, 0.07, 0.1);
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.7, 1.3), mat(0x1d0c06, 0.5)); body.position.y = -0.45;
  g.add(rail, cloth, rim, cue, body);
  return g;
}

/** The wooden sign board for the game-selection screen: arched top, bolts, brass medallion. */
export function buildSignBoard() {
  const g = new THREE.Group(); g.name = 'signboard';
  const W = 2.18, H = 1.17, archH = 0.2, archW = 0.9;
  const s = new THREE.Shape();
  s.moveTo(-W / 2, -H / 2); s.lineTo(W / 2, -H / 2); s.lineTo(W / 2, H / 2); s.lineTo(archW / 2 + 0.16, H / 2);
  s.quadraticCurveTo(archW / 2 + 0.04, H / 2 + 0.02, archW / 2 - 0.05, H / 2 + archH * 0.7);
  s.quadraticCurveTo(0.3, H / 2 + archH, 0, H / 2 + archH);
  s.quadraticCurveTo(-0.3, H / 2 + archH, -archW / 2 + 0.05, H / 2 + archH * 0.7);
  s.quadraticCurveTo(-archW / 2 - 0.04, H / 2 + 0.02, -archW / 2 - 0.16, H / 2);
  s.lineTo(-W / 2, H / 2); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 4, curveSegments: 20 });
  const wood = woodTexture({ w: 2048, h: 1024, base: '#3a170b', dark: '#150602', light: '#7a3a1a', seed: 17, figure: 1.5, repeat: [0.5, 0.5] });
  const board = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.45 }));
  g.add(board);
  // recessed centre panel (slightly darker) and a thin brass inlay line
  const panel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, H - 0.14, 0.012), new THREE.MeshPhysicalMaterial({ map: wood, color: 0xb8a08c, roughness: 0.4, clearcoat: 0.6 }));
  panel.position.z = 0.092; g.add(panel);
  const inlay = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W - 0.2, H - 0.2, 0.004)), new THREE.LineBasicMaterial({ color: 0xb98d3a }));
  inlay.position.z = 0.1; g.add(inlay);
  const brass = BRASS();
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.014, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass);
    bolt.rotation.x = Math.PI / 2; bolt.position.set(x * (W / 2 - 0.1), y * (H / 2 - 0.1), 0.1); g.add(bolt);
  }
  g.userData.size = { W, H, archH };
  return g;
}

// ---------------------------------------------------------------------------------------------

export function buildRoom() {
  const g = new THREE.Group(); g.name = 'room';
  // everything the overhead camera can't see lives in `dress`, so gameplay doesn't draw it
  const dress = new THREE.Group(); dress.name = 'dressing'; g.add(dress);

  // --- floor
  const floorTex = woodTexture({ w: 1024, h: 1024, base: '#150a05', dark: '#060201', light: '#2a150a', seed: 51, repeat: [6, 6] });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45, metalness: 0.05, color: 0x55484a }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(1, FLOOR_Y, 0); floor.receiveShadow = true;
  const floorBase = new THREE.Group(); floorBase.add(floor); g.add(floorBase);
  // a rug under the table
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.2), new THREE.MeshStandardMaterial({ map: canvasTex(512, 384, (c, w, h) => { c.fillStyle = '#120a05'; c.fillRect(0, 0, w, h); c.strokeStyle = '#4a3416'; c.lineWidth = 6; c.strokeRect(14, 14, w - 28, h - 28); c.strokeStyle = '#33210c'; c.lineWidth = 3; c.strokeRect(30, 30, w - 60, h - 60);  }), roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, FLOOR_Y + 0.004, 0); rug.receiveShadow = true; floorBase.add(rug);
  // the overhead background is the Walnut Room's own picture, sized to the screen and lined up with the table in world.js
  const art = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x08080a, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  new THREE.TextureLoader().load(BG.walnut, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; art.material.map = t; art.material.color.set(0xffffff); art.material.needsUpdate = true; });
  art.rotation.x = -Math.PI / 2; art.position.set(0, FLOOR_Y + 0.012, 0); art.visible = false; art.renderOrder = -1; g.add(art);
  const life = new VenueLife(art, 'walnut');

  // --- walls
  const panelTex = (base) => canvasTex(512, 512, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    // raised walnut panels: a stile between each, a lighter top-left bevel and a darker bottom-right one
    for (let x = 0; x < w; x += 128) {
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, 0, 128, h);
      c.fillStyle = 'rgba(255,190,120,.07)'; c.fillRect(x + 14, 22, 100, h - 44);
      c.strokeStyle = 'rgba(255,200,140,.28)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x + 14, h - 22); c.lineTo(x + 14, 22); c.lineTo(x + 114, 22); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.moveTo(x + 114, 22); c.lineTo(x + 114, h - 22); c.lineTo(x + 14, h - 22); c.stroke();
      c.strokeStyle = 'rgba(255,200,140,.12)'; c.lineWidth = 1; for (let k = 0; k < 14; k++) { const gx = x + 20 + k * 6.6; c.beginPath(); c.moveTo(gx, 30); c.lineTo(gx + (k % 3) - 1, h - 30); c.stroke(); }
    }
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, h * 0.46, w, 6); c.fillStyle = 'rgba(255,200,140,.18)'; c.fillRect(0, h * 0.46 + 6, w, 2);
  }, { repeat: [6, 2] });
  const wallMat = new THREE.MeshStandardMaterial({ map: panelTex('#4a2410'), roughness: 0.75 });
  const north = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), wallMat); north.position.set(1, 1.2, -2.7); dress.add(north);
  const west = new THREE.Mesh(new THREE.PlaneGeometry(14, 4), wallMat); west.rotation.y = Math.PI / 2; west.position.set(-5.2, 1.2, 0); dress.add(west);
  const south = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), wallMat); south.rotation.y = Math.PI; south.position.set(1, 1.2, 4.6); dress.add(south);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), mat(0x050807, 0.9)); ceiling.rotation.x = Math.PI / 2; ceiling.position.set(1, 3.2, 0); ceiling.userData.ceiling = true; dress.add(ceiling);
  // wainscot rail + brass trim along the north wall
  const trim = new THREE.Mesh(new THREE.BoxGeometry(16, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: 0x7a5a2c, metalness: 0.9, roughness: 0.4 })); trim.position.set(1, 0.5, -2.68); dress.add(trim);

  // --- east: window wall with warm bokeh lights beyond
  const winTex = canvasTex(1024, 512, (c, w, h) => {
    c.fillStyle = '#060b0c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { const x = Math.random() * w, y = h * 0.25 + Math.random() * h * 0.6, r = 4 + Math.random() * 22; const gr = c.createRadialGradient(x, y, 0, x, y, r); const warm = Math.random() < 0.8; gr.addColorStop(0, warm ? 'rgba(255,200,130,0.9)' : 'rgba(170,220,255,0.7)'); gr.addColorStop(1, 'rgba(255,160,80,0)'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill(); }
    c.strokeStyle = '#15110c'; c.lineWidth = 7;
    for (let x = 0; x <= w; x += w / 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += h / 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  });
  const windows = new THREE.Mesh(new THREE.PlaneGeometry(9, 3), new THREE.MeshBasicMaterial({ map: winTex, toneMapped: false }));
  windows.rotation.y = -Math.PI / 2; windows.position.set(8.6, 1.2, -0.6); dress.add(windows);
  const eastWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), mat(0x05100f, 0.9)); eastWall.rotation.y = -Math.PI / 2; eastWall.position.set(8.7, 1.2, 0); dress.add(eastWall);
  // walnut-panelled pier on the south-east side holds the cue rack
  const pier = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4, 2.2), new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 1024, dir: 'y', seed: 66, repeat: [1, 2] }), roughness: 0.4, clearcoat: 0.4 }));
  pier.position.set(8.1, 1.2, 2.5); dress.add(pier);
  const rack = buildCueRack(6); rack.rotation.y = -Math.PI / 2; rack.position.set(7.96, FLOOR_Y + 0.4, 2.5); dress.add(rack);

  // --- lamps over the main table (and a pair over the second table)
  const lamps = [];
  for (const [x, y, z, r, intensity] of [[-1.2, 1.15, -1.25, 0.2, 0.5], [1.2, 1.15, -1.25, 0.2, 0.5], [3.5, 1.45, -1.9, 0.2, 0.3], [4.45, 1.5, -1.9, 0.2, 0.3]]) {
    const l = buildLamp({ radius: r, height: r * 0.8, drop: 3.2 - y, intensity }); l.position.set(x, y, z); lamps.push(l); g.add(l);
  }
  const hanging = lamps.slice(0, 2);

  // --- seating area against the north wall
  const sofa = buildSofa(); sofa.position.set(0.55, FLOOR_Y, -2.15); dress.add(sofa);
  const side = buildSideTable(); side.position.set(-0.75, FLOOR_Y, -2.2); dress.add(side);
  const plant = buildPlant(0.95); plant.position.set(-1.25, FLOOR_Y, -2.35); dress.add(plant);
  const plant2 = buildPlant(0.8); plant2.position.set(5.6, FLOOR_Y, -2.2); dress.add(plant2);
  const rack2 = buildCueRack(5); rack2.position.set(1.75, FLOOR_Y + 0.55, -2.64); dress.add(rack2);
  const pic = buildPicture(0.9, 1.15, 'rack'); pic.position.set(-0.2, 0.95, -2.66); dress.add(pic);
  const pic2 = buildPicture(1.0, 0.8, 'lone'); pic2.position.set(-4.0, 0.9, -2.66); dress.add(pic2);
  const second = buildSecondTable(); second.position.set(4.3, FLOOR_Y + 0.82, -1.0); dress.add(second);

  // --- the south wall: the Daily Challenge board hangs here (the camera glides over from the main menu).
  // Deep teal wall between brass pilasters over a raised-panel walnut wainscot, a brass sconce each side, a framed photo,
  // a cue rack, the end of a leather chesterfield and a candle on a brass table. The light pools are painted into the wall.
  {
    const X0 = -0.2, flipY = Math.PI, zW = 4.585, brass = BRASS();
    const tealTex = canvasTex(2048, 1024, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#04201e'); g.addColorStop(0.45, '#0d4a44'); g.addColorStop(1, '#0a3834'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 22) { c.fillStyle = (x / 22) % 4 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.025)'; c.fillRect(x, 0, 5, h); }       // fine vertical fluting
      const pool = (u, v, rx, ry, a, col = '255,170,80') => { c.save(); c.translate(u * w, v * h); c.scale(1, ry / rx); const r = c.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, `rgba(${col},${a})`); r.addColorStop(1, `rgba(${col},0)`); c.fillStyle = r; c.beginPath(); c.arc(0, 0, rx, 0, 6.3); c.fill(); c.restore(); };
      const SC = [0.5 - 1.32 / 9, 0.5 + 1.32 / 9];                                                                                                          // the plane is turned round, so +x runs to the left of the picture
      for (const u of SC) { pool(u, 0.56, 330, 420, 0.4); pool(u, 0.52, 110, 140, 0.22, '255,215,140'); }
      pool(0.5, 0.62, 640, 360, 0.2, '255,190,110');
      const vg = c.createLinearGradient(0, 0, 0, h); vg.addColorStop(0, 'rgba(0,0,0,0.55)'); vg.addColorStop(0.35, 'rgba(0,0,0,0)'); vg.addColorStop(0.9, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.4)'); c.fillStyle = vg; c.fillRect(0, 0, w, h);
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.7), new THREE.MeshBasicMaterial({ map: tealTex, toneMapped: false })); wall.rotation.y = flipY; wall.position.set(X0, 0.5 + 1.35, zW); dress.add(wall);
    // brass pilasters either side, a brass picture rail and the wainscot cap
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.7, 0.03), new THREE.MeshStandardMaterial({ color: 0x3a1a0c, roughness: 0.5 })); strip.position.set(X0 + sx * 1.74, 1.85, zW - 0.02); dress.add(strip);
      for (const dx of [-0.05, 0.05]) { const line = new THREE.Mesh(new THREE.BoxGeometry(0.008, 2.7, 0.012), brass); line.position.set(X0 + sx * 1.74 + dx, 1.85, zW - 0.04); dress.add(line); }
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(16, 0.07, 0.08), new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 1024, h: 128, base: '#4a2410', dark: '#1a0a04', light: '#7a3a1a', seed: 73, repeat: [6, 1] }), roughness: 0.4, clearcoat: 0.5 })); cap.position.set(1, 0.52, zW - 0.04); dress.add(cap);
    const capBrass = new THREE.Mesh(new THREE.BoxGeometry(16, 0.012, 0.012), brass); capBrass.position.set(1, 0.555, zW - 0.085); dress.add(capBrass);
    // raised-panel walnut wainscot
    const woodM = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 74, repeat: [1, 1] }), roughness: 0.42, clearcoat: 0.5 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 0.04), new THREE.MeshStandardMaterial({ color: 0x24100a, roughness: 0.55 })); base.position.set(1, 0.25, zW - 0.02); dress.add(base);
    for (let i = -10; i <= 10; i++) {
      const px = X0 + i * 0.95, pm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.36, 0.03), woodM); pm.position.set(px, 0.27, zW - 0.05); dress.add(pm);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.8, 0.36, 0.03)), new THREE.LineBasicMaterial({ color: 0xb98d3a })); edge.position.copy(pm.position); dress.add(edge);
    }
    for (const sx of [-1, 1]) {
      const sc = buildSconce(); sc.rotation.y = flipY; sc.position.set(X0 + sx * 1.32, 1.68, zW - 0.015); dress.add(sc);
      const gp = glowPlane(1.0, 1.0, [255, 175, 85], 0.3); gp.rotation.y = flipY; gp.position.set(X0 + sx * 1.32, 1.6, zW - 0.05); dress.add(gp);
    }
    // framed photograph on the left, a cue rack on the right
    const pic = buildPicture(0.46, 0.58, 'lone'); pic.rotation.y = flipY; pic.position.set(X0 + 1.34, 1.1, zW - 0.05); dress.add(pic);
    const rackS = buildCueRack(4); rackS.rotation.y = flipY; rackS.scale.setScalar(0.62); rackS.position.set(X0 - 1.5, 0.3, zW - 0.03); dress.add(rackS);
    // the end of a leather chesterfield, and a candle on a brass side table
    const sofaS = buildSofa(); sofaS.rotation.y = flipY; sofaS.position.set(X0 + 2.55, FLOOR_Y, 4.12); dress.add(sofaS);
    const sideS = buildSideTable(); sideS.position.set(X0 + 1.5, FLOOR_Y, 4.2); sideS.scale.setScalar(0.85); dress.add(sideS);
  }

  // warm washes on the panelling around the lamps
  for (const [x, w] of [[-1.2, 2.4], [1.2, 2.4], [-0.75, 1.4]]) { const gp = glowPlane(w, 1.7, [255, 160, 70], 0.55); gp.position.set(x, 1.0, -2.66); dress.add(gp); }
  { const gp = glowPlane(4.2, 2.4, [255, 150, 60], 0.28); gp.position.set(0.2, 0.8, -2.66); dress.add(gp); }

  // --- background glints: distant warm lights (read as bokeh once the lens blurs them)
  const sprite = new THREE.SpriteMaterial({ map: bokehSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 });
  for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(sprite); s.position.set(6 + Math.random() * 2, -0.3 + Math.random() * 2.2, -4 + Math.random() * 6); s.scale.setScalar(0.05 + Math.random() * 0.1); dress.add(s); }

  return { group: g, dress, floorBase, art, life, bgMeta: BG_META.walnut, lamps, hanging, sofa, side, plant, pictures: [pic, pic2], second };
}

/** A brass wall sconce: backplate, arm, shade and a warm halo (faces +z; turn it to face the room). */
export function buildSconce() {
  const sc = new THREE.Group(), b = BRASS();
  sc.add(box1(0.08, 0.3, 0.02, b, 0, 0, 0));                                                    // backplate
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 10), b); arm.rotation.x = Math.PI / 2; arm.position.set(0, -0.04, 0.095); sc.add(arm);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.04, 20), b); cup.position.set(0, -0.04, 0.19); sc.add(cup);
  // an upright flared shade (open at the top, a little light leaking through the brass), the bulb glowing inside
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.06, 0.2, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfa24a, metalness: 1, roughness: 0.28, side: THREE.DoubleSide, emissive: 0x4a2a08, emissiveIntensity: 0.5 }));
  shade.position.set(0, 0.07, 0.19); sc.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.74, 0.38), toneMapped: false })); bulb.position.set(0, 0.03, 0.19); sc.add(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokehSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 })); halo.scale.setScalar(0.6); halo.position.set(0, 0.12, 0.17); sc.add(halo);
  return sc;
}

/** What sits behind the Choose Difficulty cards: a walnut round table (its far edge), a brass ashtray and a wall sconce. */
export function buildPickerProps() {
  const g = new THREE.Group(); g.name = 'picker-props';
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 1024, h: 1024, base: '#3a170b', dark: '#120502', light: '#7a3a1a', seed: 23, repeat: [1, 1], figure: 1.4 }), roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 64), wood); top.position.set(-2.55, -0.03, -1.0); g.add(top);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.009, 8, 96), BRASS()); rim.rotation.x = Math.PI / 2; rim.position.set(-2.55, 0.0, -1.0); g.add(rim);
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.035, 32), BRASS()); tray.position.set(-3.0, 0.03, -0.75); g.add(tray);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.095, 32), new THREE.MeshBasicMaterial({ color: 0x050302 })); hole.rotation.x = -Math.PI / 2; hole.position.set(-3.0, 0.049, -0.75); g.add(hole);
  // wall sconce: backplate, arm, a small brass shade and a warm glow
  const sc = new THREE.Group(); sc.position.set(-3.75, 1.5, -2.62);
  sc.add(box1(0.07, 0.34, 0.03, BRASS(), 0, 0, 0)); sc.add(box1(0.04, 0.04, 0.16, BRASS(), 0, 0.02, 0.09));
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.15, 0.22, 28, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfa24a, metalness: 1, roughness: 0.3, side: THREE.DoubleSide, emissive: 0x3a2208, emissiveIntensity: 0.5 })); shade.position.set(0, 0.04, 0.19); sc.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.2, 0.7), toneMapped: false })); bulb.position.set(0, 0.0, 0.19); sc.add(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokehSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })); halo.scale.setScalar(0.75); halo.position.set(0, 0.0, 0.24); sc.add(halo);
  g.add(sc);
  return g;
}
const box1 = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
