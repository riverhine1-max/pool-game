// Aim-assist geometry: where the cue ball first makes contact and what happens next
// (ghost ball, object-ball line, cue-ball deflection line, rail bounce).

import { R } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';

const TWO_R = 2 * R;

/** Ray-cast the cue ball along `angle`. Returns null if the cue ball is not on the table. */
export function computeGuide(engine, angle, table = TABLE, from = null, skip = null) {
  const cue = from ? { x: from.x, y: from.y, pocketed: false } : engine.cue;      // `from` starts the guide somewhere else (the end of a curved path); `skip` lists balls it passes through
  if (!cue || cue.pocketed) return null;
  const dx = Math.cos(angle), dy = Math.sin(angle);

  // nearest ball contact
  let tBall = Infinity, hitBall = null;
  for (const b of engine.balls) {
    if (b.id === 0 || b.pocketed || (skip && skip.includes(b.id))) continue;
    const px = b.x - cue.x, py = b.y - cue.y;
    const proj = px * dx + py * dy;
    if (proj <= 0) continue;
    const perp2 = px * px + py * py - proj * proj;
    if (perp2 >= TWO_R * TWO_R) continue;
    const t = proj - Math.sqrt(TWO_R * TWO_R - perp2);
    if (t < tBall) { tBall = t; hitBall = b; }
  }

  // nearest rail (cue-ball centre stays R inside the cushion line)
  let tRail = Infinity, railAxis = null;
  const lim = (pos, d, lo, hi) => (d > 1e-9 ? (hi - pos) / d : d < -1e-9 ? (lo - pos) / d : Infinity);
  const tx = lim(cue.x, dx, R, table.L - R), ty = lim(cue.y, dy, R, table.W - R);
  if (tx < ty) { tRail = tx; railAxis = 'x'; } else { tRail = ty; railAxis = 'y'; }

  const g = { angle, dx, dy, cue: { x: cue.x, y: cue.y } };
  if (hitBall && tBall <= tRail) {
    g.type = 'ball';
    g.ballId = hitBall.id;
    g.ghost = { x: cue.x + dx * tBall, y: cue.y + dy * tBall };
    const nx = (hitBall.x - g.ghost.x) / TWO_R, ny = (hitBall.y - g.ghost.y) / TWO_R;
    g.objDir = { x: nx, y: ny };
    const dot = dx * nx + dy * ny;        // cos of the cut angle
    g.cutCos = dot;
    let cx = dx - dot * nx, cy = dy - dot * ny;
    const cl = Math.hypot(cx, cy);
    g.cueLen = cl;                          // sin(cut): how much speed the cue ball keeps (stun)
    if (cl > 1e-4) { cx /= cl; cy /= cl; }
    g.cueDir = { x: cx, y: cy };
    g.end = g.ghost;
  } else {
    g.type = 'rail';
    g.end = { x: cue.x + dx * tRail, y: cue.y + dy * tRail };
    const rx = railAxis === 'x' ? -dx : dx, ry = railAxis === 'y' ? -dy : dy;
    g.bounce = { x: rx, y: ry };
  }
  return g;
}
