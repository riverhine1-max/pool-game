import * as THREE from 'three';
const tip = new THREE.Vector3(0, 0.0155, -0.3), dir = new THREE.Vector3(-0.85, 0, 0.52).normalize();
const L = 1.47, butt = tip.clone().addScaledVector(dir, L), mid = tip.clone().addScaledVector(dir, L / 2);
const W = 1280, H = 720, fov = 36;
const cam = new THREE.PerspectiveCamera(fov, W / H, 0.02, 50);
const proj = (v) => { const p = v.clone().project(cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H, p.z]; };
const want = { tip: [925, 210], butt: [-150, 242] };
const err = (P) => {
  cam.position.set(P[0], P[1], P[2]); cam.up.set(0, 1, 0); cam.lookAt(P[3], P[4], P[5]); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const a = proj(tip), b = proj(butt);
  let e = Math.hypot(a[0] - want.tip[0], a[1] - want.tip[1]) + Math.hypot(b[0] - want.butt[0], b[1] - want.butt[1]);
  if (P[1] < 0.42) e += (0.42 - P[1]) * 3000;                                          // stay above the table
  if (Math.abs(P[2]) < 0.78 && P[0] > -1.45 && P[0] < 1.45 && P[1] < 0.9) e += 800;     // never inside the table's footprint low down
  if (a[2] > 1 || b[2] > 1) e += 5000;
  return e;
};
let best = null, be = 1e9;
for (let r = 0; r < 4000; r++) {
  const P = [-0.6 + (Math.random() - 0.5) * 3, 0.45 + Math.random() * 0.8, 0.9 + Math.random() * 1.2, -0.62 + (Math.random() - 0.5), 0, 0.1 + (Math.random() - 0.5)];
  const e = err(P); if (e < be) { be = e; best = P; }
}
let step = 0.2;
for (let i = 0; i < 6000; i++) { const P = best.map((v) => v + (Math.random() - 0.5) * step); const e = err(P); if (e < be) { be = e; best = P; } if (i % 1000 === 999) step *= 0.5; }
console.log('err', be.toFixed(1), 'pos', best.slice(0, 3).map((v) => +v.toFixed(3)), 'target', best.slice(3).map((v) => +v.toFixed(3)));
err(best); console.log('tip', proj(tip).map(Math.round), 'butt', proj(butt).map(Math.round), 'mid', proj(mid).map(Math.round));
const b1 = new THREE.Vector3(-0.98, 0.0486, -0.34), b9 = new THREE.Vector3(-0.8, 0.0486, -0.2);
console.log('ball1', proj(b1).map(Math.round), 'ball9', proj(b9).map(Math.round));
