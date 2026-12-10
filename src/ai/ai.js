// The opponent.
//
// How it plays:
//  1. Geometry: for every legal ball and pocket, find the ghost-ball aim point, check the cue
//     ball's path and the object ball's path are clear, and estimate the chance of making the
//     shot given *its own* aiming error (so a weak player correctly picks easier shots).
//  2. Physics: for the best few candidates it simulates the real engine with several powers and
//     spin settings, and scores what the table looks like afterwards (can it keep going? what
//     does it leave the opponent?). Better players look at more candidates.
//  3. Execution: aim, power and spin are perturbed by the difficulty's error model before the
//     shot is played, so an "easy" opponent genuinely misses and a "world champ" almost never does.
//  4. Safeties / kicks when nothing is makeable (hard and up).

import { analyseShot, legalPots } from '../progress/shots.js';
import { R, CUE } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';
import { powerToSpeed, speedToPower } from '../physics/engine.js';
import { validPlacement, nearestPlacement } from '../rules/eightBall.js';

const DEG = Math.PI / 180;
const TWO_R = 2 * R;
const REF_SIGMA = 0.1 * DEG;      // everyone *ranks* shots as a decent player would
const REF_WINDOW = 0.15 * DEG;   // a typical pot's aim window
const MISS_SCORE = -73;          // roughly: lose the turn and leave a shot
const clampN = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export const PROFILES = {
  // z: skill. Aim error on a pot is sigma = (that shot's pocket window) / z, so a shot's
  //    success chance is erf(z / sqrt 2) when it is as hard as a typical one:
  //    z=0.4 -> ~31%   z=0.85 -> ~60%   z=1.4 -> ~84%   z=2.6 -> ~99% (of the shots it measures as makeable)
  // sigma: aim error (rad) for non-pot shots (break, safeties, kicks)
  easy:       { z: 0.58, sigma: 0.95 * DEG, powerSigma: 0.13, search: 0, refine: 0, safeties: false, blunder: 0.2, think: 700, spin: false },
  medium:     { z: 1.05, sigma: 0.30 * DEG, powerSigma: 0.07, search: 3, refine: 0, safeties: false, blunder: 0.04, think: 900, spin: true, spinSet: [[0, 0], [0, 0.25], [0, -0.25]] },
  hard:       { z: 1.50, sigma: 0.15 * DEG, powerSigma: 0.04, search: 6, refine: 3, safeties: true, blunder: 0.01, think: 1100, spin: true, spinSet: [[0, 0], [0, 0.3], [0, -0.3], [0.3, 0], [-0.3, 0], [0.3, 0.3], [-0.3, 0.3]] },
  impossible: { z: 2.60, sigma: 0.055 * DEG, powerSigma: 0.015, search: 10, refine: 6, safeties: true, blunder: 0, think: 1300, spin: true, spinSet: [[0, 0], [0, 0.35], [0, -0.35], [0, 0.65], [0, -0.65], [0.35, 0], [-0.35, 0], [0.4, 0.4], [-0.4, 0.4], [0.4, -0.4], [-0.4, -0.4]] },
};

// Give the main thread back between short search slices so frames keep flowing. A timer (not
// requestAnimationFrame) so a slow renderer or a background tab can't stall the opponent.
const yieldUI = () => new Promise((res) => setTimeout(res, 0));

// ------------------------------------------------------------------ helpers

function erf(x) { // Abramowitz-Stegun
  const s = Math.sign(x); x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}

function gaussian(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function cloneRules(r) {
  const c = Object.create(Object.getPrototypeOf(r));
  Object.assign(c, r);
  c.groups = { ...r.groups };
  c.onTable = new Set(r.onTable);
  c.pocketedLog = r.pocketedLog.slice();
  c.consecutiveFouls = { ...r.consecutiveFouls };
  if (r.lastPocket) c.lastPocket = { ...r.lastPocket };            // a simulated shot must not write into the real table's "last pocket" record
  c.ballInHand = r.ballInHand ? { ...r.ballInHand } : null;
  return c;
}

/** Is the segment a->b at least `minDist` away from every ball except `skip`? */
function segmentClear(ax, ay, bx, by, balls, skip, minDist) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  for (const b of balls) {
    if (b.pocketed || skip.includes(b.id)) continue;
    let t = len2 > 0 ? ((b.x - ax) * dx + (b.y - ay) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t - b.x, py = ay + dy * t - b.y;
    if (px * px + py * py < minDist * minDist) return false;
  }
  return true;
}

function pocketGeometry(p) {
  const corner = p.kind === 'corner';
  const inward = corner
    ? [(p.x < TABLE.L / 2 ? 1 : -1) / Math.SQRT2, (p.y < TABLE.W / 2 ? 1 : -1) / Math.SQRT2]
    : [0, p.y < TABLE.W / 2 ? 1 : -1];
  const aim = [p.x + inward[0] * (corner ? 0.025 : 0.0), p.y + inward[1] * (corner ? 0.025 : 0.0)];
  return { corner, inward, aim };
}
const POCKET_GEO = TABLE.pockets.map(pocketGeometry);

/**
 * Every makeable (ball, pocket) combination from the cue ball at (cx, cy), best first.
 * `phat` is the chance of pocketing it given aim error `sigma` (radians).
 */
export function findShots(engine, cx, cy, targetIds, sigma, { allowBlocked = false } = {}) {
  const out = [];
  const balls = engine.balls;
  for (const id of targetIds) {
    const b = engine.byId[id];
    if (!b || b.pocketed) continue;
    for (const p of TABLE.pockets) {
      const geo = POCKET_GEO[p.index];
      let ux = geo.aim[0] - b.x, uy = geo.aim[1] - b.y;
      const d2 = Math.hypot(ux, uy);
      if (d2 < 1e-6) continue;
      ux /= d2; uy /= d2;
      const approach = -(ux * geo.inward[0] + uy * geo.inward[1]);          // 1 = straight at the pocket
      if (approach < (geo.corner ? 0.40 : 0.60)) continue;

      const gx = b.x - ux * TWO_R, gy = b.y - uy * TWO_R;                   // ghost ball
      if (gx < R || gx > TABLE.L - R || gy < R || gy > TABLE.W - R) continue;
      let ax = gx - cx, ay = gy - cy;
      const d1 = Math.hypot(ax, ay);
      if (d1 < 1e-4) continue;
      ax /= d1; ay /= d1;
      const cosCut = ax * ux + ay * uy;
      if (cosCut < 0.17) continue;                                          // too thin
      const clearCue = segmentClear(cx, cy, gx, gy, balls, [0, id], TWO_R - 0.0015);
      const clearObj = segmentClear(b.x, b.y, geo.aim[0], geo.aim[1], balls, [0, id], TWO_R - 0.0015);
      if (!allowBlocked && (!clearCue || !clearObj)) continue;

      const tol = (geo.corner ? 0.047 : 0.031) * Math.pow(Math.max(approach, 0.05), geo.corner ? 1.1 : 1.5);
      const tolAng = Math.atan(tol / Math.max(d2, 0.05));
      const sigObj = (sigma * d1) / (TWO_R * Math.max(cosCut, 0.25)) + 0.0006 * d2; // + residual (throw, cloth)
      const phat = Math.max(0, Math.min(1, erf(tolAng / (sigObj * Math.SQRT2 + 1e-9))));
      const tolCue = (tolAng * TWO_R * Math.max(cosCut, 0.25)) / d1;   // half-width of the aim window (rad)
      out.push({
        id, pocket: p.index, angle: Math.atan2(ay, ax), ghost: { x: gx, y: gy },
        d1, d2, cosCut, phat, approach, tolCue, blocked: !clearCue || !clearObj,
      });
    }
  }
  out.sort((a, b) => b.phat - a.phat);
  return out;
}

// ------------------------------------------------------------------ simulation

function simulate(engine, rules, shot, calledPocket, dt = 1 / 100) {
  const e = engine.clone({ trackOrientation: false });
  e.events = [];
  if (shot.cueAt) { e.cue.x = shot.cueAt.x; e.cue.y = shot.cueAt.y; e.cue.pocketed = false; e.cue.vx = e.cue.vy = 0; }
  e.strike({ angle: shot.angle, speed: shot.speed, offsetX: shot.offsetX || 0, offsetY: shot.offsetY || 0, squirt: false });
  e.runUntilSettled(24, dt);
  const r = cloneRules(rules);
  r.ballInHand = null;
  const result = r.resolveShot({ events: e.events, calledPocket });
  return { engine: e, result, rules: r };
}

/** How good is the position for the player about to shoot from the final cue-ball spot? */
function nextShotQuality(eng, rules, player, sigma) {
  const c = eng.cue;
  if (c.pocketed) return 0;
  const targets = rules.targets(player).filter((id) => eng.byId[id] && !eng.byId[id].pocketed);
  if (!targets.length) return 0;
  const s = findShots(eng, c.x, c.y, targets, sigma);
  return s.length ? s[0].phat : 0;
}

// ------------------------------------------------------------------ the player

export class AIPlayer {
  constructor() { this._token = 0; }
  cancel() { this._token++; }

  /**
   * Decide on a shot. Resolves to { angle, power, offsetX, offsetY, placement?, calledPocket? }.
   */
  async choose({ engine, rules, difficulty, assist = 'normal', rng = Math.random, calledPocketFor8, style = null }) {
    const token = ++this._token;
    let prof = PROFILES[difficulty] || PROFILES.medium;
    // Aim Assist: Easy plays a little more gently (and takes its time), Hard plays a little sharper
    if (assist === 'easy') prof = { ...prof, z: prof.z * 0.85, sigma: prof.sigma * 1.25, think: prof.think * 1.3 };
    else if (assist === 'hard') prof = { ...prof, z: prof.z * 1.2, sigma: prof.sigma * 0.8, think: prof.think * 0.85 };
    const me = rules.current;
    const opp = me === 1 ? 2 : 1;
    const t0 = performance.now();
    let lastYield = t0;
    const tick = async () => { if (performance.now() - lastYield > 4) { await yieldUI(); lastYield = performance.now(); } return token === this._token; };

    // ------------------------------------------------ break
    if (rules.phase === 'break') {
      // Measured over thousands of simulated breaks: from the middle of the head string at ~95% power with a touch of follow, only ~8% are
      // illegal (fewer than four balls to a rail and nothing pocketed) and over half drop a ball; a break from the rail is illegal ~40%.
      const skilled = difficulty === 'hard' || difficulty === 'impossible';
      const y = TABLE.W / 2 + (rng() - 0.5) * (skilled ? 0.03 : difficulty === 'medium' ? 0.12 : 0.35);
      const pos = nearestPlacement(engine, TABLE.headStringX - (skilled ? 0.3 : 0.2 + rng() * 0.2), y, true);
      const ang = Math.atan2(TABLE.footSpot.y - pos.y + (rng() - 0.5) * 0.02, TABLE.footSpot.x - pos.x);
      const pw = difficulty === 'easy' ? 0.7 + rng() * 0.15 : difficulty === 'medium' ? 0.93 + rng() * 0.03 : 0.95 + rng() * 0.02;
      await this._think(prof, t0);
      return this._noisy({ angle: ang, power: pw, offsetX: 0, offsetY: difficulty === 'easy' ? 0 : skilled ? 0.3 : 0.2, placement: pos }, prof, rng);
    }

    const inHand = !!rules.ballInHand;
    const targetIds = rules.targets(me).filter((id) => engine.byId[id] && !engine.byId[id].pocketed);
    const needsCall = rules.needsCall(me);
    const sigmaPlan = REF_SIGMA;

    // ------------------------------------------------ ball in hand: pick the best spot
    let cuePos = { x: engine.cue.x, y: engine.cue.y };
    let placement = null;
    if (inHand) {
      placement = await this._bestPlacement(engine, rules, me, targetIds, prof, rng, tick);
      if (token !== this._token) return null;
      cuePos = placement;
    }

    // ------------------------------------------------ candidate shots
    let shots = findShots(engine, cuePos.x, cuePos.y, targetIds, sigmaPlan);
    const forcedPocket = needsCall && rules.forcedPocket ? rules.forcedPocket(me) : null;
    if (forcedPocket != null) shots = shots.filter((sh) => sh.pocket === forcedPocket);          // the 8-ball can only go in the last pocket
    if (inHand) { /* shots were found from the placement spot */ }
    const bestPhat = shots.length ? shots[0].phat : 0;

    // blunders: weak players sometimes just whack the nearest legal ball
    if (rng() < prof.blunder || !shots.length) {
      const plan = await this._fallback(engine, rules, me, cuePos, targetIds, prof, rng, tick, !shots.length);
      if (token !== this._token) return null;
      await this._think(prof, t0);
      if (plan) { if (placement) plan.placement = placement; return this._noisy(plan, prof, rng); }
    }

    // ------------------------------------------------ evaluate the best few with the real physics
    const sims = [];
    const pool = prof.search === 0 ? shots.slice(0, 5) : shots.slice(0, prof.search);
    for (const sh of pool) {
      const calledPocket = needsCall ? sh.pocket : null;
      const speeds = this._speedsFor(sh, prof);
      const spins = prof.spin ? (prof.spinSet || [[0, 0], [0, 0.3], [0, -0.3], [0.3, 0], [-0.3, 0]]) : [[0, 0]];
      if (prof.search === 0) { // easy: no position play, one sensible power
        sims.push({ sh, power: speedToPower(speeds[1]), spin: [0, 0], E: sh.phat + rng() * 0.25, calledPocket });
        continue;
      }
      for (const sp of speeds) for (const [ox, oy] of spins) {
        if (!(await tick())) return null;
        let angle = sh.angle;
        let sim = simulate(engine, rules, { angle, speed: sp, offsetX: ox, offsetY: oy, cueAt: inHand ? cuePos : null }, calledPocket);
        let pocketedTarget = sim.result.pocketed.some((p) => p.id === sh.id) && !sim.result.gameOver?.loser;
        // refine the aim against the real physics (throw, spin, cloth) so skilled players compensate
        if (!pocketedTarget && prof.refine) {
          for (let k = 1; k <= prof.refine && !pocketedTarget; k++) {
            for (const sgn of [1, -1]) {
              const a2 = sh.angle + sgn * k * 0.035 * DEG;
              const s2 = simulate(engine, rules, { angle: a2, speed: sp, offsetX: ox, offsetY: oy, cueAt: inHand ? cuePos : null }, calledPocket);
              if (s2.result.pocketed.some((p) => p.id === sh.id) && !s2.result.gameOver?.loser) { sim = s2; angle = a2; pocketedTarget = true; break; }
            }
          }
        }
        const E = this._score(sim, sh, pocketedTarget, me, opp, prof, rng);
        sims.push({ sh, power: speedToPower(sp), spin: [ox, oy], angle, E, Es: sim.Es, calledPocket, sim, simPot: pocketedTarget });
      }
    }
    if (token !== this._token) return null;

    sims.sort((a, b) => b.E - a.E);
    // Strong players don't just pick a shot that *can* go in; they pick one with room to spare.
    // Measure the real aim window of the top pots and re-rank by (chance of making it) x (reward).
    if (prof.search > 0) {
      const top = sims.filter((x) => x.simPot && x.Es !== undefined).slice(0, prof.search >= 10 ? 4 : prof.search >= 6 ? 3 : 2);
      for (const x of top) {
        x.measured = await this._window(engine, rules, x, inHand ? cuePos : null, needsCall, me, tick);
        if (token !== this._token) return null;
        const z = prof.z * clampN(Math.sqrt(x.measured.half / REF_WINDOW), 0.6, 1.5);
        x.pExec = erf(z / Math.SQRT2);
        x.E = x.pExec * x.Es + (1 - x.pExec) * (MISS_SCORE - (x.measured.foulOnMiss ? 35 : 0));       // a miss that is also a foul is much worse
      }
      sims.sort((a, b) => b.E - a.E);
    }
    let best = sims[0];

    // ------------------------------------------------ Midnight Rail specialists: look for the shot type this opponent loves
    if (style && !needsCall && targetIds.length) {
      if (style === 'all') for (const x of sims) x.E -= 12;                              // the magician is poor at routine pots
      const t = await this._trickSearch(engine, rules, me, opp, inHand ? cuePos : null, targetIds, style, prof, rng, tick);
      if (token !== this._token) return null;
      if (t && (!best || t.E > best.E)) best = t;
    }

    // ------------------------------------------------ safeties when nothing good is on
    if (prof.safeties && (!best || best.E < 18 || bestPhat < 0.22)) {
      const safe = await this._safety(engine, rules, me, opp, cuePos, targetIds, prof, rng, tick, inHand);
      if (token !== this._token) return null;
      if (safe && (!best || safe.E > best.E + 10)) best = safe;
    }

    // Robustness: the real game steps the physics a little differently from this planner's copy, so a shot whose outcome hangs on a hair
    // (a long kick, a safety) can come out differently. A strong player doesn't pick a shot that fouls when the table is stepped another way.
    if (best && prof.search >= 6 && sims.length) {
      const asFields = (c) => { const a = c.angle !== undefined ? c.angle : c.sh && c.sh.angle; return a === undefined || c.power === undefined || !c.spin ? null : { angle: a, power: c.power, spin: c.spin, calledPocket: c.calledPocket }; };
      const cands = [best, ...sims.filter((x) => x !== best).slice(0, 3)];
      for (const c of cands) {
        const f = asFields(c); if (!f) break;
        const bad = [1 / 240, 1 / 60].some((dt) => simulate(engine, rules, { angle: f.angle, speed: powerToSpeed(f.power), offsetX: f.spin[0], offsetY: f.spin[1], cueAt: inHand ? cuePos : null }, needsCall ? f.calledPocket : null, dt).result.foul);
        if (!bad) { best = c; break; }
        if (!(await tick())) return null;
      }
    }

    // measure the real pocketing window of the chosen shot and aim at its centre
    let measured = best ? best.measured || null : null;
    if (best && !measured && !best.tag && best.simPot && prof.search > 0) {
      measured = await this._window(engine, rules, best, inHand ? cuePos : null, needsCall, me, tick);
      if (token !== this._token) return null;
    }

    await this._think(prof, t0);
    if (token !== this._token) return null;
    if (!best) {
      const plan = await this._fallback(engine, rules, me, cuePos, targetIds, prof, rng, tick, true);
      if (plan && placement) plan.placement = placement;
      return plan ? this._noisy(plan, prof, rng) : null;
    }

    const plan = {
      meta: { kind: best.tag || 'pot', phat: best.sh && best.sh.phat, simPot: !!best.simPot, E: best.E, pocket: best.sh && best.sh.pocket, objId: best.sh && best.sh.id },
      tolCue: best.tag ? undefined : measured ? measured.half : best.sh && best.sh.tolCue * 0.5,
      angle: (best.angle !== undefined ? best.angle : best.sh.angle) + (measured ? measured.shift : 0),
      power: best.power,
      offsetX: best.spin[0],
      offsetY: best.spin[1],
      calledPocket: needsCall ? (best.calledPocket != null ? best.calledPocket : best.sh?.pocket) : null,
    };
    if (placement) plan.placement = placement;
    if (plan.calledPocket != null && calledPocketFor8) calledPocketFor8(plan.calledPocket);
    const pr = best.tag === 'trick' ? { ...prof, sigma: prof.sigma * 0.8 } : style === 'all' ? { ...prof, sigma: prof.sigma * 2.4 } : prof;        // a specialist executes their own shots well; the magician is shaky on routine ones
    return this._noisy(plan, pr, rng);
  }

  /**
   * Sweep the aim either side of a shot that pots in the simulator to find where it stops
   * going in. Returns the centre offset (rad) and half-width (rad) of the real window.
   */
  async _window(engine, rules, best, cueAt, needsCall, me, tick) {
    const sp = powerToSpeed(best.power);
    const a0 = best.angle !== undefined ? best.angle : best.sh.angle;
    const id = best.sh.id;
    const test = (ang) => {
      const sim = simulate(engine, rules, { angle: ang, speed: sp, offsetX: best.spin[0], offsetY: best.spin[1], cueAt }, needsCall ? best.calledPocket : null);
      const go = sim.result.gameOver;
      return sim.result.pocketed.some((p) => p.id === id) && !(go && go.winner !== me) && !sim.result.fouls.includes('SCRATCH');
    };
    const edge = async (dir) => {
      let ok = 0, step = 0.012 * DEG, bad = null;
      while (ok < 1.2 * DEG) {
        if (!(await tick())) return ok;
        if (test(a0 + dir * (ok + step))) { ok += step; step *= 1.7; } else { bad = ok + step; break; }
      }
      if (bad === null) return ok;
      for (let i = 0; i < 4; i++) { const mid = (ok + bad) / 2; if (test(a0 + dir * mid)) ok = mid; else bad = mid; }
      return ok;
    };
    const left = await edge(-1), right = await edge(1);
    // What happens when it is missed just wide? A miss that touches nothing legal, or never reaches a rail, is a foul and hands over ball in hand.
    const wide = (dir, ext) => {
      const sim = simulate(engine, rules, { angle: a0 + dir * (ext + 0.25 * DEG), speed: sp, offsetX: best.spin[0], offsetY: best.spin[1], cueAt }, needsCall ? best.calledPocket : null);
      return sim.result.foul && !sim.result.pocketed.some((p) => p.id === id);
    };
    const foulOnMiss = wide(-1, left) || wide(1, right);
    return { shift: (right - left) / 2, half: Math.max(0.004 * DEG, (left + right) / 2), foulOnMiss };
  }

  // -- scoring ---------------------------------------------------------------------

  _speedsFor(sh, prof) {
    const base = Math.max(1.3, Math.min(6.2, 1.0 + 1.25 * (sh.d1 + sh.d2) + 0.6 * (1 - sh.cosCut)));
    return prof.search >= 6 ? [base * 0.75, base, base * 1.3, base * 1.7] : [base * 0.85, base, base * 1.35];
  }


  /**
   * A specialist's search: sample cue directions (and spin for the spin artist) in the real physics and keep the legal shot that pots in the
   * style they favour (bank, kick, combination / multi-pot, spin position, or all of them). Nothing is scripted: each candidate is a real simulation.
   */
  async _trickSearch(engine, rules, me, opp, cuePos, targetIds, style, prof, rng, tick) {
    const t0 = performance.now(), mode = rules.type === '9ball' ? '9ball' : '8ball', open = rules.phase === 'open';
    const spins = style === 'spin' ? [[0, 0.55], [0, -0.55], [0.5, 0.2], [-0.5, 0.2]] : style === 'all' ? [[0, 0], [0, 0.55]] : [[0, 0]];
    const speeds = style === 'spin' ? [2.6] : [3.4], bonus = { bank: 45, kick: 55, combo: 48, double: 65, triple: 80, spin: 35 };
    let best = null; const cx = cuePos ? cuePos.x : engine.cue.x, cy = cuePos ? cuePos.y : engine.cue.y, DG = Math.PI / 180;
    // candidate directions: round every target ball (to open banks, combinations and multi-pots) and at the mirror images of each target across the four rails (kicks)
    const direct = [], kicks = [];
    for (const id of targetIds) {
      const b = engine.byId[id]; if (!b || b.pocketed) continue;
      const base = Math.atan2(b.y - cy, b.x - cx); for (const d of [0, 3, -3, 6, -6, 9, -9, 12, -12]) direct.push(base + d * DG);
      for (const [mx, my] of [[b.x, -b.y], [b.x, 2 * TABLE.W - b.y], [-b.x, b.y], [2 * TABLE.L - b.x, b.y]]) { const m = Math.atan2(my - cy, mx - cx); for (const d of [0, 1.5, -1.5]) kicks.push(m + d * DG); }
    }
    const order = style === 'kick' ? [...kicks, ...direct] : style === 'all' ? [...kicks.filter((_, n) => n % 2 === 0), ...direct, ...kicks.filter((_, n) => n % 2)] : [...direct, ...kicks];
    for (const angle of order) {
      for (const sp of speeds) for (const [ox, oy] of spins) {
        if (performance.now() - t0 > 1600 || !(await tick())) return best;
        const sim = simulate(engine, rules, { angle, speed: sp, offsetX: ox, offsetY: oy, cueAt: cuePos }, null);
        const r = sim.result; if (r.foul || r.gameOver) continue;
        const legal = legalPots({ result: r, targetsBefore: targetIds, openTable: open, mode });
        if (!legal.length) continue;
        const a = analyseShot(sim.engine.events, legal);
        let seen = false, kick = false, rails = 0;
        for (const e of sim.engine.events) { if (e.type === 'ball' && (e.a === 0 || e.b === 0)) seen = true; else if (e.type === 'rail') { if (e.ball === 0 && !seen) kick = true; if (seen && e.ball === 0) rails++; } }
        const kind = a.multi || (a.combo ? 'combo' : kick ? 'kick' : a.bank ? 'bank' : null), spinTrick = Math.hypot(ox, oy) >= 0.4 && rails >= 1;
        const want = style === 'all' ? (kind || spinTrick) : style === 'bank' ? (kind === 'bank') : style === 'kick' ? (kind === 'kick') : style === 'combo' ? (kind === 'combo' || kind === 'double' || kind === 'triple') : style === 'spin' ? spinTrick : false;
        if (!want) continue; this._trickFound = (this._trickFound || 0) + 1;
        const sh = { id: legal[0], phat: 0.8, pocket: undefined };
        const E = this._score(sim, sh, true, me, opp, prof, rng) + (bonus[kind] || bonus.spin);
        if (!best || E > best.E) best = { sh, power: speedToPower(sp), spin: [ox, oy], angle, E, tag: 'trick', simPot: true };
      }
    }
    return best;
  }

  _score(sim, sh, pocketedTarget, me, opp, prof, rng) {
    const r = sim.result;
    if (r.gameOver) return r.gameOver.winner === me ? 1e5 : -1e5;
    let s = 0;
    const sigmaNext = 0.16 * DEG;
    if (r.foul) {
      s = -70 - (r.fouls.includes('SCRATCH') ? 30 : 0);
      return s + (prof.search === 0 ? rng() * 5 : 0);
    }
    if (r.continues) {
      const q = prof.search >= 3 ? nextShotQuality(sim.engine, sim.rules, me, sigmaNext) : 0.4;
      const extra = r.pocketed.filter((p) => p.id !== 0 && p.id !== sh.id).length;
      s = 55 + 80 * q + 12 * extra;
      if (!pocketedTarget) s -= 40;
      sim.Es = s;
      const p = sh.phat;
      s = p * s + (1 - p) * MISS_SCORE;
    } else {
      const oq = prof.search >= 3 ? nextShotQuality(sim.engine, sim.rules, opp, sigmaNext) : 0.5;
      s = -25 - 85 * oq;
    }
    // handing the opponent a ball is bad news
    for (const p of r.pocketed) if (p.id !== 0 && p.id !== 8 && sim.rules.groups[me] && ((p.id < 8) !== (sim.rules.groups[me] === 'solids'))) s -= 14;
    return s;
  }

  // -- ball in hand ----------------------------------------------------------------

  async _bestPlacement(engine, rules, me, targetIds, prof, rng, tick) {
    const kitchen = !!(rules.ballInHand && rules.ballInHand.kitchen);
    const sigma = REF_SIGMA;
    const cands = [];
    const base = nearestPlacement(engine, TABLE.headSpot.x, TABLE.headSpot.y, kitchen);
    cands.push(base);
    // positions lined up behind each (ball, pocket) for a straight-in shot
    const rough = findShots(engine, base.x, base.y, targetIds, sigma, { allowBlocked: true });
    for (const sh of rough.slice(0, 14)) {
      const b = engine.byId[sh.id];
      const geo = POCKET_GEO[sh.pocket];
      const ux = geo.aim[0] - b.x, uy = geo.aim[1] - b.y, d = Math.hypot(ux, uy) || 1;
      for (const back of [0.30, 0.55, 0.9]) {
        const x = sh.ghost.x - (ux / d) * back, y = sh.ghost.y - (uy / d) * back;
        if (validPlacement(engine, x, y, kitchen)) cands.push({ x, y });
      }
    }
    let best = base, bestV = -1;
    for (const p of cands) {
      if (!(await tick())) return base;
      const s = findShots(engine, p.x, p.y, targetIds, sigma);
      let v = 0;
      if (s.length) { v = s[0].phat + 0.15 * (s[1] ? s[1].phat : 0); }
      v += rng() * (prof.search === 0 ? 0.6 : 0.01);
      if (v > bestV) { bestV = v; best = p; }
    }
    return best;
  }

  // -- fallbacks -------------------------------------------------------------------

  /** No clean pot: nearest legal ball, firm enough to reach a rail. Weak players do this a lot. */
  async _fallback(engine, rules, me, cuePos, targetIds, prof, rng, tick, forced) {
    if (!targetIds.length) return null;
    if (prof.search > 0 && forced) {
      const safe = await this._safety(engine, rules, me, me === 1 ? 2 : 1, cuePos, targetIds, prof, rng, tick, !!rules.ballInHand);
      if (safe) return { angle: safe.angle, power: safe.power, offsetX: safe.spin[0], offsetY: safe.spin[1], calledPocket: rules.needsCall(me) ? this._callFor(rules, me, engine.byId[8]) : null };
    }
    let bestId = targetIds[0], bd = Infinity;
    for (const id of targetIds) {
      const b = engine.byId[id];
      const d = Math.hypot(b.x - cuePos.x, b.y - cuePos.y);
      if (d < bd) { bd = d; bestId = id; }
    }
    const b = engine.byId[bestId];
    const angle = Math.atan2(b.y - cuePos.y, b.x - cuePos.x) + (rng() - 0.5) * 0.06;
    return { angle, power: 0.34 + rng() * 0.22, offsetX: 0, offsetY: 0, calledPocket: rules.needsCall(me) ? this._callFor(rules, me, b) : null };
  }

  /** The pocket to call for the 8-ball: the forced last pocket if there is one, otherwise the nearest. */
  _callFor(rules, me, b) { const f = rules.forcedPocket ? rules.forcedPocket(me) : null; return f != null ? f : this._nearestPocket(b); }
  _nearestPocket(b) {
    let best = 0, bd = Infinity;
    for (const p of TABLE.pockets) { const d = Math.hypot(p.x - b.x, p.y - b.y); if (d < bd) { bd = d; best = p.index; } }
    return best;
  }

  /** Hit a legal ball softly so the opponent is left with little, or kick off a rail to escape a snooker. */
  async _safety(engine, rules, me, opp, cuePos, targetIds, prof, rng, tick, inHand) {
    let best = null;
    const consider = (shot, tag) => {
      const sim = simulate(engine, rules, { ...shot, cueAt: inHand ? cuePos : null }, rules.needsCall(me) ? this._callFor(rules, me, engine.byId[8]) : null);
      const r = sim.result;
      if (r.gameOver && r.gameOver.winner !== me) return;
      let E;
      if (r.foul) E = -80;
      else if (r.continues) E = 25 + 50 * nextShotQuality(sim.engine, sim.rules, me, 0.16 * DEG);
      else E = -10 - 95 * nextShotQuality(sim.engine, sim.rules, opp, 0.1 * DEG);
      if (r.gameOver) E = 1e5;
      if (!best || E > best.E) best = { E, angle: shot.angle, power: speedToPower(shot.speed), spin: [shot.offsetX || 0, shot.offsetY || 0], sh: { pocket: undefined }, tag };
    };
    const speeds = [0.7, 1.15, 1.8];
    // soft contact on each legal ball, varying where on the ball we aim
    for (const id of targetIds) {
      const b = engine.byId[id];
      const dx = b.x - cuePos.x, dy = b.y - cuePos.y, d = Math.hypot(dx, dy);
      if (d < TWO_R) continue;
      for (const off of [-0.8, -0.4, 0, 0.4, 0.8]) {
        const ang = Math.atan2(dy, dx) + Math.asin(Math.max(-0.99, Math.min(0.99, (off * 2 * R) / d)));
        for (const sp of speeds) {
          if (!(await tick())) return null;
          consider({ angle: ang, speed: sp, offsetX: 0, offsetY: 0 }, 'safety');
        }
      }
    }
    // kick shots: sweep every direction (only when no legal ball is directly reachable)
    if (!best || best.E < -60) {
      for (let a = 0; a < 360; a += 3) {
        if (!(await tick())) return null;
        for (const sp of [1.6, 3.2]) consider({ angle: a * DEG, speed: sp, offsetX: 0, offsetY: 0 }, 'kick');
      }
    }
    return best;
  }

  // -- execution error --------------------------------------------------------------

  _noisy(plan, prof, rng) {
    const out = { ...plan };
    let sigma = prof.sigma;
    if (plan.tolCue) {
      // easier-than-typical shots are executed a bit better, harder ones a bit worse
      const z = prof.z * clampN(Math.sqrt(plan.tolCue / REF_WINDOW), 0.6, 1.5);
      sigma = plan.tolCue / z;
    }
    out.angle = plan.angle + gaussian(rng) * sigma;
    out.power = Math.max(0.05, Math.min(1, plan.power * (1 + gaussian(rng) * prof.powerSigma)));
    return out;
  }

  async _think(prof, t0) {
    const left = prof.think - (performance.now() - t0);
    if (left > 0) await new Promise((res) => setTimeout(res, left));
  }
}
