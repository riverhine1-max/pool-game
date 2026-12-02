// The physics side of the powers. Each one is a small hook the engine calls; ordinary physics
// (friction, cushions, pockets, ball-ball throw) runs unchanged around them.

import { R } from './constants.js';

/**
 * Explosion: on the cue ball's first legal contact, the object ball sends one short-range impulse
 * out to the other balls (the cue ball included, so it can cause a scratch).
 * `isLegal(id)` says whether that first contact is a legal one for the shooter.
 * Returns the engine `contact` hook; `hook.fired` becomes the burst details once it has gone off.
 */
export function explosionHook({ radius, peak, isLegal }) {
  const hook = (a, b, engine) => {
    if (hook.fired) return;
    if (a.id !== 0 && b.id !== 0) return;
    const obj = a.id === 0 ? b : a;
    if (!isLegal(obj.id)) { hook.fired = { skipped: true }; return; }          // an illegal first contact: nothing happens
    const hit = [];
    for (const c of engine.balls) {
      if (c === obj || c.pocketed) continue;
      const dx = c.x - obj.x, dy = c.y - obj.y, d = Math.hypot(dx, dy) || 1e-9;
      const gap = d - 2 * R;
      if (gap > radius) continue;
      const k = peak * Math.pow(Math.max(0, 1 - Math.max(0, gap) / radius), 1.2);
      if (k < 0.02) continue;
      c.vx += (dx / d) * k; c.vy += (dy / d) * k; hit.push(c.id);
    }
    hook.fired = { x: obj.x, y: obj.y, id: obj.id, hit };
  };
  hook.fired = null;
  return hook;
}

/**
 * Pocket Pull: legal balls inside the pull radius are drawn toward the chosen pocket, stronger the closer they are
 * (stationary ones start to creep in, moving ones are dragged), and a moving ball heading roughly at the pocket is also
 * steered toward the opening (the steering is capped per ball). The cue ball and `eligible(id) === false` balls
 * (the game-winning ball) are never touched. The ball still has to cross the normal pocket edge to drop.
 * `f.pulled` is the set of balls the pull has acted on, for the visuals.
 */
export function pullField({ pocket, radius, bendDeg, pull = 2.6, maxBalls = Infinity, eligible }) {
  const max = (bendDeg * Math.PI) / 180;
  const used = new Map();                        // ball id -> angle already bent
  const bend = (b, dt, dx, dy, d) => {
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 0.18) return null;
    const cosA = (b.vx * dx + b.vy * dy) / (sp * d);
    if (cosA < Math.cos((70 * Math.PI) / 180)) return null;
    const cross = b.vx * dy - b.vy * dx;           // >0: the pocket is to the left of the velocity
    const miss = Math.abs(cross) / sp;             // how far the pocket's centre is from the ball's line
    if (miss < 0.012) return null;                 // already on line: leave it alone
    const side = cross > 0 ? 1 : -1;
    const done = used.get(b.id) || 0;
    if (done >= max) return null;
    const rate = ((1 - d / radius) * 3 + 0.8) * Math.min(1, miss / 0.05);     // rad/s: stronger the closer it gets and the further off line
    const dth = Math.min(max - done, rate * dt) * side;
    used.set(b.id, done + Math.abs(dth));
    const c = Math.cos(dth), s = Math.sin(dth);
    return [((b.vx * c - b.vy * s) - b.vx) / dt, ((b.vx * s + b.vy * c) - b.vy) / dt];
  };
  const f = (b, dt) => {
    if (b.pocketed || b.id === 0 || !eligible(b.id)) return null;
    const dx = pocket.x - b.x, dy = pocket.y - b.y, d = Math.hypot(dx, dy);
    if (d > radius || d < pocket.r * 0.6) return null;
    if (!f.pulled.has(b.id) && f.pulled.size >= maxBalls) return null;        // the pull holds only so many balls: 1, 2 or 3 by level (first come, first pulled)
    const k = pull * Math.pow(1 - d / radius, 0.7);          // m/s^2 toward the pocket
    let ax = (dx / d) * k, ay = (dy / d) * k;
    const bd = bend(b, dt, dx, dy, d); if (bd) { ax += bd[0]; ay += bd[1]; }
    f.active = true; f.lastBall = b.id; f.pulled.add(b.id);
    return [ax, ay];
  };
  f.active = false; f.lastBall = null; f.used = used; f.pulled = new Set();
  return f;
}

/**
 * Curve Shot: the cue ball's heading turns steadily as it rolls, a fixed number of degrees per metre travelled
 * (so the bend does not depend on how hard it is hit), up to `bendDeg` in all, until it first touches another ball.
 * `dir` +1 bends to the left of the direction of travel, -1 to the right. Install `f` as `engine.powerField` and
 * `f.contact` as the engine's contact hook. `f.angle` is how far it has bent so far (radians), for the visuals.
 */
export function curveField({ bendDeg, dir = -1, length = 1.1 }) {
  const max = (bendDeg * Math.PI) / 180; let done = 0, ended = false;
  const f = (b, dt) => {
    if (ended || b.id !== 0 || b.pocketed || done >= max) return null;
    const sp = Math.hypot(b.vx, b.vy); if (sp < 0.12) return null;
    const dth = Math.min(max - done, (max / length) * sp * dt) * dir;
    done += Math.abs(dth); f.angle = done; f.active = true;
    const c = Math.cos(dth), s = Math.sin(dth);
    return [((b.vx * c - b.vy * s) - b.vx) / dt, ((b.vx * s + b.vy * c) - b.vy) / dt];
  };
  f.contact = (a, b) => { if (a.id === 0 || b.id === 0) { ended = true; f.ended = true; } };
  f.angle = 0; f.active = false; f.ended = false; f.dir = dir;
  return f;
}

/** The path a curve shot's cue ball will take from (x, y): heading `aim` turning at the same rate, until it would touch a ball or a rail. */
export function curvePath(balls, x, y, aim, { bendDeg, dir = -1, length = 1.1 }, L, W, maxLen = 3.2) {
  const max = (bendDeg * Math.PI) / 180, pts = [{ x, y }], step = 0.012; let th = aim, s = 0, hit = null;
  while (s < maxLen) {
    th = aim + dir * max * Math.min(1, s / length);
    x += Math.cos(th) * step; y += Math.sin(th) * step; s += step;
    if (x < R || x > L - R || y < R || y > W - R) break;
    for (const b of balls) if (b.id !== 0 && !b.pocketed && Math.hypot(b.x - x, b.y - y) < 2 * R) { hit = b; break; }
    pts.push({ x, y });
    if (hit) break;
  }
  return { pts, hit, heading: th };
}
