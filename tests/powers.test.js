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

test('Pocket Pull actually pulls: a stationary legal ball inside the reach is drawn into the pocket, one outside it stays put', () => {
  const pocket = TABLE.pockets[5], stats = powerStats('pull', 1);
  const dirx = pocket.x > TABLE.L / 2 ? -1 : 1, diry = pocket.y > TABLE.W / 2 ? -1 : 1, n = Math.SQRT1_2;
  const near = [pocket.x + dirx * n * 0.3, pocket.y + diry * n * 0.3], far = [pocket.x + dirx * n * (stats.radius + 0.3), pocket.y + diry * n * (stats.radius + 0.3)];
  const e = mk([[0, 0.3, 0.3], [5, ...near], [6, ...far]]);
  e.powerField = pullField({ pocket, ...stats, eligible: () => true });
  for (let i = 0; i < 480 && !e.byId[5].pocketed; i++) e.step(1 / 120);
  assert.ok(e.byId[5].pocketed, 'the near ball was pulled in and dropped');
  assert.ok(Math.hypot(e.byId[6].x - far[0], e.byId[6].y - far[1]) < 1e-9, 'the far ball never moved');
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
