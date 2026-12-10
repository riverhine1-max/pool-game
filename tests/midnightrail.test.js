import test from 'node:test';
import assert from 'node:assert/strict';
import { MidnightRailState } from '../src/progress/midnightrail.js';
import { stairY, routeIn, routeOut, STAIR, CLUB, HATCH } from '../src/world/midnightrail.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };

test('the club unlocks when the original campaign is complete, and stays unlocked', () => {
  const store = mem(); let s = new MidnightRailState(store);
  assert.equal(s.isUnlocked({ complete: false }), false);
  assert.equal(s.isUnlocked({ complete: true }), true);
  s = new MidnightRailState(store);                                   // a new session
  assert.equal(s.isUnlocked({ complete: false }), true, 'persisted');
  assert.equal(s.revealSeen, false); s.markRevealSeen(); assert.equal(new MidnightRailState(store).revealSeen, true);
});

test('stairs run from the upstairs floor to the club floor, and the camera route stays inside the shaft and above the treads', () => {
  assert.ok(Math.abs(stairY(STAIR.zTop) - -0.8) < 1e-9); assert.ok(Math.abs(stairY(STAIR.zBottom) - CLUB.floorY) < 1e-9);
  const r = routeIn(); assert.equal(r.pos.length > 6, true); assert.equal(r.pos.length, r.target.length);
  for (const p of r.pos) {
    if (Math.abs(p[0] - STAIR.x) < 0.3 && p[2] <= STAIR.zTop + 0.2 && p[2] >= STAIR.zBottom) {            // on the stairs
      assert.ok(p[1] >= stairY(p[2]) + 0.8, `eye above the tread at z=${p[2]}`);
      if (p[2] < HATCH.z0) assert.ok(p[1] < -0.9, 'under the slab only where the tunnel ceiling is');
    }
  }
  assert.deepEqual(routeOut().pos[routeOut().pos.length - 1], r.pos[0]);
});

test('the 25 Challenge Wall puzzles are solved by their stored shots (engine-verified)', async () => {
  const { WALL_PUZZLES } = await import('../src/midnight/wallPuzzles.js');
  const { Engine, powerToSpeed } = await import('../src/physics/engine.js');
  const { TABLE } = await import('../src/physics/table.js');
  const { CUE } = await import('../src/physics/constants.js');
  const { evaluateChallenge } = await import('../src/progress/daily.js');
  assert.equal(WALL_PUZZLES.length, 25);
  for (const p of WALL_PUZZLES) {
    const e = new Engine(TABLE, { trackOrientation: true }); e.addBall(0, p.cue[0], p.cue[1]); for (const [id, x, y] of p.balls) e.addBall(id, x, y);
    e.strike({ angle: p.solution.angle, speed: powerToSpeed(p.solution.power), offsetX: p.solution.ex * CUE.maxOffset, offsetY: p.solution.ey * CUE.maxOffset, squirt: false }); e.events.length = 0; e.runUntilSettled(10);
    assert.equal(evaluateChallenge(p, e.events, { english: Math.hypot(p.solution.ex, p.solution.ey) }).ok, true, `${p.disc} ${p.level} ${p.name}`);
  }
});
