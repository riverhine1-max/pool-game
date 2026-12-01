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
 * Pocket Pull: a legal object ball that is moving near the chosen pocket bends toward the opening.
 * The bend is capped (it rotates the velocity, never adds speed) and the ball still has to cross the normal pocket edge.
 * `eligible(id)` excludes the cue ball and the game-winning ball.
 */
export function pullField({ pocket, radius, bendDeg, eligible }) {
  const max = (bendDeg * Math.PI) / 180;
  const used = new Map();                        // ball id -> angle already bent
  const f = (b, dt) => {
    if (b.pocketed || b.id === 0 || !eligible(b.id)) return null;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp < 0.18) return null;
    const dx = pocket.x - b.x, dy = pocket.y - b.y, d = Math.hypot(dx, dy);
    if (d > radius || d < pocket.r * 0.9) return null;
    // is it heading roughly at the pocket?
    const cosA = (b.vx * dx + b.vy * dy) / (sp * d);
    if (cosA < Math.cos((65 * Math.PI) / 180)) return null;
    const cross = b.vx * dy - b.vy * dx;           // >0: the pocket is to the left of the velocity
    const miss = Math.abs(cross) / sp;             // how far the pocket's centre is from the ball's line
    if (miss < 0.012) return null;                 // already on line: leave it alone
    const side = cross > 0 ? 1 : -1;
    const done = used.get(b.id) || 0;
    if (done >= max) return null;
    const rate = ((1 - d / radius) * 2.4 + 0.5) * Math.min(1, miss / 0.05);     // rad/s: stronger the closer it gets and the further off line
    const dth = Math.min(max - done, rate * dt) * side;
    used.set(b.id, done + Math.abs(dth));
    const c = Math.cos(dth), s = Math.sin(dth);
    const nx = b.vx * c - b.vy * s, ny = b.vx * s + b.vy * c;
    f.active = true; f.lastBall = b.id;
    return [(nx - b.vx) / dt, (ny - b.vy) / dt];
  };
  f.active = false; f.lastBall = null; f.used = used;
  return f;
}
