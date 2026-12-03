// The campaign wall: the room's south wall dressed as seven framed chapter windows under a gilt frieze and cornice. A rival's portrait hangs in
// each frame under its own brass picture light and numeral crest; below it a wooden plaque holds five brass-ringed medallions, one for each way
// to play that rival (8-Ball, 9-Ball, Challenge, 8-Ball Hard, 9-Ball Hard), which light up as they are earned. Velvet swags join the frames.
// A frame is covered by black velvet (locked), uncovered and spot-lit (current), or has a wax seal pressed on its corner (cleared); the portrait
// stays in colour either way. Everything moves: lights come up in sequence, a cover is pulled away, a seal is stamped down, a medallion pops
// into its socket, the velvet and swags sway, dust drifts in the light. Nothing switches on or off.

import * as THREE from 'three';
import { glowPlane } from './room.js';
import { woodTexture } from './textures.js';
import { WALL_Z, FRAME_X, FRAME_W, FRAME_H, FRAME_Y } from './campaigndims.js';

export { WALL_Z, FRAME_X, FRAME_W, FRAME_H, FRAME_Y };
const FLOOR_Y = -0.8;

const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const easeBack = (k) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

export function buildCampaignWall(portraits) {
  const root = new THREE.Group(); root.name = 'campaignwall'; root.position.set(0, 0, WALL_Z - 0.012); root.rotation.y = Math.PI;      // local +z points into the room; local x = -world x
  const lx = (x) => -x;
  const brass = new THREE.MeshStandardMaterial({ color: 0xd2a850, metalness: 1, roughness: 0.26, emissive: 0x3a2608, emissiveIntensity: 0.7 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe6b84c, metalness: 1, roughness: 0.28, emissive: 0x4a3410, emissiveIntensity: 0.8 });
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 97, repeat: [2, 1] }), roughness: 0.42, clearcoat: 0.5 });
  const velvetMat = new THREE.MeshPhysicalMaterial({ color: 0x14141c, roughness: 0.8, emissive: 0x0e0e16, sheen: 1, sheenColor: new THREE.Color(0x6a6a90), sheenRoughness: 0.45, side: THREE.DoubleSide });
  const T = [];                                                             // running tweens
  const tween = (obj, key, to, dur, delay = 0, ease = easeIO) => { T.push({ obj, key, from: null, to, dur, delay, t: 0, ease }); };
  const frames = [];
  const spillTex = canvasTex(128, 128, (c, w, h) => {                       // light falling from the picture lamp: strongest at the top, easing off down and sideways (no hard edges)
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,214,150,1)'); g.addColorStop(0.5, 'rgba(255,200,130,0.28)'); g.addColorStop(1, 'rgba(255,200,130,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-in'; const m = c.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.22, 'rgba(0,0,0,0.85)'); m.addColorStop(0.5, 'rgba(0,0,0,1)'); m.addColorStop(0.78, 'rgba(0,0,0,0.85)'); m.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = m; c.fillRect(0, 0, w, h);
  });

  // ---- the marble base, the brass rail and its posts, the frieze and cornice over the frames
  const x0 = -4.75, x1 = 7.95, cx = (x0 + x1) / 2, len = x1 - x0;
  const marble = canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#17141a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(217,177,92,.35)'; c.lineWidth = 1.4; for (let i = 0; i < 26; i++) { c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += 20 + Math.random() * 50; y += (Math.random() - 0.5) * 40; c.lineTo(x, y); } c.stroke(); } });
  marble.wrapS = THREE.RepeatWrapping; marble.repeat.set(len / 3, 1);
  const baseTop = FLOOR_Y + 0.1;
  const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.16), new THREE.MeshStandardMaterial({ map: marble, roughness: 0.3, metalness: 0.15, emissive: 0x0c0a0e })); base.position.set(lx(cx), FLOOR_Y + 0.05, 0.08); root.add(base);
  const capLine = new THREE.Mesh(new THREE.BoxGeometry(len, 0.014, 0.17), brass); capLine.position.set(lx(cx), baseTop + 0.007, 0.085); root.add(capLine);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 16), brass); rail.rotation.z = Math.PI / 2; rail.position.set(lx(cx), FLOOR_Y + 0.62, 0.3); root.add(rail);
  for (let x = x0 + 0.2; x <= x1; x += 1.5) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 10), brass); post.position.set(lx(x), FLOOR_Y + 0.32, 0.3); root.add(post);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 14), brass); ball.position.set(lx(x), FLOOR_Y + 0.64, 0.3); root.add(ball);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.02, 16), brass); foot.position.set(lx(x), FLOOR_Y + 0.012, 0.3); root.add(foot);
  }
  // the frieze: a dark walnut band with gilt lettering between two mouldings, a cove and a dentilled cornice above it (self-lit so it reads in the dark upper wall)
  const decor = [];                                                         // materials that brighten with the wall's lights
  const decorMat = (m) => { decor.push(m); return m; };
  const friezeTex = canvasTex(2048, 160, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a1308'); g.addColorStop(0.5, '#3d1d0c'); g.addColorStop(1, '#22100a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h; y += 5) { c.beginPath(); c.moveTo(0, y + Math.random() * 3); c.lineTo(w, y + Math.random() * 3); c.stroke(); }
    c.strokeStyle = 'rgba(224,180,92,.75)'; c.lineWidth = 3; c.strokeRect(-4, 14, w + 8, h - 28); c.lineWidth = 1.2; c.strokeRect(-4, 22, w + 8, h - 44);
    c.fillStyle = '#e0b45c'; c.font = '600 54px "Oswald", Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const words = ['THE LEAGUE', 'SEVEN RIVALS', 'ONE CHAMPION']; words.forEach((t, k) => { const x = (k + 0.5) * w / 3; c.letterSpacing = '14px'; c.fillText(t, x, h / 2 + 2); c.fillStyle = '#e0b45c'; const dx = (k + 1) * w / 3; c.save(); c.translate(dx, h / 2); c.rotate(Math.PI / 4); c.fillRect(-7, -7, 14, 14); c.restore(); });
  });
  friezeTex.wrapS = THREE.RepeatWrapping; friezeTex.repeat.set(len / 7.2, 1);
  const frieze = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.46), decorMat(new THREE.MeshBasicMaterial({ map: friezeTex, toneMapped: false }))); frieze.position.set(lx(cx), 2.56, 0.012); root.add(frieze);
  const mold = (y, h, d, mat = wood, z = 0.03) => { const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, d), mat); m.position.set(lx(cx), y, z); root.add(m); return m; };
  mold(2.305, 0.05, 0.06); mold(2.335, 0.016, 0.07, gold, 0.032);
  mold(2.79, 0.04, 0.06); mold(2.82, 0.016, 0.07, gold, 0.032);
  mold(2.875, 0.07, 0.09); mold(2.93, 0.05, 0.13); mold(2.985, 0.06, 0.17); mold(3.025, 0.018, 0.19, gold, 0.095);
  { const dg = new THREE.BoxGeometry(0.05, 0.05, 0.06), n = Math.floor(len / 0.11), im = new THREE.InstancedMesh(dg, wood, n), mt = new THREE.Matrix4();           // dentils under the cornice
    for (let k = 0; k < n; k++) { mt.makeTranslation(lx(x0 + 0.06 + k * 0.11), 2.92, 0.075); im.setMatrixAt(k, mt); } root.add(im); }

  // ---- the five medallion faces (8-Ball, 9-Ball, Challenge, 8-Ball Hard, 9-Ball Hard), drawn once and shared by every plaque
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const faceTex = (kind) => canvasTex(128, 128, (c, w, h) => {
    const g = c.createRadialGradient(w * 0.4, h * 0.35, 4, w / 2, h / 2, w * 0.62); g.addColorStop(0, '#3a2412'); g.addColorStop(1, '#150b05'); c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, 7); c.fill();
    const ball = (cxx, cyy, r, num, band) => {
      const bg = c.createRadialGradient(cxx - r * 0.35, cyy - r * 0.4, 1, cxx, cyy, r * 1.1); if (band) { bg.addColorStop(0, '#fffbe8'); bg.addColorStop(1, '#cbbd92'); } else { bg.addColorStop(0, '#666'); bg.addColorStop(0.3, '#1c1c1c'); bg.addColorStop(1, '#000'); }
      c.fillStyle = bg; c.beginPath(); c.arc(cxx, cyy, r, 0, 7); c.fill();
      if (band) { c.save(); c.beginPath(); c.arc(cxx, cyy, r, 0, 7); c.clip(); const yg = c.createLinearGradient(0, cyy - r, 0, cyy + r); yg.addColorStop(0, '#f6c93c'); yg.addColorStop(1, '#c78a10'); c.fillStyle = yg; c.fillRect(cxx - r, cyy - r * 0.46, r * 2, r * 0.92); c.restore(); }
      c.fillStyle = '#f4ecd2'; c.beginPath(); c.arc(cxx, cyy, r * 0.46, 0, 7); c.fill(); c.fillStyle = '#111'; c.font = `700 ${Math.round(r * 0.66)}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(num), cxx, cyy + r * 0.04);
      c.fillStyle = 'rgba(255,255,255,.38)'; c.beginPath(); c.ellipse(cxx - r * 0.34, cyy - r * 0.42, r * 0.28, r * 0.15, -0.55, 0, 7); c.fill();
    };
    const laurel = () => { c.fillStyle = '#d9a73a'; for (const sd of [-1, 1]) for (let k = 0; k < 7; k++) { const t = k / 6, a = (-62 + t * 138) * Math.PI / 180, x = w / 2 + sd * 49 * Math.cos(a), y = h / 2 + 3 - 49 * Math.sin(a); c.save(); c.translate(x, y); c.rotate(sd * (-0.5 + t * 1.9)); c.beginPath(); c.ellipse(0, 0, 4.2, 10.5, 0, 0, 7); c.fill(); c.restore(); } };
    if (kind === 0) ball(w / 2, h / 2, 40, 8, false);
    else if (kind === 1) ball(w / 2, h / 2, 40, 9, true);
    else if (kind === 2) { const tg = c.createLinearGradient(30, 0, 98, 0); tg.addColorStop(0, '#8a5f14'); tg.addColorStop(0.4, '#f4d680'); tg.addColorStop(1, '#7d5410'); c.fillStyle = tg; c.strokeStyle = tg; c.lineWidth = 6; c.beginPath(); c.moveTo(36, 28); c.bezierCurveTo(6, 26, 10, 62, 44, 66); c.moveTo(92, 28); c.bezierCurveTo(122, 26, 118, 62, 84, 66); c.stroke(); c.beginPath(); c.moveTo(34, 20); c.lineTo(94, 20); c.bezierCurveTo(94, 58, 80, 70, 70, 74); c.lineTo(70, 88); c.lineTo(86, 88); c.lineTo(86, 100); c.lineTo(42, 100); c.lineTo(42, 88); c.lineTo(58, 88); c.lineTo(58, 74); c.bezierCurveTo(48, 70, 34, 58, 34, 20); c.fill(); }
    else { laurel(); ball(w / 2, h / 2 + 2, 30, kind === 3 ? 8 : 9, kind === 4); }
  });
  const FACES = [faceTex(0), faceTex(1), faceTex(2), faceTex(3), faceTex(4)];
  const LABELS = ['8-BALL', '9-BALL', 'CHALLENGE', '8 HARD', '9 HARD'];
  const waxMat = new THREE.MeshPhysicalMaterial({ color: 0xcf9422, roughness: 0.34, clearcoat: 0.85, clearcoatRoughness: 0.22, emissive: 0x5a3606, emissiveIntensity: 0.75, sheen: 0.6, sheenColor: new THREE.Color(0xffd98a) });
  const waxDark = new THREE.MeshPhysicalMaterial({ color: 0x9c6a12, roughness: 0.42, clearcoat: 0.6, emissive: 0x3a2204, emissiveIntensity: 0.6 });
  const embossTex = canvasTex(256, 256, (c, w, h) => {                      // the seal's stamped emblem: an eight ball in a ring, raised (light edge up-left, shadow down-right)
    c.fillStyle = '#b8801a'; c.fillRect(0, 0, w, h);
    const draw = (dx, dy, col) => { c.save(); c.translate(dx, dy); c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, h / 2, 96, 0, 7); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 60, 0, 7); c.fill(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(w / 2, h / 2, 28, 0, 7); c.fill(); c.restore(); };
    c.globalCompositeOperation = 'source-over'; draw(4, 4, '#6f4608'); draw(-3, -3, '#f6d27a'); draw(0, 0, '#c58d1f');
    c.fillStyle = '#e8b845'; c.font = '700 70px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('8', w / 2 - 2, h / 2 + 4);
  });
  function buildSeal(r) {                                                   // an irregular pool of wax with a raised rim, a pressed emblem and two drips
    const g = new THREE.Group();
    const geo = new THREE.CylinderGeometry(r, r * 1.05, 0.026, 56, 1), pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v++) { const x = pos.getX(v), z = pos.getZ(v), th = Math.atan2(z, x), rr = Math.hypot(x, z); if (rr < 1e-5) continue; const k = 1 + 0.055 * Math.sin(3 * th + 0.6) + 0.04 * Math.sin(5 * th + 2.1) + 0.028 * Math.sin(9 * th + 4.2); pos.setX(v, x * k); pos.setZ(v, z * k); }
    geo.computeVertexNormals();
    const blob = new THREE.Mesh(geo, waxMat); blob.rotation.x = Math.PI / 2; g.add(blob);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.8, 0.0125, 10, 56), waxMat); rim.position.z = 0.016; rim.scale.set(1.02, 0.98, 1); g.add(rim);
    const inner = new THREE.Mesh(new THREE.CircleGeometry(r * 0.76, 48), new THREE.MeshPhysicalMaterial({ map: embossTex, roughness: 0.3, clearcoat: 0.9, emissive: 0x4a2c04, emissiveIntensity: 0.55 })); inner.position.z = 0.0135; g.add(inner);
    for (const [dx, len, rad] of [[0.34, 0.1, 0.04], [-0.2, 0.065, 0.03]]) {                  // drips: a stretched blob that thins to a bead
      const d = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 12), waxDark); d.scale.set(0.9, 1.9, 0.5); d.position.set(dx * r * 1.7, -r * 1.02 - len * 0.35, 0); g.add(d);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.45, rad * 0.8, len, 10), waxDark); t.scale.z = 0.5; t.position.set(dx * r * 1.7, -r * 0.98 - len * 0.1, -0.002); g.add(t);
    }
    return g;
  }
  const crestTex = (n) => canvasTex(256, 96, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f1d58a'); g.addColorStop(0.5, '#c8963a'); g.addColorStop(1, '#8a6118'); c.fillStyle = g;
    c.beginPath(); c.moveTo(10, h / 2); c.quadraticCurveTo(10, 8, 60, 8); c.lineTo(w - 60, 8); c.quadraticCurveTo(w - 10, 8, w - 10, h / 2); c.quadraticCurveTo(w - 10, h - 8, w - 60, h - 8); c.lineTo(60, h - 8); c.quadraticCurveTo(10, h - 8, 10, h / 2); c.fill();
    c.strokeStyle = '#5a3c0c'; c.lineWidth = 3; c.stroke(); c.strokeStyle = 'rgba(255,240,190,.7)'; c.lineWidth = 1.5; c.strokeRect(34, 20, w - 68, h - 40);
    c.fillStyle = '#2a1706'; c.font = '700 44px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ROMAN[n], w / 2, h / 2 + 3);
  });
  const glossTex = canvasTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(w * 0.34, h * 0.3, 0, w * 0.34, h * 0.3, w * 0.62); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  const checkTex = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#e9b93f'; c.beginPath(); c.arc(32, 32, 31, 0, 7); c.fill(); c.strokeStyle = '#6a4608'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#1b2a10'; c.lineWidth = 8; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(17, 34); c.lineTo(28, 45); c.lineTo(47, 20); c.stroke(); });
  const glintTexM = canvasTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,236,170,1)'); g.addColorStop(0.35, 'rgba(255,210,120,.45)'); g.addColorStop(1, 'rgba(255,190,90,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });

  // ---- one chapter window
  portraits.forEach((src, i) => {
    const w = FRAME_W[i], h = FRAME_H[i], f = new THREE.Group(); f.position.set(lx(FRAME_X[i]), FRAME_Y[i], 0); root.add(f);
    const st = { i, light: 0, cover: 1, group: f, w, h, sway: Math.random() * 6.28, phase: Math.random() * 6.28, meds: [] };
    // backing, portrait (always in colour), brass frame
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x0b0806 })); back.position.z = 0.012; f.add(back);
    st.portraitMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), st.portraitMat); pMesh.position.z = 0.02; f.add(pMesh);
    const img = new Image(); img.onload = () => {
      const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
      if (w / h > 0.8) { const asp = (w / h) / (img.width / img.height); tex.repeat.set(1, 1 / asp); tex.offset.set(0, (1 - 1 / asp) / 2); }       // the wide champion frame shows the middle of the portrait
      st.portraitMat.map = tex; st.portraitMat.needsUpdate = true;
    }; img.src = src;
    const bar = (bw, bh, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.06), brass); b.position.set(x, y, 0.04); f.add(b); };
    const t = 0.05; bar(w + 2 * t, t, 0, h / 2 + t / 2); bar(w + 2 * t, t, 0, -h / 2 - t / 2); bar(t, h, -w / 2 - t / 2, 0); bar(t, h, w / 2 + t / 2, 0);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), brass); s2.position.set(sx * (w / 2 + t / 2), sy * (h / 2 + t / 2), 0.07); f.add(s2); }
    // picture light over the frame, and the pool of light on the wall and the portrait
    const lamp = new THREE.Group(); lamp.position.set(0, h / 2 + 0.56, 0.02); f.add(lamp);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 8), brass); arm.rotation.x = Math.PI / 2; arm.position.set(0, 0, 0.11); lamp.add(arm);
    const bulbBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, Math.min(0.9, w * 0.6), 14), brass); bulbBar.rotation.z = Math.PI / 2; bulbBar.position.set(0, 0, 0.22); lamp.add(bulbBar);
    st.bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, Math.min(0.88, w * 0.58), 10), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0, toneMapped: false })); st.bulb.rotation.z = Math.PI / 2; st.bulb.position.set(0, -0.016, 0.22); lamp.add(st.bulb);
    st.wash = glowPlane(w * 2.5, h * 1.7, [255, 190, 110], 0); st.wash.position.set(0, 0, 0.006); f.add(st.wash);
    st.spill = new THREE.Mesh(new THREE.PlaneGeometry(w, h * 0.62), new THREE.MeshBasicMaterial({ map: spillTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); st.spill.position.set(0, h * 0.19, 0.09); f.add(st.spill);
    // the badge plaque over the frame: five brass-ringed medallions, one per way to play, each over its own nameplate
    const pw = w + 0.1, ph = 0.38, py = h / 2 + 0.05 + ph / 2;
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.05), wood); plaque.position.set(0, py, 0.03); f.add(plaque);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.02, 0.014, 0.056), brass); trim.position.set(0, py + ph / 2, 0.03); f.add(trim);
    const sp = Math.min(0.3, (pw - 0.12) / 5), strip = canvasTex(Math.round(pw * 420), 64, (c, cw, ch) => {
      c.clearRect(0, 0, cw, ch); c.font = '600 21px "Oswald", Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      LABELS.forEach((txt, k) => { const x = cw / 2 + (k - 2) * sp * 420, tw = Math.min(sp * 420 - 6, 112); c.fillStyle = '#b08a38'; c.fillRect(x - tw / 2, 6, tw, ch - 12); c.strokeStyle = '#5c3f0e'; c.lineWidth = 2; c.strokeRect(x - tw / 2, 6, tw, ch - 12); c.fillStyle = '#2a1904'; c.font = `600 ${txt.length > 7 ? 17 : 20}px "Oswald", Georgia, sans-serif`; c.fillText(txt, x, ch / 2 + 1); });
    });
    const labels = new THREE.Mesh(new THREE.PlaneGeometry(pw, pw * 64 / Math.round(pw * 420)), decorMat(new THREE.MeshBasicMaterial({ map: strip, transparent: true, toneMapped: false }))); labels.position.set(0, py - 0.105, 0.06); f.add(labels);
    for (let k = 0; k < 5; k++) {
      const m = { k: 0, pop: 0, g: new THREE.Group() }; m.g.position.set((k - 2) * sp, py + 0.045, 0.058); f.add(m.g);
      const sock = new THREE.Mesh(new THREE.CircleGeometry(0.088, 30), new THREE.MeshBasicMaterial({ color: 0x080403 })); sock.position.z = -0.003; m.g.add(sock);
      m.faceMat = new THREE.MeshBasicMaterial({ map: FACES[k], color: 0x222222, transparent: true, toneMapped: false }); const face = new THREE.Mesh(new THREE.CircleGeometry(0.074, 30), m.faceMat); face.position.z = 0.004; m.g.add(face);
      m.ringMat = new THREE.MeshStandardMaterial({ color: 0x4a3a1c, metalness: 1, roughness: 0.3, emissive: 0x000000 });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.0125, 12, 40), m.ringMat); ring.position.z = 0.007; m.g.add(ring);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.069, 0.006, 8, 40), m.ringMat); ring2.position.z = 0.004; m.g.add(ring2);
      m.gloss = new THREE.Mesh(new THREE.CircleGeometry(0.07, 28), new THREE.MeshBasicMaterial({ map: glossTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.gloss.position.z = 0.012; m.g.add(m.gloss);
      m.chk = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), new THREE.MeshBasicMaterial({ map: checkTex, transparent: true, toneMapped: false })); m.chk.position.set(0.07, -0.07, 0.025); m.chk.scale.setScalar(0.0001); m.g.add(m.chk);
      m.glow = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: glintTexM, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); m.glow.position.z = 0.02; m.g.add(m.glow);
      st.meds.push(m);
    }
    // the black velvet cover (pinned along the top edge; it gathers upward when pulled), with a gold fringe and two tassels
    st.velvet = new THREE.Group(); st.velvet.position.set(0, h / 2 - 0.015, 0.055); f.add(st.velvet);
    const vg = new THREE.PlaneGeometry(w - 0.03, h - 0.03, 14, 18); vg.translate(0, -(h - 0.03) / 2, 0);
    st.vMesh = new THREE.Mesh(vg, velvetMat); st.velvet.add(st.vMesh); st.vBase = vg.attributes.position.array.slice();
    st.fringe = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.035, 0.012), gold); st.velvet.add(st.fringe);
    st.tassels = [-1, 1].map((sx) => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 10), gold); m.rotation.z = Math.PI; m.userData.sx = sx; st.velvet.add(m); return m; });
    // the wax seal, pressed on the frame's lower corner
    const sr = Math.min(0.15, w * 0.13); st.sealHome = new THREE.Vector3(w / 2 - 0.02, -h / 2 + 0.07, 0.085);
    st.seal = buildSeal(sr); st.seal.position.copy(st.sealHome); st.seal.rotation.z = (i % 2 ? 0.25 : -0.2); st.seal.scale.setScalar(0.0001); f.add(st.seal);
    st.ring = glowPlane(0.8, 0.8, [255, 215, 140], 0); st.ring.position.set(st.sealHome.x, st.sealHome.y, 0.1); f.add(st.ring);
    frames.push(st);
  });

  // ---- velvet swags between neighbouring frames: a pleated drape hung from brass knobs at the frame edges, swaying in a draught
  const swagMat = new THREE.MeshPhysicalMaterial({ color: 0x7e0f1c, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xd2505e), sheenRoughness: 0.4, emissive: 0x1c0206, side: THREE.DoubleSide });
  const swags = [], NU = 30, NV = 5;
  for (let i = 0; i < frames.length - 1; i++) {
    const ay = FRAME_Y[i] + 0.3, by = FRAME_Y[i + 1] + 0.3;
    const xa = lx(FRAME_X[i] - FRAME_W[i] / 2 - 0.07), xb = lx(FRAME_X[i + 1] + FRAME_W[i + 1] / 2 + 0.07);
    for (const [x, y] of [[xa, ay], [xb, by]]) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 12), brass); k.position.set(x, y, 0.07); root.add(k);
      const rose = new THREE.Mesh(new THREE.SphereGeometry(0.046, 14, 10), swagMat); rose.scale.set(1, 1, 0.6); rose.position.set(x, y - 0.012, 0.085); root.add(rose);        // the gathered end of the cloth
    }
    const geo = new THREE.PlaneGeometry(1, 1, NU, NV), mesh = new THREE.Mesh(geo, swagMat); mesh.frustumCulled = false; root.add(mesh);
    const tassel = new THREE.Group(); { const cone = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.1, 10), gold); cone.rotation.z = Math.PI; cone.position.y = -0.05; tassel.add(cone); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), gold); knob.position.y = 0.002; tassel.add(knob); } root.add(tassel);
    swags.push({ geo, mesh, tassel, xa, xb, ay, by, phase: Math.random() * 6.28, drop: 0.075 + Math.random() * 0.02 });
  }
  function updateSwags(tm) {
    for (const sw of swags) {
      const pos = sw.geo.attributes.position, wind = 0.6 + 0.4 * Math.sin(tm * 0.31 + sw.phase * 2);                        // a draught that comes and goes
      for (let row = 0; row <= NV; row++) {
        const v = row / NV;
        for (let col = 0; col <= NU; col++) {
          const u = col / NU, sag = Math.sin(Math.PI * u), x = sw.xa + (sw.xb - sw.xa) * u, yTop = sw.ay + (sw.by - sw.ay) * u - 0.085 * sag;
          const depth = (0.04 + sw.drop * Math.pow(sag, 1.1)) * (1 + 0.07 * Math.sin(u * 22 + 1));                         // the drape is deepest in the middle, its lower edge scalloped
          const pleat = 0.017 * Math.sin(u * Math.PI * 9 + v * 0.6) * (0.35 + 0.65 * v);                                    // vertical folds, deeper toward the hem
          const flutter = 0.014 * wind * Math.sin(tm * 1.25 + u * 5 + sw.phase + v * 1.3) * (0.25 + sag) * v;               // the hem lifts and settles
          const idx = (row * (NU + 1) + col) * 3;
          pos.array[idx] = x + 0.008 * wind * Math.sin(tm * 0.8 + u * 3 + sw.phase) * v; pos.array[idx + 1] = yTop - v * depth; pos.array[idx + 2] = 0.088 + pleat + flutter + 0.03 * sag * (1 - v);
        }
      }
      pos.needsUpdate = true; sw.geo.computeVertexNormals();
      const mid = Math.floor(NU / 2), hem = (NV * (NU + 1) + mid) * 3; sw.tassel.position.set(pos.array[hem], pos.array[hem + 1] - 0.005, pos.array[hem + 2] + 0.004); sw.tassel.rotation.z = Math.sin(tm * 1.25 + sw.phase + 6.5) * 0.12 * wind;
    }
  }
  updateSwags(0);

  // ---- the trophy case at the end of the row
  const trophies = [];
  { const cx2 = -3.95, cab = new THREE.Group(); cab.position.set(lx(cx2), 0, 0); root.add(cab);
    const W = 0.78, D = 0.3, H = 1.7, y0 = FLOOR_Y + 0.36;
    const add = (m, bw, bh, bd, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); b.position.set(x, y, z); cab.add(b); };
    add(wood, W, 0.55, D, 0, y0 + 0.275, D / 2);
    add(new THREE.MeshBasicMaterial({ color: 0x0f3a3a, toneMapped: false }), W - 0.08, H - 0.55, 0.01, 0, y0 + 0.55 + (H - 0.55) / 2, 0.01);
    for (const sx of [-1, 1]) add(wood, 0.04, H - 0.55, D, sx * (W / 2 - 0.02), y0 + 0.55 + (H - 0.55) / 2, D / 2);
    add(wood, W + 0.08, 0.1, D + 0.05, 0, y0 + H + 0.05, (D + 0.05) / 2); add(brass, W + 0.09, 0.012, D + 0.06, 0, y0 + H + 0.105, (D + 0.05) / 2);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.08, H - 0.55), new THREE.MeshBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.06, depthWrite: false, toneMapped: false })); glass.position.set(0, y0 + 0.55 + (H - 0.55) / 2, D - 0.01); cab.add(glass);
    const gl = glowPlane(W * 1.5, 1.3, [255, 200, 120], 0.45); gl.position.set(0, y0 + 1.1, 0.05); cab.add(gl);
    const pts = [[0, 0.075, 0.1], [0.14, 0.05, 0.1]]; void pts;
    const cupGeo = new THREE.LatheGeometry([[0, 0], [0.048, 0], [0.052, 0.012], [0.03, 0.022], [0.011, 0.045], [0.011, 0.088], [0.03, 0.108], [0.05, 0.124], [0.066, 0.17], [0.062, 0.225], [0.054, 0.236]].map(([x, y]) => new THREE.Vector2(x, y)), 26);
    const hGeo = new THREE.TorusGeometry(0.036, 0.0065, 8, 18, Math.PI);
    // two glass shelves; the seven rival trophies stand on the case floor and the shelves, and fill in as the chapters are won
    for (const y of [y0 + 0.55 + 0.36, y0 + 0.55 + 0.82]) add(new THREE.MeshStandardMaterial({ color: 0xcfe0dc, transparent: true, opacity: 0.55, roughness: 0.15 }), W - 0.08, 0.018, D - 0.02, 0, y - 0.009, D / 2);
    const slots = [[-0.22, y0 + 0.55], [0, y0 + 0.55], [0.22, y0 + 0.55], [-0.14, y0 + 0.91], [0.14, y0 + 0.91], [-0.14, y0 + 1.37], [0.14, y0 + 1.37]];
    const mat = (c, extra = {}) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.9, roughness: 0.28, ...extra });
    const pinProf = [[0, 0], [0.024, 0], [0.029, 0.03], [0.034, 0.1], [0.029, 0.17], [0.018, 0.22], [0.016, 0.26], [0.022, 0.3], [0.026, 0.34], [0.021, 0.38], [0, 0.39]].map(([x, y]) => new THREE.Vector2(x, y));
    const makers = [
      () => { const g = new THREE.Group(); g.add(new THREE.Mesh(cupGeo, gold)); for (const sx of [-1, 1]) { const h = new THREE.Mesh(hGeo, gold); h.position.set(sx * 0.06, 0.17, 0); h.rotation.z = sx > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(h); } g.scale.setScalar(0.72); return g; },          // 1 the cup
      () => { const g = new THREE.Group(); const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.014, 32), gold); coin.rotation.x = Math.PI / 2; coin.position.y = 0.09; g.add(coin); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.005, 8, 28), brass); ring.position.set(0, 0.09, 0.008); g.add(ring); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.02, 10), brass); st.position.y = 0.01; g.add(st); return g; },     // 2 the lucky coin
      () => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.034, 0.075), mat(0x3a7a4a, { metalness: 0.05, roughness: 0.7 })); m.position.set(0, 0.02 + i * 0.036, 0); m.rotation.y = (i - 1) * 0.2; g.add(m); const band = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.037, 0.078), mat(0xd8d0b0, { metalness: 0, roughness: 0.6 })); band.position.copy(m.position); band.rotation.y = m.rotation.y; g.add(band); } return g; },       // 3 a roll of cash
      () => { const g = new THREE.Group(); const pin = new THREE.Mesh(new THREE.LatheGeometry(pinProf, 16), gold); pin.scale.setScalar(0.46); g.add(pin); return g; },                // 4 the golden pin
      () => { const g = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 24, 18), new THREE.MeshStandardMaterial({ color: 0x2a7ac8, roughness: 0.2, metalness: 0.3, emissive: 0x0a2a58, emissiveIntensity: 0.9 })); ball.position.y = 0.1; g.add(ball); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.006, 8, 36), brass); ring.position.y = 0.1; ring.rotation.set(1.2, 0.3, 0); g.add(ring); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.03, 0.035, 14), brass); st.position.y = 0.018; g.add(st); return g; },   // 5 the angle globe
      () => { const g = new THREE.Group(); const head = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })); head.position.set(0.05, 0.14, 0); g.add(head); const tail = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.19, 16), new THREE.MeshBasicMaterial({ color: 0x7ad8ff, transparent: true, opacity: 0.8, toneMapped: false })); tail.rotation.z = Math.PI / 2 + 0.55; tail.position.set(-0.04, 0.09, 0); g.add(tail); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 0.06, 10), brass); st.position.set(0, 0.03, 0); g.add(st); return g; },     // 6 the comet
      () => { const g = new THREE.Group(); const ball = new THREE.Mesh(new THREE.SphereGeometry(0.078, 28, 20), gold); ball.position.y = 0.11; g.add(ball); const disc = new THREE.Mesh(new THREE.CircleGeometry(0.03, 20), new THREE.MeshBasicMaterial({ color: 0x14110c })); disc.position.set(0, 0.125, 0.074); g.add(disc); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.03, 18), brass); st.position.y = 0.012; g.add(st); return g; },          // 7 the golden eight
    ];
    const glintTex = canvasTex(64, 64, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.3, 'rgba(255,220,140,.4)'); g.addColorStop(1, 'rgba(255,200,100,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
    slots.forEach(([x, y], i) => {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.012, 24), brass); plinth.position.set(x, y + 0.006, 0.13); cab.add(plinth);        // an empty slot is a dim brass plinth
      const item = makers[i](); const holder = new THREE.Group(); holder.add(item); holder.position.set(x, y + 0.012, 0.13); holder.scale.setScalar(0.0001); holder.visible = false; cab.add(holder);
      const glint = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: glintTex, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); glint.position.set(x, y + 0.11, 0.2); cab.add(glint);
      trophies.push({ holder, glint, s: 0, ph: i * 1.3 });
    });
  }

  // ---- dust drifting in the current frame's light
  const N = 46, dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.018, map: canvasTex(32, 32, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,230,180,1)'); g.addColorStop(1, 'rgba(255,230,180,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: true }));
  const dp = new Float32Array(N * 3), dv = []; for (let k = 0; k < N; k++) dv.push({ a: Math.random() * 6.28, s: 0.2 + Math.random() * 0.5, y: Math.random(), x: Math.random(), z: Math.random() });
  dust.geometry.setAttribute('position', new THREE.BufferAttribute(dp, 3)); dust.frustumCulled = false; root.add(dust);
  const dustState = { frame: 0, op: 0 };

  // ------------------------------------------------------------------------------------------ states and animation
  const targetLight = { beaten: 0.88, current: 1, locked: 0.16 };
  let time = 0, current = 0, states = [], badges = [], ready = false, topK = 0;

  const medFlags = (i) => badges[i] || [];
  function setMeds(instant) { frames.forEach((s, i) => s.meds.forEach((m, k) => { const want = medFlags(i)[k] ? 1 : 0; if (instant) m.k = want; else if (m.k !== want) tween(m, 'k', want, 0.7, 0.2 * k); })); }
  function applyInstant() { trophies.forEach((t, i) => { t.s = states[i] === 'beaten' ? 1 : 0; }); frames.forEach((s, i) => { const st = states[i] || 'locked'; s.light = 0; s.cover = st === 'beaten' ? 0 : 1; s.seal.scale.setScalar(st === 'beaten' ? 1 : 0.0001); }); setMeds(true); topK = 0; ready = false; }

  const api = {
    group: root, frames, fx: { time: 0 },
    /** Set what each chapter looks like and which badges it has earned (an array of five flags per chapter). Before the first reveal the lights are off and the current chapter is still covered. */
    setStates(list, cur, flags) { states = list.slice(); current = cur; if (flags) badges = flags.map((b) => b.slice()); if (!ready) applyInstant(); },
    /** The lights come up one after another, left to right, then the current chapter's cover is pulled away. */
    reveal(opts = {}) {
      const base = opts.delay || 0; ready = true; T.length = 0;
      frames.forEach((s, i) => {
        const st = states[i] || 'locked', d = base + 0.16 * i;
        tween(s, 'light', targetLight[st], 0.9, d);
        s.meds.forEach((m, k) => { m.k = 0; if (medFlags(i)[k]) tween(m, 'k', 1, 0.8, d + 0.6 + 0.12 * k, easeBack); });
        if (st === 'current') { tween(s, 'cover', 0, 1.25, base + 0.16 * frames.length + 0.2); dustState.frame = i; }
      });
      tween(dustState, 'op', 0.9, 1.8, base + 0.16 * frames.length + 0.4);
    },
    /** Lights out along the wall, left to right, as the camera leaves. */
    dim() { T.length = 0; frames.forEach((s, i) => tween(s, 'light', 0, 0.8, 0.05 * i)); tween(dustState, 'op', 0, 0.5); ready = false; },
    /** Put every frame straight into its final look (used when the camera returns to a wall that has already been revealed, behind a fade). */
    settle() {
      ready = true; T.length = 0; trophies.forEach((t, i) => { t.s = states[i] === 'beaten' ? 1 : 0; });
      frames.forEach((s, i) => { const st = states[i] || 'locked'; s.light = targetLight[st]; s.cover = st === 'locked' ? 1 : 0; s.seal.scale.setScalar(st === 'beaten' ? 1 : 0.0001); s.fxStamp = null; if (st === 'current') { dustState.frame = i; dustState.op = 0.9; } }); setMeds(true);
    },
    /** Move the dust and the emphasis to another frame (the camera is sliding there). */
    focus(i) { tween(dustState, 'op', 0, 0.4); setTimeout(() => { dustState.frame = i; tween(dustState, 'op', states[i] === 'locked' ? 0 : 0.9, 0.9); }, 350); },
    /** A first clear: the seal is stamped down on the frame, the light eases to its steady level, the rival's trophy rises into the case. */
    stamp(i, onThud) {
      const s = frames[i]; states[i] = 'beaten'; s.seal.scale.setScalar(0.0001); s.fxStamp = { t: 0, thud: false, onThud };
      tween(s, 'light', targetLight.beaten, 1.4, 0.7);
      if (trophies[i]) tween(trophies[i], 's', 1, 1.1, 1.5, easeBack);          // the rival's trophy rises into the case once the seal has landed
    },
    /** A newly earned badge: its medallion pops into the socket with a flash. */
    award(i, mode, onThud) {
      const s = frames[i], k = ['eight', 'nine', 'challenge', 'eightHard', 'nineHard'].indexOf(mode), m = s && s.meds[k]; if (!m) return;
      if (!badges[i]) badges[i] = []; badges[i][k] = true; m.k = 0; m.pop = 1; tween(m, 'k', 1, 0.8, 0.15, easeBack); tween(m, 'pop', 0, 1.3, 0.15);
      if (onThud) setTimeout(onThud, 330);
    },
    advance(i) { const s = frames[i]; if (!s) return; states[i] = 'current'; tween(s, 'light', 1, 1.0, 0); tween(s, 'cover', 0, 1.3, 0.35); tween(dustState, 'op', 0.9, 1.2, 0.5); dustState.frame = i; },
    /** Screen-space rectangle of a frame, for the click targets. */
    rect(i, project) {
      const s = frames[i], gp = new THREE.Vector3(); s.group.getWorldPosition(gp);
      const hw = (s.w / 2) , hh = (s.h / 2);
      const a = project(new THREE.Vector3(gp.x + hw, gp.y + hh, gp.z - 0.05)), b = project(new THREE.Vector3(gp.x - hw, gp.y - hh, gp.z - 0.05));
      return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    },
    update(dt) {
      dt = Math.min(dt, 0.2); time += dt;                          // real time, so a slow frame does not slow the animation api.fx.time = time;
      // tweens
      for (let k = T.length - 1; k >= 0; k--) {
        const tw = T[k]; tw.t += dt; if (tw.t < tw.delay) continue;
        if (tw.from === null) tw.from = tw.obj[tw.key];
        const u = Math.min(1, (tw.t - tw.delay) / tw.dur); tw.obj[tw.key] = tw.from + (tw.to - tw.from) * tw.ease(u);
        if (u >= 1) T.splice(k, 1);
      }
      frames.forEach((s, i) => {
        const L = s.light, br = Math.max(0, Math.min(1, L));
        s.portraitMat.color.setScalar(0.12 + 0.88 * br);
        for (const m of s.meds) {                                    // a medallion: dark in its socket until earned, then lit, with a flash and a pulse as it lands
          const k = Math.max(0, Math.min(1, m.k)), kk = Math.max(0, m.k), lit = 0.2 + 0.8 * k;
          m.faceMat.color.setScalar((0.1 + 0.9 * k) * (0.15 + 0.85 * br)); m.g.scale.setScalar(1 + 0.18 * Math.max(0, kk - 1) + 0.12 * Math.sin(Math.min(1, m.pop) * Math.PI) * m.pop);
          m.ringMat.color.setRGB(0.29 + 0.64 * k, 0.23 + 0.5 * k, 0.11 + 0.2 * k); m.ringMat.emissive.setRGB(0.3 * k, 0.2 * k, 0.04 * k); m.gloss.material.opacity = 0.7 * k * br; m.chk.scale.setScalar(Math.max(0.0001, kk * 1.0)); void lit;
          m.glow.material.opacity = (0.22 * k * br + 0.8 * m.pop * m.pop) * (0.85 + 0.15 * Math.sin(time * 1.7 + s.i + m.g.position.x * 9)); m.glow.visible = m.glow.material.opacity > 0.01;
        }
        s.bulb.material.opacity = Math.min(1, br * 1.1); s.wash.material.opacity = 0.5 * br; s.spill.material.opacity = 0.34 * br;
        // the velvet: pulled up from the bottom as the cover value falls; it sways a little and ripples while it moves
        const c = s.cover, sc = 0.05 + 0.95 * c, vis = c > 0.002;
        s.velvet.visible = vis;
        if (vis) {
          s.vMesh.scale.y = sc; const pos = s.vMesh.geometry.attributes.position, base = s.vBase;
          const moving = c < 0.999, amp = (moving ? 0.06 : 0.03);
          for (let v = 0; v < pos.count; v++) {
            const x = base[v * 3], u = -base[v * 3 + 1] / (s.h - 0.03);
            pos.array[v * 3 + 2] = (Math.sin(x * 14 + s.phase) * 0.55 + Math.sin(x * 6.5 - time * 0.7 + s.phase) * 0.4) * amp * (0.25 + u * 0.75) * (0.5 + (1 - c) * 2.0) + Math.sin(time * 0.9 + x * 3 + s.sway) * 0.004 * u;
          }
          pos.needsUpdate = true; s.vMesh.geometry.computeVertexNormals();
          const bottom = -(s.h - 0.03) * sc;
          s.fringe.position.y = bottom; s.fringe.scale.y = 1; s.tassels.forEach((t) => { t.position.set(t.userData.sx * (s.w / 2 - 0.05), bottom - 0.06, 0.008); });
        }
        // the seal: stamped down from above with a thud, then it settles
        const fx = s.fxStamp;
        if (fx) {
          fx.t += dt; const lead = Math.min(1, fx.t / 0.32);
          if (fx.t < 0.32) { const sc2 = 2.6 - 1.6 * easeIn3(lead); s.seal.scale.setScalar(sc2); s.seal.position.z = s.sealHome.z + (1 - lead) * 0.5; }
          else { const j = Math.min(1, (fx.t - 0.32) / 0.5), sc2 = 1 + 0.14 * Math.sin(j * Math.PI * 3) * Math.pow(1 - j, 2); s.seal.scale.setScalar(sc2); s.seal.position.z = s.sealHome.z; }
          if (!fx.thud && fx.t >= 0.32) { fx.thud = true; s.ringT = 0; if (fx.onThud) fx.onThud(); }
          if (fx.t > 1.2) { s.fxStamp = null; s.seal.scale.setScalar(1); }
        }
        if (s.ringT != null) { s.ringT += dt; const r = Math.min(1, s.ringT / 0.7); s.ring.material.opacity = 0.9 * (1 - r) * (1 - r); s.ring.scale.setScalar(0.5 + r * 2.6); if (r >= 1) s.ringT = null; }
      });
      // the steady state of each seal follows the chapter's state, grown (not popped) the first time it is shown
      frames.forEach((s) => {
        if (s.fxStamp) return;
        const want = (states[s.i] === 'beaten') ? 1 : 0, cur = s.seal.scale.x;
        const nx = cur + (want - cur) * (1 - Math.exp(-dt * 6)); s.seal.scale.setScalar(Math.max(0.0001, Math.abs(want - nx) < 0.002 ? want : nx));
      });
      trophies.forEach((t) => {
        const k = Math.max(0, t.s); t.holder.visible = k > 0.002; t.holder.scale.setScalar(Math.max(0.0001, k)); t.holder.rotation.y = Math.sin(time * 0.5 + t.ph) * 0.25;
        t.glint.material.opacity = Math.min(1, k) * (0.18 + 0.16 * Math.sin(time * 1.6 + t.ph)) * Math.min(1, states.length ? 1 : 0); t.glint.visible = k > 0.002;
      });
      // ropes sway a touch
      updateSwags(time);
      { let sum = 0; frames.forEach((fr) => { sum += Math.max(0, Math.min(1, fr.light)); }); topK += (sum / frames.length - topK) * (1 - Math.exp(-dt * 4)); const dk = 0.14 + 0.86 * Math.min(1, topK * 1.25); for (const m of decor) m.color.setScalar(dk); }
      // dust
      const fr = frames[dustState.frame]; dust.material.opacity = dustState.op * 0.8;
      if (fr && dustState.op > 0.01) {
        const fw = fr.w, fh = fr.h, fx0 = fr.group.position.x, fy0 = fr.group.position.y;
        for (let k = 0; k < N; k++) {
          const d = dv[k]; d.y += dt * 0.03 * d.s; if (d.y > 1) d.y -= 1; d.a += dt * 0.4;
          dp[k * 3] = fx0 + (d.x - 0.5) * fw * 1.6 + Math.sin(d.a) * 0.05; dp[k * 3 + 1] = fy0 - fh * 0.7 + d.y * fh * 1.6; dp[k * 3 + 2] = 0.15 + d.z * 0.7 + Math.cos(d.a * 0.7) * 0.03;
        }
        dust.geometry.attributes.position.needsUpdate = true;
      }
    },
  };
  function easeIn3(k) { return k * k * k; }
  void easeOut; void easeBack; void current;
  return api;
}
