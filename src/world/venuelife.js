// Life for the overhead backgrounds. Two layers ride on each background picture (they share its position and scale):
//   1. light: lamp glow that breathes, candle flames that flicker, LED strips and aisle lights that pulse or chase,
//      sparkles on the trophy, a shimmering display. One additive quad, a shader loop over the light list.
//   2. crowd (World Championship Arena only): a person in every grandstand seat, who bobs gently and, on cheer(),
//      jumps up with arms in the air for a moment. cheer(0.5) sends a random half of the stands up.
// Positions are in the background picture's own pixels (1536 x 1024), so they stay on the right spot at any size.

import * as THREE from 'three';
import { ARENA_SEATS } from './venuebg.js';

const MAXL = 56;
// type: 0 lamp (slow breathing), 1 candle (flicker), 2 chase (a pulse that travels along a row; phase = position), 3 pulse, 4 sparkle, 5 screen
// [x, y, halfW, halfH, radius, type, phase, strength, r, g, b]  (px; colour 0..1)
const W = [1.0, 0.72, 0.38], GOLD = [1.0, 0.78, 0.32], PURP = [0.62, 0.28, 1.0], COOL = [0.78, 0.86, 1.0], BLUE = [0.25, 0.5, 1.0], CAND = [1.0, 0.62, 0.22];
const row = (x0, y0, x1, y1, n, type, color, rad, strength) => Array.from({ length: n }, (_, i) => { const k = n === 1 ? 0 : i / (n - 1); return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 0, 0, rad, type, k, strength, ...color]; });
const L = {
  walnut: [
    [372, 82, 40, 14, 120, 0, 0.0, 0.7, ...W], [1162, 82, 40, 14, 120, 0, 0.5, 0.7, ...W],                                  // the two ceiling lamps
    [62, 243, 0, 0, 70, 0, 0.2, 0.75, ...W], [1474, 243, 0, 0, 70, 0, 0.7, 0.75, ...W], [62, 800, 0, 0, 70, 0, 0.4, 0.75, ...W], [1472, 800, 0, 0, 70, 0, 0.9, 0.75, ...W],   // table lamps
    [768, 940, 330, 6, 60, 3, 0.1, 0.18, ...W],                                                                                 // the glow along the lower panelling
  ],
  break: [
    [352, 92, 30, 6, 105, 0, 0.0, 0.55, ...W], [775, 92, 30, 6, 105, 0, 0.35, 0.55, ...W], [1190, 92, 30, 6, 105, 0, 0.7, 0.55, ...W],   // the black pendants
    [475, 82, 40, 28, 75, 0, 0.1, 0.3, ...W], [1060, 82, 40, 28, 75, 0, 0.6, 0.3, ...W],                                     // window panes
    [133, 98, 0, 0, 42, 1, 0.0, 0.85, ...CAND], [112, 116, 0, 0, 30, 1, 0.5, 0.7, ...CAND], [1412, 98, 0, 0, 42, 1, 0.3, 0.85, ...CAND], [1432, 116, 0, 0, 30, 1, 0.8, 0.7, ...CAND],
    [100, 840, 0, 0, 42, 1, 0.2, 0.85, ...CAND], [110, 858, 0, 0, 30, 1, 0.9, 0.7, ...CAND], [1448, 838, 0, 0, 42, 1, 0.6, 0.85, ...CAND], [1468, 856, 0, 0, 30, 1, 0.1, 0.7, ...CAND],
    [38, 448, 0, 0, 60, 0, 0.4, 0.65, ...W], [1497, 448, 0, 0, 60, 0, 0.75, 0.65, ...W],                                       // wall lanterns
  ],
  prohall: [
    [493, 212, 90, 5, 40, 3, 0.0, 0.8, ...COOL], [1042, 212, 90, 5, 40, 3, 0.5, 0.8, ...COOL],                              // white perimeter strips
    [52, 120, 6, 70, 40, 3, 0.25, 0.7, ...COOL], [1484, 120, 6, 70, 40, 3, 0.25, 0.7, ...COOL], [28, 450, 6, 90, 36, 3, 0.75, 0.6, ...COOL], [1508, 450, 6, 90, 36, 3, 0.75, 0.6, ...COOL],
    [28, 805, 6, 90, 36, 3, 0.1, 0.6, ...COOL], [1508, 805, 6, 90, 36, 3, 0.1, 0.6, ...COOL],
    ...row(186, 28, 186, 205, 8, 2, PURP, 26, 0.9), ...row(760, 22, 760, 212, 8, 2, PURP, 28, 0.9), ...row(1340, 28, 1340, 205, 8, 2, PURP, 26, 0.9),   // purple aisle lights, chasing up the steps
    [70, 295, 0, 8, 34, 3, 0.0, 0.7, ...PURP], [70, 545, 0, 8, 34, 3, 0.33, 0.7, ...PURP], [70, 800, 0, 8, 34, 3, 0.66, 0.7, ...PURP],
    [1466, 295, 0, 8, 34, 3, 0.5, 0.7, ...PURP], [1466, 545, 0, 8, 34, 3, 0.83, 0.7, ...PURP], [1466, 800, 0, 8, 34, 3, 0.16, 0.7, ...PURP],
    [95, 440, 0, 0, 36, 1, 0.1, 0.8, ...CAND], [1440, 440, 0, 0, 36, 1, 0.5, 0.8, ...CAND], [95, 735, 0, 0, 36, 1, 0.8, 0.8, ...CAND], [1440, 735, 0, 0, 36, 1, 0.3, 0.8, ...CAND],   // table lights
    [118, 158, 0, 0, 34, 1, 0.6, 0.55, ...CAND], [1418, 158, 0, 0, 34, 1, 0.2, 0.55, ...CAND], [112, 932, 0, 0, 34, 1, 0.9, 0.55, ...CAND], [1422, 932, 0, 0, 34, 1, 0.4, 0.55, ...CAND],
  ],
  cornerbar: [
    [768, 82, 60, 50, 190, 3, 0.0, 0.7, 1.0, 0.3, 0.6], [1195, 78, 230, 60, 150, 0, 0.3, 0.55, ...W],                              // the neon sign, the back bar glow
    [335, 82, 0, 0, 90, 0, 0.6, 0.45, ...W],                                                                                    // the dartboard lamp
    ...row(56, 340, 56, 520, 6, 2, [1.0, 0.7, 0.3], 34, 0.7),                                                                  // the jukebox lights chasing
    ...row(110, 40, 1430, 40, 14, 4, [1.0, 0.82, 0.5], 26, 0.8),                                                               // string lights twinkling
    [100, 120, 0, 0, 52, 1, 0.1, 0.85, ...CAND], [1436, 120, 0, 0, 52, 1, 0.5, 0.85, ...CAND], [86, 905, 0, 0, 52, 1, 0.8, 0.85, ...CAND], [1450, 905, 0, 0, 52, 1, 0.3, 0.85, ...CAND],
  ],
  bowling: [
    ...row(150, 180, 1400, 180, 10, 2, [0.9, 0.24, 0.62], 70, 0.7), ...row(150, 190, 1400, 190, 10, 2, [0.16, 0.85, 0.9], 70, 0.6),   // neon trim chasing along the divider
    [12, 540, 0, 330, 90, 3, 0.0, 0.7, 0.9, 0.24, 0.62], [1524, 540, 0, 330, 90, 3, 0.5, 0.7, 0.16, 0.85, 0.9],                  // the neon arches
    ...[0, 1, 2, 3, 4].map((i) => [255 + i * 250, 6, 100, 4, 130, 0, i * 0.2, 0.4, 1.0, 0.92, 0.82]),                              // the lane lights
    [1480, 400, 30, 90, 80, 5, 0.0, 0.55, 0.16, 0.85, 0.9],                                                                       // the scoreboard screen
    [200, 950, 0, 0, 90, 3, 0.2, 0.5, 0.9, 0.24, 0.62], [1336, 950, 0, 0, 90, 3, 0.7, 0.5, 0.9, 0.24, 0.62],
  ],
  rooftop: [
    ...row(40, 240, 1496, 240, 18, 4, [1.0, 0.8, 0.5], 26, 0.9),                                                               // string lights
    ...[[70, 280], [1466, 280], [70, 880], [1466, 880]].map(([x, y], i) => [x, y, 0, 0, 110, 1, i * 0.27, 0.8, 1.0, 0.55, 0.2]), // patio heaters
    [1180, 64, 0, 0, 40, 3, 0.0, 0.9, 1.0, 0.18, 0.28],                                                                            // the beacon
    ...row(120, 90, 1400, 150, 12, 4, [0.7, 0.85, 1.0], 30, 0.5),                                                                // windows twinkling across the skyline
    [120, 560, 0, 0, 70, 0, 0.3, 0.5, 1.0, 0.66, 0.35], [1416, 560, 0, 0, 70, 0, 0.8, 0.5, 1.0, 0.66, 0.35],
  ],
  backroom: [
    [352, 92, 30, 6, 120, 0, 0.0, 0.7, 0.36, 1.0, 0.5], [775, 92, 30, 6, 120, 0, 0.35, 0.7, 0.36, 1.0, 0.5], [1190, 92, 30, 6, 120, 0, 0.7, 0.7, 0.36, 1.0, 0.5],   // the green-shaded pendants
    [475, 82, 40, 28, 75, 0, 0.1, 0.25, 0.6, 1.0, 0.7], [1060, 82, 40, 28, 75, 0, 0.6, 0.25, 0.6, 1.0, 0.7],
    [133, 98, 0, 0, 42, 1, 0.0, 0.8, ...CAND], [1412, 98, 0, 0, 42, 1, 0.3, 0.8, ...CAND], [100, 840, 0, 0, 42, 1, 0.2, 0.8, ...CAND], [1448, 838, 0, 0, 42, 1, 0.6, 0.8, ...CAND],
    [38, 448, 0, 0, 60, 0, 0.4, 0.6, 0.36, 1.0, 0.5], [1497, 448, 0, 0, 60, 0, 0.75, 0.6, 0.36, 1.0, 0.5],
  ],
  arena: [
    [770, 92, 40, 36, 90, 0, 0.0, 0.4, ...GOLD], [770, 92, 40, 36, 150, 0, 0.3, 0.35, ...GOLD],                              // the championship emblem, a soft glow
    [565, 160, 0, 14, 50, 0, 0.2, 0.42, ...GOLD], [955, 160, 0, 14, 50, 0, 0.6, 0.42, ...GOLD], [676, 164, 0, 0, 30, 0, 0.4, 0.36, ...GOLD], [852, 164, 0, 0, 30, 0, 0.8, 0.36, ...GOLD],
    ...row(196, 62, 252, 150, 7, 3, GOLD, 22, 0.45), ...row(1318, 62, 1262, 150, 7, 3, GOLD, 22, 0.45),                         // gold stair lights, a slow gentle swell
    ...row(30, 480, 30, 700, 2, 0, GOLD, 40, 0.5), ...row(1500, 480, 1500, 700, 2, 0, GOLD, 40, 0.5),
    [1428, 70, 86, 52, 40, 3, 0.0, 0.55, ...BLUE],                                                                             // the blue display
    [352, 995, 0, 0, 60, 0, 0.0, 0.5, ...GOLD], [767, 995, 0, 0, 60, 0, 0.4, 0.5, ...GOLD], [1183, 995, 0, 0, 60, 0, 0.8, 0.5, ...GOLD],
  ],
};

const LIGHT_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const LIGHT_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv; uniform float uTime, uOpacity; uniform int uN;
uniform vec4 uA[${MAXL}]; uniform vec4 uB[${MAXL}]; uniform vec3 uC[${MAXL}];
float h(float n) { return fract(sin(n * 91.345) * 43758.5453); }
void main() {
  vec2 p = vec2(vUv.x * 1.5, vUv.y);
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uN) break;
    vec4 A = uA[i], B = uB[i];
    vec2 c = vec2(A.x * 1.5, A.y), hs = vec2(A.z, A.w);
    float d = length(max(abs(p - c) - hs, 0.0)) / B.x;
    float g = exp(-d * d * 2.4);
    float t = B.y, I = 1.0;
    if (t < 0.5) I = 0.86 + 0.14 * sin(uTime * 0.8 + B.z * 6.283);
    else if (t < 1.5) I = 0.84 + 0.16 * (0.6 * sin(uTime * 1.9 + B.z * 40.0) + 0.4 * sin(uTime * 3.1 + B.z * 17.0));      // a candle flame: a slow, soft sway
    else if (t < 2.5) { float x = fract(uTime * 0.22 - B.z); I = 0.4 + 0.6 * exp(-pow((x - 0.5) / 0.28, 2.0)); }
    else if (t < 3.5) I = 0.7 + 0.3 * sin(uTime * 0.9 + B.z * 6.283);
    else if (t < 4.5) { float tw = step(0.86, h(floor(uTime * 6.0 + B.z * 53.0) + floor(p.x * 9.0))); I = 0.25 + 0.75 * tw * (0.5 + 0.5 * sin(uTime * 30.0)); g = exp(-d * d * 0.9); }
    else { float wv = 0.5 + 0.5 * sin(p.x * 38.0 - uTime * 2.2 + sin(p.y * 28.0 + uTime * 1.3) * 2.0); I = 0.5 + 0.5 * wv; g = exp(-d * d * 1.6); }
    acc += uC[i] * g * I * B.w;
  }
  gl_FragColor = vec4(acc * uOpacity, 1.0);
}`;

const CROWD_VERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iA; attribute vec4 iB; varying vec2 vUv; varying vec4 vA; varying vec4 vB;
void main() {
  vUv = uv; vA = iA; vB = iB;
  float s = iA.x * (1.0 + 0.5 * iA.y);
  vec3 p = iPos + vec3(position.x * s * ${(26 / 1536).toFixed(5)}, position.y * s * ${(26 / 1024).toFixed(5)} + iA.y * 0.012, 0.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const CROWD_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv; varying vec4 vA; varying vec4 vB; uniform float uOpacity;
vec3 skin(float k) { return k < 0.25 ? vec3(0.96, 0.78, 0.64) : k < 0.5 ? vec3(0.85, 0.62, 0.46) : k < 0.75 ? vec3(0.62, 0.42, 0.3) : vec3(0.4, 0.27, 0.2); }
vec3 shirt(float k) { return k < 0.2 ? vec3(0.92, 0.74, 0.25) : k < 0.4 ? vec3(0.92, 0.92, 0.95) : k < 0.6 ? vec3(0.18, 0.3, 0.7) : k < 0.8 ? vec3(0.75, 0.18, 0.2) : vec3(0.15, 0.55, 0.45); }
vec3 hair(float k) { return k < 0.3 ? vec3(0.08, 0.06, 0.05) : k < 0.6 ? vec3(0.3, 0.18, 0.1) : k < 0.85 ? vec3(0.62, 0.45, 0.22) : vec3(0.75, 0.72, 0.7); }
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float cheer = vA.y, seed = vB.x;
  vec3 col = vec3(0.0); float a = 0.0;
  // shoulders (an ellipse across the lower part of the seat), head and hair seen from above
  float sh = length(vec2(q.x / 0.82, (q.y + 0.38) / 0.4));
  if (sh < 1.0) { col = shirt(vB.y) * (0.75 + 0.25 * (1.0 - sh)); a = 1.0; }
  float hd = length(vec2(q.x / 0.34, (q.y - 0.12) / 0.34));
  if (hd < 1.0) { col = mix(skin(vB.z), hair(vB.w) , smoothstep(0.55, 0.3, length(vec2(q.x, q.y - 0.18)))); a = 1.0; }
  if (cheer > 0.02) {                                                            // arms thrown up: two hands either side of the head
    float armL = length(vec2((q.x + 0.62) / 0.2, (q.y - 0.5) / 0.26)), armR = length(vec2((q.x - 0.62) / 0.2, (q.y - 0.5) / 0.26));
    if (armL < 1.0 || armR < 1.0) { col = skin(vB.z); a = 1.0; }
  }
  if (a < 0.5) discard;
  gl_FragColor = vec4(col * (0.62 + 0.38 * (1.0 - length(q) * 0.5)), a * uOpacity);
}`;

export class VenueLife {
  /** @param art the background plane (a unit quad scaled to the picture); the layers are its children */
  constructor(art, id) {
    this.id = id; this.art = art; this.t = 0; this.crowd = null;
    const lights = L[id] || [];
    const uA = [], uB = [], uC = [];
    for (const l of lights.slice(0, MAXL)) {
      uA.push(new THREE.Vector4(l[0] / 1536, 1 - l[1] / 1024, l[2] / 1024, l[3] / 1024));          // centre and half-size, as a fraction of the picture height for the sizes
      uB.push(new THREE.Vector4(l[4] / 1024, l[5], l[6], l[7])); uC.push(new THREE.Vector3(l[8], l[9], l[10]));
    }
    while (uA.length < MAXL) { uA.push(new THREE.Vector4()); uB.push(new THREE.Vector4()); uC.push(new THREE.Vector3()); }
    this.lightMat = new THREE.ShaderMaterial({ vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uN: { value: Math.min(lights.length, MAXL) }, uA: { value: uA }, uB: { value: uB }, uC: { value: uC } } });
    this.lightMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.lightMat); this.lightMesh.position.z = 0.0004; this.lightMesh.renderOrder = -0.6; this.lightMesh.frustumCulled = false;
    art.add(this.lightMesh);
    if (id === 'arena') this._buildCrowd();
  }
  get hasCrowd() { return !!this.crowd; }

  _buildCrowd() {
    const seats = ARENA_SEATS, n = seats.length;
    const base = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    const iPos = new Float32Array(n * 3), iA = new Float32Array(n * 4), iB = new Float32Array(n * 4);
    let sd = 7; const r = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const people = [];
    seats.forEach(([x, y], i) => {
      const occupied = r() < 0.88;                                      // a few empty seats
      iPos[i * 3] = x / 1536 - 0.5; iPos[i * 3 + 1] = 0.5 - y / 1024; iPos[i * 3 + 2] = 0.0008;
      iA[i * 4] = occupied ? 0.78 + r() * 0.3 : 0; iB[i * 4] = r(); iB[i * 4 + 1] = r(); iB[i * 4 + 2] = r(); iB[i * 4 + 3] = r();
      people.push({ seed: r() * 6.28, start: -1, dur: 0, delay: 0, on: occupied });
    });
    const A = new THREE.InstancedBufferAttribute(iA, 4); A.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3)); geo.setAttribute('iA', A); geo.setAttribute('iB', new THREE.InstancedBufferAttribute(iB, 4));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({ vertexShader: CROWD_VERT, fragmentShader: CROWD_FRAG, transparent: true, depthWrite: false, depthTest: true, toneMapped: false, uniforms: { uOpacity: { value: 0 } } });
    const mesh = new THREE.Mesh(geo, mat); mesh.position.z = 0.0008; mesh.renderOrder = -0.5; mesh.frustumCulled = false;
    this.art.add(mesh);
    this.crowd = { mesh, mat, A, people, scale: iA.slice(), n };
  }

  /** Send a share of the crowd up cheering (they jump and throw their arms up for `dur` seconds, a little out of step). */
  cheer(fraction = 0.5, dur = 1.4) {
    const c = this.crowd; if (!c) return;
    for (const p of c.people) if (p.on && Math.random() < fraction) { p.start = this.t + Math.random() * 0.35; p.dur = dur * (0.7 + Math.random() * 0.6); }
  }
  get cheering() { const c = this.crowd; return !!c && c.people.some((p) => p.on && p.start >= 0 && this.t < p.start + p.dur); }

  /** Call every frame while the background is showing. */
  update(dt, opacity = 1) {
    this.t += Math.min(dt, 0.05);
    const vis = opacity > 0.01;
    this.lightMesh.visible = vis; this.lightMat.uniforms.uTime.value = this.t; this.lightMat.uniforms.uOpacity.value = opacity;
    const c = this.crowd; if (!c) return;
    c.mesh.visible = vis; if (!vis) return;
    c.mat.uniforms.uOpacity.value = opacity;
    const a = c.A.array;
    for (let i = 0; i < c.n; i++) {
      const p = c.people[i]; if (!p.on) continue;
      let cheer = 0;
      if (p.start >= 0 && this.t >= p.start && this.t < p.start + p.dur) {
        const k = (this.t - p.start) / p.dur;
        cheer = Math.min(1, Math.sin(Math.min(1, k * 1.15) * Math.PI) * 1.6) * (0.55 + 0.45 * Math.abs(Math.sin(this.t * 9 + p.seed)));   // up, bouncing, then back down
      }
      a[i * 4] = c.scale[i * 4] * (1 + 0.04 * Math.sin(this.t * 1.3 + p.seed));      // idle sway
      a[i * 4 + 1] = cheer;
    }
    c.A.needsUpdate = true;
  }
}
