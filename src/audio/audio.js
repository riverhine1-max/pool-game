// Procedural audio. Every sound is synthesised from oscillators and filtered noise, scaled by
// impact speed, so there are no asset files to load and no two clicks sound identical.

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.roll = null;
    this.ambience = null;
    this.lastPlay = {};
  }

  /** Browsers only allow audio after a user gesture. Safe to call repeatedly. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch { return; }
    const c = this.ctx;
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp); comp.connect(c.destination);
    this.setVolume(this.settings.get('sfx'));

    // one second of white noise, reused everywhere
    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;

    this._startBeds();
  }

  setVolume(v) { if (this.master) this.master.gain.value = Math.max(0, Math.min(1, v)); }

  setAmbience(on) { if (this.ambienceGain) this.ambienceGain.gain.setTargetAtTime(on ? 0.05 : 0, this.ctx.currentTime, 0.4); }

  _startBeds() {
    const c = this.ctx;
    // lounge room tone: very quiet brown-ish noise
    const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    this.ambienceGain = c.createGain();
    this.ambienceGain.gain.value = this.settings.get('ambience') ? 0.05 : 0;
    src.connect(lp); lp.connect(this.ambienceGain); this.ambienceGain.connect(this.master);
    src.start();
    // balls rolling on cloth: a soft hush whose level follows how fast things are moving
    const rs = c.createBufferSource(); rs.buffer = this.noise; rs.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    this.rollGain = c.createGain(); this.rollGain.gain.value = 0;
    rs.connect(bp); bp.connect(this.rollGain); this.rollGain.connect(this.master);
    rs.start();
  }

  /** speed: sum of ball speeds (m/s) on the table; drives the rolling hush. */
  setRolling(speedSum) {
    if (!this.rollGain) return;
    const g = Math.min(0.11, speedSum * 0.012);
    this.rollGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.08);
  }

  // -- building blocks -------------------------------------------------------------------

  _tone(freq, dur, gain, { type = 'sine', slideTo = null, delay = 0, attack = 0.001 } = {}) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  _burst(dur, gain, { type = 'bandpass', freq = 3000, q = 1, delay = 0, sweepTo = null } = {}) {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.5, dur + 0.02);
  }

  // -- the sounds ------------------------------------------------------------------------

  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = performance.now();
    // never stack the same voice more than a few times per frame
    if (name === 'ball' || name === 'rail' || name === 'jaw') {
      if (now - (this.lastPlay[name] || 0) < 12) return;
      this.lastPlay[name] = now;
    }
    const fn = this['_' + name];
    if (fn) fn.call(this, o);
  }

  _ball({ speed = 1 }) {
    const v = Math.min(1, 0.07 + Math.pow(speed / 6, 0.7) * 0.93);
    const f1 = 2150 + Math.random() * 350, f2 = 4900 + Math.random() * 600;
    this._tone(f1, 0.05 + 0.03 * v, 0.20 * v, { type: 'sine' });
    this._tone(f2, 0.028, 0.10 * v, { type: 'sine' });
    this._tone(310, 0.05, 0.22 * v, { type: 'sine', slideTo: 190 });
    this._burst(0.012, 0.28 * v, { type: 'highpass', freq: 3500, q: 0.7 });
  }

  _rail({ speed = 1 }) {
    const v = Math.min(1, 0.1 + speed / 6);
    this._tone(135, 0.11, 0.38 * v, { type: 'sine', slideTo: 62 });
    this._burst(0.07, 0.20 * v, { type: 'lowpass', freq: 900, sweepTo: 260 });
    this._burst(0.012, 0.06 * v, { type: 'highpass', freq: 3000 });
  }

  _jaw({ speed = 1 }) {
    const v = Math.min(1, 0.12 + speed / 5);
    this._tone(210, 0.06, 0.30 * v, { type: 'triangle', slideTo: 120 });
    this._burst(0.04, 0.20 * v, { type: 'bandpass', freq: 1700, q: 1.2 });
  }

  _pocket({ speed = 1 }) {
    const v = Math.min(1, 0.25 + speed / 5);
    this._tone(95, 0.22, 0.45 * v, { type: 'sine', slideTo: 55 });
    this._burst(0.28, 0.20 * v, { type: 'lowpass', freq: 1100, sweepTo: 180 });
    // the ball rattling down the leather return
    for (let i = 0; i < 4; i++) this._burst(0.03, 0.10 * v * (1 - i * 0.2), { type: 'bandpass', freq: 900 - i * 110, q: 2, delay: 0.13 + i * 0.075 });
    this._tone(260, 0.04, 0.12 * v, { delay: 0.5 });
  }

  _cue({ power = 0.5, miscue = false }) {
    const v = 0.28 + 0.72 * power;
    this._tone(880, 0.05, 0.30 * v, { type: 'sine', slideTo: 520 });
    this._tone(190, 0.06, 0.34 * v, { type: 'sine', slideTo: 110 });
    this._burst(0.014, 0.30 * v, { type: 'bandpass', freq: 2600, q: 0.9 });
    if (miscue) { this._burst(0.12, 0.25, { type: 'bandpass', freq: 5200, q: 4 }); this._tone(1500, 0.08, 0.10, { type: 'sawtooth', slideTo: 900 }); }
  }

  _chalk() { this._burst(0.2, 0.16, { type: 'bandpass', freq: 4200, q: 0.8 }); this._burst(0.1, 0.1, { type: 'highpass', freq: 6000, delay: 0.14 }); }
  _place() { this._tone(180, 0.09, 0.28, { slideTo: 120 }); this._burst(0.03, 0.12, { type: 'lowpass', freq: 800 }); }
  _deny() { this._tone(120, 0.12, 0.2, { type: 'square', slideTo: 90 }); }
  _tick() { this._tone(1300, 0.025, 0.10); this._burst(0.01, 0.06, { type: 'highpass', freq: 4000 }); }
  _foul() { this._tone(150, 0.22, 0.28, { type: 'triangle', slideTo: 110 }); this._tone(112, 0.3, 0.26, { type: 'triangle', slideTo: 80, delay: 0.14 }); }
  _splash({ amp = 0.5 }) { this._burst(0.35, 0.16 * amp, { type: 'bandpass', freq: 1500, q: 0.5, sweepTo: 400 }); }

  _boom() { this._tone(70, 0.35, 0.55, { type: 'sine', slideTo: 38 }); this._burst(0.3, 0.45, { type: 'lowpass', freq: 1400, sweepTo: 200 }); this._burst(0.05, 0.3, { type: 'highpass', freq: 2500 }); this._tone(180, 0.12, 0.2, { type: 'triangle', slideTo: 90 }); }
  _whoosh() { this._burst(0.28, 0.2, { type: 'bandpass', freq: 600, q: 1.2, sweepTo: 2600 }); this._tone(420, 0.2, 0.07, { type: 'sine', slideTo: 880 }); }
  _pull() { this._tone(320, 0.5, 0.12, { type: 'sine', slideTo: 90 }); this._burst(0.45, 0.1, { type: 'bandpass', freq: 900, q: 3, sweepTo: 220 }); }
  _rewind() { for (let i = 0; i < 6; i++) this._tone(1200 - i * 150, 0.1, 0.1, { type: 'triangle', slideTo: 700 - i * 90, delay: i * 0.07 }); this._burst(0.5, 0.1, { type: 'bandpass', freq: 3000, q: 1, sweepTo: 600 }); }
  _charged() { this._tone(880, 0.08, 0.12, { type: 'sine' }); this._tone(1320, 0.14, 0.12, { type: 'sine', delay: 0.07 }); }
  _unlock() { [660, 880, 1100, 1320].forEach((f, i) => { this._tone(f, 0.5, 0.14, { type: 'sine', delay: i * 0.09 }); this._tone(f * 2, 0.3, 0.04, { delay: i * 0.09 }); }); }

  _win() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._tone(f, 1.1, 0.18, { type: 'sine', delay: i * 0.13, attack: 0.005 });
      this._tone(f * 2.01, 0.6, 0.05, { type: 'sine', delay: i * 0.13 });
    });
  }
  _lose() {
    [392, 329.6, 261.6].forEach((f, i) => this._tone(f, 0.9, 0.16, { type: 'triangle', delay: i * 0.22, attack: 0.01 }));
  }
}
