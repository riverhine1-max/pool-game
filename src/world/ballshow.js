// Real 3D pool balls for the screens that show a ball up close (the versus opening and the scoreboard faces): the game's own ball model and
// textures (so the equipped ball set shows), a clear-coat material, studio lights and a reflection map, drawn by a small WebGL renderer of its own.

import * as THREE from 'three';
import { ballTexture, getBallSet } from './textures.js';
import { buildEnvironment } from './world.js';

const RADIUS = 0.0286;

function makeStage(canvas, id, { rim = 0x8fd8ff } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(canvas.width, canvas.height, false); renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const env = buildEnvironment(renderer); scene.environment = env; scene.environmentIntensity = 1.25;
  const key = new THREE.DirectionalLight(0xffe6c0, 3.0); key.position.set(-1.4, 2.2, 2.6); scene.add(key);
  const back = new THREE.DirectionalLight(rim, 1.6); back.position.set(2.4, 0.8, -1.8); scene.add(back);
  const fill = new THREE.DirectionalLight(0xfff4e6, 0.5); fill.position.set(1.6, -0.6, 2.2); scene.add(fill);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 5); camera.position.set(0, 0, 0.165); camera.lookAt(0, 0, 0);
  const geo = new THREE.SphereGeometry(RADIUS, 128, 96); geo.rotateY(Math.PI / 2);                      // number discs at +-X, stripe axis Y (as in play)
  const mat = new THREE.MeshPhysicalMaterial({ map: ballTexture(id), roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.025, envMapIntensity: 1.5 });
  const ball = new THREE.Mesh(geo, mat); scene.add(ball);
  return {
    pose(yaw, pitch = 0.22, roll = 0.06, bob = 0) { ball.rotation.set(pitch, -Math.PI / 2 + yaw, roll, 'YXZ'); ball.position.y = bob * RADIUS; renderer.render(scene, camera); },
    dispose() { geo.dispose(); mat.dispose(); env.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* already gone */ } },
  };
}

/**
 * A live, slowly turning 3D ball drawn into `canvas`. `rim` tints the back light (it follows the player's colour).
 * Returns { stop() } (stops and frees the renderer), or null if WebGL is not available.
 */
export function spinningBall(canvas, id, { rim = 0x8fd8ff, speed = 0.55, phase = 0 } = {}) {
  let stage; try { stage = makeStage(canvas, id, { rim }); } catch (e) { return null; }
  let raf = 0, dead = false; const t0 = performance.now();
  const loop = () => { if (dead) return; const t = (performance.now() - t0) / 1000; stage.pose(phase + t * speed, 0.2 + Math.sin(t * 0.8) * 0.05, 0.05, Math.sin(t * 1.3) * 0.03); raf = requestAnimationFrame(loop); };
  loop();
  return { stop() { dead = true; cancelAnimationFrame(raf); stage.dispose(); } };
}

const stills = new Map();
/** A still picture (data URL) of ball `id`, number facing the viewer, for small round faces. Cached per ball set. null if WebGL is not available. */
export function ballStill(id, px = 192) {
  const key = getBallSet() + '|' + id + '|' + px;
  if (stills.has(key)) return stills.get(key);
  let url = null;
  try { const c = document.createElement('canvas'); c.width = c.height = px; const st = makeStage(c, id); st.pose(0.32, 0.16, 0.05); url = c.toDataURL('image/png'); st.dispose(); } catch (e) { url = null; }
  stills.set(key, url); return url;
}

/**
 * A little 3D cue ball that shows where the cue will strike it (the red marker), for the 3D aim view. `set(x, y)` takes the spin pad's numbers
 * (-1..1, y negative = top / follow, positive = draw) and the marker moves over the ball's surface; the ball sways a touch so it reads as solid.
 * Returns { set, stop } or null when WebGL is not available.
 */
export function englishBall(canvas) {
  let renderer, scene, camera, ball, marker, ring, env, geo, mat;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(1); renderer.setSize(canvas.width, canvas.height, false); renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene(); env = buildEnvironment(renderer); scene.environment = env; scene.environmentIntensity = 1.2;
    const key = new THREE.DirectionalLight(0xffe6c0, 2.8); key.position.set(-1.2, 2.0, 2.6); scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fd8ff, 1.2); rim.position.set(2.2, 0.6, -1.6); scene.add(rim);
    camera = new THREE.PerspectiveCamera(24, 1, 0.05, 5); camera.position.set(0, 0, 0.165); camera.lookAt(0, 0, 0);
    geo = new THREE.SphereGeometry(RADIUS, 96, 72); geo.rotateY(Math.PI / 2);
    mat = new THREE.MeshPhysicalMaterial({ map: ballTexture(0), roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.3 });
    ball = new THREE.Mesh(geo, mat); scene.add(ball);
    marker = new THREE.Mesh(new THREE.SphereGeometry(RADIUS * 0.15, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff3b30, toneMapped: false })); ball.add(marker);
    ring = new THREE.Mesh(new THREE.RingGeometry(RADIUS * 0.17, RADIUS * 0.24, 28), new THREE.MeshBasicMaterial({ color: 0xff8d86, transparent: true, opacity: 0.8, side: THREE.DoubleSide, toneMapped: false })); ball.add(ring);
  } catch (e) { try { if (renderer) renderer.dispose(); } catch (e2) { /* nothing to free */ } return null; }
  let ex = 0, ey = 0, raf = 0, dead = false; const t0 = performance.now();
  const place = () => {
    const r2 = Math.min(1, Math.hypot(ex, ey)), k = r2 > 1e-6 ? Math.min(1, r2) / r2 : 1, x = ex * k, y = ey * k, z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    marker.position.set(x * RADIUS * 1.004, -y * RADIUS * 1.004, z * RADIUS * 1.004);
    ring.position.copy(marker.position).multiplyScalar(1.001); ring.lookAt(marker.position.clone().multiplyScalar(3));
  };
  const loop = () => { if (dead) return; const t = (performance.now() - t0) / 1000; ball.rotation.set(Math.sin(t * 0.9) * 0.07, Math.sin(t * 0.6) * 0.1, 0); place(); renderer.render(scene, camera); raf = requestAnimationFrame(loop); };
  loop();
  return {
    set(x, y) { ex = x; ey = y; },
    stop() { dead = true; cancelAnimationFrame(raf); geo.dispose(); mat.dispose(); env.dispose(); renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) { /* gone */ } },
  };
}
