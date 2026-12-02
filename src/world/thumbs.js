// Card artwork for the game-selection board: a lit 3D ball and cue over blurred felt, rendered
// once with a small offscreen WebGL context and returned as data URLs.

import * as THREE from 'three';
import { buildEnvironment } from './world.js';
import { ballTexture } from './textures.js';
import { Cue3D } from './balls3d.js';

function backdrop(ctx, w, h, seed) {
  // blurred room behind a felt table: warm bokeh above, teal cloth below
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  sky.addColorStop(0, '#142624'); sky.addColorStop(1, '#22372f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  let a = seed;
  const rnd = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < 26; i++) {
    const x = rnd() * w, y = h * (0.12 + rnd() * 0.32), r = 8 + rnd() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,${190 + rnd() * 40},${110 + rnd() * 40},${0.18 + rnd() * 0.4})`); g.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  // far rack of balls, softly out of focus
  const horizon = h * 0.52;
  for (const [x, c] of [[0.86, '#e9e0c8'], [0.9, '#f1b330'], [0.94, '#7a1f33'], [0.83, '#f2c230']]) {
    const g = ctx.createRadialGradient(w * x, horizon - 16, 2, w * x, horizon - 14, 30);
    g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(w * x, horizon - 14, 30, 0, 7); ctx.fill();
  }
  const felt = ctx.createLinearGradient(0, horizon, 0, h);
  felt.addColorStop(0, '#13707a'); felt.addColorStop(0.4, '#0c5058'); felt.addColorStop(1, '#052327');
  ctx.fillStyle = felt; ctx.fillRect(0, horizon, w, h - horizon);
  // felt grain
  for (let i = 0; i < 5000; i++) { ctx.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '0,0,0'},${0.012 + rnd() * 0.03})`; ctx.fillRect(rnd() * w, horizon + rnd() * (h - horizon), 2, 2); }
  const vig = ctx.createRadialGradient(w / 2, h * 0.55, h * 0.2, w / 2, h * 0.55, h * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.55)'); ctx.fillStyle = vig; ctx.fillRect(0, 0, w, h);
}

export function renderCardThumbs(size = [1030, 640]) {
  const [W, H] = size;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = buildEnvironment(renderer); scene.environmentIntensity = 1.0;
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4); key.position.set(-2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fd8ff, 0.5); rim.position.set(3, 1, -2); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(24, W / H, 0.05, 20);
  camera.position.set(0, 0.07, 0.34); camera.lookAt(0.03, 0.04, 0);

  const ballMat = (id) => new THREE.MeshPhysicalMaterial({ map: ballTexture(id), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 });
  const geo = new THREE.SphereGeometry(0.0286, 96, 72); geo.rotateY(Math.PI / 2);
  const ball = new THREE.Mesh(geo, null); ball.position.set(0.06, 0.0286, 0);
  scene.add(ball);
  const cue = new Cue3D('padauk');
  cue.group.rotation.set(0, 0, -Math.PI / 2 + 0.06); cue.group.position.set(-0.25, 0.017, -0.055); cue.group.scale.setScalar(1);
  scene.add(cue.group);

  const out = {};
  for (const [id, key, seed] of [[8, 'eight', 11], [9, 'nine', 29]]) {
    ball.material = ballMat(id);
    ball.quaternion.setFromEuler(new THREE.Euler(-0.28, -Math.PI / 2 + (id === 8 ? 0.1 : -0.08), 0.0, 'YXZ'));
    renderer.render(scene, camera);
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const g = c2.getContext('2d');
    backdrop(g, W, H, seed);
    // contact shadow under the ball
    const sx = W * 0.62, sy = H * 0.80;
    const sh = g.createRadialGradient(sx, sy, 4, sx, sy, W * 0.16);
    sh.addColorStop(0, 'rgba(0,0,0,0.75)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(sx, sy); g.scale(1.5, 0.34); g.translate(-sx, -sy); g.fillStyle = sh; g.beginPath(); g.arc(sx, sy, W * 0.16, 0, 7); g.fill(); g.restore();
    g.drawImage(canvas, 0, 0);
    // the cue sits behind the ball in the reference, so darken the lower edge for the label
    const fade = g.createLinearGradient(0, H * 0.72, 0, H);
    fade.addColorStop(0, 'rgba(2,12,12,0)'); fade.addColorStop(1, 'rgba(2,12,12,0.7)'); g.fillStyle = fade; g.fillRect(0, H * 0.72, W, H * 0.28);
    out[key] = c2.toDataURL('image/jpeg', 0.92);
  }
  renderer.dispose();
  return out;
}

/** Molten cracks for the Powers On card: thick glowing veins with white-hot cores, branching across the front of the ball. */
function moltenCracks() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
  let a = 987654; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const paths = [];
  const walk = (x, y, ang, len, w, depth) => {
    const pts = [[x, y]]; let cx = x, cy = y, ca = ang;
    for (let k = 0; k < len; k++) { ca += (r() - 0.5) * 1.15; cx += Math.cos(ca) * (16 + r() * 16); cy += Math.sin(ca) * (16 + r() * 16); pts.push([cx, cy]); if (depth < 3 && r() < 0.2) walk(cx, cy, ca + (r() < 0.5 ? 0.9 : -0.9), len * 0.6, w * 0.65, depth + 1); }
    paths.push({ pts, w });
  };
  for (let i = 0; i < 9; i++) walk(W * (0.34 + r() * 0.32), H * (0.3 + r() * 0.4), r() * 6.283, 12 + (r() * 8) | 0, 17, 0);       // origins clustered on the camera-facing side
  for (const [col, mul, blur] of [['#ff3300', 1.3, 5], ['#ff5a00', 0.85, 0], ['#ff8c1a', 0.4, 0], ['#ffc860', 0.1, 0]]) {
    g.strokeStyle = col; g.shadowColor = '#ff7a10'; g.shadowBlur = blur;
    for (const { pts, w } of paths) { g.lineWidth = w * mul; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
}

/** Card art for the Power Rules screen: the cue ball on the cloth, plain for Powers Off and split with glowing molten cracks for Powers On. */
export function renderPowerThumbs(size = [640, 860]) {
  const [W, H] = size;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.environment = buildEnvironment(renderer); scene.environmentIntensity = 1.0;
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4); key.position.set(-2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fd8ff, 0.5); rim.position.set(3, 1, -2); scene.add(rim);
  const fire = new THREE.PointLight(0xff7a1a, 0, 0.6, 1.2); fire.position.set(0.0, 0.03, 0.07); scene.add(fire);       // the cracks light the ball's own surface
  const camera = new THREE.PerspectiveCamera(24, W / H, 0.05, 20);
  camera.position.set(0, 0.062, 0.31); camera.lookAt(0, 0.018, 0);
  const geo = new THREE.SphereGeometry(0.0286, 128, 96); geo.rotateY(Math.PI / 2);
  const mat = new THREE.MeshPhysicalMaterial({ map: ballTexture(0), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.3 });
  const ball = new THREE.Mesh(geo, mat); ball.position.set(0, 0.0286, 0); ball.quaternion.setFromEuler(new THREE.Euler(-0.25, -1.45, 0.1)); scene.add(ball);
  const cracks = moltenCracks();
  // the cracks get a pass of their own with no tone mapping, so the orange stays orange instead of bleaching to pale yellow
  const crackScene = new THREE.Scene();
  const crackBall = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: cracks, toneMapped: false }));
  crackBall.position.copy(ball.position); crackBall.scale.setScalar(1.002); crackScene.add(crackBall);
  const crackCanvas = document.createElement('canvas'); crackCanvas.width = W; crackCanvas.height = H;
  const crackRenderer = new THREE.WebGLRenderer({ canvas: crackCanvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  crackRenderer.setSize(W, H, false); crackRenderer.toneMapping = THREE.NoToneMapping; crackRenderer.setClearColor(0x000000, 1);
  const out = {};
  for (const [key2, on, seed] of [['off', false, 41], ['on', true, 41]]) {
    fire.intensity = 0;
    renderer.render(scene, camera);
    const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const g = c2.getContext('2d');
    backdrop(g, W, H, seed);
    const sx = W * 0.5, sy = H * 0.585;
    if (on) { const pool = g.createRadialGradient(sx, sy, 6, sx, sy, W * 0.5); pool.addColorStop(0, 'rgba(255,130,30,0.4)'); pool.addColorStop(0.5, 'rgba(255,100,20,0.12)'); pool.addColorStop(1, 'rgba(255,90,10,0)'); g.save(); g.translate(sx, sy); g.scale(1.25, 0.42); g.translate(-sx, -sy); g.fillStyle = pool; g.beginPath(); g.arc(sx, sy, W * 0.5, 0, 7); g.fill(); g.restore(); }       // orange light spilling on the cloth
    const sh = g.createRadialGradient(sx, sy, 4, sx, sy, W * 0.3);
    sh.addColorStop(0, 'rgba(0,0,0,0.78)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(sx, sy); g.scale(1.3, 0.3); g.translate(-sx, -sy); g.fillStyle = sh; g.beginPath(); g.arc(sx, sy, W * 0.3, 0, 7); g.fill(); g.restore();
    g.drawImage(canvas, 0, 0);
    if (on) {
      crackBall.quaternion.copy(ball.quaternion); crackRenderer.render(crackScene, camera);
      g.save(); g.globalCompositeOperation = 'lighter';
      g.filter = 'blur(8px) saturate(1.3)'; g.globalAlpha = 0.9; g.drawImage(crackCanvas, 0, 0);       // the glow around each vein
      g.filter = 'none'; g.globalAlpha = 1; g.drawImage(crackCanvas, 0, 0);                              // the veins themselves, saturated
      g.restore();
    }
    if (on) {
      g.save(); g.globalCompositeOperation = 'lighter';
      const halo = g.createRadialGradient(W / 2, H * 0.42, W * 0.08, W / 2, H * 0.42, W * 0.46); halo.addColorStop(0, 'rgba(255,120,30,0.04)'); halo.addColorStop(1, 'rgba(255,100,20,0)'); g.fillStyle = halo; g.fillRect(0, 0, W, H);
      let q = 5; const rr = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
      for (let i = 0; i < 26; i++) { const an = rr() * 6.283, d = W * (0.2 + rr() * 0.28), x = W / 2 + Math.cos(an) * d, y = H * 0.42 + Math.sin(an) * d * 0.8, rad = 2 + rr() * 5; const gl = g.createRadialGradient(x, y, 0, x, y, rad * 3); gl.addColorStop(0, 'rgba(255,220,140,0.9)'); gl.addColorStop(1, 'rgba(255,120,30,0)'); g.fillStyle = gl; g.beginPath(); g.arc(x, y, rad * 3, 0, 7); g.fill(); }        // embers drifting off
      g.restore();
    }
    const fade = g.createLinearGradient(0, H * 0.72, 0, H);
    fade.addColorStop(0, 'rgba(2,12,12,0)'); fade.addColorStop(1, 'rgba(2,12,12,0.72)'); g.fillStyle = fade; g.fillRect(0, H * 0.72, W, H * 0.28);
    out[key2] = c2.toDataURL('image/jpeg', 0.92);
  }
  renderer.dispose(); crackRenderer.dispose();
  return out;
}
