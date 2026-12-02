// The campaign wall: the room's south wall dressed as seven framed chapter windows. A rival's portrait hangs in each frame under its own
// brass picture light, with a nameplate and a red rope joining the frames. A frame is covered by black velvet (locked), uncovered and
// spot-lit (current), or has a gold wax seal pressed over a greyed portrait (beaten). Everything moves: lights come up in sequence, a cover
// is pulled away, a seal is stamped down, the velvet and ropes sway, dust drifts in the light. Nothing switches on or off.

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
  const redRope = new THREE.MeshStandardMaterial({ color: 0x9a1620, roughness: 0.6 });
  const wood = new THREE.MeshPhysicalMaterial({ map: woodTexture({ w: 512, h: 512, base: '#3a170b', dark: '#120502', light: '#6a3016', seed: 97, repeat: [2, 1] }), roughness: 0.42, clearcoat: 0.5 });
  const velvetMat = new THREE.MeshPhysicalMaterial({ color: 0x14141c, roughness: 0.8, emissive: 0x0e0e16, sheen: 1, sheenColor: new THREE.Color(0x6a6a90), sheenRoughness: 0.45, side: THREE.DoubleSide });
  const T = [];                                                             // running tweens
  const tween = (obj, key, to, dur, delay = 0, ease = easeIO) => { T.push({ obj, key, from: null, to, dur, delay, t: 0, ease }); };
  const frames = [];
  const spillTex = canvasTex(128, 128, (c, w, h) => {                       // light falling from the picture lamp: strongest at the top, easing off down and sideways (no hard edges)
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,214,150,1)'); g.addColorStop(0.5, 'rgba(255,200,130,0.28)'); g.addColorStop(1, 'rgba(255,200,130,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'destination-in'; const m = c.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.22, 'rgba(0,0,0,0.85)'); m.addColorStop(0.5, 'rgba(0,0,0,1)'); m.addColorStop(0.78, 'rgba(0,0,0,0.85)'); m.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = m; c.fillRect(0, 0, w, h);
  });

  // ---- the marble base, the brass rail and its posts, the crown over the frames
  const x0 = -4.75, x1 = 7.95, cx = (x0 + x1) / 2, len = x1 - x0;
  const marble = canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#17141a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(217,177,92,.35)'; c.lineWidth = 1.4; for (let i = 0; i < 26; i++) { c.beginPath(); let x = Math.random() * w, y = Math.random() * h; c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += 20 + Math.random() * 50; y += (Math.random() - 0.5) * 40; c.lineTo(x, y); } c.stroke(); } });
  marble.wrapS = THREE.RepeatWrapping; marble.repeat.set(len / 3, 1);
  const base = new THREE.Mesh(new THREE.BoxGeometry(len, 0.36, 0.16), new THREE.MeshStandardMaterial({ map: marble, roughness: 0.3, metalness: 0.15, emissive: 0x0c0a0e })); base.position.set(lx(cx), FLOOR_Y + 0.18, 0.08); root.add(base);
  const capLine = new THREE.Mesh(new THREE.BoxGeometry(len, 0.014, 0.17), brass); capLine.position.set(lx(cx), FLOOR_Y + 0.37, 0.085); root.add(capLine);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, len, 16), brass); rail.rotation.z = Math.PI / 2; rail.position.set(lx(cx), FLOOR_Y + 0.62, 0.3); root.add(rail);
  for (let x = x0 + 0.2; x <= x1; x += 1.5) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.25, 10), brass); post.position.set(lx(x), FLOOR_Y + 0.48, 0.3); root.add(post);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 14), brass); ball.position.set(lx(x), FLOOR_Y + 0.64, 0.3); root.add(ball);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.02, 16), brass); foot.position.set(lx(x), FLOOR_Y + 0.355, 0.3); root.add(foot);
  }
  const crown = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.07), wood); crown.position.set(lx(cx), 1.85, 0.05); root.add(crown);

  // ---- one chapter window
  portraits.forEach((src, i) => {
    const w = FRAME_W[i], h = FRAME_H[i], f = new THREE.Group(); f.position.set(lx(FRAME_X[i]), FRAME_Y[i], 0); root.add(f);
    const st = { i, light: 0, cover: 1, gray: 0, group: f, w, h, sway: Math.random() * 6.28, phase: Math.random() * 6.28 };
    // backing, portrait (colour and a grey copy that fades in when beaten), brass frame
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x0b0806 })); back.position.z = 0.012; f.add(back);
    st.portraitMat = new THREE.MeshBasicMaterial({ color: 0x000000 }); st.grayMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false });
    const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), st.portraitMat); pMesh.position.z = 0.02; f.add(pMesh);
    const gMesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), st.grayMat); gMesh.position.z = 0.022; f.add(gMesh);
    const img = new Image(); img.onload = () => {
      const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height; const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, cv.width, cv.height), p = d.data; for (let k = 0; k < p.length; k += 4) { const y = p[k] * 0.3 + p[k + 1] * 0.59 + p[k + 2] * 0.11; p[k] = y * 1.04; p[k + 1] = y * 0.96; p[k + 2] = y * 0.82; } g.putImageData(d, 0, 0);
      const gt = new THREE.CanvasTexture(cv); gt.colorSpace = THREE.SRGBColorSpace;
      for (const t of [tex, gt]) if (w / h > 0.8) { const asp = (w / h) / (img.width / img.height); t.repeat.set(1, 1 / asp); t.offset.set(0, (1 - 1 / asp) / 2); }       // the wide champion frame shows the middle of the portrait
      st.portraitMat.map = tex; st.portraitMat.needsUpdate = true; st.grayMat.map = gt; st.grayMat.needsUpdate = true;
    }; img.src = src;
    const bar = (bw, bh, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.06), brass); b.position.set(x, y, 0.04); f.add(b); };
    const t = 0.05; bar(w + 2 * t, t, 0, h / 2 + t / 2); bar(w + 2 * t, t, 0, -h / 2 - t / 2); bar(t, h, -w / 2 - t / 2, 0); bar(t, h, w / 2 + t / 2, 0);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), brass); s.position.set(sx * (w / 2 + t / 2), sy * (h / 2 + t / 2), 0.07); f.add(s); }
    // picture light over the frame, and the pool of light on the wall and the portrait
    const lamp = new THREE.Group(); lamp.position.set(0, h / 2 + 0.2, 0.02); f.add(lamp);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.22, 8), brass); arm.rotation.x = Math.PI / 2; arm.position.set(0, 0, 0.11); lamp.add(arm);
    const bulbBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, Math.min(0.9, w * 0.6), 14), brass); bulbBar.rotation.z = Math.PI / 2; bulbBar.position.set(0, 0, 0.22); lamp.add(bulbBar);
    st.bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, Math.min(0.88, w * 0.58), 10), new THREE.MeshBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0, toneMapped: false })); st.bulb.rotation.z = Math.PI / 2; st.bulb.position.set(0, -0.016, 0.22); lamp.add(st.bulb);
    st.wash = glowPlane(w * 2.5, h * 1.7, [255, 190, 110], 0); st.wash.position.set(0, 0, 0.006); f.add(st.wash);
    st.spill = new THREE.Mesh(new THREE.PlaneGeometry(w, h * 0.62), new THREE.MeshBasicMaterial({ map: spillTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); st.spill.position.set(0, h * 0.19, 0.09); f.add(st.spill);
    // nameplate
    const plate = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.62, w * 0.55), 0.085, 0.02), new THREE.MeshBasicMaterial({ color: 0xa9822f, toneMapped: false })); plate.position.set(0, -h / 2 - 0.17, 0.04); f.add(plate);
    // the black velvet cover (pinned along the top edge; it gathers upward when pulled), with a gold fringe and two tassels
    st.velvet = new THREE.Group(); st.velvet.position.set(0, h / 2 - 0.015, 0.055); f.add(st.velvet);
    const vg = new THREE.PlaneGeometry(w - 0.03, h - 0.03, 14, 18); vg.translate(0, -(h - 0.03) / 2, 0);
    st.vMesh = new THREE.Mesh(vg, velvetMat); st.velvet.add(st.vMesh); st.vBase = vg.attributes.position.array.slice();
    st.fringe = new THREE.Mesh(new THREE.BoxGeometry(w - 0.03, 0.035, 0.012), gold); st.velvet.add(st.fringe);
    st.tassels = [-1, 1].map((sx) => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 10), gold); m.rotation.z = Math.PI; m.userData.sx = sx; st.velvet.add(m); return m; });
    // the wax seal: a gold disc with a raised rim and a drip, stamped over the lower part of the portrait
    st.seal = new THREE.Group(); st.seal.position.set(0, -h * 0.18, 0.075); st.seal.scale.setScalar(0.0001); f.add(st.seal);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(0.2, w * 0.17), Math.min(0.2, w * 0.17), 0.024, 36), new THREE.MeshBasicMaterial({ color: 0xd9a93a, toneMapped: false })); disc.rotation.x = Math.PI / 2; st.seal.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.min(0.16, w * 0.139), 0.012, 8, 36), new THREE.MeshBasicMaterial({ color: 0xf3cf6a, toneMapped: false })); rim.position.z = 0.014; st.seal.add(rim);
    const core = new THREE.Mesh(new THREE.CircleGeometry(Math.min(0.113, w * 0.1), 30), new THREE.MeshBasicMaterial({ color: 0xb9852a, toneMapped: false })); core.position.z = 0.0135; st.seal.add(core);
    const star = new THREE.Mesh(new THREE.CircleGeometry(Math.min(0.06, w * 0.053), 5), new THREE.MeshBasicMaterial({ color: 0xf6dd8c, toneMapped: false })); star.position.z = 0.015; st.seal.add(star);
    const drip = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 12), new THREE.MeshBasicMaterial({ color: 0xd9a93a, toneMapped: false })); drip.rotation.z = Math.PI; drip.position.set(0.06, -Math.min(0.2, w * 0.17) - 0.03, 0); st.seal.add(drip);
    st.ring = glowPlane(0.9, 0.9, [255, 215, 140], 0); st.ring.position.set(0, -h * 0.18, 0.09); f.add(st.ring);
    frames.push(st);
  });

  // ---- red ropes between neighbouring frames, hung from brass knobs at the frame edges
  const ropes = [];
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i], b = frames[i + 1], ay = FRAME_Y[i] + 0.3, by = FRAME_Y[i + 1] + 0.3;
    const xa = lx(FRAME_X[i] - FRAME_W[i] / 2 - 0.07), xb = lx(FRAME_X[i + 1] + FRAME_W[i + 1] / 2 + 0.07);
    for (const [x, y] of [[xa, ay], [xb, by]]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 12), brass); k.position.set(x, y, 0.07); root.add(k); }
    const mid = new THREE.Vector3((xa + xb) / 2, (ay + by) / 2 - 0.13, 0.1);
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(xa, ay, 0.07), new THREE.Vector3((xa * 2 + xb) / 3, (ay * 2 + by) / 3 - 0.1, 0.09), mid, new THREE.Vector3((xa + xb * 2) / 3, (ay + by * 2) / 3 - 0.1, 0.09), new THREE.Vector3(xb, by, 0.07)]);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.011, 8), redRope); tube.position.set(0, 0, 0); root.add(tube);
    ropes.push({ mesh: tube, pivot: new THREE.Vector3(mid.x, ay, 0), phase: Math.random() * 6.28 });
  }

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
  const targetLight = { beaten: 0.6, current: 1, locked: 0.16 };
  let time = 0, current = 0, states = [], ready = false;

  function applyInstant() { trophies.forEach((t, i) => { t.s = states[i] === 'beaten' ? 1 : 0; }); frames.forEach((s, i) => { const st = states[i] || 'locked'; s.light = 0; s.cover = st === 'beaten' ? 0 : 1; s.seal.scale.setScalar(st === 'beaten' ? 1 : 0.0001); s.gray = st === 'beaten' ? 0.82 : 0; }); ready = false; }

  const hardState = { k: 0, want: 0 }, brassBase = brass.color.clone(), brassEmBase = brass.emissive.clone(), hardCol = new THREE.Color(0xff7a3a), hardEm = new THREE.Color(0x5a1a06);
  const api = {
    group: root, frames, fx: { time: 0 },
    /** Hard Mode: the brass along the wall warms to ember, easing there (and back). */
    setHard(on) { tween(hardState, 'k', on ? 1 : 0, 1.4, 0); },
    /** Set what each chapter looks like. Before the first reveal the lights are off and the current chapter is still covered. */
    setStates(list, cur) { states = list.slice(); current = cur; if (!ready) applyInstant(); },
    /** The lights come up one after another, left to right, then the current chapter's cover is pulled away. */
    reveal(opts = {}) {
      const base = opts.delay || 0; ready = true; T.length = 0;
      frames.forEach((s, i) => {
        const st = states[i] || 'locked', d = base + 0.16 * i;
        tween(s, 'light', targetLight[st], 0.9, d);
        if (st === 'current') { tween(s, 'cover', 0, 1.25, base + 0.16 * frames.length + 0.2); dustState.frame = i; }
      });
      tween(dustState, 'op', 0.9, 1.8, base + 0.16 * frames.length + 0.4);
    },
    /** Lights out along the wall, left to right, as the camera leaves. */
    dim() { T.length = 0; frames.forEach((s, i) => tween(s, 'light', 0, 0.8, 0.05 * i)); tween(dustState, 'op', 0, 0.5); ready = false; },
    /** Put every frame straight into its final look (used when the camera returns to a wall that has already been revealed, behind a fade). */
    settle() {
      ready = true; T.length = 0; trophies.forEach((t, i) => { t.s = states[i] === 'beaten' ? 1 : 0; });
      frames.forEach((s, i) => { const st = states[i] || 'locked'; s.light = targetLight[st]; s.cover = st === 'locked' ? 1 : 0; s.gray = st === 'beaten' ? 0.82 : 0; s.seal.scale.setScalar(st === 'beaten' ? 1 : 0.0001); s.fxStamp = null; if (st === 'current') { dustState.frame = i; dustState.op = 0.9; } });
    },
    /** Move the dust and the emphasis to another frame (the camera is sliding there). */
    focus(i) { tween(dustState, 'op', 0, 0.4); setTimeout(() => { dustState.frame = i; tween(dustState, 'op', states[i] === 'locked' ? 0 : 0.9, 0.9); }, 350); },
    /** A win: the seal is stamped down, the portrait drains to grey, the next chapter's light rises and its cover is pulled away. */
    stamp(i, onThud) {
      const s = frames[i]; states[i] = 'beaten'; s.seal.scale.setScalar(0.0001); s.fxStamp = { t: 0, thud: false, onThud };
      tween(s, 'gray', 0.82, 1.2, 0.5); tween(s, 'light', targetLight.beaten, 1.4, 0.7);
      if (trophies[i]) tween(trophies[i], 's', 1, 1.1, 1.5, easeBack);          // the rival's trophy rises into the case once the seal has landed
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
        s.portraitMat.color.setScalar(0.12 + 0.88 * br * (1 - s.gray * 0.0));
        s.grayMat.opacity = s.gray * Math.min(1, br * 1.4); s.grayMat.color.setScalar(0.12 + 0.88 * br);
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
          if (fx.t < 0.32) { const sc2 = 2.6 - 1.6 * easeIn3(lead); s.seal.scale.setScalar(sc2); s.seal.position.z = 0.075 + (1 - lead) * 0.5; }
          else { const j = Math.min(1, (fx.t - 0.32) / 0.5), sc2 = 1 + 0.14 * Math.sin(j * Math.PI * 3) * Math.pow(1 - j, 2); s.seal.scale.setScalar(sc2); s.seal.position.z = 0.075; }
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
      if (hardState.k !== hardState.applied) { hardState.applied = hardState.k; brass.color.copy(brassBase).lerp(hardCol, hardState.k); brass.emissive.copy(brassEmBase).lerp(hardEm, hardState.k); gold.color.setHex(0xe6b84c).lerp(hardCol, hardState.k * 0.6); }
      // ropes sway a touch
      ropes.forEach((r) => { r.mesh.rotation.z = Math.sin(time * 0.7 + r.phase) * 0.012; r.mesh.position.y = Math.sin(time * 0.9 + r.phase) * 0.004; });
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
