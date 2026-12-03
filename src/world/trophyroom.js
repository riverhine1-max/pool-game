// The Trophy Room: a grand hall of its own, reached from the Career wall through a door. Four walls of lit niches:
//   north  THE CHALLENGES   seven Challenge cups
//   west   8-BALL           the seven 8-Ball trophies below, the seven 8-Ball Hard laurels above
//   east   9-BALL           the same for 9-Ball
//   south  THE RIVALS       the seven rival trophies and the Grand Slam, around the door you came in by
// Every trophy is a real 3D model (trophies3d.js). One you have not earned stands in its niche as a black shadow of itself, with its plaque
// reading "? ? ?"; earning it turns the shadow into the trophy (the room plays that when you arrive at its wall).
import * as THREE from 'three';
import { woodTexture } from './textures.js';
import { buildMatchTrophy, buildRivalTrophy, buildGrandSlam, setShadow, TIERS } from './trophies3d.js';
import { CHAPTERS } from '../campaign/chapters.js';
import { CHALLENGES } from '../campaign/rewards.js';

export const ROOM_ORIGIN = [-13.4, -0.8, 3.4];                // the hall sits right behind the door in the billiards room's west wall: its door wall is at x = -7, where the passage ends, and its floor is the room's floor
export const HALF = 6.4, HEIGHT = 5;
export const MODES5 = ['eight', 'nine', 'challenge', 'eightHard', 'nineHard'];
const MODE_NAME = { eight: '8-BALL', nine: '9-BALL', challenge: 'CHALLENGE', eightHard: '8-BALL HARD', nineHard: '9-BALL HARD' };
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const TROPHY_WORD = { eight: '8-Ball Trophy', nine: '9-Ball Trophy', eightHard: '8-Ball Hard Laurel', nineHard: '9-Ball Hard Laurel' };

/** Wall id -> { name, rotation y, which way you look, and the camera spot that shows the whole wall }. */
export const WALL_INFO = {
  N: { name: 'THE CHALLENGES', sub: 'CHALLENGE CUPS', ry: 0, look: [0, 0, -1] },
  E: { name: '9-BALL', sub: '9-BALL AND 9-BALL HARD', ry: -Math.PI / 2, look: [1, 0, 0] },
  S: { name: 'THE RIVALS', sub: 'RIVAL TROPHIES AND THE GRAND SLAM', ry: Math.PI, look: [0, 0, 1] },
  W: { name: '8-BALL', sub: '8-BALL AND 8-BALL HARD', ry: Math.PI / 2, look: [-1, 0, 0] },
};
export const WALL_ORDER = ['N', 'E', 'S', 'W'];

function canvasTex(w, h, draw, opts = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...opts.repeat); } return t; }
const glowTex = (rgb) => canvasTex(128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, `rgba(${rgb},.95)`); g.addColorStop(0.4, `rgba(${rgb},.3)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(0, 0, w, h); });

/** Where every trophy goes: wall, local position along the wall (u) and height (y), and what it is. */
export function trophyLayout() {
  const slots = [];
  const row = (wall, mode, y) => { for (let i = 0; i < 7; i++) slots.push({ wall, kind: 'match', mode, chapter: i, u: (i - 3) * 1.6, y }); };
  row('N', 'challenge', 2.0);
  row('W', 'eight', 1.45); row('W', 'eightHard', 3.15);
  row('E', 'nine', 1.45); row('E', 'nineHard', 3.15);
  const su = [-5.0, -3.9, -2.8, -1.7, 1.7, 2.8, 3.9];
  su.forEach((u, i) => slots.push({ wall: 'S', kind: 'rival', chapter: i, u, y: 1.7 }));
  slots.push({ wall: 'S', kind: 'grand', chapter: 6, u: 5.0, y: 1.7 });
  for (const s of slots) { s.key = s.kind === 'match' ? `m:${s.chapter}:${s.mode}` : s.kind === 'rival' ? `r:${s.chapter}` : 'g'; }
  return slots;
}
/** Names and "how to earn" text for a slot, for the plaques and the info card. */
export function trophyInfo(s) {
  const ch = CHAPTERS[s.chapter];
  if (s.kind === 'grand') return { title: 'THE GRAND SLAM', how: 'WIN EVERY MATCH OF EVERY CHAPTER (35 TROPHIES)', plaque: 'GRAND SLAM' };
  if (s.kind === 'rival') return { title: `${ch.rival.toUpperCase()}'S TROPHY`, how: `CLEAR CHAPTER ${s.chapter + 1} (${ch.title.toUpperCase()}) THE FIRST TIME`, plaque: ch.short };
  const t = s.mode === 'challenge' ? `${CHALLENGES[s.chapter].name} Cup` : TROPHY_WORD[s.mode];
  const how = s.mode === 'challenge' ? `PASS THE CHALLENGE IN CHAPTER ${s.chapter + 1}: ${CHALLENGES[s.chapter].text.toUpperCase()}` : `WIN ${MODE_NAME[s.mode]} IN CHAPTER ${s.chapter + 1} (${ch.title.toUpperCase()})`;
  return { title: `${ch.title.toUpperCase()} · ${t.toUpperCase()}`, how, plaque: `${ROMAN[s.chapter]} · ${MODE_NAME[s.mode]}` };
}

export function buildTrophyRoom(portraits = []) {
  const root = new THREE.Group(); root.name = 'trophyroom'; root.position.set(...ROOM_ORIGIN); root.rotation.y = Math.PI / 2; root.visible = false;      // turned so the hall's south (door) wall faces east, toward the passage
  const brass = new THREE.MeshStandardMaterial({ color: 0xd4a94a, metalness: 1, roughness: 0.26, emissive: 0x3a2608, emissiveIntensity: 0.7, envMapIntensity: 1.6 });
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 41, repeat: [2, 1] }), roughness: 0.4, clearcoat: 0.55 });
  const box = (parent, mat, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };
  const lathe = (pts, mat, seg = 36) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), mat);
  const decor = [];                                         // basic materials that follow the room's light level (fade in as you enter)
  const lit = (m) => { decor.push(m); return m; };

  // ---- floor: cream and green marble tiles with a brass border and a compass ring
  const floorTex = canvasTex(1024, 1024, (c, w, h) => {
    const n = 16, t = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const dark = (i + j) % 2; c.fillStyle = dark ? '#0b221c' : '#a89f88'; c.fillRect(i * t, j * t, t, t); c.strokeStyle = dark ? 'rgba(255,255,255,.06)' : 'rgba(80,60,30,.12)'; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(i * t + Math.random() * t, j * t); c.bezierCurveTo(i * t + Math.random() * t, j * t + t * 0.3, i * t + Math.random() * t, j * t + t * 0.7, i * t + Math.random() * t, j * t + t); c.stroke(); } }
    c.strokeStyle = '#c9a24a'; c.lineWidth = 6; c.strokeRect(10, 10, w - 20, h - 20); c.beginPath(); c.arc(w / 2, h / 2, w * 0.22, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, w * 0.24, 0, 7); c.stroke();
    c.fillStyle = '#c9a24a'; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; c.save(); c.translate(w / 2, h / 2); c.rotate(a); c.beginPath(); c.moveTo(0, -w * 0.2); c.lineTo(10, -w * 0.12); c.lineTo(-10, -w * 0.12); c.fill(); c.restore(); }
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.22, metalness: 0.05, envMapIntensity: 0.7 })); floor.rotation.x = -Math.PI / 2; root.add(floor);

  // ---- ceiling: dark coffers and a chandelier
  const ceilTex = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#1a0f0a'; c.fillRect(0, 0, w, h); const n = 6, t = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { c.fillStyle = '#0c0705'; c.fillRect(i * t + 14, j * t + 14, t - 28, t - 28); c.strokeStyle = 'rgba(217,177,92,.55)'; c.lineWidth = 3; c.strokeRect(i * t + 14, j * t + 14, t - 28, t - 28); c.strokeStyle = 'rgba(217,177,92,.25)'; c.lineWidth = 1.5; c.strokeRect(i * t + 24, j * t + 24, t - 48, t - 48); } });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshBasicMaterial({ map: ceilTex, toneMapped: false, color: 0x6a5a4a })); ceil.rotation.x = Math.PI / 2; ceil.position.y = HEIGHT; root.add(ceil);
  const chand = new THREE.Group(); chand.position.set(0, HEIGHT - 0.9, 0); root.add(chand);
  { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 10, 48), brass); ring.rotation.x = Math.PI / 2; chand.add(ring); const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.03, 10, 40), brass); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.25; chand.add(ring2);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 8), brass); chain.position.y = 0.55; chand.add(chain);
    chand.userData.flames = []; for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, x = Math.cos(a) * 0.95, z = Math.sin(a) * 0.95; const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.6 })); cd.position.set(x, 0.1, z); chand.add(cd); const fl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd58a, toneMapped: false })); fl.scale.y = 1.6; fl.position.set(x, 0.23, z); chand.add(fl); chand.userData.flames.push(fl); }
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ map: glowTex('255,200,120'), transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.25; chand.add(halo); chand.userData.halo = halo; }

  // ---- walls: oxblood damask over mahogany wainscot, crown moulding, corner columns
  const wallTex = canvasTex(1024, 1024, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a0a10'); g.addColorStop(1, '#3d0f18'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(217,177,92,.12)'; c.lineWidth = 2; const st = 128; for (let i = 0; i <= w / st + 1; i++) for (let j = 0; j <= h / st + 1; j++) { const x = i * st + ((j % 2) * st) / 2, y = j * st; c.beginPath(); c.moveTo(x, y - 40); c.quadraticCurveTo(x + 30, y, x, y + 40); c.quadraticCurveTo(x - 30, y, x, y - 40); c.stroke(); c.fillStyle = 'rgba(217,177,92,.07)'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
  }, { repeat: [3, 1.2] });
  const wallMat = new THREE.MeshBasicMaterial({ map: wallTex, toneMapped: false, color: 0x7a6a5a }); decor.push(wallMat);
  const L = HALF * 2, wallPlane = (x, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(L, HEIGHT), wallMat); m.position.set(x, HEIGHT / 2, z); m.rotation.y = ry; root.add(m); };
  wallPlane(0, -HALF, 0); wallPlane(HALF, 0, -Math.PI / 2); wallPlane(-HALF, 0, Math.PI / 2);
  { // the south wall has the doorway in it (the same size as the passage: 1.16 m wide, 2.15 m high)
    const sh = new THREE.Shape(); sh.moveTo(-HALF, 0); sh.lineTo(HALF, 0); sh.lineTo(HALF, HEIGHT); sh.lineTo(-HALF, HEIGHT); sh.lineTo(-HALF, 0);
    const hole = new THREE.Path(); hole.moveTo(-0.58, 0); hole.lineTo(0.58, 0); hole.lineTo(0.58, 2.15); hole.lineTo(-0.58, 2.15); hole.lineTo(-0.58, 0); sh.holes.push(hole);
    const geo = new THREE.ShapeGeometry(sh), uv = geo.attributes.uv, ps = geo.attributes.position; for (let i = 0; i < ps.count; i++) uv.setXY(i, (ps.getX(i) + HALF) / L, ps.getY(i) / HEIGHT);
    const m = new THREE.Mesh(geo, wallMat); m.position.set(0, 0, HALF); m.rotation.y = Math.PI; root.add(m);
  }
  const wains = new THREE.MeshPhysicalMaterial({ color: 0x3a170b, roughness: 0.42, clearcoat: 0.5 });
  for (const w of WALL_ORDER) { const g = new THREE.Group(); g.rotation.y = WALL_INFO[w].ry; g.position.set(...wallPoint(w)); root.add(g); box(g, wains, L, 0.7, 0.1, 0, 0.35, 0.05); box(g, brass, L, 0.025, 0.12, 0, 0.71, 0.06); box(g, wood, L, 0.34, 0.2, 0, HEIGHT - 0.17, 0.1); box(g, brass, L, 0.03, 0.24, 0, HEIGHT - 0.35, 0.11); box(g, brass, L, 0.02, 0.1, 0, 0.18, 0.07); }
  for (const [x, z] of [[-HALF, -HALF], [HALF, -HALF], [-HALF, HALF], [HALF, HALF]]) { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, HEIGHT, 24), new THREE.MeshPhysicalMaterial({ color: 0x4a1c10, roughness: 0.4, clearcoat: 0.5 })); col.position.set(x * 0.985, HEIGHT / 2, z * 0.985); root.add(col); for (const y of [0.1, HEIGHT - 0.1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 24), brass); cap.position.set(x * 0.985, y, z * 0.985); root.add(cap); } }

  function wallPoint(w) { return w === 'N' ? [0, 0, -HALF] : w === 'S' ? [0, 0, HALF] : w === 'E' ? [HALF, 0, 0] : [-HALF, 0, 0]; }
  const wallGroups = {};
  for (const w of WALL_ORDER) { const g = new THREE.Group(); g.rotation.y = WALL_INFO[w].ry; g.position.set(...wallPoint(w)); root.add(g); wallGroups[w] = g; }

  // ---- wall banners (gilt lettering on a dark plaque above each wall's niches)
  const banner = (w, y) => {
    const t = canvasTex(1536, 256, (c, cw, ch) => { c.fillStyle = '#120806'; c.fillRect(0, 0, cw, ch); c.strokeStyle = '#c9a24a'; c.lineWidth = 6; c.strokeRect(10, 10, cw - 20, ch - 20); c.lineWidth = 2; c.strokeRect(24, 24, cw - 48, ch - 48); c.fillStyle = '#e8c466'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 112px "Cinzel", Georgia, serif'; c.letterSpacing = '12px'; c.fillText(WALL_INFO[w].name, cw / 2, ch / 2 - 18); c.font = '500 34px "Oswald", Georgia, sans-serif'; c.letterSpacing = '10px'; c.fillStyle = '#cdbf9f'; c.fillText(WALL_INFO[w].sub, cw / 2, ch / 2 + 64); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.77), lit(new THREE.MeshBasicMaterial({ map: t, toneMapped: false }))); m.position.set(0, y, 0.12); wallGroups[w].add(m);
    box(wallGroups[w], brass, 4.7, 0.03, 0.05, 0, y + 0.41, 0.1); box(wallGroups[w], brass, 4.7, 0.03, 0.05, 0, y - 0.41, 0.1);
  };
  banner('N', 4.4); banner('W', 4.4); banner('E', 4.4); banner('S', 4.4);

  // ---- the niches and the trophies in them
  const spill = canvasTex(128, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,214,150,.95)'); g.addColorStop(0.55, 'rgba(255,200,130,.25)'); g.addColorStop(1, 'rgba(255,200,130,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'destination-in'; const m = c.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.3, 'rgba(0,0,0,.9)'); m.addColorStop(0.5, 'rgba(0,0,0,1)'); m.addColorStop(0.7, 'rgba(0,0,0,.9)'); m.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = m; c.fillRect(0, 0, w, h); });
  const glintT = glowTex('255,236,180'), backT = canvasTex(64, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h * 0.62, 2, w / 2, h * 0.62, h * 0.62); g.addColorStop(0, '#4a2a1c'); g.addColorStop(0.5, '#1c0e0a'); g.addColorStop(1, '#0a0605'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  const slots = trophyLayout(), portraitTex = {};
  const velvet = new THREE.MeshBasicMaterial({ map: backT, toneMapped: false, color: 0x8a7a6a }); decor.push(velvet);
  const shelfMat = new THREE.MeshPhysicalMaterial({ color: 0x2a1209, roughness: 0.35, clearcoat: 0.7 });
  for (const s of slots) {
    const wg = wallGroups[s.wall], wide = s.wall === 'S' ? 1.05 : 1.4, tall = s.kind === 'match' && s.wall !== 'N' ? 1.5 : 1.7;
    const bay = new THREE.Group(); bay.position.set(s.u, s.y, 0); wg.add(bay);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(wide, tall), velvet); back.position.z = 0.03; bay.add(back);
    for (const [bw, bh, bx, by] of [[wide + 0.1, 0.05, 0, tall / 2 + 0.025], [wide + 0.1, 0.05, 0, -tall / 2 - 0.025], [0.05, tall, -wide / 2 - 0.025, 0], [0.05, tall, wide / 2 + 0.025, 0]]) box(bay, brass, bw, bh, 0.1, bx, by, 0.06);
    box(bay, brass, wide + 0.22, 0.04, 0.16, 0, tall / 2 + 0.07, 0.08);
    const shelfY = -tall / 2 + 0.06; box(bay, shelfMat, wide, 0.06, 0.55, 0, shelfY, 0.3); box(bay, brass, wide + 0.02, 0.012, 0.012, 0, shelfY + 0.034, 0.575);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(wide * 1.05, tall * 0.9), new THREE.MeshBasicMaterial({ map: spill, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); pool.position.set(0, tall * 0.05, 0.06); bay.add(pool);
    const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: glintT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glint.position.set(0, shelfY + 0.55, 0.4); bay.add(glint);
    const lamp = box(bay, brass, 0.5, 0.03, 0.14, 0, tall / 2 - 0.02, 0.2);                                      // the picture light over the niche
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.9, toneMapped: false })); bulb.rotation.z = Math.PI / 2; bulb.position.set(0, tall / 2 - 0.045, 0.2); bay.add(bulb); void lamp;
    // the trophy
    const trophy = s.kind === 'match' ? buildMatchTrophy(s.mode, s.chapter) : s.kind === 'rival' ? buildRivalTrophy(s.chapter) : buildGrandSlam();
    { const maxH = tall - 0.34, hh = trophy.userData.height || 1; if (hh > maxH) { trophy.scale.multiplyScalar(maxH / hh); trophy.userData.height = maxH; } }      // never taller than its niche
    const holder = new THREE.Group(); holder.position.set(0, shelfY + 0.03, 0.3); holder.add(trophy); bay.add(holder);
    // the plaque under the niche
    const plaqueC = document.createElement('canvas'); plaqueC.width = 512; plaqueC.height = 128; const plaqueT = new THREE.CanvasTexture(plaqueC); plaqueT.colorSpace = THREE.SRGBColorSpace; plaqueT.anisotropy = 8;
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.25), new THREE.MeshBasicMaterial({ map: plaqueT, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); plaque.position.set(0, -tall / 2 - 0.2, 0.17); bay.add(plaque);
    if (s.kind === 'rival' && portraits[s.chapter]) {                                                              // the rival's portrait over their trophy
      const pm = new THREE.MeshBasicMaterial({ color: 0x222222, toneMapped: false }), pt = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.96), pm); pt.position.set(0, tall / 2 + 0.75, 0.07); bay.add(pt);
      for (const [bw, bh, bx, by] of [[0.8, 0.045, 0, 0.5], [0.8, 0.045, 0, -0.5], [0.045, 1.04, -0.38, 0], [0.045, 1.04, 0.38, 0]]) box(pt, brass, bw, bh, 0.04, bx, by, 0.02);
      const img = new Image(); img.onload = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; pm.map = t; pm.needsUpdate = true; s.portraitMat = pm; }; img.src = portraits[s.chapter]; s.portraitMat = pm; decor.push(pm);
    }
    Object.assign(s, { bay, holder, trophy, pool, glint, bulb, plaqueC, plaqueT, tall, shelfY, earned: false, k: 0, reveal: null, phase: Math.random() * 6.28, baseScale: trophy.scale.x });
    setShadow(trophy, true); paintPlaque(s);
  }
  function paintPlaque(s) {
    const c = s.plaqueC.getContext('2d'), w = 512, h = 128, info = trophyInfo(s);
    c.clearRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, s.earned ? '#e3c068' : '#3a3026'); g.addColorStop(1, s.earned ? '#a8832c' : '#1c1612'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = s.earned ? '#5c3f0e' : '#0c0a08'; c.lineWidth = 6; c.strokeRect(3, 3, w - 6, h - 6); c.strokeStyle = s.earned ? 'rgba(255,245,200,.6)' : 'rgba(255,255,255,.08)'; c.lineWidth = 2; c.strokeRect(12, 12, w - 24, h - 24);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = s.earned ? '#2a1904' : '#6a5e4a'; c.font = '600 44px "Oswald", Georgia, sans-serif'; c.letterSpacing = '4px';
    c.fillText(s.earned ? info.plaque : '?  ?  ?', w / 2, h / 2 + 2); s.plaqueT.needsUpdate = true;
  }

  // ---- the doorway in the south wall (the passage from the Career wall's door arrives here): a gilt frame and arch
  { const wg = wallGroups.S, frame = new THREE.Group(); wg.add(frame);
    box(frame, brass, 0.1, 2.15, 0.2, -0.63, 1.075, 0.1); box(frame, brass, 0.1, 2.15, 0.2, 0.63, 1.075, 0.1);                  // the two posts
    box(frame, brass, 1.36, 0.1, 0.2, 0, 2.2, 0.1); box(frame, brass, 1.5, 0.06, 0.26, 0, 2.3, 0.12); box(frame, brass, 1.62, 0.04, 0.3, 0, 2.35, 0.14);      // the lintel and a stepped cornice
    const key = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.1, 6), brass); key.position.set(0, 2.2, 0.22); key.rotation.x = Math.PI / 2; frame.add(key);
    const lintel = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.2), lit(new THREE.MeshBasicMaterial({ map: canvasTex(512, 96, (c) => { c.fillStyle = '#120806'; c.fillRect(0, 0, 512, 96); c.strokeStyle = '#c9a24a'; c.lineWidth = 4; c.strokeRect(6, 6, 500, 84); c.fillStyle = '#e8c466'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 44px "Cinzel", Georgia, serif'; c.letterSpacing = '8px'; c.fillText('THE LEAGUE', 256, 50); }), toneMapped: false }))); lintel.position.set(0, 2.62, 0.08); frame.add(lintel); }

  // ---- furnishing: a rug, a round table with flowers, leather benches, potted palms, floor lamps, corner sconces, two more chandeliers
  const leather = new THREE.MeshPhysicalMaterial({ color: 0x5a1a1c, roughness: 0.5, clearcoat: 0.3, sheen: 0.6, sheenColor: new THREE.Color(0x9a4a4a) });
  const marbleM = new THREE.MeshPhysicalMaterial({ color: 0xe8e2d4, roughness: 0.18, clearcoat: 0.8, metalness: 0.05 });
  const leafM = new THREE.MeshStandardMaterial({ color: 0x1f5a34, roughness: 0.55 }), leafM2 = new THREE.MeshStandardMaterial({ color: 0x2c7a44, roughness: 0.5 });
  const potM = new THREE.MeshPhysicalMaterial({ color: 0x14302a, roughness: 0.25, clearcoat: 0.9 });
  const lampLights = [];                                                                       // glows that breathe a little
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), new THREE.MeshStandardMaterial({ roughness: 0.95, map: canvasTex(1024, 1024, (c, w, h) => {
    c.fillStyle = '#4a0f18'; c.fillRect(0, 0, w, h);
    for (const [ins, col, lw] of [[24, '#c9a24a', 10], [52, '#8a6a2a', 3], [96, '#c9a24a', 4]]) { c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(ins, ins, w - 2 * ins, h - 2 * ins); }
    c.fillStyle = 'rgba(217,177,92,.35)'; for (let i = 0; i < 12; i++) for (const [x, y] of [[(i + 0.5) * w / 12, 74], [(i + 0.5) * w / 12, h - 74], [74, (i + 0.5) * h / 12], [w - 74, (i + 0.5) * h / 12]]) { c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 10, y); c.lineTo(x, y + 14); c.lineTo(x - 10, y); c.fill(); }
    c.strokeStyle = 'rgba(217,177,92,.5)'; c.lineWidth = 3; for (let r = 90; r < 330; r += 60) { c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.stroke(); }
    c.fillStyle = '#6a1a24'; c.beginPath(); c.arc(w / 2, h / 2, 90, 0, 7); c.fill(); c.fillStyle = '#c9a24a'; c.font = '700 96px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('8', w / 2, h / 2 + 6);
  }) })); rug.rotation.x = -Math.PI / 2; rug.position.y = 0.02; rug.material.polygonOffset = true; rug.material.polygonOffsetFactor = -2; rug.material.polygonOffsetUnits = -2; root.add(rug);
  // leather benches in front of every wall (low, so the plaques stay in view), brass legs
  const bench = (x, z, ry) => { const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry; root.add(b);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.2, 0.62), leather); seat.position.y = 0.38; b.add(seat); const cush = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.54), leather); cush.position.y = 0.52; cush.scale.set(1, 1, 1); b.add(cush);
    for (const sx of [-0.78, 0.78]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.62, 16), leather); arm.rotation.x = Math.PI / 2; arm.position.set(sx, 0.52, 0); b.add(arm); for (const sz of [-0.24, 0.24]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.28, 8), brass); leg.position.set(sx * 0.92, 0.14, sz); b.add(leg); } }
    for (let k = -3; k <= 3; k++) { const st = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), brass); st.position.set(k * 0.22, 0.39, 0.315); b.add(st); } };
  for (const [wx, wz, ry] of [[0, -5.8, 0], [0, 5.8, Math.PI], [5.8, 0, -Math.PI / 2], [-5.8, 0, Math.PI / 2]]) for (const o of [-2.6, 2.6]) { const px = wx + (wx === 0 ? o : 0), pz = wz + (wz === 0 ? o : 0); if (wz === 5.8 && Math.abs(o) < 3) continue; bench(px, pz, ry); }
  // potted palms and tall brass floor lamps in the corners
  const palm = (x, z, sc = 1) => { const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(sc); root.add(g);
    g.add(lathe([[0.001, 0], [0.22, 0], [0.3, 0.1], [0.3, 0.5], [0.34, 0.55], [0.3, 0.58], [0.001, 0.5]], potM)); const rimr = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.02, 8, 28), brass); rimr.rotation.x = Math.PI / 2; rimr.position.y = 0.55; g.add(rimr);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 20), new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: 1 })); soil.position.y = 0.55; g.add(soil);
    const leafGeo = new THREE.SphereGeometry(1, 10, 6);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + Math.random() * 0.3, tilt = 0.5 + Math.random() * 0.7, len = 0.7 + Math.random() * 0.5; const lf = new THREE.Mesh(leafGeo, k % 2 ? leafM : leafM2); lf.scale.set(0.07, len * 0.5, 0.018); const dir = new THREE.Vector3(Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)); lf.position.set(0, 0.6, 0).addScaledVector(dir, len * 0.5); lf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.add(lf); } return g; };
  const lampStand = (x, z) => { const g = new THREE.Group(); g.position.set(x, 0, z); root.add(g);
    g.add(lathe([[0.001, 0], [0.2, 0], [0.22, 0.03], [0.08, 0.1], [0.03, 0.2], [0.03, 1.7], [0.05, 1.74]], brass));
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.38, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.92 })); shade.position.y = 1.86; g.add(shade);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 20), brass); cap.position.y = 2.06; g.add(cap);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: glowTex('255,205,130'), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); glow.position.y = 1.86; g.add(glow); lampLights.push(glow); };
  for (const [x, z] of [[-5.95, -5.95], [5.95, -5.95], [-5.95, 5.95], [5.95, 5.95]]) palm(x, z, 0.85);
  // sconces up the corner columns, and two more chandeliers
  for (const [x, z, ry] of [[-HALF * 0.985 + 0.28, -HALF * 0.985 + 0.28, Math.PI / 4], [HALF * 0.985 - 0.28, -HALF * 0.985 + 0.28, -Math.PI / 4], [-HALF * 0.985 + 0.28, HALF * 0.985 - 0.28, 3 * Math.PI / 4], [HALF * 0.985 - 0.28, HALF * 0.985 - 0.28, -3 * Math.PI / 4]]) {
    const g = new THREE.Group(); g.position.set(x, 3.0, z); g.rotation.y = ry; root.add(g); const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), brass); arm.rotation.x = Math.PI / 2; arm.position.z = 0.11; g.add(arm);
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 18, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide, toneMapped: false })); sh.position.set(0, 0.06, 0.24); g.add(sh);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: glowTex('255,205,130'), transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); gl.position.set(0, 0.08, 0.3); g.add(gl); lampLights.push(gl); }
  const miniChand = (z) => { const g = new THREE.Group(); g.position.set(0, HEIGHT - 0.6, z); root.add(g); const r = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 8, 36), brass); r.rotation.x = Math.PI / 2; g.add(r); const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 6), brass); ch.position.y = 0.3; g.add(ch);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd58a, toneMapped: false })); f.scale.y = 1.5; f.position.set(Math.cos(a) * 0.5, 0.1, Math.sin(a) * 0.5); g.add(f); chand.userData.flames.push(f); }
    const hl = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.MeshBasicMaterial({ map: glowTex('255,200,120'), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); hl.rotation.x = -Math.PI / 2; hl.position.y = 0.1; g.add(hl); lampLights.push(hl); };
  miniChand(-3.8); miniChand(3.8);

  // ---- state and animation
  const api = {
    group: root, slots, walls: wallGroups, chand, time: 0, level: 0,
    /** Set what is earned: `state` = { badges: [[5 flags] x7], rivals: [7 flags], grand }. Newly earned ones are remembered for `revealWall`. */
    setEarned(state, { instant = true } = {}) {
      const all = state.badges.flat().every(Boolean) && state.rivals.every(Boolean);
      for (const s of slots) {
        const now = s.kind === 'match' ? !!state.badges[s.chapter][MODES5.indexOf(s.mode)] : s.kind === 'rival' ? !!state.rivals[s.chapter] : all;
        if (instant) { s.earned = now; s.pendingReveal = false; s.reveal = null; setShadow(s.trophy, !now); paintPlaque(s); }
        else if (now && !s.earned && !s.reveal) s.pendingReveal = true;                    // earned since the room was last seen: stays a shadow until its wall is revealed
      }
    },
    /** Play the "shadow becomes trophy" for what was earned since the last visit, on this wall, one after another. */
    revealWall(w, cb) {
      let n = 0; for (const s of slots) if (s.wall === w && s.pendingReveal) { s.pendingReveal = false; s.reveal = { t: -0.7 - n * 0.9 }; n++; if (cb) cb(s); }
      return n;
    },
    pendingOn(w) { return slots.filter((s) => s.wall === w && s.pendingReveal).length; },
    /** Screen rectangle of a slot (for the click targets). */
    rect(s, project) {
      const p = new THREE.Vector3(); s.holder.getWorldPosition(p); const h = (s.trophy.userData.height || 1) * 0.5, wv = 0.45;
      const wallNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(wallGroups[s.wall].quaternion), right = new THREE.Vector3(1, 0, 0).applyQuaternion(wallGroups[s.wall].quaternion);
      const c = p.clone().add(new THREE.Vector3(0, h, 0)), a = project(c.clone().addScaledVector(right, wv).add(new THREE.Vector3(0, h, 0))), b = project(c.clone().addScaledVector(right, -wv).add(new THREE.Vector3(0, -h, 0)));
      void wallNormal; return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    },
    /** The middle of a trophy and the way its wall faces, as plain arrays (for the close-up camera). */
    centerArr(s) { const p = new THREE.Vector3(); s.holder.getWorldPosition(p); return [p.x, p.y + (s.trophy.userData.height || 1) * 0.5, p.z]; },
    normalArr(w) { const n = new THREE.Vector3(0, 0, 1).applyQuaternion(wallGroups[w].quaternion).applyQuaternion(root.quaternion); return [n.x, n.y, n.z]; },
    /** World position of the middle of a trophy (for the close-up camera). */
    center(s) { const p = new THREE.Vector3(); s.holder.getWorldPosition(p); p.y += (s.trophy.userData.height || 1) * 0.5; return p; },
    update(dt) {
      dt = Math.min(dt, 0.1); this.time += dt; const t = this.time;
      if (!root.visible) return;
      const dk = 0.2 + 0.8 * this.level; for (const m of decor) if (m.color) m.color.setScalar(m === wallMat ? 0.48 * dk : m === velvet ? 0.6 * dk : dk);
      lampLights.forEach((g, i) => { g.material.opacity = (0.34 + 0.08 * Math.sin(t * 1.3 + i * 2.1)) * this.level; });
      chand.userData.flames.forEach((f, i) => { f.scale.y = 1.5 + 0.25 * Math.sin(t * 7 + i * 1.7) + 0.1 * Math.sin(t * 13 + i); }); chand.userData.halo.material.opacity = (0.24 + 0.04 * Math.sin(t * 2.2)) * this.level;
      for (const s of slots) {
        const e = s.earned || s.reveal;
        s.pool.material.opacity = (s.earned ? 0.5 : 0.16) * this.level; s.bulb.material.opacity = (0.4 + 0.5 * (s.earned ? 1 : 0.3)) * this.level;
        if (s.earned && !s.reveal) { s.trophy.rotation.y = Math.sin(t * 0.45 + s.phase) * 0.22; s.glint.material.opacity = (0.16 + 0.12 * Math.sin(t * 1.5 + s.phase)) * this.level; }
        else if (!s.reveal) { s.trophy.rotation.y = 0; s.glint.material.opacity = 0; }
        void e;
        const r = s.reveal;
        if (r) {                                                                                                     // shadow -> trophy: a swell of light, the swap, a settle
          r.t += dt; const k = Math.max(0, r.t);
          if (r.t >= 0 && !r.swapped && k > 0.55) { r.swapped = true; s.earned = true; setShadow(s.trophy, false); paintPlaque(s); r.onSwap && r.onSwap(s); }
          const swell = Math.sin(Math.min(1, k / 1.6) * Math.PI);
          s.glint.material.opacity = Math.max(0, swell) * 1.0 * this.level; s.glint.scale.setScalar(1 + swell * 1.6); s.pool.material.opacity = (0.16 + swell * 0.7) * this.level;
          s.trophy.scale.setScalar(s.baseScale * (1 + 0.06 * swell)); s.trophy.rotation.y += dt * 2.5 * swell;
          if (k > 1.9) { s.reveal = null; s.glint.scale.setScalar(1); s.trophy.scale.setScalar(s.baseScale); s.trophy.rotation.y = 0; }
        }
        if (s.trophy.userData.ball && s.earned) s.trophy.userData.ball.rotation.y += dt * 0.25;
        if (s.trophy.userData.spin && s.earned) { s.trophy.userData.spin.rotation.y += dt * 0.7; s.trophy.userData.spin.rotation.x += dt * 0.3; }
      }
    },
  };
  return api;
}
export { TIERS };
