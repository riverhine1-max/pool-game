// HUD: everything that lives in the DOM on top of the table during play.

import { TABLE } from '../physics/table.js';
import { BORDER } from '../world/dims.js';
import { powerIcon } from './icons.js';
import { POWERS, powerStats } from '../progress/data.js';
import { ballArt, initial, fitText, ballFor } from './faces.js';
import { ballStill, englishBall } from '../world/ballshow.js';

const BALL_CSS = { 1: '#f5c518', 2: '#1852be', 3: '#d4302b', 4: '#5c2e92', 5: '#ee7a1c', 6: '#108048', 7: '#801c2e', 8: '#16161a' };
const $ = (id) => document.getElementById(id);

function miniBall(id) {
  const base = BALL_CSS[id > 8 ? id - 8 : id];
  const el = document.createElement('span');
  el.className = 'mini off';
  el.dataset.id = id; el.dataset.n = id > 8 ? id - 8 : id;
  el.style.background = id > 8 ? `linear-gradient(180deg, #f7f3e6 0 24%, ${base} 24% 76%, #f7f3e6 76%)` : base;
  el.innerHTML = `<span>${id}</span>`;
  return el;
}

export class HUD {
  constructor(settings) { this.settings = settings; this.toastTimer = null; this.game = null; }

  bind(game) {
    this.game = game;
    const g = game;
    // power meter: press and drag, release to shoot
    let draggingPower = false;
    const dragPower = (e) => { const r = $('power-meter').getBoundingClientRect(); g.setPower(Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height))); };
    $('power-meter').addEventListener('pointerdown', (e) => { if (!g.canAct) return; g.audio.unlock(); draggingPower = true; $('power-meter').setPointerCapture(e.pointerId); dragPower(e); });
    $('power-meter').addEventListener('pointermove', (e) => { if (draggingPower) dragPower(e); });
    $('power-meter').addEventListener('pointerup', () => { if (!draggingPower) return; draggingPower = false; g.releasePower(); });
    $('power-meter').addEventListener('pointercancel', () => { draggingPower = false; g.setPower(0); });

    const sb = $('shoot-button');
    sb.addEventListener('pointerdown', (e) => { e.preventDefault(); sb.setPointerCapture(e.pointerId); g.chargeStart('button'); });
    sb.addEventListener('pointerup', () => g.chargeEnd());
    sb.addEventListener('pointercancel', () => g.cancelPointer());
    sb.addEventListener('lostpointercapture', () => { if (g.charging && g.chargeSource === 'button') g.cancelPointer(); });

    const pad = $('english-pad');
    let dragging = false;
    // the pad's rectangle is read once per touch, not on every move; the dot sits dead centre within a small zone so it is easy to come back to plain
    let rect = null;
    const fromPointer = (e) => {
      const rad = Math.min(rect.width, rect.height) / 2 - 2; let x = (e.clientX - (rect.left + rect.width / 2)) / rad, y = (e.clientY - (rect.top + rect.height / 2)) / rad;
      if (Math.hypot(x, y) < 0.14) { x = 0; y = 0; }
      g.setEnglish(x, y); this.english(g);
    };
    const reset = () => { pad.classList.add('ease'); g.setEnglish(0, 0); this.english(g); setTimeout(() => pad.classList.remove('ease'), 260); };
    pad.addEventListener('pointerdown', (e) => { if (e.button === 2) { reset(); return; } dragging = true; rect = pad.getBoundingClientRect(); pad.setPointerCapture(e.pointerId); pad.classList.add('drag'); fromPointer(e); });
    pad.addEventListener('pointermove', (e) => { if (dragging) fromPointer(e); });
    const stop = () => { dragging = false; pad.classList.remove('drag'); };
    pad.addEventListener('pointerup', stop); pad.addEventListener('pointercancel', stop);
    pad.addEventListener('dblclick', reset); pad.addEventListener('contextmenu', (e) => e.preventDefault());

    // power circles: click to arm (Second Chance is used from the rewind bar)
    $('power-hud').addEventListener('click', (e) => {
      const b = e.target.closest('.pw'); if (!b) return;
      g.audio.unlock();
      if (b.dataset.id === 'second') { if (!g.useRewind()) this.toast('SECOND CHANCE', 'warn', g.rewind ? 'NOT READY' : 'AVAILABLE AFTER YOUR SHOT'); }
      else g.armPower(b.dataset.id);
    });
    $('rewind-btn').addEventListener('click', () => { g.audio.unlock(); g.useRewind(); });
    $('rewind-skip').addEventListener('click', () => g.skipRewind());

    $('chalk-button').addEventListener('click', () => g.chalkUp());
    $('pushout-btn').addEventListener('click', () => g.togglePushOut());
    $('chalk-meter').addEventListener('click', () => g.chalkUp());
    for (const [id, dir] of [['aim-left', 1], ['aim-right', -1]]) {
      const el = $(id); let timer = null, t0 = 0;
      const stop = () => { clearInterval(timer); timer = null; };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); t0 = performance.now(); g.nudgeAim(dir * 0.0015); timer = setInterval(() => g.nudgeAim(dir * (performance.now() - t0 > 700 ? 0.004 : 0.0012)), 30); });
      el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
    }
  }

  // ------------------------------------------------------------------ layout

  /** Place the controls relative to the table. Called after every scene resize. */
  layout(scene) {
    const v = scene.base || scene.view, d = v.dpr;
    const L = v.X(-BORDER) / d, Rr = v.X(TABLE.L + BORDER) / d, T = v.Y(TABLE.W + BORDER) / d, B = v.Y(-BORDER) / d;
    const rail = BORDER * v.s / d, wood = 0.031 * v.s / d;
    const cx = (L + Rr) / 2, cy = (T + B) / 2, tw = Rr - L;
    const rs = document.documentElement.style;
    const put = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
    this._tc = { x: cx, y: cy };
    if (this.game) requestAnimationFrame(() => this.english(this.game));       // the pad has just been resized: put the dot back in proportion                                // the turn card grows out of the middle of the table
    put($('status'), L + tw * 0.27, B - wood);
    this.fitNames();
    { const sb = $(document.body.classList.contains('challenge') ? 'chal-hud' : 'scoreboard').getBoundingClientRect(); $('toast').style.top = Math.round(sb.bottom + 8) + 'px'; }       // the slot sits just under the player name areas
    const pw = $('power-hud');
    if (pw) {
      const mL = L; pw.style.left = (mL > 78 ? Math.round(mL / 2) : 28) + 'px';
      // the stack of power buttons shrinks to fit the room under the spin pad (Practice shows all four)
      const n = Math.max(1, pw.querySelectorAll('.pw').length), top = Math.round(cy + 76), avail = innerHeight - top - 14;
      const compact = innerHeight < 480;                                       // a phone held sideways: no room under the spin pad, so the buttons go in a 2x2 block in the right margin
      pw.classList.toggle('compact', compact); if (compact) pw.classList.remove('two');
      if (compact) {
        const k2 = 0.55, rows = Math.ceil(n / 2), used2 = rows * 54 * k2 + (rows - 1) * 6;
        pw.style.setProperty('--pws', String(k2)); pw.style.left = Math.round(Rr + (innerWidth - Rr) / 2) + 'px'; pw.style.top = Math.round(innerHeight - used2 - 8) + 'px';
      } else {
        const two = n > 4, rows = two ? Math.ceil(n / 2) : n;                  // more than four powers (Practice has seven) go in two columns
        pw.classList.toggle('two', two);
        const each = (avail - 10 * (rows - 1)) / rows - 14;                    // 14px for the small label under each button
        const k = Math.max(0.55, Math.min(1, each / 54));
        pw.style.setProperty('--pws', k.toFixed(3));
        const used = rows * (54 * k + 14) + (rows - 1) * 10 * k;
        pw.style.top = Math.round(Math.min(top, innerHeight - used - 10)) + 'px';
      }
    }
    if (document.body.classList.contains('rail-ui')) {
      const pad = Math.max(30, Math.min(70, Math.round(rail - 6)));
      rs.setProperty('--pad', pad + 'px');
      const meter = Math.max(90, Math.min(240, Math.round((B - T) * 0.4)));
      rs.setProperty('--meter', meter + 'px');
      const eng = $('english-control'), sho = $('shot-control');
      const mL = L, mR = innerWidth - Rr;
      if (mL > 78 && mR > 78) {                                   // room beside the table: the controls sit out in the margins, as in the references
        const big = Math.max(54, Math.min(92, Math.round(Math.min(mL, mR) * 0.62)));
        rs.setProperty('--pad', big + 'px');
        const m2 = Math.max(110, Math.min(260, Math.round((B - T) * 0.42)));
        rs.setProperty('--meter', m2 + 'px');
        eng.style.left = Math.round((mL - big) / 2) + 'px'; eng.style.top = Math.round(cy - (big + 13) / 2) + 'px';
        sho.style.left = Math.round(Rr + (mR - big) / 2) + 'px'; sho.style.right = 'auto'; sho.style.top = Math.round(cy - (m2 + 6 + 30) / 2) + 'px';
      } else {
        eng.style.left = Math.round(L + (rail - pad) / 2) + 'px';
        eng.style.top = Math.round(cy - (pad + 13) / 2) + 'px';
        sho.style.left = Math.round(Rr - rail + (rail - pad) / 2) + 'px';
        sho.style.right = 'auto';
        sho.style.top = Math.round(cy - (meter + 6 + 30) / 2) + 'px';
      }
      // the 3D aim button sits just above the power meter
      const b3 = $('view3d-btn'), sr = sho.getBoundingClientRect();
      const bz = $('zoom-btn'); if (bz && sr.width) { bz.style.left = Math.round(sr.left + sr.width / 2 - 20) + 'px'; bz.style.top = Math.max(8, Math.round(sr.top - 98)) + 'px'; }
      if (b3 && sr.width) { b3.style.left = Math.round(sr.left + sr.width / 2 - 20) + 'px'; b3.style.top = Math.max(8, Math.round(sr.top - 50)) + 'px'; }
    }
  }

  /** Instructional tips go to the one message slot (they are hidden by Settings > Gameplay > Show Gameplay Tips). */
  coach(game) {
    const touch = document.body.classList.contains('touch');
    let t = '';
    if (game.view3d && game.canAct && !game.charging) { this.tip(document.pointerLockElement ? 'Mouse locked: move to turn, up / down to tilt · scroll or ↑ ↓ moves out and up · Esc frees it' : 'Click the table to lock the mouse and turn freely (or push it to a screen edge)'); return; }
    if (game.phase === 'place' && game.humanTurn()) t = touch ? 'Tap to place the cue ball' : 'Click to place the cue ball · Space keeps it here';
    else if (game.canAct) {
      if (game.charging) t = 'Release to shoot';
      else if ((this.settings.get('shots') || 0) < 4) t = touch ? 'Drag to aim · hold Shoot, release to fire' : 'Move to aim · hold click, release to shoot';
    }
    this.tip(t);
  }


  // ------------------------------------------------------------------ powers

  /** The compact charge circles: one per power the shooter brought, with a gold glow when full. */
  powers(game) {
    const box = $('power-hud'); if (!box) return;
    const who = game.humanTurn() ? game.rules.current : 1;                      // the rules know whose turn it is before the game has caught up
    const ps = game.powers[who - 1];
    if (!ps || !ps.slots.length) { box.innerHTML = ''; box._html = ''; box.classList.add('empty'); $('power-tip').classList.add('hidden'); return; }
    box.classList.remove('empty');
    const html = ps.slots.map((s) => {
      const ok = ps.ready(s.id), armed = ps.armed === s.id, resting = !s.spent && s.uses > 0 && s.rest > 0 && !ps.free;
      const cls = ['pw', ok ? 'ready' : '', armed ? 'armed' : '', s.spent || s.uses <= 0 ? 'spent' : '', resting ? 'rest' : '', s.builtIn ? 'builtin' : ''].join(' ').trim();
      const left = ps.free ? '' : s.maxUses > 1 ? `<u>${s.uses}</u>` : '';
      return `<button type="button" class="${cls}" data-id="${s.id}" style="--p:${ok ? 100 : 0}" aria-label="${POWERS[s.id].name}, ${ps.free ? 'unlimited' : s.uses + (s.uses === 1 ? ' use' : ' uses') + ' left'}${resting ? ', resting this turn' : ''}">${powerIcon(s.id, 30)}${left}<i>${resting ? 'RESTING' : s.builtIn ? 'BUILT-IN' : 'SLOT'}</i></button>`;
    }).join('');
    if (box._html !== html) { box.innerHTML = html; box._html = html; }
    const tip = $('power-tip');
    if (ps.armed) {
      const a = ps.armed, need = ps.needsTarget(), got = ps.target != null;
      const sMax = a === 'shield' ? (powerStats('shield', ps.get('shield') ? ps.get('shield').tier : 1).maxBalls || 1) : 0;
      // the instruction sits right under the power's name: what to pick, and how many
      const pick = a === 'shield' ? `PICK ${sMax > 1 ? '1 TO ' + sMax : 'A'} BALL${sMax > 1 ? 'S' : ''} · ${ps.targets.length} CHOSEN`
        : a === 'swap' ? `PICK 2 BALLS · ${ps.targets.length} OF 2`
        : a === 'pull' ? (got ? 'POCKET CHOSEN · CLICK ANOTHER TO CHANGE' : 'CLICK A POCKET FIRST · THE GOLD ONE IS SUGGESTED')
        : a === 'ghost' ? 'AIM AT THE BALL IT PASSES THROUGH'
        : a === 'curve' ? (ps.target != null ? 'CURVING TO THE GLOWING BALL · CLICK ANOTHER TO CHANGE' : 'PICK A BALL TO CURVE TO') : '';
      const line = a === 'curve' ? 'The cue ball curves round anything in the way. Move your aim to change the curve and the cut' : a === 'shield' ? `Click a ball to protect it. It cannot be pocketed until your opponent's next shot is over` : a === 'swap' ? 'Click two balls to trade their places' : a === 'pull' ? 'The ball you hit curves toward the pocket you pick. You cannot shoot until you have picked one' : a === 'ghost' ? 'Aim at the first ball in your line: it will pass through' : POWERS[a].short;
      tip.innerHTML = `<b>${POWERS[a].name.toUpperCase()}</b>${pick ? `<em>${pick}</em>` : ''}<span>${line}</span>`;
      tip.classList.remove('hidden');
    } else tip.classList.add('hidden');
  }

  /** The Second Chance bar: shown after a shot that can still be undone. */
  rewind(game) {
    const bar = $('rewind-bar'); if (!bar) return;
    const show = !!game.rewind && game.phase !== 'rewinding' && game.phase !== 'rolling' && game.phase !== 'striking' && !game.over;
    bar.classList.toggle('hidden', !show);
    if (!show) return;
    $('rewind-count').textContent = game.rewindHold ? Math.max(0, Math.ceil(game.rewindT)) + 's' : '';
    $('rewind-skip').classList.toggle('hidden', !game.rewindHold);
  }

  /** BANK SHOT, COMBO, DOUBLE POCKET, PERFECT CLEAR. */
  notice(text) { this.toast(text, 'good'); }

  // ------------------------------------------------------------------ small displays

  english(game) {
    const { x, y } = game.english, pad = $('english-pad'), off = Math.hypot(x, y);
    // two CSS variables place the dot (no layout reads, no per-move style recalculation of the dot itself)
    pad.style.setProperty('--x', x.toFixed(3)); pad.style.setProperty('--y', y.toFixed(3));
    pad.classList.toggle('risk', off > 0.6);                                   // far from the centre the cue can slip: the pad warns before the shot, not after
    const h = x < -0.15 ? 'LEFT' : x > 0.15 ? 'RIGHT' : '', v = y < -0.15 ? 'TOP' : y > 0.15 ? 'DRAW' : '';
    $('english-readout').textContent = !h && !v ? 'CENTER' : `${v} ${h}`.trim() + (off > 0.6 ? ' · RISK' : '');
    if (this._eb) this._eb.set(x, y);                                                                         // the 3D view's cue ball
    const note = $('e3d-note'); if (note) { const ay = Math.abs(y), ax = Math.abs(x); note.textContent = off < 0.12 ? 'CENTER · ROLLS STRAIGHT' : ay >= ax * 0.8 ? (y < 0 ? 'TOP · FOLLOWS THROUGH' : 'BOTTOM · DRAWS BACK') + (ax > 0.25 ? (x < 0 ? ' · LEFT' : ' · RIGHT') : '') : (x < 0 ? 'LEFT SIDE' : 'RIGHT SIDE'); }
  }
  /** A national-rules decision: a small card with one button per choice. Resolves with the chosen id. */
  ruleChoice({ title, text, options }) {
    return new Promise((resolve) => {
      $('rc-title').textContent = title; $('rc-text').textContent = text; const box = $('rc-opts'); box.innerHTML = '';
      for (const o of options) { const b = document.createElement('button'); b.type = 'button'; b.textContent = o.label; b.addEventListener('click', () => { this.clearChoice(); resolve(o.id); }); box.appendChild(b); }
      $('rule-choice').classList.remove('hidden'); requestAnimationFrame(() => $('rule-choice').classList.add('on')); const f = box.querySelector('button'); if (f) f.focus();
    });
  }
  clearChoice() { const el = $('rule-choice'); if (!el) return; el.classList.remove('on'); el.classList.add('hidden'); }
  /** The 9-ball PUSH OUT button: shown on the second shot of a rack when it is allowed; lit while declared. */
  pushOut(game) {
    const b = $('pushout-btn'); if (!b) return;
    const ok = !!(game.rules && game.rules.pushOutAvailable && game.rules.pushOutAvailable() && game.humanTurn() && game.phase === 'aim');
    b.classList.toggle('hidden', !ok); b.classList.toggle('on', ok && !!game.pushOutArmed);
  }

  /** Show or hide the 3D cue ball that goes with the 3D aim view (drag on it to place the strike). */
  english3d(on, game) {
    if (!on) { if (this._eb) { this._eb.stop(); this._eb = null; } return; }
    const cv = $('e3d-ball'); if (!cv || this._eb) return;
    this._eb = englishBall(cv); if (!this._eb) return;
    if (!cv._wired) {
      cv._wired = true; let drag = false;
      const at = (e) => { const r = cv.getBoundingClientRect(), s = r.width * 0.44; game.setEnglish(((e.clientX - (r.left + r.width / 2)) / s), ((e.clientY - (r.top + r.height / 2)) / s)); this.english(game); };
      cv.addEventListener('pointerdown', (e) => { drag = true; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } at(e); e.preventDefault(); e.stopPropagation(); });
      cv.addEventListener('pointermove', (e) => { if (drag) at(e); }); cv.addEventListener('pointerup', () => { drag = false; });
      cv.addEventListener('dblclick', () => { game.setEnglish(0, 0); this.english(game); });
    }
    this.english(game);
  }
  power(game) { const p = Math.round(game.power * 100); $('power-fill').style.height = p + '%'; $('power-readout').textContent = p || ''; }
  chalk(game) {
    const level = Math.max(0, Math.min(100, game.chalk));
    $('chalk-fill').style.width = level + '%';
    $('chalk-fill').style.background = level < 25 ? 'linear-gradient(90deg,#d63838,#ff8b67)' : level < 55 ? 'linear-gradient(90deg,#d98a2b,#ffe07b)' : 'linear-gradient(90deg,#6aa3d8,#cde8ff)';
    $('chalk-readout').textContent = Math.round(level) + '%';
  }
  thinking(on, name) { if (name) $('thinking-text').textContent = `${name} IS LINING UP`; $('thinking').classList.toggle('hidden', !on); }
  setLocked(locked) { $('shot-control').classList.toggle('locked', locked); $('english-control').classList.toggle('locked', locked); }
  // ---- the one message slot, centred under the player names and above the top rail ----
  // One message at a time: a shot result (FOUL, MISS, SCRATCH) or notice beats a tip; tips come back when it has faded.
  toast(text, kind = '', sub = '') {
    const full = sub ? `${text} · ${sub}` : text;
    this._res = { kind: kind || 'info', lab: null, text: full }; this._resTimer && clearTimeout(this._resTimer);
    this._resTimer = setTimeout(() => { this._res = null; this._renderSlot(); }, 2300);
    this._renderSlot();
  }
  /** A shot result: only the short label. */
  result(label, kind) {
    this._res = { kind, lab: label, text: '' }; this._resTimer && clearTimeout(this._resTimer);
    this._resTimer = setTimeout(() => { this._res = null; this._renderSlot(); }, 2600);
    this._renderSlot();
  }
  tip(text) { this._tip = text || ''; this._renderSlot(); }
  clearToast() { clearTimeout(this._resTimer); this._res = null; this._renderSlot(); }
  _renderSlot() {
    const el = $('toast'); if (!el) return;
    const tipsOn = this.settings.get('tips') !== false;
    const m = this._res || (this._tip && tipsOn ? { kind: 'tip', lab: 'TIP', text: this._tip } : null);
    const key = m ? `${m.kind}|${m.lab}|${m.text}` : '';
    if (!m) { el.classList.remove('show'); return; }
    if (key !== this._slotKey) {
      el.firstElementChild.className = 'm-' + m.kind;
      el.firstElementChild.innerHTML = (m.lab ? `<b>${m.lab}</b>` : '') + (m.lab && m.text ? '<i>·</i>' : '') + (m.text ? `<span>${m.text}</span>` : '');
      this._slotKey = key;
    }
    el.classList.add('show');
  }
  status(text) { $('status').textContent = text; }
  /** The small speaker-off badge beside the menu button (Settings > Accessibility). */
  muteIndicator() {
    const el = $('mute-ind'); if (!el) return;
    const s = this.settings, off = s.get('muteAll') === true || (s.get('musicVol') === 0 && s.get('sfxVol') === 0);
    el.classList.toggle('hidden', !(off && s.get('muteIndicator') !== false));
  }
  show(on) { this.muteIndicator(); $('hud').classList.toggle('hidden', false); $('hud').classList.toggle('show', on); if (!on) this.cancelTurnCard(); }

  // ------------------------------------------------------------------ game state

  reset(game) {
    $('hud').classList.remove('hidden');
    const practice = game.mode === 'practice';
    $('scoreboard').classList.toggle('practice', practice);
    this.setNames(game.names);
    game.english = { x: 0, y: 0 };
    this.english(game); this.power(game); this.chalk(game); this.setLocked(false);
    for (const id of ['tray1', 'tray2', 'tray-mid']) $(id).innerHTML = '';
    this.trayFor = { 1: null, 2: null, mid: null };
    this.thinking(false);
    $('p2').classList.toggle('hidden', practice);
    this._scores(game);
    this.powers(game); this.rewind(game);
  }

  /**
   * Put the player names on the scoreboard, each beside a round face: `this.faces` = { p1, p2 } image URLs (the campaign rival's portrait), or a glossy
   * ball with the player's initial when there is no portrait. Names are always shown in full: they shrink or take a second line to fit.
   */
  faces = { p1: null, p2: null };
  setNames(names) {
    for (const [i, id] of ['name1', 'name2'].entries()) { const el = $(id), n = String(names[i] ?? ''); el.textContent = n; el.title = n; el.setAttribute('aria-label', n); }
    const b1 = ballFor(names[0]), b2 = ballFor(names[1], b1);
    for (const [i, id] of ['face1', 'face2'].entries()) {
      const el = $(id); if (!el) continue; const src = this.faces[i ? 'p2' : 'p1'], n = String(names[i] ?? '');
      el.classList.toggle('photo', !!src);
      const still = src ? null : ballStill(i ? b2 : b1);                       // a real 3D ball, the same one the versus opening shows
      el.innerHTML = src ? `<img alt="" src="${src}" draggable="false">` : still ? `<img class="ball" alt="" src="${still}" draggable="false">` : ballArt(initial(n), i ? 'nine' : 'eight');
    }
    requestAnimationFrame(() => this.fitNames());
  }
  /** Shrink (or wrap) each scoreboard name so all of it shows inside its section; a long name also widens the board a little. */
  fitNames() {
    const sb = $('scoreboard'); if (!sb || !sb.clientWidth) return;
    const longest = Math.max($('name1').textContent.length, $('name2').textContent.length);
    sb.style.setProperty('--sbw', longest > 15 ? 'min(62vw, 940px)' : longest > 11 ? 'min(54vw, 860px)' : 'min(46vw, 760px)');
    fitText($('name1')); fitText($('name2'));
  }

  _scores(game) { $('s1').textContent = game.score[0]; $('s2').textContent = game.score[1]; }

  _refresh(game) {
    const r = game.rules;
    $('scoreboard').classList.toggle('nine', r.type === '9ball');
    for (const p of [1, 2]) {
      $('p' + p).classList.toggle('active', r.current === p && !game.over && game.mode !== 'practice');
      { const f = $('face' + p); if (f) f.classList.toggle('active', r.current === p && !game.over && game.mode !== 'practice'); }
      $('p' + p).querySelector('.grp').textContent = r.groupLabel(p);
    }
    if (r.type === '9ball') {
      const tray = $('tray-mid');
      if (!tray.children.length) for (let i = 1; i <= 9; i++) tray.appendChild(miniBall(i));
      const low = r.lowest();
      for (const m of tray.children) { const id = +m.dataset.id, down = !r.onTable.has(id); m.classList.toggle('on', down); m.classList.toggle('off', !down); m.classList.toggle('target', id === low); }
    } else if (r.type !== 'practice') {
      for (const p of [1, 2]) {
        const group = r.groups[p], tray = $('tray' + p);
        if (this.trayFor[p] !== group) {
          tray.innerHTML = '';
          if (group) for (const id of (group === 'solids' ? [1, 2, 3, 4, 5, 6, 7, 8] : [9, 10, 11, 12, 13, 14, 15, 8])) tray.appendChild(miniBall(id));
          this.trayFor[p] = group;
        }
        if (group) {
          const onEight = r.onEight(p);
          for (const m of tray.children) {
            const id = +m.dataset.id, down = !r.onTable.has(id);
            m.classList.toggle('on', down); m.classList.toggle('off', !down);
            m.classList.toggle('target', id === 8 && onEight);
            if (id === 8) m.style.opacity = down || onEight ? '' : '.45';
          }
        }
      }
    }
    this._scores(game);
  }

  turn(game, { intro = false } = {}) {
    const r = game.rules, who = r.current;
    this.pushOut(game);
    this._refresh(game);
    const nm = game.names[who - 1];
    const two = game.twoPlayer, mine = (w) => !two && w === 1;     // "YOUR shot" only makes sense against the computer
    let text;
    if (game.challenge) text = game.challenge.disc ? 'CHALLENGE WALL — TAKE YOUR SHOT' : 'DAILY CHALLENGE — TAKE YOUR SHOT';
    else if (game.mode === 'practice') text = game.phase === 'place' ? 'PLACE THE CUE BALL' : 'PRACTICE';
    else if (game.phase === 'place') text = r.ballInHand && r.ballInHand.kitchen ? 'PLACE THE CUE BALL BEHIND THE HEAD STRING' : 'BALL IN HAND — PLACE THE CUE BALL';
    else if (r.phase === 'break') text = `BREAK — ${nm}`;
    else if (game.humanTurn() && r.needsCall(who) && r.forcedPocket && r.forcedPocket(who) != null) text = two ? `${nm}: THE 8-BALL GOES IN THE LAST POCKET` : 'THE 8-BALL GOES IN THE LAST POCKET';
    else if (game.humanTurn() && r.needsCall(who)) text = two ? `${nm}: CALL THE 8-BALL — CLICK A POCKET` : 'CALL THE 8-BALL — CLICK A POCKET';
    else if (r.type === '9ball') text = `${mine(who) ? 'YOUR' : nm + "'S"} SHOT — LOWEST BALL IS THE ${r.lowest()}`;
    else text = `${mine(who) ? 'YOUR' : nm + "'S"} SHOT — ${r.groupLabel(who)}`;
    this.status(text);
    this.setLocked(!game.humanTurn() || game.phase === 'rolling' || !!game.hold);
    this.coach(game);
    if (intro && game.mode !== 'practice') this.toast(r.phase === 'break' ? (mine(who) ? 'BREAK SHOT' : `${nm} BREAKS`) : '');
    this.turnCard(game, intro);
    game.audio.setRolling(0);
  }

  /**
   * YOUR TURN / OPPONENT'S TURN: a small card grows out of the middle of the table, flips to its face, holds for 1.4 s, then shrinks and
   * flies to the name of the player whose turn it is, which lights up. 200 ms in, 200 ms out, never blocks input. Shown only when the turn
   * changes hands (and at the start of a rack), never in Practice.
   */
  turnCard(game, intro) {
    if (intro) this._cardFor = null;
    if (game.mode === 'practice' || game.over || game.hold || !this._tc || this.settings.get('turnCard') === false) return;
    const who = game.rules.current;
    if (this._cardFor === who) return;
    this._cardFor = who;
    this.showTurnCard(game, who);
  }

  cancelTurnCard() {
    if (this._cardAnim) { for (const a of this._cardAnim) a.cancel(); this._cardAnim = null; }
    $('turn-card').style.opacity = '0'; $('turn-ring').style.opacity = '0';
  }

  showTurnCard(game, who) {
    const el = $('turn-card'), ring = $('turn-ring');
    if (!el.animate) return;
    this.cancelTurnCard();
    const two = game.twoPlayer, mine = who === 1;                 // player 1 is always gold (the cue ball); player 2 / the opponent is teal (the 8)
    el.className = mine ? 'gold' : 'teal';
    el.querySelector('.tc-text').textContent = two ? `${game.names[who - 1]}'S TURN` : (mine ? 'YOUR TURN' : "OPPONENT'S TURN");
    const nm = $('name' + who).getBoundingClientRect();
    const dx = nm.left + nm.width / 2 - this._tc.x, dy = nm.top + nm.height / 2 - this._tc.y;
    el.style.left = this._tc.x + 'px'; el.style.top = this._tc.y + 'px';
    const T = (x, y, sx, sy, ry) => `translate(-50%, -50%) translate(${x}px, ${y}px) perspective(700px) rotateY(${ry}deg) scale(${sx}, ${sy})`;
    const IN = 200, HOLD = 1400, OUT = 200, N = IN + HOLD + OUT;
    const kf = [
      { offset: 0, opacity: 0, transform: T(0, 0, 0.1, 0.1, 0), easing: 'ease-out' },                                  // GROW: out of the middle as a glowing seed
      { offset: IN * 0.35 / N, opacity: 1, transform: T(0, 0, 0.5, 0.45, 0) },
      { offset: IN * 0.7 / N, opacity: 1, transform: T(0, 0, 0.85, 0.85, 84) },                    // FLIP: edge-on
      { offset: IN / N, opacity: 1, transform: T(0, 0, 1, 1, 0), easing: 'ease-in' },              // REVEAL
      { offset: (IN + HOLD) / N, opacity: 1, transform: T(0, 0, 1, 1, 0), easing: 'ease-in' },
      { offset: 1, opacity: 0.0, transform: T(dx, dy, 0.28, 0.28, 0) },                            // DOCK: shrinks to the player's name
    ];
    el.style.opacity = '';
    const a1 = el.animate(kf, { duration: N, easing: 'linear', fill: 'both' });
    ring.className = mine ? 'gold' : 'teal';
    Object.assign(ring.style, { left: nm.left - 10 + 'px', top: nm.top - 2 + 'px', width: nm.width + 20 + 'px', height: nm.height + 4 + 'px' });
    const a2 = ring.animate([{ opacity: 0, transform: 'scale(1.18)' }, { opacity: 1, transform: 'scale(1)', offset: 0.18 }, { opacity: 1, offset: 0.55 }, { opacity: 0, transform: 'scale(1)' }], { duration: 800, delay: N - OUT * 0.5, easing: 'ease-out', fill: 'both' });
    this._cardAnim = [a1, a2];
    a2.finished.then(() => { if (this._cardAnim && this._cardAnim[0] === a1) { a1.cancel(); a2.cancel(); this._cardAnim = null; el.style.opacity = '0'; ring.style.opacity = '0'; } }, () => {});
  }

  afterShot(game, result, prevPlayer) {
    this._refresh(game);
    const two = game.twoPlayer, you = !two && prevPlayer === 1, nmOf = (p) => (!two && p === 1 ? 'YOU' : game.names[p - 1]);
    if (result.gameOver || game.mode === 'practice') return;
    if (result.foul) {
      this.result(/scratch/i.test(result.foulText.join(' ')) ? 'SCRATCH' : 'FOUL', 'foul');
    } else if (result.assigned) {
      const a = result.assigned;
      this.toast(`${nmOf(a.player)} ${!two && a.player === 1 ? 'ARE' : 'IS'} ${a.group.toUpperCase()}`, 'good');
    } else if (result.respot8 || (result.respot && result.respot.length)) this.toast(result.respot8 ? '8-BALL SPOTTED' : '9-BALL SPOTTED', 'good');
    else if (result.continues) this.toast(you ? 'NICE SHOT' : `${game.names[prevPlayer - 1]} SHOOTS AGAIN`, 'good');
    else if (result.pocketed.length === 0 && game.rules.phase !== 'break') this.result('MISS', 'miss');
  }

  rackOver(game, info) {
    this._refresh(game);
    const name = game.names[info.winner - 1];
    if (!info.decided) this.toast(`${name} TAKES THE RACK`, 'good', `${info.score[0]} – ${info.score[1]}  ·  ${info.reason.toUpperCase()}`);
    this.status(info.decided ? 'MATCH COMPLETE' : 'RACK COMPLETE');
    this.tip('');
  }
}
