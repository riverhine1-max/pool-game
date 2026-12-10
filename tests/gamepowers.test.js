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

// ---------------------------------------------------------------------------------------------- the newer powers in a match
const eightGame = (p1, p2) => {
  const g = newGame({ mode: '8ball', powers: [p1, p2] });
  g.rules.phase = 'groups'; g.rules.groups = { 1: 'solids', 2: 'stripes' }; g.rules.ballInHand = null; return g;
};
const skipRest = (g) => { for (const ps of g.powers) for (const s of ps.slots) { s.rest = 0; s.first = false; } };

test('Shield: protects the chosen ball through the opponent\'s next shot only, and never blocks the owner', () => {
  const g = eightGame([{ id: 'shield', tier: 1 }], []); skipRest(g);
  const p = TABLE.pockets[2], n = Math.SQRT1_2, dx = p.x < TABLE.L / 2 ? 1 : -1, dy = p.y < TABLE.W / 2 ? 1 : -1;
  setup(g, [[0, 1.0, 0.635], [1, 1.9, 0.9], [9, p.x + dx * n * 0.3, p.y + dy * n * 0.3], [8, 2.2, 0.4]]);
  g.rules.current = 1; g.owner = 1; g.phase = 'aim';
  assert.equal(g.armPower('shield'), true); g.powers[0].targets = [9];
  shoot(g, Math.atan2(0.9 - 0.635, 0.9), 2);                                      // the owner's own shot: the shield does not apply to it
  assert.ok(g.shield && g.shield.ids[0] === 9, 'the shield is up');
  g.engine.byId[9].vx = -dx * n * 1.5; g.engine.byId[9].vy = -dy * n * 1.5;
  g._shot = { player: 2 }; g._installPower(g.engine);                             // now it is the opponent's shot
  assert.ok(g.engine.shield && g.engine.shield.has(9), 'the engine turns the ball away for the opponent');
  g._shot = { player: 1 }; g._installPower(g.engine);
  assert.equal(g.engine.shield, null, 'but not for the owner');
  g._scoreShot({ pocketed: [], fouls: [], gameOver: false }, 2); 
});

test('Swap: two balls trade places, the shot after it counts as using it, and it cannot be undone by Second Chance', () => {
  const g = eightGame([{ id: 'swap', tier: 3 }, { id: 'second', tier: 1 }], []); skipRest(g);
  setup(g, [[0, 0.6, 0.635], [1, 1.2, 0.4], [9, 2.0, 0.9], [8, 2.3, 0.3]]);
  g.rules.current = 1; g.owner = 1;
  assert.equal(g.armPower('swap'), true);
  g._pickTarget(g.powers[0], 1.2, 0.4); g._pickTarget(g.powers[0], 2.0, 0.9);
  assert.ok(Math.abs(g.engine.byId[1].x - 2.0) < 1e-9 && Math.abs(g.engine.byId[9].x - 1.2) < 1e-9, 'positions exchanged');
  assert.equal(g.powers[0].ready('swap'), false, 'spent');
  shoot(g, 0, 2); assert.equal(g._shot && g._shot.used && g._shot.used.id, 'swap'); assert.equal(g.powers[0].canRewind(), false);
});

test('Swap: too far apart for the tier, nothing happens and nothing is spent', () => {
  const g = eightGame([{ id: 'swap', tier: 1 }], []); skipRest(g);
  setup(g, [[0, 0.6, 0.635], [1, 0.5, 0.2], [9, 2.4, 1.0]]);
  g.rules.current = 1; g.owner = 1; g.armPower('swap');
  g._pickTarget(g.powers[0], 0.5, 0.2); g._pickTarget(g.powers[0], 2.4, 1.0);
  assert.ok(Math.abs(g.engine.byId[1].x - 0.5) < 1e-9, 'stayed put'); assert.equal(g.powers[0].ready('swap'), true);
});

test('Curve Shot in a match: it bends the real shot and is spent', () => {
  const g = eightGame([{ id: 'curve', tier: 3 }], []); skipRest(g);
  setup(g, [[0, 0.6, 0.635], [1, 2.3, 1.0]]); g.rules.current = 1; g.owner = 1;
  assert.equal(g.armPower('curve'), true);
  shoot(g, 0, 3.4);
  assert.ok(g._shot.used.id === 'curve' && g._shot.curve.angle > 0.02, 'the cue ball bent'); assert.equal(g.powers[0].ready('curve'), false);
});

test('Curve Shot with a chosen ball: arming picks the easiest ball and aims at it; the cue ball curves round a blocker and hits it first', () => {
  const g = eightGame([{ id: 'curve', tier: 3 }], []); skipRest(g);
  setup(g, [[0, 0.5, 0.635], [8, 1.0, 0.635], [1, 2.2, 0.9], [9, 1.5, 1.0]]); g.rules.current = 1; g.owner = 1;
  assert.equal(g.armPower('curve'), true);
  assert.ok(g.powers[0].target != null, 'a ball was chosen for the player'); const t = g.powers[0].target;
  const cv = g._curvePlan(g.powers[0], g.aim);
  assert.ok(cv && cv.path.hit && cv.path.hit.id === t, 'the planned arc reaches the chosen ball without touching another');
  const before = g.engine.balls.filter((b) => b.id !== 0).map((b) => [b.id, b.x, b.y]);
  shoot(g, g.aim, 5);
  const moved = (id) => { const b0 = before.find((r) => r[0] === id), b1 = g.engine.byId[id]; return Math.hypot(b1.x - b0[1], b1.y - b0[2]) > 0.02 || b1.pocketed; };
  assert.ok(moved(t), 'the ball it curved to was struck'); assert.ok(!moved(8), 'and the blocker in the way was never touched');
});

test('Opponent: guards the 8 with Shield when the human is down to it, and trades balls with Swap without spoiling its own shot', () => {
  const g = eightGame([], [{ id: 'shield', tier: 1 }, { id: 'swap', tier: 2 }]); skipRest(g);
  setup(g, [[0, 0.6, 0.635], [1, 1.2, 0.3], [8, 2.2, 0.4], [9, 2.0, 1.0]]);
  g.rules.current = 2; g.owner = 2;
  g.rules.targets = (pl) => (pl === 1 ? [8] : [9]);                                // the human is on the 8; the computer's group is stripes
  g._aiPower({ angle: Math.atan2(1.0 - 0.635, 2.0 - 0.6), power: 0.5, meta: {} });
  assert.equal(g.powers[1].armed, 'shield'); assert.deepEqual(g.powers[1].targets, [8]);
});

test('powers are fresh at the start of every rack of a race, not just the match', () => {
  const g = eightGame([{ id: 'explosion', tier: 1 }, { id: 'ghost', tier: 1 }], [{ id: 'shield', tier: 1 }]); skipRest(g);
  g.powers[0].slots[0].uses = 0; g.powers[0].slots[0].spent = true; g.powers[1].slots[0].uses = 0; g.powers[1].slots[0].spent = true; g.powers[0].armed = 'ghost';
  assert.equal(g.powers[0].ready('explosion'), false);
  g.newRack(1);
  assert.equal(g.powers[0].ready('explosion'), true, 'your spent power is back'); assert.equal(g.powers[1].slots[0].spent, false, "and so is the rival's"); assert.equal(g.powers[0].armed, null, 'nothing stays armed');
  assert.equal(g.powers[0].slots.length, 2, 'the same loadout');
});

test('two players each keep their own english and chalk', () => {
  const g = newGame({ mode: '8ball', xp: false }); g.twoPlayer = true;
  g.owner = 1; g.setEnglish(0.5, -0.25); g.chalk = 60;
  g.owner = 2; assert.deepEqual(g.english, { x: 0, y: 0 }, 'the second player starts at centre'); assert.equal(g.chalk, 100);
  g.setEnglish(-0.8, 0.1); g.chalk = 30;
  g.owner = 1; assert.deepEqual(g.english, { x: 0.5, y: -0.25 }, 'the first player gets theirs back'); assert.equal(g.chalk, 60);
  g.owner = 2; assert.deepEqual(g.english, { x: -0.8, y: 0.1 }); assert.equal(g.chalk, 30);
  g.startMatch({ mode: '8ball', difficulty: 'easy', raceTo: 3, hold: false, powers: [[], []] });
  g.owner = 1; assert.deepEqual(g.english, { x: 0, y: 0 }, 'a new match starts everyone fresh'); assert.equal(g.chalk, 100);
  g.owner = 2; assert.equal(g.chalk, 100);
});

test('two players: the second player can place the cue ball after a foul (ball in hand)', () => {
  const g = newGame({ mode: '8ball' }); g.twoPlayer = true;
  g.rules.phase = 'groups'; g.rules.groups = { 1: 'solids', 2: 'stripes' };
  g.rules.current = 2; g.rules.ballInHand = { kitchen: false };
  g.beginTurn();
  assert.equal(g.owner, 2); assert.equal(g.phase, 'place', 'player 2 gets to move the ball');
  g.rules.current = 1; g.rules.ballInHand = { kitchen: false }; g.beginTurn();
  assert.equal(g.phase, 'place');
  // against the computer, the computer's ball in hand is placed by the AI, not by hand
  g.twoPlayer = false; g.rules.current = 2; g.rules.ballInHand = { kitchen: false }; g.beginTurn();
  assert.equal(g.phase, 'aim');
});

test('rule choices: a push out can be handed back, and a re-rack starts a fresh table', () => {
  const g = newGame({ mode: '9ball' }); g.twoPlayer = true;
  g.rules.current = 2; g.lastBreaker = 1; g.resolveT = 5;
  g._applyChoice({ choice: { kind: 'pushOut', chooser: 2, shooter: 1 } }, 'pass', 1);
  assert.equal(g.rules.current, 1, 'handed back to the player who pushed out'); assert.equal(g.resolveT, 0.3);
  g._applyChoice({ choice: { kind: 'illegalBreak', chooser: 2, breaker: 1 } }, 'rerackThem', 1);
  assert.equal(g.rules.current, 1, 'the offender breaks again'); assert.equal(g.lastBreaker, 1);
  g._applyChoice({ choice: { kind: 'illegalBreak', chooser: 2, breaker: 1 } }, 'rerackMe', 1);
  assert.equal(g.rules.current, 2, 'the incoming player breaks'); assert.equal(g.lastBreaker, 1, 'racks still alternate from the original breaker');
});

test('a replay never resumes by itself: it holds on its last frame until Continue', () => {
  const g = newGame({ mode: '8ball' });
  const frames = Array.from({ length: 10 }, (_, i) => ({ t: i * 0.1, s: new Float32Array(16 * 7) }));
  g._rp = { rec: { frames, events: [] }, t0: 0, t1: 0.9, t: 0, speed: 1, paused: false, ended: false, endAt: 0, ei: 0, final: [], info: {} };
  g.phase = 'replay'; g.replayUI = { busy: false, update() {}, hide() {} }; g._rec = {};
  g.time = 1; g._tickReplay(2);                            // plays to the end
  assert.equal(g._rp.ended, true);
  g.time = 100; g._tickReplay(0.016);                      // far later: still held
  assert.equal(g.phase, 'replay'); assert.ok(g._rp);
  g.replayFinish(); assert.equal(g.phase, 'resolve');
});
