import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL, XP, needFor, xpToReach, levelForXp, tierFor, nextTierLevel, UNLOCKS, powerStats, cueById, nextUnlock } from '../src/progress/data.js';
import { Progress } from '../src/progress/progress.js';
import { analyseShot, legalPots } from '../src/progress/shots.js';
import { Ledger } from '../src/progress/ledger.js';
import { PowerSet } from '../src/game/powers.js';

const memory = (init = {}) => { const m = { ...init }; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m }; };

test('levels climb to a cap of 25 and the unlock table matches the brief', () => {
  assert.equal(levelForXp(0), 1);
  assert.equal(levelForXp(xpToReach(7)), 7);
  assert.equal(levelForXp(xpToReach(7) - 1), 6);
  assert.equal(levelForXp(1e9), MAX_LEVEL);
  const at = (l) => UNLOCKS.filter((u) => u.level === l).map((u) => `${u.kind}:${u.id}`).sort();
  assert.deepEqual(at(3), ['cue:inferno', 'power:explosion']);
  assert.deepEqual(at(5), ['arena:break', 'power:curve']); assert.deepEqual(at(7), ['cue:voltage']); assert.deepEqual(at(8), ['power:second']);
  assert.deepEqual(at(10), ['arena:prohall', 'power:shield']); assert.deepEqual(at(12), ['cue:phantom', 'power:ghost']); assert.deepEqual(at(15), ['cue:frostbite', 'power:swap']);
  assert.deepEqual(at(18), ['cue:gravity', 'power:pull']); assert.deepEqual(at(20), ['arena:arena']); assert.deepEqual(at(25), ['cue:royal', 'title:champion']);
  assert.equal(nextUnlock(3).level, 5);
  assert.equal(needFor(25) > 0, true);
});

test('power tiers come from the level and their numbers stay capped', () => {
  assert.equal(tierFor('explosion', 2), 0); assert.equal(tierFor('explosion', 3), 1); assert.equal(tierFor('explosion', 9), 2); assert.equal(tierFor('explosion', 25), 3);
  assert.equal(nextTierLevel('explosion', 3), 9); assert.equal(nextTierLevel('explosion', 16), null);
  const e = [1, 2, 3].map((t) => powerStats('explosion', t));
  assert.ok(e[0].peak < e[1].peak && e[1].peak < e[2].peak && e[2].peak <= 1.6);
  const p = [1, 2, 3].map((t) => powerStats('pull', t));
  assert.ok(p[2].bendDeg <= 22 && p[2].pull <= 4.0);
  assert.ok(powerStats('second', 3).charge <= 1.3);
});

test('XP, level-ups and unlocks', () => {
  const pr = new Progress(memory());
  const r = pr.addXP(xpToReach(3));
  assert.equal(pr.level, 3);
  assert.deepEqual(r.unlocks.map((u) => `${u.kind}:${u.id}`).sort(), ['cue:inferno', 'power:explosion']);
  assert.equal(pr.cueUnlocked('inferno'), true); assert.equal(pr.cueUnlocked('voltage'), false);
  assert.equal(pr.arenaUnlocked('break'), false); pr.addXP(xpToReach(5) - pr.xp); assert.equal(pr.arenaUnlocked('break'), true);
});

test('loadouts: no duplicate of the built-in power, locked powers refused, one slot per cue', () => {
  const pr = new Progress(memory()); pr.addXP(xpToReach(18));
  assert.equal(pr.setLoadout('inferno', 'explosion'), false);          // built in already
  assert.equal(pr.setLoadout('inferno', 'second'), true);
  assert.deepEqual(pr.activePowers('inferno').map((p) => p.id), ['explosion', 'second']);
  assert.equal(pr.setLoadout('maple', 'ghost'), true);
  const low = new Progress(memory()); assert.equal(low.setLoadout('maple', 'second'), false);   // level 1
  assert.deepEqual(low.activePowers('maple'), []);
});

test('saves survive a reload, and old Shockwave / removed powers migrate or clear', () => {
  const store = memory();
  const a = new Progress(store); a.addXP(xpToReach(10)); a.equipCue('inferno'); a.setLoadout('inferno', 'second'); a.recordMatch({ won: true });
  const b = new Progress(store);
  assert.equal(b.level, 10); assert.equal(b.cue, 'inferno'); assert.equal(b.loadout('inferno'), 'second'); assert.equal(b.stats.wins, 1);

  const old = memory({ 'railclub.progress.v1': JSON.stringify({ xp: xpToReach(12), cue: 'phantom', loadouts: { maple: 'shockwave', inferno: 'deadeye', voltage: 'ricochet', phantom: 'ghost' } }) });
  const m = new Progress(old);
  assert.equal(m.level, 12); assert.equal(m.loadout('maple'), 'explosion');   // Shockwave became Explosion
  assert.equal(m.loadout('inferno'), null); assert.equal(m.loadout('voltage'), null);   // removed powers cleared
  assert.equal(m.loadout('phantom'), null);                                      // Ghost Shot is phantom's own built-in: no duplicate
  assert.equal(new Progress(memory({ 'explodingpool.progress.v1': '{oops' })).level, 1);   // corrupt save: fresh start
});

test('the cap holds and a cue above the level is never equipped', () => {
  const pr = new Progress(memory()); assert.equal(pr.equipCue('royal'), false); assert.equal(pr.cue, 'maple');
  pr.addXP(1e7); assert.equal(pr.level, 25); assert.equal(pr.title, 'Champion'); assert.equal(pr.equipCue('royal'), true);
});

test('shot analysis: per-ball XP, bank, combination, one multi-pocket award', () => {
  const strike = { type: 'strike' };
  const simple = analyseShot([strike, { type: 'ball', a: 0, b: 3 }, { type: 'pocket', ball: 3, pocket: 1 }], [3]);
  assert.equal(simple.xp, XP.ball); assert.equal(simple.trick, 0);
  const bank = analyseShot([strike, { type: 'ball', a: 0, b: 3 }, { type: 'rail', ball: 3 }, { type: 'pocket', ball: 3, pocket: 1 }], [3]);
  assert.equal(bank.xp, XP.ball + XP.bank); assert.deepEqual(bank.notices, ['BANK SHOT']);
  const combo = analyseShot([strike, { type: 'ball', a: 0, b: 3 }, { type: 'ball', a: 3, b: 5 }, { type: 'pocket', ball: 5, pocket: 2 }], [5]);
  assert.equal(combo.combo, true); assert.equal(combo.xp, XP.ball + XP.combo);
  const two = analyseShot([strike, { type: 'ball', a: 0, b: 3 }, { type: 'pocket', ball: 3 }, { type: 'pocket', ball: 4 }], [3, 4]);
  assert.equal(two.xp, 2 * XP.ball + XP.double);
  const three = analyseShot([strike, { type: 'ball', a: 0, b: 3 }, { type: 'pocket', ball: 3 }, { type: 'pocket', ball: 4 }, { type: 'pocket', ball: 5 }], [3, 4, 5]);
  assert.equal(three.xp, 3 * XP.ball + XP.triple); assert.equal(three.awards.filter((a) => a.key === 'double' || a.key === 'triple').length, 1);
  const everything = analyseShot([strike, { type: 'ball', a: 0, b: 3 }, { type: 'ball', a: 3, b: 4 }, { type: 'rail', ball: 4 }, { type: 'pocket', ball: 4 }, { type: 'pocket', ball: 3 }], [3, 4]);
  assert.equal(everything.awards.filter((a) => a.key === 'bank').length, 1);       // each bonus at most once
});

test('legal pots: fouls earn nothing, the spotted 8 and the wrong group do not count', () => {
  const res = (extra) => ({ foul: false, pocketed: [{ id: 3 }, { id: 11 }], ...extra });
  assert.deepEqual(legalPots({ result: res({ foul: true }), targetsBefore: [3], mode: '8ball' }), []);
  assert.deepEqual(legalPots({ result: res(), targetsBefore: [1, 2, 3, 4, 5, 6, 7], openTable: false, mode: '8ball' }), [3]);
  assert.deepEqual(legalPots({ result: res(), targetsBefore: [], openTable: true, mode: '8ball' }), [3, 11]);
  assert.deepEqual(legalPots({ result: { foul: false, pocketed: [{ id: 8 }], respot8: true }, targetsBefore: [], openTable: true, mode: '8ball' }), []);
  assert.deepEqual(legalPots({ result: res(), targetsBefore: [], mode: '9ball' }), [3, 11]);
});

test('ledger: a rewound shot gives back everything it earned', () => {
  const L = new Ledger();
  L.beginShot(); L.addShot(analyseShot([{ type: 'ball', a: 0, b: 3 }, { type: 'pocket', ball: 3 }], [3]));
  const s2 = L.beginShot(); L.addShot(analyseShot([{ type: 'ball', a: 0, b: 4 }, { type: 'rail', ball: 4 }, { type: 'pocket', ball: 4 }], [4]));
  assert.equal(L.shotXP, XP.ball + XP.ball + XP.bank); assert.equal(L.balls, 2); assert.equal(L.trick, 1);
  assert.equal(L.revertShot(s2), XP.ball + XP.bank);
  assert.equal(L.shotXP, XP.ball); assert.equal(L.balls, 1); assert.equal(L.trick, 0);
  assert.equal(L.winRow(true).xp, XP.flawless); assert.equal(L.winRow(false).xp, XP.win);
});

test('powers: used per match, one power per shot, Second Chance only after a power-free shot, Ghost Shot three times with a rest', () => {
  const ps = new PowerSet([{ id: 'explosion', tier: 1, builtIn: true }, { id: 'second', tier: 1 }, { id: 'ghost', tier: 1 }]);
  assert.equal(ps.ready('explosion'), true); assert.equal(ps.ready('second'), true);      // no charging: available from the start
  assert.equal(ps.ready('ghost'), false, 'Ghost Shot waits for the first turn'); assert.match(ps.why('ghost'), /FIRST TURN/);
  ps.arm('explosion'); const used = ps.commit(); assert.equal(used.id, 'explosion'); ps.afterShot(); assert.equal(ps.ready('ghost'), true, 'ready after the first turn');
  assert.equal(ps.ready('explosion'), false, 'once per match'); assert.equal(ps.ready('second'), true);
  assert.equal(ps.canRewind(), false);                            // that shot used a power
  ps.usedThisShot = null; assert.equal(ps.canRewind(), true);
  { const x = new PowerSet([{ id: 'explosion', tier: 1 }]); x.arm('explosion'); x.commit(); x.refund('explosion'); assert.equal(x.ready('explosion'), true, 'an Explosion that went off for nothing is given back'); }
  ps.spendSecond(); assert.equal(ps.canRewind(), false); assert.equal(ps.ready('second'), false);     // once per match
  // Ghost Shot: three uses, never on two shots in a row
  const take = (power) => { ps.arm(power); ps.target = 5; const u = ps.commit(); ps.afterShot(); return u; };
  assert.ok(take('ghost')); assert.equal(ps.ready('ghost'), false, 'rests for the next shot');
  ps.commit(); ps.afterShot(); assert.equal(ps.ready('ghost'), true, 'ready again the shot after');       // a shot with no power
  assert.ok(take('ghost')); ps.commit(); ps.afterShot(); assert.ok(take('ghost'));
  ps.commit(); ps.afterShot(); assert.equal(ps.ready('ghost'), false, 'three uses in all');
  const g = new PowerSet([{ id: 'ghost', tier: 1 }]); g.afterShot(); g.arm('ghost'); assert.equal(g.armedReady(), false); g.target = 5; assert.equal(g.armedReady(), true);
  const free = new PowerSet([{ id: 'explosion', tier: 1 }]); free.free = true; free.arm('explosion'); free.commit(); assert.equal(free.ready('explosion'), true, 'Practice never runs out');
});

test('the testing jump to level 25 unlocks everything, never lowers a level, and is saved', () => {
  const st = memory(); const p = new Progress(st);
  p.setLevelForTesting(25);
  assert.equal(p.level, 25); assert.ok(p.atMax);
  assert.ok(p.cueUnlocked('maple') && p.arenaUnlocked('arena') && p.powerUnlocked('pull'));
  assert.equal(new Progress(st).level, 25);                       // survives a reload
  p.setLevelForTesting(3); assert.equal(p.level, 25);             // never goes down
});
