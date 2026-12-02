import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, powerToSpeed } from '../src/physics/engine.js';
import { TABLE } from '../src/physics/table.js';
import { CHALLENGES } from '../src/progress/dailyChallenges.js';
import { DailyStore, challengeFor, evaluateChallenge, ATTEMPTS, BASE_XP, secondsToReset } from '../src/progress/daily.js';

const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; };

const solves = (def, angle, power) => {
  const e = new Engine(TABLE, { trackOrientation: false });
  e.addBall(0, def.cue[0], def.cue[1]); for (const [id, x, y] of def.balls) e.addBall(id, x, y);
  const sp = powerToSpeed(power); e.cue.vx = Math.cos(angle) * sp; e.cue.vy = Math.sin(angle) * sp;
  e.events.length = 0; e.runUntilSettled(10);
  return evaluateChallenge(def, e.events).ok;
};

test('every Daily Challenge is solvable by a person, not just by a perfect shot', () => {
  assert.ok(CHALLENGES.length >= 8);
  for (const def of CHALLENGES) {
    const { angle, power } = def.solution, half = (def.window / 2) * 0.85 * (Math.PI / 180);
    assert.ok(def.window >= 1.0, `${def.name}: angle window ${def.window} degrees`);
    assert.ok(solves(def, angle, power), `${def.name} solution works`);
    assert.ok(solves(def, angle - half, power) && solves(def, angle + half, power), `${def.name} works across most of its angle window`);
    assert.ok(solves(def, angle, Math.max(0.15, power - 0.1)) && solves(def, angle, Math.min(1, power + 0.1)), `${def.name} tolerates power +-0.1`);
  }
});

test('a shot that does nothing does not solve a challenge', () => {
  for (const def of CHALLENGES) assert.equal(evaluateChallenge(def, []).ok, false);
});

test('the same challenge for everyone on a given day, and it turns over each day', () => {
  assert.equal(challengeFor('2025-12-02').name, challengeFor('2025-12-02').name);
  assert.notEqual(challengeFor('2025-12-02').name, challengeFor('2025-12-03').name);
});

test('attempts, wins, streaks and the streak bonus', () => {
  const s = new DailyStore(mem());
  assert.equal(s.attemptsLeft('2025-12-01'), ATTEMPTS);
  s.useAttempt('2025-12-01'); assert.equal(s.attemptsLeft('2025-12-01'), ATTEMPTS - 1);
  const w1 = s.win('2025-12-01'); assert.equal(w1.streak, 1);
  assert.equal(w1.total, w1.base + w1.bonus); assert.equal(w1.bonus, Math.round(w1.base * 0.05));
  assert.equal(s.win('2025-12-01').total, 0, 'a day pays once');
  const w2 = s.win('2025-12-02'); assert.equal(w2.streak, 2);
  assert.equal(s.streak('2025-12-02'), 2); assert.equal(s.streak('2025-12-03'), 2, 'still alive the day after');
  assert.equal(s.streak('2025-12-04'), 0, 'a missed day ends it');
  const w3 = s.win('2025-12-05'); assert.equal(w3.streak, 1, 'starts again');
  assert.equal(s.data.best, 2);
});

test('running out of attempts pays a little and records the day', () => {
  const s = new DailyStore(mem());
  for (let i = 0; i < ATTEMPTS; i++) s.useAttempt('2025-12-10');
  assert.equal(s.attemptsLeft('2025-12-10'), 0);
  assert.equal(s.lose('2025-12-10').total, 10);
  assert.equal(s.day('2025-12-10').result, 'lost');
  assert.equal(s.isFresh('2025-12-10'), false);
});

test('progress is saved and the week strip marks the days', () => {
  const m = mem(); const a = new DailyStore(m); a.win('2025-12-02');
  const b = new DailyStore(m); assert.equal(b.isDone('2025-12-02'), true);
  const wk = b.week('2025-12-03'); assert.equal(wk.length, 7); assert.equal(wk[0].label, 'MON');
  assert.ok(wk.find((d) => d.key === '2025-12-02').won); assert.ok(wk.find((d) => d.key === '2025-12-03').today);
  assert.ok(secondsToReset(new Date(2025, 11, 2, 23, 59, 0)) <= 60);
  assert.ok(BASE_XP[1] < BASE_XP[3]);
});
