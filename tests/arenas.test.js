import test from 'node:test';
import assert from 'node:assert/strict';
import { ARENAS, arenaById, arenaForDifficulty, randomOpponent, OPPONENT_NAMES } from '../src/world/arenas.js';

test('every difficulty has its own arena', () => {
  assert.deepEqual(ARENAS.map((a) => a.difficulty), ['easy', 'medium', 'hard', 'impossible']);
  assert.equal(new Set(ARENAS.map((a) => a.id)).size, 4);
  assert.equal(arenaForDifficulty('hard').id, 'prohall');
  assert.equal(arenaById('nope').id, 'walnut');            // unknown ids fall back to the first room
});

test('the Walnut Room keeps the teal and walnut look', () => {
  const w = arenaById('walnut');
  assert.deepEqual(w.cloth, [0, 68, 82]);
  assert.equal(w.rail, 'walnut');
});

test('the computer gets a random name that is never yours and not always the same', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) { const n = randomOpponent(['ALEX', 'river']); assert.ok(!['ALEX', 'RIVER'].includes(n)); seen.add(n); }
  assert.ok(seen.size > 10);
  assert.ok(OPPONENT_NAMES.every((n) => n === n.toUpperCase() && n.length <= 12));
});
