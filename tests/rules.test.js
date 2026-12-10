import test from 'node:test';
import assert from 'node:assert/strict';
import { EightBall, FOUL, summariseShot, validPlacement, respotPosition } from '../src/rules/eightBall.js';
import { Engine } from '../src/physics/engine.js';
import { TABLE } from '../src/physics/table.js';
import { R } from '../src/physics/constants.js';

let T = 0;
const hit = (a, b) => ({ type: 'ball', a, b, speed: 1, t: (T += 0.01) });
const rail = (ball) => ({ type: 'rail', ball, speed: 1, t: (T += 0.01) });
const pocket = (ball, pocket = 0) => ({ type: 'pocket', ball, pocket, speed: 1, t: (T += 0.01), how: 'mouth' });

/** A game already past the break with groups assigned: P1 solids, P2 stripes. */
function midGame() {
  const g = new EightBall({ breaker: 1 });
  g.phase = 'groups';
  g.groups = { 1: 'solids', 2: 'stripes' };
  g.ballInHand = null;
  return g;
}

test('summariseShot finds first contact, pockets and rails after contact', () => {
  T = 0;
  const s = summariseShot([rail(0), hit(0, 3), rail(3), pocket(3, 2)]);
  assert.equal(s.firstContact, 3);
  assert.equal(s.railAfterContact, true);
  assert.deepEqual(s.pocketed.map((p) => p.id), [3]);
  // a rail before contact does not count as "rail after contact"
  const s2 = summariseShot([rail(0), hit(0, 3)]);
  assert.equal(s2.railAfterContact, false);
});

test('legal break: pocket a ball, keep the table open, keep shooting', () => {
  const g = new EightBall({ breaker: 1 });
  const r = g.resolveShot({ events: [hit(0, 1), pocket(5, 1), rail(2)] });
  assert.equal(r.foul, false);
  assert.equal(r.continues, true);
  assert.equal(g.current, 1);
  assert.equal(g.phase, 'open');
  assert.equal(g.groups[1], null, 'no groups on the break');
});

test('legal break by driving four balls to the rails', () => {
  const g = new EightBall({ breaker: 2 });
  const r = g.resolveShot({ events: [hit(0, 1), rail(2), rail(3), rail(4), rail(5)] });
  assert.equal(r.foul, false);
  assert.equal(r.continues, false, 'nothing pocketed: turn passes');
  assert.equal(g.current, 1);
});

test('illegal break: fewer than four rails and nothing pocketed is a foul', () => {
  const g = new EightBall({ breaker: 1 });
  const r = g.resolveShot({ events: [hit(0, 1), rail(2), rail(3)] });
  assert.ok(r.fouls.includes(FOUL.ILLEGAL_BREAK));
  assert.deepEqual(r.choice, { kind: 'illegalBreak', chooser: 2, breaker: 1 }, 'BCA: the incoming player chooses to accept the table or have it re-racked');
  assert.equal(r.nextPlayer, 2, 'accepting the table means the other player shoots');
  assert.equal(r.ballInHand, null, 'an illegal break is not a free placement');
  assert.equal(g.ballInHand, null);
});

test('the break, rule by rule: a legal break (pocket or four rails) keeps the table open; a scratch gives the kitchen, never a free placement or re-rack', () => {
  // four balls to the rails and nothing pocketed: legal, the table stays open, and the breaker is out of turn
  let g = new EightBall({ breaker: 1 });
  let r = g.resolveShot({ events: [hit(0, 1), rail(2), rail(3), rail(4), rail(5)] });
  assert.equal(r.foul, false); assert.equal(r.reRack, false); assert.equal(g.phase, 'open'); assert.equal(r.nextPlayer, 2); assert.equal(g.groups[1], null);
  // a ball pocketed on the break: the breaker shoots again, and the table is still open (no group yet)
  g = new EightBall({ breaker: 1 });
  r = g.resolveShot({ events: [hit(0, 1), pocket(5, 2), rail(2)] });
  assert.equal(r.foul, false); assert.equal(r.continues, true); assert.equal(g.groups[1], null); assert.equal(g.phase, 'open');
  // a scratch on the break (even an otherwise illegal one): the other player has the cue ball in hand behind the head string, no re-rack
  g = new EightBall({ breaker: 1 });
  r = g.resolveShot({ events: [hit(0, 1), rail(2), pocket(0, 3)] });
  assert.ok(r.fouls.includes(FOUL.SCRATCH)); assert.equal(r.reRack, false); assert.deepEqual(r.ballInHand, { kitchen: true }); assert.equal(r.nextPlayer, 2);
  // missing the rack entirely is still just a foul on the break, answered with a re-rack
  g = new EightBall({ breaker: 1 });
  r = g.resolveShot({ events: [rail(0)] });
  assert.ok(r.fouls.includes(FOUL.NO_CONTACT)); assert.equal(r.choice.kind, 'illegalBreak'); assert.equal(r.ballInHand, null);
});

test('a new rack starts clean: nothing carries over from the last one (open table, no groups, no ball in hand except behind the head string)', () => {
  const g = new EightBall({ breaker: 2 });
  assert.equal(g.phase, 'break'); assert.deepEqual(g.groups, { 1: null, 2: null }); assert.deepEqual(g.ballInHand, { kitchen: true }); assert.equal(g.current, 2);
  assert.equal(g.targets(2).length, 15, 'on the break every ball is a legal first contact');
});

test('after a foul that is not on the break the other player has ball in hand anywhere', () => {
  const g = midGame();
  const r = g.resolveShot({ events: [hit(0, 10), rail(10)] });          // solids player hits a stripe first
  assert.ok(r.fouls.includes(FOUL.WRONG_BALL)); assert.deepEqual(r.ballInHand, { kitchen: false }); assert.equal(r.reRack, false); assert.equal(r.nextPlayer, 2);
});

test('scratch on the break: ball in hand behind the head string', () => {
  const g = new EightBall({ breaker: 1 });
  const r = g.resolveShot({ events: [hit(0, 1), pocket(7, 1), pocket(0, 2), rail(2)] });
  assert.ok(r.fouls.includes(FOUL.SCRATCH));
  assert.deepEqual(g.ballInHand, { kitchen: true });
  assert.equal(g.current, 2);
});

test('8-ball on the break is spotted and the breaker plays on', () => {
  const g = new EightBall({ breaker: 1 });
  const r = g.resolveShot({ events: [hit(0, 1), pocket(8, 3), rail(2), rail(3), rail(4), rail(5)] });
  assert.equal(r.respot8, true);
  assert.equal(r.gameOver, null);
  assert.equal(g.onTable.has(8), true);
  assert.equal(g.current, 1);
});

test('open table: first legally pocketed ball assigns the groups', () => {
  const g = new EightBall({ breaker: 1 });
  g.phase = 'open';
  g.ballInHand = null;
  const r = g.resolveShot({ events: [hit(0, 11), pocket(11, 2)] });
  assert.equal(g.groups[1], 'stripes');
  assert.equal(g.groups[2], 'solids');
  assert.equal(g.phase, 'groups');
  assert.equal(r.continues, true);
});

test('open table: a foul does not assign groups', () => {
  const g = new EightBall({ breaker: 1 });
  g.phase = 'open';
  g.ballInHand = null;
  g.resolveShot({ events: [hit(0, 3), pocket(3, 1), pocket(0, 2)] });
  assert.equal(g.groups[1], null);
  assert.equal(g.phase, 'open');
  assert.equal(g.current, 2);
  assert.deepEqual(g.ballInHand, { kitchen: false });
});

test('BCA: hitting the 8 first on an open table is legal but nothing scores and the turn is lost', () => {
  let g = new EightBall({ breaker: 1 });
  g.phase = 'open'; g.ballInHand = null;
  let r = g.resolveShot({ events: [hit(0, 8), rail(8)] });
  assert.equal(r.foul, false, 'not a foul');
  assert.equal(r.continues, false); assert.equal(r.nextPlayer, 2); assert.equal(r.ballInHand, null, 'no ball in hand');
  // a stripe pocketed off the 8 does not assign groups, and stays pocketed
  g = new EightBall({ breaker: 1 }); g.phase = 'open'; g.ballInHand = null;
  r = g.resolveShot({ events: [hit(0, 8), hit(8, 12), pocket(12, 3)] });
  assert.equal(g.groups[1], null); assert.equal(g.phase, 'open'); assert.equal(g.onTable.has(12), false); assert.equal(r.nextPlayer, 2);
});

test('BCA: the 8 on the break can be re-racked or spotted; after a scratch the incoming player chooses', () => {
  let g = new EightBall({ breaker: 1 });
  let r = g.resolveShot({ events: [hit(0, 1), pocket(8, 2), rail(3), rail(4), rail(5), rail(6)] });
  assert.equal(r.respot8, true); assert.deepEqual(r.choice, { kind: 'eightOnBreak', chooser: 1, breaker: 1 }); assert.equal(r.nextPlayer, 1);
  g = new EightBall({ breaker: 1 });
  r = g.resolveShot({ events: [hit(0, 1), pocket(8, 2), pocket(0, 1), rail(3), rail(4), rail(5), rail(6)] });
  assert.equal(r.choice.chooser, 2); assert.deepEqual(r.ballInHand, { kitchen: true });
});

test('wrong ball first (stripes while shooting solids) is a foul with ball in hand', () => {
  const g = midGame();
  const r = g.resolveShot({ events: [hit(0, 12), rail(12)] });
  assert.ok(r.fouls.includes(FOUL.WRONG_BALL));
  assert.equal(g.current, 2);
  assert.deepEqual(g.ballInHand, { kitchen: false });
});

test('no rail after contact and nothing pocketed is a foul', () => {
  const g = midGame();
  const r = g.resolveShot({ events: [hit(0, 3)] });
  assert.ok(r.fouls.includes(FOUL.NO_RAIL));
});

test('missing every ball is a foul', () => {
  const g = midGame();
  const r = g.resolveShot({ events: [rail(0), rail(0)] });
  assert.ok(r.fouls.includes(FOUL.NO_CONTACT));
});

test('pocketing your own ball keeps your turn; pocketing only the opponent\'s ends it (no foul)', () => {
  let g = midGame();
  let r = g.resolveShot({ events: [hit(0, 3), pocket(3, 0)] });
  assert.equal(r.foul, false);
  assert.equal(r.continues, true);
  assert.equal(g.current, 1);

  g = midGame();
  r = g.resolveShot({ events: [hit(0, 3), pocket(12, 0), rail(3)] });
  assert.equal(r.foul, false);
  assert.equal(r.continues, false);
  assert.equal(g.current, 2);
  assert.equal(g.ballInHand, null);
});

test('a plain miss that reaches a rail passes the turn without a foul', () => {
  const g = midGame();
  const r = g.resolveShot({ events: [hit(0, 3), rail(3)] });
  assert.equal(r.foul, false);
  assert.equal(g.current, 2);
});

test('the 8-ball: legal only once your group is cleared, in the called pocket', () => {
  const g = midGame();
  for (const id of [1, 2, 3, 4, 5, 6, 7]) g.onTable.delete(id);
  assert.equal(g.onEight(1), true);
  assert.deepEqual(g.targets(1), [8]);
  assert.equal(g.needsCall(1), true);

  const win = g.resolveShot({ events: [hit(0, 8), pocket(8, 4)], calledPocket: 4 });
  assert.deepEqual(win.gameOver, { winner: 1, loser: 2, reason: 'Sank the 8-ball' });
  assert.equal(g.phase, 'over');
});

test('losing the 8-ball: wrong pocket, early, scratch with it, or wrong ball first', () => {
  const clear = (g) => { for (const id of [1, 2, 3, 4, 5, 6, 7]) g.onTable.delete(id); return g; };

  let g = clear(midGame());
  let r = g.resolveShot({ events: [hit(0, 8), pocket(8, 1)], calledPocket: 4 });
  assert.equal(r.gameOver.winner, 2);
  assert.match(r.gameOver.reason, /wrong pocket/);

  g = midGame(); // group not cleared yet
  r = g.resolveShot({ events: [hit(0, 8), pocket(8, 1)] });
  assert.equal(r.gameOver.winner, 2);
  assert.match(r.gameOver.reason, /early/);

  g = clear(midGame());
  r = g.resolveShot({ events: [hit(0, 8), pocket(8, 4), pocket(0, 1)], calledPocket: 4 });
  assert.equal(r.gameOver.winner, 2, 'scratching while sinking the 8 loses');

  g = clear(midGame());
  r = g.resolveShot({ events: [hit(0, 12), pocket(8, 4), rail(12)], calledPocket: 4 });
  assert.equal(r.gameOver.winner, 2, 'wrong first contact while sinking the 8 loses');
});

test('last ball plus the 8 on the same shot is a loss (the 8 was not yet legal)', () => {
  const g = midGame();
  for (const id of [1, 2, 3, 4, 5, 6]) g.onTable.delete(id);
  const r = g.resolveShot({ events: [hit(0, 7), pocket(7, 1), pocket(8, 2)] });
  assert.equal(r.gameOver.winner, 2);
});

test('targets: own group, then the 8; nothing else is a legal first contact', () => {
  const g = midGame();
  assert.deepEqual(g.targets(1), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(g.targets(2), [9, 10, 11, 12, 13, 14, 15]);
  g.onTable.delete(3);
  assert.ok(!g.targets(1).includes(3));
});

test('placement: head string restriction, overlap and pocket-mouth rules', () => {
  const e = new Engine(TABLE);
  e.addBall(0, 0.5, 0.6);
  e.addBall(1, 1.0, 0.6);
  assert.equal(validPlacement(e, 0.4, 0.4, true), true);
  assert.equal(validPlacement(e, 1.2, 0.4, true), false, 'in front of the head string');
  assert.equal(validPlacement(e, 1.2, 0.4, false), true);
  assert.equal(validPlacement(e, 1.0 + R, 0.6, false), false, 'overlaps a ball');
  assert.equal(validPlacement(e, 0.01, 0.01, false), false, 'out of bounds / in the pocket');
});

test('a spotted 8 goes on the foot spot, or just behind it when that is occupied', () => {
  const e = new Engine(TABLE);
  e.addBall(8, 0, 0);
  e.byId[8].pocketed = true;
  let p = respotPosition(e);
  assert.ok(Math.abs(p.x - TABLE.footSpot.x) < 1e-9);
  e.addBall(3, TABLE.footSpot.x + 0.01, TABLE.footSpot.y);
  p = respotPosition(e);
  assert.ok(p.x > TABLE.footSpot.x + 2 * R - 0.01, 'moved behind the occupied spot');
});

test('last pocket (optional house rule): the 8-ball must go in the pocket the last ball of your group went into', () => {
  const g = midGame(); g.lastPocketRule = true;
  for (const id of [1, 2, 3, 4, 5, 6]) g.onTable.delete(id);
  // the last solid (the 7) drops in pocket 2
  let r = g.resolveShot({ events: [hit(0, 7), pocket(7, 2), rail(0)] });
  assert.equal(r.foul, false);
  assert.equal(g.current, 1, 'still shooting');
  assert.equal(g.lastPocket.solids, 2);
  assert.equal(g.forcedPocket(1), 2, 'the 8 now has a fixed pocket');
  assert.equal(g.forcedPocket(2), null, 'the opponent is not on the 8 yet');
  // the 8 in another pocket loses, even if the player "called" it
  const loss = new EightBall({ breaker: 1 }); Object.assign(loss, { lastPocketRule: true, phase: 'groups', groups: { 1: 'solids', 2: 'stripes' }, ballInHand: null, lastPocket: { solids: 2, stripes: null } });
  for (const id of [1, 2, 3, 4, 5, 6, 7]) loss.onTable.delete(id);
  r = loss.resolveShot({ events: [hit(0, 8), pocket(8, 5)], calledPocket: 5 });
  assert.equal(r.gameOver.winner, 2);
  assert.match(r.gameOver.reason, /wrong pocket/);
  // the same pocket wins
  const win = new EightBall({ breaker: 1 }); Object.assign(win, { lastPocketRule: true, phase: 'groups', groups: { 1: 'solids', 2: 'stripes' }, ballInHand: null, lastPocket: { solids: 2, stripes: null } });
  for (const id of [1, 2, 3, 4, 5, 6, 7]) win.onTable.delete(id);
  r = win.resolveShot({ events: [hit(0, 8), pocket(8, 2)] });
  assert.equal(r.gameOver.winner, 1);
});

test('last pocket: when it is not known any called pocket still works', () => {
  const g = midGame();
  for (const id of [1, 2, 3, 4, 5, 6, 7]) g.onTable.delete(id);
  assert.equal(g.forcedPocket(1), null);
  const win = g.resolveShot({ events: [hit(0, 8), pocket(8, 4)], calledPocket: 4 });
  assert.equal(win.gameOver.winner, 1);
});

test('bar rules: the 8 sunk on the break wins (a scratch with it loses); the national rule spots it', () => {
  let g = new EightBall({ breaker: 1 }); g.breakEightWins = true;
  let r = g.resolveShot({ events: [hit(0, 1), pocket(8, 2), rail(3), rail(4), rail(5), rail(6)] });
  assert.deepEqual(r.gameOver && { winner: r.gameOver.winner, reason: r.gameOver.reason }, { winner: 1, reason: 'Sank the 8-ball on the break' });
  g = new EightBall({ breaker: 1 }); g.breakEightWins = true;
  r = g.resolveShot({ events: [hit(0, 1), pocket(8, 2), pocket(0, 1), rail(3), rail(4), rail(5), rail(6)] });
  assert.equal(r.gameOver.winner, 2); assert.match(r.gameOver.reason, /Scratched/);
  g = new EightBall({ breaker: 1 });                                                   // national rules: no win
  r = g.resolveShot({ events: [hit(0, 1), pocket(8, 2), rail(3), rail(4), rail(5), rail(6)] });
  assert.equal(r.gameOver, null); assert.equal(r.respot8, true);
});
