// HUD: everything that lives in the DOM on top of the table during play.

import { TABLE } from '../physics/table.js';
import { BORDER } from '../world/dims.js';

const BALL_CSS = { 1: '#f5c518', 2: '#1852be', 3: '#d4302b', 4: '#5c2e92', 5: '#ee7a1c', 6: '#108048', 7: '#801c2e', 8: '#16161a' };
const $ = (id) => document.getElementById(id);

function miniBall(id) {
  const base = BALL_CSS[id > 8 ? id - 8 : id];
  const el = document.createElement('span');
  el.className = 'mini off';
  el.dataset.id = id;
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
    sb.addEventListener('pointercancel', () => g.chargeEnd());

    const pad = $('english-pad');
    let dragging = false;
    const fromPointer = (e) => { const r = pad.getBoundingClientRect(), rad = Math.min(r.width, r.height) / 2 - 2; g.setEnglish((e.clientX - (r.left + r.width / 2)) / rad, (e.clientY - (r.top + r.height / 2)) / rad); this.english(g); };
    pad.addEventListener('pointerdown', (e) => { dragging = true; pad.setPointerCapture(e.pointerId); fromPointer(e); });
    pad.addEventListener('pointermove', (e) => { if (dragging) fromPointer(e); });
    pad.addEventListener('pointerup', () => { dragging = false; });
    pad.addEventListener('dblclick', () => { g.setEnglish(0, 0); this.english(g); });

    $('chalk-button').addEventListener('click', () => g.chalkUp());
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
    const v = scene.view, d = v.dpr;
    const L = v.X(-BORDER) / d, Rr = v.X(TABLE.L + BORDER) / d, T = v.Y(TABLE.W + BORDER) / d, B = v.Y(-BORDER) / d;
    const rail = BORDER * v.s / d, wood = 0.031 * v.s / d;
    const cx = (L + Rr) / 2, cy = (T + B) / 2, tw = Rr - L;
    const rs = document.documentElement.style;
    const put = (el, x, y) => { el.style.left = x + 'px'; el.style.top = y + 'px'; };
    put($('status'), L + tw * 0.27, B - wood);
    put($('coach'), L + tw * 0.73, T + wood);
    $('toast').style.top = Math.round(T + rail + 12) + 'px';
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
    }
  }

  coach(game) {
    const el = $('coach');
    const touch = document.body.classList.contains('touch');
    let t = '';
    if (game.phase === 'place' && game.humanTurn()) t = touch ? 'TAP TO PLACE THE CUE BALL' : 'CLICK TO PLACE  ·  SPACE KEEPS IT HERE';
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
    const h = x < -0.15 ? 'LEFT' : x > 0.15 ? 'RIGHT' : '', v = y < -0.15 ? 'TOP' : y > 0.15 ? 'DRAW' : '';
    $('english-readout').textContent = !h && !v ? 'CENTER' : `${v} ${h}`.trim();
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
  toast(text, kind = '', sub = '') {
    const t = $('toast');
    t.className = ''; t.innerHTML = text + (sub ? `<small>${sub}</small>` : ''); void t.offsetWidth; t.className = 'show ' + kind;
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
  }
  clearToast() { clearTimeout(this.toastTimer); $('toast').classList.remove('show'); }
  status(text) { $('status').textContent = text; }
  show(on) { $('hud').classList.toggle('hidden', false); $('hud').classList.toggle('show', on); }

  // ------------------------------------------------------------------ game state

  reset(game) {
    $('hud').classList.remove('hidden');
    const practice = game.mode === 'practice';
    $('scoreboard').classList.toggle('practice', practice);
    $('name1').textContent = game.names[0]; $('name2').textContent = game.names[1];
    game.english = { x: 0, y: 0 };
    this.english(game); this.power(game); this.chalk(game); this.setLocked(false);
    for (const id of ['tray1', 'tray2', 'tray-mid']) $(id).innerHTML = '';
    this.trayFor = { 1: null, 2: null, mid: null };
    this.thinking(false);
    $('p2').classList.toggle('hidden', practice);
    this._scores(game);
  }

  _scores(game) { $('s1').textContent = game.score[0]; $('s2').textContent = game.score[1]; }

  _refresh(game) {
    const r = game.rules;
    for (const p of [1, 2]) {
      $('p' + p).classList.toggle('active', r.current === p && !game.over && game.mode !== 'practice');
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
    this._refresh(game);
    const nm = game.names[who - 1];
    const two = game.twoPlayer, mine = (w) => !two && w === 1;     // "YOUR shot" only makes sense against the computer
    let text;
    if (game.mode === 'practice') text = game.phase === 'place' ? 'PLACE THE CUE BALL' : 'PRACTICE';
    else if (game.phase === 'place') text = r.ballInHand && r.ballInHand.kitchen ? 'PLACE THE CUE BALL BEHIND THE HEAD STRING' : 'BALL IN HAND — PLACE THE CUE BALL';
    else if (r.phase === 'break') text = `BREAK — ${nm}`;
    else if (game.humanTurn() && r.needsCall(who)) text = two ? `${nm}: CALL THE 8-BALL — CLICK A POCKET` : 'CALL THE 8-BALL — CLICK A POCKET';
    else if (r.type === '9ball') text = `${mine(who) ? 'YOUR' : nm + "'S"} SHOT — LOWEST BALL IS THE ${r.lowest()}`;
    else text = `${mine(who) ? 'YOUR' : nm + "'S"} SHOT — ${r.groupLabel(who)}`;
    this.status(text);
    this.setLocked(!game.humanTurn() || game.phase === 'rolling' || !!game.hold);
    this.coach(game);
    if (intro && game.mode !== 'practice') this.toast(r.phase === 'break' ? (mine(who) ? 'BREAK SHOT' : `${nm} BREAKS`) : '', '', mine(who) ? 'YOUR TURN' : (two ? `${nm}'S TURN` : ''));
    game.audio.setRolling(0);
  }

  afterShot(game, result, prevPlayer) {
    this._refresh(game);
    const two = game.twoPlayer, you = !two && prevPlayer === 1, nmOf = (p) => (!two && p === 1 ? 'YOU' : game.names[p - 1]);
    if (result.gameOver || game.mode === 'practice') return;
    if (result.foul) {
      const next = nmOf(result.nextPlayer);
      this.toast('FOUL', 'foul', `${(result.foulText[0] || '').toUpperCase()} · BALL IN HAND FOR ${next}`);
    } else if (result.assigned) {
      const a = result.assigned;
      this.toast(`${nmOf(a.player)} ${!two && a.player === 1 ? 'ARE' : 'IS'} ${a.group.toUpperCase()}`, 'good');
    } else if (result.respot8 || (result.respot && result.respot.length)) this.toast(result.respot8 ? '8-BALL SPOTTED' : '9-BALL SPOTTED', 'good');
    else if (result.continues) this.toast(you ? 'NICE SHOT' : `${game.names[prevPlayer - 1]} SHOOTS AGAIN`, 'good');
    else if (result.pocketed.length === 0 && game.rules.phase !== 'break') this.toast(you ? 'MISS' : `${game.names[prevPlayer - 1]} MISSES`, '');
  }

  rackOver(game, info) {
    this._refresh(game);
    const name = game.names[info.winner - 1];
    if (!info.decided) this.toast(`${name} TAKES THE RACK`, 'good', `${info.score[0]} – ${info.score[1]}  ·  ${info.reason.toUpperCase()}`);
    this.status(info.decided ? 'MATCH COMPLETE' : 'RACK COMPLETE');
    $('coach').classList.add('hidden');
  }
}
