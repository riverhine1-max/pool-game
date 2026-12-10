// The shot replay overlay: letterbox bars, a REPLAY tag, the shot's name, a scrub bar, a speed badge and the Replay Again / Continue buttons.
// The game owns the playback (src/game/game.js: startReplay, _tickReplay); this file draws it and forwards the controls.

const $ = (id) => document.getElementById(id);
const SPEEDS = [0.25, 0.5, 1];

export class ReplayUI {
  constructor() {
    this.g = null; this.root = $('replay-ui');
    if (!this.root) return;
    // a click only continues when the replay has finished AND it lands on the table; controls and blank screen never resume play
    this.root.addEventListener('click', (e) => { const g = this.g; if (!g || !g._rp || !g._rp.ended || e.target.closest('button, .rp-bar')) return; if (g.replayTableHit(e.clientX, e.clientY)) g.replayFinish(); });
    $('rp-cont').addEventListener('click', () => this.g && this.g.replayFinish());
    $('rp-again').addEventListener('click', () => this.g && this.g.replayAgain());
    $('rp-speed').addEventListener('click', () => this.g && this.g.replaySpeed());
    this.busy = false;
    for (const el of this.root.querySelectorAll('.rp-bottom')) { el.addEventListener('pointerenter', () => { this.busy = true; }); el.addEventListener('pointerleave', () => { this.busy = false; }); }
    const bar = $('rp-bar'); let drag = false;
    const seek = (e) => { const r = bar.getBoundingClientRect(); this.g && this.g.replaySeek(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); };
    bar.addEventListener('pointerdown', (e) => { drag = true; bar.setPointerCapture(e.pointerId); seek(e); });
    bar.addEventListener('pointermove', (e) => { if (drag) seek(e); });
    bar.addEventListener('pointerup', () => { drag = false; }); bar.addEventListener('pointercancel', () => { drag = false; });
    addEventListener('keydown', (e) => {
      const g = this.g; if (!g || g.phase !== 'replay') return;
      const k = e.key;
      if (k === 'Enter') { g.replayFinish(); }
      else if (k === 'Escape') { g.replaySkip(); }                       // a safe stop on the last frame, not live play
      else if (k === ' ') { g.replayTogglePause(); }
      else if (k === 'r' || k === 'R') { g.replayAgain(); }
      else if (k === 'ArrowLeft') { g.replayStep(-1); } else if (k === 'ArrowRight') { g.replayStep(1); }
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }
  show(info, g) {
    if (!this.root) return;
    this.g = g;
    $('rp-t').textContent = info.title; $('rp-s').textContent = info.sub;
    this.root.classList.remove('hidden'); void this.root.offsetWidth; this.root.classList.add('on');
    this.update({ k: 0, speed: g._rp.speed, paused: false, ended: false });
  }
  hide() { if (!this.root) return; this.root.classList.remove('on'); this.root.classList.add('hidden'); this.g = null; }
  /** k: 0..1 along the replay; speed; paused; ended */
  update({ k, speed, paused, ended }) {
    if (!this.root) return;
    $('rp-fill').style.width = (k * 100) + '%'; $('rp-head').style.left = (k * 100) + '%';
    $('rp-speed').textContent = (speed === 1 ? '1' : speed) + 'x';
    this.root.classList.toggle('paused', !!paused); this.root.classList.toggle('ended', !!ended);
  }
}
export { SPEEDS };
