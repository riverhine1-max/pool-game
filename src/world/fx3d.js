// The power effects' particles, drawn on the GPU inside the 3D scene. Every particle, ring and light spike from the FX
// system (src/render/fx.js) becomes one instance of a flat quad lying on the table, shaded procedurally: soft glow with
// a white-hot core, spark streaks with a bright head, billowing smoke (value-noise fbm, lit from within by the blast),
// tumbling shards, thin shock rings and tapering light spikes. Two draw calls in all (additive light, normal-blended
// smoke), no textures, no allocation per frame.

import * as THREE from 'three';
import { TABLE } from '../physics/table.js';

const ADD_CAP = 1700, SMOKE_CAP = 320;
const K = { GLOW: 0, STREAK: 1, SMOKE: 2, SHARD: 3, GHOST: 4, RING: 5, RAY: 6, SCORCH: 7 };
// white-hot to yellow to orange to red to soot, by the fraction of a fireball puff's life
const RAMP = [[0, 1, 0.96, 0.8], [0.18, 1, 0.75, 0.3], [0.42, 0.95, 0.4, 0.1], [0.7, 0.55, 0.15, 0.06], [1, 0.2, 0.07, 0.04]];
function ramp(k, out) { for (let i = 1; i < RAMP.length; i++) if (k <= RAMP[i][0]) { const a = RAMP[i - 1], b = RAMP[i], f = (k - a[0]) / (b[0] - a[0]); out[0] = a[1] + (b[1] - a[1]) * f; out[1] = a[2] + (b[2] - a[2]) * f; out[2] = a[3] + (b[3] - a[3]) * f; return; } out[0] = 0.2; out[1] = 0.07; out[2] = 0.04; }
const _rc = [1, 1, 1];
const HALF_L = TABLE.L / 2, HALF_W = TABLE.W / 2;

const VERT = /* glsl */`
attribute vec3 iPos; attribute vec2 iSize; attribute float iRot; attribute vec4 iCol; attribute vec4 iMisc;
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc;
void main() {
  vUv = uv; vCol = iCol; vMisc = iMisc;
  float c = cos(iRot), s = sin(iRot);
  vec3 p = vec3(position.x * iSize.x, 0.0, position.z * iSize.y);
  p = vec3(p.x * c - p.z * s, 0.0, p.x * s + p.z * c);
  gl_Position = projectionMatrix * viewMatrix * vec4(iPos + p, 1.0);
}`;

const FRAG = /* glsl */`
precision highp float;
varying vec2 vUv; varying vec4 vCol; varying vec4 vMisc;
uniform float uTime;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
void main() {
  vec2 q = vUv * 2.0 - 1.0;                      // -1..1, +x is the direction of travel
  float r = length(q);
  int kind = int(vMisc.x + 0.5);
  float age = vMisc.y, seed = vMisc.z, prm = vMisc.w;
  vec3 col = vCol.rgb; float a = 0.0;
  if (kind == 0) {                               // glow: a soft body with a white-hot core
    float body = exp(-r * r * 3.2), core = exp(-r * r * 16.0);
    col = col * body * 1.45 + vec3(1.0, 0.72, 0.45) * core * 0.45;
    a = (body * 0.85 + core * 0.35) * vCol.a;
  } else if (kind == 1) {                        // spark streak: a long tapering tail ending in a bright head
    float along = clamp((q.x + 1.0) * 0.5, 0.0, 1.0);
    float width = exp(-q.y * q.y * (10.0 + 40.0 * (1.0 - along)));
    float tail = pow(along, 1.7), head = exp(-pow((along - 0.96) * 9.0, 2.0)) * exp(-q.y * q.y * 26.0);
    col = col * tail * 1.2 + vec3(1.0, 0.95, 0.85) * head * 1.3;
    a = (tail * width + head) * vCol.a;
  } else if (kind == 2) {                        // smoke: lumpy, soft-edged, warmed from the middle
    vec2 np = q * 1.7 + vec2(seed * 17.0, seed * 5.0) + vec2(age * 0.5, -age * 0.35);
    float n = fbm(np);
    float edge = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.9);
    vec3 warm = vec3(1.0, 0.55, 0.2) * pow(max(0.0, 1.0 - r), 2.0) * (1.0 - age) * 0.55;
    col = vCol.rgb * (0.55 + 0.9 * n) + warm;
    a = edge * vCol.a * (0.6 + 0.8 * n);
  } else if (kind == 3) {                        // shard: a sharp splinter, lit along its length
    float wedge = step(abs(q.y), (0.95 - q.x) * 0.42) * step(-0.7, q.x) * step(q.x, 0.95);
    col = vCol.rgb * (0.65 + 0.7 * (q.x * 0.5 + 0.5)) + vec3(1.0, 0.85, 0.5) * pow(max(0.0, q.x), 6.0) * 0.6;
    a = wedge * vCol.a;
  } else if (kind == 7) {                        // scorch: a burnt patch with a ragged edge
    float n = fbm(q * 2.4 + seed * 9.0), edge = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.6);
    col = vCol.rgb; a = edge * vCol.a * (0.5 + 0.7 * (1.0 - r));
  } else if (kind == 4) {                        // ghost copy: a translucent ball with a bright rim
    float rim = exp(-pow((r - 0.8) / 0.07, 2.0)), body = smoothstep(0.88, 0.0, r) * 0.3, inner = exp(-pow((r - 0.45) / 0.18, 2.0)) * 0.18;
    col = vCol.rgb * (body + inner) * 1.6 + mix(vec3(0.9, 0.97, 1.0), vCol.rgb, 0.4) * rim * 1.25;
    a = (rim * 0.95 + body + inner) * vCol.a;
  } else if (kind == 5) {                        // ring: a thin bright line with a soft glow either side
    float w = max(0.01, prm), d = abs(r - 0.9);
    float line = exp(-pow(d / w, 2.0)), halo = exp(-pow(d / (w * 4.5), 2.0)) * 0.35, inner = smoothstep(0.9, 0.0, r) * 0.06;
    col = vCol.rgb * (line * 1.3 + halo) + vec3(1.0, 0.8, 0.65) * line * 0.3;
    a = (line + halo + inner) * vCol.a * step(r, 1.0);
  } else {                                       // light spike: a thin triangle fading toward its tip
    float along = clamp((q.x + 1.0) * 0.5, 0.0, 1.0);
    float width = (1.0 - along) * 0.22 + 0.015, f = exp(-pow(q.y / width, 2.0));
    col = vCol.rgb * (1.0 - along * 0.5) * 1.2 + vec3(1.0, 0.95, 0.85) * (1.0 - along) * (1.0 - along) * 0.6;
    a = f * pow(1.0 - along, 1.2) * vCol.a;
  }
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;

function makeLayer(cap, blending) {
  const base = new THREE.PlaneGeometry(1, 1); base.rotateX(-Math.PI / 2);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
  const attrs = {
    iPos: new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3), iSize: new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2),
    iRot: new THREE.InstancedBufferAttribute(new Float32Array(cap), 1), iCol: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), iMisc: new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4),
  };
  for (const [k, a] of Object.entries(attrs)) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, blending, uniforms: { uTime: { value: 0 } }, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.renderOrder = 60; mesh.visible = false;
  return { mesh, geo, attrs, n: 0, cap };
}

export class FX3D {
  constructor(scene) {
    this.add = makeLayer(ADD_CAP, THREE.AdditiveBlending);
    this.smoke = makeLayer(SMOKE_CAP, THREE.NormalBlending);
    this.smoke.mesh.renderOrder = 59;
    this.group = new THREE.Group(); this.group.name = 'powerfx'; this.group.add(this.smoke.mesh, this.add.mesh);
    scene.add(this.group);
  }

  _put(L, x, y, z, w, h, rot, r, g, b, a, kind, age, seed, prm) {
    if (L.n >= L.cap) return;
    const i = L.n++, A = L.attrs;
    A.iPos.array[i * 3] = x - HALF_L; A.iPos.array[i * 3 + 1] = z; A.iPos.array[i * 3 + 2] = -(y - HALF_W);
    A.iSize.array[i * 2] = w; A.iSize.array[i * 2 + 1] = h; A.iRot.array[i] = rot;
    A.iCol.array[i * 4] = r; A.iCol.array[i * 4 + 1] = g; A.iCol.array[i * 4 + 2] = b; A.iCol.array[i * 4 + 3] = a;
    A.iMisc.array[i * 4] = kind; A.iMisc.array[i * 4 + 1] = age; A.iMisc.array[i * 4 + 2] = seed; A.iMisc.array[i * 4 + 3] = prm;
  }

  /** Copy the current FX state into the instance buffers (call once per frame, before the 3D render). */
  sync(fx, time = 0) {
    const A = this.add, S = this.smoke; A.n = 0; S.n = 0;
    if (!fx.active) { A.mesh.visible = S.mesh.visible = false; return; }
    const Z = 0.075;
    for (let i = 0; i < fx.p.length; i++) {
      const q = fx.p[i]; if (!q.on || q.age < 0) continue;
      const k = q.age / q.ttl, fade = Math.pow(1 - k, q.pow) * (k < 0.06 ? k / 0.06 : 1);
      let a = q.a * fade; if (q.flick) a *= 0.7 + 0.3 * Math.sin(q.age * q.flick + i);
      if (a <= 0.01) continue;
      const c = q.col; let r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
      if (q.ramp) { ramp(k, _rc); r = _rc[0]; g = _rc[1]; b = _rc[2]; }
      if (q.kind === 5) { this._put(S, q.x, q.y, Z - 0.068, q.size * 2, q.size * 2, q.rot, r, g, b, Math.min(1, a), K.SCORCH, k, (i * 0.137) % 1, 0); continue; }
      if (q.kind === 2) { const fadeS = k < 0.15 ? k / 0.15 : (1 - k); this._put(S, q.x, q.y, Z - 0.01, q.size * 2, q.size * 2, q.rot + q.age * 0.15, 0.2 + r * 0.2, 0.18 + g * 0.2, 0.18 + b * 0.2, Math.max(0, q.a * fadeS), K.SMOKE, k, (i * 0.137) % 1, 0); continue; }
      if (q.kind === 0) this._put(A, q.x, q.y, Z, q.size * 2.2, q.size * 2.2, 0, r, g, b, Math.min(1, a), K.GLOW, k, 0, 0);
      else if (q.kind === 4) this._put(A, q.x, q.y, Z, q.size * 2, q.size * 2, 0, r, g, b, Math.min(1, a), K.GHOST, k, 0, 0);
      else if (q.kind === 1) {
        const sp = Math.hypot(q.vx, q.vy) || 1e-6, L = Math.min(q.len * 4, sp * q.len) + 0.01;
        this._put(A, q.x - (q.vx / sp) * L * 0.5, q.y - (q.vy / sp) * L * 0.5, Z, L * 1.0, Math.max(0.006, q.size * 2.6), Math.atan2(-q.vy, q.vx), r, g, b, Math.min(1, a), K.STREAK, k, 0, 0);
      } else if (q.kind === 3) this._put(A, q.x, q.y, Z, q.size * 3.2, q.size * 2.2, q.rot, r, g, b, Math.min(1, a), K.SHARD, k, 0, 0);
    }
    for (const rg of fx.rings) {
      if (rg.age < 0) continue;
      const k = rg.age / rg.ttl, e = 1 - Math.pow(1 - k, 2.2), rad = rg.r0 + (rg.r1 - rg.r0) * e, a = rg.a * Math.pow(1 - k, rg.pow + 0.6), c = rg.col;
      this._put(A, rg.x, rg.y, Z, rad * 2.2, rad * 2.2, 0, c[0] / 255, c[1] / 255, c[2] / 255, Math.min(1, a), K.RING, k, 0, Math.min(0.2, Math.max(0.012, rg.w / (rad * 2.2) * 2.2)));
    }
    for (const rs of fx.rays) {
      const k = rs.age / rs.ttl, len = rs.len * (0.35 + 0.65 * Math.sqrt(k)), a = rs.a * (1 - k) * (1 - k), c = rs.col;
      for (let i = 0; i < rs.n; i++) {
        const an = rs.rot + rs.age * rs.spin + (i / rs.n) * Math.PI * 2, l = len * (i % 3 === 0 ? 1 : 0.62);
        this._put(A, rs.x + Math.cos(an) * l * 0.5, rs.y + Math.sin(an) * l * 0.5, Z, l, l * 0.34, Math.atan2(-Math.sin(an), Math.cos(an)), c[0] / 255, c[1] / 255, c[2] / 255, Math.min(1, a), K.RAY, k, 0, 0);
      }
    }
    for (const L of [A, S]) {
      L.geo.instanceCount = L.n; L.mesh.visible = L.n > 0; L.mesh.material.uniforms.uTime.value = time;
      for (const a of Object.values(L.attrs)) a.needsUpdate = true;
    }
  }
}
