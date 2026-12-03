// Aim-assist geometry: where the cue ball first makes contact and what happens next
// (ghost ball, object-ball line, cue-ball deflection line, rail bounce).

import { R } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';

const TWO_R = 2 * R;

/**
 * Follow a ball from (x0, y0) along (dx, dy): where it goes until it meets another ball, drops in a pocket, or has bounced off `maxRails` rails.
 * Ideal reflections off the rail lines (the centre stays R inside the cushion). Returns { pts, end: { type: 'pocket' | 'ball' | 'rail', pocket?, ballId? }, length }.
 * It is geometry, not a simulation: no spin, no throw. A pocket counts when the line passes through the mouth.
 */
export function traceBall(engine, x0, y0, dx, dy, { skip = [], maxRails = 2, maxLen = 3.6, table = TABLE, pocketScale = 0.8 } = {}) {
  const pts = [{ x: x0, y: y0 }]; let x = x0, y = y0, len = 0, rails = 0, end = { type: 'rail' };
  const lim = (pos, d, lo, hi) => (d > 1e-9 ? (hi - pos) / d : d < -1e-9 ? (lo - pos) / d : Infinity);
  for (let seg = 0; seg < maxRails + 2; seg++) {
    let tBall = Infinity, hit = null;
    for (const b of engine.balls) {
      if (b.pocketed || skip.includes(b.id)) continue;
      const px = b.x - x, py = b.y - y, proj = px * dx + py * dy;
      if (proj <= 1e-6) continue;
      const perp2 = px * px + py * py - proj * proj; if (perp2 >= TWO_R * TWO_R) continue;
      const t = proj - Math.sqrt(TWO_R * TWO_R - perp2); if (t > 1e-6 && t < tBall) { tBall = t; hit = b; }
    }
    const tx = lim(x, dx, R, table.L - R), ty = lim(y, dy, R, table.W - R), axis = tx < ty ? 'x' : 'y', tRail = Math.min(tx, ty);
    let tPock = Infinity, pk = null;
    for (const p of table.pockets) {
      const px = p.x - x, py = p.y - y, proj = px * dx + py * dy; if (proj <= 0) continue;
      const tc = Math.min(proj, tRail + p.r * 0.9), qx = x + dx * tc - p.x, qy = y + dy * tc - p.y;
      if (Math.hypot(qx, qy) < p.r * pocketScale && tc < tPock) { tPock = tc; pk = p; }
    }
    const room = maxLen - len;
    if (pk && tPock <= tBall && tPock <= room) {                                 // through the pocket mouth: it drops (a pocket wins over the rail in front of it)
      x += dx * tPock; y += dy * tPock; len += tPock;
      pts.push({ x: pk.x * 0.35 + x * 0.65, y: pk.y * 0.35 + y * 0.65 }); end = { type: 'pocket', pocket: pk.index }; break;
    }
    const t = Math.min(tBall, tRail, room);
    x += dx * t; y += dy * t; len += t; pts.push({ x, y });
    if (t === room && room < Math.min(tBall, tRail)) { end = { type: 'rail', open: true }; break; }
    if (t === tBall) { end = { type: 'ball', ballId: hit.id }; break; }
    if (rails >= maxRails) { end = { type: 'rail' }; break; }
    rails++; if (axis === 'x') dx = -dx; else dy = -dy;
  }
  return { pts, end, length: len };
}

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
    g.objPath = traceBall(engine, hitBall.x, hitBall.y, nx, ny, { skip: [hitBall.id, 0], maxRails: 2 });                     // where the object ball goes: rails, other balls, pockets
    g.cuePath = cl > 1e-4 ? traceBall(engine, g.ghost.x, g.ghost.y, cx, cy, { skip: [0, hitBall.id], maxRails: 1, maxLen: 0.1 + 0.9 * Math.min(1, cl * 1.4) }) : null;
  } else {
    g.type = 'rail';
    g.end = { x: cue.x + dx * tRail, y: cue.y + dy * tRail };
    const rx = railAxis === 'x' ? -dx : dx, ry = railAxis === 'y' ? -dy : dy;
    g.bounce = { x: rx, y: ry };
    g.railPath = traceBall(engine, cue.x, cue.y, dx, dy, { skip: [0], maxRails: 3, maxLen: 4.5 });                          // a kick / bank: the whole way round, up to the ball it finds
  }
  return g;
}
