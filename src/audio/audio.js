// Audio: one music path (two tracks, crossfaded), recorded table sounds scaled by impact strength,
// and small generated tones for the interface and the powers. Every sound is gated by the Audio
// settings (music volume, effects volume, mute) and runs through one limiter so a break never clips.
// If an asset is missing the matching synthesised sound is used instead.

import { loadSamples, loadMusic } from './assets.js';

// the menu track, then one track per arena (Rookie, Hustler, Elite, World Champ). All are loudness-matched, so the trims only keep the match music a little under the menu.
const MUSIC_FILES = { menu: 'music_menu', rookie: 'music_rookie', hustler: 'music_hustler', elite: 'music_elite', champ: 'music_champ' };
const MUSIC_TRIM = { menu: 1.0, rookie: 0.78, hustler: 0.78, elite: 0.78, champ: 0.78 };
const MAX_VOICES = 14;

import { buildVenueBed } from './venuesound.js';
import { VOICE } from './voicedata.js';

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.master = null;             // the effects bus (kept under this name for the building blocks)
    this.musicBus = null;
    this.noise = null;
    this.rollGain = null;
    this.lastPlay = {};
    this.samples = {};              // name -> AudioBuffer
    this.voices = [];
    this.want = 'menu';             // the track that should be playing (the player may not have interacted yet)
    this.musicBuf = {};             // id -> AudioBuffer
    this.cur = null;                // { id, src, gain, startedAt, offset }
    this.pos = {};                  // id -> where the track was when it was faded out
    this.suppressBallUntil = 0;
    this.quiet = false;             // true while Second Chance restores the table
  }

  // ---- settings ---------------------------------------------------------------------------
  get musicVol() { const v = Number(this.settings.get('musicVol')); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.3; }
  get sfxVol() { const v = Number(this.settings.get('sfxVol')); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.65; }
  get muted() { return !!this.settings.get('muteAll'); }
  /** Anything that makes a sound checks this first: nothing fires at zero volume or while muted. */
  get sfxOn() { return !this.muted && this.sfxVol > 0.001; }
  get musicOn() { return !this.muted && this.musicVol > 0.001; }

  /** Apply the current volumes and mute immediately (called after every settings change). */
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.sfxOn ? this.sfxVol : 0, t, 0.03);
    this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVol : 0, t, 0.05);
    if (this.roomGain) this.roomGain.gain.setTargetAtTime(this.sfxOn && this.ambienceOn ? 0.05 : 0, t, 0.4);
    this._musicSync(); this._venueSync();
  }
  setVolume() { this.applyVolumes(); }          // older name
  get ambienceOn() { return this.settings.get('ambience') !== false; }
  setAmbience() { this.applyVolumes(); }

  /**
   * Start audio. Called as soon as the page opens (so the music plays over the loading screen wherever the browser
   * allows it) and again on every early gesture, because browsers that block autoplay only let sound begin after one.
   * Safe to call repeatedly.
   */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') { try { const p = this.ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* still blocked */ } } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC({ sampleRate: 32000 }); } catch { try { this.ctx = new AC(); } catch { return; } }
    const c = this.ctx;
    c.onstatechange = () => { if (c.state === 'running') this._musicSync(); };       // the moment the browser lets sound start, the music starts
    try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* blocked until a gesture */ }
    this.master = c.createGain(); this.musicBus = c.createGain();
    const lim = c.createDynamicsCompressor();       // one limiter for everything: the break stays under clipping
    lim.threshold.value = -8; lim.knee.value = 8; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12;
    this.master.connect(lim); this.musicBus.connect(lim); lim.connect(c.destination);
    this.limiter = lim;
    this.master.gain.value = 0; this.musicBus.gain.value = 0;

    const buf = c.createBuffer(1, c.sampleRate, c.sampleRate);          // one second of white noise, reused for the fallbacks
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this._startBeds(); this._venueSync();
    this.applyVolumes();
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else this.ctx.resume(); });

    // recorded sounds and the first music track
    loadSamples(c).then((m) => { this.samples = m; }).catch(() => {});
    this._loadMusic(this.want).then(() => this._musicSync());
  }

  // ---- music: one playback path -------------------------------------------------------------
  /** Say which track should be playing. Calling it again with the same track does nothing. */
  setTrack(id) {
    this.want = id;
    if (this.ctx) { this._loadMusic(id).then(() => this._musicSync()); }
  }

  /** Decode a track on demand (they are large). Only the menu track and the current arena track are kept in memory. */
  async _loadMusic(id) {
    if (this.musicBuf[id] || !this.ctx || !MUSIC_FILES[id]) return;
    this._loading = this._loading || {};
    if (this._loading[id]) return this._loading[id];
    this._loading[id] = (async () => { try { this.musicBuf[id] = await loadMusic(this.ctx, MUSIC_FILES[id]); } catch { /* no file: stay silent */ } delete this._loading[id]; })();
    await this._loading[id];
    for (const k of Object.keys(this.musicBuf)) if (k !== 'menu' && k !== this.want && !(this.cur && this.cur.id === k)) delete this.musicBuf[k];
  }
  /** Start decoding a track ahead of time (the arena the player is looking at). */
  preload(id) { if (this.ctx) this._loadMusic(id); }

  /** Make the sound match the wanted track and the volume: start, crossfade or stop. Never layers two copies of a track. */
  _musicSync() {
    const c = this.ctx; if (!c || c.state === 'closed') return;
    const want = this.want, cur = this.cur;
    if (!this.musicOn) { if (cur) this._fadeOut(cur, 0.1, true); this.cur = null; return; }      // zero volume or muted: nothing plays
    if (cur && cur.id === want) return;
    const buf = this.musicBuf[want]; if (!buf) return;                   // not decoded yet: called again when it is
    const fade = want === 'menu' ? 2.0 : 2.6, t = c.currentTime;
    if (cur) { this._fadeOut(cur, fade, false); this.pos[cur.id] = ((t - cur.startedAt) + cur.offset) % cur.buf.duration; }
    const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(MUSIC_TRIM[want] * (this.venue ? 2.0 : 1), t + fade);
    src.connect(g); g.connect(this.musicBus);
    const offset = (this.pos[want] || 0) % buf.duration;                  // resume where the track was left
    src.start(t, offset);
    this.cur = { id: want, src, gain: g, startedAt: t, offset, buf };
  }
  /** In a campaign room the music is lifted so it can be heard over the room's own ambience (a jazz band in a bar), and eased back out of one. */
  _musicLift() { const c = this.ctx, v = this.cur; if (!c || !v) return; const lift = this.venue ? 2.0 : 1; v.gain.gain.cancelScheduledValues(c.currentTime); v.gain.gain.setTargetAtTime((MUSIC_TRIM[v.id] || 1) * lift, c.currentTime, 0.9); }
  _fadeOut(v, dur, remember) {
    const c = this.ctx, t = c.currentTime;
    if (remember) this.pos[v.id] = ((t - v.startedAt) + v.offset) % v.buf.duration;
    v.gain.gain.cancelScheduledValues(t); v.gain.gain.setValueAtTime(v.gain.gain.value, t); v.gain.gain.linearRampToValueAtTime(0, t + dur);
    try { v.src.stop(t + dur + 0.05); } catch { /* already stopped */ }
  }
  /** The campaign room's own ambience (null for any other room). It fades across when the room changes, and follows the SFX volume, mute and the Ambience switch. */
  setVenue(id) { this.venueWant = id || null; this._venueSync(); }
  _venueSync() {
    const c = this.ctx; if (!c || !this.noise) return;
    const want = this.venueWant || null, on = this.sfxOn && this.ambienceOn, t = c.currentTime;
    const drop = () => { const v = this.venue; this.venue = null; if (!v) return; v.out.gain.setTargetAtTime(0, t, 0.45); setTimeout(() => v.stop(), 2800); };
    if (this.venue && (this.venue.id !== want || !on)) drop();
    if (want && on && !this.venue) { const b = buildVenueBed(c, this.noise, this.master, want); this.venue = { id: want, ...b }; b.out.gain.setTargetAtTime(0.85, t, 0.9); }
    this._musicLift();
  }
  // ---- spoken lines (the story scenes and the rivals' quotes): decoded on first use, played through the effects bus, music ducked underneath
  get voiceOn() { return this.sfxOn && this.settings.get('voices') !== false; }
  /** Length in seconds of a voice clip (0 when there is none), so the typed text can be paced to it. */
  voiceLength(id) { return VOICE[id] ? VOICE[id].d : 0; }
  async _voiceBuffer(id) {
    this.voiceBufs = this.voiceBufs || {}; const v = VOICE[id]; if (!v || !this.ctx) return null;
    if (!this.voiceBufs[id]) {                                            // decoded from the embedded base64 directly: a fetch of a data: URL is blocked where the game is hosted
      const bin = atob(v.src.slice(v.src.indexOf(',') + 1)), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      this.voiceBufs[id] = await new Promise((res, rej) => { const p = this.ctx.decodeAudioData(bytes.buffer, res, rej); if (p && p.catch) p.catch(rej); });
    }
    return this.voiceBufs[id];
  }
  /** Speak a clip. Resolves when it has finished (or was stopped, or voices are off or missing); `stopVoice()` cuts it. */
  async playVoice(id) {
    this.stopVoice();
    if (!this.voiceOn || !this.ctx) return false;
    if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch { /* still blocked */ } if (this.ctx.state !== 'running') return false; }
    let buf; try { buf = await this._voiceBuffer(id); } catch { return false; }
    if (!buf) return false;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = buf; const g = c.createGain(); g.gain.value = 1.15; src.connect(g); g.connect(this.master);
    const token = {}; this._voice = { src, g, token }; src.start();
    this.musicBus.gain.setTargetAtTime((this.musicOn ? this.musicVol : 0) * 0.35, c.currentTime, 0.12);                 // the music sinks under the voice
    return new Promise((resolve) => { src.onended = () => { if (this._voice && this._voice.token === token) { this._voice = null; this._unduck(); } resolve(true); }; });
  }
  stopVoice() { const v = this._voice; if (!v) return; this._voice = null; try { v.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03); v.src.stop(this.ctx.currentTime + 0.1); } catch { /* ended */ } this._unduck(); }
  _unduck() { if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicOn ? this.musicVol : 0, this.ctx.currentTime, 0.6); }

  /** One-off sounds a room's animation asks for (the bowling ball rolling, the pins crashing). */
  venueEvent(kind) { if (this.venue && this.sfxOn && !this.quiet) this.venue.event(kind); }
  /** Which track is audible right now (for tests and the credits line). */
  get playing() { return this.cur ? this.cur.id : null; }

  _startBeds() {
    const c = this.ctx;
    // balls rolling on cloth: a soft hush whose level follows how fast things are moving
    const rs = c.createBufferSource(); rs.buffer = this.noise; rs.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.6;
    this.rollGain = c.createGain(); this.rollGain.gain.value = 0;
    rs.connect(bp); bp.connect(this.rollGain); this.rollGain.connect(this.master);
    rs.start();
    // ambience: a very low room tone (air handling, a distant street) whose brightness drifts slowly. It is the Ambience switch's only sound.
    const ns = c.createBufferSource(); ns.buffer = this.noise; ns.loop = true; ns.playbackRate.value = 0.5;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240; lp.Q.value = 0.5;
    const lfo = c.createOscillator(), lfoG = c.createGain(); lfo.frequency.value = 0.07; lfoG.gain.value = 70; lfo.connect(lfoG); lfoG.connect(lp.frequency);
    this.roomGain = c.createGain(); this.roomGain.gain.value = 0;
    ns.connect(lp); lp.connect(this.roomGain); this.roomGain.connect(this.master);
    ns.start(); lfo.start();
  }

  /** speed: sum of ball speeds (m/s) on the table; drives the rolling hush. */
  setRolling(speedSum) {
    if (!this.rollGain) return;
    const g = this.quiet ? 0 : Math.min(0.08, speedSum * 0.009);
    this.rollGain.gain.setTargetAtTime(g, this.ctx.currentTime, 0.08);
  }

  // ---- recorded sounds -----------------------------------------------------------------------
  _voices() { const now = this.ctx.currentTime; this.voices = this.voices.filter((v) => v.end > now); return this.voices; }
  /** Play a recorded sample. Priority decides who gets dropped when too many voices are running. */
  _sample(names, { gain = 1, rate = 1, delay = 0, pri = 1, jitter = 0.04, lp = null } = {}) {
    const list = Array.isArray(names) ? names.filter((n) => this.samples[n]) : (this.samples[names] ? [names] : []);
    if (!list.length) return false;
    const buf = this.samples[list[(Math.random() * list.length) | 0]];
    const c = this.ctx, vs = this._voices();
    if (vs.length >= MAX_VOICES) {                          // too many at once: drop the quietest, lowest-priority one (or this sound)
      const weakest = vs.reduce((a, b) => (b.pri < a.pri || (b.pri === a.pri && b.gain < a.gain) ? b : a));
      if (weakest.pri >= pri && weakest.gain >= gain) return true;
      try { weakest.gainNode.gain.setTargetAtTime(0, c.currentTime, 0.01); weakest.src.stop(c.currentTime + 0.05); } catch { /* ended */ }
      this.voices = vs.filter((v) => v !== weakest);
    }
    const src = c.createBufferSource(); src.buffer = buf; const r = rate * (1 + (Math.random() * 2 - 1) * jitter); src.playbackRate.value = r;
    const g = c.createGain(); g.gain.value = Math.max(0, gain);
    let node = src;
    if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; src.connect(f); node = f; }
    node.connect(g); g.connect(this.master);
    const t = c.currentTime + delay; src.start(t);
    this.voices.push({ src, gainNode: g, gain, pri, end: t + buf.duration / r });
    return true;
  }
  _strength(speed, full = 5) { return Math.min(1, Math.pow(Math.max(0, speed) / full, 0.62)); }

  // -- the sounds ------------------------------------------------------------------------

  play(name, o = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!this.sfxOn) return;                                   // nothing fires at zero volume or while muted
    const now = performance.now();
    // never stack the same voice more than a few times per frame
    if (name === 'ball' || name === 'rail' || name === 'jaw') {
      if (now - (this.lastPlay[name] || 0) < 14) return;
      this.lastPlay[name] = now;
    }
    if (this.quiet && ['ball', 'rail', 'jaw', 'pocket', 'cue', 'break'].includes(name)) return;
    const rec = this['$' + name];
    if (rec && this.samplesReady && rec.call(this, o) !== false) return;
    const fn = this['_' + name];
    if (fn) fn.call(this, o);
  }
  get samplesReady() { return Object.keys(this.samples).length > 0; }

  // recorded: table
  $cue({ power = 0.5 }) { return this._sample(['cue_0', 'cue_1', 'cue_2', 'cue_3', 'cue_4'], { gain: 0.2 + 0.8 * Math.min(1, power), pri: 3 }); }
  $ball({ speed = 1 }) {
    if (performance.now() < this.suppressBallUntil) return true;                 // the break sample is playing: no extra clicks on top
    if (speed < 0.12) return true;                                               // tiny contacts make no sound
    const k = this._strength(speed, 6);
    return this._sample(['ball_0', 'ball_1', 'ball_2'], { gain: 0.08 + 0.92 * k, rate: 0.94 + 0.12 * k, pri: 1, lp: k < 0.35 ? 5200 : null });
  }
  $break() {
    const ok = this._sample('break_0', { gain: 0.78, pri: 4, jitter: 0.02 });
    if (ok) this.suppressBallUntil = performance.now() + 1500;                   // the sample is the scatter: keep the individual clicks out of it
    return ok;
  }
  $rail({ speed = 1 }) { if (speed < 0.25) return true; const k = this._strength(speed, 5); return this._sample('thump', { gain: 0.1 + 0.55 * k, rate: 0.95 + 0.2 * k, pri: 1 }); }
  $jaw({ speed = 1 }) { if (speed < 0.3) return true; const k = this._strength(speed, 4); return this._sample('thump', { gain: 0.12 + 0.4 * k, rate: 1.25, pri: 1 }); }
  $pocket({ speed = 1 }) { const k = 0.4 + 0.6 * this._strength(speed, 4); return this._sample(['pocket_0', 'pocket_1', 'pocket_2'], { gain: 0.55 * k, delay: 0.05, pri: 3 }); }
  // recorded: powers and interface
  $boom() { return this._sample('explosion', { gain: 0.38, pri: 4, jitter: 0.03 }); }
  $whoosh() { return this._sample('ghost', { gain: 0.3, pri: 3 }); }
  $rewind() { return this._sample('rewind', { gain: 0.5, pri: 4, jitter: 0 }); }
  $restored() { return this._sample('ui_back', { gain: 0.5, pri: 3, jitter: 0.02 }); }
  $tick() { return this._sample('ui_confirm', { gain: 0.32, pri: 2, jitter: 0.05 }); }
  $back() { return this._sample('ui_back', { gain: 0.32, pri: 2, jitter: 0.05 }); }
  $preview() { return this._sample('ball_0', { gain: 0.55, pri: 2, jitter: 0.02 }); }

  // generated: the sounds that are better as tones
  _charged() {                                                // one short, warm chime when a power first fills
    this._tone(523.25, 0.9, 0.07, { type: 'sine', attack: 0.004 }); this._tone(784, 0.8, 0.045, { type: 'sine', delay: 0.07 }); this._tone(1046.5, 0.5, 0.02, { type: 'sine', delay: 0.07 });
  }
  _armed() { this._tone(480, 0.14, 0.05, { type: 'sine', slideTo: 720 }); }
  _celebrate() { [659.25, 830.6, 987.8, 1318.5].forEach((f, i) => { this._tone(f, 0.6, 0.12, { delay: i * 0.1, attack: 0.004 }); this._tone(f * 2.005, 0.35, 0.03, { delay: i * 0.1 }); }); }
  // the three newer powers (generated, so they match the tone-based armed / pull sounds)
  _curve() { this._burst(0.35, 0.09, { type: 'bandpass', freq: 1800, q: 4, sweepTo: 5200 }); this._tone(520, 0.38, 0.06, { type: 'sawtooth', slideTo: 1500 }); this._tone(523, 0.38, 0.04, { type: 'triangle', slideTo: 1020, delay: 0.03 }); }
  _shieldup() { this._tone(880, 0.7, 0.07, { type: 'sine', attack: 0.004 }); this._tone(1318.5, 0.6, 0.05, { type: 'sine', delay: 0.06 }); this._tone(1760, 0.5, 0.025, { type: 'triangle', delay: 0.1 }); }
  _shieldhit() { this._burst(0.12, 0.2, { type: 'bandpass', freq: 3200, q: 2, sweepTo: 900 }); this._tone(1200, 0.35, 0.09, { type: 'triangle', slideTo: 500 }); this._tone(1810, 0.25, 0.04, { type: 'sine', slideTo: 900, delay: 0.01 }); }
  _swap() { this._burst(0.3, 0.12, { type: 'bandpass', freq: 900, q: 1.5, sweepTo: 3000 }); this._tone(400, 0.3, 0.06, { type: 'sine', slideTo: 1100 }); this._tone(1100, 0.3, 0.05, { type: 'sine', slideTo: 400, delay: 0.04 }); }
  _pull() { this._tone(210, 1.0, 0.06, { type: 'sine', slideTo: 420 }); this._tone(212, 0.9, 0.025, { type: 'triangle', slideTo: 424, delay: 0.04 }); }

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

  // -- synthesised fallbacks (used when a recorded sample is missing) and the interface tones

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
  _rewind() { for (let i = 0; i < 6; i++) this._tone(1200 - i * 150, 0.1, 0.1, { type: 'triangle', slideTo: 700 - i * 90, delay: i * 0.07 }); this._burst(0.5, 0.1, { type: 'bandpass', freq: 3000, q: 1, sweepTo: 600 }); }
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
