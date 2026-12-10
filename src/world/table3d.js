// The billiard table as real geometry: walnut frame with true pocket cut-outs, napped cloth,
// cushion wedges with rounded knuckles, brass pocket lips and plates, leather cups, diamonds.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TABLE } from '../physics/table.js';
import { POCKETS } from '../physics/constants.js';
import { CUSHION_W, WOOD_W, BORDER, RAIL_TOP, NOSE_H, FLOOR_Y } from './dims.js';
import { woodTexture, clothTextures, leatherTexture } from './textures.js';

const L = TABLE.L, W = TABLE.W;
const rad = (d) => (d * Math.PI) / 180;

/** plan (x east, y north, z up) -> three (X east, Y up, Z south), centred on the table. */
export function planToThree(x, y, z = 0) { return new THREE.Vector3(x - L / 2, z, -(y - W / 2)); }
const PLAN_MATRIX = new THREE.Matrix4().makeTranslation(-L / 2, 0, W / 2).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));

function toThreeGeo(geo, y0 = 0) {
  geo.applyMatrix4(new THREE.Matrix4().makeTranslation(0, y0, 0).multiply(PLAN_MATRIX));
  return geo;
}

// ---------------------------------------------------------------- outline: opening + pockets

const OPEN = { x0: -CUSHION_W, x1: L + CUSHION_W, y0: -CUSHION_W, y1: W + CUSHION_W };
const VIS = { corner: 0.067, side: 0.063 };           // visible hole radius (a little wider than the capture circle)

function pocketCircles() {
  return TABLE.pockets.map((p) => ({ x: p.x, y: p.y, r: p.kind === 'corner' ? VIS.corner : VIS.side, kind: p.kind, name: p.name }));
}

function perimeterParam(x, y) { // CCW distance from (L/4, y0) around the opening rectangle
  const { x0, x1, y0, y1 } = OPEN;
  const w = x1 - x0, h = y1 - y0, P = 2 * (w + h);
  const eps = 1e-6;
  let t;
  if (Math.abs(y - y0) < eps) t = x - x0;
  else if (Math.abs(x - x1) < eps) t = w + (y - y0);
  else if (Math.abs(y - y1) < eps) t = w + h + (x1 - x);
  else t = 2 * w + h + (y1 - y);
  t -= L / 4 - x0;
  return ((t % P) + P) % P;
}

function circleRectHits(c) {
  const { x0, x1, y0, y1 } = OPEN, hits = [];
  const addX = (xe) => { const d = c.r * c.r - (xe - c.x) ** 2; if (d >= 0) for (const s of [-1, 1]) { const y = c.y + s * Math.sqrt(d); if (y >= y0 - 1e-9 && y <= y1 + 1e-9) hits.push([xe, y]); } };
  const addY = (ye) => { const d = c.r * c.r - (ye - c.y) ** 2; if (d >= 0) for (const s of [-1, 1]) { const x = c.x + s * Math.sqrt(d); if (x >= x0 - 1e-9 && x <= x1 + 1e-9) hits.push([x, ye]); } };
  addX(x0); addX(x1); addY(y0); addY(y1);
  // drop duplicates (a hit at an edge/corner is reported by both edges)
  return hits.filter((h, i) => hits.findIndex((o) => Math.hypot(o[0] - h[0], o[1] - h[1]) < 1e-7) === i);
}

/** Closed polygon around the playing opening. mode 'union' bulges out into the wood at each
 *  pocket (the hole in the frame); mode 'cloth' scoops the pockets out of the cloth. */
export function openingOutline(mode, segs = 28) {
  const arcs = pocketCircles().map((c) => {
    const hits = circleRectHits(c);
    if (hits.length !== 2) throw new Error(`pocket ${c.name}: expected 2 rect crossings, got ${hits.length}`);
    hits.sort((a, b) => perimeterParam(a[0], a[1]) - perimeterParam(b[0], b[1]));
    return { c, entry: hits[0], exit: hits[1], key: perimeterParam(hits[0][0], hits[0][1]) };
  }).sort((a, b) => a.key - b.key);

  const pts = [];
  for (const { c, entry, exit } of arcs) {
    let a0 = Math.atan2(entry[1] - c.y, entry[0] - c.x), a1 = Math.atan2(exit[1] - c.y, exit[0] - c.x);
    const ccw = (a1 - a0 + 4 * Math.PI) % (2 * Math.PI);          // CCW sweep entry -> exit
    const mid = a0 + ccw / 2;
    const mx = c.x + Math.cos(mid) * c.r, my = c.y + Math.sin(mid) * c.r;
    const midOutside = mx < OPEN.x0 || mx > OPEN.x1 || my < OPEN.y0 || my > OPEN.y1;
    const sweep = (mode === 'union') === midOutside ? ccw : ccw - 2 * Math.PI;   // pick the arc on the wanted side
    for (let i = 0; i <= segs; i++) { const a = a0 + (sweep * i) / segs; pts.push(new THREE.Vector2(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r)); }
  }
  return pts;
}

// ---------------------------------------------------------------- pieces

function roundedRectShape(x0, y0, x1, y1, r) {
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.quadraticCurveTo(x1, y0, x1, y0 + r);
  s.lineTo(x1, y1 - r); s.quadraticCurveTo(x1, y1, x1 - r, y1);
  s.lineTo(x0 + r, y1); s.quadraticCurveTo(x0, y1, x0, y1 - r);
  s.lineTo(x0, y0 + r); s.quadraticCurveTo(x0, y0, x0 + r, y0);
  return s;
}

function cushionGeometry(wall) {
  const [nx, ny] = wall.n, [tx, ty] = wall.t;
  const isSide = (sv) => wall.n[1] !== 0 && (Math.abs(sv - (L / 2 - POCKETS.sideHalfMouth)) < 1e-6 || Math.abs(sv - (L / 2 + POCKETS.sideHalfMouth)) < 1e-6);
  const ext0 = isSide(wall.s0) ? CUSHION_W * 0.35 : CUSHION_W * 0.95;
  const ext1 = isSide(wall.s1) ? CUSHION_W * 0.35 : CUSHION_W * 0.95;
  // profile: [depth from nose, height]
  const prof = [[0, 0], [0, NOSE_H - 0.007], [0.0022, NOSE_H - 0.003], [0.007, NOSE_H], [CUSHION_W * 0.55, NOSE_H + 0.012], [CUSHION_W, RAIL_TOP - 0.003], [CUSHION_W, 0]];
  const P = (s, d, h) => planToThree(nx * (wall.c - d) + tx * s, ny * (wall.c - d) + ty * s, h);
  const verts = [];
  const quad = (a, b, c, d) => { for (const v of [a, b, c, a, c, d]) verts.push(v.x, v.y, v.z); };
  const rows = prof.map(([d, h]) => ({ a: P(wall.s0 - ext0 * (d / CUSHION_W), d, h), b: P(wall.s1 + ext1 * (d / CUSHION_W), d, h) }));
  for (let i = 0; i < rows.length - 1; i++) quad(rows[i].a, rows[i].b, rows[i + 1].b, rows[i + 1].a);
  // end faces: fan the profile polygon at each end of the wedge
  for (const side of ['a', 'b']) {
    const ring = rows.map((r) => r[side]);
    for (let i = 1; i < ring.length - 1; i++) {
      const tri = side === 'a' ? [ring[0], ring[i + 1], ring[i]] : [ring[0], ring[i], ring[i + 1]];
      for (const v of tri) verts.push(v.x, v.y, v.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  // uv = plan position so the weave runs continuously off the cloth
  const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) + L / 2; uv[i * 2 + 1] = -pos.getZ(i) + W / 2; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function brassLip(p) {
  // half-annulus hugging the pocket on its outer side, standing proud of the rail top
  const c = TABLE.pockets[p.index];
  const r0 = (c.kind === 'corner' ? VIS.corner : VIS.side) - 0.002, r1 = r0 + (c.kind === 'corner' ? 0.026 : 0.024);
  const out = Math.atan2(c.y > W / 2 ? 1 : -1, c.kind === 'corner' ? (c.x > L / 2 ? 1 : -1) : 0);
  const half = c.kind === 'corner' ? rad(112) : rad(98);
  const s = new THREE.Shape();
  const n = 36;
  for (let i = 0; i <= n; i++) { const a = out - half + (2 * half * i) / n; const x = c.x + Math.cos(a) * r1, y = c.y + Math.sin(a) * r1; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  for (let i = n; i >= 0; i--) { const a = out - half + (2 * half * i) / n; s.lineTo(c.x + Math.cos(a) * r0, c.y + Math.sin(a) * r0); }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.011, bevelEnabled: true, bevelThickness: 0.0045, bevelSize: 0.0045, bevelSegments: 3, curveSegments: 12 });
  return toThreeGeo(geo, RAIL_TOP);
}

// ---------------------------------------------------------------- pocket plates (the big corner and side caps in the references)

const PLATE_PXM = 1706;                                    // texture pixels per metre
function metalPlateTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function plateFill(g, w, h) {
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f2f2f2'); gr.addColorStop(0.45, '#bdbdbd'); gr.addColorStop(0.55, '#d9d9d9'); gr.addColorStop(1, '#8e8e8e');
  g.fillStyle = gr;
}
function cornerPlateTexture() {
  const size = 0.26, px = Math.round(size * PLATE_PXM), bandW = (BORDER - CUSHION_W) * PLATE_PXM;
  return metalPlateTexture(px, px, (g, w, h) => {
    const pc = TABLE.pockets[0], cx = (pc.x + BORDER) * PLATE_PXM, cy = h - (pc.y + BORDER) * PLATE_PXM;       // pocket centre inside the plate (plan -> canvas)
    const a = 6, r = 52, e = w - 6;
    // L along the two rails and round the corner
    g.clearRect(0, 0, w, h);
    const path = new Path2D(); path.moveTo(a + r, h - a); path.lineTo(e, h - a); path.lineTo(e, h - a - bandW * 0.92); path.lineTo(a + bandW * 0.92, h - a - bandW * 0.92); path.lineTo(a + bandW * 0.92, a); path.lineTo(a, a); path.lineTo(a, h - a - r); path.quadraticCurveTo(a, h - a, a + r, h - a);
    plateFill(g, w, h); g.fill(path);
    g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke(path);
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.55)'; g.save(); g.translate(2, 2); g.stroke(path); g.restore();
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(cx, cy, (VIS.corner + 0.0045) * PLATE_PXM, 0, 6.3); g.fill(); g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, (VIS.corner + 0.0045) * PLATE_PXM, 0, 6.3); g.stroke();
    g.fillStyle = 'rgba(40,30,20,.7)'; for (const [x, y] of [[e - 20, h - a - bandW * 0.46], [a + bandW * 0.46, a + 22]]) { g.beginPath(); g.arc(x, y, 5, 0, 6.3); g.fill(); }
  });
}
function sidePlateTexture() {
  const wm = 0.32, hm = 0.075, w = Math.round(wm * PLATE_PXM), h = Math.round(hm * PLATE_PXM);
  return metalPlateTexture(w, h, (g, W2, H2) => {
    const pc = TABLE.pockets[1], cx = W2 / 2, cy = H2 - (pc.y + BORDER - 0.002) * PLATE_PXM;
    g.clearRect(0, 0, W2, H2);
    const path = new Path2D(); path.roundRect(4, 4, W2 - 8, H2 - 8, 16);
    plateFill(g, W2, H2); g.fill(path); g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.55)'; g.stroke(path);
    g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(cx, cy, (VIS.side + 0.0045) * PLATE_PXM, 0, 6.3); g.fill(); g.globalCompositeOperation = 'source-over';
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.beginPath(); g.arc(cx, cy, (VIS.side + 0.0045) * PLATE_PXM, 0, 6.3); g.stroke();
  });
}

// ---------------------------------------------------------------- the table

export function buildTable() {
  const g = new THREE.Group();
  g.name = 'table';
  const aniso = 8;

  // --- materials
  const wood = woodTexture({ w: 2048, h: 1024, repeat: [1.4, 1.4] });
  const woodSide = woodTexture({ w: 1024, h: 512, seed: 12, repeat: [2, 1] });
  const woodMat = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.32, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.16, color: 0x8c6c5c });
  const sideMat = new THREE.MeshPhysicalMaterial({ map: woodSide, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.25, color: 0x8c6c5c });
  const { map: clothMap, bump } = clothTextures({ repeat: [8, 8] });
  const clothMat = new THREE.MeshStandardMaterial({ map: clothMap, bumpMap: bump, bumpScale: 1.6, roughness: 0.97, metalness: 0, color: 0xffffff });
  // Light on the cloth, in the shader (so there are no edges to see and no extra draw): a soft warm pool in the middle of the table falling
  // away to shade toward the cushions, as if the lamps hung over the middle. It follows the cloth's own colour in every arena.
  clothMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFeltXZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFeltXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFeltXZ;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float fd = length(vec2(vFeltXZ.x / ${(L / 2).toFixed(3)}, vFeltXZ.y / ${(W / 2).toFixed(3)} * 1.08));
          diffuseColor.rgb *= mix(1.0, 0.70, smoothstep(0.42, 1.12, fd));
          // the lamps are up and to the left, so the cloth beside the top and left cushions sits in a soft shadow and reads as a clear edge; the same
          // shadow is drawn beside the right and bottom cushions so the edge of the cloth is as easy to see on every side
          { float dr = ${(L / 2).toFixed(3)} - vFeltXZ.x, db = ${(W / 2).toFixed(3)} - vFeltXZ.y;
            float kr = step(0.0, dr) * (1.0 - smoothstep(0.0, 0.042, dr)), kb = step(0.0, db) * (1.0 - smoothstep(0.0, 0.034, db));
            diffuseColor.rgb *= 1.0 - 0.34 * kr - 0.24 * kb;
            // and a deeper green along every side, so the edge of the cloth against the cushion reads clearly all the way round
            float de = min(min(${(L / 2).toFixed(3)} - abs(vFeltXZ.x), ${(W / 2).toFixed(3)} - abs(vFeltXZ.y)), 1.0);
            float band = step(0.0, de) * (1.0 - smoothstep(0.0, 0.08, de));
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.70, 0.86, 0.78), band); }
          diffuseColor.rgb += vec3(1.0, 0.93, 0.78) * 0.035 * (1.0 - smoothstep(0.0, 0.75, fd)); }`);
  };
  const brass = new THREE.MeshStandardMaterial({ color: 0xd2a850, metalness: 1, roughness: 0.3, envMapIntensity: 1.3 });
  const leather = new THREE.MeshStandardMaterial({ map: leatherTexture({ repeat: [4, 2] }), roughness: 0.7, side: THREE.BackSide, color: 0x2e2420 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x000000 });     // unlit: a lit black still reads grey under strong lamps

  // --- cloth bed
  {
    const shape = new THREE.Shape(openingOutline('cloth'));
    const geo = new THREE.ShapeGeometry(shape, 8);
    const uv = geo.attributes.uv, pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i), pos.getY(i));
    const m = new THREE.Mesh(toThreeGeo(geo, 0), clothMat);
    m.receiveShadow = true; m.name = 'cloth';
    g.add(m);
  }

  // --- wooden frame with the pocket holes cut through it
  {
    const shape = roundedRectShape(-BORDER, -BORDER, L + BORDER, W + BORDER, 0.055);
    shape.holes.push(new THREE.Path(openingOutline('union')));
    const depth = 0.15;
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 5, curveSegments: 16 });
    const mesh = new THREE.Mesh(toThreeGeo(geo, RAIL_TOP - depth), [woodMat, sideMat]);
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'frame';
    g.add(mesh);
  }

  // --- cushions + knuckles
  const cushionGroup = new THREE.Group(); cushionGroup.name = 'cushions';
  for (const wall of TABLE.walls) { const m = new THREE.Mesh(cushionGeometry(wall), clothMat); m.receiveShadow = true; cushionGroup.add(m); }
  {
    const parts = [];
    for (const k of TABLE.knuckles) {                       // the rounded cushion ends at the pocket mouths: they are real (the balls bounce off them), so they are drawn
      const cyl = new THREE.CylinderGeometry(k.r, k.r, NOSE_H, 18).toNonIndexed(); cyl.translate(...planToThree(k.x, k.y, NOSE_H / 2).toArray());
      const cap = new THREE.SphereGeometry(k.r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed(); cap.translate(...planToThree(k.x, k.y, NOSE_H).toArray());
      parts.push(cyl, cap);
    }
    const uv = (geo) => { const pos = geo.attributes.position, a = new Float32Array(pos.count * 2); for (let i = 0; i < pos.count; i++) { a[i * 2] = pos.getX(i) + L / 2; a[i * 2 + 1] = -pos.getZ(i) + W / 2; } geo.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return geo; };
    if (parts.length) cushionGroup.add(new THREE.Mesh(mergeGeometries(parts.map(uv)), clothMat));
  }
  g.add(cushionGroup);

  // --- pockets: brass lip, leather cup, black well
  for (const p of TABLE.pockets) {
    const lip = new THREE.Mesh(brassLip(p), brass);                  // the brass ring around the pocket
    lip.name = 'brass-' + p.name;
    g.add(lip);
    const r = p.kind === 'corner' ? VIS.corner : VIS.side;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.9, 0.16, 36, 1, true), leather);
    cup.position.copy(planToThree(p.x, p.y, -0.07));
    const well = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 32), dark);
    well.rotation.x = -Math.PI / 2; well.position.copy(planToThree(p.x, p.y, -0.045));
    g.add(cup, well);
  }

  // --- pocket plates: corner caps wrapping each corner pocket, a plate across each side pocket
  const plateMat = new THREE.MeshStandardMaterial({ map: cornerPlateTexture(), alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.95, roughness: 0.32, envMapIntensity: 1.4, color: 0xd2a850 });
  const sidePlateMat = plateMat.clone(); sidePlateMat.map = sidePlateTexture();
  const mkPlate = (mat, wm, hm, cx, cy, sx, sy) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wm, hm), mat);
    m.rotation.x = -Math.PI / 2; m.scale.set(sx, sy, 1); m.position.copy(planToThree(cx, cy, RAIL_TOP + 0.0149)); m.name = 'plate'; m.renderOrder = 2; return m;
  };
  for (const sx of [1, -1]) for (const sy of [1, -1]) g.add(mkPlate(plateMat, 0.26, 0.26, sx > 0 ? -BORDER + 0.13 : L + BORDER - 0.13, sy > 0 ? -BORDER + 0.13 : W + BORDER - 0.13, sx, sy));
  g.add(mkPlate(sidePlateMat, 0.32, 0.075, L / 2, -BORDER + 0.0375, 1, 1), mkPlate(sidePlateMat, 0.32, 0.075, L / 2, W + BORDER - 0.0375, 1, -1));

  // --- brass diamond sights flush in the rail top
  const off = CUSHION_W + WOOD_W * 0.5;
  const studPos = [];
  for (const k of [1, 2, 3, 5, 6, 7]) { studPos.push([(L / 8) * k, -off], [(L / 8) * k, W + off]); }
  for (const k of [1, 2, 3]) { studPos.push([-off, (W / 4) * k], [L + off, (W / 4) * k]); }
  const studMat = brass.clone();
  const studs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0072, 0.0072, 0.003, 20), studMat, studPos.length);
  const mtx = new THREE.Matrix4();
  studPos.forEach(([x, y], i) => { mtx.makeTranslation(...planToThree(x, y, RAIL_TOP + 0.0152).toArray()); studs.setMatrixAt(i, mtx); });
  g.add(studs);

  // --- spots on the cloth
  const spotMat = new THREE.MeshBasicMaterial({ color: 0xcfe6dc, transparent: true, opacity: 0.25 });
  const spotParts = [TABLE.footSpot, TABLE.headSpot, TABLE.centerSpot].map((sp) => { const c = new THREE.CircleGeometry(0.0055, 16); c.rotateX(-Math.PI / 2); c.translate(...planToThree(sp.x, sp.y, 0.0006).toArray()); return c; });
  g.add(new THREE.Mesh(mergeGeometries(spotParts), spotMat));

  // --- body below the rails: apron and legs down to the floor
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x2a1209, roughness: 0.5 });
  const apron = new THREE.Mesh(new THREE.BoxGeometry(L + 2 * BORDER - 0.07, 0.2, W + 2 * BORDER - 0.07), apronMat);
  apron.position.set(0, RAIL_TOP - 0.15 - 0.09, 0); g.add(apron);
  const legH = RAIL_TOP - 0.15 - 0.19 - FLOOR_Y;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.17, legH, 0.17), apronMat);
    leg.position.set(sx * (L / 2 - 0.05), FLOOR_Y + legH / 2, sz * (W / 2 - 0.02)); g.add(leg);
  }
  g.userData.mats = { wood: woodMat, side: sideMat, cloth: clothMat, brass, plate: plateMat, sidePlate: sidePlateMat, studs: studMat, apron: apronMat, woodMap: wood, sideMap: woodSide };

  return g;
}
