// HUD: everything that lives in the DOM on top of the canvas.

import { TABLE } from '../physics/table.js';
import { BORDER } from '../render/tableArt.js';

const BALL_CSS = {
  1: '#f5c518', 2: '#1852be', 3: '#d4302b', 4: '#5c2e92', 5: '#ee7a1c', 6: '#108048', 7: '#801c2e', 8: '#16161a',
};
const NAMES = { 1: 'YOU', 2: 'OPPONENT' };
const $ = (id) => document.getElementById(id);

function miniBall(id) {
  const base = BALL_CSS[id > 8 ? id - 8 : id];
  const el = document.createElement('span');
  el.className = 'mini off';
  el.dataset.id = id;
  el.style.background = id > 8
    ? `linear-gradient(180deg, #f7f3e6 0 24%, ${base} 24% 76%, #f7f3e6 76%)`
    : `radial-gradient(circle at 35% 30%, ${base}, ${base})`;
  el.innerHTML = `<span>${id}</span>`;
  return el;
}

export class HUD {
  constructor(settings) {
    this.settings = settings;
    this.toastTimer = null;
    this.game = null;
  }

  bind(game) {
    this.game = game;
    const g = game;
    const dragPower = (e) => {
      const r = $('power-meter').getBoundingClientRect();
      const p = 1 - (e.clientY - r.top) / r.height;
      g.setPower(Math.max(0, Math.min(1, p)));
    };
    // power meter: press and drag, release to shoot
    let draggingPower = false;
    $('power-meter').addEventListener('pointerdown', (e) => {
      if (!g.canAct) return;
      g.audio.unlock();
      draggingPower = true; $('power-meter').setPointerCapture(e.pointerId); dragPower(e);
    });
    $('power-meter').addEventListener('pointermove', (e) => { if (draggingPower) dragPower(e); });
    const endPower = () => { if (!draggingPower) return; draggingPower = false; g.releasePower(); };
    $('power-meter').addEventListener('pointerup', endPower);
    $('power-meter').addEventListener('pointercancel', () => { draggingPower = false; g.setPower(0); });

    // SHOOT: hold to charge, release to fire
    const sb = $('shoot-button');
    sb.addEventListener('pointerdown', (e) => { e.preventDefault(); sb.setPointerCapture(e.pointerId); g.chargeStart('button'); });
    sb.addEventListener('pointerup', () => g.chargeEnd());
    sb.addEventListener('pointercancel', () => g.chargeEnd());

    // english pad
    const pad = $('english-pad');
    let dragging = false;
    const fromPointer = (e) => {
      const r = pad.getBoundingClientRect(), rad = Math.min(r.width, r.height) / 2 - 2;
      g.setEnglish((e.clientX - (r.left + r.width / 2)) / rad, (e.clientY - (r.top + r.height / 2)) / rad);
      this.english(g);
    };
    pad.addEventListener('pointerdown', (e) => { dragging = true; pad.setPointerCapture(e.pointerId); fromPointer(e); });
    pad.addEventListener('pointermove', (e) => { if (dragging) fromPointer(e); });
    pad.addEventListener('pointerup', () => { dragging = false; });
    pad.addEventListener('dblclick', () => { g.setEnglish(0, 0); this.english(g); });

    $('chalk-button').addEventListener('click', () => g.chalkUp());
    $('chalk-meter').addEventListener('click', () => g.chalkUp());

    // fine-aim arrows (touch): hold to keep turning, speeds up after a moment
    for (const [id, dir] of [['aim-left', 1], ['aim-right', -1]]) {
      const el = $(id); let timer = null, t0 = 0;
      const stop = () => { clearInterval(timer); timer = null; };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); el.setPointerCapture(e.pointerId); t0 = performance.now();
        g.nudgeAim(dir * 0.0015);
        timer = setInterval(() => g.nudgeAim(dir * (performance.now() - t0 > 700 ? 0.004 : 0.0012)), 30);
      });
      el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
    }
  }

  // ------------------------------------------------------------------ layout

  /** Place the controls relative to the table. Called after every scene resize. */
  layout(scene) {
    const v = scene.view, d = v.dpr;
    const L = v.X(-BORDER) / d, Rr = v.X(TABLE.L + BORDER) / d, T = v.Y(TABLE.W + BORDER) / d, B = v.Y(-BORDER) / d;
    const rail = BORDER * v.s / d, wood = 0.041 * v.s / d;
    const cx = (L + Rr) / 2, cy = (T + B) / 2, tw = Rr - L;
    const rootStyle = document.documentElement.style;
    // prompt pills ride on the rails, away from the pockets
    const put = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
    put($('status'), L + tw * 0.27, B - wood);
    put($('coach'), L + tw * 0.73, T + wood);
    $('toast').style.top = Math.round(T + rail + 10) + 'px';

    if (document.body.classList.contains('rail-ui')) {
      const pad = Math.max(30, Math.min(70, Math.round(rail - 6)));
      rootStyle.setProperty('--pad', pad + 'px');
      const meter = Math.max(90, Math.min(240, Math.round((B - T) * 0.4)));
      rootStyle.setProperty('--meter', meter + 'px');
      const eng = $('english-control'), sho = $('shot-control');
      eng.style.left = Math.round(L + (rail - pad) / 2) + 'px';
      eng.style.top = Math.round(cy - (pad + 13) / 2) + 'px';
      sho.style.left = Math.round(Rr - rail + (rail - pad) / 2) + 'px';
      sho.style.right = 'auto';
      sho.style.top = Math.round(cy - (meter + 6 + 30) / 2) + 'px';
      eng.style.bottom = 'auto';
    }
  }

  /** The one-line "what do I do now" hint, shown until the player has taken a few shots. */
  coach(game) {
    const el = $('coach');
    const touch = document.body.classList.contains('touch');
    let t = '';
    if (game.phase === 'place' && game.rules.current === 1) t = touch ? 'TAP TO PLACE THE CUE BALL' : 'CLICK TO PLACE  ·  SPACE KEEPS IT HERE';
    else if (game.canAct) {
      if (game.charging) t = 'RELEASE TO SHOOT';
      else if ((this.settings.get('shots') || 0) < 4) t = touch ? 'DRAG TO AIM  ·  HOLD SHOOT, RELEASE TO FIRE' : 'MOVE TO AIM  ·  HOLD CLICK  ·  RELEASE TO SHOOT  ·  SHIFT = PRECISE';
    }
    el.textContent = t;
    el.classList.toggle('hidden', !t);
  }

  // ------------------------------------------------------------------ small displays

  english(game) {
    const { x, y } = game.english;
    $('english-dot').style.transform = `translate(calc(-50% + ${x * 31}px), calc(-50% + ${y * 31}px))`;
    const h = x < -0.15 ? 'LEFT' : x > 0.15 ? 'RIGHT' : '';
    const v = y < -0.15 ? 'TOP' : y > 0.15 ? 'DRAW' : '';
    $('english-readout').textContent = !h && !v ? 'CENTER' : `${v} ${h}`.trim();
  }

  power(game) {
    const p = Math.round(game.power * 100);
    $('power-fill').style.height = p + '%';
    $('power-readout').textContent = p ? p : '';
  }

  chalk(game) {
    const level = Math.max(0, Math.min(100, game.chalk));
    $('chalk-fill').style.width = level + '%';
    $('chalk-fill').style.background = level < 25 ? 'linear-gradient(90deg,#d63838,#ff8b67)' : level < 55 ? 'linear-gradient(90deg,#d98a2b,#ffe07b)' : 'linear-gradient(90deg,#6aa3d8,#cde8ff)';
    $('chalk-readout').textContent = Math.round(level) + '%';
  }

  thinking(on) { $('thinking').classList.toggle('hidden', !on); }

  setLocked(locked) { $('shot-control').classList.toggle('locked', locked); }

  toast(text, kind = '', sub = '') {
    const t = $('toast');
    t.className = '';
    t.innerHTML = text + (sub ? `<small>${sub}</small>` : '');
    void t.offsetWidth;
    t.className = 'show ' + kind;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { t.classList.remove('show'); }, 1500);
  }

  clearToast() { clearTimeout(this.toastTimer); $('toast').classList.remove('show'); }

  status(text) { $('status').textContent = text; }

  // ------------------------------------------------------------------ game state

  reset(game) {
    $('topbar').classList.remove('hidden');
    $('status').classList.remove('hidden');
    $('english-control').classList.remove('hidden');
    $('shot-control').classList.remove('hidden');
    game.english = { x: 0, y: 0 };
    this.english(game); this.power(game); this.chalk(game); this.setLocked(false);
    this._buildTrays();
    this._scores(game);
    this.thinking(false);
  }

  _buildTrays() {
    for (const p of [1, 2]) $('tray' + p).innerHTML = '';
    this.trayFor = { 1: null, 2: null };
  }

  _scores(game) { $('s1').textContent = game.score[0]; $('s2').textContent = game.score[1]; }

  _refresh(game) {
    const r = game.rules;
    for (const p of [1, 2]) {
      const el = $('p' + p);
      el.classList.toggle('active', r.current === p && !game.over);
      el.querySelector('.grp').textContent = r.groupLabel(p);
      const group = r.groups[p];
      const tray = $('tray' + p);
      if (this.trayFor[p] !== group) {
        tray.innerHTML = '';
        if (group) {
          const ids = group === 'solids' ? [1, 2, 3, 4, 5, 6, 7, 8] : [9, 10, 11, 12, 13, 14, 15, 8];
          for (const id of ids) tray.appendChild(miniBall(id));
        }
        this.trayFor[p] = group;
      }
      if (group) {
        const onEight = r.onEight(p);
        for (const m of tray.children) {
          const id = +m.dataset.id;
          const down = !r.onTable.has(id);
          m.classList.toggle('on', down);
          m.classList.toggle('off', !down);
          m.classList.toggle('target', id === 8 && onEight);
          if (id === 8) m.classList.toggle('off', !down && !onEight);
          if (id === 8 && !down && !onEight) m.style.opacity = '.45';
          else if (id === 8) m.style.opacity = '';
        }
      }
    }
    this._scores(game);
  }

  turn(game, { intro = false } = {}) {
    const r = game.rules;
    this._refresh(game);
    const who = r.current;
    const nm = NAMES[who];
    let text;
    if (game.phase === 'place') text = r.ballInHand && r.ballInHand.kitchen ? 'PLACE THE CUE BALL BEHIND THE HEAD STRING' : 'BALL IN HAND — PLACE THE CUE BALL';
    else if (r.phase === 'break') text = `BREAK — ${nm}`;
    else if (who === 1 && r.needsCall(1)) text = 'CALL THE 8-BALL — CLICK A POCKET';
    else text = `${who === 1 ? 'YOUR' : "OPPONENT'S"} SHOT — ${r.groupLabel(who)}`;
    this.status(text);
    this.setLocked(who !== 1 || game.phase === 'rolling');
    this.coach(game);
    if (intro) this.toast(r.phase === 'break' ? (who === 1 ? 'BREAK SHOT' : 'OPPONENT BREAKS') : '', '', who === 1 ? 'YOUR TURN' : '');
    game.audio.setRolling(0);
  }

  afterShot(game, result, prevPlayer) {
    this._refresh(game);
    const you = prevPlayer === 1;
    const who = you ? 'YOU' : 'OPPONENT';
    if (result.gameOver) return; // game over overlay handles it
    if (result.foul) {
      const next = result.nextPlayer === 1 ? 'YOU' : 'OPPONENT';
      this.toast(`FOUL`, 'foul', `${result.foulText[0].toUpperCase()} · BALL IN HAND ${next === 'YOU' ? 'FOR YOU' : 'FOR OPPONENT'}`);
    } else if (result.assigned) {
      const a = result.assigned;
      this.toast(`${a.player === 1 ? 'YOU ARE' : 'OPPONENT IS'} ${a.group.toUpperCase()}`, 'good');
    } else if (result.respot8) {
      this.toast('8-BALL SPOTTED', 'good');
    } else if (result.continues) {
      this.toast(you ? 'NICE SHOT' : 'OPPONENT SHOOTS AGAIN', 'good');
    } else if (!result.foul && result.pocketed.length === 0 && game.rules.phase !== 'break') {
      this.toast(you ? 'MISS' : 'OPPONENT MISSES', '');
    }
  }

  gameOver(game, over) {
    this._refresh(game);
    const win = over.winner === 1;
    $('over-title').textContent = win ? 'YOU WIN' : 'OPPONENT WINS';
    $('over-reason').textContent = over.reason + (win ? '' : '');
    $('over-score').textContent = `${game.score[0]} – ${game.score[1]}`;
    setTimeout(() => $('over-screen').classList.remove('hidden'), 900);
    this.status(win ? 'RACK WON' : 'RACK LOST');
    $('coach').classList.add('hidden');
  }
}
