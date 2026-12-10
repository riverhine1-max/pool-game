// The Midnight Rail's furnishing, built from the "Underground" environment reference (north wall: the Inner Circle; east: dressing station and the Vault door;
// west: replay theater and the lounge; south: challenges, the stair arch and the laboratory), plus the stone stair shaft, rug, chandelier and ceiling.
// Each wall is a group whose local axes are: x along the wall, y up from the floor, z out into the room, so a prop is placed once and faces the right way.
import * as THREE from 'three';
import { canvasTex, buildPlant, buildSofa, buildSconce } from './room.js';
import { buildAvatar } from './avatar.js';

const GOLD = '#e0b85a';
const SERIF = (n, w = 600) => `${w} ${n}px "Cinzel", Georgia, serif`;

export function dressClub(c) {
  const { root, rm, shaft, x0, x1, zMin, zMax, floorY, height, cx, cz, GRAND, wood, brass, dark, add, glow, wallMat, stairY, STAIR, FLOOR_Y, riseTotal } = c;
  const velvet = new THREE.MeshStandardMaterial({ color: 0x4a1a64, roughness: 0.9 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x4a1a14, roughness: 0.45 });
  const walnut = wood(60, [1, 2]), walnut2 = wood(61, [2, 1]);
  const matte = (col, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: col, roughness: r, metalness: m });
  const ceilY = floorY + height;

  // ---- one group per wall; (u, y, d) = along the wall, up from the floor, out into the room
  const wall = (x, z, rotY) => { const g = new THREE.Group(); g.position.set(x, floorY, z); g.rotation.y = rotY; root.add(g); return g; };
  const N = wall(cx, zMin, 0), W = wall(x0, cz, Math.PI / 2), E = wall(x1, cz, -Math.PI / 2), S = wall(cx, zMax, Math.PI);
  const box = (g, m, w, h, d, u, y, dd) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(u, y, dd); g.add(o); return o; };
  const cyl = (g, m, r1, r2, h, u, y, dd, seg = 20) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m); o.position.set(u, y, dd); g.add(o); return o; };
  const tor = (g, m, r, t, u, y, dd, ax = 'z', arc = Math.PI * 2) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 36, arc), m); o.position.set(u, y, dd); if (ax === 'x') o.rotation.x = Math.PI / 2; g.add(o); return o; };
  const plane = (g, map, w, h, u, y, dd, { basic = false, emissive = 0 } = {}) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic ? new THREE.MeshBasicMaterial({ map, toneMapped: false }) : new THREE.MeshStandardMaterial({ map, roughness: 0.55, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: emissive }));
    m.position.set(u, y, dd); g.add(m); return m;
  };
  const sign = (g, text, w, h, u, y, dd, size = 34, sub = '') => {
    const px = 512, py = Math.max(64, Math.round(512 * h / w));
    const tex = canvasTex(px, py, (k, W, H) => { k.fillStyle = '#140a18'; k.fillRect(0, 0, W, H); k.strokeStyle = GOLD; k.lineWidth = 6; k.strokeRect(8, 8, W - 16, H - 16); k.lineWidth = 1.5; k.strokeRect(18, 18, W - 36, H - 36);
      k.fillStyle = GOLD; k.textAlign = 'center'; k.textBaseline = 'middle'; k.font = SERIF(size); k.letterSpacing = '5px'; k.fillText(text, W / 2, sub ? H * 0.42 : H / 2 + 2);
      if (sub) { k.font = SERIF(Math.round(size * 0.5), 500); k.fillStyle = '#c9b9a0'; k.letterSpacing = '3px'; k.fillText(sub, W / 2, H * 0.76); } });
    return plane(g, tex, w, h, u, y, dd, { emissive: 0.5 });
  };
  const frame = (g, w, h, u, y, dd, tex, { lit = true } = {}) => {
    for (const [fw, fh, du, dy] of [[w + 0.12, 0.06, 0, h / 2 + 0.03], [w + 0.12, 0.06, 0, -h / 2 - 0.03], [0.06, h, -w / 2 - 0.03, 0], [0.06, h, w / 2 + 0.03, 0]]) box(g, brass(), fw, fh, 0.06, u + du, y + dy, dd);
    box(g, dark, w, h, 0.03, u, y, dd - 0.01); plane(g, tex, w, h, u, y, dd + 0.02, { emissive: 0.35 });
    if (lit) { box(g, brass(), Math.min(0.6, w * 0.7), 0.035, 0.1, u, y + h / 2 + 0.2, dd + 0.05); box(g, brass(), 0.02, 0.14, 0.02, u, y + h / 2 + 0.12, dd + 0.02); glow(...worldOf(g, u, y + h / 2 + 0.05, dd + 0.2), 0.9, 0.45); }
  };
  const worldOf = (g, u, y, dd) => { const v = new THREE.Vector3(u, y, dd); g.localToWorld(v); return [v.x, v.y, v.z]; };
  const wglow = (g, u, y, dd, sc, op, col) => glow(...worldOf(g, u, y, dd), sc, op, col);

  // ---- make the hall feel underground: take the upstairs window and pier out, panel the east wall, gloss the floor, a purple rug, a ceiling of beams
  for (const o of rm.dress.children.slice()) if (o.position.x >= 7.9 && o.position.x <= 9) rm.dress.remove(o);
  // the north wall is ONE wall: the upstairs pictures, racks, sofa, washes and panels along it come out, and a single panelled wall with a wainscot goes in
  { const keep = new Set([rm.shell.north, rm.shell.west, rm.shell.south, rm.shell.ceiling]); for (const o of rm.dress.children.slice()) if (!keep.has(o) && o.position.z <= -1.9 && o.position.z >= -3.2) rm.dress.remove(o);
    const m = wallMat.clone(); m.map = wallMat.map.clone(); m.map.repeat.set(5, 2); m.map.needsUpdate = true; m.color.multiply(new THREE.Color(0xc8b0ff));
    const nw = new THREE.Mesh(new THREE.PlaneGeometry(c.width, 4), m); nw.position.set(cx, floorY + 2, zMin + 0.015); root.add(nw);
    box(N, wood(64, [8, 1]), c.width, 1.05, 0.06, 0, 0.525, 0.03); box(N, brass(), c.width, 0.035, 0.08, 0, 1.07, 0.03); box(N, wood(64, [8, 1]), c.width, 0.2, 0.1, 0, 3.9, 0.05); }
  { const m = wallMat.clone(); m.map = wallMat.map.clone(); m.map.repeat.set(3, 2); m.map.needsUpdate = true; m.color.multiply(new THREE.Color(0xd9c2ff));
    const ew = new THREE.Mesh(new THREE.PlaneGeometry(zMax - zMin, 4), m); ew.rotation.y = -Math.PI / 2; ew.position.set(x1 - 0.01, floorY + 2, cz); root.add(ew); }
  { const fl = rm.floorBase.children[0]; if (fl && fl.material) { fl.material.roughness = 0.3; fl.material.metalness = 0.12; } const oldRug = rm.floorBase.children[1]; if (oldRug) rm.floorBase.remove(oldRug); }
  if (rm.hanging) for (const o of (Array.isArray(rm.hanging) ? rm.hanging : [rm.hanging])) { const t = o && (o.group || o); if (t && 'visible' in t) t.visible = false; }
  { // the rug: deep violet, a gold border and an 8-ball laurel at each end of the table
    const tex = canvasTex(1024, 704, (k, W, H) => { k.fillStyle = '#34103e'; k.fillRect(0, 0, W, H);
      for (const [i, col, lw] of [[14, '#c9a24a', 8], [34, '#7a5a22', 3], [58, '#c9a24a', 2]]) { k.strokeStyle = col; k.lineWidth = lw; k.strokeRect(i, i, W - 2 * i, H - 2 * i); }
      k.fillStyle = 'rgba(201,162,74,.5)'; for (let x = 80; x < W - 60; x += 46) for (const y of [38, H - 38]) { k.beginPath(); k.moveTo(x, y - 10); k.lineTo(x + 8, y); k.lineTo(x, y + 10); k.lineTo(x - 8, y); k.fill(); }
      for (let y = 110; y < H - 90; y += 46) for (const x of [38, W - 38]) { k.beginPath(); k.moveTo(x, y - 10); k.lineTo(x + 8, y); k.lineTo(x, y + 10); k.lineTo(x - 8, y); k.fill(); }
      for (const ex of [170, W - 170]) { k.strokeStyle = '#c9a24a'; k.lineWidth = 5; k.beginPath(); k.arc(ex, H / 2, 62, 0, 7); k.stroke(); k.fillStyle = '#c9a24a'; k.beginPath(); k.arc(ex, H / 2, 40, 0, 7); k.fill(); k.fillStyle = '#34103e'; k.font = '700 52px Georgia'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('8', ex, H / 2 + 3);
        for (const s of [-1, 1]) { k.strokeStyle = '#c9a24a'; k.lineWidth = 4; k.beginPath(); k.arc(ex + s * 4, H / 2, 86, s > 0 ? -1.2 : Math.PI + 0.1, s > 0 ? 1.2 : Math.PI + 1.3 + 0.1); k.stroke(); } }
      k.strokeStyle = 'rgba(201,162,74,.35)'; k.lineWidth = 2; k.beginPath(); k.moveTo(300, H / 2); k.lineTo(W - 300, H / 2); k.stroke(); });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 4.1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 })); rug.rotation.x = -Math.PI / 2; rug.position.set(GRAND.x, floorY + 0.012, GRAND.z); root.add(rug); }
  // coffered ceiling with violet cove light
  for (const z of [zMin + 1.0, zMin + 2.5, zMin + 4.0, zMin + 5.5, zMax - 0.45]) add(root, wood(62, [6, 1]), c.width, 0.2, 0.26, cx, ceilY - 0.1, z).userData.clubCeiling = true;       // (ceiling props are hidden from the overhead match camera)
  // the chandelier over the table: two rings of candle bulbs on chains
  { const g = new THREE.Group(); g.position.set(GRAND.x, ceilY, GRAND.z); g.userData.clubCeiling = true; root.add(g);
    for (const [r, y] of [[0.85, -0.95], [0.5, -0.75]]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 8, 48), brass()); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring);
      const n = r > 0.6 ? 12 : 8; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; const cn = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.09, 8), matte(0xf0e6c8, 0.6)); cn.position.set(Math.cos(a) * r, y + 0.06, Math.sin(a) * r); g.add(cn);
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd98a, toneMapped: false })); fl.position.set(Math.cos(a) * r, y + 0.13, Math.sin(a) * r); g.add(fl); } }
    for (const a of [0, 2.1, 4.2]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.95, 5), brass()); ch.position.set(Math.cos(a) * 0.5, -0.4, Math.sin(a) * 0.5); ch.rotation.z = 0.0; g.add(ch); }
    cyl(g, brass(), 0.06, 0.09, 0.2, 0, -0.1, 0); { const n0 = root.children.length; glow(GRAND.x, ceilY - 1.0, GRAND.z, 3.4, 0.55); for (let k = n0; k < root.children.length; k++) root.children[k].userData.clubCeiling = true; } }

  // ---- the stair shaft, as in the storyboard: stone walls, a purple runner with gold edging, brass handrails, lanterns and framed paintings
  { const stone = new THREE.MeshStandardMaterial({ map: canvasTex(512, 512, (k, W, H) => { k.fillStyle = '#241812'; k.fillRect(0, 0, W, H); for (let r = 0; r < 8; r++) for (let q = 0; q < 4; q++) { const x = q * 128 + (r % 2 ? 64 : 0), y = r * 64; k.fillStyle = `hsl(24,${14 + Math.random() * 10}%,${14 + Math.random() * 9}%)`; k.fillRect(x + 3, y + 3, 122, 58); } }, { repeat: [3, 3] }), roughness: 0.95 });
    for (const m of shaft.children) if (m.material && m.material.color && m.material.color.getHex() === 0x3a2216) m.material = stone;
    for (const m of shaft.children.slice()) if (m.geometry && m.geometry.type === 'SphereGeometry') shaft.remove(m);
    const run = (STAIR.zTop - STAIR.zBottom) / STAIR.steps, step = riseTotal / STAIR.steps, rm1 = matte(0x4a1058, 0.9), edge = brass();
    for (let i = 0; i < STAIR.steps; i++) { const zc = STAIR.zTop - (i + 0.5) * run, yTop = FLOOR_Y - (i + 1) * step; add(shaft, rm1, 0.78, 0.014, run * 0.96, STAIR.x, yTop + 0.008, zc); for (const s of [-0.4, 0.4]) add(shaft, edge, 0.02, 0.016, run * 0.96, STAIR.x + s, yTop + 0.009, zc); }
    const sx0 = STAIR.x - STAIR.width / 2, sx1 = STAIR.x + STAIR.width / 2;
    for (const sx of [sx0 + 0.07, sx1 - 0.07]) {
      const a = new THREE.Vector3(sx, stairY(2.3) + 0.92, 2.3), b = new THREE.Vector3(sx, stairY(STAIR.zBottom) + 0.92, STAIR.zBottom), dir = b.clone().sub(a), len = dir.length();
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, len, 10), brass()); rail.position.copy(a.clone().add(b).multiplyScalar(0.5)); rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); shaft.add(rail);
      for (const z of [1.2, -0.8]) add(shaft, brass(), 0.03, 0.4, 0.03, sx, stairY(z) + 0.72, z);
      for (const z of [3.0, 1.9, 0.8, -0.3, -1.4]) { const y = Math.min(stairY(z) + 1.55, FLOOR_Y - 0.45); add(shaft, brass(), 0.07, 0.26, 0.11, sx + (sx < STAIR.x ? -0.0 : 0.0), y, z); const gl = add(shaft, new THREE.MeshBasicMaterial({ color: 0xffc66a, toneMapped: false }), 0.05, 0.18, 0.07, sx + (sx < STAIR.x ? 0.035 : -0.035), y, z); void gl; }
      for (const z of [2.45, 0.25]) { const tex = canvasTex(256, 200, (k, W, H) => { const gr = k.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#1a1010'); gr.addColorStop(1, '#2a1a1a'); k.fillStyle = gr; k.fillRect(0, 0, W, H); k.fillStyle = '#0c0c0c'; k.beginPath(); k.arc(W * 0.4, H * 0.55, 46, 0, 7); k.fill(); k.fillStyle = 'rgba(255,230,190,.5)'; k.beginPath(); k.arc(W * 0.4 - 14, H * 0.55 - 16, 12, 0, 7); k.fill(); k.fillStyle = '#d9d0b0'; k.beginPath(); k.arc(W * 0.4, H * 0.55, 20, 0, 7); k.fill(); k.fillStyle = '#111'; k.font = '700 26px Georgia'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('8', W * 0.4, H * 0.55 + 2); });
        const g = new THREE.Group(); g.position.set(sx + (sx < STAIR.x ? 0.03 : -0.03), Math.min(stairY(z) + 1.95, FLOOR_Y - 0.5), z); g.rotation.y = sx < STAIR.x ? Math.PI / 2 : -Math.PI / 2; shaft.add(g); frame(g, 0.62, 0.48, 0, 0, 0, tex, { lit: false }); } }
    // the arch where the stairs arrive: a brass-trimmed surround on the south wall
    box(S, brass(), 0.06, 2.3, 0.1, 0.78, 1.15, 0.06); box(S, brass(), 0.06, 2.3, 0.1, -0.78, 1.15, 0.06); box(S, brass(), 1.62, 0.07, 0.1, 0, 2.33, 0.06);
    tor(S, brass(), 0.8, 0.035, 0, 2.3, 0.06, 'z', Math.PI); box(S, walnut, 1.5, 0.12, 0.12, 0, 2.28, 0.04); }

  // ---- NORTH: the Inner Circle: crest banners and the curtained mystery frame
  for (const u of [-3.35, 3.35]) {
    const tex = canvasTex(256, 600, (k, W, H) => { k.fillStyle = '#3a1650'; k.fillRect(0, 0, W, H); k.strokeStyle = GOLD; k.lineWidth = 8; k.strokeRect(10, 10, W - 20, H - 20); k.beginPath(); k.moveTo(10, H - 60); k.lineTo(W / 2, H - 10); k.lineTo(W - 10, H - 60); k.stroke();
      k.beginPath(); k.arc(W / 2, 220, 70, 0, 7); k.stroke(); k.fillStyle = GOLD; k.beginPath(); k.arc(W / 2, 220, 48, 0, 7); k.fill(); k.fillStyle = '#3a1650'; k.font = '700 68px Georgia'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText('8', W / 2, 224);
      for (const s of [-1, 1]) { k.strokeStyle = GOLD; k.lineWidth = 5; k.beginPath(); k.moveTo(W / 2 - s * 100, 140); k.lineTo(W / 2 + s * 100, 320); k.stroke(); } });
    box(N, brass(), 0.62, 0.03, 0.04, u, 3.25, 0.04); plane(N, tex, 0.54, 1.3, u, 2.55, 0.04, { emissive: 0.15 }); }
  { // curtains round the empty frame
    for (const s of [-1, 1]) box(N, velvet, 0.28, 1.5, 0.12, -2.8 * 0 - 5.4 + s * 0.5, 2.5, 0.08); box(N, brass(), 1.4, 0.04, 0.05, -5.4, 3.3, 0.1); wglow(N, -5.4, 2.6, 0.5, 1.8, 0.35, 0xb88aff); }

  // ---- EAST (u runs north to south): closet, mannequin niche, vanity with mirror, shelves, the Vault door
  { box(E, walnut, 1.25, 2.55, 0.5, -2.95, 1.275, 0.27); box(E, matte(0x1a0f20), 1.1, 1.6, 0.04, -2.95, 1.45, 0.05);
    const suits = [0x2b2d33, 0x1d2a44, 0xe8e6de, 0x4a4d55, 0x161616, 0x5a1a2a, 0x7a6a50], rod = cyl(E, brass(), 0.01, 0.01, 1.1, -2.95, 2.1, 0.28, 8); rod.rotation.z = Math.PI / 2;
    suits.forEach((col, k) => { const m = box(E, matte(col, 0.85), 0.11, 0.95, 0.38, -3.35 + k * 0.133, 1.55, 0.28); m.rotation.y = 0.0; box(E, brass(), 0.012, 0.1, 0.012, -3.35 + k * 0.133, 2.07, 0.28); });
    for (let k = 0; k < 3; k++) box(E, matte(k % 2 ? 0x2a1a30 : 0x6a4a28, 0.7), 0.4, 0.22, 0.34, -3.3 + k * 0.45, 2.66, 0.27);
    for (let k = 0; k < 3; k++) { box(E, walnut2, 1.1, 0.26, 0.04, -2.95, 0.2 + k * 0.28, 0.54); box(E, brass(), 0.18, 0.025, 0.03, -2.95, 0.22 + k * 0.28, 0.58); }
    box(E, brass(), 1.3, 0.05, 0.54, -2.95, 2.56, 0.27); wglow(E, -2.95, 2.8, 0.6, 1.3, 0.35); }
  { // the mannequin in an arched niche, lit from above
    box(E, matte(0x1a0f22), 1.0, 2.5, 0.1, -1.75, 1.25, 0.06); tor(E, brass(), 0.52, 0.035, -1.75, 2.18, 0.1, 'z', Math.PI); box(E, brass(), 0.05, 2.18, 0.08, -2.27, 1.1, 0.1); box(E, brass(), 0.05, 2.18, 0.08, -1.23, 1.1, 0.1);
    cyl(E, brass(), 0.2, 0.22, 0.05, -1.75, 0.03, 0.5); cyl(E, brass(), 0.015, 0.015, 1.0, -1.75, 0.55, 0.5, 8); const tors = cyl(E, matte(0x15151e, 0.5), 0.2, 0.15, 0.6, -1.75, 1.3, 0.5, 24); void tors;
    box(E, matte(0xefece4, 0.7), 0.13, 0.5, 0.03, -1.75, 1.32, 0.66); box(E, matte(0x7a1426, 0.6), 0.03, 0.3, 0.02, -1.75, 1.3, 0.685); cyl(E, brass(), 0.07, 0.1, 0.12, -1.75, 1.73, 0.5, 16); const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), brass()); cap.position.set(-1.75, 1.83, 0.5); E.add(cap);
    wglow(E, -1.75, 2.4, 0.7, 1.4, 0.6); }
  { // vanity: desk, oval gold mirror, bottles, a velvet stool
    box(E, walnut, 1.7, 0.08, 0.55, -0.35, 0.8, 0.3); box(E, walnut2, 1.6, 0.76, 0.5, -0.35, 0.38, 0.28); for (let k = 0; k < 3; k++) { box(E, brass(), 0.2, 0.025, 0.03, -0.35 + (k - 1) * 0.5, 0.55, 0.56); }
    const mirror = new THREE.Mesh(new THREE.CircleGeometry(0.55, 40), new THREE.MeshStandardMaterial({ color: 0xaab8c0, metalness: 1, roughness: 0.06 })); mirror.scale.set(0.72, 1, 1); mirror.position.set(-0.35, 1.8, 0.07); E.add(mirror);
    const mr = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 10, 44), brass()); mr.scale.set(0.72, 1, 1); mr.position.copy(mirror.position); mr.position.z += 0.01; E.add(mr);
    box(E, matte(0x3a1650, 0.5), 0.28, 0.1, 0.18, -0.9, 0.89, 0.34); box(E, brass(), 0.28, 0.02, 0.18, -0.9, 0.95, 0.34);
    for (const [u, col] of [[-0.05, 0x7a3cc0], [0.12, 0xe8b84a], [0.28, 0x3c9ab8]]) { cyl(E, new THREE.MeshStandardMaterial({ color: col, roughness: 0.15, transparent: true, opacity: 0.8 }), 0.04, 0.05, 0.14, u, 0.91, 0.32); cyl(E, brass(), 0.012, 0.012, 0.05, u, 1.0, 0.32); }
    cyl(E, velvet, 0.26, 0.26, 0.18, -0.35, 0.5, 0.95, 28); for (const [a, b] of [[0.17, 0.17], [-0.17, 0.17], [0.17, -0.17], [-0.17, -0.17]]) cyl(E, brass(), 0.012, 0.012, 0.4, -0.35 + a, 0.2, 0.95 + b, 6); wglow(E, -0.35, 1.2, 0.5, 1.2, 0.25); }
  { // shelves: a hat, sunglasses, a pocket watch and the golden 8-ball on a stand
    box(E, walnut, 1.1, 2.4, 0.4, 1.1, 1.2, 0.22); box(E, matte(0x1a0f22), 1.0, 2.25, 0.02, 1.1, 1.2, 0.04); for (const y of [0.6, 1.2, 1.8, 2.3]) box(E, walnut2, 1.0, 0.04, 0.38, 1.1, y, 0.24);
    cyl(E, matte(0x14141a, 0.6), 0.09, 0.1, 0.12, 0.85, 2.36, 0.24); cyl(E, matte(0x14141a, 0.6), 0.18, 0.18, 0.012, 0.85, 2.3, 0.24, 28);
    for (const s of [-0.05, 0.05]) tor(E, matte(0x111111, 0.3, 0.6), 0.032, 0.006, 1.25 + s * 1.2, 1.86, 0.36); box(E, matte(0x111111, 0.3, 0.6), 0.04, 0.008, 0.008, 1.25, 1.86, 0.36);
    tor(E, brass(), 0.05, 0.008, 0.95, 1.86, 0.36); cyl(E, matte(0xefe8d2, 0.5), 0.045, 0.045, 0.006, 0.95, 1.86, 0.36).rotation.x = Math.PI / 2;
    cyl(E, brass(), 0.07, 0.09, 0.08, 1.1, 1.24, 0.24); const gb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 18), new THREE.MeshStandardMaterial({ color: 0xe8b830, metalness: 1, roughness: 0.2, emissive: 0x4a3000, emissiveIntensity: 0.6 })); gb.position.set(1.1, 1.4, 0.24); E.add(gb);
    const d8 = new THREE.Mesh(new THREE.CircleGeometry(0.04, 20), matte(0x111111)); d8.position.set(1.1, 1.4, 0.345); E.add(d8); wglow(E, 1.1, 1.4, 0.4, 0.7, 0.6, 0xffc850);
    for (let k = 0; k < 3; k++) box(E, matte([0x6a4a28, 0x2a3a5a, 0x5a2a3a][k], 0.7), 0.18, 0.2, 0.18, 0.85 + k * 0.25, 0.72, 0.24); }
  { // the Vault door: arched walnut with a brass wheel, between lanterns, under its own sign
    const u = 2.75; box(E, walnut, 0.18, 2.55, 0.14, u - 0.7, 1.28, 0.08); box(E, walnut, 0.18, 2.55, 0.14, u + 0.7, 1.28, 0.08); tor(E, brass(), 0.62, 0.05, u, 2.36, 0.1, 'z', Math.PI); box(E, walnut, 1.24, 0.14, 0.14, u, 2.32, 0.08);
    box(E, wood(63, [1, 2]), 1.2, 2.3, 0.08, u, 1.15, 0.06); tor(E, brass(), 0.3, 0.035, u, 1.1, 0.12); cyl(E, brass(), 0.06, 0.06, 0.05, u, 1.1, 0.14, 16).rotation.x = Math.PI / 2;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI; const sp = box(E, brass(), 0.6, 0.02, 0.02, u, 1.1, 0.12); sp.rotation.z = a; }
    for (const dy of [0.4, 1.8]) box(E, brass(), 0.12, 0.16, 0.04, u - 0.55, dy, 0.12); box(E, brass(), 0.05, 0.3, 0.04, u + 0.48, 1.1, 0.12);
    sign(E, 'THE VAULT', 1.2, 0.34, u, 2.95, 0.06, 28); for (const s of [-1, 1]) { const sc = buildSconce(); sc.position.set(0, 0, 0); sc.scale.setScalar(0.9); E.add(sc); sc.position.set(u + s * 0.95, 2.0, 0.1); sc.rotation.y = 0; wglow(E, u + s * 0.95, 2.1, 0.4, 1.2, 0.5); } }

  // ---- WEST: the replay theater (screen, curtains, leather seats) and the lounge (choose your game, sofa, coffee table, clock, record player). u grows toward the north here.
  { const u = 1.55, logo = canvasTex(768, 432, (k, W, H) => { const g = k.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.6); g.addColorStop(0, '#3a1860'); g.addColorStop(1, '#0c0618'); k.fillStyle = g; k.fillRect(0, 0, W, H);
      k.fillStyle = GOLD; k.textAlign = 'center'; k.font = '700 78px "Cinzel", Georgia, serif'; k.letterSpacing = '6px'; k.fillText('EXPLODING', W / 2, 190); k.font = '700 104px "Cinzel", Georgia, serif'; k.fillText('POOL', W / 2, 290); k.strokeStyle = GOLD; k.lineWidth = 3; k.beginPath(); k.moveTo(W / 2 - 150, 330); k.lineTo(W / 2 + 150, 330); k.stroke(); });
    plane(W, logo, 3.0, 1.7, u, 2.1, 0.06, { basic: true }); for (const [fw, fh, du, dy] of [[3.16, 0.08, 0, 0.89], [3.16, 0.08, 0, -0.89], [0.08, 1.86, -1.54, 0], [0.08, 1.86, 1.54, 0]]) box(W, brass(), fw, fh, 0.07, u + du, 2.1 + dy, 0.07);
    for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) box(W, velvet, 0.1, 2.9, 0.22, u + s * (1.95 + k * 0.08), 1.5, 0.14 + (k % 2) * 0.04); } box(W, brass(), 4.6, 0.05, 0.06, u, 3.1, 0.1);
    sign(W, 'REPLAY THEATER', 2.6, 0.36, u, 3.4, 0.06, 26); wglow(W, u, 2.1, 0.6, 2.4, 0.22, 0xa070ff);
    for (const row of [1.9, 3.0]) for (let k = 0; k < 5; k++) { const g = new THREE.Group(); g.position.set(x0 + row, floorY, cz - (u + (k - 2) * 0.68)); g.rotation.y = -Math.PI / 2; root.add(g);
      box(g, leather, 0.56, 0.16, 0.56, 0, 0.42, 0); box(g, leather, 0.56, 0.7, 0.14, 0, 0.85, -0.25); for (const s of [-0.3, 0.3]) box(g, leather, 0.08, 0.28, 0.5, s, 0.6, 0); box(g, dark, 0.5, 0.36, 0.5, 0, 0.18, 0); } }
  { const u = -0.9; sign(W, 'THE LOUNGE', 1.5, 0.34, u, 3.05, 0.06, 28);
    const board = canvasTex(768, 330, (k, W, H) => { k.fillStyle = '#1a0f1e'; k.fillRect(0, 0, W, H); k.strokeStyle = GOLD; k.lineWidth = 6; k.strokeRect(8, 8, W - 16, H - 16); k.fillStyle = GOLD; k.font = SERIF(32); k.textAlign = 'center'; k.letterSpacing = '5px'; k.fillText('CHOOSE YOUR GAME', W / 2, 56);
      for (const [x, col, txt, fg, lab] of [[W * 0.27, '#0c0c0c', '8', '#fff', '8-BALL'], [W * 0.73, '#e8a91c', '9', '#111', '9-BALL']]) { k.fillStyle = col; k.beginPath(); k.arc(x, 170, 74, 0, 7); k.fill(); k.fillStyle = '#f4efe6'; k.beginPath(); k.arc(x, 170, 36, 0, 7); k.fill(); k.fillStyle = fg === '#fff' ? '#111' : '#111'; k.font = '700 52px Georgia'; k.fillText(txt, x, 188); k.fillStyle = GOLD; k.font = SERIF(26); k.fillText(lab, x, 290); } });
    frame(W, 2.2, 0.96, u, 2.0, 0.07, board, { lit: true });
    const sofa = buildSofa(); sofa.position.set(x0 + 0.95, floorY, cz - u); sofa.rotation.y = Math.PI / 2; sofa.scale.set(1, 1, 1.1); root.add(sofa);
    const ct = new THREE.Group(); ct.position.set(x0 + 2.35, floorY, cz - u); root.add(ct); cyl(ct, walnut, 0.5, 0.5, 0.05, 0, 0.42, 0, 32); for (const [a, b] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3]]) cyl(ct, brass(), 0.02, 0.02, 0.42, a, 0.21, b, 6);
    cyl(ct, brass(), 0.04, 0.05, 0.05, 0.05, 0.47, 0.1, 12); const cf = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd080, toneMapped: false })); cf.position.set(0.05, 0.53, 0.1); ct.add(cf); glow(ct.position.x + 0.05, floorY + 0.6, ct.position.z + 0.1, 0.9, 0.5);
    box(ct, matte(0x2a3a5a), 0.24, 0.05, 0.18, -0.15, 0.48, -0.1); box(ct, matte(0x5a2a2a), 0.22, 0.04, 0.16, -0.15, 0.53, -0.1); }
  { // grandfather clock and a record player in the south-west corner
    const u = -3.1; box(W, walnut, 0.5, 2.4, 0.34, u, 1.2, 0.2); box(W, walnut, 0.58, 0.5, 0.4, u, 2.45, 0.22); box(W, brass(), 0.62, 0.04, 0.42, u, 2.72, 0.22);
    const face = canvasTex(256, 256, (k, Wd, H) => { k.fillStyle = '#f0e8d0'; k.beginPath(); k.arc(128, 128, 120, 0, 7); k.fill(); k.strokeStyle = '#3a2a1a'; k.lineWidth = 5; k.stroke(); k.lineWidth = 4; for (let h = 0; h < 12; h++) { const a = h / 12 * Math.PI * 2; k.beginPath(); k.moveTo(128 + Math.sin(a) * 100, 128 - Math.cos(a) * 100); k.lineTo(128 + Math.sin(a) * 114, 128 - Math.cos(a) * 114); k.stroke(); } k.lineWidth = 7; k.beginPath(); k.moveTo(128, 128); k.lineTo(128 + 50, 128 - 30); k.stroke(); k.lineWidth = 5; k.beginPath(); k.moveTo(128, 128); k.lineTo(128 - 10, 128 - 85); k.stroke(); });
    plane(W, face, 0.36, 0.36, u, 2.45, 0.43); box(W, matte(0x2a1a10, 0.4), 0.3, 1.1, 0.02, u, 1.25, 0.38); const pd = cyl(W, brass(), 0.07, 0.07, 0.015, u, 0.95, 0.4, 20); pd.rotation.x = Math.PI / 2; box(W, brass(), 0.01, 0.8, 0.01, u, 1.35, 0.4);
    const v = -2.2; box(W, walnut, 0.85, 0.75, 0.5, v, 0.38, 0.26); box(W, matte(0x14141a), 0.7, 0.04, 0.4, v, 0.77, 0.26); cyl(W, matte(0x0a0a0a, 0.3), 0.15, 0.15, 0.012, v - 0.08, 0.8, 0.26, 28); const lid = box(W, matte(0x2a1a10, 0.4), 0.7, 0.02, 0.36, v, 1.0, 0.1); lid.rotation.x = -0.9;
    cyl(W, brass(), 0.012, 0.012, 0.14, v + 0.22, 0.86, 0.34, 6); box(W, brass(), 0.15, 0.012, 0.012, v + 0.22, 0.93, 0.3); }

  // ---- SOUTH (u runs west): the five challenge frames, header, and the laboratory
  { const labels = [['THE BANK', (k) => { k.beginPath(); k.moveTo(40, 200); k.lineTo(110, 60); k.lineTo(180, 200); k.stroke(); k.beginPath(); k.arc(40, 200, 10, 0, 7); k.stroke(); k.beginPath(); k.arc(180, 200, 14, 0, 7); k.fill(); }],
      ['THE SPIN', (k) => { k.beginPath(); k.moveTo(50, 210); k.bezierCurveTo(60, 40, 170, 40, 175, 180); k.stroke(); k.beginPath(); k.arc(50, 210, 12, 0, 7); k.stroke(); k.beginPath(); k.arc(175, 180, 14, 0, 7); k.fill(); }],
      ['THE COMBO', (k) => { for (const [x, y] of [[110, 70], [85, 110], [135, 110], [60, 150], [110, 150], [160, 150]]) { k.beginPath(); k.arc(x, y, 17, 0, 7); k.stroke(); } }],
      ['THE KICK', (k) => { k.beginPath(); k.moveTo(40, 190); k.lineTo(120, 60); k.lineTo(185, 180); k.stroke(); k.fillRect(30, 50, 170, 6); k.beginPath(); k.arc(185, 180, 14, 0, 7); k.fill(); }],
      ['MASTERY', (k) => { k.beginPath(); k.arc(110, 130, 62, 0.5, 5.8); k.stroke(); k.beginPath(); k.arc(110, 130, 40, 0, 7); k.stroke(); k.font = '700 52px Georgia'; k.textAlign = 'center'; k.fillText('8', 110, 148); }]];
    labels.forEach(([name, drawIcon], i) => { const tex = canvasTex(220, 300, (k, Wd, H) => { k.fillStyle = '#10161a'; k.fillRect(0, 0, Wd, H); k.strokeStyle = 'rgba(224,184,90,.9)'; k.fillStyle = 'rgba(224,184,90,.9)'; k.lineWidth = 5; k.lineCap = 'round'; drawIcon(k); k.fillStyle = GOLD; k.font = SERIF(22); k.textAlign = 'center'; k.letterSpacing = '2px'; k.fillText(name, Wd / 2, 272); });
      frame(S, 0.8, 1.1, 1.9 + (4 - i) * 0 + (i * 0.95) - 0 + 0.0 + 1.05 * 0 + 0.0 + (4 - 4) * 0 + 0, 1.85, 0.08, tex); });
    sign(S, 'THE CHALLENGES', 2.4, 0.38, 3.8, 3.1, 0.05, 28); }
  { // the laboratory (u negative = east of the door): bookshelves, a desk with an open book and lamp, a pinned board
    for (const u of [-1.7, -6.5]) { box(S, walnut, 1.1, 2.5, 0.4, u, 1.25, 0.22); const spines = canvasTex(256, 256, (k, Wd, H) => { k.fillStyle = '#120a0c'; k.fillRect(0, 0, Wd, H); for (let r = 0; r < 4; r++) { let x = 6; while (x < Wd - 10) { const w = 10 + Math.random() * 14; k.fillStyle = `hsl(${[350, 25, 210, 280, 40, 150][Math.floor(Math.random() * 6)]},${35 + Math.random() * 25}%,${22 + Math.random() * 22}%)`; k.fillRect(x, r * 62 + 6 + Math.random() * 8, w, 50 - Math.random() * 8); x += w + 2; } k.fillStyle = '#3a2a1a'; k.fillRect(0, r * 62 + 58, Wd, 4); } });
      plane(S, spines, 1.0, 2.35, u, 1.25, 0.43, { emissive: 0.25 }); }
    const u = -4.1; box(S, walnut, 2.4, 0.08, 0.8, u, 0.8, 0.45); box(S, walnut2, 2.3, 0.76, 0.7, u, 0.38, 0.42); for (let k = 0; k < 2; k++) box(S, brass(), 0.2, 0.025, 0.03, u + (k - 0.5) * 0.9, 0.6, 0.78);
    const bd = canvasTex(768, 480, (k, Wd, H) => { k.fillStyle = '#7a5a36'; k.fillRect(0, 0, Wd, H); for (let i = 0; i < 400; i++) { k.fillStyle = `rgba(${40 + Math.random() * 60},${30 + Math.random() * 40},10,.25)`; k.fillRect(Math.random() * Wd, Math.random() * H, 3, 3); }
      k.fillStyle = '#e8dcb8'; k.fillRect(60, 60, 300, 200); k.fillRect(400, 80, 300, 170); k.fillRect(120, 290, 260, 150); k.strokeStyle = '#3a2a1a'; k.lineWidth = 3; k.strokeRect(80, 80, 260, 160); k.setLineDash([8, 6]); k.beginPath(); k.moveTo(100, 220); k.lineTo(210, 90); k.lineTo(320, 220); k.stroke(); k.setLineDash([]); k.font = '600 34px "Caveat", cursive'; k.fillStyle = '#3a2a1a'; k.fillText('angle in = angle out', 420, 140); k.fillText('soft hands', 420, 190); k.fillText('diamond system', 140, 340); k.fillText('1 · 2 · 3 · 4', 140, 390); k.fillStyle = '#b03030'; for (const [x, y] of [[210, 66], [550, 66], [250, 276]]) { k.beginPath(); k.arc(x, y, 9, 0, 7); k.fill(); } });
    frame(S, 2.2, 1.35, u, 2.0, 0.07, bd, { lit: true }); sign(S, 'THE LABORATORY', 2.4, 0.36, u, 3.2, 0.06, 26);
    box(S, matte(0x2a1a14, 0.5), 0.6, 0.04, 0.42, u + 0.3, 0.86, 0.5); for (const s of [-1, 1]) { const pg = box(S, matte(0xf0e8d0, 0.8), 0.28, 0.012, 0.38, u + 0.3 + s * 0.15, 0.89, 0.5); pg.rotation.z = -s * 0.06; }
    cyl(S, brass(), 0.11, 0.11, 0.025, u - 0.7, 0.86, 0.5); cyl(S, brass(), 0.012, 0.012, 0.45, u - 0.7, 1.08, 0.5, 6); const sh = cyl(S, matte(0x1e6a50, 0.3), 0.03, 0.12, 0.14, u - 0.7, 1.36, 0.5, 16); void sh; wglow(S, u - 0.7, 1.3, 0.55, 0.9, 0.6);
    cyl(S, matte(0x3a5a8a, 0.4, 0.3), 0.09, 0.09, 0.012, u + 0.8, 0.86, 0.5); for (let k = 0; k < 3; k++) box(S, matte(0x2f6fd0, 0.9), 0.05, 0.035, 0.035, u + 0.9 + k * 0.08, 0.86, 0.3); }

  // ---- the avatar: stands in front of the vanity mirror, wearing the equipped look and pose (main.js keeps it in step with the Dressing Station)
  { const av = buildAvatar(); av.group.position.set(x1 - 1.75, floorY, cz - 0.35); av.group.rotation.y = -Math.PI / 2; root.add(av.group); root.userData.avatar = av; wglow(E, -0.35, 2.2, 1.7, 1.6, 0.3); }

  // ---- plants in the corners, a plant beside the stair arch, a standing lamp: the same dressing as the room upstairs
  for (const [x, z] of [[x0 + 0.5, zMin + 0.55], [cx + 1.6, zMax - 0.4]]) { const p = buildPlant(0.8); p.position.set(x, floorY, z); root.add(p); }
}
