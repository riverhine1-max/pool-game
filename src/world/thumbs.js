// Card artwork for the game-selection board: a lit 3D ball and cue over blurred felt, rendered
// once with a small offscreen WebGL context and returned as data URLs.

import * as THREE from 'three';
import { buildEnvironment } from './world.js';
import { ballTexture } from './textures.js';
import { Cue3D } from './balls3d.js';

function backdrop(ctx, w, h, seed) {
  // blurred room behind a felt table: warm bokeh above, teal cloth below
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
  sky.addColorStop(0, '#0a1514'); sky.addColorStop(1, '#13201d');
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
  felt.addColorStop(0, '#0e5560'); felt.addColorStop(0.4, '#0a3f48'); felt.addColorStop(1, '#04181c');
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
  scene.environment = buildEnvironment(renderer); scene.environmentIntensity = 0.7;
  const key = new THREE.DirectionalLight(0xffe2b8, 2.4); key.position.set(-2, 3, 3); scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fd8ff, 0.5); rim.position.set(3, 1, -2); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(24, W / H, 0.05, 20);
  camera.position.set(0, 0.075, 0.42); camera.lookAt(0.02, 0.045, 0);

  const ballMat = (id) => new THREE.MeshPhysicalMaterial({ map: ballTexture(id), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.4 });
  const geo = new THREE.SphereGeometry(0.0286, 96, 72); geo.rotateY(Math.PI / 2);
  const ball = new THREE.Mesh(geo, null); ball.position.set(0.055, 0.0286, 0);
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
    const sx = W * 0.66, sy = H * 0.77;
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
