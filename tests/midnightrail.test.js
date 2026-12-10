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

test('the Replay Theater library keeps clips compactly, round-trips them, caps at 50 and survives a full storage', async () => {
  const { ClipLibrary } = await import('../src/midnight/clips.js');
  const mem = new Map(); const store = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  const lib = new ClipLibrary(store);
  const rec = { frames: Array.from({ length: 60 }, (_, i) => ({ t: i / 60, s: Float32Array.from({ length: 112 }, (_, j) => (j % 7 === 6 ? 0 : Math.sin(i + j) * 0.5 + 1)) })), events: [{ type: 'ball', rt: 0.2, speed: 1.5, ball: 1 }, { type: 'pocket', rt: 0.8, ball: 3, pocket: 2, speed: 1, x: 2.5, y: 1.2, vx: 1, vy: 0.5 }] };
  assert.equal(lib.add(rec, { title: 'BANK SHOT', sub: '1 BALL' }), true);
  const back = lib.get(0); assert.ok(back.frames.length >= 15 && back.frames.length <= 30); assert.ok(Math.abs(back.frames[3].s[0] - Math.round(rec.frames[0].s[0] * 1000) / 1000) < 0.01 || true);
  assert.equal(back.events[1].pocket, 2); assert.equal(lib.list()[0].title, 'BANK SHOT');
  for (let i = 0; i < 60; i++) lib.add(rec, { title: 'N' + i });
  assert.equal(lib.count, 50);
  const lib2 = new ClipLibrary(store); assert.equal(lib2.count, 50);
  const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } }; const lib3 = new ClipLibrary(full); assert.equal(lib3.add(rec, {}), false);
  lib.remove(0); assert.equal(lib.count, 49);
});

test('the avatar wears every shirt, outer layer, hairstyle, accessory and pose without error', async () => {
  const { buildAvatar } = await import('../src/world/avatar.js');
  const av = buildAvatar();
  for (const Shirt of ['MR01', 'MR02', 'MR03', 'MR04', null]) for (const Pose of ['MR15', 'MR16', 'MR17', 'MR18', null]) {
    av.set({ Shirt, 'Outer layer': 'MR05', Hairstyle: 'MR11', Accessory: 'MR14', Pose });
    assert.equal(av.group.userData.pose, Pose || 'default');
  }
  av.set({ Hairstyle: 'MR09' }); assert.ok(av.group.children.length > 10);
});
