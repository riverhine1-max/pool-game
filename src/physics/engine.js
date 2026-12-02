// Event-driven pool physics.
//
// Each ball carries position, linear velocity and a full 3-D angular velocity.
// Between events the motion is analytic:
//   sliding  -> the contact point slips on the cloth; kinetic friction decelerates the
//               ball and spins it up until it hits pure rolling after (2/7)|u|/(mu g),
//               leaving 5/7 of the speed for a stun shot (the classic result)
//   rolling  -> only rolling resistance acts
//   spinning -> english (z-spin) bleeds off slowly
// Events (ball-ball, rail, knuckle, pocket) are found by exact time-of-impact, so there is
// no tunnelling at break speed and results don't depend on the frame rate.

import { R, BALL_MASS as M, G, I_FACTOR, CLOTH, BALL_BALL, CUSHION, CUE, EPS } from './constants.js';
import { TABLE } from './table.js';

const I = I_FACTOR * M * R * R;
const TWO_R = 2 * R;
const SPIN_K = (5 * CLOTH.muSlide * G) / (2 * R); // dw/dt while sliding = SPIN_K * (slip direction)
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class Ball {
  constructor(id, x = 0, y = 0) {
    this.id = id;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.wx = 0; this.wy = 0; this.wz = 0;
    this.pocketed = false;
    this.pocket = -1;
    // orientation (unit quaternion), only used for drawing
    this.qw = 1; this.qx = 0; this.qy = 0; this.qz = 0;
  }
  clone() {
    const b = new Ball(this.id, this.x, this.y);
    b.vx = this.vx; b.vy = this.vy; b.wx = this.wx; b.wy = this.wy; b.wz = this.wz;
    b.pocketed = this.pocketed; b.pocket = this.pocket;
    b.qw = this.qw; b.qx = this.qx; b.qy = this.qy; b.qz = this.qz;
    return b;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get moving() { return this.vx !== 0 || this.vy !== 0 || this.wx !== 0 || this.wy !== 0; }
}

// ---------------------------------------------------------------------------
// Single-ball motion on the cloth
// ---------------------------------------------------------------------------

function rotate(b, ox, oy, oz, angle) {
  // left-multiply orientation by a rotation of `angle` about unit axis (ox, oy, oz)
  const h = angle * 0.5, s = Math.sin(h), c = Math.cos(h);
  const dx = ox * s, dy = oy * s, dz = oz * s;
  const w = b.qw, x = b.qx, y = b.qy, z = b.qz;
  b.qw = c * w - dx * x - dy * y - dz * z;
  b.qx = c * x + dx * w + dy * z - dz * y;
  b.qy = c * y - dx * z + dy * w + dz * x;
  b.qz = c * z + dx * y - dy * x + dz * w;
}

function spinOrientation(b, wx, wy, wz, t) {
  const mag = Math.sqrt(wx * wx + wy * wy + wz * wz);
  if (mag * t < 1e-7) return;
  rotate(b, wx / mag, wy / mag, wz / mag, mag * t);
  const n = 1 / Math.sqrt(b.qw * b.qw + b.qx * b.qx + b.qy * b.qy + b.qz * b.qz);
  b.qw *= n; b.qx *= n; b.qy *= n; b.qz *= n;
}

/** Advance one ball by dt seconds with no collisions. Handles the sliding -> rolling -> stopped
 *  transitions exactly. */
export function advanceBall(b, dt, trackOrientation = true) {
  let left = dt;
  let guard = 0;
  while (left > 1e-12 && guard++ < 6) {
    const ux = b.vx - R * b.wy;
    const uy = b.vy + R * b.wx;
    const us = Math.sqrt(ux * ux + uy * uy);

    if (us > 1e-5) {
      // sliding
      const ax = -CLOTH.muSlide * G * ux / us;
      const ay = -CLOTH.muSlide * G * uy / us;
      const tTrans = (2 / 7) * us / (CLOTH.muSlide * G);
      const t = left < tTrans ? left : tTrans;
      const wx0 = b.wx, wy0 = b.wy;
      b.x += b.vx * t + 0.5 * ax * t * t;
      b.y += b.vy * t + 0.5 * ay * t * t;
      b.vx += ax * t; b.vy += ay * t;
      b.wx -= SPIN_K * (uy / us) * t;
      b.wy += SPIN_K * (ux / us) * t;
      if (trackOrientation) spinOrientation(b, (wx0 + b.wx) / 2, (wy0 + b.wy) / 2, b.wz, t);
      spinZ(b, t);
      left -= t;
      if (t === tTrans) { // lock into pure rolling to kill float drift
        b.wy = b.vx / R; b.wx = -b.vy / R;
      }
    } else {
      const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (sp > CLOTH.stopSpeed) {
        const dec = CLOTH.muRoll * G;
        const tStop = sp / dec;
        const t = left < tStop ? left : tStop;
        const k = (sp - 0.5 * dec * t) * t / sp; // distance along v-hat / |v|
        const wx0 = b.wx, wy0 = b.wy;
        b.x += b.vx * k; b.y += b.vy * k;
        const f = (sp - dec * t) / sp;
        b.vx *= f; b.vy *= f;
        b.wy = b.vx / R; b.wx = -b.vy / R;
        if (trackOrientation) spinOrientation(b, (wx0 + b.wx) / 2, (wy0 + b.wy) / 2, b.wz, t);
        spinZ(b, t);
        left -= t;
        if (t === tStop) { b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0; }
      } else {
        // at rest (translation); only english may remain
        b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0;
        if (b.wz !== 0) {
          if (trackOrientation) spinOrientation(b, 0, 0, b.wz, Math.min(left, Math.abs(b.wz) / CLOTH.spinDecay));
          spinZ(b, left);
        }
        left = 0;
      }
    }
  }
}

function spinZ(b, t) {
  if (b.wz === 0) return;
  const d = CLOTH.spinDecay * t;
  if (b.wz > 0) b.wz = b.wz > d ? b.wz - d : 0;
  else b.wz = b.wz < -d ? b.wz + d : 0;
}

// ---------------------------------------------------------------------------
// Time-of-impact helpers
// ---------------------------------------------------------------------------

/** Time until |d + v t| = rad (d = relative position, v = relative velocity), or Infinity. */
function circleTOI(dx, dy, vx, vy, rad) {
  const a = vx * vx + vy * vy;
  if (a < 1e-14) return Infinity;
  const b = dx * vx + dy * vy;
  const c = dx * dx + dy * dy - rad * rad;
  if (c <= 0) return b < 0 ? 0 : Infinity;
  if (b >= 0) return Infinity;
  const disc = b * b - a * c;
  if (disc < 0) return Infinity;
  return (-b - Math.sqrt(disc)) / a;
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------

export class Engine {
  /**
   * @param {object} table  geometry from buildTable()
   * @param {{trackOrientation?: boolean}} opts  turn off orientation tracking for AI sims
   */
  constructor(table = TABLE, opts = {}) {
    this.table = table;
    this.balls = [];            // all balls, in insertion order
    this.byId = new Array(16).fill(null);
    this.time = 0;
    this.events = [];           // consumers drain this
    this.trackOrientation = opts.trackOrientation !== false;
    this.drag = 0;              // optional linear drag (1/s), used by Pool Pool
    this.forceField = null;     // optional (ball, t) => [ax, ay], used by Wavepool
    this.recordEvents = true;
    this.hooks = null;          // { contact(a, b, engine) }: powers (Explosion) hang here
    this.powerField = null;     // (ball, dt) => [ax, ay] | null: Pocket Pull, Curve Shot
    this.shield = null;         // Set of ball ids that cannot be pocketed (Shield): they bounce back out of the pocket mouth
    this.ghost = null;          // { id, state: 'armed' | 'passing' | 'done' }: Ghost Shot, the cue ball slips through ball `id` once
  }

  addBall(id, x, y) {
    const b = new Ball(id, x, y);
    this.balls.push(b);
    this.byId[id] = b;
    return b;
  }

  clone({ trackOrientation = false } = {}) {
    const e = new Engine(this.table, { trackOrientation });
    e.time = this.time;
    e.drag = this.drag;
    for (const b of this.balls) { const c = b.clone(); e.balls.push(c); e.byId[c.id] = c; }
    return e;
  }

  get cue() { return this.byId[0]; }

  /** True when nothing on the table is moving. */
  get settled() {
    for (const b of this.balls) if (!b.pocketed && (b.vx !== 0 || b.vy !== 0)) return false;
    return true;
  }

  // -- stepping -------------------------------------------------------------

  /** Advance the simulation by dt seconds (any dt; events are found exactly). */
  step(dt) {
    if (this.forceField || this.drag || this.powerField) this._externalForces(dt);
    let remaining = dt;
    let guard = 0;
    const balls = this.balls;
    const n = balls.length;
    const walls = this.table.walls, knuckles = this.table.knuckles, pockets = this.table.pockets;

    while (remaining > 1e-12) {
      let tHit = remaining;
      let kind = 0;            // 0 none, 1 ball-ball, 2 wall, 3 knuckle, 4 pocket
      let ia = -1, ib = -1;
      const gh = this.ghost && this.ghost.state !== 'done' ? this.ghost : null;

      for (let i = 0; i < n; i++) {
        const a = balls[i];
        if (a.pocketed) continue;
        const aMoving = a.vx !== 0 || a.vy !== 0;

        // balls
        for (let j = i + 1; j < n; j++) {
          const b = balls[j];
          if (b.pocketed) continue;
          if (!aMoving && b.vx === 0 && b.vy === 0) continue;
          const t = circleTOI(b.x - a.x, b.y - a.y, b.vx - a.vx, b.vy - a.vy, TWO_R);
          if (gh && ((a.id === 0 && b.id === gh.id) || (b.id === 0 && a.id === gh.id))) {
            // Ghost Shot: the cue ball does not collide with this ball; it slips through, once
            if (gh.state === 'armed' && t < tHit) { tHit = t; kind = 5; ia = i; ib = j; }
            continue;
          }
          if (t < tHit) { tHit = t; kind = 1; ia = i; ib = j; }
        }
        if (!aMoving) continue;

        // rails
        for (let w = 0; w < walls.length; w++) {
          const wl = walls[w];
          const vn = -(a.vx * wl.n[0] + a.vy * wl.n[1]);
          if (vn <= 1e-9) continue;
          const dist = a.x * wl.n[0] + a.y * wl.n[1] - (wl.c + R);
          let t = dist > 0 ? dist / vn : 0;
          if (t >= tHit) continue;
          const s = (a.x + a.vx * t) * wl.t[0] + (a.y + a.vy * t) * wl.t[1];
          if (s < wl.s0 || s > wl.s1) continue;
          tHit = t; kind = 2; ia = i; ib = w;
        }
        // knuckles
        for (let k = 0; k < knuckles.length; k++) {
          const kn = knuckles[k];
          const t = circleTOI(a.x - kn.x, a.y - kn.y, a.vx, a.vy, R + kn.r);
          if (t < tHit) { tHit = t; kind = 3; ia = i; ib = k; }
        }
        // pockets
        for (let p = 0; p < pockets.length; p++) {
          const pk = pockets[p];
          const pdx = a.x - pk.x, pdy = a.y - pk.y;
          const t = pdx * pdx + pdy * pdy <= pk.r * pk.r ? 0 : circleTOI(pdx, pdy, a.vx, a.vy, pk.r);
          if (t < tHit) { tHit = t; kind = 4; ia = i; ib = p; }
        }
      }

      if (guard++ > 400) { kind = 0; tHit = remaining; } // pathological pile-up: just move on

      if (tHit > 0) {
        for (let i = 0; i < n; i++) if (!balls[i].pocketed) advanceBall(balls[i], tHit, this.trackOrientation);
        this.time += tHit;
        remaining -= tHit;
      }
      if (this.ghost && this.ghost.state === 'passing') {
        const cb = this.byId[0], gb = this.byId[this.ghost.id];
        if (!cb || !gb || gb.pocketed || cb.pocketed || Math.hypot(gb.x - cb.x, gb.y - cb.y) > TWO_R + 1e-4) this.ghost.state = 'done';
      }
      // The time-of-impact search assumes constant velocity over the step; friction makes the
      // real ball travel slightly less. Only resolve if the surfaces really touch, otherwise
      // loop and search again from the true positions. (This is what keeps results
      // independent of the step size.)
      const TOL = 3e-7;
      if (kind === 1) {
        const a = balls[ia], b = balls[ib];
        if (Math.hypot(b.x - a.x, b.y - a.y) - TWO_R <= TOL) {
          this._ballBall(a, b);
          if (this.hooks && this.hooks.contact) this.hooks.contact(a, b, this);
        }
      } else if (kind === 5) {
        const a = balls[ia], b = balls[ib];
        if (Math.hypot(b.x - a.x, b.y - a.y) - TWO_R <= TOL) { this.ghost.state = 'passing'; this._emit({ type: 'ghost', ball: this.ghost.id, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); }
      } else if (kind === 2) {
        const a = balls[ia], wl = walls[ib];
        if (a.x * wl.n[0] + a.y * wl.n[1] - (wl.c + R) <= TOL) this._rail(a, wl);
      } else if (kind === 3) {
        const a = balls[ia], kn = knuckles[ib];
        if (Math.hypot(a.x - kn.x, a.y - kn.y) - (R + kn.r) <= TOL) this._knuckle(a, kn);
      } else if (kind === 4) {
        const a = balls[ia], pk = pockets[ib];
        if (Math.hypot(a.x - pk.x, a.y - pk.y) - pk.r <= TOL) this._pocket(a, pk, 'mouth');
      }
    }
    this._guardBounds();
  }

  /** End of a Ghost Shot: if the cue ball came to rest inside the ghost ball, ease it out to touching. */
  finishGhost() {
    const g = this.ghost; this.ghost = null;
    if (!g) return;
    const cb = this.byId[0], gb = this.byId[g.id];
    if (!cb || !gb || cb.pocketed || gb.pocketed) return;
    const dx = cb.x - gb.x, dy = cb.y - gb.y, d = Math.hypot(dx, dy);
    if (d < TWO_R + 1e-4) { const nx = d > 1e-9 ? dx / d : 1, ny = d > 1e-9 ? dy / d : 0; cb.x = gb.x + nx * (TWO_R + 2e-4); cb.y = gb.y + ny * (TWO_R + 2e-4); }
  }

  /** Run until everything stops (or maxTime), returning the elapsed sim time. */
  runUntilSettled(maxTime = 30, dt = 1 / 120) {
    const t0 = this.time;
    while (!this.settled && this.time - t0 < maxTime) this.step(dt);
    return this.time - t0;
  }

  _externalForces(dt) {
    const drag = this.drag ? Math.exp(-this.drag * dt) : 1;
    for (const b of this.balls) {
      if (b.pocketed) continue;
      if (this.forceField) {
        const f = this.forceField(b, this.time);
        if (f) { b.vx += f[0] * dt; b.vy += f[1] * dt; }
      }
      if (this.powerField) {
        const f = this.powerField(b, dt);
        if (f) { b.vx += f[0] * dt; b.vy += f[1] * dt; }
      }
      if (drag !== 1 && (b.vx !== 0 || b.vy !== 0)) {
        b.vx *= drag; b.vy *= drag;
        if (Math.abs(b.vx) + Math.abs(b.vy) < CLOTH.stopSpeed * 0.5) { b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0; }
      }
    }
  }

  // -- collision resolution --------------------------------------------------

  _emit(ev) { if (this.recordEvents) { ev.t = this.time; this.events.push(ev); } }

  _ballBall(a, b) {
    let nx = b.x - a.x, ny = b.y - a.y;
    const d = Math.sqrt(nx * nx + ny * ny) || TWO_R;
    nx /= d; ny /= d;
    const overlap = TWO_R - d;
    if (overlap > 0) { // re-seat exactly in contact
      a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
      b.x += nx * overlap / 2; b.y += ny * overlap / 2;
    }
    const un = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny; // closing speed along the line of centres
    if (un <= 1e-9) return;

    const e = un < 0.01 ? 0 : BALL_BALL.restitution;
    const J = M * (1 + e) * un / 2;     // equal masses
    a.vx -= J / M * nx; a.vy -= J / M * ny;
    b.vx += J / M * nx; b.vy += J / M * ny;

    // Tangential friction between the two surfaces: produces cut-induced throw and
    // transfers english (z-spin) between the balls.
    const tx = -ny, ty = nx;
    const ut = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty + R * (a.wz + b.wz);
    const aut = Math.abs(ut);
    if (aut > 1e-9) {
      const Jt = Math.min(BALL_BALL.friction * J, M * aut / 7) * Math.sign(ut);
      a.vx -= Jt / M * tx; a.vy -= Jt / M * ty;
      b.vx += Jt / M * tx; b.vy += Jt / M * ty;
      const dw = Jt * R / I;
      a.wz -= dw; b.wz -= dw;
    }
    this._emit({ type: 'ball', a: a.id, b: b.id, speed: un, x: a.x + nx * R, y: a.y + ny * R });
  }

  _rail(b, wl) {
    const speed = this._cushion(b, wl.n[0], wl.n[1], 1);
    if (speed > 0) this._emit({ type: 'rail', ball: b.id, speed, x: b.x, y: b.y });
  }

  _knuckle(b, k) {
    let nx = b.x - k.x, ny = b.y - k.y;
    const d = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= d; ny /= d;
    const gap = R + k.r - d;
    if (gap > 0) { b.x += nx * gap; b.y += ny * gap; }
    const speed = this._cushion(b, nx, ny, CUSHION.jawRestitution / CUSHION.maxRestitution);
    if (speed > 0) this._emit({ type: 'jaw', ball: b.id, speed, x: b.x, y: b.y });
  }

  /**
   * Rubber cushion impact (after Han 2005). The cushion nose contacts the ball slightly above
   * its centre, so top/back spin and english all change the rebound. `nx, ny` is the inward
   * normal. Returns the impact speed (0 if the ball was not actually closing).
   */
  _cushion(b, nx, ny, eScale) {
    const Nx = -nx, Ny = -ny;               // frame x' points into the cushion
    const Tx = -Ny, Ty = Nx;                // frame y' along the rail (x' cross y' = +z)
    const vn = b.vx * Nx + b.vy * Ny;
    if (vn <= 1e-9) return 0;

    const vt = b.vx * Tx + b.vy * Ty;
    const wxp = b.wx * Nx + b.wy * Ny;
    const wyp = b.wx * Tx + b.wy * Ty;
    const wzp = b.wz;

    const st = CUSHION.sinTheta, ct = Math.sqrt(1 - st * st);
    let e = clamp(0.96 - 0.065 * vn, CUSHION.minRestitution, CUSHION.maxRestitution) * eScale;
    if (vn < 0.04) e *= vn / 0.04;          // dead-slow balls just kiss the rubber
    const mu = clamp(0.471 - 0.241 * vn, 0.13, 0.38);

    const sx = vn * st + R * wyp;
    const sy = -vt - R * wzp * ct + R * wxp * st;
    const c = vn * ct;
    const A = 3.5 / M;                      // 1/m + R^2/I
    const PzE = (1 + e) * c * M;
    const slip = Math.sqrt(sx * sx + sy * sy);
    const PzS = slip / A;

    let PX, PY, PZ;
    if (PzS <= PzE || slip < 1e-12) {       // sticking: friction can fully stop the slip
      PX = -sx / A * st - PzE * ct;
      PY = sy / A;
      PZ = sx / A * ct - PzE * st;
    } else {                                // sliding: Coulomb limit
      const pt = -mu * PzE * sx / slip;
      PX = pt * st - PzE * ct;
      PY = mu * PzE * sy / slip;
      PZ = -pt * ct - PzE * st;
    }

    let nvx = vn + PX / M;
    if (nvx > -0.01 * vn) nvx = -0.01 * vn; // the rubber never keeps a ball pressed into itself
    const nvt = vt + PY / M;
    const k = R / I;
    const nwx = wxp - k * PY * st;
    const nwy = wyp + k * (PX * st - PZ * ct);
    const nwz = wzp + k * PY * ct;

    // back to table coordinates
    b.vx = nvx * Nx + nvt * Tx; b.vy = nvx * Ny + nvt * Ty;
    b.wx = nwx * Nx + nwy * Tx; b.wy = nwx * Ny + nwy * Ty; b.wz = nwz;
    return vn;
  }

  _pocket(b, pk, how) {
    const speed = Math.hypot(b.vx, b.vy);
    if (this.shield && this.shield.has(b.id) && b.id !== 0) {                       // a shielded ball is turned away at the pocket's mouth
      const dx = b.x - pk.x, dy = b.y - pk.y, d = Math.hypot(dx, dy) || 1e-6, nx = dx / d, ny = dy / d;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; }
      b.x = pk.x + nx * (pk.r + 0.004); b.y = pk.y + ny * (pk.r + 0.004);
      this._emit({ type: 'shield', ball: b.id, pocket: pk.index, speed, x: b.x, y: b.y });
      return;
    }
    b.pocketed = true; b.pocket = pk.index;
    b.pocketSpeed = speed;
    b.px = b.x; b.py = b.y;
    const pvx = b.vx, pvy = b.vy;
    b.vx = b.vy = b.wx = b.wy = b.wz = 0;
    this._emit({ type: 'pocket', ball: b.id, pocket: pk.index, speed, x: b.x, y: b.y, vx: pvx, vy: pvy, how });
  }

  /** Safety net: anything that somehow leaves the cloth is sunk in the nearest pocket. */
  _guardBounds() {
    const { L, W, pockets } = this.table;
    const m = 0.03;
    for (const b of this.balls) {
      if (b.pocketed) continue;
      if (b.x < -m || b.x > L + m || b.y < -m || b.y > W + m) {
        let best = pockets[0], bd = Infinity;
        for (const p of pockets) { const d = (p.x - b.x) ** 2 + (p.y - b.y) ** 2; if (d < bd) { bd = d; best = p; } }
        this._pocket(b, best, 'guard');
      }
    }
  }

  // -- the cue ---------------------------------------------------------------

  /**
   * Strike the cue ball.
   * @param {number} angle      aim direction (radians, math convention: +x right, +y up the table)
   * @param {number} speed      horizontal speed imparted to the ball (m/s)
   * @param {number} offsetX    tip offset to the right of centre, in ball radii (english)
   * @param {number} offsetY    tip offset above centre, in ball radii (+ follow, - draw)
   * @param {number} elevation  butt elevation in radians (masse); 0 for a level cue
   * @param {boolean} squirt    cue-tip deflection away from the english side. The game turns this
   *                            off so the aim line is honest (a "low deflection" cue).
   */
  strike({ angle, speed, offsetX = 0, offsetY = 0, elevation = 0, squirt = true }) {
    const b = this.cue;
    const r2 = offsetX * offsetX + offsetY * offsetY;
    const maxR = 0.95;
    if (r2 > maxR * maxR) { const k = maxR / Math.sqrt(r2); offsetX *= k; offsetY *= k; }
    const a = offsetX, h = offsetY;

    // cue squirts away from the side the tip hits
    const dirAngle = squirt ? angle + CUE.squirtPerOffset * a * Math.cos(elevation) : angle;
    const dx = Math.cos(dirAngle), dy = Math.sin(dirAngle);
    const ce = Math.cos(elevation), se = Math.sin(elevation);

    // tip-offset hits waste a little of the stroke
    const v = speed / (1 + 0.3 * (a * a + h * h));
    const F = M * v / Math.max(ce, 0.2);          // impulse along the (possibly tilted) cue axis

    // axis frame: s = right of aim, u = "up" on the ball face, c = cue axis (towards ball)
    const sx = dy, sy = -dx;                       // s = d x z
    // u' = cos(e) z + sin(e) d
    const ux = se * dx, uy = se * dy, uz = ce;

    b.vx += F * ce * dx / M;
    b.vy += F * ce * dy / M;
    const k = F * R / I;                           // spin impulse: omega = (F R / I)(a u' - h s)
    b.wx += k * (a * ux - h * sx);
    b.wy += k * (a * uy - h * sy);
    b.wz += k * (a * uz);
    this._emit({ type: 'strike', speed: v, offsetX: a, offsetY: h, elevation });
    return { vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz };
  }
}

/** Map a 0..1 power setting to a cue-ball speed. */
export function powerToSpeed(power) {
  const p = clamp(power, 0, 1);
  return 0.06 + (CUE.maxSpeed - 0.06) * Math.pow(p, CUE.powerCurve);
}

export function speedToPower(speed) {
  return Math.pow(clamp((speed - 0.06) / (CUE.maxSpeed - 0.06), 0, 1), 1 / CUE.powerCurve);
}

export { R as BALL_R, TWO_R };
