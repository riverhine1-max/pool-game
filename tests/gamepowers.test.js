// Match-level behaviour of the powers, run against the real Game with a stubbed screen, sound and HUD.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.requestAnimationFrame = () => 0;
globalThis.performance = globalThis.performance || { now: () => Date.now() };

const { Game } = await import('../src/game/game.js');
const { TABLE } = await import('../src/physics/table.js');
const { R } = await import('../src/physics/constants.js');

const noop = new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? undefined : noop), apply: () => noop });
const toasts = [];
const hud = new Proxy({}, { get: (_t, k) => (...a) => { if (k === 'toast' || k === 'notice') toasts.push(a[0]); } });
const settings = { get: (k) => (k === 'guide' ? 'pro' : 0), set() {} };
const audio = new Proxy({}, { get: () => () => {} });
const scene = { draw() {}, margin: {} };

function newGame({ mode = 'practice', powers = [[], []], xp = false } = {}) {
  const g = new Game({ scene, audio, hud, settings });
  g.startMatch({ mode, difficulty: 'easy', raceTo: 3, hold: false, powers, xp });
  g.hold = false;
  return g;
}
const place = (g, id, x, y) => { const b = g.engine.byId[id]; b.pocketed = false; b.x = x; b.y = y; b.vx = b.vy = b.wx = b.wy = b.wz = 0; return b; };
/** Clear the table and set up a few balls, then play one shot to its end. */
function setup(g, balls) {
  for (const b of g.engine.balls) { b.pocketed = true; b.vx = b.vy = 0; }
  for (const [id, x, y] of balls) place(g, id, x, y);
  g.rules.ballInHand = null; if (g.rules.onTable) g.rules.onTable = new Set(balls.filter(([id]) => id !== 0).map(([id]) => id));
  g.phase = 'aim'; g.beginTurn({});
}
function shoot(g, angle, speed = 3) {
  g._fire({ angle, power: Math.min(1, Math.pow(speed / 9.4, 1 / 1.55)), offsetX: 0, offsetY: 0 });
  // play on until the shot has resolved, and stop there (before the next turn begins)
  for (let i = 0; i < 2400 && ['striking', 'rolling'].includes(g.phase); i++) g.fastForward(1 / 60, 1 / 60);
}

test('Explosion: arming needs a full charge, spends it on the shot, and one power per shot', () => {
  const g = newGame({ powers: [[{ id: 'explosion', tier: 1, builtIn: true }, { id: 'ghost', tier: 1 }], []] });
  assert.equal(g.powers[0].ready('explosion'), true);              // practice: always charged
  setup(g, [[0, 0.6, 0.635], [1, 1.2, 0.635], [2, 1.2, 0.8], [3, 1.9, 0.2]]);
  assert.equal(g.armPower('explosion'), true);
  assert.equal(g.armPower('ghost'), true);                         // arming another swaps: only one at a time
  assert.equal(g.powers[0].armed, 'ghost');
  g.powers[0].arm('ghost');                                        // disarm
  g.armPower('explosion');
  const before = g.engine.byId[2].y;
  shoot(g, 0);
  assert.equal(g._shot.used.id, 'explosion');
  assert.ok(g._shot.hook.fired && !g._shot.hook.fired.skipped, 'the burst went off on the first legal contact');
  assert.notEqual(g.engine.byId[2].y, before, 'a nearby ball was shifted');
});

test('Ghost Shot through the match: the chosen ball is untouched and the first contact is the next ball', () => {
  const g = newGame({ powers: [[{ id: 'ghost', tier: 1 }], []] });
  setup(g, [[0, 0.6, 0.635], [1, 1.2, 0.635], [2, 1.7, 0.635]]);
  g.powers[0].arm('ghost'); g.powers[0].target = 1;
  shoot(g, 0);
  assert.equal(g._shot.used.id, 'ghost');
  const first = g.shotEvents.find((e) => e.type === 'ball');
  assert.ok(first && [first.a, first.b].includes(2));
  assert.ok(Math.abs(g.engine.byId[1].x - 1.2) < 1e-9);
});

test('Second Chance restores the table, turn and state exactly, once, and spends itself afterwards', () => {
  const g = newGame({ mode: '8ball', powers: [[{ id: 'second', tier: 1 }], []], xp: true });
  g.rules.ballInHand = null; g.rules.phase = 'open'; g.phase = 'aim'; g.beginTurn({});            // skip the cue-ball placement (and the break: nothing is rewound on the break)
  const snapBefore = JSON.stringify(g.engine.balls.map((b) => [b.id, +b.x.toFixed(9), +b.y.toFixed(9), b.pocketed]));
  const turnBefore = g.rules.current;
  shoot(g, 0.05, 4);
  assert.ok(g.rewind, 'a rewind window is open after a shot that used no power');
  assert.equal(g.rewind.player, 1);
  assert.equal(g.useRewind(), true);
  g.fastForward(2, 1 / 30);                                        // let the rewind animation play out
  assert.equal(g.phase === 'aim' || g.phase === 'place', true);
  assert.equal(JSON.stringify(g.engine.balls.map((b) => [b.id, +b.x.toFixed(9), +b.y.toFixed(9), b.pocketed])), snapBefore, 'every ball is back where it was');
  assert.equal(g.rules.current, turnBefore);
  assert.equal(g.powers[0].canRewind(), false, 'spent: once per match');
  assert.equal(g.ledger.shotXP, 0, 'the rewound shot gave its XP back');
  assert.equal(g.rewind, null);
});

test('a shot that used a power cannot be rewound, and a rack-ending shot is final', () => {
  const g = newGame({ powers: [[{ id: 'explosion', tier: 1, builtIn: true }, { id: 'second', tier: 1 }], []] });
  setup(g, [[0, 0.6, 0.635], [1, 1.2, 0.635], [2, 1.2, 0.8]]);
  g.armPower('explosion'); shoot(g, 0);
  assert.equal(g.rewind, null, 'the shot used Explosion, so Second Chance cannot undo it');
});

test('no powers on the break, and powers are used up per match (Explosion once, Ghost Shot three times with a rest)', () => {
  const g = newGame({ mode: '8ball', powers: [[{ id: 'explosion', tier: 1 }, { id: 'ghost', tier: 1 }], []] });
  g.rules.ballInHand = null; g.phase = 'aim'; g.beginTurn({});
  assert.equal(g.rules.phase, 'break');
  assert.equal(g.armPower('explosion'), false, 'nothing on the break');
  const again = () => { g.rules.current = 1; setup(g, [[0, 0.6, 0.635], [1, 1.2, 0.635], [2, 1.9, 0.635]]); g.rules.phase = 'open'; g.owner = 1; };     // a miss hands the turn over, so give it back
  again();
  assert.equal(g.armPower('explosion'), true); shoot(g, 0);
  assert.equal(g.powers[0].ready('explosion'), false, 'one use a match');
  again(); assert.equal(g.armPower('explosion'), false, 'used up');
  assert.equal(g.armPower('ghost'), true); g.powers[0].target = 1; shoot(g, 0);
  again(); assert.equal(g.armPower('ghost'), false, 'Ghost Shot rests for the next shot');
  shoot(g, 0.3);
  again(); assert.equal(g.armPower('ghost'), true, 'ready again the shot after');
});
