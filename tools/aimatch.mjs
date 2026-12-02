// Headless AI-vs-AI racks to measure how each opponent difficulty actually plays (no browser, no rendering).
//   node tools/aimatch.mjs <difficultyP1> <difficultyP2> <racks> [seed] [mode]
import { AIPlayer, PROFILES } from '../src/ai/ai.js';
import { newRack, newRack9, mulberry32 } from '../src/rules/rack.js';
import { EightBall, nearestPlacement, respotPosition } from '../src/rules/eightBall.js';
import { NineBall } from '../src/rules/nineBall.js';
import { TABLE } from '../src/physics/table.js';
import { powerToSpeed } from '../src/physics/engine.js';

for (const k of Object.keys(PROFILES)) PROFILES[k].think = 0;
const [d1, d2, nRacks = '10', seedArg = '1', mode = '8ball'] = process.argv.slice(2);
const diff = { 1: d1, 2: d2 };
const stats = { 1: { shots: 0, pots: 0, fouls: 0, keep: 0, byFoul: {}, wins: 0 }, 2: { shots: 0, pots: 0, fouls: 0, keep: 0, byFoul: {}, wins: 0 } };
const racks = [];
const ai = new AIPlayer();
for (let r = 0; r < +nRacks; r++) {
  const rng = mulberry32(+seedArg * 1000 + r);
  const e = mode === '9ball' ? newRack9(TABLE, rng, { trackOrientation: false }) : newRack(TABLE, rng, { trackOrientation: false });
  const breaker = (r % 2) + 1;
  const rules = mode === '9ball' ? new NineBall({ breaker }) : new EightBall({ breaker });
  let shots = 0, winner = null;
  while (!winner && shots < 300) {
    const me = rules.current, cue = e.cue;
    if (cue.pocketed) { cue.pocketed = false; cue.pocket = -1; cue.vx = cue.vy = cue.wx = cue.wy = cue.wz = 0; const p = nearestPlacement(e, TABLE.headSpot.x, TABLE.headSpot.y, !!(rules.ballInHand && rules.ballInHand.kitchen)); cue.x = p.x; cue.y = p.y; }
    const plan = await ai.choose({ engine: e, rules, difficulty: diff[me], assist: 'normal', rng, calledPocketFor8: () => {} });
    if (!plan) break;
    if (plan.placement && rules.ballInHand) { cue.x = plan.placement.x; cue.y = plan.placement.y; rules.ballInHand = null; }
    e.events = [];
    e.strike({ angle: plan.angle, speed: powerToSpeed(plan.power), offsetX: plan.offsetX, offsetY: plan.offsetY, squirt: false });
    e.runUntilSettled(60, 1 / 120);
    const res = rules.resolveShot({ events: e.events, calledPocket: plan.calledPocket ?? null });
    shots++; const s = stats[me]; s.shots++;
    const potted = res.pocketed.filter((q) => q.id !== 0).length; s.pots += potted;
    if (res.foul) { s.fouls++; for (const f of res.fouls || []) s.byFoul[f] = (s.byFoul[f] || 0) + 1; } else if (res.continues) s.keep++;
    if (res.respot8) { const eight = e.byId[8], pos = respotPosition(e); eight.pocketed = false; eight.pocket = -1; eight.x = pos.x; eight.y = pos.y; eight.vx = eight.vy = 0; }
    for (const id of res.respot || []) { const b = e.byId[id], pos = respotPosition(e); b.pocketed = false; b.pocket = -1; b.x = pos.x; b.y = pos.y; b.vx = b.vy = 0; }
    if (res.gameOver) { winner = res.gameOver.winner; stats[winner].wins++; }
  }
  racks.push(shots);
}
const avg = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const per = (p) => { const s = stats[p]; return { diff: diff[p], shots: s.shots, potPerShot: +(s.pots / s.shots).toFixed(2), foulRate: +(s.fouls / s.shots).toFixed(3), keepTurn: +(s.keep / s.shots).toFixed(2), wins: s.wins, byFoul: s.byFoul }; };
console.log(JSON.stringify({ mode, racks: racks.length, avgShotsPerRack: +avg(racks).toFixed(1), median: racks.sort((a, b) => a - b)[racks.length >> 1], p1: per(1), p2: per(2) }));
