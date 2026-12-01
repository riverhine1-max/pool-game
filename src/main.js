// Entry point. Owns the screen flow: menu -> game selection -> overhead gameplay -> results,
// plus the cue collection and settings, and drives the named camera moves between them.

import { Scene3D } from './render/scene3d.js';
import { Scene } from './render/scene.js';
import { Game } from './game/game.js';
import { Settings } from './game/settings.js';
import { Water } from './game/water.js';
import { HUD } from './ui/hud.js';
import { AudioEngine } from './audio/audio.js';
import { renderCardThumbs } from './world/thumbs.js';
import { CUE_FINISHES, woodTexture } from './world/textures.js';

const $ = (id) => document.getElementById(id);
window.addEventListener('error', (e) => {
  const box = $('error'); box.style.display = 'block';
  box.textContent = `Game error: ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`;
});

const settings = new Settings();
const touchUI = matchMedia('(pointer: coarse)').matches;
document.body.classList.add(touchUI ? 'touch' : 'rail-ui');
const systemReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Animated unless the player chose to follow a system "reduce motion" setting
const reducedNow = () => settings.get('motion') === 'system' && systemReduced();
const sleep = (ms) => new Promise((r) => setTimeout(r, reducedNow() ? Math.min(ms, 140) : ms));

const audio = new AudioEngine(settings);
await (document.fonts ? Promise.all([document.fonts.load('700 40px Oswald'), document.fonts.load('500 20px Oswald')]).catch(() => {}) : Promise.resolve());

// ------------------------------------------------------------------ scene (3D, with a 2D fallback)
let scene, world = null;
try { scene = new Scene3D($('stage')); world = scene.world; }
catch (err) {
  console.warn('WebGL unavailable, using the flat renderer', err);
  const c = document.createElement('canvas'); c.id = 'game'; $('stage').appendChild(c); scene = new Scene(c);
}
const hud = new HUD(settings);
const game = new Game({ scene, audio, hud, settings });
game.water = new Water();
game.names = [settings.get('name1'), settings.get('name2')];
hud.bind(game);
if (world) {
  const q = settings.get('quality');
  if (q !== 'auto' && !new URLSearchParams(location.search).get('q')) { world.auto = false; world.quality = Number(q); }
  scene.onQualityChange = () => { hud.layout(scene); };
}
window.__game = game; window.__world = world;

// ------------------------------------------------------------------ layout
function applyMargins() {
  const H = innerHeight;
  if (touchUI) Object.assign(scene.margin, H < 520 ? { top: 58, bottom: 6, left: 96, right: 92 } : { top: 92, bottom: 30, left: 128, right: 122 });
  else Object.assign(scene.margin, { top: Math.round(H * 0.122), bottom: Math.round(H * 0.077), left: 8, right: 8 });   // the reference framing
}
function positionBoardUI() {
  const el = $('board-ui');
  if (!world) { Object.assign(el.style, { left: '15%', top: '22%', width: '70%', height: '58%' }); return; }
  const { W, H } = world.board.userData.size, c = world.board.position;
  const a = world.project(new c.constructor(c.x - W / 2, c.y + H / 2, c.z + 0.1));
  const b = world.project(new c.constructor(c.x + W / 2, c.y - H / 2, c.z + 0.1));
  Object.assign(el.style, { left: a.x + 'px', top: a.y + 'px', width: (b.x - a.x) + 'px', height: (b.y - a.y) + 'px' });
}
function relayout() { applyMargins(); scene.resize(); hud.layout(scene); if (currentView === 'select') positionBoardUI(); }
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 80); });

// ------------------------------------------------------------------ small helpers
let currentView = 'menu';
const on = (id, v) => $(id).classList.toggle('on', v);
async function blackout(fn) { $('fade').classList.add('on'); await sleep(300); await fn(); await sleep(60); $('fade').classList.remove('on'); }
const cam = {
  cut(name) { currentView = name; if (world) world.cut(name); },
  async go(name, duration) {
    currentView = name;
    if (!world) { await sleep(duration * 1000); return; }
    if (reducedNow()) {                           // reduced motion: a short dip to black, no sweeping move
      $('fade').classList.add('on'); await sleep(220); world.cut(name); await sleep(60); $('fade').classList.remove('on'); await sleep(220);
      return;
    }
    await world.goTo(name, { duration });
  },
};

// idle render loop (the game loop takes over while a match is running)
let lastTs = 0;
function idle(ts) {
  requestAnimationFrame(idle);
  if (game.running) { lastTs = ts; return; }
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016); lastTs = ts;
  scene.draw({ engine: null, time: ts / 1000, dt });
}

// ------------------------------------------------------------------ flows
const flow = {
  busy: false,

  toMenu: async () => {
    cam.cut('menu'); on('menu-screen', true);
  },

  async menuToSelect() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    on('menu-screen', false);
    await cam.go('select', 0.8);
    positionBoardUI(); on('select-screen', true);
    this.busy = false;
  },
  async selectToMenu() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('select-screen', false);
    await cam.go('menu', 0.8);
    on('menu-screen', true);
    this.busy = false;
  },

  /** Select -> overhead gameplay, or Practice straight from the menu. */
  async startPlay({ mode }) {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    settings.set('mode', mode);
    on('select-screen', false); on('menu-screen', false);
    game.names = [settings.get('name1'), settings.get('name2')];
    game.startMatch({ mode, difficulty: settings.get('difficulty'), raceTo: mode === 'practice' ? 99 : settings.get('raceTo'), hold: true });
    applyPlayModes();
    await cam.go('gameplay', 1.1);               // lands exactly on the overhead camera: no jump
    hud.show(true); hud.layout(scene);
    game.release();
    this.busy = false;
  },

  async openPause() {
    if (!game.running || game.paused || currentView !== 'gameplay') return;
    game.paused = true; on('pause-screen', true);
  },
  closePause() { game.paused = false; on('pause-screen', false); },

  async gameToMenu() {
    on('pause-screen', false); on('results-screen', false);
    await blackout(async () => { game.stop(); game.paused = false; hud.show(false); cam.cut('menu'); on('menu-screen', true); });
  },

  async matchOver(info) {
    const winnerName = game.names[info.winner - 1];
    await sleep(900);
    game.stop(); hud.show(false);
    $('res-title').textContent = `${winnerName} WINS`;
    const [a, b] = info.winner === 1 ? [info.score[0], info.score[1]] : [info.score[1], info.score[0]];
    $('res-score').textContent = `${a} – ${b}`;
    $('res-ball-num').textContent = info.mode === '9ball' ? '9' : '8';
    $('res-ball-disc').setAttribute('fill', '#f4efe2');
    if (world) world.setResults({ kind: info.mode === '9ball' ? 9 : 8, pocket: info.pocket });
    audio.play(info.winner === 1 ? 'win' : 'lose');
    await blackout(async () => { cam.cut('results'); on('results-screen', true); });
  },

  async rematch() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('results-screen', false);
    $('fade').classList.add('on'); await sleep(300);
    game.startMatch({ mode: game.mode, difficulty: settings.get('difficulty'), raceTo: settings.get('raceTo'), hold: true });
    applyPlayModes();
    $('fade').classList.remove('on');
    await cam.go('gameplay', 1.1);               // back to the overhead view while the new rack is set
    hud.show(true); hud.layout(scene); game.release();
    this.busy = false;
  },

  // ---- cue collection
  cuesFrom: null,
  async openCues(fromScreen, fromView) {
    if (this.busy) return; this.busy = true;
    audio.play('tick');
    this.cuesFrom = { fromScreen, fromView };
    await blackout(async () => {
      on(fromScreen, false);
      cam.cut('cues'); buildSwatches(); on('cues-screen', true);
    });
    this.busy = false;
  },
  async closeCues() {
    if (this.busy) return; this.busy = true;
    audio.play('tick');
    const { fromScreen, fromView } = this.cuesFrom;
    await blackout(async () => { on('cues-screen', false); cam.cut(fromView); on(fromScreen, true); if (fromView === 'select') positionBoardUI(); });
    this.busy = false;
  },
};
game.events.onMatchOver = (info) => flow.matchOver(info);

// ------------------------------------------------------------------ modes (Pool Pool / Wavepool)
function applyPlayModes() {
  game.setModes({ pool: $('pool-mode-toggle').checked, wave: $('wave-pool-toggle').checked });
}
function updateModes() {
  game.setModes({ pool: $('pool-mode-toggle').checked, wave: $('wave-pool-toggle').checked });
  settings.set('pool', $('pool-mode-toggle').checked); settings.set('wave', $('wave-pool-toggle').checked);
}
$('pool-mode-toggle').addEventListener('change', () => { if (!$('pool-mode-toggle').checked) $('wave-pool-toggle').checked = false; updateModes(); });
$('wave-pool-toggle').addEventListener('change', () => { if ($('wave-pool-toggle').checked) $('pool-mode-toggle').checked = true; updateModes(); });

// ------------------------------------------------------------------ menu / select / results buttons
$('menu-play').addEventListener('click', () => flow.menuToSelect());
$('menu-practice').addEventListener('click', () => flow.startPlay({ mode: 'practice' }));
$('menu-settings').addEventListener('click', () => openSettings('menu'));
$('select-back').addEventListener('click', () => flow.selectToMenu());
$('select-cues').addEventListener('click', () => flow.openCues('select-screen', 'select'));
$('start-match').addEventListener('click', () => flow.startPlay({ mode: settings.get('mode') === '9ball' ? '9ball' : '8ball' }));
for (const card of document.querySelectorAll('.sel-card')) card.addEventListener('click', () => {
  audio.unlock(); audio.play('tick');
  settings.set('mode', card.dataset.mode);
  document.querySelectorAll('.sel-card').forEach((c) => { const sel = c === card; c.classList.toggle('selected', sel); c.setAttribute('aria-checked', sel); });
});
$('rematch-button').addEventListener('click', () => flow.rematch());
$('results-menu').addEventListener('click', () => flow.gameToMenu());

// pause
$('menu-button').addEventListener('click', () => flow.openPause());
$('resume-button').addEventListener('click', () => flow.closePause());
$('restart-button').addEventListener('click', () => { flow.closePause(); game.startMatch({ mode: game.mode, difficulty: settings.get('difficulty'), raceTo: settings.get('raceTo') }); applyPlayModes(); });
$('quit-button').addEventListener('click', () => flow.gameToMenu());
$('pause-settings').addEventListener('click', () => openSettings('pause'));

// ------------------------------------------------------------------ settings
let settingsFrom = 'menu';
function openSettings(from) {
  settingsFrom = from;
  $('name-1').value = settings.get('name1'); $('name-2').value = settings.get('name2');
  $('ai-difficulty').value = settings.get('difficulty'); $('race-to').value = String(settings.get('raceTo'));
  $('motion-select').value = settings.get('motion'); $('guide-select').value = settings.get('guide'); $('quality-select').value = String(settings.get('quality')); $('sfx-volume').value = settings.get('sfx'); $('ambience-toggle').checked = settings.get('ambience');
  $('pool-mode-toggle').checked = settings.get('pool'); $('wave-pool-toggle').checked = settings.get('wave');
  $('settings-cues').classList.toggle('hidden', from === 'pause');
  on('settings-screen', true);
}
const closeSettings = () => on('settings-screen', false);
$('settings-close').addEventListener('click', closeSettings);
$('settings-cues').addEventListener('click', () => { closeSettings(); flow.openCues('menu-screen', 'menu'); });
const nameField = (id, key, idx) => $(id).addEventListener('input', (e) => {
  const v = (e.target.value || '').toUpperCase().slice(0, 12) || (idx === 0 ? 'YOU' : 'OPPONENT');
  settings.set(key, v); game.names[idx] = v; $('name' + (idx + 1)).textContent = v;
});
nameField('name-1', 'name1', 0); nameField('name-2', 'name2', 1);
$('ai-difficulty').addEventListener('change', (e) => { settings.set('difficulty', e.target.value); game.setDifficulty(e.target.value); });
$('race-to').addEventListener('change', (e) => { settings.set('raceTo', +e.target.value); game.raceTo = settings.get('mode') === 'practice' ? 99 : +e.target.value; });
$('motion-select').addEventListener('change', (e) => settings.set('motion', e.target.value));
$('quality-select').addEventListener('change', (e) => {
  settings.set('quality', e.target.value);
  if (!world) return;
  if (e.target.value === 'auto') { world.auto = true; world.setQuality(3); } else { world.auto = false; world.setQuality(Number(e.target.value)); }
  scene.resize(); hud.layout(scene);
});
$('guide-select').addEventListener('change', (e) => settings.set('guide', e.target.value));
$('sfx-volume').addEventListener('input', (e) => { settings.set('sfx', +e.target.value); audio.setVolume(+e.target.value); });
$('ambience-toggle').addEventListener('change', (e) => { settings.set('ambience', e.target.checked); audio.setAmbience(e.target.checked); });

// ------------------------------------------------------------------ cue collection
let previewCue = settings.get('cue');
function buildSwatches() {
  const box = $('swatches'); box.innerHTML = '';
  previewCue = settings.get('cue');
  for (const f of CUE_FINISHES) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'swatch'; b.dataset.id = f.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', f.name);
    const tex = woodTexture({ w: 512, h: 300, base: f.swatch[1], dark: '#000', light: f.swatch[0], seed: 5 + f.id.length, figure: 1.8 }).image;
    b.style.backgroundImage = `url(${tex.toDataURL()})`; b.style.backgroundSize = 'cover';
    b.addEventListener('click', () => selectCue(f.id));
    box.appendChild(b);
  }
  selectCue(previewCue, true);
}
function selectCue(id, silent) {
  previewCue = id;
  const f = CUE_FINISHES.find((x) => x.id === id) || CUE_FINISHES[0];
  document.querySelectorAll('.swatch').forEach((s) => { const sel = s.dataset.id === id; s.classList.toggle('selected', sel); s.setAttribute('aria-checked', sel); });
  $('cue-name').textContent = f.name.toUpperCase();
  if (world) world.displayCue.setFinish(id);                // the camera stays put; only the finish changes
  const eq = settings.get('cue') === id;
  $('cue-equip').textContent = eq ? 'EQUIPPED' : 'EQUIP'; $('cue-equip').classList.toggle('equipped', eq);
  if (!silent) audio.play('tick');
}
$('cue-equip').addEventListener('click', () => {
  settings.set('cue', previewCue); if (world) world.setCueFinish(previewCue);
  selectCue(previewCue, true); audio.play('place');
});
$('cues-back').addEventListener('click', () => flow.closeCues());

// ------------------------------------------------------------------ canvas input (gameplay)
const canvas = scene.canvas;
const pt = (e) => scene.toWorld(e.clientX, e.clientY);
const opts = (e) => ({ shift: e.shiftKey, touch: e.pointerType !== 'mouse' });
canvas.addEventListener('pointermove', (e) => { if (game.running && !game.paused) { const p = pt(e); game.pointerMove(p.x, p.y, opts(e)); } });
canvas.addEventListener('pointerdown', (e) => {
  if (!game.running || game.paused) return;
  canvas.setPointerCapture(e.pointerId);
  const p = pt(e); game.pointerMove(p.x, p.y, opts(e)); game.pointerDown(p.x, p.y, e.button, opts(e));
});
canvas.addEventListener('pointerup', (e) => game.pointerUp(opts(e)));
canvas.addEventListener('pointercancel', (e) => game.pointerUp(opts(e)));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { if (!game.running || game.paused) return; e.preventDefault(); game.nudgeAim(Math.sign(e.deltaY) * (e.shiftKey ? 0.0008 : 0.004)); }, { passive: false });

addEventListener('keydown', (e) => {
  if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.key !== 'Escape') return;
  if (e.key === 'Escape') {
    if ($('settings-screen').classList.contains('on')) { closeSettings(); return; }
    if (game.charging) { game.cancelCharge(); return; }
    if ($('cues-screen').classList.contains('on')) { flow.closeCues(); return; }
    if ($('select-screen').classList.contains('on')) { flow.selectToMenu(); return; }
    if (game.paused) { flow.closePause(); return; }
    flow.openPause(); return;
  }
  if (!game.running || game.paused) return;
  const fine = e.shiftKey ? 0.0006 : 0.003;
  if (e.key === 'ArrowLeft') { game.nudgeAim(fine); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { game.nudgeAim(-fine); e.preventDefault(); }
  else if ((e.key === ' ' || e.key === 'Enter') && game.phase === 'place') { game.acceptPlacement(); e.preventDefault(); }
  else if (e.key === ' ' && !e.repeat) { game.chargeStart('key'); e.preventDefault(); }
  else if (e.key === 'c' || e.key === 'C') game.chalkUp();
});
addEventListener('keyup', (e) => { if (e.key === ' ' && game.charging && game.chargeSource === 'key') game.chargeEnd(); });
addEventListener('blur', () => { if (game.charging) game.cancelCharge(); });

// ------------------------------------------------------------------ boot
$('pool-mode-toggle').checked = settings.get('pool'); $('wave-pool-toggle').checked = settings.get('wave');
$('ai-difficulty').value = settings.get('difficulty');
document.querySelectorAll('.sel-card').forEach((c) => { const sel = c.dataset.mode === settings.get('mode'); c.classList.toggle('selected', sel); });
if (world) world.setCueFinish(settings.get('cue'));
try { const t = renderCardThumbs(); $('thumb-8').src = t.eight; $('thumb-9').src = t.nine; } catch (err) { console.warn('card art unavailable', err); }
relayout();
cam.cut('menu');
if (world) world.warmUp();
requestAnimationFrame(idle);
window.__app = { flow, cam, settings, relayout, positionBoardUI };
