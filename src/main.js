// Entry point. Owns the screen flow:
//   loading -> menu -> (names) -> game select -> choose difficulty/arena -> low-angle entrance -> overhead play -> results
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
import { ARENAS, arenaById, randomOpponent } from './world/arenas.js';

const $ = (id) => document.getElementById(id);
const nextFrames = (n = 2) => new Promise((res) => { const f = () => (--n <= 0 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
const tick = () => new Promise((r) => setTimeout(r, 0));
window.addEventListener('error', (e) => {
  const box = $('error'); box.style.display = 'block';
  box.textContent = `Game error: ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`;
});

// Let the loading screen paint (its dots animate on the compositor, so they keep moving while the game builds).
await nextFrames(2);

const settings = new Settings();
const touchUI = matchMedia('(pointer: coarse)').matches;
document.body.classList.add(touchUI ? 'touch' : 'rail-ui');
const systemReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Everything animates unless the player chose "follow my system" and their system asks for reduced motion.
const reducedNow = () => settings.get('motion') === 'system' && systemReduced();
const applyMotionClass = () => document.body.classList.toggle('reduced', reducedNow());
applyMotionClass();
const sleep = (ms) => new Promise((r) => setTimeout(r, reducedNow() ? Math.min(ms, 140) : ms));

const audio = new AudioEngine(settings);
await (document.fonts ? Promise.all([document.fonts.load('700 40px Oswald'), document.fonts.load('500 20px Oswald'), document.fonts.load('400 20px Oswald'), document.fonts.load('600 20px Oswald')]).catch(() => {}) : Promise.resolve());

// ------------------------------------------------------------------ scene (3D, with a 2D fallback)
let scene, world = null;
try { scene = new Scene3D($('stage')); world = scene.world; }
catch (err) {
  console.warn('WebGL unavailable, using the flat renderer', err);
  const c = document.createElement('canvas'); c.id = 'game'; $('stage').appendChild(c); scene = new Scene(c);
}
// First real frame: the loading shot is the actual 3D room, held steady while everything else builds.
if (world) {
  try {
    scene.margin.top = scene.margin.bottom = 0; scene.margin.left = scene.margin.right = 0;
    scene.resize(); world.cut('loading'); scene.draw({ engine: null, time: 0, dt: 0 });
    $('loading').classList.add('ld-3d');
  } catch (err) { console.warn('loading shot unavailable', err); }
}
await nextFrames(2);
if (new URLSearchParams(location.search).get('hold') === 'loading') await new Promise(() => {});   // debug: stay on the loading shot
const hud = new HUD(settings);
const game = new Game({ scene, audio, hud, settings });
game.water = new Water();
game.names = [settings.get('name1'), 'OPPONENT'];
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
  else Object.assign(scene.margin, { top: Math.round(H * 0.14), bottom: Math.round(H * 0.095), left: Math.round(innerWidth * 0.1), right: Math.round(innerWidth * 0.1) });   // table at about 80% width, with the room showing around it
}
function positionBoardUI() {
  const el = $('board-ui');
  if (!world) { Object.assign(el.style, { left: '15%', top: '22%', width: '70%', height: '58%' }); return; }
  const { W, H } = world.board.userData.size, c = world.board.position;
  const a = world.project(new c.constructor(c.x - W / 2, c.y + H / 2, c.z + 0.1));
  const b = world.project(new c.constructor(c.x + W / 2, c.y - H / 2, c.z + 0.1));
  Object.assign(el.style, { left: a.x + 'px', top: a.y + 'px', width: (b.x - a.x) + 'px', height: (b.y - a.y) + 'px' });
}
function relayout() { applyMargins(); scene.resize(); hud.layout(scene); if (currentView === 'select') positionBoardUI(); moveUnderline(hotItem); }
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 80); });

// ------------------------------------------------------------------ small helpers
let currentView = 'menu';
let renderOn = true;                         // the 3D view stops drawing while a fully opaque screen covers it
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
const venueUI = (arena) => {
  document.body.dataset.arena = arena.id;
  $('venue-name').textContent = arena.caption; $('venue-tier').textContent = arena.tier;
  $('venue-caption').classList.toggle('long', arena.caption.length > 16);
};
const flowState = { twoPlayer: false, mode: '8ball', arena: 'walnut' };

// ------------------------------------------------------------------ main menu: dust under the lamp, gliding underline
const items = [...document.querySelectorAll('.menu-item')];
let hotItem = items[0];
function moveUnderline(el) {
  const u = $('menu-underline'); if (!u || !el) return;
  hotItem = el;
  u.style.width = el.offsetWidth + 'px';
  u.style.transform = `translate3d(${el.offsetLeft}px, ${el.offsetTop + el.offsetHeight - 2}px, 0)`;
  items.forEach((i) => i.classList.toggle('hot', i === el));
}
for (const el of items) { el.addEventListener('mouseenter', () => moveUnderline(el)); el.addEventListener('focus', () => moveUnderline(el)); }
document.querySelector('.menu-list').addEventListener('mouseleave', () => moveUnderline(items[0]));

const dust = (() => {
  const c = $('dust'), g = c.getContext('2d');
  const P = Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 1.7, vx: (Math.random() - 0.5) * 0.006, vy: -0.002 - Math.random() * 0.006, a: Math.random() * 6.28, s: 0.5 + Math.random() * 1.3 }));
  let W = 0, H = 0, last = 0;
  return {
    resize() { const d = Math.min(devicePixelRatio || 1, 2); W = c.width = Math.round(innerWidth * d); H = c.height = Math.round(innerHeight * d); },
    draw(ts) {
      if (!$('menu-screen').classList.contains('on')) { last = 0; return; }
      if (!W) this.resize();
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0; last = ts;
      const still = reducedNow();
      g.clearRect(0, 0, W, H);
      for (const p of P) {
        if (!still) { p.x += p.vx * dt * 3; p.y += p.vy * dt * 3; }
        if (p.y < 0.02) { p.y = 0.62; p.x = 0.3 + Math.random() * 0.5; } if (p.x < 0 || p.x > 1) p.x = Math.random();
        const cone = Math.max(0, 1 - Math.hypot((p.x - 0.62) / 0.34, (p.y - 0.36) / 0.4));           // only in the light under the lamp
        const a = cone * (0.16 + 0.34 * (0.5 + 0.5 * Math.sin(ts / 1000 * p.s + p.a)));
        if (a < 0.01) continue;
        g.fillStyle = `rgba(255,216,150,${a.toFixed(3)})`; g.beginPath(); g.arc(p.x * W, p.y * H, p.r * (W / 1600) * 1.6, 0, 6.283); g.fill();
      }
    },
  };
})();
addEventListener('resize', () => dust.resize());

// idle render loop (the game loop takes over while a match is running)
let lastTs = 0;
function idle(ts) {
  requestAnimationFrame(idle);
  dust.draw(ts);
  if (game.running || !renderOn) { lastTs = ts; return; }
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016); lastTs = ts;
  scene.draw({ engine: null, time: ts / 1000, dt });
}

// ------------------------------------------------------------------ choose difficulty / arena screen
let arenaArt = {};                          // { '8ball': {arenaId: url}, '9ball': {...} } renders of each arena's entrance shot
function buildArenaCards() {
  const box = $('diff-cards'); box.innerHTML = '';
  for (const a of ARENAS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dcard'; b.dataset.id = a.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${a.tier}, ${a.venue}`);
    const img = document.createElement('img'); img.alt = ''; const art = (arenaArt[flowState.mode] || arenaArt['8ball'] || {}).card; if (art && art[a.id]) img.src = art[a.id];
    const cap = document.createElement('span'); cap.className = 'cap';
    cap.innerHTML = `<span class="tier">${a.tier}</span><span class="hair"></span><span class="venue">${a.venue}</span><span class="blurb">${a.blurb}</span>`;
    b.append(img, cap);
    b.addEventListener('click', () => pickArena(a.id));
    box.appendChild(b);
  }
  pickArena(flowState.arena, true);
}
function pickArena(id, silent) {
  flowState.arena = id;
  document.querySelectorAll('.dcard').forEach((c) => { const sel = c.dataset.id === id; c.classList.toggle('selected', sel); c.setAttribute('aria-checked', sel); });
  if (!silent) audio.play('tick');
}

// The chosen card grows to fill the screen (its image is a render of the live entrance shot, so the hand-over is seamless).
async function expandCard(id) {
  const card = document.querySelector(`.dcard[data-id="${id}"]`), z = $('card-zoom');
  if (!card) return;
  const ent = (arenaArt[flowState.mode] || arenaArt['8ball'] || {}).entrance;
  $('zoom-card').src = card.querySelector('img').src; $('zoom-ent').src = (ent && ent[id]) || card.querySelector('img').src;
  $('zoom-card').style.transition = $('zoom-ent').style.transition = 'none'; $('zoom-card').style.opacity = '1'; $('zoom-ent').style.opacity = '0';
  const r = card.getBoundingClientRect();
  Object.assign(z.style, { display: 'block', transition: 'none', opacity: '1', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: getComputedStyle(card).borderRadius, borderWidth: '3px' });
  z.getBoundingClientRect();
  $('diff-screen').classList.add('zooming');
  const t = reducedNow() ? '.01s' : '.8s', ease = 'cubic-bezier(.55,0,.15,1)';
  z.style.transition = ['left', 'top', 'width', 'height', 'border-radius', 'border-width'].map((p) => `${p} ${t} ${ease}`).join(', ');
  Object.assign(z.style, { left: '0px', top: '0px', width: '100vw', height: '100vh', borderRadius: '0px', borderWidth: '0px' });
  $('zoom-card').style.transition = $('zoom-ent').style.transition = `opacity ${t} ease-in-out`;
  $('zoom-card').style.opacity = '0'; $('zoom-ent').style.opacity = '1';        // the portrait card dissolves into the live entrance shot
  await sleep(reducedNow() ? 20 : 830);
}
function fadeOutZoom() {
  const z = $('card-zoom'); z.style.transition = 'opacity .5s ease'; z.style.opacity = '0';
  setTimeout(() => { z.style.display = 'none'; }, 560);
}

// ------------------------------------------------------------------ flows
const flow = {
  busy: false,

  // ---- menu
  async menuToSelect() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    flowState.twoPlayer = false;
    on('menu-screen', false);
    await cam.go('select', 0.8);
    positionBoardUI(); on('select-screen', true);
    this.busy = false;
  },
  async menuToPlayers() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    $('pname-1').value = settings.get('name1') || 'PLAYER 1';
    const n2 = settings.get('name2'); $('pname-2').value = !n2 || n2 === 'ALEX' ? 'PLAYER 2' : n2;
    on('menu-screen', false);
    await cam.go('players', 0.9);                      // the camera slides further along the rail
    on('players-screen', true);
    this.busy = false;
    setTimeout(() => $('pname-1').focus(), 120);
  },
  async playersToMenu() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('players-screen', false);
    await cam.go('menu', 0.9); on('menu-screen', true);
    this.busy = false;
  },
  async playersToSelect() {
    if (this.busy) return; this.busy = true;
    audio.play('tick');
    const n1 = ($('pname-1').value || '').trim().toUpperCase().slice(0, 12) || 'PLAYER 1';
    let n2 = ($('pname-2').value || '').trim().toUpperCase().slice(0, 12) || 'PLAYER 2';
    if (n2 === n1) n2 = n2.slice(0, 10) + ' 2';
    settings.set('name1', n1); settings.set('name2', n2);
    flowState.twoPlayer = true;
    on('players-screen', false);
    await cam.go('select', 0.9);
    positionBoardUI(); on('select-screen', true);
    this.busy = false;
  },
  async selectBack() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('select-screen', false);
    if (flowState.twoPlayer) { await cam.go('players', 0.9); on('players-screen', true); }
    else { await cam.go('menu', 0.9); on('menu-screen', true); }
    this.busy = false;
  },

  // ---- game select -> choose difficulty (or arena, for two players)
  async selectToDiff() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    flowState.mode = settings.get('mode') === '9ball' ? '9ball' : '8ball';
    $('diff-title').textContent = flowState.twoPlayer ? 'CHOOSE ARENA' : 'CHOOSE DIFFICULTY';
    $('diff-screen').classList.toggle('arena-only', flowState.twoPlayer);
    $('diff-screen').classList.remove('zooming');
    if (!flowState.twoPlayer) flowState.arena = ARENAS.find((a) => a.difficulty === settings.get('difficulty'))?.id || 'walnut';
    buildArenaCards();
    on('select-screen', false);
    await cam.go('picker', 1.0);                       // the camera leaves the sign board for the walnut wall
    on('diff-screen', true);
    this.busy = false;
  },
  async diffBack() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('diff-screen', false);
    await cam.go('select', 1.0);
    positionBoardUI(); on('select-screen', true);
    this.busy = false;
  },

  /** Choose difficulty -> arena entrance (low angle) -> overhead; or Practice straight from the menu. */
  async startPlay({ mode, practice = false }) {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    const arena = practice ? arenaById('walnut') : arenaById(flowState.arena);
    const two = !practice && flowState.twoPlayer;
    settings.set('mode', mode);
    if (!practice && !two) settings.set('difficulty', arena.difficulty);
    const p1 = settings.get('name1') || 'PLAYER 1';
    game.names = practice ? [p1, 'OPPONENT'] : two ? [p1, settings.get('name2') || 'PLAYER 2'] : [p1, randomOpponent([p1])];
    venueUI(arena);
    if (practice) {
      on('menu-screen', false); on('select-screen', false);
      if (world) world.setArena(arena.id);
      game.startMatch({ mode, difficulty: settings.get('difficulty'), raceTo: 99, hold: true, twoPlayer: false });
      applyPlayModes();
      await cam.go('gameplay', 1.1);               // lands exactly on the overhead camera: no jump
    } else {
      game.startMatch({ mode, difficulty: arena.difficulty, raceTo: settings.get('raceTo'), hold: true, twoPlayer: two, seed: true });
      applyPlayModes();
      await expandCard(arena.id);                   // the card grows to fill the screen
      if (world) world.setArena(arena.id);
      cam.cut('entrance');                          // exactly the shot the card showed, now live
      await nextFrames(4);
      fadeOutZoom(); on('diff-screen', false);
      await sleep(1250);                            // hold the low-angle entrance still for a beat
      await cam.go('gameplay', 1.5);                // orbit up over the table into the overhead
    }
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
    await blackout(async () => {
      game.stop(); game.paused = false; hud.show(false);
      if (world) world.setArena('walnut');
      document.body.dataset.arena = 'walnut';
      flowState.twoPlayer = false;
      cam.cut('menu'); on('menu-screen', true);
    });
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
    audio.play(game.twoPlayer || info.winner === 1 ? 'win' : 'lose');
    await blackout(async () => { cam.cut('results'); on('results-screen', true); });
  },

  async rematch() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('results-screen', false);
    $('fade').classList.add('on'); await sleep(300);
    game.startMatch({ mode: game.mode, difficulty: game.difficulty, raceTo: game.raceTo, hold: true });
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
    on(fromScreen, false);
    buildSwatches();
    await cam.go('cues', 1.1);                      // the camera glides down to the cue lying on the felt
    on('cues-screen', true);
    this.busy = false;
  },
  async closeCues() {
    if (this.busy) return; this.busy = true;
    audio.play('tick');
    const { fromScreen, fromView } = this.cuesFrom;
    on('cues-screen', false);
    await cam.go(fromView, 1.1);                    // and back to where it was opened from
    if (fromView === 'select') positionBoardUI();
    on(fromScreen, true);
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
$('menu-two').addEventListener('click', () => flow.menuToPlayers());
$('menu-practice').addEventListener('click', () => flow.startPlay({ mode: 'practice', practice: true }));
$('menu-cues').addEventListener('click', () => flow.openCues('menu-screen', 'menu'));
$('menu-settings').addEventListener('click', () => openSettings('menu'));
$('players-continue').addEventListener('click', () => flow.playersToSelect());
$('players-back').addEventListener('click', () => flow.playersToMenu());
for (const id of ['pname-1', 'pname-2']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') flow.playersToSelect(); });
$('select-back').addEventListener('click', () => flow.selectBack());
$('select-cues').addEventListener('click', () => flow.openCues('select-screen', 'select'));
$('start-match').addEventListener('click', () => flow.selectToDiff());
$('diff-back').addEventListener('click', () => flow.diffBack());
$('diff-start').addEventListener('click', () => flow.startPlay({ mode: flowState.mode }));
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
$('restart-button').addEventListener('click', () => { flow.closePause(); game.startMatch({ mode: game.mode, difficulty: game.difficulty, raceTo: game.raceTo }); applyPlayModes(); });
$('quit-button').addEventListener('click', () => flow.gameToMenu());
$('pause-settings').addEventListener('click', () => openSettings('pause'));

// ------------------------------------------------------------------ settings
let settingsFrom = 'menu';
function openSettings(from) {
  settingsFrom = from;
  $('name-1').value = settings.get('name1'); $('race-to').value = String(settings.get('raceTo'));
  $('motion-select').value = settings.get('motion'); $('guide-select').value = settings.get('guide'); $('quality-select').value = String(settings.get('quality')); $('sfx-volume').value = settings.get('sfx'); $('ambience-toggle').checked = settings.get('ambience');
  $('pool-mode-toggle').checked = settings.get('pool'); $('wave-pool-toggle').checked = settings.get('wave');
  on('settings-screen', true);
}
const closeSettings = () => on('settings-screen', false);
$('settings-close').addEventListener('click', closeSettings);
$('name-1').addEventListener('input', (e) => {
  const v = (e.target.value || '').toUpperCase().slice(0, 12) || 'YOU';
  settings.set('name1', v); game.names[0] = v; $('name1').textContent = v;
});
$('race-to').addEventListener('change', (e) => { settings.set('raceTo', +e.target.value); game.raceTo = settings.get('mode') === 'practice' ? 99 : +e.target.value; });
$('motion-select').addEventListener('change', (e) => { settings.set('motion', e.target.value); applyMotionClass(); });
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
    if ($('diff-screen').classList.contains('on')) { flow.diffBack(); return; }
    if ($('select-screen').classList.contains('on')) { flow.selectBack(); return; }
    if ($('players-screen').classList.contains('on')) { flow.playersToMenu(); return; }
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

// ------------------------------------------------------------------ boot: build everything while the loading screen shows
$('pool-mode-toggle').checked = settings.get('pool'); $('wave-pool-toggle').checked = settings.get('wave');
document.querySelectorAll('.sel-card').forEach((c) => { const sel = c.dataset.mode === settings.get('mode'); c.classList.toggle('selected', sel); });
if (world) world.setCueFinish(settings.get('cue'));
try { const t = renderCardThumbs(); $('thumb-8').src = t.eight; $('thumb-9').src = t.nine; } catch (err) { console.warn('card art unavailable', err); }
await tick();
relayout();
if (world) {
  for (const a of ARENAS) { world.ensureVenue(a.id); await tick(); }          // all four rooms, built up front
  try {
    for (const m of ['8ball', '9ball']) {
      arenaArt[m] = { card: world.snapshotArenas({ mode: m, view: 'card', w: 420, h: 600 }) }; await tick();
      arenaArt[m].entrance = world.snapshotArenas({ mode: m, view: 'entrance' }); await tick();
    }
  } catch (err) { console.warn('arena card art unavailable', err); }
  await tick();
  world.setArena('walnut');
  world.warmUp();
  relayout();
  cam.cut('menuStart');                                                         // a few inches along the rail; settles into the menu framing
}
venueUI(arenaById('walnut'));
requestAnimationFrame(idle);
window.__app = { flow, cam, settings, relayout, positionBoardUI, flowState, game, ready: false };

async function enterMenu() {
  await nextFrames(3);                                    // a couple of frames of the first room before the reveal
  const menu = $('menu-screen');
  const animated = !reducedNow();
  menu.classList.toggle('intro', animated);
  on('menu-screen', true);
  moveUnderline(items[0]);
  $('loading').classList.add('done');                     // crossfade: loading out, menu in
  if (world && animated) await world.goTo('menu', { duration: 2.8 });
  else { cam.cut('menu'); }
  currentView = 'menu';
  menu.classList.remove('intro');
  setTimeout(() => $('loading') && $('loading').remove(), 1200);
  window.__app.ready = true;
}
enterMenu();
