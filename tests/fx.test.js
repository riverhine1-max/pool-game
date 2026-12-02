import test from 'node:test';
import assert from 'node:assert/strict';
import { FX } from '../src/render/fx.js';

const finite = (fx) => fx.p.filter((q) => q.on).every((q) => [q.x, q.y, q.vx, q.vy, q.size, q.age].every(Number.isFinite));

test('every power recipe spawns particles, stays finite, and dies out on its own', () => {
  const fx = new FX();
  fx.explosion(1, 0.6, 0.4); fx.ghostPass(1, 0.6, 1, 0, true); fx.implosion(2, 1); fx.timeBurst(1, 0.6); fx.restored(1, 0.6);
  assert.ok(fx.n > 150 && fx.rings.length >= 6 && fx.flashes.length >= 3, 'a lot happens at once');
  for (let i = 0; i < 60; i++) { fx.update(1 / 60); assert.ok(finite(fx)); }
  for (let i = 0; i < 400; i++) fx.update(1 / 60);
  assert.equal(fx.n, 0); assert.equal(fx.rings.length, 0); assert.equal(fx.flashes.length, 0); assert.ok(!fx.active);
});

test('the particle pool is capped, and clear() empties it', () => {
  const fx = new FX();
  for (let i = 0; i < 40; i++) fx.explosion(1, 0.6, 0.4);
  assert.ok(fx.n <= 900, 'never exceeds the cap');
  fx.clear(); assert.equal(fx.n, 0); assert.ok(!fx.active);
});

test('continuous emitters scale with the frame time and keep their remainder', () => {
  const fx = new FX(); let total = 0;
  for (let i = 0; i < 60; i++) { const before = fx.n; fx.emberAura(1, 0.6, 1 / 60); total += fx.n - before; }
  assert.ok(total >= 35 && total <= 53, `about 44 a second, got ${total}`);
});

test('pulled motes are removed when they reach the pocket', () => {
  const fx = new FX(); fx.vortex(1, 0.6, 0.4, 1, 40);
  for (let i = 0; i < 300; i++) fx.update(1 / 60);
  assert.equal(fx.n, 0);
});
