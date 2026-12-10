import test from 'node:test';
import assert from 'node:assert/strict';
import { NineBall } from '../src/rules/nineBall.js';
import { Practice } from '../src/rules/practice.js';
import { FOUL } from '../src/rules/eightBall.js';
import { rackPositions9 } from '../src/rules/rack.js';
import { R } from '../src/physics/constants.js';
import { TABLE } from '../src/physics/table.js';

let T = 0;
const hit = (a, b) => ({ type: 'ball', a, b, speed: 1, t: (T += 0.01) });
const rail = (ball) => ({ type: 'rail', ball, speed: 1, t: (T += 0.01) });
const pocket = (ball, pocket = 0) => ({ type: 'pocket', ball, pocket, speed: 1, t: (T += 0.01), how: 'mouth' });
const play = () => { const g = new NineBall({ breaker: 1 }); g.phase = 'play'; g.ballInHand = null; return g; };

test('9-ball rack is a diamond: the 1 on the foot spot, the 9 in the centre, nine balls, none overlapping', () => {
  const p = rackPositions9(TABLE, () => 0.4);
  assert.equal(p.length, 9);
  const ids = p.map((b) => b.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(p[0].id, 1);
  assert.ok(Math.abs(p[0].x - TABLE.footSpot.x) < 1e-3);
  assert.equal(p[4].id, 9);
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) assert.ok(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y) >= 2 * R - 1e-4);
});

test('the lowest ball must be hit first', () => {
  const g = play();
  assert.deepEqual(g.targets(), [1]);
  let r = g.resolveShot({ events: [hit(0, 3), rail(3)] });
  assert.ok(r.fouls.includes(FOUL.WRONG_BALL));
  assert.equal(g.current, 2);
  assert.deepEqual(g.ballInHand, { kitchen: false });
});

test('pocketing any ball on a legal shot keeps the turn; the target moves up as balls fall', () => {
  const g = play();
  const r = g.resolveShot({ events: [hit(0, 1), pocket(5, 2), rail(1)] });
  assert.equal(r.foul, false); assert.equal(r.continues, true); assert.equal(g.current, 1);
  assert.deepEqual(g.targets(), [1]);
  g.resolveShot({ events: [hit(0, 1), pocket(1, 2)] });
  assert.deepEqual(g.targets(), [2]);
});

test('the 9 on a legal shot wins, including as a combination', () => {
  const g = play();
  for (const id of [2, 3, 4, 5, 6, 7, 8]) g.onTable.delete(id);
  g.onTable.add(1);
  const r = g.resolveShot({ events: [hit(0, 1), pocket(9, 4)] });
  assert.equal(r.gameOver.winner, 1);
  assert.equal(r.gameOver.pocket, 4);
  assert.equal(g.phase, 'over');
});

test('the 9 pocketed on a foul is spotted, and the opponent gets ball in hand', () => {
  const g = play();
  const r = g.resolveShot({ events: [hit(0, 4), pocket(9, 1), rail(4)] });
  assert.equal(r.gameOver, null);
  assert.deepEqual(r.respot, [9]);
  assert.ok(g.onTable.has(9));
  assert.equal(g.current, 2);
});

test('break: pocket a ball or drive four to the rails, else it is a foul; scratching gives the kitchen', () => {
  let g = new NineBall({ breaker: 1 });
  assert.equal(g.resolveShot({ events: [hit(0, 1), rail(2), rail(3), rail(4), rail(5)] }).foul, false);
  g = new NineBall({ breaker: 1 });
  { const r = g.resolveShot({ events: [hit(0, 1), rail(2)] }); assert.ok(r.fouls.includes(FOUL.ILLEGAL_BREAK)); assert.equal(r.choice.kind, 'illegalBreak'); assert.equal(r.ballInHand, null); assert.equal(r.nextPlayer, 2); }
  g = new NineBall({ breaker: 1 });
  g.resolveShot({ events: [hit(0, 1), pocket(0, 1), pocket(6, 2), rail(2)] });
  assert.deepEqual(g.ballInHand, { kitchen: true });
});

test('practice: no turns, no fouls; a scratch returns the cue ball; pocketed balls stay down', () => {
  const p = new Practice();
  let r = p.resolveShot({ events: [pocket(3, 1)] });
  assert.equal(r.foul, false); assert.equal(r.nextPlayer, 1); assert.ok(!p.onTable.has(3));
  r = p.resolveShot({ events: [pocket(0, 2)] });
  assert.deepEqual(p.ballInHand, { kitchen: false });
  assert.equal(r.foul, false);
});

test('9-ball: push out on the second shot (no wrong-ball or rail foul), then the incoming player chooses who shoots', () => {
  const g = new NineBall({ breaker: 1 });
  g.resolveShot({ events: [hit(0, 1), pocket(5, 2), rail(2), rail(3), rail(4), rail(5)] });
  assert.equal(g.current, 1); assert.equal(g.pushOutAvailable(), true, 'the breaker kept the table and may push out');
  const r = g.resolveShot({ events: [hit(0, 6)], pushOut: true });           // wrong ball, no rail: fine on a push out
  assert.equal(r.foul, false); assert.deepEqual(r.choice, { kind: 'pushOut', chooser: 2, shooter: 1 }); assert.equal(r.nextPlayer, 2);
  assert.equal(g.pushOutAvailable(), false, 'only once');
  g.passBack(); assert.equal(g.current, 1, 'handed back');
});

test('9-ball: the 9 on a push out is spotted, not a win', () => {
  const g = new NineBall({ breaker: 1 });
  g.resolveShot({ events: [hit(0, 1), pocket(5, 2), rail(2), rail(3), rail(4), rail(5)] });
  const r = g.resolveShot({ events: [hit(0, 2), pocket(9, 3), rail(9)], pushOut: true });
  assert.equal(r.gameOver, null); assert.deepEqual(r.respot, [9]); assert.equal(g.onTable.has(9), true);
});

test('9-ball: no push out after a foul on the break or later in the rack', () => {
  let g = new NineBall({ breaker: 1 });
  g.resolveShot({ events: [hit(0, 1), pocket(0, 1), rail(2)] });          // a scratch on the break
  assert.equal(g.pushOutAvailable(), false);
  g = new NineBall({ breaker: 1 });
  g.resolveShot({ events: [hit(0, 1), pocket(5, 2), rail(2), rail(3), rail(4), rail(5)] });
  g.resolveShot({ events: [hit(0, 2), pocket(3, 1)] });                  // a normal second shot
  assert.equal(g.pushOutAvailable(), false);
});

test('9-ball: three consecutive fouls by one player lose the rack (with a warning at two)', () => {
  const g = new NineBall({ breaker: 1 }); g.phase = 'play'; g.ballInHand = null;
  let r = g.resolveShot({ events: [hit(0, 5), rail(5)] });                // P1 foul 1 (wrong ball)
  assert.equal(g.current, 2);
  r = g.resolveShot({ events: [hit(0, 1), pocket(1, 3)] });               // P2 legal pot, keeps the table
  r = g.resolveShot({ events: [hit(0, 2)] });                              // P2 misses without a rail: foul
  r = g.resolveShot({ events: [hit(0, 6), rail(6)] });                     // P1 foul 2 (the counts are per player)
  assert.ok(r.messages.some((m) => /WARNING/.test(m)));
  r = g.resolveShot({ events: [hit(0, 2), rail(2)] });                     // P2 legal, a ball not pocketed -> P1 next
  r = g.resolveShot({ events: [hit(0, 7), rail(7)] });                     // P1 foul 3
  assert.deepEqual(r.gameOver && { winner: r.gameOver.winner, reason: r.gameOver.reason }, { winner: 2, reason: 'Three consecutive fouls' });
});
