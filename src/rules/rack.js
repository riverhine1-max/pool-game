// Racking and ball setup.

import { R } from '../physics/constants.js';
import { Engine } from '../physics/engine.js';
import { TABLE } from '../physics/table.js';

/** The first rack of a match is always laid out this way, so the arena cards show exactly the table you walk in to. */
export const RACK_SEED_8 = 11, RACK_SEED_9 = 12;

/** Small, fast, seedable PRNG so races and AI tests can be reproduced. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const isSolid = (id) => id >= 1 && id <= 7;
export const isStripe = (id) => id >= 9 && id <= 15;
export const groupOf = (id) => (isSolid(id) ? 'solids' : isStripe(id) ? 'stripes' : null);

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Orientation for a ball sitting on the table: the number pole faces mostly up (the way a
 *  racker sets them), with a random spin about the vertical and a little tilt. */
function randomOrientation(b, rng) {
  const mul = (a, c) => [
    a[0] * c[0] - a[1] * c[1] - a[2] * c[2] - a[3] * c[3],
    a[0] * c[1] + a[1] * c[0] + a[2] * c[3] - a[3] * c[2],
    a[0] * c[2] - a[1] * c[3] + a[2] * c[0] + a[3] * c[1],
    a[0] * c[3] + a[1] * c[2] - a[2] * c[1] + a[3] * c[0],
  ];
  const axisAngle = (x, y, z, ang) => { const h = ang / 2, s = Math.sin(h); return [Math.cos(h), x * s, y * s, z * s]; };
  const toUp = axisAngle(0, 1, 0, -Math.PI / 2);                 // local +x -> world +z
  const spin = axisAngle(0, 0, 1, rng() * Math.PI * 2);
  const tiltDir = rng() * Math.PI * 2;
  const tilt = axisAngle(Math.cos(tiltDir), Math.sin(tiltDir), 0, rng() * 0.5);
  const q = mul(tilt, mul(spin, toUp));
  b.qw = q[0]; b.qx = q[1]; b.qy = q[2]; b.qz = q[3];
}

/** Standard 8-ball rack: 8 in the middle of the third row, one solid and one stripe in the
 *  back corners, everything else random. Apex sits on the foot spot. */
export function rackPositions(table = TABLE, rng = Math.random) {
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7], rng);
  const stripes = shuffle([9, 10, 11, 12, 13, 14, 15], rng);
  const corners = rng() < 0.5 ? [solids.pop(), stripes.pop()] : [stripes.pop(), solids.pop()];
  const rest = shuffle([...solids, ...stripes], rng);

  const slots = new Array(15);
  slots[4] = 8;
  slots[10] = corners[0];
  slots[14] = corners[1];
  for (let i = 0; i < 15; i++) if (slots[i] === undefined) slots[i] = rest.pop();

  const out = [];
  const dx = Math.sqrt(3) * R + 1e-5;   // a hair of air between rows, like a real rack
  let idx = 0;
  for (let row = 0; row < 5; row++) {
    for (let k = 0; k <= row; k++) {
      const jitter = 4e-4;      // a real rack is never perfectly tight: sub-millimetre gaps are why no two breaks scatter alike
      out.push({
        id: slots[idx++],
        x: table.footSpot.x + row * dx + (rng() - 0.5) * jitter,
        y: table.footSpot.y + (k - row / 2) * (2 * R + 2e-5) + (rng() - 0.5) * jitter,
      });
    }
  }
  return out;
}

/** A fresh table: cue ball on the head spot, fifteen balls racked. */
export function newRack(table = TABLE, rng = Math.random, opts = {}) {
  const engine = new Engine(table, opts);
  const cue = engine.addBall(0, table.headSpot.x, table.headSpot.y);
  randomOrientation(cue, rng);
  for (const p of rackPositions(table, rng)) {
    const b = engine.addBall(p.id, p.x, p.y);
    randomOrientation(b, rng);
  }
  return engine;
}

/** 9-ball diamond: the 1 on the foot spot, the 9 in the middle, the rest random. */
export function rackPositions9(table = TABLE, rng = Math.random) {
  const rest = shuffle([2, 3, 4, 5, 6, 7, 8], rng);
  const rows = [1, 2, 3, 2, 1];
  const slots = [1, rest.pop(), rest.pop(), rest.pop(), 9, rest.pop(), rest.pop(), rest.pop(), rest.pop()].slice(0, 9);
  // row-major order: 0 | 1 2 | 3 4 5 | 6 7 | 8  -> the 9 sits at index 4 (centre)
  const out = [];
  const dx = Math.sqrt(3) * R + 1e-5;
  let idx = 0;
  for (let row = 0; row < rows.length; row++) {
    const n = rows[row];
    for (let k = 0; k < n; k++) {
      out.push({
        id: slots[idx++],
        x: table.footSpot.x + row * dx + (rng() - 0.5) * 4e-4,
        y: table.footSpot.y + (k - (n - 1) / 2) * (2 * R + 2e-5) + (rng() - 0.5) * 4e-4,
      });
    }
  }
  return out;
}

export function newRack9(table = TABLE, rng = Math.random, opts = {}) {
  const engine = new Engine(table, opts);
  const cue = engine.addBall(0, table.headSpot.x, table.headSpot.y);
  randomOrientation(cue, rng);
  for (const p of rackPositions9(table, rng)) { const b = engine.addBall(p.id, p.x, p.y); randomOrientation(b, rng); }
  return engine;
}
