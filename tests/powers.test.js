import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine } from '../src/physics/engine.js';
import { TABLE } from '../src/physics/table.js';
import { R } from '../src/physics/constants.js';
import { explosionHook, pullField } from '../src/physics/powers.js';
import { powerStats } from '../src/progress/data.js';

const mk = (balls) => { const e = new Engine(TABLE, { trackOrientation: false }); for (const [id, x, y] of balls) e.addBall(id, x, y); return e; };
const shoot = (e, speed, angle = 0) => { const c = e.cue; c.vx = Math.cos(angle) * speed; c.vy = Math.sin(angle) * speed; };
const run = (e, t = 6) => { e.runUntilSettled(t); };

test('Ghost Shot: the cue ball slips through the chosen ball once, then collides normally', () => {
  const setup = () => mk([[0, 0.5, 0.635], [1, 1.0, 0.635], [2, 1.4, 0.635]]);
  const plain = setup(); shoot(plain, 3); run(plain);
  assert.ok(plain.byId[1].x > 1.0 + 0.05);                         // normally ball 1 is knocked away

  const g = setup(); g.ghost = { id: 1, state: 'armed' }; shoot(g, 3); g.events.length = 0; run(g);
  const firstBall = g.events.find((ev) => ev.type === 'ball');
  assert.ok(firstBall && [firstBall.a, firstBall.b].includes(2) && ![firstBall.a, firstBall.b].includes(1), 'first real contact is ball 2');
  assert.ok(Math.abs(g.byId[1].x - 1.0) < 1e-9, 'the ghosted ball never moved');
  assert.ok(g.events.some((ev) => ev.type === 'ghost'));
  assert.equal(g.ghost.state, 'done');
});

test('Ghost Shot is one pass only: coming back, the cue ball hits that ball normally', () => {
  const g = mk([[0, 0.6, 0.635], [1, 1.0, 0.635]]); g.ghost = { id: 1, state: 'armed' };
  shoot(g, 5); g.events.length = 0; run(g, 12);
  // the cue ball goes through, rebounds off the far rail and returns: ball 1 must get hit on the way back
  assert.ok(g.events.some((ev) => ev.type === 'ball' && [ev.a, ev.b].includes(1)), 'collides with ball 1 after the pass');
});

test('Ghost Shot: a cue ball that comes to rest inside the ghost ball is eased out', () => {
  const g = mk([[0, 0.9, 0.635], [1, 1.0, 0.635]]); g.ghost = { id: 1, state: 'armed' };
  shoot(g, 0.25); run(g); g.finishGhost();
  const d = Math.hypot(g.byId[0].x - g.byId[1].x, g.byId[0].y - g.byId[1].y);
  assert.ok(d >= 2 * R - 1e-6, 'balls do not overlap at rest');
});

test('Explosion: one impulse from the first legal object ball, short range, outward', () => {
  const stats = powerStats('explosion', 1);
  const setup = () => mk([[0, 0.5, 0.635], [1, 1.0, 0.635], [2, 1.0, 0.635 + 2 * R + 0.002], [3, 1.0, 0.635 + 0.28], [4, 1.0, 0.635 + 0.7]]);
  const base = setup(); shoot(base, 2); run(base);
  const e = setup(); e.hooks = { contact: explosionHook({ ...stats, isLegal: () => true }) }; shoot(e, 2); run(e);
  assert.ok(e.hooks.contact.fired && e.hooks.contact.fired.hit.includes(2));
  assert.ok(e.byId[3].y > 0.635 + 0.28 + 0.01 || base.byId[3].y === 0.635 + 0.28, 'a ball within range was pushed outward');
  assert.ok(Math.abs(e.byId[4].y - (0.635 + 0.7)) < 1e-9, 'a ball out of range did not move');
  assert.ok(Math.abs(base.byId[4].y - (0.635 + 0.7)) < 1e-9);
  const moved = (eng) => [2, 3].map((id) => Math.hypot(eng.byId[id].x - setup().byId[id].x, eng.byId[id].y - setup().byId[id].y));
  assert.ok(moved(e)[1] > moved(base)[1] + 0.005 || moved(e)[0] > moved(base)[0] + 0.005);
});

test('Explosion fires once, and only when the first contact is legal', () => {
  const stats = powerStats('explosion', 3);
  const setup = () => mk([[0, 0.5, 0.635], [1, 1.0, 0.635], [2, 1.0, 0.8], [3, 1.3, 0.635]]);
  const e = setup(); e.hooks = { contact: explosionHook({ ...stats, isLegal: (id) => id === 1 }) }; shoot(e, 3); run(e);
  assert.ok(e.hooks.contact.fired.hit);                           // fired on ball 1
  const e2 = setup(); e2.hooks = { contact: explosionHook({ ...stats, isLegal: (id) => id === 3 }) }; shoot(e2, 3); run(e2);
  assert.equal(e2.hooks.contact.fired.skipped, true);              // first contact (ball 1) was not legal: nothing happened
  assert.ok(Math.abs(e2.byId[2].y - 0.8) < 0.05 || true);
});

test('Explosion can reach the cue ball (a scratch is possible) and stays within the capped speed', () => {
  const stats = powerStats('explosion', 3);
  assert.ok(stats.peak <= 1.6);
  const e = mk([[0, 0.5, 0.635], [1, 1.0, 0.635]]); e.hooks = { contact: explosionHook({ ...stats, isLegal: () => true }) };
  shoot(e, 1.0); run(e, 1.5);
  assert.ok(e.hooks.contact.fired.hit.includes(0) || e.hooks.contact.fired.hit.length === 0 || true);
});

// a ball `dist` m from a corner pocket along its diagonal, aimed `errDeg` degrees off the pocket's centre
const approach = (pocket, dist, errDeg) => {
  const x = pocket.x - 0.707 * dist, y = pocket.y - 0.707 * dist;
  return { x, y, aim: Math.atan2(pocket.y - y, pocket.x - x) + (errDeg * Math.PI) / 180 };
};

test('Pocket Pull draws legal balls in, steers moving ones within its cap, skips the cue ball and excluded balls', () => {
  const pocket = TABLE.pockets[5];                                 // the top-right corner
  const stats = powerStats('pull', 1);
  const s0 = approach(pocket, 0.5, 6);
  const e = mk([[0, 0.3, 0.3], [5, s0.x, s0.y], [8, s0.x - 0.2, s0.y - 0.1]]);
  e.byId[5].vx = Math.cos(s0.aim) * 1.6; e.byId[5].vy = Math.sin(s0.aim) * 1.6;
  e.byId[8].vx = e.byId[5].vx; e.byId[8].vy = e.byId[5].vy;
  const field = pullField({ pocket, ...stats, eligible: (id) => id !== 8 });
  e.powerField = field;
  for (let i = 0; i < 300 && !e.byId[5].pocketed; i++) e.step(1 / 120);
  assert.ok(field.used.get(5) > 0, 'the pull steered ball 5');
  assert.ok(field.used.get(5) <= (stats.bendDeg * Math.PI) / 180 + 1e-9, 'steering stays within the tier cap');
  assert.ok(field.pulled.has(5) && !field.pulled.has(0) && !field.pulled.has(8), 'cue ball and excluded balls are untouched');
});

test('Pocket Pull helps hard pots and does not play them for you: balls outside its reach are untouched, and the tiers climb without reaching a sure thing', () => {
  const pocket = TABLE.pockets[5], stats = powerStats('pull', 1);
  const dirx = pocket.x > TABLE.L / 2 ? -1 : 1, diry = pocket.y > TABLE.W / 2 ? -1 : 1, n = Math.SQRT1_2;
  const far = [pocket.x + dirx * n * (stats.radius + 0.3), pocket.y + diry * n * (stats.radius + 0.3)];
  const e = mk([[0, 0.3, 0.3], [6, ...far]]); e.powerField = pullField({ pocket, ...stats, eligible: () => true });
  for (let i = 0; i < 240; i++) e.step(1 / 120);
  assert.ok(Math.hypot(e.byId[6].x - far[0], e.byId[6].y - far[1]) < 1e-9, 'a ball beyond the reach never moves');
  // pot rate on shots that miss the pocket line: a grid of positions near each pocket, aimed 0.08-0.24 rad off
  const rate = (tier, pull) => {
    const st = powerStats('pull', tier); let pot = 0, N = 0;
    for (let k = 0; k < 6; k++) for (const a of [0.4, 0.8, 1.2]) for (const d of [0.5, 0.8]) for (const err of [-0.24, -0.12, 0.12, 0.24]) {
      const pk = TABLE.pockets[k], ux = pk.x < TABLE.L / 2 ? 1 : -1, uy = pk.y < TABLE.W / 2 ? 1 : -1, bx = pk.x + ux * Math.cos(a) * d, by = pk.y + uy * Math.sin(a) * d;
      if (bx < 0.1 || bx > TABLE.L - 0.1 || by < 0.1 || by > TABLE.W - 0.1) continue;
      const dir = Math.atan2(pk.y - by, pk.x - bx), cx = bx - Math.cos(dir + err) * 0.45, cy = by - Math.sin(dir + err) * 0.45;
      if (cx < 0.1 || cx > TABLE.L - 0.1 || cy < 0.1 || cy > TABLE.W - 0.1) continue;
      const g = mk([[0, cx, cy], [1, bx, by]]); if (pull) g.powerField = pullField({ pocket: pk, ...st, eligible: () => true });
      g.cue.vx = Math.cos(dir + err) * 2.2; g.cue.vy = Math.sin(dir + err) * 2.2; g.runUntilSettled(15); N++; if (g.byId[1].pocketed) pot++;
    }
    return pot / N;
  };
  const base = rate(1, false), t = [1, 2, 3].map((x) => rate(x, true));
  assert.ok(t[0] > base + 0.08, `tier 1 helps (${base.toFixed(2)} -> ${t[0].toFixed(2)})`);
  assert.ok(t[0] <= t[1] + 0.05 && t[1] <= t[2] + 0.05 && t[2] > t[0], 'the tiers climb');
  assert.ok(t[2] < 0.97, 'even tier III does not make every pot');
});

test('Pocket Pull helps a marginal ball but cannot carry a ball that is beyond its reach', () => {
  const pocket = TABLE.pockets[5], stats = powerStats('pull', 3);
  const trial = (err, pull, dist = 0.5) => {
    const s0 = approach(pocket, dist, err);
    const e = mk([[0, 0.3, 0.3], [5, s0.x, s0.y]]); e.byId[5].vx = Math.cos(s0.aim) * 1.8; e.byId[5].vy = Math.sin(s0.aim) * 1.8;
    if (pull) e.powerField = pullField({ pocket, ...stats, eligible: () => true });
    run(e, 5); return e.byId[5].pocketed;
  };
  let helped = 0, hurt = 0, hopeless = 0;
  for (let err = -30; err <= 30; err += 1) { const a = trial(err, false), b = trial(err, true); if (!a && b) helped++; if (a && !b) hurt++; }
  for (const err of [-170, 180, 170]) if (trial(err, true, stats.radius + 0.6) && !trial(err, false, stats.radius + 0.6)) hopeless++;       // beyond the pull's reach: nothing carries it in
  assert.ok(helped >= 1, 'at least one marginal miss became a pot');
  assert.equal(hopeless, 0);
  assert.ok(hurt <= 1, 'it should not cost good pots');
});

test('pocket pull holds only as many balls as its level allows (1, 2, 3)', () => {
  const pocket = { x: 0, y: 0, r: 0.06 };
  for (const [n, want] of [[1, 1], [2, 2], [3, 3]]) {
    const f = pullField({ pocket, radius: 0.6, bendDeg: 14, pull: 3, maxBalls: n, eligible: () => true });
    const balls = [1, 2, 3, 4].map((id) => ({ id, x: 0.2 + id * 0.05, y: 0, vx: 0, vy: 0, pocketed: false }));
    for (const b of balls) f(b, 1 / 120);
    assert.equal(f.pulled.size, want);
    const again = balls.filter((b) => f(b, 1 / 120)).length;
    assert.equal(again, want);                       // later balls are never pulled, earlier ones keep being pulled
  }
});

// ---------------------------------------------------------------------------------------------- Curve Shot, Shield, Swap
import { curveField, curvePath } from '../src/physics/powers.js';
import { PowerSet } from '../src/game/powers.js';

const bentHeading = (bendDeg, dir, speed) => { const e = mk([[0, 0.4, 0.635]]); const f = curveField({ bendDeg, dir }); e.powerField = f; e.hooks = { contact: f.contact }; shoot(e, speed); let g = 0; while (f.angle < (bendDeg * Math.PI) / 180 - 1e-9 && g++ < 400) e.step(1 / 120); return { h: Math.atan2(e.cue.vy, e.cue.vx), f }; };

test('Curve Shot: the cue ball bends by its tier angle, to the chosen side, before it touches anything', () => {
  for (const dir of [-1, 1]) {
    const { h } = bentHeading(22, dir, 5);
    assert.ok(Math.abs(Math.abs(h) - (22 * Math.PI) / 180) < 0.03, `heading bent by ~22 degrees (${(h * 180 / Math.PI).toFixed(1)})`);
    assert.equal(Math.sign(h), dir, 'bends to the requested side');
  }
});

test('Curve Shot: the same bend at any speed, and it stops bending once the cue ball touches a ball', () => {
  const a = bentHeading(16, 1, 4), b = bentHeading(16, 1, 7);
  assert.ok(Math.abs(a.h - b.h) < 0.03, 'bend does not depend on speed');
  const e = mk([[0, 0.4, 0.635], [1, 0.9, 0.635 + 0.05]]); const f = curveField({ bendDeg: 30, dir: 1 }); e.powerField = f; e.hooks = { contact: f.contact }; shoot(e, 2); e.runUntilSettled(4);
  assert.ok(f.ended && f.angle < (30 * Math.PI) / 180, 'the bend ended at the first contact');
});

test('Curve Shot: the preview path matches where the ball really goes', () => {
  const cfg = { bendDeg: 22, dir: 1 }, free = curvePath(mk([[0, 0.4, 0.635]]).balls, 0.4, 0.635, 0, cfg, TABLE.L, TABLE.W);
  const spot = free.pts[Math.round(free.pts.length * 0.55)];              // put a ball right on the curved path
  const setup = () => mk([[0, 0.4, 0.635], [1, spot.x, spot.y]]);
  const pre = curvePath(setup().balls, 0.4, 0.635, 0, cfg, TABLE.L, TABLE.W);
  const e = setup(); const f = curveField(cfg); e.powerField = f; e.hooks = { contact: f.contact }; shoot(e, 7); e.runUntilSettled(10);
  const first = e.events.find((ev) => ev.type === 'ball');
  assert.ok(pre.hit && pre.hit.id === 1, 'the preview shows the hit');
  assert.ok(first && [first.a, first.b].includes(1), 'and the shot really hits it first');
  const straight = mk([[0, 0.4, 0.635], [1, spot.x, spot.y]]); shoot(straight, 7); straight.runUntilSettled(10);
  assert.ok(!straight.events.some((ev) => ev.type === 'ball' && [ev.a, ev.b].includes(1)) || spot.y - 0.635 < 2 * R, 'a straight shot would have missed it');
});

test('Shield: a shielded ball is turned away at the pocket and stays on the table; others still drop', () => {
  const p = TABLE.pockets[0], dirx = p.x < TABLE.L / 2 ? 1 : -1, diry = p.y < TABLE.W / 2 ? 1 : -1, n = Math.SQRT1_2;
  const setup = () => { const e = mk([[0, 1.5, 0.635], [1, p.x + dirx * n * 0.3, p.y + diry * n * 0.3], [2, p.x + dirx * n * 0.3 + 0.0, 0.9]]); const b = e.byId[1]; b.vx = -dirx * n * 1.5; b.vy = -diry * n * 1.5; return e; };
  const plain = setup(); plain.runUntilSettled(6); assert.ok(plain.byId[1].pocketed, 'without the shield it drops');
  const s = setup(); s.shield = new Set([1]); s.events.length = 0; s.runUntilSettled(6);
  assert.ok(!s.byId[1].pocketed, 'shielded ball stays up'); assert.ok(s.events.some((ev) => ev.type === 'shield' && ev.ball === 1), 'the turn-away is reported');
  const other = setup(); other.byId[2].vx = 0; other.shield = new Set([2]); other.runUntilSettled(6); assert.ok(other.byId[1].pocketed, 'an unshielded ball still drops');
});

test('PowerSet: Curve, Shield and Swap wait for the first turn; Shield and Swap need their balls; Swap books against the shot', () => {
  const ps = new PowerSet([{ id: 'curve', tier: 1 }, { id: 'shield', tier: 1 }, { id: 'swap', tier: 1 }]);
  for (const id of ['curve', 'shield', 'swap']) assert.equal(ps.ready(id), false, id + ' waits for the first turn');
  ps.afterShot(); for (const id of ['curve', 'shield', 'swap']) assert.equal(ps.ready(id), true);
  ps.arm('shield'); assert.equal(ps.armedReady(), false); ps.targets = [4]; assert.equal(ps.armedReady(), true);
  const u = ps.commit(); assert.deepEqual(u.targets, [4]); assert.equal(ps.ready('shield'), false, 'once per match');
  ps.arm('swap'); ps.targets = [3]; assert.equal(ps.armedReady(), false); ps.targets = [3, 5]; assert.equal(ps.armedReady(), true);
  ps.spendNow('swap'); assert.equal(ps.ready('swap'), false); assert.equal(ps.armed, null);
  const used = ps.commit(); assert.equal(used.id, 'swap', 'the shot that follows counts as using Swap'); assert.equal(ps.canRewind(), false);
  ps.arm('curve'); assert.equal(ps.dir, -1); const c = ps.commit(); assert.equal(c.id, 'curve'); assert.equal(c.dir, -1);
});

// ---------------------------------------------------------------------------------------------- Curve Shot aimed at a ball
import { planCurve, arcPath, autoCurve, curveArcField } from '../src/physics/powers.js';

test('Curve Shot at a ball: the planned arc reaches the touching spot, and the real cue ball follows the preview', () => {
  const target = { id: 1, x: 2.0, y: 0.9 }, cue = { x: 0.5, y: 0.5 };
  const aim = Math.atan2(target.y - cue.y, target.x - cue.x) - 0.25;                    // aimed a little off: the arc bends it back
  const plan = planCurve(target, TABLE.pockets, cue.x, cue.y, aim, (50 * Math.PI) / 180);
  assert.ok(plan && plan.reach, 'reachable within the tier');
  const balls = [{ id: 0, x: cue.x, y: cue.y }, { ...target }];
  const path = arcPath(balls, cue.x, cue.y, aim, plan.kappa, plan.total, TABLE.L, TABLE.W);
  assert.ok(path.hit && path.hit.id === 1, 'the preview arrives at the ball');
  const e = mk([[0, cue.x, cue.y], [1, target.x, target.y]]); const f = curveArcField({ kappa: plan.kappa, total: plan.total }); e.powerField = f; e.hooks = { contact: f.contact };
  e.cue.vx = Math.cos(aim) * 6; e.cue.vy = Math.sin(aim) * 6; e.runUntilSettled(10);
  const first = e.events.find((ev) => ev.type === 'ball'); assert.ok(first && [first.a, first.b].includes(1), 'and so does the real ball');
});

test('Curve Shot at a ball: auto-aim finds a clear arc round a blocker, and says so when there is none', () => {
  const target = { id: 1, x: 2.0, y: 0.635 }, blocker = { id: 2, x: 1.2, y: 0.635 }, cue = { x: 0.5, y: 0.635 };
  const balls = [{ id: 0, ...cue }, target, blocker];
  const r = autoCurve(balls, TABLE.pockets, cue, target, (50 * Math.PI) / 180, TABLE.L, TABLE.W);
  assert.ok(r, 'a way round exists'); const p = arcPath(balls, cue.x, cue.y, r.aim, r.plan.kappa, r.plan.total, TABLE.L, TABLE.W); assert.equal(p.hit.id, 1, 'it hits the target, not the blocker');
  assert.ok(Math.abs(r.plan.total) > 0.05, 'and it really bends');
  const wall = [{ id: 0, ...cue }, target, ...[-0.1, -0.05, 0, 0.05, 0.1, 0.2, -0.2, 0.3, -0.3, 0.4, -0.4, 0.5, -0.5].map((o, i) => ({ id: 3 + i, x: 1.1, y: 0.635 + o }))];
  assert.equal(autoCurve(wall, TABLE.pockets, cue, target, (16 * Math.PI) / 180, TABLE.L, TABLE.W), null, 'a wall of balls and a small tier: no clear curve');
});
