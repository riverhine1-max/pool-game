// The billiards room around the table: panelled walls, windows, pendant lamps, a chesterfield,
// side table, plant, framed photograph, cue rack, a second table in the distance, and the
// wooden sign board used by the game-selection screen. All procedural.

import * as THREE from 'three';
import { FLOOR_Y } from './dims.js';
import { woodTexture, tuftedLeather, photoTexture, clothTextures, bokehSprite, cueTexture, CUE_FINISHES } from './textures.js';
import { Cue3D } from './balls3d.js';
import { BG, BG_META } from './venuebg.js';
import { VenueLife } from './venuelife.js';
import { buildClubEntrance, HATCH } from './midnightrail.js';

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

/**
 * The doorway to the Trophy Room in the west wall (z 2.82 .. 3.98, floor to 1.35 m): a gilt frame, a brass sign, double doors that swing inward
 * and a short lit passage behind them, so the camera can really go through. `setOpen(0..1)` swings the leaves.
 */
export function buildTrophyDoor() {
  const g = new THREE.Group(); g.name = 'trophydoor';
  const Z0 = 2.82, Z1 = 3.98, ZC = (Z0 + Z1) / 2, Y0 = -0.8, Y1 = 1.35, X0 = -5.2;
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a94a, metalness: 1, roughness: 0.28, emissive: 0x3a2608, emissiveIntensity: 0.6 });
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 256, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 77, repeat: [1, 1] }), roughness: 0.4, clearcoat: 0.5, emissive: 0x120804 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x1a0f0a, toneMapped: false });
  const add = (m, w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  // the passage behind the doors: floor, ceiling, two sides, and a warm glowing end wall
  add(new THREE.MeshBasicMaterial({ color: 0x2a1a10, toneMapped: false }), 1.8, 0.02, Z1 - Z0, X0 - 0.9, Y0 - 0.01, ZC);
  add(dark, 1.8, 0.02, Z1 - Z0, X0 - 0.9, Y1 - 0.01, ZC);
  add(new THREE.MeshBasicMaterial({ color: 0x3a2214, toneMapped: false }), 1.8, Y1 - Y0, 0.02, X0 - 0.9, (Y0 + Y1) / 2, Z0 - 0.01); add(new THREE.MeshBasicMaterial({ color: 0x3a2214, toneMapped: false }), 1.8, Y1 - Y0, 0.02, X0 - 0.9, (Y0 + Y1) / 2, Z1 + 0.01);
  const glowC = document.createElement('canvas'); glowC.width = 64; glowC.height = 128; { const c = glowC.getContext('2d'), gr = c.createRadialGradient(32, 64, 2, 32, 64, 80); gr.addColorStop(0, '#ffe2a8'); gr.addColorStop(0.5, '#c88a3a'); gr.addColorStop(1, '#4a2a12'); c.fillStyle = gr; c.fillRect(0, 0, 64, 128); }
  const glowT = new THREE.CanvasTexture(glowC); glowT.colorSpace = THREE.SRGBColorSpace;
  const end = new THREE.Mesh(new THREE.PlaneGeometry(Z1 - Z0, Y1 - Y0), new THREE.MeshBasicMaterial({ map: glowT, toneMapped: false })); end.rotation.y = Math.PI / 2; end.position.set(X0 - 1.8, (Y0 + Y1) / 2, ZC); end.visible = false; g.add(end);      // the passage opens straight into the hall, so there is no end wall
  // the frame, the sign, the leaves
  add(brass, 0.12, 0.09, Z1 - Z0 + 0.2, X0 + 0.04, Y1 + 0.05, ZC); add(brass, 0.1, Y1 - Y0, 0.09, X0 + 0.04, (Y0 + Y1) / 2, Z0 - 0.045); add(brass, 0.1, Y1 - Y0, 0.09, X0 + 0.04, (Y0 + Y1) / 2, Z1 + 0.045);
  add(brass, 0.14, 0.03, Z1 - Z0 + 0.34, X0 + 0.05, Y1 + 0.13, ZC);
  const signC = document.createElement('canvas'); signC.width = 512; signC.height = 96; { const c = signC.getContext('2d'); c.fillStyle = '#120806'; c.fillRect(0, 0, 512, 96); c.strokeStyle = '#c9a24a'; c.lineWidth = 4; c.strokeRect(6, 6, 500, 84); c.fillStyle = '#e8c466'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 46px "Cinzel", Georgia, serif'; c.letterSpacing = '8px'; c.fillText('TROPHY ROOM', 256, 50); }
  const signT = new THREE.CanvasTexture(signC); signT.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.19), new THREE.MeshBasicMaterial({ map: signT, toneMapped: false })); sign.rotation.y = Math.PI / 2; sign.position.set(X0 + 0.11, Y1 + 0.36, ZC); g.add(sign);
  const leaves = [];
  for (const s of [-1, 1]) {                                  // hinged at the outer edges; s=-1 the near (z low) leaf, s=1 the far one
    const hinge = new THREE.Group(); hinge.position.set(X0 + 0.01, 0, s < 0 ? Z0 + 0.03 : Z1 - 0.03); g.add(hinge);
    const w = (Z1 - Z0) / 2 - 0.03, leaf = new THREE.Mesh(new THREE.BoxGeometry(0.06, Y1 - Y0, w), wood); leaf.position.set(0, (Y0 + Y1) / 2, (s < 0 ? 1 : -1) * w / 2); hinge.add(leaf);
    for (let k = 0; k < 3; k++) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.014, w * 0.84), brass); rail.position.set(0.004, Y0 + 0.5 + k * 0.7, (s < 0 ? 1 : -1) * w / 2); hinge.add(rail); }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 14, 10), brass); knob.position.set(0.06, 0.2, (s < 0 ? 1 : -1) * (w - 0.08)); hinge.add(knob);
    leaves.push({ hinge, sign: s });
  }
  const spill = glowPlane(2.6, 2.0, [255, 200, 120], 0, { floor: true }); spill.position.set(X0 + 1.1, Y0 + 0.03, ZC); g.add(spill);      // a soft pool of light on the floor (it fades to nothing at its edges, so no hard-edged patch)
  // ---- furnishing: a runner down the passage, brass sconces along both walls, a ceiling lamp; outside, a rug in front of the door, flanking lamps and a plant
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const runnerT = cv(128, 256, (c, w, h) => { c.fillStyle = '#4a0f18'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9a24a'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); c.lineWidth = 2; c.strokeRect(16, 16, w - 32, h - 32); c.fillStyle = 'rgba(217,177,92,.4)'; for (let y = 40; y < h - 20; y += 36) { c.beginPath(); c.moveTo(w / 2, y - 10); c.lineTo(w / 2 + 9, y); c.lineTo(w / 2, y + 10); c.lineTo(w / 2 - 9, y); c.fill(); } });
  const runner = new THREE.Mesh(new THREE.PlaneGeometry(1.8, Z1 - Z0 - 0.16), new THREE.MeshBasicMaterial({ map: runnerT, toneMapped: false })); runner.rotation.x = -Math.PI / 2; runner.rotation.z = Math.PI / 2; runner.position.set(X0 - 0.9, Y0 + 0.022, ZC); runner.material.polygonOffset = true; runner.material.polygonOffsetFactor = -2; runner.material.polygonOffsetUnits = -2; g.add(runner);
  const glowS = cv(64, 64, (c, w, h) => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,150,.95)'); gr.addColorStop(0.4, 'rgba(255,190,110,.3)'); gr.addColorStop(1, 'rgba(255,180,90,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  const sconce = (x, y, z, facing) => { const sg = new THREE.Group(); sg.position.set(x, y, z); sg.rotation.y = facing; g.add(sg); const bp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.08), brass); sg.add(bp); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.13, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide, toneMapped: false })); sh.position.set(0.07, 0.05, 0); sg.add(sh); const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: glowS, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); gl.position.set(0.1, 0.06, 0); gl.rotation.y = Math.PI / 2; sg.add(gl); };
  for (const dx of [0.45, 1.35]) { sconce(X0 - dx, 0.62, Z0 + 0.04, 0); sconce(X0 - dx, 0.62, Z1 - 0.04, Math.PI); }
  { const rail = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.03, 0.03), brass); rail.position.set(X0 - 0.9, -0.1, Z0 + 0.02); g.add(rail); const rail2 = rail.clone(); rail2.position.z = Z1 - 0.02; g.add(rail2); }
  const outRugT = cv(256, 256, (c, w, h) => { c.fillStyle = '#4a0f18'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c9a24a'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16); c.lineWidth = 3; c.strokeRect(24, 24, w - 48, h - 48); c.fillStyle = 'rgba(217,177,92,.45)'; c.beginPath(); c.arc(w / 2, h / 2, 40, 0, 7); c.fill(); });
  const outRug = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.6), new THREE.MeshStandardMaterial({ map: outRugT, roughness: 0.95 })); outRug.rotation.x = -Math.PI / 2; outRug.rotation.z = Math.PI / 2; outRug.position.set(X0 + 1.0, Y0 + 0.022, ZC); outRug.material.polygonOffset = true; outRug.material.polygonOffsetFactor = -3; outRug.material.polygonOffsetUnits = -3; g.add(outRug);
  { const lampOut = (z) => { const lg = new THREE.Group(); lg.position.set(X0 + 0.14, 0.55, z); g.add(lg); const bp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.07), brass); lg.add(bp); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.15, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide, toneMapped: false })); sh.position.set(0.06, 0.04, 0); lg.add(sh); const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: glowS, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); gl.position.set(0.08, 0.04, 0); gl.rotation.y = Math.PI / 2; lg.add(gl); }; lampOut(Z0 - 0.3); lampOut(Z1 + 0.3); }
  { const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.4, 20), new THREE.MeshPhysicalMaterial({ color: 0x14302a, roughness: 0.25, clearcoat: 0.9 })); pot.position.set(X0 + 0.34, Y0 + 0.2, Z1 + 0.42); g.add(pot);
    const lf = new THREE.SphereGeometry(1, 10, 6), gm = new THREE.MeshStandardMaterial({ color: 0x24683c, roughness: 0.55 }); for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, tilt = 0.5 + (k % 3) * 0.2, len = 0.5 + (k % 4) * 0.08, l = new THREE.Mesh(lf, gm); l.scale.set(0.05, len * 0.5, 0.014); const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)); l.position.set(X0 + 0.34, Y0 + 0.4, Z1 + 0.42).addScaledVector(dir, len * 0.5); l.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(l); } }
  const api = { group: g, open: 0, spill, setOpen(k) { this.open = k; const a = k * 1.75; for (const l of leaves) l.hinge.rotation.y = l.sign < 0 ? -a : a; spill.material.opacity = 0.5 * k; } };
  return api;
}

export function buildRoom({ club = true } = {}) {
  const g = new THREE.Group(); g.name = 'room';
  // everything the overhead camera can't see lives in `dress`, so gameplay doesn't draw it
  const dress = new THREE.Group(); dress.name = 'dressing'; g.add(dress);

  // --- floor
  const floorTex = woodTexture({ w: 1024, h: 1024, base: '#150a05', dark: '#060201', light: '#2a150a', seed: 51, repeat: [6, 6] });
  // the floor has a rectangular opening (for the Midnight Rail hatch); uv are set by hand so the planks run across it as before
  const floorShape = new THREE.Shape(); floorShape.moveTo(-8, -7); floorShape.lineTo(8, -7); floorShape.lineTo(8, 7); floorShape.lineTo(-8, 7); floorShape.closePath();
  { const hole = new THREE.Path(), a = HATCH.x0 - 1, b = HATCH.x1 - 1, c = -HATCH.z1, d = -HATCH.z0; hole.moveTo(a, c); hole.lineTo(a, d); hole.lineTo(b, d); hole.lineTo(b, c); hole.closePath(); if (club) floorShape.holes.push(hole); }
  const floorGeo = new THREE.ShapeGeometry(floorShape); { const pos = floorGeo.attributes.position, uv = new Float32Array(pos.count * 2); for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) + 8) / 16; uv[i * 2 + 1] = (pos.getY(i) + 7) / 14; } floorGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  const floor = new THREE.Mesh(floorGeo, new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.45, metalness: 0.05, color: 0x55484a }));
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
  // the west wall has a doorway in it (to the Trophy Room), at z 2.82 .. 3.98: a plane with a rectangular hole, mapped like the plain wall was
  const west = (() => {
    const sh = new THREE.Shape(); sh.moveTo(-7, -2); sh.lineTo(7, -2); sh.lineTo(7, 2); sh.lineTo(-7, 2); sh.lineTo(-7, -2);
    const hole = new THREE.Path(); hole.moveTo(-3.98, -2); hole.lineTo(-2.82, -2); hole.lineTo(-2.82, 0.15); hole.lineTo(-3.98, 0.15); hole.lineTo(-3.98, -2); sh.holes.push(hole);
    const geo = new THREE.ShapeGeometry(sh), pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 7) / 14, (pos.getY(i) + 2) / 4);
    const m = new THREE.Mesh(geo, wallMat); m.rotation.y = Math.PI / 2; m.position.set(-5.2, 1.2, 0); dress.add(m); return m;
  })();
  void west;
  const trophyDoor = buildTrophyDoor(); dress.add(trophyDoor.group);
  const clubEntrance = club ? buildClubEntrance() : null; if (clubEntrance) dress.add(clubEntrance.group);
  const south = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), wallMat); south.rotation.y = Math.PI; south.position.set(1, 1.2, 4.6); dress.add(south);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), mat(0x050807, 0.9)); ceiling.rotation.x = Math.PI / 2; ceiling.position.set(1, 3.2, 0); ceiling.userData.ceiling = true; dress.add(ceiling);
  // wainscot rail + brass trim along the north wall
  const trim = new THREE.Mesh(new THREE.BoxGeometry(16, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: 0x7a5a2c, metalness: 0.9, roughness: 0.4 })); trim.position.set(1, 0.5, -2.68); dress.add(trim);

  // --- east: window wall with warm bokeh lights beyond
  // The window wall looks out over a city at night: a haze-lit sky with a moon, three layers of skyline (lit windows, a neon sign, an art-deco
  // tower with red beacons), a bridge and a river that mirrors the lights, rain on the glass and the window bars in front. The beacons blink and
  // cars cross the bridge (sprites, see `cityTick`).
  const city = { beacons: [], cars: [], sprites: [], t: 0 };
  const winTex = canvasTex(2048, 1024, (c, w, h) => {
    let seed = 20241; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const HZ = h * 0.78, lights = [];
    const sky = c.createLinearGradient(0, 0, 0, HZ); sky.addColorStop(0, '#03050c'); sky.addColorStop(0.42, '#0a1530'); sky.addColorStop(0.74, '#27294c'); sky.addColorStop(1, '#7a5456');
    c.fillStyle = sky; c.fillRect(0, 0, w, HZ);
    for (let k = 0; k < 220; k++) { c.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.5})`; const r = rnd() < 0.1 ? 1.6 : 0.9; c.fillRect(rnd() * w, rnd() * HZ * 0.62, r, r); }
    { const mx = w * 0.8, my = h * 0.17; const hg = c.createRadialGradient(mx, my, 10, mx, my, 190); hg.addColorStop(0, 'rgba(210,225,255,0.55)'); hg.addColorStop(1, 'rgba(120,150,220,0)'); c.fillStyle = hg; c.fillRect(mx - 200, my - 200, 400, 400);
      c.fillStyle = '#f4f0df'; c.beginPath(); c.arc(mx, my, 34, 0, 7); c.fill(); c.fillStyle = 'rgba(190,195,205,0.35)'; for (const [dx, dy, r] of [[-9, -6, 9], [10, 8, 7], [-4, 14, 5]]) { c.beginPath(); c.arc(mx + dx, my + dy, r, 0, 7); c.fill(); } }
    // thin clouds catching the city glow
    for (let k = 0; k < 7; k++) { const cx = rnd() * w, cy = h * (0.3 + rnd() * 0.28), cw = 260 + rnd() * 420; const cg = c.createRadialGradient(cx, cy, 5, cx, cy, cw); cg.addColorStop(0, 'rgba(150,120,140,0.16)'); cg.addColorStop(1, 'rgba(150,120,140,0)'); c.save(); c.translate(cx, cy); c.scale(1, 0.14); c.translate(-cx, -cy); c.fillStyle = cg; c.beginPath(); c.arc(cx, cy, cw, 0, 7); c.fill(); c.restore(); }
    const layer = (col, minH, maxH, minW, maxW, wins, gap, beacons) => {
      let x = -20; while (x < w + 20) {
        const bw = minW + rnd() * (maxW - minW), bh = h * (minH + rnd() * (maxH - minH)), top = HZ - bh;
        c.fillStyle = col; c.fillRect(x, top, bw, bh + 4);
        const step = rnd() < 0.45; if (step) c.fillRect(x + bw * 0.18, top - bh * 0.13, bw * 0.64, bh * 0.13 + 2);                  // a stepped crown
        if (rnd() < 0.3) { c.fillRect(x + bw * 0.48, top - bh * 0.3, 3, bh * 0.3); if (beacons && rnd() < 0.7) city.beacons.push([(x + bw * 0.48 + 1.5) / w, (top - bh * 0.3) / h]); }
        if (wins) { const cw = wins.w, ch = wins.h; for (let yy = top + 8; yy < HZ - 4; yy += ch + gap) for (let xx = x + 6; xx < x + bw - cw - 4; xx += cw + gap) { if (rnd() > wins.p) continue; const r = rnd(); const col2 = r < 0.6 ? '255,214,140' : r < 0.85 ? '170,210,255' : '255,160,90'; const a = 0.35 + rnd() * 0.55; c.fillStyle = `rgba(${col2},${a})`; c.fillRect(xx, yy, cw, ch); if (a > 0.7) lights.push([xx + cw / 2, yy + ch / 2, col2]); } }
        x += bw + (rnd() < 0.4 ? 2 + rnd() * 8 : 0);
      }
    };
    layer('#142038', 0.1, 0.26, 36, 80, { w: 3, h: 4, p: 0.28 }, 5, false);
    const haze = c.createLinearGradient(0, HZ - h * 0.2, 0, HZ); haze.addColorStop(0, 'rgba(120,80,90,0)'); haze.addColorStop(1, 'rgba(150,100,100,0.32)'); c.fillStyle = haze; c.fillRect(0, HZ - h * 0.2, w, h * 0.2);
    layer('#0b1326', 0.16, 0.42, 56, 120, { w: 5, h: 7, p: 0.34 }, 6, true);
    // an art-deco tower: stepped, lit in bands, topped with a spire and a beacon
    { const tx = w * 0.3, tw = 120; let ty = HZ; const tiers = [[1, 0.2], [0.78, 0.13], [0.58, 0.12], [0.4, 0.1], [0.24, 0.08]];
      for (const [f, th] of tiers) { const bw = tw * f, bh = h * th; c.fillStyle = '#080e1d'; c.fillRect(tx - bw / 2, ty - bh, bw, bh + 1); c.fillStyle = 'rgba(255,205,130,0.85)'; c.fillRect(tx - bw / 2, ty - bh, bw, 3); for (let xx = tx - bw / 2 + 8; xx < tx + bw / 2 - 8; xx += 10) for (let yy = ty - bh + 10; yy < ty - 6; yy += 13) if (rnd() < 0.55) { c.fillStyle = `rgba(255,214,150,${0.4 + rnd() * 0.5})`; c.fillRect(xx, yy, 5, 7); } ty -= bh; }
      c.fillStyle = '#080e1d'; c.fillRect(tx - 2, ty - h * 0.1, 4, h * 0.1); city.beacons.push([tx / w, (ty - h * 0.1) / h]); const sg = c.createRadialGradient(tx, ty, 2, tx, ty, 70); sg.addColorStop(0, 'rgba(255,220,160,0.4)'); sg.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = sg; c.fillRect(tx - 70, ty - 70, 140, 140); }
    layer('#060a14', 0.08, 0.24, 90, 200, { w: 7, h: 9, p: 0.2 }, 9, false);
    // neon signs on the nearest roofs
    for (const [sx, sy, sw, col] of [[w * 0.58, h * 0.6, 120, '255,70,150'], [w * 0.12, h * 0.64, 90, '70,220,255'], [w * 0.9, h * 0.62, 100, '255,170,60']]) { const ng = c.createRadialGradient(sx + sw / 2, sy + 12, 4, sx + sw / 2, sy + 12, sw); ng.addColorStop(0, `rgba(${col},0.5)`); ng.addColorStop(1, `rgba(${col},0)`); c.fillStyle = ng; c.fillRect(sx - sw / 2, sy - sw, sw * 2, sw * 2); c.fillStyle = `rgba(${col},0.95)`; c.fillRect(sx, sy, sw, 7); c.fillRect(sx, sy + 14, sw * 0.7, 5); }
    // a bridge with its lamp posts
    { const by = HZ + 6; c.fillStyle = '#05080f'; c.fillRect(0, by, w * 0.42, 9); for (let xx = 0; xx < w * 0.42; xx += 38) { c.fillStyle = '#05080f'; c.fillRect(xx, by - 20, 2, 20); c.fillStyle = 'rgba(255,225,170,0.95)'; c.fillRect(xx - 1, by - 22, 4, 4); lights.push([xx + 1, by - 20, '255,225,170']); }
      c.strokeStyle = '#05080f'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, by - 30); c.quadraticCurveTo(w * 0.21, by - 105, w * 0.42, by - 30); c.stroke(); city.road = [0, w * 0.42 / w, (by + 3) / h]; }
    // the river: dark water that mirrors the lights in broken, rippling streaks
    const wat = c.createLinearGradient(0, HZ, 0, h); wat.addColorStop(0, '#16172c'); wat.addColorStop(0.3, '#0a1020'); wat.addColorStop(1, '#04060c'); c.fillStyle = wat; c.fillRect(0, HZ + 12, w, h - HZ);
    for (const [lx, ly, col] of lights) { const len = 20 + rnd() * 90; for (let yy = HZ + 14, k = 0; yy < HZ + 14 + len; yy += 6, k++) { const a = 0.32 * (1 - (yy - HZ) / (len + 14)) * (k % 3 === 2 ? 0.4 : 1); c.fillStyle = `rgba(${col},${a})`; c.fillRect(lx - 1.5 + Math.sin(yy * 0.35 + lx) * 2.2, yy, 3, 3); } }
    c.fillStyle = 'rgba(8,10,18,0.5)'; c.fillRect(0, HZ, w, 12);
    // rain on the glass: faint streaks and a few beads of water
    c.strokeStyle = 'rgba(170,195,230,0.13)'; c.lineWidth = 1.2; for (let k = 0; k < 190; k++) { const x = rnd() * w, y = rnd() * h, l = 14 + rnd() * 44; c.beginPath(); c.moveTo(x, y); c.lineTo(x - l * 0.12, y + l); c.stroke(); }
    for (let k = 0; k < 70; k++) { const x = rnd() * w, y = rnd() * h, r = 1.6 + rnd() * 3.2; c.fillStyle = 'rgba(200,220,255,0.12)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.3, 0, 7); c.fill(); }
    // the window bars
    c.strokeStyle = '#17110b'; c.lineWidth = 12;
    for (let x = 0; x <= w; x += w / 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += h / 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = 'rgba(210,160,80,0.22)'; c.lineWidth = 2; for (let x = 7; x <= w; x += w / 8) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  });
  winTex.anisotropy = 4;
  const windows = new THREE.Mesh(new THREE.PlaneGeometry(9, 3), new THREE.MeshBasicMaterial({ map: winTex, toneMapped: false }));
  windows.rotation.y = -Math.PI / 2; windows.position.set(8.6, 1.2, -0.6); dress.add(windows);
  { // blinking beacons and cars on the bridge, laid over the picture (u across the 9 m window along z, v down its 3 m height)
    const uz = (u) => -0.6 - 4.5 + u * 9, vy = (v) => 1.2 + 1.5 - v * 3, glow = bokehSprite();
    for (const [u, v] of city.beacons) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xff3030, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); sp.position.set(8.55, vy(v), uz(u)); sp.scale.setScalar(0.16); dress.add(sp); sp.userData.ph = Math.random() * 6; city.sprites.push(sp); }
    if (city.road) { const [u0, u1, v] = city.road; for (let k = 0; k < 8; k++) { const dir = k % 2 ? -1 : 1, sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: dir > 0 ? 0xfff0c8 : 0xff4a3a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 })); sp.scale.setScalar(0.09); sp.position.set(8.55, vy(v) + (dir > 0 ? 0.012 : -0.004), uz(u0)); dress.add(sp); city.cars.push({ sp, u0, u1, v, dir, x: Math.random(), sp_: 0.012 + Math.random() * 0.012 }); } }
  }
  const cityTick = (dt) => {
    city.t += dt; const uz = (u) => -0.6 - 4.5 + u * 9;
    city.sprites.forEach((sp) => { const k = (city.t * 0.9 + sp.userData.ph) % 2.4; sp.material.opacity = k < 0.35 ? Math.sin((k / 0.35) * Math.PI) * 0.95 : 0; });
    for (const car of city.cars) { car.x = (car.x + dt * car.sp_ * 1.4) % 1; const u = car.dir > 0 ? car.u0 + (car.u1 - car.u0) * car.x : car.u1 - (car.u1 - car.u0) * car.x; car.sp.position.z = uz(u); car.sp.material.opacity = 0.85 * Math.min(1, car.x * 8, (1 - car.x) * 8); }
  };
  const eastWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), mat(0x05100f, 0.9)); eastWall.rotation.y = -Math.PI / 2; eastWall.position.set(8.7, 1.2, 0); dress.add(eastWall);
  // walnut-panelled pier on the south-east side holds the cue rack
  const pier = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4, 2.2), new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 1024, dir: 'y', seed: 66, repeat: [1, 2] }), roughness: 0.4, clearcoat: 0.4 }));
  pier.position.set(8.1, 1.2, 2.5); dress.add(pier);
  const rack = buildCueRack(6); rack.rotation.y = -Math.PI / 2; rack.position.set(7.96, FLOOR_Y + 0.4, 2.5); dress.add(rack);

  // --- lamps over the main table (and a pair over the second table)
  const lamps = [];
  for (const [x, y, z, r, intensity] of [[-1.2, 1.15, -1.25, 0.2, 0.5], [1.2, 1.15, -1.25, 0.2, 0.5], [3.5, 2.15, -1.9, 0.2, 0.3], [4.45, 2.15, -1.9, 0.2, 0.3]]) {
    const l = buildLamp({ radius: r, height: r * 0.8, drop: 3.2 - y, intensity }); l.position.set(x, y, z); lamps.push(l); g.add(l);
  }
  const hanging = lamps.slice(0, 2);

  // --- seating area against the north wall
  const sofa = buildSofa(); sofa.position.set(0.55, FLOOR_Y, -2.15); dress.add(sofa);
  const side = buildSideTable(); side.position.set(-0.75, FLOOR_Y, -2.2); dress.add(side);
  const plant = buildPlant(0.95); plant.position.set(-1.25, FLOOR_Y, -2.35); dress.add(plant);
  const plant2 = buildPlant(0.8); plant2.position.set(6.5, FLOOR_Y, -2.2); dress.add(plant2);
  const rack2 = buildCueRack(5); rack2.position.set(1.75, FLOOR_Y + 0.55, -2.64); dress.add(rack2);
  const pic = buildPicture(0.9, 1.15, 'rack'); pic.position.set(-0.2, 0.95, -2.66); dress.add(pic);
  const pic2 = buildPicture(1.0, 0.8, 'lone'); pic2.position.set(-4.0, 0.9, -2.66); dress.add(pic2);
  const second = buildSecondTable(); second.position.set(4.3, FLOOR_Y + 0.82, -1.0); dress.add(second);

  // --- the Daily Challenge wall: the north wall behind the back table. The camera glides here from the main menu and the board hangs
  // on it. A deep teal feature wall between brass pilasters over a raised-panel walnut wainscot, a brass sconce each side, a framed
  // photo and a cue rack. The light pools are painted into the wall texture.
  {
    const X0 = 4.2, zW = -2.685, brass = BRASS(), room = 1;           // room = +1: "toward the room" is +z on this wall
    const tealTex = canvasTex(2048, 1024, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#04201e'); g.addColorStop(0.45, '#0d4a44'); g.addColorStop(1, '#0a3834'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 22) { c.fillStyle = (x / 22) % 4 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.025)'; c.fillRect(x, 0, 5, h); }       // fine vertical fluting
      const pool = (u, v, rx, ry, a, col = '255,170,80') => { c.save(); c.translate(u * w, v * h); c.scale(1, ry / rx); const r = c.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, `rgba(${col},${a})`); r.addColorStop(1, `rgba(${col},0)`); c.fillStyle = r; c.beginPath(); c.arc(0, 0, rx, 0, 6.3); c.fill(); c.restore(); };
      const span = 4.6;                                                                                                                                      // metres of wall in this texture
      for (const u of [0.5 - 1.32 / span, 0.5 + 1.32 / span]) { pool(u, 0.56, 300, 420, 0.4); pool(u, 0.52, 100, 140, 0.22, '255,215,140'); }
      pool(0.5, 0.62, 640, 360, 0.2, '255,190,110');
      const vg = c.createLinearGradient(0, 0, 0, h); vg.addColorStop(0, 'rgba(0,0,0,0.55)'); vg.addColorStop(0.35, 'rgba(0,0,0,0)'); vg.addColorStop(0.9, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.4)'); c.fillStyle = vg; c.fillRect(0, 0, w, h);
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.7), new THREE.MeshBasicMaterial({ map: tealTex, toneMapped: false })); wall.position.set(X0, 0.5 + 1.35, zW); dress.add(wall);
    // brass-lined pilasters at the edges of the feature wall (and a walnut one either end to hide the seam), a wainscot cap and a raised-panel wainscot
    for (const sx of [-1, 1]) {
      for (const [dx, w] of [[1.74, 0.09], [2.3, 0.14]]) { const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 2.7, 0.03), new THREE.MeshStandardMaterial({ color: 0x3a1a0c, roughness: 0.5 })); strip.position.set(X0 + sx * dx, 1.85, zW + room * 0.02); dress.add(strip); }
      for (const dx of [-0.05, 0.05]) { const line = new THREE.Mesh(new THREE.BoxGeometry(0.008, 2.7, 0.012), brass); line.position.set(X0 + sx * 1.74 + dx, 1.85, zW + room * 0.04); dress.add(line); }
    }
    const woodM = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 74, repeat: [1, 1] }), roughness: 0.42, clearcoat: 0.5 });
    const cap = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.07, 0.08), woodM); cap.position.set(X0, 0.52, zW + room * 0.04); dress.add(cap);
    const capBrass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.012, 0.012), brass); capBrass.position.set(X0, 0.555, zW + room * 0.085); dress.add(capBrass);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.04), new THREE.MeshStandardMaterial({ color: 0x24100a, roughness: 0.55 })); base.position.set(X0, 0.25, zW + room * 0.02); dress.add(base);
    for (let i = -2; i <= 2; i++) {
      const pm = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.36, 0.03), woodM); pm.position.set(X0 + i * 0.95, 0.27, zW + room * 0.05); dress.add(pm);
      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.8, 0.36, 0.03)), new THREE.LineBasicMaterial({ color: 0xb98d3a })); edge.position.copy(pm.position); dress.add(edge);
    }
    for (const sx of [-1, 1]) {
      const sc = buildSconce(); sc.position.set(X0 + sx * 1.32, 1.68, zW + room * 0.015); dress.add(sc);
      const gp = glowPlane(1.0, 1.0, [255, 175, 85], 0.3); gp.position.set(X0 + sx * 1.32, 1.6, zW + room * 0.05); dress.add(gp);
    }
    const pic = buildPicture(0.46, 0.58, 'lone'); pic.position.set(X0 - 1.34, 1.1, zW + room * 0.05); dress.add(pic);
    const rackS = buildCueRack(4); rackS.scale.setScalar(0.62); rackS.position.set(X0 + 1.5, 0.3, zW + room * 0.03); dress.add(rackS);
  }

  // --- the Career wall: the west wall, directly behind the main-menu camera
  const careerWall = buildCareerWall(); careerWall.rotation.y = Math.PI / 2; careerWall.position.set(-5.185, 0, 0); dress.add(careerWall);

  // warm washes on the panelling around the lamps
  for (const [x, w] of [[-1.2, 2.4], [1.2, 2.4], [-0.75, 1.4]]) { const gp = glowPlane(w, 1.7, [255, 160, 70], 0.55); gp.position.set(x, 1.0, -2.66); dress.add(gp); }
  { const gp = glowPlane(4.2, 2.4, [255, 150, 60], 0.28); gp.position.set(0.2, 0.8, -2.66); dress.add(gp); }

  // --- background glints: distant warm lights (read as bokeh once the lens blurs them)
  const sprite = new THREE.SpriteMaterial({ map: bokehSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 });
  for (let i = 0; i < 26; i++) { const s = new THREE.Sprite(sprite); s.position.set(6 + Math.random() * 2, -0.3 + Math.random() * 2.2, -4 + Math.random() * 6); s.scale.setScalar(0.05 + Math.random() * 0.1); dress.add(s); }

  return { group: g, dress, floorBase, art, life, tick: cityTick, bgMeta: BG_META.walnut, lamps, hanging, sofa, side, plant, pictures: [pic, pic2], second, trophyDoor, clubEntrance, careerWall, shell: { north, west, south, ceiling } };
}

/**
 * The Career wall, a small Hall of Fame on the west wall (directly behind the main-menu camera) with the Career board hung in the middle.
 * Built facing +z in its own space (the caller turns it to face east). It is its own room, not a copy of the Daily wall: a midnight-blue
 * wall with a gold lattice, two lit glass trophy cabinets (cups, a golden 8-ball, medals on ribbons) either side of the board, brass picture
 * lights washing the board, and a dark marble base with a brass kick rail.
 */
export function buildCareerWall() {
  const g = new THREE.Group(); g.name = 'careerwall';
  const brass = BRASS(), span = 4.8;
  const gold = new THREE.MeshStandardMaterial({ color: 0xe6b84c, metalness: 1, roughness: 0.24 }), silver = new THREE.MeshStandardMaterial({ color: 0xd5dce2, metalness: 1, roughness: 0.22 }), bronze = new THREE.MeshStandardMaterial({ color: 0xb86c34, metalness: 1, roughness: 0.3 });
  // the wall: midnight blue with a fine gold diamond lattice, a warm pool of light behind the board and darker edges
  const tex = canvasTex(2048, 1708, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#060b16'); gr.addColorStop(0.5, '#0f1c33'); gr.addColorStop(1, '#0a1426'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(217,177,92,0.13)'; c.lineWidth = 1.5; const st = 64;
    for (let k = -h; k < w + h; k += st) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); c.beginPath(); c.moveTo(k, h); c.lineTo(k + h, 0); c.stroke(); }
    c.fillStyle = 'rgba(217,177,92,0.10)'; for (let x = 0; x < w; x += st) for (let y = 0; y < h; y += st) { c.beginPath(); c.arc(x + st / 2, y + st / 2, 2.2, 0, 7); c.fill(); }
    const pool = (u, v, rx, ry, a, col) => { c.save(); c.translate(u * w, v * h); c.scale(1, ry / rx); const r = c.createRadialGradient(0, 0, 0, 0, 0, rx); r.addColorStop(0, `rgba(${col},${a})`); r.addColorStop(1, `rgba(${col},0)`); c.fillStyle = r; c.beginPath(); c.arc(0, 0, rx, 0, 7); c.fill(); c.restore(); };
    pool(0.5, 0.57, 760, 460, 0.3, '255,196,120');
    for (const u of [0.5 - 1.62 / span, 0.5 + 1.62 / span]) pool(u, 0.48, 260, 560, 0.22, '255,215,150');
    const vg = c.createLinearGradient(0, 0, 0, h); vg.addColorStop(0, 'rgba(0,0,0,0.6)'); vg.addColorStop(0.3, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)'); c.fillStyle = vg; c.fillRect(0, 0, w, h);
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(span, 4), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); wall.position.set(0, 1.2, 0); g.add(wall);
  // a dark marble base with a brass kick rail and a brass cap line
  const base = new THREE.Mesh(new THREE.BoxGeometry(span, 1.22, 0.05), new THREE.MeshStandardMaterial({ color: 0x241a16, roughness: 0.5, metalness: 0.1, emissive: 0x120c08 })); base.position.set(0, -0.19, 0.025); g.add(base);
  for (const y of [-0.77, 0.43]) { const r = new THREE.Mesh(new THREE.BoxGeometry(span, 0.018, 0.02), brass); r.position.set(0, y, 0.055); g.add(r); }
  const post = (x) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4, 20), new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.45, metalness: 0.3 })); p.position.set(x, 1.2, 0.1); g.add(p); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.04, 20), brass); cap.position.set(x, 0.46, 0.1); g.add(cap); };
  post(-2.4); post(2.4);
  // --- trophies
  const cupGeo = (() => { const pts = [[0, 0], [0.048, 0], [0.052, 0.012], [0.03, 0.022], [0.011, 0.045], [0.011, 0.088], [0.03, 0.108], [0.05, 0.124], [0.066, 0.17], [0.062, 0.225], [0.054, 0.236]].map(([x, y]) => new THREE.Vector2(x, y)); return new THREE.LatheGeometry(pts, 28); })();
  const handleGeo = new THREE.TorusGeometry(0.036, 0.0065, 8, 18, Math.PI);
  const cup = (m, s) => { const c = new THREE.Group(); const body = new THREE.Mesh(cupGeo, m); c.add(body); for (const sx of [-1, 1]) { const h = new THREE.Mesh(handleGeo, m); h.position.set(sx * 0.06, 0.17, 0); h.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2; c.add(h); } c.scale.setScalar(s); return c; };
  const ballTrophy = (s) => { const c = new THREE.Group(); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 20), new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.4 })); st.position.y = 0.015; c.add(st); const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 18), gold); b.position.y = 0.09; c.add(b); const dot = new THREE.Mesh(new THREE.CircleGeometry(0.024, 20), new THREE.MeshStandardMaterial({ color: 0x14100a, roughness: 0.4 })); dot.position.set(0, 0.09, 0.0595); c.add(dot); c.scale.setScalar(s); return c; };
  const medal = (rib, m) => { const c = new THREE.Group(); const r = new THREE.Mesh(new THREE.PlaneGeometry(0.026, 0.07), new THREE.MeshStandardMaterial({ color: rib, roughness: 0.6 })); r.position.y = 0.065; c.add(r); const d = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.006, 22), m); d.rotation.x = Math.PI / 2; c.add(d); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 6, 20), m); ring.position.z = 0.004; c.add(ring); return c; };
  // --- a sideboard under the board, in the middle between the cabinets: walnut body with three doors, a thick top, and the club's trophies along it
  {
    const wal = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 95, repeat: [2, 1] }), roughness: 0.42, clearcoat: 0.5, emissive: 0x140a06 });
    const FY0 = -0.8, topY = 0.05, SW = 2.3, SD = 0.42;
    const box = (m, w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
    box(new THREE.MeshStandardMaterial({ color: 0x120a07, roughness: 0.5, emissive: 0x080403 }), SW - 0.04, 0.09, SD - 0.04, 0, FY0 + 0.045, (SD - 0.04) / 2 + 0.02);                 // plinth
    box(wal, SW, topY - FY0 - 0.14, SD, 0, (topY + FY0 + 0.09) / 2, SD / 2 + 0.02);                                                                                  // body
    box(wal, SW + 0.08, 0.05, SD + 0.05, 0, topY - 0.005, (SD + 0.05) / 2 + 0.02);                                                                                    // the top, overhanging
    box(brass, SW + 0.085, 0.01, SD + 0.055, 0, topY + 0.026, (SD + 0.05) / 2 + 0.02);
    for (let i = -1; i <= 1; i++) {
      box(new THREE.MeshStandardMaterial({ color: 0x2a1209, roughness: 0.5, emissive: 0x100804 }), 0.66, topY - FY0 - 0.3, 0.012, i * 0.74, (topY + FY0 + 0.05) / 2, SD + 0.026);
      const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 10), brass); pull.position.set(i * 0.74, topY - 0.17, SD + 0.05); g.add(pull);
    }
    for (const [x, m, s] of [[-0.8, gold, 0.8], [-0.52, silver, 0.62], [0.52, bronze, 0.62], [0.8, gold, 0.8]]) { const c = cup(m, s); c.position.set(x, topY + 0.021, 0.2); g.add(c); }
    const bt = ballTrophy(0.95); bt.position.set(0, topY + 0.021, 0.22); g.add(bt);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(SW + 0.8, 1.0), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c, w, h) => { const r = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,0.7)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, toneMapped: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.set(0, FY0 + 0.006, 0.3); g.add(blob);
  }

  // --- a freestanding display cabinet: it stands on the floor against the wall. A walnut plinth and closed doors below, solid side panels, a
  // glass-fronted case above with three glass shelves resting on the sides, a lit cornice, and the trophies standing on the shelves.
  const walnut = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 93, repeat: [1, 1] }), roughness: 0.42, clearcoat: 0.5 });
  const FY = -0.8;
  const cabinet = (seed) => {
    const c = new THREE.Group(), W = 0.72, D = 0.3, T = 0.04, lowTop = 0.18, caseTop = 1.84;
    const add = (m, w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); c.add(b); return b; };
    add(new THREE.MeshStandardMaterial({ color: 0x120a07, roughness: 0.5 }), W + 0.04, 0.09, D + 0.04, 0, FY + 0.045, (D + 0.04) / 2);                            // plinth on the floor
    add(brass, W + 0.045, 0.012, D + 0.045, 0, FY + 0.095, (D + 0.04) / 2);
    add(walnut, W, lowTop - FY - 0.1, D, 0, (lowTop + FY + 0.1) / 2, D / 2);                                                                                        // the closed lower cabinet
    for (const sx of [-1, 1]) {                                                                                                                                     // two doors with raised panels and brass pulls
      add(new THREE.MeshStandardMaterial({ color: 0x2a1209, roughness: 0.5 }), W / 2 - 0.07, lowTop - FY - 0.3, 0.012, sx * (W / 4), (lowTop + FY + 0.1) / 2, D + 0.006);
      const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.1, 10), brass); pull.position.set(sx * 0.035, (lowTop + FY + 0.1) / 2 + 0.2, D + 0.03); c.add(pull);
    }
    add(brass, W + 0.03, 0.016, D + 0.03, 0, lowTop + 0.004, D / 2 + 0.005);                                                                                       // brass cap between the doors and the case
    add(new THREE.MeshBasicMaterial({ color: 0x0f3a3a, toneMapped: false }), W - 2 * T, caseTop - lowTop, 0.01, 0, (caseTop + lowTop) / 2, 0.006);                 // dark teal back
    for (const sx of [-1, 1]) add(walnut, T, caseTop - lowTop, D, sx * (W / 2 - T / 2), (caseTop + lowTop) / 2, D / 2);                                              // solid side panels
    add(walnut, W + 0.08, 0.1, D + 0.05, 0, caseTop + 0.05, (D + 0.05) / 2);                                                                                        // cornice
    add(brass, W + 0.09, 0.012, D + 0.06, 0, caseTop + 0.105, (D + 0.05) / 2);
    add(new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false }), W - 2 * T - 0.02, 0.012, 0.03, 0, caseTop - 0.012, D - 0.07);                         // the light strip under the cornice
    const glow = glowPlane(W * 1.3, 1.5, [255, 200, 120], 0.5); glow.position.set(0, (caseTop + lowTop) / 2 + 0.05, 0.05); c.add(glow);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 2 * T, caseTop - lowTop), new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.06, depthWrite: false, toneMapped: false })); glass.position.set(0, (caseTop + lowTop) / 2, D - 0.008); c.add(glass);
    const shelfY = [0.5, 0.97, 1.42];                                                                                                                              // tops of the three shelves
    shelfY.forEach((y, k) => {
      add(new THREE.MeshStandardMaterial({ color: 0xcfe0dc, transparent: true, opacity: 0.55, roughness: 0.15 }), W - 2 * T, 0.018, D - 0.02, 0, y - 0.009, D / 2);   // a glass shelf, resting on the side panels
      add(brass, W - 2 * T, 0.006, 0.01, 0, y + 0.001, D - 0.025);                                                                                                  // its brass front edge
      const items = (k + seed) % 3, z = 0.13;
      const put = (o, x, sc = 1) => { o.position.set(x, y, z); c.add(o); };
      if (items === 0) { put(cup(gold, 1.0), -0.15); put(cup(silver, 0.8), 0.12); }
      else if (items === 1) { put(ballTrophy(1.0), 0); put(cup(bronze, 0.62), -0.22); put(cup(silver, 0.62), 0.22); }
      else put(cup(gold, 1.25), 0);
      if (k < 2) for (const [mx, rib, m] of [[-0.22, 0xb02a2a, gold], [-0.075, 0x2a4fb0, silver], [0.075, 0x2a8a4a, bronze], [0.22, 0xb02a2a, gold]]) {              // medals hang from small brass pins on the back panel
        const md = medal(rib, m); md.position.set(mx, y + 0.3, 0.025); c.add(md);
        const pin = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), brass); pin.position.set(mx, y + 0.3 + 0.13, 0.016); c.add(pin);
      }
    });
    return c;
  };
  for (const [sx, seed] of [[-1, 0], [1, 1]]) {
    const cb = cabinet(seed); cb.position.set(sx * 1.66, 0, 0.012); g.add(cb);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), new THREE.MeshBasicMaterial({ map: canvasTex(128, 128, (c, w, h) => { const r = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); r.addColorStop(0, 'rgba(0,0,0,0.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = r; c.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false, toneMapped: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.set(sx * 1.66, FY + 0.006, 0.3); g.add(blob);                // a soft shadow on the floor under it
  }
  // --- picture lights over the board: a backplate screwed to the wall, an arm out to a long brass shade, a wash down the board
  for (const sx of [-0.62, 0.62]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.02), brass); plate.position.set(sx, 1.86, 0.02); g.add(plate);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 10), brass); arm.rotation.x = Math.PI / 2; arm.position.set(sx, 1.86, 0.13); g.add(arm);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.34, 16), brass); shade.rotation.z = Math.PI / 2; shade.position.set(sx, 1.86, 0.24); g.add(shade);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), brass); knob.position.set(sx, 1.86, 0.24); g.add(knob);
    const gp = glowPlane(1.0, 0.9, [255, 200, 120], 0.35); gp.position.set(sx, 1.5, 0.05); g.add(gp);
  }
  return g;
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
