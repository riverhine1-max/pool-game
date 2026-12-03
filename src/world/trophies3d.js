// Procedural 3D trophies for the Trophy Room: one for every match type of every chapter (8-Ball, 9-Ball, Challenge, 8-Ball Hard, 9-Ball Hard),
// the seven rival trophies, and the Grand Slam. Each is built from lathes, spheres and tori in a metal that gets finer with the chapter
// (bronze, steel, silver, brass, gold, rose gold, champion gold on obsidian), taller and more ornamented as the chapters go on.
// An unearned trophy is the same model in a black matte "shadow" material, so you can see its outline and what it will be.
import * as THREE from 'three';
import { ballTexture } from './textures.js';

export const TIERS = [
  { name: 'Bronze', metal: 0xc07a3c, rough: 0.34, base: 0x3a2314 },
  { name: 'Steel', metal: 0xbcc3ce, rough: 0.22, base: 0x2a2f38 },
  { name: 'Silver', metal: 0xd4d9e0, rough: 0.2, base: 0x4a2c1a },
  { name: 'Brass', metal: 0xdcae44, rough: 0.28, base: 0x331a0e },
  { name: 'Gold', metal: 0xf2c54e, rough: 0.2, base: 0x3a1c10 },
  { name: 'Rose Gold', metal: 0xf0b8a2, rough: 0.2, base: 0x2e1814 },
  { name: 'Champion', metal: 0xffd55c, rough: 0.15, base: 0x0b0a0c },
];
const matCache = new Map();
function mats(tier) {
  if (matCache.has(tier)) return matCache.get(tier);
  const T = TIERS[tier];
  const m = {
    metal: new THREE.MeshStandardMaterial({ color: T.metal, metalness: 1, roughness: T.rough, envMapIntensity: 1.5, emissive: new THREE.Color(T.metal).multiplyScalar(0.06) }),
    base: new THREE.MeshPhysicalMaterial({ color: T.base, roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25, metalness: tier === 6 ? 0.4 : 0 }),
    gem: new THREE.MeshPhysicalMaterial({ color: [0xd23a4a, 0x3a7ad2, 0x3ad28a, 0xd2a43a, 0xb43ad2, 0x3ad2d2, 0xff3a5a][tier], roughness: 0.05, metalness: 0, transmission: 0, clearcoat: 1, emissive: [0x4a0810, 0x0c2450, 0x0a4028, 0x4a3408, 0x38104a, 0x0a4a4a, 0x5a0818][tier], emissiveIntensity: 0.8, envMapIntensity: 2 }),
  };
  matCache.set(tier, m); return m;
}
const shadowMat = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.55, metalness: 0.35, envMapIntensity: 0.25 });
const lathe = (pts, mat, seg = 36) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);
const torus = (r, t, mat, rx = Math.PI / 2, seg = 36) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, seg), mat); m.rotation.x = rx; return m; };

/** The stepped base every trophy stands on: dark wood or obsidian, brass trim, and a front plaque the room paints its label onto. */
function plinth(m, tier, w = 0.5) {
  const g = new THREE.Group(), h = 0.1 + tier * 0.012;
  const a = lathe([[0, 0], [w * 0.5, 0], [w * 0.52, 0.02], [w * 0.52, h * 0.55], [w * 0.44, h * 0.7], [w * 0.4, h], [0, h]], m.base); g.add(a);
  const trim = torus(w * 0.5, 0.012, m.metal); trim.position.y = h * 0.62; g.add(trim);
  const top = torus(w * 0.4, 0.009, m.metal); top.position.y = h; g.add(top);
  g.userData.top = h; return g;
}
const gemStud = (m, r = 0.018) => new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), m.gem);
function ornaments(g, m, tier, y, r) {                         // what the chapter adds: a collar, studs, fins, gems, a crown
  if (tier >= 1) { const c = torus(r, 0.012, m.metal); c.position.y = y; g.add(c); }
  if (tier >= 2) for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), m.metal); const a = k * 2.094; s.position.set(Math.cos(a) * 0.2, 0.06, Math.sin(a) * 0.2); g.add(s); }
  if (tier >= 4) for (let k = 0; k < 4; k++) { const s = gemStud(m); const a = k * 1.571 + 0.785; s.position.set(Math.cos(a) * r * 1.02, y + 0.02, Math.sin(a) * r * 1.02); g.add(s); }
  if (tier >= 5) for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; const p = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1, 8), m.metal); p.position.set(Math.cos(a) * r * 0.95, y + 0.07, Math.sin(a) * r * 0.95); p.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); g.add(p); }
}

const ballOn = (id, radius, m, tier) => {
  const g = new THREE.Group(), p = plinth(m, tier), h = p.userData.top; g.add(p);
  const cradle = lathe([[0.001, h], [radius * 0.55, h], [radius * 0.62, h + 0.03], [radius * 0.5, h + 0.06], [radius * 0.36, h + 0.09]], m.metal); g.add(cradle);
  const b = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 30), new THREE.MeshPhysicalMaterial({ map: ballTexture(id), roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.2 }));
  b.position.y = h + radius + 0.06; b.rotation.y = -0.75; b.rotation.x = -0.25; b.userData.ball = true; g.add(b);
  ornaments(g, m, tier, h + 0.05, radius * 0.62);
  g.userData.top = h + radius * 2 + 0.08; g.userData.ballY = b.position.y; g.userData.ball = b; return g;
};
function cup(m, tier) {
  const g = new THREE.Group(), p = plinth(m, tier, 0.5), h = p.userData.top; g.add(p);
  const s = 0.9 + tier * 0.03;
  const body = lathe([[0.001, h], [0.12 * s, h], [0.135 * s, h + 0.03], [0.07 * s, h + 0.08], [0.035 * s, h + 0.16], [0.035 * s, h + 0.3], [0.08 * s, h + 0.36], [0.16 * s, h + 0.42], [0.22 * s, h + 0.58], [0.24 * s, h + 0.76], [0.225 * s, h + 0.82], [0.205 * s, h + 0.82], [0.2 * s, h + 0.76], [0.17 * s, h + 0.6], [0.1 * s, h + 0.5], [0.001, h + 0.48]], m.metal, 44);
  body.material = m.metal.clone(); body.material.side = THREE.DoubleSide; g.add(body);
  const lip = torus(0.215 * s, 0.012, m.metal); lip.position.y = h + 0.82; g.add(lip);
  for (const sx of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.14 * s, 0.022, 10, 26, Math.PI * 1.3), m.metal); hd.position.set(sx * 0.21 * s, h + 0.62, 0); hd.rotation.z = sx > 0 ? -Math.PI * 0.65 : Math.PI - Math.PI * 0.65; hd.scale.set(1, 1.2, 1); g.add(hd); }
  const band = torus(0.205 * s, 0.01, m.metal); band.position.y = h + 0.66; g.add(band);
  if (tier >= 2) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * s, 0.07 * s, 0.012, 24), m.gem); e.rotation.x = Math.PI / 2; e.position.set(0, h + 0.64, 0.205 * s); g.add(e); }
  if (tier === 6) { const crown = new THREE.Group(); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 8), m.metal); sp.position.set(Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12); crown.add(sp); const gm = gemStud(m, 0.014); gm.position.set(Math.cos(a) * 0.12, 0.11, Math.sin(a) * 0.12); crown.add(gm); } crown.position.y = h + 0.82; g.add(crown); }
  ornaments(g, m, Math.min(tier, 3), h + 0.04, 0.16);
  g.userData.top = h + 0.95; return g;
}
function wreathBall(id, radius, m, tier) {
  const g = ballOn(id, radius * 0.85, m, tier), cy = g.userData.ballY, R = radius * 1.55;
  const leafGeo = new THREE.SphereGeometry(1, 12, 8);
  for (const s of [-1, 1]) for (let row = 0; row < 2; row++) for (let k = 0; k < 9; k++) {
    const th = -1.25 + ((k + row * 0.5) / 9) * 2.45, rr = R * (row ? 0.92 : 1.04), x = s * rr * Math.cos(th), y = cy + rr * Math.sin(th) * 0.98 - 0.04;
    const leaf = new THREE.Mesh(leafGeo, m.metal); leaf.scale.set(0.034, 0.1, 0.012); leaf.position.set(x, y, row ? -0.03 : 0.02);
    leaf.rotation.z = -Math.atan2(s * -Math.sin(th), Math.cos(th)) + s * (row ? -0.45 : 0.45); leaf.rotation.y = s * 0.35; g.add(leaf);
  }
  for (const s of [-1, 1]) { const pts = []; for (let k = 0; k <= 14; k++) { const th = -1.3 + (k / 14) * 2.5; pts.push(new THREE.Vector3(s * R * 0.98 * Math.cos(th), cy + R * 0.96 * Math.sin(th) - 0.04, -0.005)); } g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, 0.008, 6), m.metal)); }
  const bow = torus(0.05, 0.016, m.metal, 0); bow.position.set(0, cy - R * 0.98, 0.04); g.add(bow);
  if (tier >= 4) { const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), m.metal); star.position.set(0, cy + R * 1.18, 0); star.scale.set(1, 1.5, 0.6); g.add(star); }
  g.userData.top = cy + R * 1.3; return g;
}

/** One of the 35 match trophies. mode: 'eight' | 'nine' | 'challenge' | 'eightHard' | 'nineHard'; chapter: 0..6. */
export function buildMatchTrophy(mode, chapter) {
  const m = mats(chapter), g = mode === 'eight' ? ballOn(8, 0.15, m, chapter) : mode === 'nine' ? ballOn(9, 0.15, m, chapter) : mode === 'challenge' ? cup(m, chapter) : wreathBall(mode === 'eightHard' ? 8 : 9, 0.15, m, chapter);
  g.scale.setScalar((0.92 + chapter * 0.035) * 1.45); g.userData.height = g.userData.top * g.scale.x; g.userData.kind = 'match'; return g;
}

/** The rival trophies of the wall's case, bigger: cup, coin, cash, pin, globe, comet, golden eight. */
export function buildRivalTrophy(i) {
  const m = mats(Math.min(6, i)), g = new THREE.Group(), p = plinth(m, Math.min(6, i), 0.46), h = p.userData.top; g.add(p);
  const gold = m.metal;
  if (i === 0) { const c = lathe([[0.001, h], [0.11, h], [0.12, h + 0.03], [0.05, h + 0.08], [0.03, h + 0.2], [0.07, h + 0.28], [0.17, h + 0.36], [0.2, h + 0.62], [0.19, h + 0.66], [0.17, h + 0.62], [0.001, h + 0.42]], gold, 40); c.material = gold.clone(); c.material.side = THREE.DoubleSide; g.add(c); for (const sx of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 10, 24, Math.PI * 1.3), gold); hd.position.set(sx * 0.2, h + 0.48, 0); hd.rotation.z = sx > 0 ? -Math.PI * 0.65 : Math.PI - Math.PI * 0.65; g.add(hd); } g.userData.top = h + 0.7; }
  else if (i === 1) { const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 48), gold); coin.rotation.x = Math.PI / 2; coin.position.y = h + 0.24; g.add(coin); const rim = torus(0.2, 0.02, gold, 0); rim.position.y = h + 0.24; g.add(rim); const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), m.gem); star.position.set(0, h + 0.24, 0.03); star.scale.set(1, 1, 0.3); g.add(star); const st = lathe([[0.001, h], [0.07, h], [0.03, h + 0.1], [0.03, h + 0.18]], gold); g.add(st); g.userData.top = h + 0.5; }
  else if (i === 2) { for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.17), new THREE.MeshStandardMaterial({ color: 0x3f8a52, roughness: 0.7 })); b.position.set(0, h + 0.04 + k * 0.075, 0); b.rotation.y = (k - 1.5) * 0.18; g.add(b); const band = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.175), new THREE.MeshStandardMaterial({ color: 0xe0d8b8, roughness: 0.6 })); band.position.copy(b.position); band.rotation.y = b.rotation.y; g.add(band); } g.userData.top = h + 0.4; }
  else if (i === 3) { const pin = lathe([[0.001, h], [0.06, h], [0.07, h + 0.08], [0.085, h + 0.24], [0.07, h + 0.42], [0.04, h + 0.54], [0.036, h + 0.62], [0.05, h + 0.72], [0.057, h + 0.82], [0.045, h + 0.9], [0.001, h + 0.92]], gold, 36); g.add(pin); const r = torus(0.04, 0.01, m.gem, Math.PI / 2); r.position.y = h + 0.66; g.add(r); g.userData.top = h + 0.95; }
  else if (i === 4) { const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 36, 28), new THREE.MeshStandardMaterial({ color: 0x2a7ac8, roughness: 0.18, metalness: 0.3, emissive: 0x0a2a58, emissiveIntensity: 0.9 })); orb.position.y = h + 0.3; g.add(orb); const ring = torus(0.26, 0.014, gold, 1.2); ring.position.y = h + 0.3; ring.rotation.y = 0.3; g.add(ring); const ring2 = torus(0.24, 0.01, gold, 0.4); ring2.position.y = h + 0.3; g.add(ring2); const st = lathe([[0.001, h], [0.1, h], [0.04, h + 0.08], [0.03, h + 0.12]], gold); g.add(st); g.userData.top = h + 0.58; }
  else if (i === 5) { const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 18), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xaad8ff, emissiveIntensity: 0.9, roughness: 0.3 })); head.position.set(0.12, h + 0.44, 0); g.add(head); const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 20), new THREE.MeshStandardMaterial({ color: 0x7ad8ff, emissive: 0x2a88c8, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 })); tail.rotation.z = Math.PI / 2 + 0.6; tail.position.set(-0.12, h + 0.3, 0); g.add(tail); const st = lathe([[0.001, h], [0.07, h], [0.02, h + 0.1], [0.02, h + 0.24]], gold); g.add(st); g.userData.top = h + 0.65; }
  else { const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 40, 30), gold); ball.position.y = h + 0.3; g.add(ball); const disc = new THREE.Mesh(new THREE.CircleGeometry(0.08, 28), new THREE.MeshStandardMaterial({ color: 0x14110c, roughness: 0.4 })); disc.position.set(0, h + 0.31, 0.215); g.add(disc); const crown = new THREE.Group(); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; const sp = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.1, 8), gold); sp.position.set(Math.cos(a) * 0.12, 0.05, Math.sin(a) * 0.12); crown.add(sp); } crown.position.y = h + 0.5; g.add(crown); g.userData.top = h + 0.7; }
  g.scale.setScalar(1.4); g.userData.height = g.userData.top * 1.4; g.userData.kind = 'rival'; return g;
}

/** The Grand Slam: a champion's golden eight in a laurel, on a tall obsidian column. Earned by winning all 35 matches. */
export function buildGrandSlam() {
  const m = mats(6), g = wreathBall(8, 0.2, m, 6), col = lathe([[0, -0.5], [0.24, -0.5], [0.22, -0.42], [0.16, -0.38], [0.16, -0.04], [0.2, 0], [0, 0]], m.base); g.add(col);
  g.traverse((o) => { if (o.userData.ball) o.material = new THREE.MeshStandardMaterial({ color: 0xffd25a, metalness: 1, roughness: 0.14, envMapIntensity: 2, emissive: 0x6a4608, emissiveIntensity: 0.8 }); });
  g.scale.setScalar(1.35); g.userData.height = (g.userData.top + 0.1) * 1.35; g.userData.kind = 'grand'; return g;
}

/** Turn a trophy into its black shadow (or back). The original materials are kept on each mesh. */
export function setShadow(group, on) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData.orig === undefined) o.userData.orig = o.material;
    o.material = on ? shadowMat : o.userData.orig;
  });
  group.userData.shadow = !!on;
}
