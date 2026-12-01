// Entry point: wires the DOM, the canvas input and the game together.

import { Scene } from './render/scene.js';
import { Game } from './game/game.js';
import { Settings } from './game/settings.js';
import { Water } from './game/water.js';
import { HUD } from './ui/hud.js';
import { AudioEngine } from './audio/audio.js';
import { newRack, mulberry32 } from './rules/rack.js';

window.addEventListener('error', (e) => {
  const box = document.getElementById('error');
  box.style.display = 'block';
  box.textContent = `Game error: ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`;
});

const $ = (id) => document.getElementById(id);
const settings = new Settings();
const canvas = $('game');
const audio = new AudioEngine(settings);

// load the display font before the ball decals are rasterised
const fontReady = document.fonts ? Promise.all([document.fonts.load('700 40px Oswald'), document.fonts.load('500 20px Oswald')]).catch(() => {}) : Promise.resolve();

await fontReady;
const scene = new Scene(canvas);
const hud = new HUD(settings);
const game = new Game({ scene, audio, hud, settings });
game.water = new Water();
hud.bind(game);
window.__game = game; // handy for debugging and the browser tests

// ---------------------------------------------------------------- start screen backdrop
// A calm rack under the menu while nobody is playing.
function menuBackdrop() {
  const e = newRack(undefined, mulberry32(11));
  game.engine = e;
  game.rules = null;
  const loop = () => {
    if (game.running) return;
    scene.draw({ engine: e, time: performance.now() / 1000 });
    requestAnimationFrame(loop);
  };
  loop();
}
menuBackdrop();

// ---------------------------------------------------------------- difficulty + start
let chosen = settings.get('difficulty');
const cards = document.querySelectorAll('.difficulty-card');
function selectDifficulty(v) {
  if (!['easy', 'medium', 'hard', 'impossible'].includes(v)) v = 'medium';
  chosen = v;
  cards.forEach((c) => { const on = c.dataset.difficulty === v; c.classList.toggle('selected', on); c.setAttribute('aria-checked', on); });
  $('ai-difficulty').value = v;
}
cards.forEach((c) => c.addEventListener('click', () => { audio.unlock(); audio.play('tick'); selectDifficulty(c.dataset.difficulty); }));
selectDifficulty(chosen);

$('start-game-button').addEventListener('click', () => {
  audio.unlock();
  settings.set('difficulty', chosen);
  $('start-screen').classList.add('hidden');
  game.setModes({ pool: $('pool-mode-toggle').checked, wave: $('wave-pool-toggle').checked });
  game.start(chosen);
});

$('ai-difficulty').addEventListener('change', (e) => {
  chosen = e.target.value; settings.set('difficulty', chosen); selectDifficulty(chosen);
  game.setDifficulty(chosen);
  hud.toast('OPPONENT SET', '', e.target.options[e.target.selectedIndex].text.toUpperCase());
});
$('new-game').addEventListener('click', () => { audio.unlock(); $('over-screen').classList.add('hidden'); game.start(chosen); });

// ---------------------------------------------------------------- modes
function updateModes() {
  const pool = $('pool-mode-toggle').checked, wave = $('wave-pool-toggle').checked;
  $('mode-control').classList.toggle('on', pool);
  $('wave-control').classList.toggle('on', wave);
  game.setModes({ pool, wave });
  settings.set('pool', pool); settings.set('wave', wave);
}
$('pool-mode-toggle').addEventListener('change', () => {
  if (!$('pool-mode-toggle').checked) $('wave-pool-toggle').checked = false; // Wavepool needs the pool
  updateModes();
});
$('wave-pool-toggle').addEventListener('change', () => {
  if ($('wave-pool-toggle').checked) $('pool-mode-toggle').checked = true;
  updateModes();
});
$('pool-mode-toggle').checked = settings.get('pool'); $('wave-pool-toggle').checked = settings.get('wave');
updateModes();

// ---------------------------------------------------------------- pause menu
function openPause() {
  if (!game.running || !game.engine || $('start-screen').classList.contains('hidden') === false) return;
  $('guide-select').value = settings.get('guide');
  $('sfx-volume').value = settings.get('sfx');
  $('ambience-toggle').checked = settings.get('ambience');
  $('pause-screen').classList.remove('hidden');
  game.paused = true;
}
function closePause() { $('pause-screen').classList.add('hidden'); game.paused = false; }
$('menu-button').addEventListener('click', openPause);
$('resume-button').addEventListener('click', closePause);
$('restart-button').addEventListener('click', () => { closePause(); $('over-screen').classList.add('hidden'); game.start(chosen); });
$('quit-button').addEventListener('click', () => { closePause(); toMenu(); });
$('guide-select').addEventListener('change', (e) => settings.set('guide', e.target.value));
$('sfx-volume').addEventListener('input', (e) => { settings.set('sfx', +e.target.value); audio.setVolume(+e.target.value); });
$('ambience-toggle').addEventListener('change', (e) => { settings.set('ambience', e.target.checked); audio.setAmbience(e.target.checked); });

function toMenu() {
  game.running = false; game.phase = 'menu';
  clearTimeout(game.aiTimer); game.ai.cancel();
  $('over-screen').classList.add('hidden');
  for (const id of ['topbar', 'status', 'english-control', 'shot-control', 'help', 'thinking']) $(id).classList.add('hidden');
  $('start-screen').classList.remove('hidden');
  menuBackdrop();
}

$('rematch-button').addEventListener('click', () => {
  $('over-screen').classList.add('hidden');
  game.nextRack();
});
$('menu-return-button').addEventListener('click', toMenu);

// ---------------------------------------------------------------- canvas input
const pt = (e) => scene.toWorld(e.clientX, e.clientY);
canvas.addEventListener('pointermove', (e) => { if (game.running && !game.paused) { const p = pt(e); game.pointerMove(p.x, p.y); } });
canvas.addEventListener('pointerdown', (e) => {
  if (!game.running || game.paused) return;
  canvas.setPointerCapture(e.pointerId);
  const p = pt(e);
  game.pointerMove(p.x, p.y);
  game.pointerDown(p.x, p.y, e.button);
});
canvas.addEventListener('pointerup', () => game.pointerUp());
canvas.addEventListener('pointercancel', () => game.pointerUp());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => {
  if (!game.running || game.paused) return;
  e.preventDefault();
  game.nudgeAim(Math.sign(e.deltaY) * (e.shiftKey ? 0.0008 : 0.004));
}, { passive: false });

addEventListener('keydown', (e) => {
  if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.key !== 'Escape') return;
  if (e.key === 'Escape') { game.paused ? closePause() : openPause(); return; }
  if (!game.running || game.paused) return;
  const fine = e.shiftKey ? 0.0006 : 0.003;
  if (e.key === 'ArrowLeft') { game.nudgeAim(fine); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { game.nudgeAim(-fine); e.preventDefault(); }
  else if (e.key === ' ' && !e.repeat) { game.chargeStart(); e.preventDefault(); }
  else if (e.key === 'c' || e.key === 'C') game.chalkUp();
  else if (e.key === 'ArrowUp') { game.setPower(Math.min(1, game.power + 0.05)); e.preventDefault(); }
  else if (e.key === 'ArrowDown') { game.setPower(Math.max(0, game.power - 0.05)); e.preventDefault(); }
  else if (e.key === 'Enter' && game.canAct && game.power > 0.035) game.releasePower();
});
addEventListener('keyup', (e) => { if (e.key === ' ') game.chargeEnd(); });

// ---------------------------------------------------------------- resize
function applyMargins() {
  const short = innerHeight < 520, narrow = innerWidth < 760;
  if (short) Object.assign(scene.margin, { top: 58, bottom: 6, left: 96, right: 92 });
  else if (narrow) Object.assign(scene.margin, { top: 126, bottom: 30, left: 10, right: 10 });
  else Object.assign(scene.margin, { top: 92, bottom: 30, left: 128, right: 122 });
}
let rz;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => { applyMargins(); scene.resize(); }, 80);
});
applyMargins();
scene.resize();
