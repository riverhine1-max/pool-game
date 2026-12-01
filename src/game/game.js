// Game controller: owns the engine, rules, input, the shot state machine and the HUD hooks.
//
// phases:  place -> aim -> striking -> rolling -> (resolve) -> place | aim -> ... -> over
// The human is player 1, the opponent is player 2 (AI).

import { Engine, powerToSpeed } from '../physics/engine.js';
import { TABLE } from '../physics/table.js';
import { R, CUE } from '../physics/constants.js';
import { newRack, mulberry32 } from '../rules/rack.js';
import { EightBall, validPlacement, nearestPlacement, respotPosition } from '../rules/eightBall.js';
import { computeGuide } from '../render/guide.js';
import { AIPlayer } from '../ai/ai.js';

const STEP = 1 / 240;
const STRIKE_MS = 110;
const PULL_MAX = 0.32;

export class Game {
  /**
   * @param {object} deps { scene, audio, hud, storage }
   */
  constructor({ scene, audio, hud, settings }) {
    this.scene = scene; this.audio = audio; this.hud = hud; this.settings = settings;
    this.difficulty = 'medium';
    this.score = [0, 0];
    this.poolMode = false; this.waveMode = false;
    this.water = null;
    this.aiTimer = null;
    this.running = false;
    this.rngSeed = (Math.random() * 2 ** 32) >>> 0;
    this.time = 0;
    this.effects = []; this.pocketAnims = [];
    this.chalk = 100;
    this.english = { x: 0, y: 0 };
    this.power = 0; this.charging = false; this.chargeDir = 1;
    this.pull = null;          // drag-pullback state
    this.mouseWorld = { x: 1, y: 0.6 };
    this.aim = 0; this.fine = 0;
    this.ghost = null;
    this.calledPocket = null; this.autoCall = true;
    this.cueAlpha = 1; this.cueGap = 0.012; this.cuePull = 0;
    this.strikeT = 0;
    this.phase = 'menu';
    this.owner = 1;            // whose shot it is (mirrors rules.current)
    this.ai = new AIPlayer();
    this.lastTs = 0;
    this._loop = this._loop.bind(this);
  }

  // ------------------------------------------------------------------ lifecycle

  start(difficulty) {
    if (difficulty) this.difficulty = difficulty;
    this.score = [0, 0];
    this.paused = false;
    this.newRack(1);
    if (!this.running) { this.running = true; this.lastTs = 0; requestAnimationFrame(this._loop); }
  }

  /** Next rack of the same session: the breaker alternates. */
  nextRack() { this.newRack(this.lastBreaker === 1 ? 2 : 1); }

  newRack(breaker) {
    this.lastBreaker = breaker;
    clearTimeout(this.aiTimer);
    this.ai.cancel();
    const rng = mulberry32((Math.random() * 2 ** 32) >>> 0);
    this.rng = rng;
    this.engine = newRack(TABLE, rng, { trackOrientation: true });
    this._applyModeToEngine();
    this.rules = new EightBall({ breaker });
    this.effects = []; this.pocketAnims = [];
    this.calledPocket = null;
    this.power = 0; this.charging = false; this.pull = null;
    this.cuePull = 0; this.cueAlpha = 1;
    this.shotEvents = [];
    this.over = null;
    this.hud.reset(this);
    this.beginTurn({ intro: true });
  }

  restartMatch() { this.start(this.difficulty); }

  setDifficulty(d) {
    this.difficulty = d;
    if (this.rules && this.rules.current === 2 && this.phase === 'aim') { this.ai.cancel(); this._scheduleAI(); }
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
    const inHand = r.ballInHand;
    // ball in hand: make sure the cue ball is on the table
    const cue = this.engine.cue;
    if (cue.pocketed) {
      cue.pocketed = false; cue.pocket = -1;
      cue.vx = cue.vy = cue.wx = cue.wy = cue.wz = 0;
      const p = nearestPlacement(this.engine, TABLE.headSpot.x, TABLE.headSpot.y, !!(inHand && inHand.kitchen));
      cue.x = p.x; cue.y = p.y;
    }
    this.calledPocket = null; this.autoCall = true;
    this.power = 0; this.cuePull = 0; this.cueAlpha = 1; this.strikeT = 0;
    this.pull = null; this.charging = false;
    this.fine = 0;
    this.shotEvents = [];
    this.engine.events.length = 0;
    this.hud.power(this);

    if (inHand && this.owner === 1) {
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
    this.hud.turn(this, { intro });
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

  _scheduleAI() {
    clearTimeout(this.aiTimer);
    this.aiTimer = setTimeout(() => this._runAI(), 650);
  }

  async _runAI() {
    if (this.phase !== 'aim' || this.rules.current !== 2) return;
    const token = ++this._aiToken || (this._aiToken = 1);
    this.hud.thinking(true);
    const plan = await this.ai.choose({
      engine: this.engine, rules: this.rules, difficulty: this.difficulty, rng: this.rng,
      calledPocketFor8: (p) => { this.calledPocket = p; },
    });
    this.hud.thinking(false);
    if (this.phase !== 'aim' || this.rules.current !== 2 || !plan) return;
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

  get canAct() { return this.phase === 'aim' && this.rules.current === 1 && !this.over; }

  pointerMove(x, y) {
    this.mouseWorld = { x, y };
    if (this.phase === 'place' && this.rules.current === 1) {
      const kitchen = !!(this.rules.ballInHand && this.rules.ballInHand.kitchen);
      const valid = validPlacement(this.engine, x, y, kitchen);
      this.ghost = { x, y, valid };
      return;
    }
    if (this.canAct && !this.pull) {
      const c = this.engine.cue;
      if (Math.hypot(x - c.x, y - c.y) > 0.02) this.aim = Math.atan2(y - c.y, x - c.x);
    } else if (this.pull) {
      const dx = Math.cos(this.aim), dy = Math.sin(this.aim);
      const back = -((x - this.pull.sx) * dx + (y - this.pull.sy) * dy);
      this.pull.dist = Math.max(0, back);
      this.power = Math.min(1, this.pull.dist / PULL_MAX);
      this.cuePull = this.pull.dist > PULL_MAX ? PULL_MAX : this.pull.dist;
      this.hud.power(this);
    }
  }

  pointerDown(x, y, button) {
    this.audio.unlock();
    if (this.phase === 'place' && this.rules.current === 1) {
      const kitchen = !!(this.rules.ballInHand && this.rules.ballInHand.kitchen);
      if (validPlacement(this.engine, x, y, kitchen)) {
        this.engine.cue.x = x; this.engine.cue.y = y;
        this.rules.ballInHand = null; this.ghost = null;
        this.phase = 'aim';
        this.audio.play('place');
        this.hud.turn(this, {});
      } else this.audio.play('deny');
      return;
    }
    if (!this.canAct) return;
    if (button === 2) { this.pull = null; this.cuePull = 0; this.power = 0; this.hud.power(this); return; }
    // clicking a pocket calls it for the 8-ball
    if (this.rules.needsCall(1)) {
      for (const p of TABLE.pockets) {
        if (Math.hypot(p.x - x, p.y - y) < 0.11) { this.calledPocket = p.index; this.autoCall = false; this.audio.play('tick'); this.hud.turn(this, {}); return; }
      }
    }
    this.pull = { sx: x, sy: y, dist: 0 };
  }

  pointerUp() {
    if (!this.pull) return;
    const pw = this.power;
    this.pull = null;
    if (pw > 0.035 && this.canAct) this._fire({ angle: this.aim, power: pw });
    else { this.cuePull = 0; this.power = 0; this.hud.power(this); }
  }

  nudgeAim(delta) { if (this.canAct && !this.pull) this.aim += delta; }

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

  // SHOOT button / space: hold to charge (power sweeps up and down), release to fire
  chargeStart() {
    this.audio.unlock();
    if (!this.canAct || this.charging) return;
    this.charging = true; this.power = 0; this.chargeDir = 1;
  }
  chargeEnd() {
    if (!this.charging) return;
    this.charging = false;
    if (this.canAct && this.power > 0.035) this._fire({ angle: this.aim, power: this.power });
    else { this.power = 0; this.cuePull = 0; this.hud.power(this); }
  }

  setEnglish(x, y) {
    const d = Math.hypot(x, y);
    if (d > 1) { x /= d; y /= d; }
    this.english = { x, y };
  }

  chalkUp() { this.chalk = 100; this.audio.play('chalk'); this.hud.chalk(this); }

  // ------------------------------------------------------------------ shooting

  _fire({ angle, power, offsetX, offsetY, fromAI = false }) {
    if (this.phase !== 'aim') return;
    const human = !fromAI;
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

    this.phase = 'striking';
    this.strikeT = 0;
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
    const s = this._pending;
    const eng = this.engine;
    eng.events.length = 0;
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
    if (this.water) this.water.shotStarted();
  }

  // ------------------------------------------------------------------ the loop

  _loop(ts) {
    if (!this.running) return;
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (ts - (this.lastTs || ts)) / 1000);
    this.lastTs = ts;
    if (this.paused) { this._draw(); return; }
    this.time += dt;
    this._update(dt);
    this._draw();
  }

  _update(dt) {
    if (!this.engine) return;
    const ph = this.phase;

    if (this.charging) {
      this.power += this.chargeDir * dt * 0.95;
      if (this.power >= 1) { this.power = 1; this.chargeDir = -1; }
      if (this.power <= 0) { this.power = 0; this.chargeDir = 1; }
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
      this.cueAlpha = Math.max(0, 1 - (this.time - this.cueFade) / 0.35);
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
    // let the last slow creep run faster so turns don't drag
    let maxV = 0;
    for (const b of eng.balls) if (!b.pocketed) { const v = Math.hypot(b.vx, b.vy); if (v > maxV) maxV = v; }
    const speedUp = maxV < 0.35 ? 2.4 : 1;
    let left = dt * speedUp;
    this.rollTime += dt;
    this.audio.setRolling(Math.min(8, maxV * 1.3));
    while (left > 1e-9) {
      const h = Math.min(STEP, left);
      eng.step(h);
      left -= h;
      if (eng.settled) break;
    }
    // consume events: sounds, effects, pocket animation, and keep for the rules
    for (const ev of eng.events) {
      this.shotEvents.push(ev);
      this._eventFx(ev);
    }
    eng.events.length = 0;
    if (eng.settled || this.rollTime > 45) this._resolveShot();
  }

  _eventFx(ev) {
    if (ev.type === 'ball') {
      if (this.water && this.poolMode && ev.speed > 0.8) this.water.splash(ev.x, ev.y, 0.0016 * Math.min(ev.speed, 6), 0.05);
      this.audio.play('ball', { speed: ev.speed });
      if (ev.speed > 1.2) this.effects.push({ kind: 'spark', x: ev.x, y: ev.y, t0: this.time, dur: 0.14, strength: Math.min(1.4, ev.speed / 5) });
    } else if (ev.type === 'rail') this.audio.play('rail', { speed: ev.speed });
    else if (ev.type === 'jaw') this.audio.play('jaw', { speed: ev.speed });
    else if (ev.type === 'pocket') {
      const b = this.engine.byId[ev.ball];
      this.audio.play('pocket', { speed: ev.speed });
      if (this.water && this.poolMode) { const pk = TABLE.pockets[ev.pocket]; this.water.splash(Math.min(TABLE.L, Math.max(0, pk.x)), Math.min(TABLE.W, Math.max(0, pk.y)), 0.012, 0.09); this.audio.play('splash', { amp: 1 }); }
      this.pocketAnims.push({ ball: { ...b }, x: ev.x, y: ev.y, pocket: ev.pocket, t0: this.time, dur: 0.28 });
    }
  }

  _resolveShot() {
    const eng = this.engine;
    const called = this.calledPocket;
    const prevPlayer = this.rules.current;
    const result = this.rules.resolveShot({ events: this.shotEvents, calledPocket: called });
    this.lastResult = result;

    // 8 on the break: put it back on the table
    if (result.respot8) {
      const eight = eng.byId[8];
      const pos = respotPosition(eng);
      eight.pocketed = false; eight.pocket = -1; eight.x = pos.x; eight.y = pos.y;
      eight.vx = eight.vy = 0; eight.wx = eight.wy = eight.wz = 0;
    }
    this.hud.afterShot(this, result, prevPlayer);

    this.audio.setRolling(0);
    if (result.gameOver) {
      this.over = result.gameOver;
      this.score[result.gameOver.winner - 1]++;
      this.phase = 'over';
      this.hud.gameOver(this, result.gameOver);
      this.audio.play(result.gameOver.winner === 1 ? 'win' : 'lose');
      return;
    }
    if (result.foul) this.audio.play('foul');
    this.phase = 'resolve';
    this.resolveT = result.foul || result.messages.length ? 1.15 : 0.45;
  }

  _afterResolve() {
    this.beginTurn({});
  }

  // ------------------------------------------------------------------ drawing

  _draw() {
    if (!this.engine) return;
    const sc = this.scene;
    const eng = this.engine;
    const humanAim = this.rules.current === 1 && (this.phase === 'aim' || this.phase === 'striking');
    const aiAim = this.rules.current === 2 && this.phase === 'aim';
    const showCue = (humanAim || aiAim || this.phase === 'striking' || (this.phase === 'rolling' && this.cueAlpha > 0)) && !eng.cue.pocketed;
    let guide = null;
    if (humanAim && this.phase === 'aim' && this.settings.get('guide') !== 'off') guide = computeGuide(eng, this.aim);
    const legal = this.rules.targets(this.owner);
    const placing = this.phase === 'place' && this.rules.current === 1;
    const needsCall = this.rules.needsCall(this.rules.current) && this.phase === 'aim';

    sc.draw({
      engine: eng,
      time: this.time,
      cue: showCue ? { visible: true, angle: this.aim, pull: this.cuePull, gap: this.cueGap, offsetX: this.english.x * CUE.maxOffset, alpha: this.cueAlpha } : null,
      guide, guideStyle: this.settings.get('guide'),
      legalFirst: (id) => this.rules.phase === 'break' || legal.includes(id),
      ghostCue: placing ? this.ghost : null,
      placement: placing ? this.rules.ballInHand : null,
      calledPocket: needsCall || (this.rules.needsCall(this.rules.current) && this.phase !== 'place') ? this.calledPocket : null,
      pocketHints: needsCall && this.rules.current === 1 ? TABLE.pockets.map((p) => p.index) : null,
      pocketAnims: this.pocketAnims,
      effects: this.effects,
      overlayUnder: this.water && (this.poolMode || this.waveMode) ? (g, v) => this.water.draw(g, v, this.engine) : null,
    });
  }
}
