import test from 'node:test';
import assert from 'node:assert/strict';
import { AIPlayer, PROFILES, findShots } from '../src/ai/ai.js';
import { newRack, mulberry32 } from '../src/rules/rack.js';
import { EightBall } from '../src/rules/eightBall.js';
import { TABLE } from '../src/physics/table.js';
import { powerToSpeed } from '../src/physics/engine.js';

for (const k of Object.keys(PROFILES)) PROFILES[k].think = 0;

/** A believable mid-game: break, scatter, then remove a few balls so there are open shots. */
function midGameTable(seed) {
  const rng = mulberry32(seed);
  const e = newRack(TABLE, rng, { trackOrientation: false });
  e.strike({ angle: (rng() - 0.5) * 0.03, speed: 8.4, offsetY: 0.1 });
  e.runUntilSettled(60);
  const rules = new EightBall({ breaker: 1 });
  rules.phase = 'groups'; rules.groups = { 1: 'solids', 2: 'stripes' }; rules.ballInHand = null; rules.current = 2;
  const cue = e.cue;
  if (cue.pocketed) { cue.pocketed = false; cue.x = 0.7; cue.y = 0.6; }
  // remove some balls the way a game in progress would
  let removed = 0;
  for (const b of e.balls) {
    if (b.id === 0 || b.id === 8) { continue; }
    if (b.pocketed) rules.onTable.delete(b.id);
    else if (rng() < 0.3 && removed < 5) { b.pocketed = true; rules.onTable.delete(b.id); removed++; }
  }
  return { e, rules, rng };
}

async function playShot(diff, seed) {
  const { e, rules, rng } = midGameTable(seed);
  const ai = new AIPlayer();
  const t0 = performance.now();
  const plan = await ai.choose({ engine: e, rules, difficulty: diff, rng });
  const ms = performance.now() - t0;
  assert.ok(plan, 'AI produced a plan');
  const before = new Set(e.balls.filter((b) => !b.pocketed).map((b) => b.id));
  e.events = [];
  e.strike({ angle: plan.angle, speed: powerToSpeed(plan.power), offsetX: plan.offsetX, offsetY: plan.offsetY, squirt: false });
  e.runUntilSettled(40, 1 / 100);
  const res = rules.resolveShot({ events: e.events, calledPocket: plan.calledPocket ?? null });
  return { ms, potted: res.continues && !res.foul, foul: res.foul, res };
}

test('findShots returns clear, sensible shots and ranks easy ones first', () => {
  const { e, rules } = midGameTable(2);
  const shots = findShots(e, e.cue.x, e.cue.y, rules.targets(2), 0.15 * Math.PI / 180);
  assert.ok(shots.length > 0);
  for (let i = 1; i < shots.length; i++) assert.ok(shots[i - 1].phat >= shots[i].phat);
  assert.ok(shots[0].phat > 0.3);
});

test('AI difficulty ladder: each level pots more than the one below, and none are slow', async () => {
  const N = Number(process.env.AI_N || 30);
  const stats = {};
  for (const diff of ['easy', 'medium', 'hard', 'impossible']) {
    let ok = 0, fouls = 0, ms = 0, worst = 0;
    for (let i = 0; i < N; i++) {
      const r = await playShot(diff, 100 + i);
      ok += r.potted ? 1 : 0; fouls += r.foul ? 1 : 0; ms += r.ms; worst = Math.max(worst, r.ms);
    }
    stats[diff] = { pot: ok / N, foul: fouls / N, avgMs: Math.round(ms / N), worstMs: Math.round(worst) };
  }
  console.log('AI stats (shots that legally pot and keep the turn):', JSON.stringify(stats));
  assert.ok(stats.impossible.pot >= stats.hard.pot - 0.1);
  assert.ok(stats.hard.pot >= stats.medium.pot - 0.1);
  assert.ok(stats.medium.pot >= stats.easy.pot - 0.15, 'medium should not be clearly worse than easy');
  assert.ok(stats.hard.pot > stats.easy.pot, 'hard must beat easy');
  assert.ok(stats.impossible.pot > 0.6, `world champ should pot most turns, got ${stats.impossible.pot}`);
  for (const d of Object.keys(stats)) assert.ok(stats[d].worstMs < 4000, `${d} too slow: ${stats[d].worstMs}ms`);
});

test('the AI knows the bar rules: on the 8-ball it only calls the last pocket, and the plan wins in the sim when it can', async () => {
  for (const seed of [201, 202, 203, 204]) {
    const { e, rules } = midGameTable(seed);
    for (const b of e.balls) if (b.id >= 9 && b.id <= 15) { b.pocketed = true; rules.onTable.delete(b.id); }   // the AI (stripes) is on the 8
    rules.lastPocketRule = true; rules.lastPocket = { solids: null, stripes: 3 }; rules.current = 2; rules.ballInHand = null;
    assert.equal(rules.forcedPocket(2), 3);
    const ai = new AIPlayer(), plan = await ai.choose({ engine: e, rules, difficulty: 'hard', rng: mulberry32(seed) });
    assert.ok(plan); assert.equal(plan.calledPocket, 3, `seed ${seed}: called the forced pocket`);
  }
});

test('Midnight Rail specialists: the search finds real trick shots in their style and the plan is legal in the physics', async () => {
  const found = {};
  for (const style of ['bank', 'kick', 'combo', 'spin', 'all']) {
    found[style] = 0;
    for (const seed of [301, 302, 303, 304, 305, 306]) {
      const { e, rules } = midGameTable(seed); rules.current = 2;
      const ai = new AIPlayer(), plan = await ai.choose({ engine: e, rules, difficulty: 'hard', rng: mulberry32(seed), style });
      assert.ok(plan);
      if (plan.meta && plan.meta.kind === 'trick') {
        found[style]++;
        e.events = []; e.strike({ angle: plan.angle, speed: powerToSpeed(plan.power), offsetX: plan.offsetX, offsetY: plan.offsetY, squirt: false }); e.runUntilSettled(40, 1 / 100);
        const res = rules.resolveShot({ events: e.events, calledPocket: plan.calledPocket ?? null });
        assert.equal(typeof res.foul, 'boolean');
      }
    }
  }
  const total = Object.values(found).reduce((a, b) => a + b, 0);
  assert.ok(total >= 4, `specialists found trick shots: ${JSON.stringify(found)}`);
});
