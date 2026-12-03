// Ambience for the campaign rooms. Each room plays a real recording as a seamless loop (see tools/ambience: CC0 field recordings, trimmed to a
// steady stretch and cross-faded so the loop point cannot be heard). The only synthesised sounds left are the one-off events the bowling
// lounge's animation asks for (the ball rolling, the pins crashing, the pinsetter), which have to land exactly on the picture.
// `buildVenueBed` returns { out, stop, event }:
//   out    a GainNode the engine fades in and out
//   stop() silences and disconnects everything
//   event(kind) one-off sounds the room's animation asks for

import { AMBIENCE } from './ambdata.js';

const decoded = new Map();                                                        // venue id -> Promise<AudioBuffer> (decoded once per context)
function decodeBed(ctx, id) {
  const rec = AMBIENCE[id]; if (!rec) return null;
  let p = decoded.get(id); if (p && p.ctx === ctx) return p.promise;
  const bin = atob(rec.src.slice(rec.src.indexOf(',') + 1)), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const promise = new Promise((res, rej) => { const r = ctx.decodeAudioData(bytes.buffer, res, rej); if (r && r.catch) r.catch(rej); });
  decoded.set(id, { ctx, promise }); return promise;
}
const LEVEL = { cornerbar: 0.85, backroom: 1.05, bowling: 1.1, rooftop: 1.5 };      // the crowd sits under the music in the rooms that have a band      // how much each loop is lifted (they are stored at a common, quiet level)

export function buildVenueBed(ctx, noise, dest, id) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const nodes = []; let dead = false;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // the room itself: the recording, looped, starting at a random point and easing in so a late decode never pops
  const p = decodeBed(ctx, id);
  if (p) p.then((buf) => {
    if (dead) return;
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(LEVEL[id] || 1.5, ctx.currentTime + 1.6);
    s.connect(g); g.connect(out); s.start(0, Math.random() * buf.duration); nodes.push(s);
  }).catch(() => { /* no ambience if the clip cannot be decoded */ });

  const tone = (freq, dur, gain, { type = 'sine', delay = 0, slideTo = null, lp = null } = {}) => {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = o; if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
    n.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.03);
  };
  const burst = (dur, gain, { type = 'bandpass', freq = 3000, q = 1, delay = 0, sweepTo = null } = {}) => {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(); s.buffer = noise; s.playbackRate.value = rnd(0.9, 1.1);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q; if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5, dur + 0.02);
  };

  let event = () => {};
  if (id === 'bowling') {
    event = (kind) => {
      if (kind === 'roll') {                                                                          // the ball rumbling down the lane, rising as it nears the pins
        const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(140, t); f.frequency.linearRampToValueAtTime(260, t + 2.1);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.4); g.gain.linearRampToValueAtTime(0.34, t + 2.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.35);
        s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + 2.4);
      } else if (kind === 'crash') {                                                                  // pins: a heavy thud and a scatter of wooden clacks
        tone(85, 0.35, 0.3, { type: 'triangle', slideTo: 50, lp: 300 }); burst(0.25, 0.2, { type: 'lowpass', freq: 1200, sweepTo: 200 });
        for (let i = 0; i < 12; i++) { const d = rnd(0.01, 0.55); burst(0.05, rnd(0.08, 0.16), { freq: rnd(1400, 3600), q: 2.5, delay: d }); if (i % 3 === 0) tone(rnd(300, 700), 0.06, 0.04, { delay: d, type: 'square', lp: 1800 }); }
      } else if (kind === 'reset') {                                                                  // the pinsetter whirring
        burst(1.1, 0.08, { type: 'bandpass', freq: 500, q: 2, sweepTo: 1600 }); tone(180, 1.0, 0.03, { type: 'sawtooth', slideTo: 340, lp: 800 });
      }
    };
  }

  return {
    out, event: (k) => { try { event(k); } catch { /* ignore */ } },
    stop() { dead = true; for (const n of nodes) { try { n.stop(); } catch { /* ended */ } } try { out.disconnect(); } catch { /* gone */ } },
  };
}
