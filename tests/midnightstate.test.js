import test from 'node:test';
import assert from 'node:assert/strict';
import { REGULAR, VAULT, RIVALS, CHALLENGE_TOTAL } from '../src/midnight/catalog.js';
import { MidnightState } from '../src/midnight/state.js';

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }; };

test('catalogue: exactly 30 regular (24 for Style Points, 6 earned), 9 Vault, 25 puzzles paying 10,750', () => {
  assert.equal(REGULAR.length, 30); assert.equal(REGULAR.filter((c) => c.sp != null).length, 24); assert.equal(REGULAR.filter((c) => c.reward).length, 6);
  assert.equal(VAULT.length, 9); assert.equal(CHALLENGE_TOTAL, 10750); assert.equal(RIVALS.length, 5);
  assert.equal(new Set([...REGULAR, ...VAULT].map((c) => c.id)).size, 39, 'unique ids');
});

test('chapters: either standard win clears and opens the next, hard needs the matching win, rewards once', () => {
  const s = new MidnightState(mem());
  assert.equal(s.chapterOpen(1), false); assert.equal(s.available(0, 'eightHard'), false); assert.equal(s.available(0, 'challenge'), true);
  let r = s.win(0, 'nine'); assert.equal(r.cleared, true); assert.equal(r.reward, 'MR07');          // Rico's vest
  assert.equal(s.chapterOpen(1), true); assert.equal(s.available(0, 'nineHard'), true); assert.equal(s.available(0, 'eightHard'), false);
  r = s.win(0, 'eight'); assert.equal(r.cleared, false); assert.equal(r.reward, null, 'no second reward');
});

test('Style Points: idempotent awards, atomic purchases, no overdraft or duplicates', () => {
  const s = new MidnightState(mem());
  assert.equal(s.award('m1:s1', 40), 40); assert.equal(s.award('m1:s1', 40), 0, 'the same settlement never pays twice');
  assert.equal(MidnightState.points({ kind: 'bank', spin: true, finish: true }), 25 + 25 + 200);
  assert.deepEqual(s.buy('MR01'), { ok: false, reason: 'not enough Style Points' });
  s.award('x', 200); assert.deepEqual(s.buy('MR01'), { ok: true }); assert.equal(s.d.balance, 90);
  assert.deepEqual(s.buy('MR01'), { ok: false, reason: 'already owned' }); assert.equal(s.buy('MR06').ok, false, 'campaign rewards are not for sale');
});

test('Vault: lifetime points (not balance), challenges, collector and Vincent', () => {
  const s = new MidnightState(mem());
  s.d.lifetimeSP = 9999; s.award('a', 1); assert.ok(s.d.vault.includes('V06'));
  s.d.balance = 0; assert.ok(s.d.vault.includes('V06'), 'spending does not revoke');
  const t = new MidnightState(mem()); let total = 0;
  for (const d of ['bank', 'spin', 'combo', 'kick', 'mixed']) for (let l = 1; l <= 5; l++) { assert.equal(t.challengeOpen(d, l), l === 1 || t.challengeDone(d, l - 1)); total += t.completeChallenge(d, l); }
  assert.equal(total, 10750); assert.ok(t.d.vault.includes('V03')); assert.equal(t.completeChallenge('bank', 1), 0, 'once only');
  const u = new MidnightState(mem()); for (let i = 0; i < 5; i++) for (const m of ['eight', 'nine', 'challenge', 'eightHard', 'nineHard']) u.win(i, m);
  assert.ok(u.d.vault.includes('V01')); assert.ok(u.d.owned.includes('MR21'), 'campaign complete reward');
  const c = new MidnightState(mem()); c.d.balance = 1e6; for (const r of REGULAR) { if (r.sp != null) c.buy(r.id); else c._own(r.id); } c._vaultCheck(); assert.ok(c.d.vault.includes('V07'));
});

test('style classification from events: kick, bank, combo, spin, finish, none for powers or no pot', async () => {
  const { classifyStyle } = await import('../src/midnight/style.js');
  const ev = (...a) => a;
  const kick = [{ type: 'rail', ball: 0 }, { type: 'ball', a: 0, b: 3 }, { type: 'pocket', ball: 3 }];
  assert.equal(classifyStyle(kick, { pots: [3] }).kind, 'kick'); assert.equal(classifyStyle(kick, { pots: [3] }).pts, 35);
  assert.equal(classifyStyle([{ type: 'ball', a: 0, b: 3 }], { pots: [3], bank: true }).kind, 'bank');
  assert.equal(classifyStyle(kick, { pots: [3, 4], multi: 'double' }, { finish: true }).pts, 60 + 200);
  assert.equal(classifyStyle(kick, { pots: [] }).pts, 0); assert.equal(classifyStyle(kick, { pots: [3] }, { power: true }).pts, 0);
  const sp = [{ type: 'ball', a: 0, b: 3 }, { type: 'pocket', ball: 3 }, { type: 'rail', ball: 0 }];
  assert.equal(classifyStyle(sp, { pots: [3] }, { english: { x: 0, y: 0.6 } }).pts, 25); assert.equal(classifyStyle(sp, { pots: [3] }).pts, 0, 'a plain pot pays nothing');
  void ev;
});
