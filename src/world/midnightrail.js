// The Midnight Rail: a club under the original room, in the SAME scene (no room swap): a hatch in the upstairs floor, a real staircase down a shaft,
// and a furnished hall with the Grand Table and the Inner Circle portrait wall. Everything is in world metres, below the upstairs floor (y = -0.8).
// Route helpers give the camera paths (see `World.goTo` with lists of points): one continuous move each way.

import * as THREE from 'three';
import { woodTexture, bokehSprite } from './textures.js';
import { buildTable } from './table3d.js';
import { dressClub } from './mrdetail.js';
import { canvasTex, buildRoom, buildLamp, buildPlant, buildSofa, buildSideTable, buildCueRack, buildSconce } from './room.js';

export const FLOOR_Y = -0.8;                      // the upstairs floor
export const HATCH = { x0: 2.0, x1: 3.2, z0: 2.5, z1: 4.1 };      // the opening in the upstairs floor (plan, metres)
export const STAIR = { x: 2.6, width: 1.3, zTop: 4.1, zBottom: -2.1, steps: 22 };
export const CLUB = { floorY: -5.2, height: 4.0, cx: 2.6, zMin: -9.4, zMax: -2.1, width: 13.9 };      // the upstairs room, carried down: 13.9 x 7.3 m
export const RUG = { x: 2.6, z: 3.3, w: 2.6, d: 2.0 };           // the carpet that slides off the hatch (upstairs, on clear floor)
const riseTotal = FLOOR_Y - CLUB.floorY;           // 4.4 m
/** The top surface of the stairs at depth z (a straight run from the hatch's south edge down to the club door). */
export const stairY = (z) => FLOOR_Y - Math.min(1, Math.max(0, (STAIR.zTop - z) / (STAIR.zTop - STAIR.zBottom))) * riseTotal;
export const GRAND = { x: 0.85, y: CLUB.floorY + 0.8, z: -6.7 };           // where the Grand Table's cloth sits

/** Camera route down the stairs: a point per metre of run, eye above the treads (low where the slab above is close). */
function stairPoints() {
  const zs = [4.2, 3.4, 2.4, 1.4, 0.4, -0.6, -1.6], out = [];
  for (const z of zs) { const slab = z < HATCH.z0 ? 0.9 : 1.15; out.push({ p: [STAIR.x, stairY(z) + slab, z], t: [STAIR.x, stairY(z - 2.2) + slab - 0.15, z - 2.2] }); }
  return out;
}
const HUB = { pos: [CLUB.cx, CLUB.floorY + 1.5, CLUB.zMax - 1.6], target: [CLUB.cx, CLUB.floorY + 1.55, CLUB.zMin] };
/** The way in: menu view -> round the table's south side -> over the hatch -> down the stairs -> the hub. Returns { pos, target } waypoint lists. */
export function routeIn() {
  const st = stairPoints();
  return {
    pos: [[-0.6, 0.75, 1.5], [1.4, 0.95, 3.0], [2.5, 0.85, 4.45], ...st.map((s) => s.p), [CLUB.cx, CLUB.floorY + 1.5, CLUB.zMax - 0.4]],
    target: [[0.4, 0.1, 2.6], [2.6, -0.5, 3.3], [2.6, -1.6, 2.2], ...st.map((s) => s.t), [CLUB.cx, CLUB.floorY + 1.4, CLUB.zMax - 6]],
  };
}
/** The way out: the same path backwards. */
export function routeOut() { const r = routeIn(); return { pos: r.pos.slice().reverse().slice(1), target: r.target.slice().reverse().slice(1) }; }
export const MR_VIEW_HUB = { pos: HUB.pos, target: HUB.target, fov: 56 };

const brass = () => new THREE.MeshStandardMaterial({ color: 0xd4a94a, metalness: 1, roughness: 0.28, emissive: 0x3a2608, emissiveIntensity: 0.6 });

/** The upstairs half: a rug that slides aside and two hatch leaves that swing up, over the opening cut in the floor (see room.js). */
export function buildClubEntrance() {
  const g = new THREE.Group(); g.name = 'club-entrance';
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#2a150a', dark: '#0a0402', light: '#4a2410', seed: 52, repeat: [1, 1] }), roughness: 0.4, clearcoat: 0.4 });
  const cx = (HATCH.x0 + HATCH.x1) / 2, cz = (HATCH.z0 + HATCH.z1) / 2, hw = (HATCH.x1 - HATCH.x0) / 2, hd = HATCH.z1 - HATCH.z0;
  const leaves = [];
  for (const s of [-1, 1]) {                       // hinged at the outer long edges, swing up and out
    const hinge = new THREE.Group(); hinge.position.set(cx + s * hw, FLOOR_Y + 0.012, cz); g.add(hinge);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.05, hd - 0.02), wood); leaf.position.set(-s * hw / 2, -0.02, 0); hinge.add(leaf);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.012, hd - 0.1), brass()); strip.position.set(-s * hw * 0.98, 0.006, 0); hinge.add(strip);
    leaves.push({ hinge, s });
  }
  // a brass frame round the opening
  const bm = brass(), fr = (w, d, x, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), bm); m.position.set(x, FLOOR_Y + 0.011, z); g.add(m); };
  fr(0.06, hd + 0.06, HATCH.x0 - 0.03, cz); fr(0.06, hd + 0.06, HATCH.x1 + 0.03, cz); fr(hw * 2, 0.06, cx, HATCH.z0 - 0.03); fr(hw * 2, 0.06, cx, HATCH.z1 + 0.03);
  // the carpet: deep violet with a gold border
  const c = document.createElement('canvas'); c.width = 512; c.height = 384; const x = c.getContext('2d');
  x.fillStyle = '#2a1238'; x.fillRect(0, 0, 512, 384); x.strokeStyle = '#c9a24a'; x.lineWidth = 10; x.strokeRect(14, 14, 484, 356); x.lineWidth = 3; x.strokeRect(34, 34, 444, 316);
  x.strokeStyle = 'rgba(201,162,74,.5)'; for (let r = 40; r < 150; r += 30) { x.beginPath(); x.arc(256, 192, r, 0, 7); x.stroke(); }
  x.fillStyle = '#c9a24a'; x.font = '700 70px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('MR', 256, 196);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(RUG.d, RUG.w), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));      // long side along x
  rug.rotation.x = -Math.PI / 2; rug.rotation.z = Math.PI / 2; rug.position.set(RUG.x, FLOOR_Y + 0.02, RUG.z); rug.receiveShadow = true; g.add(rug);
  const api = {
    group: g, open: 0, rug,
    /** 0 = rug over the shut hatch, 1 = rug slid aside and the hatch standing open. The rug moves first, then the leaves lift. */
    setOpen(k) {
      this.open = k; const rk = Math.min(1, k / 0.45), lk = Math.max(0, (k - 0.35) / 0.65), e = (t) => t * t * (3 - 2 * t);
      rug.position.x = RUG.x + e(rk) * (RUG.w * 0.5 + hw * 2 + 0.25);
      for (const l of leaves) l.hinge.rotation.z = l.s * -e(lk) * 1.7;
      rug.visible = rug.position.x < 9;
    },
  };
  api.setOpen(0);
  return api;
}

/** The club and the stairs. `portraits` = { rico, selene, duke, ivy, vincent } image URLs. */
export function buildMidnightRail(portraits = {}) {
  const root = new THREE.Group(); root.name = 'midnight-rail'; root.visible = false;
  const wood = (seed, rep = [1, 1], tint = {}) => new THREE.MeshStandardMaterial({ map: woodTexture({ w: 512, h: 512, seed, repeat: rep, ...tint }), roughness: 0.5 });
  const wall = new THREE.MeshStandardMaterial({ color: 0x2a1810, roughness: 0.75 }), panel = new THREE.MeshStandardMaterial({ color: 0x3a2216, roughness: 0.6 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1e120c, roughness: 0.9 }), concrete = new THREE.MeshStandardMaterial({ color: 0x4a3a30, roughness: 0.95 });
  const add = (parent, mat, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const { floorY, height, cx, zMin, zMax, width } = CLUB, x0 = cx - width / 2, x1 = cx + width / 2, depth = zMax - zMin, cyMid = floorY + height / 2, cz = (zMin + zMax) / 2;

  // ---- the stair shaft: treads, risers, side walls, a ceiling just under the upstairs floor, and a lamp or two
  const shaft = new THREE.Group(); root.add(shaft);
  const run = (STAIR.zTop - STAIR.zBottom) / STAIR.steps, step = riseTotal / STAIR.steps, tread = wood(53, [1, 1], { base: '#3a1c0c', dark: '#150703', light: '#6a3418' });
  for (let i = 0; i < STAIR.steps; i++) {
    const zc = STAIR.zTop - (i + 0.5) * run, yTop = FLOOR_Y - (i + 1) * step;
    add(shaft, tread, STAIR.width, 0.06, run + 0.01, STAIR.x, yTop - 0.03, zc);               // the tread
    add(shaft, dark, STAIR.width, step, 0.03, STAIR.x, yTop - step / 2 + 0.0, zc + run / 2);       // its riser
    add(shaft, brass(), STAIR.width * 0.98, 0.012, 0.025, STAIR.x, yTop + 0.003, zc - run / 2 + 0.02);       // a brass nosing
  }
  const sx0 = STAIR.x - STAIR.width / 2, sx1 = STAIR.x + STAIR.width / 2, shaftLen = STAIR.zTop - STAIR.zBottom;
  for (const sx of [sx0 - 0.04, sx1 + 0.04]) { add(shaft, panel, 0.08, riseTotal + 0.6, shaftLen + 0.2, sx, FLOOR_Y - (riseTotal + 0.6) / 2 - 0.004, (STAIR.zTop + STAIR.zBottom) / 2); }
  add(shaft, concrete, STAIR.width + 0.2, 0.1, shaftLen - (HATCH.z1 - HATCH.z0), STAIR.x, FLOOR_Y - 0.1, (HATCH.z0 + STAIR.zBottom) / 2);        // the ceiling of the tunnel, a hand under the upstairs floor
  for (const sx of [sx0 + 0.02, sx1 - 0.02]) for (const z of [3.0, 1.9, 0.8, -0.3, -1.4]) {                     // wall lights down the shaft (glow only: no real light)
    const lampM = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false })); lampM.position.set(sx, Math.min(stairY(z) + 1.5, FLOOR_Y - 0.45), z); shaft.add(lampM);
    const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokehSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8, color: 0xffcf8a })); gl.scale.setScalar(0.45); gl.material.opacity = 0.4; gl.position.copy(lampM.position); shaft.add(gl);
  }
  const shaftLight = new THREE.PointLight(0xffc98a, 14, 9, 1.4); shaftLight.position.set(STAIR.x, stairY(0.6) + 2.2, 0.6); shaft.add(shaftLight);
  const shaftLight2 = new THREE.PointLight(0xffc98a, 8, 7, 1.4); shaftLight2.position.set(STAIR.x, Math.min(stairY(3.0) + 1.6, FLOOR_Y - 0.5), 3.0); shaft.add(shaftLight2);

  // ---- the hall IS the upstairs room: a second copy of it, carried down here and re-dressed for the club (its table sits where the match table will)
  const rm = buildRoom({ club: false }); rm.group.position.set(GRAND.x, GRAND.y, GRAND.z); root.add(rm.group); root.userData.room = rm;
  for (const o of [rm.careerWall, rm.trophyDoor.group, rm.shell.south]) o.parent.remove(o);
  rm.shell.ceiling.userData.ceiling = false; rm.shell.ceiling.userData.clubCeiling = true;
  const wallMat = rm.shell.south.material;
  { const sh = new THREE.Shape(); sh.moveTo(-7, -2); sh.lineTo(7, -2); sh.lineTo(7, 2); sh.lineTo(-7, 2); sh.lineTo(-7, -2);
    const hole = new THREE.Path(); hole.moveTo(-0.75, -2); hole.lineTo(0.75, -2); hole.lineTo(0.75, 0.3); hole.lineTo(-0.75, 0.3); hole.lineTo(-0.75, -2); sh.holes.push(hole);
    const geo = new THREE.ShapeGeometry(sh), pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 7) / 14, (pos.getY(i) + 2) / 4);
    const south = new THREE.Mesh(geo, wallMat); south.rotation.y = Math.PI; south.position.set(cx, floorY + 2, zMax); root.add(south); }      // the south wall, with the doorway where the stairs arrive
  // violet midnight wash over the walnut, so it reads as the same room after dark
  rm.group.traverse((o) => { if (o.material && o.material.color && !o.isSprite && !o.isLine) { const m = o.material.clone(); m.color.multiply(new THREE.Color(0xd9c2ff)); o.material = m; } });
  // the table
  const table = buildTable(); table.position.set(GRAND.x, GRAND.y, GRAND.z); table.name = 'grand-table'; root.add(table);
  for (const [dx, dz, i] of [[0, 0, 22], [-4, -2.6, 10], [4, -2.6, 10], [0, 2.6, 9]]) { const pl = new THREE.PointLight(0xffc98a, i, 12, 1.5); pl.position.set(GRAND.x + dx, floorY + height - 0.7, GRAND.z + dz); root.add(pl); }
  root.add(new THREE.HemisphereLight(0xffe2c0, 0x2a1a10, 0.9));

  // ---- north wall: the Inner Circle. Rico, Selene, VINCENT (largest), Ivy, Duke
  const loader = new THREE.TextureLoader();
  const frames = [['rico', -4.3, 1.05, 'I'], ['selene', -2.35, 1.2, 'II'], ['vincent', 0, 1.9, 'V'], ['ivy', 2.35, 1.2, 'IV'], ['duke', 4.3, 1.05, 'III']];
  for (const [id, dx, h, num] of frames) {
    const w = h * 0.75, fy = floorY + 1.9 + h / 2 + (id === 'vincent' ? 0.15 : 0), fz = zMin + 0.02;
    const g = new THREE.Group(); g.position.set(cx + dx, fy, fz); g.name = 'frame-' + id; root.add(g);
    add(g, brass(), w + 0.16, h + 0.16, 0.05, 0, 0, 0.0); add(g, dark, w + 0.08, h + 0.08, 0.06, 0, 0, 0.01);
    const tex = portraits[id] ? loader.load(portraits[id]) : null; if (tex) tex.colorSpace = THREE.SRGBColorSpace;
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, color: tex ? 0xffffff : 0x444444, roughness: 0.6, emissive: 0x201008, emissiveMap: tex || null }));
    pic.position.z = 0.045; g.add(pic);
    const plaque = add(g, brass(), w * 0.5, 0.07, 0.02, 0, -h / 2 - 0.2, 0.06); plaque.name = 'plaque-' + num;
    const lamp = add(g, brass(), 0.5, 0.05, 0.12, 0, h / 2 + 0.2, 0.12);                          // a brass picture light
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: bokehSprite(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55, color: 0xffd9a0 })); glow.scale.set(1.6, 1.0, 1); glow.position.set(0, h / 2 + 0.1, 0.2); g.add(glow); void lamp;
  }
  // a curtained empty frame to one side (a mystery, not a sixth rival)
  add(root, new THREE.MeshStandardMaterial({ color: 0x4a1030, roughness: 0.9 }), 0.9, 1.3, 0.06, cx - 5.4, floorY + 2.5, zMin + 0.05);


  // ================= furnishing: every wall and corner reads as a place, so any camera angle looks right =================
  const glowTex = bokehSprite();
  const glow = (x, y, z, sc, op = 0.7, col = 0xffd9a0) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: op * 0.4, color: col })); sp.scale.setScalar(sc * 0.7); sp.position.set(x, y, z); root.add(sp); return sp; };
  const leather = new THREE.MeshStandardMaterial({ color: 0x3a1018, roughness: 0.5 }), velvet = new THREE.MeshStandardMaterial({ color: 0x3a1650, roughness: 0.9 }), felt = new THREE.MeshStandardMaterial({ color: 0x1b4a40, roughness: 0.95 });
  // cue racks on the north wall corners, a tall plant beside every post, bokeh dust in the lamplight
  for (const sx of [x0 + 1.0, x1 - 1.9]) { const cr = buildCueRack(6); cr.position.set(sx, floorY + 0.55, zMin + 0.15); root.add(cr); }
  for (let k = 0; k < 40; k++) glow(x0 + 1 + Math.random() * (width - 2), floorY + 0.8 + Math.random() * 2.2, zMin + 1 + Math.random() * (depth - 2), 0.05 + Math.random() * 0.08, 0.35);
  // a floor-wide soft pool of light under the table and a warm wash on the north wall

  dressClub({ root, rm, shaft, x0, x1, zMin, zMax, floorY, height, cx, cz, width, GRAND, wood, brass, dark, add, glow, wallMat, stairY, STAIR, FLOOR_Y, riseTotal });
  root.userData.table = table;
  return { group: root, table };
}
