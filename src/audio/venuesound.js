// Ambience for the campaign rooms, all synthesised (no files): each room gets a looping bed of filtered noise plus small scheduled
// events (a glass clink, a card shuffle, a pin crash, distant thunder). `buildVenueBed` returns { out, stop, event }:
//   out    a GainNode the engine fades in and out
//   stop() silences and disconnects everything
//   event(kind) one-off sounds the room's animation asks for (the bowling ball rolling, the pins crashing)

export function buildVenueBed(ctx, noise, dest, id) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(dest);
  const nodes = [], timers = [];
  const rnd = (a, b) => a + Math.random() * (b - a);

  const loop = (type, freq, q, gain, rate = 1) => {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(f); f.connect(g); g.connect(out); s.start(ctx.currentTime, Math.random() * 1.5); nodes.push(s);
    return { f, g };
  };
  const lfo = (param, rate, depth) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); nodes.push(o); };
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
  const every = (min, max, fn) => { const h = { t: 0, dead: false }; const arm = () => { h.t = setTimeout(() => { if (h.dead) return; fn(); arm(); }, rnd(min, max) * 1000); }; arm(); timers.push(h); };

  const clink = () => { const f = rnd(2300, 3300); tone(f, 0.5, 0.05); tone(f * 1.51, 0.35, 0.03, { delay: 0.01 }); };
  let event = () => {};

  if (id === 'cornerbar') {
    const m = loop('bandpass', 520, 0.7, 0.55); lfo(m.f.frequency, 0.11, 140);                       // a room full of low talk
    const m2 = loop('bandpass', 1150, 0.9, 0.22); lfo(m2.g.gain, 0.17, 0.1);
    loop('lowpass', 90, 0.5, 0.4);                                                                   // the fridge hum under it
    let step = 0; const bass = [55, 55, 65.4, 49, 55, 55, 73.4, 65.4];                              // a jukebox thumping through the wall: a slow, muffled bass line
    const beat = setInterval(() => { const f = bass[step++ % bass.length]; tone(f, 0.45, 0.07, { type: 'triangle', lp: 260 }); if (step % 2 === 0) burst(0.05, 0.05, { type: 'lowpass', freq: 400 }); }, 620); timers.push({ dead: false, t: beat, interval: true });
    every(5, 12, clink); every(10, 24, () => burst(0.08, 0.16, { type: 'lowpass', freq: 600 }));      // glasses; a dart in the board
  } else if (id === 'backroom') {
    const r = loop('lowpass', 190, 0.6, 0.7); lfo(r.f.frequency, 0.06, 50);                           // thick, smoky quiet
    const m = loop('bandpass', 420, 0.8, 0.22); lfo(m.g.gain, 0.09, 0.08);                            // low voices in the next room
    every(8, 18, () => { for (let i = 0; i < 9; i++) burst(0.035, 0.07, { type: 'highpass', freq: 5200, delay: i * 0.05 + rnd(0, 0.02) }); });   // a deck being shuffled
    every(4, 10, () => { burst(0.03, 0.12, { freq: 3400, q: 3 }); burst(0.03, 0.09, { freq: 3000, q: 3, delay: 0.07 }); });                          // chips
    every(20, 45, () => { tone(110, 0.9, 0.04, { type: 'triangle', lp: 300 }); });                    // a chair, a cough of wood
  } else if (id === 'bowling') {
    const r = loop('lowpass', 150, 0.6, 0.75); lfo(r.f.frequency, 0.08, 40);                          // the rumble of lanes
    const h = loop('bandpass', 900, 0.8, 0.12); lfo(h.g.gain, 0.2, 0.05);
    every(3, 8, () => { burst(0.5, 0.07, { type: 'bandpass', freq: 1800, q: 0.7, sweepTo: 700 }); tone(90, 0.25, 0.05, { type: 'triangle', lp: 240 }); });   // crashes on the far lanes
    every(6, 14, clink);
    event = (kind) => {
      if (kind === 'roll') {                                                                          // the ball rumbling down the lane, rising as it nears the pins
        const t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(140, t); f.frequency.linearRampToValueAtTime(260, t + 2.1);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.45, t + 0.4); g.gain.linearRampToValueAtTime(0.5, t + 2.0); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.35);
        s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + 2.4);
      } else if (kind === 'crash') {                                                                  // pins: a heavy thud and a scatter of wooden clacks
        tone(85, 0.35, 0.35, { type: 'triangle', slideTo: 50, lp: 300 }); burst(0.25, 0.3, { type: 'lowpass', freq: 1200, sweepTo: 200 });
        for (let i = 0; i < 12; i++) { const d = rnd(0.01, 0.55); burst(0.05, rnd(0.1, 0.22), { freq: rnd(1400, 3600), q: 2.5, delay: d }); if (i % 3 === 0) tone(rnd(300, 700), 0.06, 0.05, { delay: d, type: 'square', lp: 1800 }); }
      } else if (kind === 'reset') {                                                                  // the pinsetter whirring
        burst(1.1, 0.12, { type: 'bandpass', freq: 500, q: 2, sweepTo: 1600 }); tone(180, 1.0, 0.04, { type: 'sawtooth', slideTo: 340, lp: 800 });
      }
    };
  } else if (id === 'rooftop') {
    loop('highpass', 2600, 0.4, 0.2); const rain2 = loop('bandpass', 6200, 0.6, 0.1); lfo(rain2.g.gain, 0.3, 0.05);   // rain on the canopy
    const w = loop('lowpass', 420, 0.5, 0.3); lfo(w.f.frequency, 0.07, 160); lfo(w.g.gain, 0.05, 0.2);                 // wind
    loop('lowpass', 110, 0.5, 0.32);                                                                                 // the city, far down
    every(18, 40, () => { const f = rnd(300, 420); tone(f, 0.7, 0.03, { type: 'sawtooth', lp: 700 }); tone(f * 1.26, 0.6, 0.02, { type: 'sawtooth', lp: 700, delay: 0.05 }); });    // a distant horn
    every(40, 80, () => { burst(3.2, 0.3, { type: 'lowpass', freq: 160, sweepTo: 50 }); tone(60, 2.8, 0.1, { type: 'sine', slideTo: 38 }); });                                // far-off thunder
  }

  return {
    out, event: (k) => { try { event(k); } catch { /* ignore */ } },
    stop() { for (const h of timers) { h.dead = true; if (h.interval) clearInterval(h.t); else clearTimeout(h.t); } for (const n of nodes) { try { n.stop(); } catch { /* ended */ } } try { out.disconnect(); } catch { /* gone */ } },
  };
}
