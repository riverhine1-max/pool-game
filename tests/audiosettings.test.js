import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioEngine } from '../src/audio/audio.js';

const store = (d = {}) => ({ data: { musicVol: 0.3, sfxVol: 0.65, muteAll: false, ambience: true, ...d }, get(k) { return this.data[k]; }, set(k, v) { this.data[k] = v; } });

test('defaults: music 30, effects 65, nothing muted, ambience on', () => {
  const a = new AudioEngine(store());
  assert.equal(a.musicVol, 0.3); assert.equal(a.sfxVol, 0.65); assert.ok(a.sfxOn && a.musicOn && a.ambienceOn);
});
test('zero volume and mute stop everything from firing, and unmuting restores the saved volumes', () => {
  const s = store(), a = new AudioEngine(s);
  s.set('sfxVol', 0); assert.ok(!a.sfxOn && a.musicOn);
  s.set('sfxVol', 0.65); s.set('muteAll', true); assert.ok(!a.sfxOn && !a.musicOn);
  s.set('muteAll', false); assert.ok(a.sfxOn && a.musicOn); assert.equal(a.musicVol, 0.3); assert.equal(a.sfxVol, 0.65);
});
test('bad saved values fall back to the defaults and out-of-range values are clamped', () => {
  const a = new AudioEngine(store({ musicVol: 'loud', sfxVol: 9 }));
  assert.equal(a.musicVol, 0.3); assert.equal(a.sfxVol, 1);
});
test('nothing plays before the browser lets audio start', () => {
  const a = new AudioEngine(store());
  assert.doesNotThrow(() => { a.play('tick'); a.play('boom'); a.setTrack('rookie'); a.applyVolumes(); });
  assert.equal(a.playing, null);
});
