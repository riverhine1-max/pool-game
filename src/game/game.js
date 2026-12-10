// Game controller: owns the engine, rules, input, the shot state machine and the HUD hooks.
//
// phases:  place -> aim -> striking -> rolling -> (resolve) -> place | aim -> ... -> over
// The human is player 1, the opponent is player 2 (AI).

import { Engine, powerToSpeed, speedToPower } from '../physics/engine.js';
import { evaluateChallenge } from '../progress/daily.js';
import { TABLE } from '../physics/table.js';
import { R, CUE } from '../physics/constants.js';
import { newRack, newRack9, mulberry32, RACK_SEED_8, RACK_SEED_9 } from '../rules/rack.js';
import { NineBall } from '../rules/nineBall.js';
import { Practice } from '../rules/practice.js';
import { EightBall, validPlacement, nearestPlacement, respotPosition } from '../rules/eightBall.js';
import { computeGuide } from '../render/guide.js';
import { AIClient } from '../ai/aiClient.js';
import { explosionHook, pullField, curveField, curvePath, planCurve, arcPath, autoCurve, curveArcField } from '../physics/powers.js';
import { flameStar, ghostCopies, pocketSwirl } from '../render/powerfx.js';
import { COLORS } from '../render/fx.js';
import { PowerSet } from './powers.js';
import { Ledger } from '../progress/ledger.js';
import { analyseShot, legalPots } from '../progress/shots.js';
import { captureMatch, decodeState } from './savegame.js';
import { powerStats, POWERS } from '../progress/data.js';

const REWIND_WINDOW = 4.0;                      // seconds the rewind button is held out before the next player moves
const cloneRules = (r) => Object.setPrototypeOf(structuredClone({ ...r }), Object.getPrototypeOf(r));

const STEP = 1 / 240;
const STRIKE_MS = 110;
const PULL_MAX = 0.32;

/** The numbers the results screen shows about the person's own play. */
export const freshStats = () => ({ shots: 0, hits: 0, pots: 0, bestShot: 0, run: 0, bestRun: 0, powers: 0, banks: 0, combos: 0 });

export class Game {
  /**
   * @param {object} deps { scene, audio, hud, storage }
   */
  constructor({ scene, audio, hud, settings }) {
    this.scene = scene; this.audio = audio; this.hud = hud; this.settings = settings;
    this.difficulty = 'medium';
    this.mode = '8ball';           // '8ball' | '9ball' | 'practice'
    this.raceTo = 3;
    this.names = ['RIVER', 'ALEX'];
    this.events = {};              // { onRackOver, onMatchOver } set by the screens
    this.score = [0, 0];
    this.poolMode = false; this.waveMode = false;
    this.water = null;
    this.aiTimer = null;
    this.running = false;
    this.rngSeed = (Math.random() * 2 ** 32) >>> 0;
    this.time = 0;
    this.effects = []; this.pocketAnims = [];
    this._ps = [{ english: { x: 0, y: 0 }, chalk: 100 }, { english: { x: 0, y: 0 }, chalk: 100 }];       // each player keeps their own english and chalk (see the accessors below)
    this.power = 0; this.charging = false;
    this.chargeT = 0; this.chargeSource = null; this.touchAiming = false; this.lastMouseAngle = null;
    this.mouseWorld = { x: 1, y: 0.6 };
    this.aim = 0; this.aimShown = 0; this.fine = 0; this.view3d = false;
    this.ghost = null;
    this.calledPocket = null; this.autoCall = true;
    this.cueAlpha = 1; this.cueGap = 0.012; this.cuePull = 0;
    this.strikeT = 0;
    this.phase = 'menu';
    this.owner = 1;            // whose shot it is (mirrors rules.current)
    this.ai = new AIClient();
    this.lastTs = 0;
    this.powers = [new PowerSet(), new PowerSet()];
    this.ledger = new Ledger(); this.matchStats = freshStats(); this.xpMatch = false; this.practice = false;
    this.rewind = null; this.rewindHold = false; this.rewindT = 0; this.rewindAnim = null; this._shot = null; this.shield = null;
    this._loop = this._loop.bind(this);
  }

  // ------------------------------------------------------------------ lifecycle

  /** Begin a match (or practice session). */
  startMatch({ mode = this.mode, difficulty = this.difficulty, raceTo = this.raceTo, hold = false, twoPlayer = this.twoPlayer, seed = null, powers = null, xp = false, challenge = null, aiStyle = null } = {}) {
    this.aiStyle = aiStyle;                       // a Midnight Rail specialist's favourite shot type ('bank' | 'spin' | 'combo' | 'kick' | 'all')
    this.challenge = challenge;                 // a Daily Challenge puzzle (played as a one-shot Practice table)
    this.hold = hold; this.twoPlayer = !!twoPlayer; this._freshPlayers();        // a new match: everyone starts at centre spin and full chalk
    // powers are chosen before the match and locked for its length
    if (powers) this.powers = [new PowerSet(powers[0] || []), new PowerSet(powers[1] || [])];
    this.practice = mode === 'practice';
    if (this.practice) for (const ps of this.powers) ps.free = true;            // Practice: every power, unlimited
    this.xpMatch = !!xp && !this.twoPlayer && mode !== 'practice';
    this.ledger = new Ledger(); this.matchStats = freshStats(); this.rewind = null; this.rewindHold = false; this.rewindAnim = null; this._shot = null; this.shield = null;
    this.effects = []; this.flashT0 = null; if (this.scene && this.scene.fx) this.scene.fx.clear(); if (this.audio) { this.audio.quiet = false; this.audio.suppressBallUntil = 0; }       // a restart or rematch clears every pending effect
    this._seed = seed ? (mode === '9ball' ? RACK_SEED_9 : RACK_SEED_8) : null;
    this.mode = mode; this.difficulty = difficulty; this.raceTo = raceTo;
    this.score = [0, 0];
    this.paused = false;
    this.matchOver = false; this._racked = false;
    this.newRack(1);
    if (!this.running) { this.running = true; this.lastTs = 0; requestAnimationFrame(this._loop); }
  }

  start(difficulty) { this.startMatch({ difficulty }); }   // kept for the older entry points

  // ------------------------------------------------------------------ shot replay

  _snapFrame() {
    const a = new Float32Array(16 * 7);
    for (const b of this.engine.balls) { const o = b.id * 7; a[o] = b.x; a[o + 1] = b.y; a[o + 2] = b.qw; a[o + 3] = b.qx; a[o + 4] = b.qy; a[o + 5] = b.qz; a[o + 6] = b.pocketed ? 1 : 0; }
    return a;
  }

  /** Is this shot worth a replay (Settings > Shot Replays)? Returns { title, sub } or null. */
  _replayInfo(result, prevPlayer) {
    const mode = this.settings.get('replays') || 'big';
    const sh = this._shot, a = sh && sh.analysis;
    if (mode === 'off' || !a || !this._rec || this.challenge || result.gameOver || result.cleared || result.foul) return null;
    if (!(this.twoPlayer || prevPlayer === 1)) return null;                   // only your own shots (or either person in Two Players)
    const n = a.pots.length;
    const big = a.multi || a.bank || a.combo || n >= 2;
    if (!(mode === 'all' ? n > 0 : big)) return null;
    const title = a.multi === 'triple' ? 'TRIPLE POCKET' : a.multi === 'double' ? 'DOUBLE POCKET' : a.bank ? 'BANK SHOT' : a.combo ? 'COMBINATION' : 'NICE SHOT';
    const xp = this.xpMatch && prevPlayer === 1 && a.xp ? ` · +${a.xp} XP` : '';
    return { title: a.bank && a.multi ? `${title} · BANK` : title, sub: `${n} BALL${n === 1 ? '' : 'S'}${xp}` };
  }

  startReplay(info) {
    const rec = this._rec, ui = this.replayUI;
    if (!rec || !ui || !ui.root || rec.frames.length < 8) return false;
    const hit = rec.events.find((e) => e.type === 'ball'), lastP = [...rec.events].reverse().find((e) => e.type === 'pocket');
    const end = rec.frames[rec.frames.length - 1].t;
    const t0 = Math.max(0, (hit ? hit.rt : 0) - 0.7), t1 = Math.min(end, Math.max(t0 + 1.5, (lastP ? lastP.rt : end) + 1.1));
    if (!this._clipPlayback && this.events.onReplayStart) this.events.onReplayStart(rec, info);           // the Replay Theater keeps every replay-worthy shot
    this._rp = { rec, t0, t1, t: t0, speed: 0.5, paused: false, ended: false, endAt: 0, ei: 0, final: this.engine.balls.map((b) => ({ ...b })), info };
    this.phase = 'replay'; this.audio.setRolling(0); this.hud.show(false); this.pocketAnims = []; this.effects = [];
    ui.show(info, this);
    this._applyReplay(t0, true);
    return true;
  }

  /** Put the balls where they were `t` seconds into the shot. */
  _applyReplay(t, reset = false) {
    const r = this._rp, fr = r.rec.frames; let lo = 0, hi = fr.length - 1;
    while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (fr[mid].t <= t) lo = mid; else hi = mid; }
    const A = fr[lo], B = fr[Math.min(fr.length - 1, lo + 1)], k = B.t > A.t ? Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))) : 0;
    for (const b of this.engine.balls) {
      const o = b.id * 7;
      b.x = A.s[o] + (B.s[o] - A.s[o]) * k; b.y = A.s[o + 1] + (B.s[o + 1] - A.s[o + 1]) * k;
      let qw = A.s[o + 2] + (B.s[o + 2] - A.s[o + 2]) * k, qx = A.s[o + 3] + (B.s[o + 3] - A.s[o + 3]) * k, qy = A.s[o + 4] + (B.s[o + 4] - A.s[o + 4]) * k, qz = A.s[o + 5] + (B.s[o + 5] - A.s[o + 5]) * k;
      const n = 1 / (Math.hypot(qw, qx, qy, qz) || 1); b.qw = qw * n; b.qx = qx * n; b.qy = qy * n; b.qz = qz * n;
      b.vx = 0; b.vy = 0; b.pocketed = A.s[o + 6] > 0.5;
    }
    // sounds and pocket drops for the moments we have just passed
    const evs = r.rec.events;
    if (reset) { r.ei = evs.findIndex((e) => e.rt >= t); if (r.ei < 0) r.ei = evs.length; this.pocketAnims = []; return; }
    while (r.ei < evs.length && evs[r.ei].rt <= t) {
      const ev = evs[r.ei++];
      if (ev.type === 'ball') this.audio.play('ball', { speed: (ev.speed || 1) * 0.8 });
      else if (ev.type === 'rail') this.audio.play('rail', { speed: (ev.speed || 1) * 0.8 });
      else if (ev.type === 'pocket') {
        this.audio.play('pocket', { speed: ev.speed });
        const b = this.engine.byId[ev.ball]; if (b) this.pocketAnims.push({ ball: { ...b }, x: ev.x, y: ev.y, pocket: ev.pocket, vx: ev.vx || 0, vy: ev.vy || 0, t0: this.time, dur: 0.5 / r.speed });
      }
    }
  }

  _tickReplay(dt) {
    const r = this._rp; if (!r) return;
    this.pocketAnims = this.pocketAnims.filter((a) => this.time - a.t0 < a.dur);
    if (!r.paused && !r.ended) {
      r.t = Math.min(r.t1, r.t + dt * r.speed);
      this._applyReplay(r.t);
      if (r.t >= r.t1) { r.ended = true; r.endAt = this.time; }
    }
    // after the last frame the replay HOLDS on its final frame, however long: only an explicit Continue (or a click on the table) carries on
    if (this.replayUI) this.replayUI.update({ k: (r.t - r.t0) / (r.t1 - r.t0), speed: r.speed, paused: r.paused, ended: r.ended });
  }

  /** Skip to the held end of the replay (never straight back into live play). */
  replaySkip() { const r = this._rp; if (!r || r.ended) return; r.t = r.t1; this._applyReplay(r.t, true); r.ended = true; r.endAt = this.time; r.paused = false; }
  /** Is a screen point on the table (inside the cushions)? */
  replayTableHit(x, y) { const p = this.scene.toWorld(x, y); return !!p && p.x >= 0 && p.x <= TABLE.L && p.y >= 0 && p.y <= TABLE.W; }
  replayAgain() { const r = this._rp; if (!r) return; r.t = r.t0; r.ended = false; r.paused = false; this._applyReplay(r.t, true); }
  replayTogglePause() { const r = this._rp; if (!r) return; if (r.ended) { this.replayAgain(); return; } r.paused = !r.paused; }
  replaySpeed() { const r = this._rp; if (!r) return; const s = [0.25, 0.5, 1]; r.speed = s[(s.indexOf(r.speed) + 1) % s.length]; }
  replaySeek(k) { const r = this._rp; if (!r) return; r.t = r.t0 + k * (r.t1 - r.t0); r.ended = false; r.paused = true; this._applyReplay(r.t, true); }
  replayStep(d) { const r = this._rp; if (!r) return; r.paused = true; r.ended = false; r.t = Math.max(r.t0, Math.min(r.t1, r.t + d / 30)); this._applyReplay(r.t, true); }

  replayFinish() {
    const r = this._rp; if (!r) return;
    if (this._clipPlayback && this.events.onClipEnd) { this._rp = null; this._rec = null; this.pocketAnims = []; if (this.replayUI) this.replayUI.hide(); this.events.onClipEnd(); return; }       // a Theater clip: back to the theater, never into live play
    for (const sv of r.final) Object.assign(this.engine.byId[sv.id], sv);          // the table goes back exactly as the shot left it
    this._rp = null; this._rec = null; this.pocketAnims = [];
    if (this.replayUI) this.replayUI.hide();
    this.hud.show(true);
    this.phase = 'resolve'; this.resolveT = 0.15;
  }

  // ------------------------------------------------------------------ save & resume

  /** The match as data, or null when there is nothing worth saving (Practice, a challenge, between racks, mid-shot). */
  snapshotMatch() {
    if (!this.running || !this.engine || !this.rules || this.challenge || this.mode === 'practice' || this.over || this.hold || this.matchOver) return null;
    if (this.phase !== 'aim' && this.phase !== 'place') return null;
    return captureMatch(this);
  }

  /** Rebuild a saved match: the same rack, score, rules, powers and XP so far, at the start of the saved turn. */
  restoreMatch(d) {
    this.challenge = null; this.hold = true; this.twoPlayer = !!d.twoPlayer; this._freshPlayers();
    this.powers = d.powers.map((p) => { const ps = new PowerSet(p.list); ps.restore(p.snap); return ps; });
    this.practice = false; this.xpMatch = !!d.xp;
    this.ledger = Object.assign(new Ledger(), { items: d.ledger.items || [], shot: d.ledger.shot || 0, oppPots: d.ledger.oppPots || 0, myPots: d.ledger.myPots || 0 });
    this.matchStats = { ...freshStats(), ...(d.stats || {}) };
    this.rewind = null; this.rewindHold = false; this.rewindAnim = null; this._shot = null; this.shield = d.shield && Array.isArray(d.shield.ids) ? { ids: [...d.shield.ids], owner: d.shield.owner, tier: d.shield.tier || 1, t0: 0 } : null; this._rp = null; this._rec = null;
    this.effects = []; this.flashT0 = null; if (this.scene && this.scene.fx) this.scene.fx.clear();
    this.mode = d.mode; this.difficulty = d.difficulty; this.raceTo = d.raceTo; this.score = [...d.score]; this.lastBreaker = d.lastBreaker || 1;
    this.names = [...d.names];
    this.paused = false; this.matchOver = false; this._seed = null;
    this.engine = new Engine(TABLE, { trackOrientation: true });
    for (const b of d.balls) {
      const ball = this.engine.addBall(b.id, b.x, b.y);
      ball.pocketed = !!b.pocketed; ball.pocket = b.pocket == null ? -1 : b.pocket;
      if (b.qw != null) { ball.qw = b.qw; ball.qx = b.qx; ball.qy = b.qy; ball.qz = b.qz; }
    }
    const rules = decodeState(d.rules);
    this.rules = Object.setPrototypeOf(rules, (d.mode === '9ball' ? NineBall : EightBall).prototype);
    this.rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
    this._applyModeToEngine();
    this.pocketAnims = []; this.calledPocket = null; this.power = 0; this.charging = false; this.cuePull = 0; this.cueAlpha = 1; this.shotEvents = []; this.over = null;
    this.hud.reset(this);
    this.beginTurn({ intro: false });
    if (typeof d.aim === 'number' && isFinite(d.aim) && this.phase === 'aim' && this.humanTurn()) this.aim = d.aim;
    if (!this.running) { this.running = true; this.lastTs = 0; requestAnimationFrame(this._loop); }
  }

  /** Daily Challenge: set the puzzle up again for the next attempt. */
  retryChallenge() { this.newRack(1); this.hud.turn(this, {}); }

  /** Next rack of the same match: the breaker alternates. */
  nextRack() { this.newRack(this.lastBreaker === 1 ? 2 : 1); }

  newRack(breaker) {
    this.lastBreaker = breaker;
    clearTimeout(this.aiTimer);
    this.ai.cancel();
    const rng = mulberry32(this._seed != null ? this._seed : (Math.random() * 2 ** 32) >>> 0);
    this._seed = null;                                   // only the first rack of a match is fixed
    this.rng = rng;
    if (this.mode === '9ball') { this.engine = newRack9(TABLE, rng, { trackOrientation: true }); this.rules = new NineBall({ breaker }); }
    else if (this.mode === 'practice' && this.challenge) {
      const c = this.challenge; this.engine = new Engine(TABLE, { trackOrientation: true });
      this.engine.addBall(0, c.cue[0], c.cue[1]); for (const [id, x, y] of c.balls) this.engine.addBall(id, x, y);
      this.rules = new Practice(); this.rules.ballInHand = null;
    }
    else if (this.mode === 'practice') { this.engine = newRack(TABLE, rng, { trackOrientation: true }); this.rules = new Practice(); this.rules.ballInHand = null; }
    else { this.engine = newRack(TABLE, rng, { trackOrientation: true }); this.rules = new EightBall({ breaker }); this.rules.lastPocketRule = this.rules.breakEightWins = this.settings.get('lastPocket') !== false; }       // "bar rules" (Settings, on by default): last pocket, and the 8 on the break wins
    this._applyModeToEngine();
    this.effects = []; this.pocketAnims = [];
    this.calledPocket = null;
    this.power = 0; this.charging = false;
    this.cuePull = 0; this.cueAlpha = 1;
    this.shotEvents = [];
    this.over = null;
    this.shield = null; this.rewind = null; this.rewindHold = false; this._shot = null; this.lastResult = null; this.ghost = null;       // nothing from the last rack carries over
    // every rack (every game of a race) starts with the powers fresh: uses back, rests back, nothing armed
    const had = this._racked; this._racked = true;
    this.powers = this.powers.map((ps) => { const n = new PowerSet(ps.slots.map((x) => ({ id: x.id, tier: x.tier, builtIn: x.builtIn }))); n.free = ps.free; return n; });
    this._powersRefreshed = !!had && this.powers.some((ps) => ps.slots.length);
    this.hud.reset(this);
    if (this._powersRefreshed) { this._powersRefreshed = false; this.hud.toast('POWERS REFRESHED', 'good', 'A NEW GAME: EVERY POWER IS READY AGAIN'); }
    this.beginTurn({ intro: true });
  }

  restartMatch() { this.startMatch({ challenge: this.challenge }); }

  /** Whose turn it is, and whether a person (not the computer) is taking it. */
  _aiTurn() { return !this.twoPlayer && this.mode !== 'practice' && this.rules.current === 2; }
  humanTurn() { return this.twoPlayer || this.rules.current === 1; }

  setDifficulty(d) {
    this.difficulty = d;
    if (this.rules && this._aiTurn() && this.phase === 'aim') { this.ai.cancel(); this._scheduleAI(); }
  }

  // ------------------------------------------------------------------ modes (Pool Pool / Wavepool)

  setModes({ pool, wave }) {
    this.poolMode = pool; this.waveMode = wave;
    this._applyModeToEngine();
    if (this.water) this.water.configure(pool, wave);
  }

  _applyModeToEngine() {
    if (!this.engine) return;
    this.engine.drag = this.poolMode ? 0.55 : 0;
    this.engine.forceField = this.waveMode && this.water ? (b) => this.water.force(b, this.engine.time) : null;
  }

  // ------------------------------------------------------------------ turns

  beginTurn({ intro = false } = {}) {
    const r = this.rules;
    this.owner = r.current;
    if (this.hud) { this.hud.english(this); this.hud.chalk(this); }                    // the pad and the chalk meter show the player who is up now
    const inHand = r.ballInHand;
    // ball in hand: make sure the cue ball is on the table
    const cue = this.engine.cue;
    if (cue.pocketed) {
      cue.pocketed = false; cue.pocket = -1;
      cue.vx = cue.vy = cue.wx = cue.wy = cue.wz = 0;
      const p = nearestPlacement(this.engine, TABLE.headSpot.x, TABLE.headSpot.y, !!(inHand && inHand.kitchen));
      cue.x = p.x; cue.y = p.y;
    }
    this.pushOutArmed = false; if (this.hud && this.hud.pushOut) this.hud.pushOut(this);
    this.calledPocket = null; this.autoCall = true;
    { const fp = r.forcedPocket ? r.forcedPocket(r.current) : null; if (fp != null) { this.calledPocket = fp; this.autoCall = false; } }          // last-pocket rule: the 8-ball's pocket is already decided
    this.power = 0; this.cuePull = 0; this.cueAlpha = 1; this.strikeT = 0;
    this.charging = false;
    this.fine = 0;
    this.shotEvents = [];
    this.engine.events.length = 0;
    this.hud.power(this);

    if (inHand && this.humanTurn()) {                    // ball in hand: a human places it (both players in two-player, not just the first)
      this.phase = 'place';
      const p = nearestPlacement(this.engine, cue.x, cue.y, !!inHand.kitchen);
      this.ghost = { x: p.x, y: p.y, valid: true };
      cue.x = p.x; cue.y = p.y;
    } else if (inHand) {
      this.phase = 'aim';  // the AI places the cue ball itself when it thinks
      this.ghost = null;
    } else {
      this.phase = 'aim';
      this.ghost = null;
    }
    this.aim = this._defaultAim();
    if (this.phase === 'aim' && this.humanTurn() && this.mouseWorld) { const a = this._angleTo(this.mouseWorld.x, this.mouseWorld.y); if (a !== null) this.aim = a; }      // the stick comes up pointing where the pointer already is, not at a default it then has to jump from
    this.aimShown = this.aim; this.cueAlpha = 0; this.cueRamp = true;                                                                                                    // and fades in rather than appearing
    // Second Chance: when the turn passes, hold the next player back for a few seconds so the rewind can be used
    if (this.rewind && this.rewind.player !== this.owner && !this.rewindHold && !this.hold) { this.rewindHold = true; this.rewindT = REWIND_WINDOW; }
    this.hud.turn(this, { intro });
    this.hud.powers(this); this.hud.rewind(this);
    if (this.events.onTurnStart) this.events.onTurnStart();                 // Save & Resume: the table is at rest and it is somebody's turn
    if (this.owner === 2) this._scheduleAI();
  }

  _defaultAim() {
    const c = this.engine.cue;
    const t = this.rules.targets(this.owner).map((id) => this.engine.byId[id]).filter((b) => b && !b.pocketed);
    if (!t.length) return 0;
    let best = t[0], bd = Infinity;
    for (const b of t) { const d = Math.hypot(b.x - c.x, b.y - c.y); if (d < bd) { bd = d; best = b; } }
    return Math.atan2(best.y - c.y, best.x - c.x);
  }

  /** The camera has landed: unlock input and let the opponent move if it is their turn. */
  release() {
    this.hold = false;
    if (this.events.onTurnStart) this.events.onTurnStart();
    this.hud.turn(this, {});
    if (this.rules && this._aiTurn() && this.phase === 'aim') this._scheduleAI();
  }

  /** Advance the simulation without drawing (used by automated tests on slow renderers). */
  fastForward(seconds, step = 1 / 30) { for (let t = 0; t < seconds; t += step) { this.time += step; this._update(step); } }

  /** Spin and chalk belong to whoever is shooting: in a two-player game each player keeps their own, and the opponent's AI settings never leak into yours. */
  get english() { return this._ps[(this.owner || 1) - 1].english; }
  set english(v) { this._ps[(this.owner || 1) - 1].english = v; }
  get chalk() { return this._ps[(this.owner || 1) - 1].chalk; }
  set chalk(v) { this._ps[(this.owner || 1) - 1].chalk = v; }
  _freshPlayers() { this._ps = [{ english: { x: 0, y: 0 }, chalk: 100 }, { english: { x: 0, y: 0 }, chalk: 100 }]; }

  stop() { this.view3d = false; if (this._rp) { this._rp = null; if (this.replayUI) this.replayUI.hide(); } this._rec = null; this.effects = []; this.flashT0 = null; if (this.audio) this.audio.quiet = false; this.running = false; clearTimeout(this.aiTimer); this.ai.cancel(); this.hud.thinking(false); }

  _scheduleAI() {
    if (this.hold || this.rewindHold) return;
    clearTimeout(this.aiTimer);
    this.aiTimer = setTimeout(() => this._runAI(), 650);
  }

  async _runAI() {
    if (this.phase !== 'aim' || !this._aiTurn()) return;
    const token = ++this._aiToken || (this._aiToken = 1);
    this.hud.thinking(true, this.names[1]);
    const plan = await this.ai.choose({
      engine: this.engine, rules: this.rules, difficulty: this.difficulty, assist: this.settings.get('aimAssist') || 'normal', rng: this.rng, style: this.aiStyle || null,
      calledPocketFor8: (p) => { this.calledPocket = p; },
    });
    this.hud.thinking(false);
    if (this.phase !== 'aim' || !this._aiTurn() || !plan) return;
    await this._aiPerform(plan);
  }

  /** Visibly place the cue ball, line up, pull back and strike - the way a person would. */
  async _aiPerform(plan) {
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const cue = this.engine.cue;
    if (plan.placement) {
      cue.x = plan.placement.x; cue.y = plan.placement.y;
      this.engine.cue.pocketed = false;
      this.audio.play('place');
      await wait(450);
      this.rules.ballInHand = null;
    }
    this.calledPocket = plan.calledPocket != null ? plan.calledPocket : null;
    this._aiPower(plan);
    // swing the cue round to the line
    const from = this.aim, to = plan.angle;
    let d = to - from; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    const t0 = performance.now(), dur = 550 + Math.min(700, Math.abs(d) * 500);
    this.english = { x: plan.offsetX / CUE.maxOffset, y: -plan.offsetY / CUE.maxOffset };
    this.hud.english(this);
    while (performance.now() - t0 < dur) {
      if (this.phase !== 'aim') return;
      const k = (performance.now() - t0) / dur;
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      this.aim = from + d * e;
      await wait(16);
    }
    this.aim = to;
    // a couple of practice strokes proportional to power
    const target = 0.08 + plan.power * 0.24;
    for (let i = 0; i < 2; i++) {
      for (const k of [0.4, 0.15]) { this.cuePull = target * k; await wait(160); if (this.phase !== 'aim') return; }
    }
    this.cuePull = target;
    this.power = plan.power;
    this.hud.power(this);
    await wait(260);
    if (this.phase !== 'aim') return;
    this._fire({ angle: plan.angle, power: plan.power, offsetX: plan.offsetX, offsetY: plan.offsetY, fromAI: true });
  }

  // ------------------------------------------------------------------ human input

  get canAct() { return this.phase === 'aim' && this.humanTurn() && !this.over && !this.hold && !this.rewindHold; }

  // Controls
  //   mouse : the cue follows the pointer. HOLD the button to charge (power ramps up, aim is
  //           locked so reaching for anything can't move it), RELEASE to shoot. Shift = precise aim.
  //   touch : DRAG on the table to aim, then hold SHOOT (or drag the power bar).
  _angleTo(x, y) {
    const c = this.engine.cue;
    return Math.hypot(x - c.x, y - c.y) > 0.02 ? Math.atan2(y - c.y, x - c.x) : null;
  }

  pointerMove(x, y, { shift = false, touch = false } = {}) {
    this.mouseWorld = { x, y };
    if (this.phase === 'place' && this.humanTurn()) {
      const kitchen = !!(this.rules.ballInHand && this.rules.ballInHand.kitchen);
      this.ghost = { x, y, valid: validPlacement(this.engine, x, y, kitchen) };
      return;
    }
    if (!this.canAct || this.charging) return;       // aim is locked while charging
    const a = this._angleTo(x, y);
    if (a === null) return;
    if (touch) { if (this.touchAiming) this.aim = a; return; }
    if (shift && this.lastMouseAngle != null) {
      let d = a - this.lastMouseAngle;
      while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      this.aim += d * 0.12;                          // precision: 8x finer than the mouse
    } else this.aim = a;
    this.lastMouseAngle = a;
  }

  /** Accept the cue ball where the ghost is (or the nearest legal spot). */
  placeCue(x, y) {
    const kitchen = !!(this.rules.ballInHand && this.rules.ballInHand.kitchen);
    if (!validPlacement(this.engine, x, y, kitchen)) { this.audio.play('deny'); this.hud.toast('CAN\'T PLACE THERE', 'foul'); return; }
    this.engine.cue.x = x; this.engine.cue.y = y;
    this.rules.ballInHand = null; this.ghost = null;
    this.phase = 'aim';
    this.aim = this._defaultAim();
    this.aimShown = this.aim; this.cueAlpha = 0; this.cueRamp = true;
    this.lastMouseAngle = null;
    this.audio.play('place');
    this.hud.turn(this, {});
  }

  /** Space / Enter while placing: keep the cue ball where it is. */
  acceptPlacement() {
    if (this.phase !== 'place' || !this.humanTurn()) return;
    const kitchen = !!(this.rules.ballInHand && this.rules.ballInHand.kitchen);
    const c = this.engine.cue;
    const p = nearestPlacement(this.engine, this.ghost ? this.ghost.x : c.x, this.ghost ? this.ghost.y : c.y, kitchen);
    this.placeCue(p.x, p.y);
  }

  pointerDown(x, y, button, { touch = false } = {}) {
    this.audio.unlock();
    if (this.phase === 'place' && this.humanTurn()) { this.placeCue(x, y); return; }
    if (!this.canAct) return;
    const ps = this.powers[this.owner - 1];
    if (button === 2) { this.cancelCharge(); if (ps.armed) { ps.disarm(); this.hud.powers(this); } return; }
    if (ps.armed && (ps.needsTarget() || ps.armed === 'curve') && this._pickTarget(ps, x, y)) return;
    // while the 8-ball must be called, clicking near a pocket picks it
    if (this.rules.needsCall(this.owner)) {
      const fp = this.rules.forcedPocket ? this.rules.forcedPocket(this.owner) : null;
      for (const p of TABLE.pockets) {
        if (fp != null && Math.hypot(p.x - x, p.y - y) < 0.12) { this.audio.play('deny'); this.hud.toast('LAST POCKET', 'warn', 'THE 8-BALL MUST GO IN THE SAME POCKET AS YOUR LAST BALL'); return; }
        if (Math.hypot(p.x - x, p.y - y) < 0.12) { this.calledPocket = p.index; this.autoCall = false; this.audio.play('tick'); this.hud.turn(this, {}); return; }
      }
    }
    if (touch) { this.touchAiming = true; const a = this._angleTo(x, y); if (a !== null) this.aim = a; return; }
    this.chargeStart('mouse');
  }

  pointerUp({ touch = false } = {}) {
    if (touch) { this.touchAiming = false; return; }
    if (this.charging && this.chargeSource === 'mouse') this.chargeEnd();
  }

  nudgeAim(delta) { if (this.canAct && !this.charging) this.aim += delta; }

  /** 3D aim view: sideways pointer movement turns the aim (to the right turns the view right). Shift = fine. */
  aimDrag(dx, fine = false) { if (this.canAct && !this.charging) this.aim -= dx * (fine ? 0.00035 : 0.0022); }

  /** Set the power directly (power meter / keyboard) and move the cue back to match. */
  setPower(p) {
    if (!this.canAct) return;
    this.power = Math.max(0, Math.min(1, p));
    this.cuePull = this.power * PULL_MAX;
    this.hud.power(this);
  }
  releasePower() {
    if (!this.canAct) return;
    if (this.power > 0.035) this._fire({ angle: this.aim, power: this.power });
    else this.setPower(0);
  }

  // SHOOT button / Space / mouse hold: power ramps up while held; release to shoot.
  chargeStart(source = 'button') {
    this.audio.unlock();
    if (!this.canAct || this.charging) return;
    this.charging = true; this.chargeSource = source; this.chargeT = 0; this.power = 0;
    this.hud.clearToast(); this.hud.coach(this);
  }
  chargeEnd() {
    if (!this.charging) return;
    this.charging = false;
    const held = this.chargeT, pw = this.power;
    if (this.canAct && held > 0.14 && pw > 0.04) this._fire({ angle: this.aim, power: pw });
    else {
      this.power = 0; this.cuePull = 0; this.hud.power(this);
      if (this.canAct) this.hud.toast('HOLD TO CHARGE', '', 'RELEASE TO SHOOT');
    }
    this.hud.coach(this);
  }
  cancelCharge() {
    this.charging = false; this.power = 0; this.cuePull = 0;
    this.hud.power(this); this.hud.coach(this);
  }

  setEnglish(x, y) {
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    this.english = { x, y };
  }

  /** Step the spin by a little (the 3D view's keys): dy < 0 is top / follow, dy > 0 is bottom / draw. */
  nudgeEnglish(dx, dy) { if (!this.canAct) return; this.setEnglish(this.english.x + dx, this.english.y + dy); this.hud.english(this); }

  /** 9-ball: declare a push out for the second shot of the rack (wrong ball first and no rail after contact are not fouls for it). */
  togglePushOut() {
    if (!this.canAct || !this.rules.pushOutAvailable || !this.rules.pushOutAvailable()) { this.audio.play('deny'); return; }
    this.pushOutArmed = !this.pushOutArmed; this.audio.play('tick');
    this.hud.toast(this.pushOutArmed ? 'PUSH OUT' : 'PUSH OUT OFF', this.pushOutArmed ? 'good' : '', this.pushOutArmed ? 'THIS SHOT HAS NO WRONG-BALL OR RAIL FOUL · THE OTHER PLAYER CHOOSES WHO SHOOTS NEXT' : ''); this.hud.pushOut(this);
  }

  chalkUp() { this.chalk = 100; this.audio.play('chalk'); this.hud.chalk(this); }

  // ------------------------------------------------------------------ shooting

  _fire({ angle, power, offsetX, offsetY, fromAI = false }) {
    if (this.phase !== 'aim') return;
    const human = !fromAI;
    if (human) {                                                       // a power that needs a pick cannot be fired half-chosen: the shot waits, nothing is spent
      const p0 = this.powers[this.owner - 1];
      const why = p0.armed === 'pull' && p0.target == null ? 'PICK A POCKET FIRST: CLICK ONE OF THE GLOWING POCKETS' : p0.armed === 'swap' && p0.targets.length < 2 ? 'PICK TWO BALLS FIRST' : p0.armed === 'shield' && !p0.targets.length ? 'PICK A BALL TO PROTECT FIRST' : null;
      if (why) { this.audio.play('deny'); this.hud.toast(POWERS[p0.armed].name.toUpperCase(), 'warn', why); this.cancelCharge(); return; }
    }
    let ox = offsetX, oy = offsetY;
    if (ox === undefined) { ox = this.english.x * CUE.maxOffset; oy = -this.english.y * CUE.maxOffset; }
    let a = angle, p = power, miscue = false;

    if (human) {
      const off = Math.hypot(this.english.x, this.english.y);
      const risk = Math.max(0, off - 0.6) * 0.5 * (1.5 - this.chalk / 100 * 1.2) + (this.chalk < 20 ? 0.05 * off : 0);
      if (Math.random() < risk) {
        miscue = true;
        a += (Math.random() < 0.5 ? -1 : 1) * (0.03 + Math.random() * 0.1);
        p *= 0.55;
      }
      this.chalk = Math.max(0, this.chalk - (3 + 7 * off));
      this.hud.chalk(this);
    }

    // 8-ball must be called: auto-pick the pocket the aim line points at if the player didn't click one
    if (this.rules.needsCall(this.owner) && this.calledPocket == null) this.calledPocket = this._autoCallPocket(a);
    { const fp = this.rules.forcedPocket ? this.rules.forcedPocket(this.owner) : null; if (fp != null) this.calledPocket = fp; }

    this._pushOutShot = human && this.pushOutArmed && !!(this.rules.pushOutAvailable && this.rules.pushOutAvailable()); this.pushOutArmed = false; if (this.hud.pushOut) this.hud.pushOut(this);
    // what this shot is: its snapshot (for Second Chance), the power it spends, and what counted as legal beforehand
    const ps = this.powers[this.owner - 1];
    const snap = this._takeSnapshot();
    if (human && ps.armed && ps.needsTarget() && !ps.armedReady()) this.hud.toast(POWERS[ps.armed].name.toUpperCase(), 'warn', ps.armed === 'swap' ? 'PICK TWO BALLS FIRST: POWER KEPT' : ps.armed === 'shield' ? 'PICK A BALL FIRST: POWER KEPT' : 'NO BALL IN YOUR LINE: POWER KEPT');
    const used = ps.commit();
    if (used && used.id === 'shield') { this.shield = { ids: used.targets.slice(), owner: this.owner, tier: used.tier, t0: this.time }; this.audio.play('shieldup'); if (this.scene.fx) for (const id of this.shield.ids) { const b = this.engine.byId[id]; if (b) this.scene.fx.shieldUp(b.x, b.y); } }
    this._shot = {
      player: this.owner, used, idx: this.ledger.beginShot(), snap, paths: Object.fromEntries(this.engine.balls.filter((x) => !x.pocketed).map((x) => [x.id, [{ x: x.x, y: x.y }]])),
      targets: this.rules.targets(this.owner).slice(), openTable: this.rules.phase === 'open' || this.rules.phase === 'break', brk: this.rules.phase === 'break', angle: a,
    };
    this.rewind = null; this.rewindHold = false; this.hud.rewind(this);
    if (used) this.hud.toast(POWERS[used.id].name.toUpperCase(), 'good');
    this.hud.powers(this);

    this.phase = 'striking';
    this.strikeT = 0; this.cueAlpha = 1; this.cueRamp = false; this.aimShown = this.aim;
    if (human) this.settings.set('shots', (this.settings.get('shots') || 0) + 1);
    this._strikeEnglish = Math.hypot(ox, oy) / CUE.maxOffset;
    this._pending = { angle: a, power: p, offsetX: ox, offsetY: oy, miscue, speed: powerToSpeed(p) };
    this.charging = false;
    this.hud.setLocked(true);
  }

  _autoCallPocket(angle) {
    const g = computeGuide(this.engine, angle);
    const eight = this.engine.byId[8];
    if (!g || g.type !== 'ball' || g.ballId !== 8 || !eight) {
      // fall back: pocket closest to the 8
      let best = 0, bd = Infinity;
      for (const p of TABLE.pockets) { const d = Math.hypot(p.x - (eight ? eight.x : 0), p.y - (eight ? eight.y : 0)); if (d < bd) { bd = d; best = p.index; } }
      return best;
    }
    let best = 0, bs = -Infinity;
    for (const p of TABLE.pockets) {
      const dx = p.x - eight.x, dy = p.y - eight.y, dn = Math.hypot(dx, dy) || 1;
      const s = (dx * g.objDir.x + dy * g.objDir.y) / dn - dn * 0.05;
      if (s > bs) { bs = s; best = p.index; }
    }
    return best;
  }

  _executeStrike() {
    this._cueAt = { x: this.engine.cue.x, y: this.engine.cue.y };            // where the stick met the ball
    { // how far the stick may follow through: further on a hard hit, but never into a ball standing just ahead of it
      const c = this.engine.cue, ang = this._pending.angle, dx = Math.cos(ang), dy = Math.sin(ang), hard = Math.min(1, this._pending.speed / 6);
      let F = 0.04 + 0.09 * hard;
      for (const b of this.engine.balls) { if (b === c || b.pocketed) continue; const rx = b.x - c.x, ry = b.y - c.y, along = rx * dx + ry * dy, side = Math.abs(rx * dy - ry * dx); if (along > 0 && side < 2 * R) F = Math.min(F, Math.max(0.012, along - 0.008)); }
      this._cueFollow = F;
    }
    const s = this._pending;
    const eng = this.engine;
    eng.events.length = 0;
    this._installPower(eng);
    if (this._shot && this._shot.used && this._shot.used.id === 'explosion') { this._shot.ember = { kind: 'ember', pts: [], t0: this.time, dur: 0.8 }; this.effects.push(this._shot.ember); }
    eng.strike({ angle: s.angle, speed: s.speed, offsetX: s.offsetX, offsetY: s.offsetY, squirt: false });
    this.audio.play('cue', { power: Math.min(1, s.speed / CUE.maxSpeed), miscue: s.miscue });
    if (s.miscue) this.hud.toast('MISCUE', 'warn');
    // chalk puff
    const c = eng.cue, parts = [];
    for (let i = 0; i < 7; i++) parts.push({ vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, r: 1.2 + Math.random() * 1.8 });
    this.effects.push({ kind: 'chalk', x: c.x - Math.cos(s.angle) * R, y: c.y - Math.sin(s.angle) * R, t0: this.time, dur: 0.5, parts });
    this.shotEvents = [];
    this.phase = 'rolling';
    this.rollTime = 0;
    this._rec = { frames: [{ t: 0, s: this._snapFrame() }], events: [] };       // every shot is recorded for the replay
    if (this.water) this.water.shotStarted();
  }

  // ------------------------------------------------------------------ the loop

  _loop(ts) {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (ts - (this.lastTs || ts)) / 1000);
    this._dt = dt;
    this.lastTs = ts;
    if (this.paused) { this._draw(); return; }
    this.time += dt;
    this._update(dt);
    this._draw();
  }

  /** The aim the player sees follows the pointer through a short ease, so quick or close-in mouse moves glide instead of jumping. */
  _tickAim(dt) {
    if (this.aimShown == null || !(this.phase === 'aim' && this.humanTurn())) this.aimShown = this.aim;
    else { let d = this.aim - this.aimShown; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; this.aimShown += Math.abs(d) < 0.0004 ? d : d * (1 - Math.exp(-dt * 24)); }
    if (this.phase === 'aim' && this.cueRamp && this.cueAlpha < 1) this.cueAlpha = Math.min(1, this.cueAlpha + dt / 0.28);          // the stick fades in at the start of a turn
    if (this.cueAlpha >= 1) this.cueRamp = false;
  }

  _update(dt) {
    if (!this.engine) return;
    this._tickAim(dt);
    if (this.phase === 'rewinding') { this._tickRewind(); return; }
    if (this.phase === 'replay') { this._tickReplay(dt); return; }
    if (this.view3d && (this.phase === 'place' || this.over || this.matchOver)) { this.view3d = false; if (this.events.onView3dOff) this.events.onView3dOff(); }       // placing the cue ball needs the overhead
    if (this.rewindHold) { this.rewindT -= dt; this.hud.rewind(this); if (this.rewindT <= 0) this.endRewindWindow(); }
    const ph = this.phase;

    if (ph === 'aim' && !this.charging && this.humanTurn()) this._autoTarget();

    if (this.charging) {
      this.chargeT += dt;
      this.power = Math.min(1, this.chargeT / 1.5);
      this.cuePull = this.power * PULL_MAX;
      this.hud.power(this);
    }

    if (ph === 'striking') {
      this.strikeT += dt * 1000;
      const k = Math.min(1, this.strikeT / STRIKE_MS);
      const startPull = Math.max(0, this.cuePull);
      if (!this._strikeFrom) this._strikeFrom = startPull;
      this.cuePull = this._strikeFrom * (1 - k * k) - 0.0 * k;
      this.cueGap = 0.012 * (1 - k);
      if (k >= 1) { this._strikeFrom = 0; this.cueGap = 0.012; this._executeStrike(); this.cueFade = this.time; }
    } else if (ph === 'rolling') {
      // follow-through: the stick pushes on a short way along its own line (further on a hard hit), holds, then backs off and fades.
      // It is anchored where it struck, so it never trails the ball, however the ball curves away.
      { const t = this.time - this.cueFade, F = this._cueFollow || 0.05, u = Math.min(1, t / 0.13), fwd = F * (1 - (1 - u) * (1 - u));
        const r = Math.min(1, Math.max(0, (t - 0.3) / 0.35)), back = 0.09 * r * r * (3 - 2 * r);
        this.cuePull = back - fwd; this.cueGap = 0; this.cueAlpha = t < 0.34 ? 1 : Math.max(0, 1 - (t - 0.34) / 0.3); }
      this._simulate(dt);
    } else if (ph === 'resolve') {
      this.resolveT -= dt;
      this.cueAlpha = 0;
      if (this.resolveT <= 0) this._afterResolve();
    }

    if (this.water) this.water.update(dt, this);
    // idle cue breathing
    this.effects = this.effects.filter((e) => this.time - e.t0 < e.dur);
    this.pocketAnims = this.pocketAnims.filter((a) => this.time - a.t0 < a.dur);
  }

  _simulate(dt) {
    const eng = this.engine;
    // Real time, always. (An earlier version sped up slow balls to shorten turns; the sudden
    // jump in speed looked like the ball lurching forward.)
    let maxV = 0;
    for (const b of eng.balls) if (!b.pocketed) { const v = Math.hypot(b.vx, b.vy); if (v > maxV) maxV = v; }
    let left = dt;
    this.rollTime += dt;
    this.audio.setRolling(Math.min(8, maxV * 1.3));
    while (left > 1e-9) {
      const h = Math.min(STEP, left);
      eng.step(h);
      left -= h;
      if (eng.settled) break;
    }
    // consume events: sounds, effects, pocket animation, and keep for the rules
    if (this._rec) this._rec.frames.push({ t: this.rollTime, s: this._snapFrame() });
    for (const ev of eng.events) {
      this.shotEvents.push(ev);
      if (this._rec && (ev.type === 'ball' || ev.type === 'rail' || ev.type === 'pocket')) this._rec.events.push({ ...ev, rt: this.rollTime });
      this._eventFx(ev);
    }
    eng.events.length = 0;
    this._powerFx();
    if (eng.settled || this.rollTime > 45) this._resolveShot();
  }

  _eventFx(ev) {
    if (ev.type === 'ball') {
      if (this.water && this.poolMode && ev.speed > 0.8) this.water.splash(ev.x, ev.y, 0.0016 * Math.min(ev.speed, 6), 0.05);
      const sh = this._shot;
      if (sh && sh.brk && !sh.breakPlayed && (ev.a === 0 || ev.b === 0)) { sh.breakPlayed = true; this.audio.play('break'); }      // the break is one recorded scatter, not forty clicks
      else this.audio.play('ball', { speed: ev.speed });
      if (ev.speed > 1.2) this.effects.push({ kind: 'spark', x: ev.x, y: ev.y, t0: this.time, dur: 0.14, strength: Math.min(1.4, ev.speed / 5) });
    } else if (ev.type === 'ghost') {
      const c = this.engine.cue, sp = c ? Math.hypot(c.vx, c.vy) || 1 : 1, fx = this.scene.fx;
      if (fx && c) { fx.ghostPass(ev.x, ev.y, c.vx / sp, c.vy / sp, false); if (this.scene.light) this.scene.light(ev.x, ev.y, 0x9a5cff, 3, 0.6); if (this.scene.shake) this.scene.shake(3, 0.25); }
      this.audio.play('whoosh');
      if (this._shot) this._shot.after = { t0: this.time };
    } else if (ev.type === 'shield') {
      if (this.scene.fx) this.scene.fx.shieldHit(ev.x, ev.y);
      if (this.scene.light) this.scene.light(ev.x, ev.y, 0x3ce6aa, 3.5, 0.6);
      if (this.scene.shake) this.scene.shake(4, 0.25);
      this.audio.play('shieldhit');
    } else if (ev.type === 'rail') this.audio.play('rail', { speed: ev.speed });
    else if (ev.type === 'jaw') this.audio.play('jaw', { speed: ev.speed });
    else if (ev.type === 'pocket') {
      const b = this.engine.byId[ev.ball];
      this.audio.play('pocket', { speed: ev.speed });
      if (this.scene.cheer) this.scene.cheer(0.5, 1.4);                    // World Championship crowd: a random half of the stands cheers every ball that drops
      if (this.water && this.poolMode) { const pk = TABLE.pockets[ev.pocket]; this.water.splash(Math.min(TABLE.L, Math.max(0, pk.x)), Math.min(TABLE.W, Math.max(0, pk.y)), 0.012, 0.09); this.audio.play('splash', { amp: 1 }); }
      { const sh = this._shot, u = sh && sh.used; if (u && u.id === 'pull' && sh.field && sh.field.pulled.has(ev.ball) && ev.pocket === u.target && this.scene.fx) { const pp = this._pocketPos(ev.pocket); this.scene.fx.implosion(pp.x, pp.y); if (this.scene.shake) this.scene.shake(7, 0.4); if (this.scene.light) this.scene.light(pp.x, pp.y, 0xb45cff, 5, 0.8); } }
      this.pocketAnims.push({ ball: { ...b }, x: ev.x, y: ev.y, pocket: ev.pocket, vx: ev.vx || 0, vy: ev.vy || 0, t0: this.time, dur: 0.5 });
    }
  }

  _resolveShot() {
    const eng = this.engine;
    const called = this.calledPocket;
    const prevPlayer = this.rules.current;
    eng.hooks = null; eng.powerField = null; eng.finishGhost();
    const pushOut = !!this._pushOutShot; this._pushOutShot = false;
    const result = this.rules.resolveShot({ events: this.shotEvents, calledPocket: called, pushOut });
    this.lastResult = result;
    if (this.challenge) {                          // a Daily Challenge shot: judge it, then the screen decides what comes next (another attempt, a win or a loss)
      this.audio.setRolling(0); this.phase = 'resolve'; this.resolveT = 1e9;
      const ev = evaluateChallenge(this.challenge, this.shotEvents, { english: this._strikeEnglish || 0 });
      if (this.events.onChallengeShot) this.events.onChallengeShot(ev, result);
      return;
    }
    this._scoreShot(result, prevPlayer);

    // 8 on the break: put it back on the table
    if (result.respot8) {
      const eight = eng.byId[8];
      const pos = respotPosition(eng);
      eight.pocketed = false; eight.pocket = -1; eight.x = pos.x; eight.y = pos.y;
      eight.vx = eight.vy = 0; eight.wx = eight.wy = eight.wz = 0;
    }
    for (const id of result.respot || []) {          // e.g. a 9-ball pocketed on a foul
      const b = eng.byId[id], pos = respotPosition(eng);
      b.pocketed = false; b.pocket = -1; b.x = pos.x; b.y = pos.y;
      b.vx = b.vy = 0; b.wx = b.wy = b.wz = 0;
    }
    if (result.cleared) { this.hud.toast('TABLE CLEARED', 'good', 'RE-RACKING'); setTimeout(() => this.newRack(1), 1200); }
    if (result.choice && !result.gameOver) {             // a national-rules decision for the incoming player (or the breaker): accept the table, re-rack, spot the 8, push out...
      this.hud.afterShot(this, result, prevPlayer); this.audio.setRolling(0); if (result.foul) this.audio.play('foul');
      this.phase = 'resolve'; this.resolveT = 1e9;
      this._offerChoice(result, prevPlayer);
      return;
    }
    this.hud.afterShot(this, result, prevPlayer);

    this.audio.setRolling(0);
    if (result.gameOver) {
      this.over = result.gameOver;
      this.phase = 'over';
      const w = result.gameOver.winner;
      this.score[w - 1]++;
      this.audio.play(w === 1 ? 'win' : 'lose');
      const decided = this.score[w - 1] >= this.raceTo;
      const lastPocket = result.gameOver.pocket != null ? result.gameOver.pocket
        : (result.pocketed.find((p) => p.id === 8 || p.id === 9) || {}).pocket;
      const info = { winner: w, score: [...this.score], reason: result.gameOver.reason, mode: this.mode, pocket: lastPocket, decided };
      this.hud.rackOver(this, info);
      if (decided) { this.matchOver = true; if (this.events.onMatchOver) this.events.onMatchOver(info); }
      else if (this.events.onRackOver) this.events.onRackOver(info);
      else setTimeout(() => this.nextRack(), 2200);
      return;
    }
    if (result.foul) this.audio.play('foul');
    { const info = this._replayInfo(result, prevPlayer); if (info && this.startReplay(info)) return; }
    this.phase = 'resolve';
    this.resolveT = result.foul || result.messages.length ? 1.15 : 0.45;
  }

  /** The decisions the national rules hand to a player after a shot. A human is asked; the computer decides at once. */
  _offerChoice(result, prevPlayer) {
    const c = result.choice, who = c.chooser, nm = (p) => (this.twoPlayer ? this.names[p - 1] : p === 1 ? 'YOU' : this.names[1]);
    const human = this.twoPlayer || who === 1;
    let title = '', text = '', options = [], auto = null;
    if (c.kind === 'illegalBreak') {
      title = 'ILLEGAL BREAK'; text = `${nm(c.breaker)} did not pocket a ball or drive four to the rails. ${this.twoPlayer ? this.names[who - 1] : 'You'} choose:`;
      options = [{ id: 'accept', label: 'PLAY THE TABLE AS IT IS' }, { id: 'rerackMe', label: 'RE-RACK · I BREAK' }, { id: 'rerackThem', label: `RE-RACK · ${this.twoPlayer ? this.names[c.breaker - 1] : 'THEY'} BREAK${this.twoPlayer ? 'S' : ''} AGAIN` }];
      auto = 'rerackMe';
    } else if (c.kind === 'eightOnBreak') {
      const scratch = c.chooser !== c.breaker;
      title = scratch ? '8-BALL AND A SCRATCH ON THE BREAK' : '8-BALL ON THE BREAK'; text = `${this.twoPlayer ? this.names[who - 1] : 'You'} choose:`;
      options = [{ id: 'spot', label: scratch ? 'SPOT THE 8 · BALL IN HAND' : 'SPOT THE 8 · KEEP SHOOTING' }, { id: 'rerack', label: scratch ? 'RE-RACK · BREAKER BREAKS AGAIN' : 'RE-RACK · I BREAK AGAIN' }];
      auto = 'spot';
    } else if (c.kind === 'pushOut') {
      title = 'PUSH OUT'; text = `${nm(c.shooter)} played a push out. ${this.twoPlayer ? this.names[who - 1] : 'You'} choose who shoots next:`;
      options = [{ id: 'shoot', label: 'I SHOOT FROM HERE' }, { id: 'pass', label: 'PASS IT BACK' }];
      auto = 'shoot';
    }
    const done = (id) => { if (!this.running || this.phase !== 'resolve') return; this._applyChoice(result, id, prevPlayer); };
    if (!human) { setTimeout(() => done(auto), 1600); return; }
    this.hud.ruleChoice({ title, text, options }).then(done);
  }

  _applyChoice(result, id, prevPlayer) {
    const c = result.choice, original = this.lastBreaker;
    this.hud.clearChoice && this.hud.clearChoice();
    const rack = (breaker) => { this.newRack(breaker); this.lastBreaker = original; };       // the next rack still alternates from the original breaker
    if (c.kind === 'illegalBreak') {
      if (id === 'rerackMe') return rack(c.chooser);
      if (id === 'rerackThem') return rack(c.breaker);
    } else if (c.kind === 'eightOnBreak') {
      if (id === 'rerack') return rack(c.breaker);
    } else if (c.kind === 'pushOut') {
      if (id === 'pass') this.rules.passBack();
    }
    this.resolveT = 0.3;                                  // carry on: the table as it stands, whoever is next
  }

  /**
   * Elite and World Champ opponents carry powers and use them situationally: Pocket Pull on a pot that
   * is not a sure thing, Explosion to break up a cluster when there is no good pot.
   */
  _aiPower(plan) {
    const ps = this.powers[1];
    if (!ps || !ps.slots.length || this.powers[1].armed || this.rules.phase === 'break') return;       // no powers on the break
    const meta = plan.meta || {};
    let obj = meta.objId;
    if (obj == null) { const gd = computeGuide(this.engine, plan.angle); if (gd && gd.type === 'ball') obj = gd.ballId; }
    const legalHere = (id) => id != null && id !== 0 && (this.rules.phase === 'break' || this.rules.targets(2).includes(id));
    if (ps.ready('pull') && meta.kind === 'pot' && meta.pocket != null && meta.phat != null && meta.phat > 0.15 && meta.phat < 0.8 && legalHere(obj) && obj !== 8 && obj !== 9) {
      ps.armed = 'pull'; ps.target = meta.pocket; return;
    }
    if (ps.ready('explosion') && obj != null && legalHere(obj) && (meta.kind !== 'pot' || (meta.phat != null && meta.phat < 0.35))) {
      const o = this.engine.byId[obj]; if (!o) return;
      const crowd = this.engine.balls.filter((b) => !b.pocketed && b.id !== 0 && b.id !== obj && Math.hypot(b.x - o.x, b.y - o.y) < 0.32).length;
      if (crowd >= 2) { ps.armed = 'explosion'; return; }
    }
    if (this._aiShield(ps)) return;
    if (this._aiSwap(ps, plan, obj)) return;
    this._aiCurve(ps, plan);
  }

  /** Shield: guard the ball that would lose the game if the human pocketed it next (the 8 once their group is gone, or the 9 near a pocket). */
  _aiShield(ps) {
    if (!ps.ready('shield') || this.rules.phase === 'break') return false;
    const eng = this.engine, mine = this.rules.targets(1);                          // what the human is shooting at next
    let id = null;
    if (this.mode === '9ball') { const nine = eng.byId[9]; if (nine && !nine.pocketed && mine.includes(9) && Math.min(...TABLE.pockets.map((p) => Math.hypot(p.x - nine.x, p.y - nine.y))) < 0.45) id = 9; }
    else if (mine.length === 1 && mine[0] === 8 && eng.byId[8] && !eng.byId[8].pocketed) id = 8;
    if (id == null) return false;
    ps.arm('shield'); ps.targets = [id]; return true;
  }

  /** Swap: trade one of its own balls that sits far from every pocket for one of the human's balls that sits right at a pocket, if the planned shot is not disturbed. */
  _aiSwap(ps, plan, obj) {
    if (!ps.ready('swap') || this.rules.phase === 'break' || this.rules.phase === 'open') return false;
    const eng = this.engine, mine = this.rules.targets(2), reach = powerStats('swap', ps.get('swap').tier).reach;
    const pd = (b) => Math.min(...TABLE.pockets.map((p) => Math.hypot(p.x - b.x, p.y - b.y)));
    let best = null;
    for (const a of eng.balls) {
      if (a.id === 0 || a.pocketed || !mine.includes(a.id) || a.id === obj || a.id === 8) continue;
      for (const b of eng.balls) {
        if (b.id === 0 || b.pocketed || mine.includes(b.id) || b.id === 8 || b.id === 9) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) > reach) continue;
        const gain = pd(a) - pd(b);
        if (gain > 0.45 && pd(b) < 0.3 && (!best || gain > best.gain)) best = { a, b, gain };
      }
    }
    if (!best) return false;
    const before = computeGuide(eng, plan.angle), first = before && before.type === 'ball' ? before.ballId : null;
    const swapPos = () => { const x = best.a.x, y = best.a.y; best.a.x = best.b.x; best.a.y = best.b.y; best.b.x = x; best.b.y = y; };
    swapPos();
    const after = computeGuide(eng, plan.angle);
    swapPos();                                                                       // put them back for a moment: _doSwap does the real thing
    if ((after && after.type === 'ball' ? after.ballId : null) !== first) return false;      // it would change the shot that was planned
    ps.arm('swap'); ps.targets = [best.a.id, best.b.id]; this._doSwap(ps); return true;
  }

  /** Curve Shot: when a pot is blocked by another ball, bend the cue ball around it. Looks for a curved line that arrives at a ghost ball with the right heading. */
  _aiCurve(ps, plan) {
    if (!ps.ready('curve') || this.rules.phase === 'break') return false;
    if (plan.meta && plan.meta.kind === 'pot' && plan.meta.phat != null && plan.meta.phat > 0.35) return false;       // a good straight pot is already planned
    const eng = this.engine, c = eng.cue, st = powerStats('curve', ps.get('curve').tier), legal = this.rules.targets(2);
    const cands = [];
    for (const b of eng.balls) {
      if (b.id === 0 || b.pocketed || !legal.includes(b.id)) continue;
      for (const p of TABLE.pockets) {
        const dx = p.x - b.x, dy = p.y - b.y, dn = Math.hypot(dx, dy); if (dn < 0.05 || dn > 1.3) continue;
        cands.push({ b, p, gx: b.x - (dx / dn) * 2 * R, gy: b.y - (dy / dn) * 2 * R, hx: dx / dn, hy: dy / dn, dn });
      }
    }
    let best = null;
    for (const dir of [-1, 1]) for (let off = -0.8; off <= 0.8; off += 0.012) {
      const cp = curvePath(eng.balls, c.x, c.y, plan.angle + off, { bendDeg: st.bendDeg, dir }, TABLE.L, TABLE.W);
      if (!cp.hit) continue;
      const e = cp.pts[cp.pts.length - 1], hx = Math.cos(cp.heading), hy = Math.sin(cp.heading);
      for (const k of cands) {
        if (k.b.id !== cp.hit.id) continue;
        const miss = Math.hypot(e.x - k.gx, e.y - k.gy), al = hx * k.hx + hy * k.hy;
        if (miss < 0.03 && al > 0.985) { const sc = al * 2 - miss * 10 - k.dn * 0.2; if (!best || sc > best.sc) best = { sc, dir, ang: plan.angle + off, len: cp.pts.length * 0.012 }; }
      }
    }
    if (!best) return false;
    ps.arm('curve'); ps.dir = best.dir; plan.angle = best.ang;
    plan.power = Math.max(plan.power, Math.min(0.9, speedToPower(Math.sqrt(2 * 3.6 * (best.len + 0.5)))));
    return true;
  }

  /** What the cue ball should look like this frame (white unless a power says otherwise). */
  _cueFx() {
    const eng = this.engine, ps = this.powers[this.owner - 1];
    const armedPhase = this.phase === 'aim' || this.phase === 'striking';
    return {
      armed: armedPhase && ps && ps.armed && (!ps.needsTarget() || ps.target != null || ps.armed === 'pull') ? ps.armed : null,
      passing: !!(eng.ghost && eng.ghost.state === 'passing'),
      flash: Math.max(0, 1 - (this.time - (this.flashT0 == null ? -9 : this.flashT0)) / 0.55),
    };
  }

  /** A dashed arrow on the cloth (screen space), used by Ghost Shot. */
  _dashArrow(g, v, x0, y0, dx, dy, len, col) {
    const sx0 = v.X(x0), sy0 = v.Y(y0), sx1 = v.X(x0 + dx * len), sy1 = v.Y(y0 + dy * len), t = this.time;
    const ang = Math.atan2(sy1 - sy0, sx1 - sx0), ah = 11 * v.dpr;
    g.save(); g.strokeStyle = 'rgba(70,190,255,.28)'; g.lineWidth = 7 * v.dpr; g.lineCap = 'round'; g.beginPath(); g.moveTo(sx0, sy0); g.lineTo(sx1, sy1); g.stroke();       // a soft glow under the line
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2.4 * v.dpr; g.setLineDash([10 * v.dpr, 7 * v.dpr]); g.lineDashOffset = -t * 36 * v.dpr;        // dashes that flow toward the arrow
    g.beginPath(); g.moveTo(sx0, sy0); g.lineTo(sx1 - Math.cos(ang) * ah * 0.6, sy1 - Math.sin(ang) * ah * 0.6); g.stroke(); g.setLineDash([]);
    { const k = (t * 0.9) % 1, px = sx0 + (sx1 - sx0) * k, py = sy0 + (sy1 - sy0) * k; g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(220,250,255,.95)'; g.beginPath(); g.arc(px, py, 4 * v.dpr, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(170,100,255,.35)'; g.beginPath(); g.arc(px, py, 11 * v.dpr, 0, Math.PI * 2); g.fill(); g.restore(); }       // a light running along it
    g.beginPath(); g.moveTo(sx1, sy1); g.lineTo(sx1 - Math.cos(ang - 0.45) * ah, sy1 - Math.sin(ang - 0.45) * ah); g.lineTo(sx1 - Math.cos(ang + 0.45) * ah, sy1 - Math.sin(ang + 0.45) * ah); g.closePath(); g.fill();
    g.restore();
  }

  /** A teal bubble around a protected ball: a soft rim, a bright edge and six turning hex arcs. */
  _bubble(g, v, b, t, s = 1) {
    const x = v.X(b.x), y = v.Y(b.y), r = R * v.s * 1.6;
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(x, y, r * 0.55, x, y, r); gr.addColorStop(0, 'rgba(60,230,170,0)'); gr.addColorStop(0.8, `rgba(60,230,170,${0.16 * s})`); gr.addColorStop(1, `rgba(170,255,230,${0.5 * s})`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(200,255,240,${0.8 * s})`; g.lineWidth = 1.8 * v.dpr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = `rgba(120,250,200,${0.7 * s})`; g.lineWidth = 2.4 * v.dpr; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const a = t * 0.8 + (i / 6) * Math.PI * 2; g.beginPath(); g.arc(x, y, r * 0.86, a, a + 0.55); g.stroke(); }
    g.restore();
  }

  /** On-table drawings for the powers: targeting while aiming, a live Shield bubble, and the shot in flight. */
  _powerOverlay() {
    const base = this._powerOverlayBase(), sh = this.shield;
    if (!sh) return base;
    return (g, v, fx, dt) => {
      for (const id of sh.ids) { const b = this.engine.byId[id]; if (b && !b.pocketed) this._bubble(g, v, b, this.time, 0.75 + 0.25 * Math.sin(this.time * 3)); }
      if (base) base(g, v, fx, dt);
    };
  }

  _powerOverlayBase() {
    const eng = this.engine, t = this.time, sh = this._shot;
    // Ghost Shot in flight: a violet ring while the cue ball is inside the ball it passes through, then the dashed line runs on to the next ball
    if (this.phase === 'rolling' && sh && sh.used && sh.used.id === 'ghost' && eng.ghost && eng.cue && !eng.cue.pocketed) {
      const c = eng.cue, st = eng.ghost.state;
      return (g, v) => {
        if (st === 'passing') {
          const sp = Math.hypot(c.vx, c.vy) || 1, ux = v.X(c.x + (c.vx / sp) * 0.1) - v.X(c.x), uy = v.Y(c.y + (c.vy / sp) * 0.1) - v.Y(c.y), ul = Math.hypot(ux, uy) || 1;
          ghostCopies(g, v.X(c.x), v.Y(c.y), R * v.s, ux / ul, uy / ul);
        } else if (st === 'done' && sh.after && t - sh.after.t0 < 1.6) {
          const sp = Math.hypot(c.vx, c.vy); if (sp < 0.3) return;
          const dx = c.vx / sp, dy = c.vy / sp, hit = this._rayAhead(c.x, c.y, dx, dy, [sh.used.target]);
          this._dashArrow(g, v, c.x + dx * R * 1.3, c.y + dy * R * 1.3, dx, dy, Math.max(0.05, (hit ? hit.t : this._railDist(c.x, c.y, dx, dy)) - R * 1.3), `rgba(150,225,255,${0.85 * (1 - (t - sh.after.t0) / 1.6)})`);
        }
      };
    }
    if (this.phase !== 'aim' || !this.humanTurn()) return null;
    const ps = this.powers[this.owner - 1];
    if (!ps.armed) return null;
    return (g, v, fx, dt) => {
      const pulse = 0.5 + 0.5 * Math.sin(t * 5);
      g.save(); g.lineWidth = 2 * v.dpr;
      if (ps.armed === 'ghost') {
        const c = eng.cue, dx = Math.cos(this.aimShown), dy = Math.sin(this.aimShown), tg = ps.target;
        if (tg != null && eng.byId[tg] && !eng.byId[tg].pocketed) {
          const b = eng.byId[tg];                                                   // the ball the cue ball will pass through: a violet ring
          const bx = v.X(b.x), by = v.Y(b.y), br = R * v.s * 1.5;                       // the ball the cue ball will pass through: a glowing ring with turning rune dashes
          g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(70,190,255,.3)'; g.lineWidth = 6 * v.dpr; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = `rgba(170,235,255,${0.85 + 0.15 * pulse})`; g.lineWidth = 2.2 * v.dpr; g.beginPath(); g.arc(bx, by, br, 0, Math.PI * 2); g.stroke();
          g.setLineDash([5 * v.dpr, 9 * v.dpr]); g.lineDashOffset = t * 30 * v.dpr; g.beginPath(); g.arc(bx, by, br * 1.35, 0, Math.PI * 2); g.stroke(); g.restore();
          if (fx) fx.ghostAura(b.x, b.y, dt * 0.4, t);
          const nxt = this._rayAhead(c.x, c.y, dx, dy, [tg]);                       // the dashed line runs through it to whatever is behind
          this._dashArrow(g, v, c.x + dx * R * 1.6, c.y + dy * R * 1.6, dx, dy, Math.max(0.05, (nxt ? nxt.t : this._railDist(c.x, c.y, dx, dy)) - R * 1.6), 'rgba(150,225,255,.92)');
        }
        { const ux = v.X(c.x + dx * 0.1) - v.X(c.x), uy = v.Y(c.y + dy * 0.1) - v.Y(c.y), ul = Math.hypot(ux, uy) || 1;       // violet copies trail behind the cue ball, as in the icon
          ghostCopies(g, v.X(c.x), v.Y(c.y), R * v.s, ux / ul, uy / ul, 0.8 + 0.2 * pulse); }
        if (fx) fx.ghostAura(c.x, c.y, dt, t);
      } else if (ps.armed === 'pull') {
        const sel = ps.target != null && TABLE.pockets[ps.target];
        for (const p of TABLE.pockets) {                                              // the chosen pocket is lit, the others are faint
          const on = sel && ps.target === p.index, px = v.X(Math.min(TABLE.L - 0.02, Math.max(0.02, p.x))), py = v.Y(Math.min(TABLE.W - 0.02, Math.max(0.02, p.y)));
          const sug = !sel && ps.suggest === p.index;
          g.strokeStyle = on ? 'rgba(210,130,255,.95)' : sug ? `rgba(255,214,120,${0.7 + 0.3 * pulse})` : `rgba(190,110,255,${sel ? 0.22 : 0.45 + 0.2 * pulse})`; g.lineWidth = (on || sug ? 2.4 : 1.6) * v.dpr; g.setLineDash(sug ? [6 * v.dpr, 5 * v.dpr] : []);       // until one is chosen every pocket invites a click, the best one in gold
          g.beginPath(); g.arc(px, py, 0.085 * v.s * (on ? 1.12 : sug ? 1.1 : 1), 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
          if (on) {
            if (fx) fx.vortex(Math.min(TABLE.L - 0.02, Math.max(0.02, p.x)), Math.min(TABLE.W - 0.02, Math.max(0.02, p.y)), 0.42, dt, 34);
            const st = powerStats('pull', ps.get('pull') ? ps.get('pull').tier : 1);
            g.save(); g.strokeStyle = `rgba(200,130,255,${0.35 + 0.15 * pulse})`; g.lineWidth = 1.5 * v.dpr; g.setLineDash([10 * v.dpr, 8 * v.dpr]); g.beginPath(); g.arc(px, py, st.radius * v.s, 0, Math.PI * 2); g.stroke(); g.restore();      // how far the pull reaches
            pocketSwirl(g, px, py, 0.16 * v.s, t, 1);
          }
        }
        const c = eng.cue, cx = v.X(c.x), cy = v.Y(c.y), rr = R * v.s;               // a thin purple band orbits the cue ball
        g.lineWidth = 1.6 * v.dpr;
        for (let i = 0; i < 2; i++) { g.strokeStyle = `rgba(190,120,255,${0.8 - i * 0.3})`; g.beginPath(); g.ellipse(cx, cy, rr * (1.55 + i * 0.25), rr * (0.7 + i * 0.1), t * (1.8 + i) + i, 0, Math.PI * 2); g.stroke(); }
      } else if (ps.armed === 'curve') {
        const c = eng.cue, cv = this._curvePlan(ps);
        g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
        if (cv) {
          const { path: cp, target: tb, plan } = cv, ok = cp.hit && cp.hit.id === tb.id;
          const line = (pts, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w * v.dpr; g.setLineDash(dash ? dash.map((d) => d * v.dpr) : []); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(v.X(p.x), v.Y(p.y)) : g.moveTo(v.X(p.x), v.Y(p.y)))); g.stroke(); };
          g.globalCompositeOperation = 'lighter'; line(cp.pts, ok ? 'rgba(190,255,80,.22)' : 'rgba(255,120,90,.2)', 7);
          g.globalCompositeOperation = 'source-over'; g.lineDashOffset = -t * 36 * v.dpr; line(cp.pts, ok ? 'rgba(225,255,150,.95)' : 'rgba(255,170,140,.95)', 2.4, [10, 7]); g.setLineDash([]);
          const e = cp.pts[cp.pts.length - 1]; g.strokeStyle = ok ? 'rgba(225,255,150,.9)' : 'rgba(255,170,140,.9)'; g.lineWidth = 2 * v.dpr; g.beginPath(); g.arc(v.X(e.x), v.Y(e.y), R * v.s, 0, Math.PI * 2); g.stroke();
          g.strokeStyle = `rgba(190,255,80,${0.55 + 0.25 * pulse})`; g.lineWidth = 2 * v.dpr; g.beginPath(); g.arc(v.X(tb.x), v.Y(tb.y), R * v.s * 1.55, 0, Math.PI * 2); g.stroke();       // the ball it is curving to
          if (cp.hit && cp.hit.id !== tb.id) { g.strokeStyle = 'rgba(255,120,90,.9)'; g.beginPath(); g.arc(v.X(cp.hit.x), v.Y(cp.hit.y), R * v.s * 1.5, 0, Math.PI * 2); g.stroke(); }           // something is in the way
          if (ok) { const pk = plan.pocket; g.setLineDash([5 * v.dpr, 6 * v.dpr]); g.strokeStyle = 'rgba(225,255,150,.5)'; g.lineWidth = 1.5 * v.dpr; g.beginPath(); g.moveTo(v.X(tb.x), v.Y(tb.y)); g.lineTo(v.X(pk.x), v.Y(pk.y)); g.stroke(); g.setLineDash([]); }       // where it sends the ball
        }
        g.restore();
        if (fx) fx.curveAura(c.x, c.y, dt);
      } else if (ps.armed === 'shield' || ps.armed === 'swap') {
        const pick = ps.armed === 'shield' ? 'rgba(60,230,170,' : 'rgba(255,90,200,';
        for (const b of eng.balls) {
          if (b.id === 0 || b.pocketed) continue;
          const sel = ps.targets.includes(b.id), x = v.X(b.x), y = v.Y(b.y);
          if (sel && ps.armed === 'shield') { this._bubble(g, v, b, t, 1); continue; }
          g.save(); g.strokeStyle = pick + (sel ? 0.95 : 0.28) + ')'; g.lineWidth = (sel ? 2.6 : 1.4) * v.dpr; g.setLineDash(sel ? [] : [5 * v.dpr, 6 * v.dpr]); g.lineDashOffset = -t * 14 * v.dpr; g.beginPath(); g.arc(x, y, R * v.s * (sel ? 1.55 : 1.4), 0, Math.PI * 2); g.stroke(); g.restore();
        }
        if (ps.armed === 'swap' && ps.targets.length === 1) {                                      // a thin line to every other ball it could trade with
          const a = eng.byId[ps.targets[0]], reach = powerStats('swap', ps.get('swap') ? ps.get('swap').tier : 1).reach;
          g.save(); g.strokeStyle = 'rgba(255,150,225,.22)'; g.lineWidth = 1.2 * v.dpr; g.setLineDash([3 * v.dpr, 7 * v.dpr]);
          for (const b of eng.balls) { if (b.id === 0 || b.pocketed || b === a || Math.hypot(a.x - b.x, a.y - b.y) > reach) continue; g.beginPath(); g.moveTo(v.X(a.x), v.Y(a.y)); g.lineTo(v.X(b.x), v.Y(b.y)); g.stroke(); }
          g.restore();
        }
      } else if (ps.armed === 'explosion') {
        const c = eng.cue; flameStar(g, v.X(c.x), v.Y(c.y), R * v.s, t, 0.55 + 0.25 * pulse);
        { const gd = computeGuide(eng, this.aimShown), ob = gd && gd.type === 'ball' ? eng.byId[gd.ballId] : null;       // the blast reach, drawn around the ball the cue ball will hit first
          if (ob) { const st = powerStats('explosion', ps.get('explosion') ? ps.get('explosion').tier : 1); g.save(); g.strokeStyle = `rgba(255,150,60,${0.5 + 0.2 * pulse})`; g.lineWidth = 1.6 * v.dpr; g.setLineDash([10 * v.dpr, 8 * v.dpr]); g.beginPath(); g.arc(v.X(ob.x), v.Y(ob.y), (st.radius + 2 * R) * v.s, 0, Math.PI * 2); g.stroke(); g.restore(); } }
        if (fx) fx.emberAura(c.x, c.y, dt);
      }
      g.restore();
    };
  }

  _afterResolve() {
    this.beginTurn({});
  }

  // ------------------------------------------------------------------ powers

  _takeSnapshot() {
    return {
      balls: this.engine.balls.map((b) => ({ ...b })), rules: cloneRules(this.rules), score: [...this.score], lastBreaker: this.lastBreaker, matchStats: { ...this.matchStats },
      powers: [this.powers[0].snapshot(), this.powers[1].snapshot()],
    };
  }

  /** Put the armed power's physics into the engine for this shot. */
  _installPower(eng) {
    eng.hooks = null; eng.powerField = null; eng.ghost = null; eng.shield = null;
    const sh = this._shot, u = sh && sh.used;
    if (this.shield && sh && sh.player !== this.shield.owner) eng.shield = new Set(this.shield.ids);       // the owner's ball is safe from the opponent's shot
    if (!u) return;
    const st = powerStats(u.id, u.tier);
    const legal = (id) => sh.brk || sh.targets.includes(id);
    if (u.id === 'explosion') { sh.hook = explosionHook({ radius: st.radius, peak: st.peak, isLegal: legal }); eng.hooks = { contact: sh.hook }; }
    else if (u.id === 'ghost') eng.ghost = { id: u.target, state: 'armed' };
    else if (u.id === 'curve') {
      const t = u.target != null ? eng.byId[u.target] : null, c = eng.cue;
      const plan = t && c && sh.angle != null ? planCurve(t, TABLE.pockets, c.x, c.y, sh.angle, (st.bendDeg * Math.PI) / 180) : null;
      sh.curve = plan ? curveArcField({ kappa: plan.kappa, total: plan.total }) : curveField({ bendDeg: st.bendDeg, dir: u.dir });         // no ball chosen (the AI): the old steady bend
      eng.powerField = sh.curve; eng.hooks = { contact: sh.curve.contact };
    }
    else if (u.id === 'pull') { sh.field = pullField({ pocket: TABLE.pockets[u.target], radius: st.radius, bendDeg: st.bendDeg, pull: st.pull, maxBalls: st.maxBalls, eligible: (id) => id !== 0 && id !== 8 && id !== 9 && legal(id) }); eng.powerField = sh.field; }
  }

  _pocketPos(i) { const p = TABLE.pockets[i]; return { x: Math.min(TABLE.L - 0.02, Math.max(0.02, p.x)), y: Math.min(TABLE.W - 0.02, Math.max(0.02, p.y)) }; }

  /** Remember each ball's route during the shot, so Second Chance can wind the real paths back. */
  _recordPaths() {
    const sh = this._shot; if (!sh || !sh.paths) return;
    for (const b of this.engine.balls) {
      if (b.pocketed) continue;
      const arr = sh.paths[b.id] || (sh.paths[b.id] = []), last = arr[arr.length - 1];
      if (!last || Math.hypot(b.x - last.x, b.y - last.y) > 0.02) { if (arr.length < 160) arr.push({ x: b.x, y: b.y }); }
    }
  }

  /** The show for a power as it fires during the shot: particles, light, shake and sound, all driven by what the physics actually does. */
  _powerFx() {
    const sh = this._shot; if (!sh) return;
    this._recordPaths();
    if (!sh.used) return;
    const u = sh.used, cue = this.engine.cue, fx = this.scene.fx, dt = this._dt || 1 / 60;
    if (!fx) return;
    if (u.id === 'explosion') {
      if (!sh.hook.fired && cue && !cue.pocketed) fx.emberTrail(cue.x, cue.y, cue.vx, cue.vy, dt);               // a comet of fire until it touches something
      if (sh.hook && sh.hook.fired && !sh.fxDone) {
        sh.fxDone = true; const f = sh.hook.fired;
        if (f.skipped) { this.powers[this.owner - 1].refund('explosion'); this.hud.powers(this); this.hud.toast('EXPLOSION', 'warn', 'FIRST CONTACT WAS NOT LEGAL — NO BLAST, YOU KEEP IT'); }
        else {
          const st = powerStats('explosion', u.tier), rad = st.radius + 2 * R;
          this.effects.push({ kind: 'blast', x: f.x, y: f.y, t0: this.time, dur: 0.6 });
          fx.explosion(f.x, f.y, rad, 0.9 + 0.1 * u.tier);
          if (this.scene.shake) this.scene.shake(12 + 4 * u.tier, 0.6);
          if (this.scene.light) this.scene.light(f.x, f.y, 0xff7a24, 4.5 + 1.2 * u.tier, 0.8);
          this.audio.play('boom'); sh.blastT = this.time; sh.hot = f.hit || [];
        }
      }
      if (sh.blastT != null && this.time - sh.blastT < 1.7) for (const id of sh.hot) { const b = this.engine.byId[id]; if (b && !b.pocketed) fx.heat(b.x, b.y, b.vx, b.vy, dt); }        // thrown balls shed sparks
    }
    if (u.id === 'ghost' && cue && !cue.pocketed) {
      const gs = this.engine.ghost && this.engine.ghost.state, sp = Math.hypot(cue.vx, cue.vy) || 1;
      if (gs === 'passing') { fx.ghostDust(cue.x, cue.y, cue.vx, cue.vy, dt); if (this.time - (sh.lastCopy || -1) > 0.025) { sh.lastCopy = this.time; fx.ghostCopy(cue.x, cue.y); } }
      if (sh.gPrev === 'passing' && gs === 'done') { fx.ghostPass(cue.x, cue.y, cue.vx / sp, cue.vy / sp, true); if (this.scene.light) this.scene.light(cue.x, cue.y, 0x6fd4ff, 3, 0.6); }          // out the other side
      if (gs === 'done' && sh.after && this.time - sh.after.t0 < 0.9) { fx.ghostDust(cue.x, cue.y, cue.vx, cue.vy, dt * 0.6); if (this.time - (sh.lastCopy || -1) > 0.07) { sh.lastCopy = this.time; fx.ghostCopy(cue.x, cue.y, 0.6); } }
      sh.gPrev = gs;
    }
    if (u.id === 'curve' && cue && !cue.pocketed && sh.curve) {
      const bending = sh.curve.active && !sh.curve.ended && Math.hypot(cue.vx, cue.vy) > 0.15;
      if (bending && !sh.kicked) { sh.kicked = true; fx.curveKick(cue.x, cue.y); if (this.scene.light) this.scene.light(cue.x, cue.y, 0xbfff50, 3, 0.6); this.audio.play('curve'); }
      if (!sh.curve.ended && Math.hypot(cue.vx, cue.vy) > 0.12) fx.curveTrail(cue.x, cue.y, cue.vx, cue.vy, dt, bending);
    }
    if (u.id === 'pull' && sh.field && sh.field.active) {
      const pk = this._pocketPos(u.target), real = TABLE.pockets[u.target], st = powerStats('pull', u.tier);
      if (!sh.pullFx) {
        sh.pullFx = { kind: 'pull', x: pk.x, y: pk.y, t0: this.time, dur: 4.5, pts: [], live: () => [...sh.field.pulled].filter((id) => { const b = this.engine.byId[id]; return b && !b.pocketed && Math.hypot(b.x - real.x, b.y - real.y) < st.radius; }).map((id) => this.engine.byId[id]) };
        this.effects.push(sh.pullFx); this.audio.play('pull');
        if (this.scene.light) this.scene.light(pk.x, pk.y, 0xa855ff, 3.5, 1.2);
      }
      const live = sh.pullFx.live();
      fx.vortex(pk.x, pk.y, Math.min(st.radius, 0.5), dt, 40 + 40 * Math.min(3, live.length)); fx.pullBowl(pk.x, pk.y, st.radius, dt);
      for (const b of live) fx.tractor(b.x, b.y, pk.x, pk.y, dt);
    }
  }

  /** After the rules have ruled: charge the powers, book XP, and open the Second Chance window. */
  _scoreShot(result, player) {
    const sh = this._shot; if (!sh) return;
    const legal = legalPots({ result, targetsBefore: sh.targets, openTable: sh.openTable, mode: this.mode });
    const a = analyseShot(this.shotEvents, legal);
    const ps = this.powers[player - 1];
    ps.afterShot();                                                         // a power that rested through this shot is ready again
    if (this.shield && player !== this.shield.owner) this.shield = null;     // the opponent's shot is over: the shield drops
    if (this.xpMatch) {
      if (player === 1) { this.ledger.addShot(a); if (a.notices.length) this.hud.notice(a.notices.join('  ·  ')); }
      else this.ledger.noteOpponentPots(legal.length);
    }
    sh.analysis = a;
    if (player === 1 && this.events.onStyleShot) this.events.onStyleShot({ events: this.shotEvents, a, result, english: { ...this.english }, power: !!sh.used, idx: sh.idx });       // Midnight Rail: Style Points for legal tricks
    if (player === 1 && this.mode !== 'practice') this._noteStats(a, legal.length, sh);
    this.rewind = (!result.gameOver && !result.cleared && !sh.brk && ps.canRewind()) ? { player, shot: sh.idx, snap: sh.snap } : null;
    this.hud.powers(this);
  }

  /** Per-match numbers for the results screen (player 1 only: the person at the keyboard). */
  _noteStats(a, pots, sh) {
    const s = this.matchStats;
    s.shots++; if (pots > 0) s.hits++;
    s.pots += pots; s.bestShot = Math.max(s.bestShot, pots);
    s.run = pots > 0 ? s.run + pots : 0; s.bestRun = Math.max(s.bestRun, s.run);
    if (sh.used) s.powers++;
    if (a.bank) s.banks++; if (a.combo) s.combos++;
  }

  armPower(id) {
    if (!this.canAct || this.charging) return false;
    const ps = this.powers[this.owner - 1];
    if (!ps.has(id) || id === 'second') return false;
    if (this.rules.phase === 'break' && !ps.free) { this.audio.play('deny'); this.hud.toast(POWERS[id].name.toUpperCase(), 'warn', 'NO POWERS ON THE BREAK'); return false; }
    if (!ps.ready(id)) { this.audio.play('deny'); this.hud.toast(POWERS[id].name.toUpperCase(), 'warn', ps.why(id)); return false; }
    ps.arm(id); this.audio.play('armed');
    if (ps.armed === 'shield') this._autoShield(ps);
    if (ps.armed === 'curve') this._curvePick(ps, null);
    if (ps.armed) this.hud.toast(POWERS[id].name.toUpperCase(), 'good', id === 'ghost' ? 'PASSES THROUGH THE FIRST BALL IN YOUR LINE' : id === 'pull' ? 'BEST POCKET PICKED · CLICK ANOTHER TO CHANGE' : id === 'curve' ? 'BENDS RIGHT · PRESS AGAIN TO BEND LEFT' : id === 'shield' ? 'CLICK A BALL TO PROTECT IT' : id === 'swap' ? 'CLICK TWO BALLS TO SWAP THEM' : 'ON THE FIRST LEGAL CONTACT');
    this.hud.powers(this);
    return true;
  }

  /** Swap: the two chosen balls trade places on the spot, then the shot goes ahead as usual. */
  _doSwap(ps) {
    const [ia, ib] = ps.targets, a = this.engine.byId[ia], b = this.engine.byId[ib];
    const reach = powerStats('swap', ps.get('swap') ? ps.get('swap').tier : 1).reach;
    if (!a || !b || a.pocketed || b.pocketed) { ps.targets = []; return; }
    if (Math.hypot(a.x - b.x, a.y - b.y) > reach) { ps.targets = []; this.audio.play('deny'); this.hud.toast('SWAP', 'warn', 'TOO FAR APART FOR YOUR TIER'); this.hud.powers(this); return; }
    const ax = a.x, ay = a.y;
    a.x = b.x; a.y = b.y; b.x = ax; b.y = ay; a.vx = a.vy = b.vx = b.vy = 0;
    ps.spendNow('swap'); this.audio.play('swap');
    if (this.scene.fx) this.scene.fx.swapBurst(ax, ay, a.x, a.y);
    if (this.scene.light) { this.scene.light(ax, ay, 0xff5ac8, 3, 0.6); this.scene.light(a.x, a.y, 0xff5ac8, 3, 0.6); }
    this.hud.toast('SWAP', 'good', 'THEY TRADED PLACES'); this.hud.powers(this);
  }

  /** The curve the tier allows, in radians. */
  _curveMax(ps) { return (powerStats('curve', ps.get('curve') ? ps.get('curve').tier : 1).bendDeg * Math.PI) / 180; }
  /**
   * Curve Shot: choose the ball to curve to (`id`), or with null the one that is easiest to reach, and swing the aim to the clearest
   * route. The player can still move the aim afterwards: the arc is re-drawn from wherever they point.
   */
  _curvePick(ps, id) {
    const eng = this.engine, c = eng.cue, max = this._curveMax(ps), legal = this.rules.targets(this.owner);
    const ids = id != null ? [id] : eng.balls.filter((b) => b.id !== 0 && !b.pocketed && (this.rules.phase === 'break' || legal.includes(b.id))).map((b) => b.id);
    let best = null;
    for (const i of ids) { const b = eng.byId[i]; if (!b) continue; const r = autoCurve(eng.balls, TABLE.pockets, c, b, max, TABLE.L, TABLE.W); if (r && (!best || r.sc > best.sc)) best = { ...r, id: i }; }
    if (best) { ps.target = best.id; this.aim = best.aim; this.audio.play('tick'); if (id != null) this.hud.powers(this); return true; }
    ps.target = id; this.audio.play('deny'); this.hud.toast('CURVE SHOT', 'warn', id != null ? 'NO CLEAR CURVE TO THAT BALL: TRY ANOTHER, OR AIM BY HAND' : 'NO CLEAN CURVE FROM HERE: PICK A BALL AND AIM BY HAND'); this.hud.powers(this);
    return false;
  }
  /** Curve Shot's current plan from the aim: { plan, path } for the chosen ball, or null. */
  _curvePlan(ps, aim = this.aimShown) {
    const t = ps.target != null ? this.engine.byId[ps.target] : null; if (!t || t.pocketed) return null;
    const c = this.engine.cue, plan = planCurve(t, TABLE.pockets, c.x, c.y, aim, this._curveMax(ps)); if (!plan) return null;
    return { plan, path: arcPath(this.engine.balls, c.x, c.y, aim, plan.kappa, plan.total, TABLE.L, TABLE.W), target: t };
  }

  /** Pocket Pull: a click right on a pocket's mouth chooses that pocket by hand. Every other click (including one on a ball) just aims and charges the shot. */
  /** The ball under a click (not the cue ball), or null. */
  _ballAt(x, y) {
    let best = null, bd = R * 1.35;
    for (const b of this.engine.balls) { if (b.id === 0 || b.pocketed) continue; const d = Math.hypot(b.x - x, b.y - y); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  /** Shield: start with the legal ball that sits closest to a pocket (the one most at risk); a click changes it. */
  _autoShield(ps) {
    const legal = this.rules.targets(this.owner); let best = null, bd = Infinity;
    for (const b of this.engine.balls) { if (b.id === 0 || b.pocketed || !legal.includes(b.id)) continue; const d = Math.min(...TABLE.pockets.map((p) => Math.hypot(p.x - b.x, p.y - b.y))); if (d < bd) { bd = d; best = b; } }
    ps.targets = best ? [best.id] : [];
  }
  _pickTarget(ps, x, y) {
    if (ps.armed === 'curve') { const b = this._ballAt(x, y); if (!b) return false; this._curvePick(ps, b.id); return true; }
    if (ps.armed === 'shield' || ps.armed === 'swap') {
      const b = this._ballAt(x, y); if (!b) return false;
      const max = ps.armed === 'shield' ? (powerStats('shield', ps.get('shield') ? ps.get('shield').tier : 1).maxBalls || 1) : 2;
      const i = ps.targets.indexOf(b.id);
      if (i >= 0) ps.targets.splice(i, 1);
      else { if (ps.targets.length >= max) ps.targets.shift(); ps.targets.push(b.id); }
      this.audio.play('tick'); this.hud.powers(this);
      if (ps.armed === 'swap' && ps.targets.length === 2) this._doSwap(ps);
      return true;
    }
    if (ps.armed === 'pull') {
      let best = null, bd = 0.14;
      for (const p of TABLE.pockets) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
      if (best) { ps.target = best.index; ps.manual = true; this.audio.play('tick'); this.hud.powers(this); return true; }
    }
    return false;
  }

  /**
   * While a power that needs a target is armed, pick it for the player from the aim: Ghost Shot passes through the first
   * ball in the line, Pocket Pull pulls the ball you are about to hit toward the pocket it is best placed for. Clicking
   * a ball or pocket overrides this. Nothing here needs a separate click, so the shot is aimed and fired as usual.
   */
  _autoTarget() {
    const ps = this.powers[this.owner - 1];
    if (!ps || !ps.armed || !ps.needsTarget() || ps.manual || ps.armed === 'shield' || ps.armed === 'swap') return;
    const g = computeGuide(this.engine, this.aim);
    if (!g || g.type !== 'ball') { if (ps.armed === 'pull') ps.suggest = null; else ps.target = null; return; }
    if (ps.armed === 'ghost') { ps.target = g.ballId; return; }
    const o = this.engine.byId[g.ballId]; if (!o) { ps.suggest = null; return; }
    let best = null, bs = -Infinity;
    for (const p of TABLE.pockets) {
      const dx = p.x - o.x, dy = p.y - o.y, dn = Math.hypot(dx, dy) || 1;
      const sc = (dx * g.objDir.x + dy * g.objDir.y) / dn - dn * 0.05;
      if (sc > bs) { bs = sc; best = p.index; }
    }
    ps.suggest = best;                                      // Pocket Pull only suggests a pocket: the player has to click one before the shot can go
  }

  /** The first ball along a ray from (x, y) in direction (dx, dy), ignoring some ids: { id, t } where t is the distance at which a ball of the same size would touch it. */
  _rayAhead(x, y, dx, dy, skip = []) {
    let best = null;
    for (const b of this.engine.balls) {
      if (b.id === 0 || b.pocketed || skip.includes(b.id)) continue;
      const px = b.x - x, py = b.y - y, proj = px * dx + py * dy; if (proj <= 0) continue;
      const perp2 = px * px + py * py - proj * proj; if (perp2 >= 4 * R * R) continue;
      const t = proj - Math.sqrt(4 * R * R - perp2);
      if (!best || t < best.t) best = { id: b.id, t };
    }
    return best;
  }
  _railDist(x, y, dx, dy) {
    const lim = (pos, d, lo, hi) => (d > 1e-9 ? (hi - pos) / d : d < -1e-9 ? (lo - pos) / d : Infinity);
    return Math.min(lim(x, dx, R, TABLE.L - R), lim(y, dy, R, TABLE.W - R));
  }

  // ---- Second Chance
  useRewind() {
    const rw = this.rewind;
    if (!rw || this.over || ['rolling', 'striking', 'rewinding'].includes(this.phase)) return false;
    const ps = this.powers[rw.player - 1];
    if (!ps.canRewind()) return false;
    this.rewindHold = false; clearTimeout(this.aiTimer); this.ai.cancel(); this.hud.thinking(false);
    const from = this.engine.balls.map((b) => ({ id: b.id, x: b.x, y: b.y }));
    const pairs = [];
    for (const f of from) { const sv = rw.snap.balls.find((b) => b.id === f.id); if (sv && !sv.pocketed && Math.hypot(sv.x - f.x, sv.y - f.y) > 0.02) pairs.push({ from: { x: f.x, y: f.y }, to: { x: sv.x, y: sv.y }, path: this._shot && this._shot.paths ? this._shot.paths[f.id] : null }); }
    this.rewindAnim = { t0: this.time, dur: 1.1, from, snap: rw.snap, player: rw.player, shot: rw.shot };
    this.effects.push({ kind: 'rewind', pairs, t0: this.time, dur: 1.25 });
    { const c = this.engine.cue; if (c) { this.effects.push({ kind: 'starburst', x: c.x, y: c.y, t0: this.time, dur: 0.9 }); if (this.scene.fx) this.scene.fx.timeBurst(c.x, c.y); if (this.scene.shake) this.scene.shake(7, 0.4); if (this.scene.light) this.scene.light(c.x, c.y, 0x3cc8ff, 4.5, 1); } }
    this.pocketAnims = [];
    this.phase = 'rewinding'; this.audio.quiet = true; this.audio.play('rewind'); this.flashT0 = this.time; this.hud.setLocked(true); this.hud.rewind(this);
    return true;
  }
  skipRewind() { if (this.rewindHold) this.endRewindWindow(); }
  endRewindWindow() {
    this.rewindHold = false;
    if (this.rewind && this.rules.current !== this.rewind.player) this.rewind = null;     // the opponent is about to shoot: the window is over
    this.hud.rewind(this); this.hud.turn(this, {});
    if (this._aiTurn() && this.phase === 'aim') this._scheduleAI();
  }
  _tickRewind() {
    const a = this.rewindAnim; if (!a) return;
    const k = Math.min(1, (this.time - a.t0) / a.dur), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    for (const f of a.from) {
      const sv = a.snap.balls.find((b) => b.id === f.id), b = this.engine.byId[f.id];
      if (!sv || !b || sv.pocketed) continue;
      b.pocketed = false; b.x = f.x + (sv.x - f.x) * e; b.y = f.y + (sv.y - f.y) * e; b.vx = b.vy = 0;
    }
    if (k >= 1) this._finishRewind();
  }
  _finishRewind() {
    const a = this.rewindAnim; this.rewindAnim = null;
    for (const sv of a.snap.balls) Object.assign(this.engine.byId[sv.id], sv);
    if (this.scene.fx) { for (const f of a.from) { const sv = a.snap.balls.find((b) => b.id === f.id); if (sv && !sv.pocketed && Math.hypot(sv.x - f.x, sv.y - f.y) > 0.02) this.scene.fx.restored(sv.x, sv.y); } if (this.scene.light) this.scene.light(TABLE.L / 2, TABLE.W / 2, 0x3cc8ff, 2.5, 0.6); }
    this.rules = cloneRules(a.snap.rules); this.score = [...a.snap.score]; this.lastBreaker = a.snap.lastBreaker;
    this.powers[0].restore(a.snap.powers[0]); this.powers[1].restore(a.snap.powers[1]);
    if (a.snap.matchStats) this.matchStats = { ...a.snap.matchStats };           // a rewound shot never happened
    this.powers[a.player - 1].spendSecond();                       // spent after the table is back
    if (this.xpMatch) this.ledger.revertShot(a.shot);              // the rewound shot gives its XP and charge back
    this.rewind = null; this.rewindHold = false; this._shot = null;
    this.engine.events.length = 0; this.shotEvents = []; this.engine.ghost = null;
    this.effects = this.effects.filter((e) => e.kind !== 'rewind');       // the trails are gone before aiming resumes
    this.audio.quiet = false; this.audio.play('restored');
    this.hud.toast('SECOND CHANCE', 'good', 'SHOT REWOUND');
    this.beginTurn({});
  }

  // ------------------------------------------------------------------ spin preview

  /**
   * The cue ball's path after its first contact, simulated with the dialled-in spin (a copy of the table, a few hundred small steps).
   * Only worked out when the spin is off-centre and only again when the aim, spin, charge or table changes, and never more than ~15 times a second.
   */
  _spinPath() {
    const ex = this.english.x, ey = this.english.y;
    if (Math.hypot(ex, ey) < 0.12) { this._spin = null; return null; }
    const eng = this.engine, c = eng.cue;
    let h = 0; for (const b of eng.balls) if (!b.pocketed) h += b.x * 1000 + b.y * 777 + b.id;
    const pw = this.charging ? Math.max(0.15, this.power) : 0.5;
    const key = `${this.aim.toFixed(4)}|${ex.toFixed(2)}|${ey.toFixed(2)}|${pw.toFixed(2)}|${c.x.toFixed(3)},${c.y.toFixed(3)}|${Math.round(h)}`;
    const s = this._spin;
    if (s && (s.key === key || this.time - s.t < 0.066)) return s.pts;
    const sim = eng.clone({ trackOrientation: false });
    sim.events = [];
    sim.strike({ angle: this.aim, speed: powerToSpeed(pw), offsetX: ex * CUE.maxOffset, offsetY: -ey * CUE.maxOffset, squirt: false });
    const pts = []; let contact = false, last = null, dist = 0, rails = 0, t = 0;
    while (t < 4 && !sim.settled) {
      sim.step(1 / 200); t += 1 / 200;
      const q = sim.cue; if (q.pocketed) break;
      for (const ev of sim.events) {
        if (ev.type === 'ball' && (ev.a === 0 || ev.b === 0) && !contact) { contact = true; pts.push({ x: q.x, y: q.y }); last = { x: q.x, y: q.y }; }
        else if (contact && ev.type === 'rail' && ev.ball === 0) rails++;
      }
      sim.events.length = 0;
      if (!contact) { if (sim.events.length === 0 && Math.hypot(q.vx, q.vy) < 0.02) break; continue; }
      const d = Math.hypot(q.x - last.x, q.y - last.y);
      if (d > 0.02) { pts.push({ x: q.x, y: q.y }); dist += d; last = { x: q.x, y: q.y }; }
      if (dist > 1.1 || rails > 1) break;
    }
    const out = contact && pts.length > 2 ? pts : null;
    this._spin = { key, t: this.time, pts: out };
    return out;
  }

  // ------------------------------------------------------------------ drawing

  _draw() {
    if (!this.engine) return;
    const sc = this.scene;
    const eng = this.engine;
    const humanAim = this.humanTurn() && (this.phase === 'aim' || this.phase === 'striking');
    const aiAim = this._aiTurn() && this.phase === 'aim';
    const showCue = (humanAim || aiAim || this.phase === 'striking' || (this.phase === 'rolling' && this.cueAlpha > 0)) && !eng.cue.pocketed;
    let guide = null;
    // Aiming help follows the opponent: Rookie is generous, World Champ shows only a short line. Practice has the full guide.
    const rank = { off: 0, short: 1, line: 2, pro: 3 };
    const assist = this.settings.get('aimAssist') || 'normal';
    const cap = this.practice || this.twoPlayer ? 'pro' : ({ easy: 'pro', medium: 'pro', hard: 'line', impossible: 'short' }[this.difficulty] || 'pro');
    // Easy: the full guide in every arena. Normal: as generous as the arena allows. Hard: a short line only.
    const style = assist === 'easy' ? 'pro' : assist === 'hard' ? (this.practice || this.twoPlayer ? 'line' : 'short') : (rank[cap] >= rank.pro ? 'pro' : cap);
    if (humanAim && this.phase === 'aim' && style !== 'off') {
      guide = computeGuide(eng, this.aimShown);
      { const gp = this.powers[this.owner - 1];
        if (gp && gp.armed === 'ghost' && gp.target != null) guide = computeGuide(eng, this.aimShown, TABLE, null, [gp.target]);                     // through the ball it passes, on to whatever it meets next
        else if (gp && gp.armed === 'curve') {                                                                                                   // from where the curve ends: the ball it sends, and where the cue ball goes
          const cv = this._curvePlan(gp), e = cv && cv.path.pts[cv.path.pts.length - 1];
          guide = cv && cv.path.hit && cv.path.hit.id === cv.target.id ? computeGuide(eng, cv.path.heading, TABLE, e) : null;
        } }
      if (guide && style === 'short') { const c = eng.cue, L = 0.55; guide = { ...guide, type: 'none', end: { x: c.x + Math.cos(this.aimShown) * L, y: c.y + Math.sin(this.aimShown) * L }, bounce: null, deflect: null }; }
    }
    // Spin preview: with english / follow / draw dialled in, show where the cue ball goes after it hits the first ball
    const spinPath = guide && style === 'pro' && humanAim && this.phase === 'aim' ? this._spinPath() : null;
    const aimPose = (this.phase === 'aim' || this.phase === 'striking') && !eng.cue.pocketed ? { x: eng.cue.x, y: eng.cue.y, angle: this.aimShown } : null;      // the 3D aim camera follows this
    const legal = this.rules.targets(this.owner);
    const placing = this.phase === 'place' && this.humanTurn();
    const needsCall = this.rules.needsCall(this.rules.current) && this.phase === 'aim';

    sc.draw({
      engine: eng,
      time: this.time,
      dt: this._dt,
      water: this.water && (this.poolMode || this.waveMode) ? this.water : null,
      cue: showCue ? { visible: true, angle: this.aimShown, at: this.phase === 'rolling' ? this._cueAt : null, pull: this.cuePull, gap: this.cueGap, offsetX: this.english.x * CUE.maxOffset, alpha: this.cueAlpha } : null,
      canZoom: this.phase === 'aim' && humanAim && !this.view3d, guide, spinPath, english: this.english, aimPose, guide3d: this.view3d ? guide : null, guideStyle: style === 'short' ? 'line' : style, hiGuides: this.settings.get('hiGuides') === true,
      legalFirst: (id) => this.rules.phase === 'break' || legal.includes(id) || (this.mode === '8ball' && this.rules.phase === 'open' && id === 8),
      ghostCue: placing ? this.ghost : null,
      placement: placing ? this.rules.ballInHand : null,
      calledPocket: needsCall || (this.rules.needsCall(this.rules.current) && this.phase !== 'place') ? this.calledPocket : null,
      pocketHints: needsCall && this.humanTurn() ? ((this.rules.forcedPocket && this.rules.forcedPocket(this.rules.current)) != null ? [this.rules.forcedPocket(this.rules.current)] : TABLE.pockets.map((p) => p.index)) : null,
      pocketAnims: this.pocketAnims,
      charge: this.charging || (this.phase === 'striking') ? { p: this.power } : (this.canAct && this.power > 0 ? { p: this.power } : null),
      effects: this.effects,
      cueFx: this._cueFx(),
      overlay: this._powerOverlay(),
      overlayUnder: this.water && (this.poolMode || this.waveMode) ? (g, v) => this.water.draw(g, v, this.engine) : null,
    });
  }
}
