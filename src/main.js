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
import { renderCardThumbs, renderPowerThumbs } from './world/thumbs.js';
import { CUE_FINISHES, woodTexture, cueTexture } from './world/textures.js';
import { PORTRAITS } from './campaign/portraits.js';
import { versusIntro } from './ui/versus.js';
import { MidnightRailState } from './progress/midnightrail.js';
import { MR_PORTRAITS } from './campaign/mrportraits.js';
import { routeIn, routeOut } from './world/midnightrail.js';
import { MidnightState } from './midnight/state.js';
import { WALL_PUZZLES } from './midnight/wallPuzzles.js';
import { ClipLibrary } from './midnight/clips.js';
import { RIVALS } from './midnight/catalog.js';
import { renderPanel, raceFor } from './ui/mrpanel.js';
import { classifyStyle } from './midnight/style.js';
import { fitText, ballFor, lookFor } from './ui/faces.js';
import { CHALLENGES, LOOKS, lookOption, clothById, rewardLabel, rewardsFor, earnOf } from './campaign/rewards.js';
import { shelfArt } from './ui/shelfart.js';
import { Shelf3D } from './ui/shelf3d.js';
import { WALL_INFO, WALL_ORDER, MODES5, trophyInfo } from './world/trophyroom.js';
import { ARENAS, CAMPAIGN_ARENAS, arenaById, randomOpponent } from './world/arenas.js';
import { drawBallFace } from './world/ballstyle.js';
import { DailyStore, challengeFor, dayKey, secondsToReset, fmtClock, ATTEMPTS } from './progress/daily.js';
import { drawChallengeMini } from './ui/dailyart.js';
import { ReplayUI } from './ui/replay.js';
import { readSave, writeSave, clearSave, describeSave } from './game/savegame.js';
import { Progress } from './progress/progress.js';
import { isHostedPlaytest, playtestStorage, unlockPlaytestRewards } from './progress/playtest.js';
import { POWERS, XP, unlockName, needFor, ARENA_LEVELS } from './progress/data.js';
import { powerIcon } from './ui/icons.js';
import { CampaignProgress, MODES, MODE_LABEL, UNLOCKED_BY, isHard, gameMode } from './progress/campaign.js';
import { CHAPTERS, chapterFor, SCENES, EPILOGUE, HARD_SCENE_TAG } from './campaign/chapters.js';
import { VIEWS } from './world/views.js';

const $ = (id) => document.getElementById(id);
const nextFrames = (n = 2) => new Promise((res) => { const f = () => (--n <= 0 ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
const tick = () => new Promise((r) => setTimeout(r, 0));
window.addEventListener('error', (e) => {
  const box = $('error'); box.style.display = 'block';
  box.textContent = `Game error: ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`;
});

const settings = new Settings();
// Audio starts the moment the page opens, so the music is already playing over the loading screen. Browsers that block
// autoplay hold it until the first gesture of any kind (press, touch, key), which then starts it with no further action.
const audio = new AudioEngine(settings);
window.__audio = audio;
audio.unlock();
const GESTURES = ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click', 'keydown'];
const firstGesture = () => { audio.unlock(); if (audio.ctx && audio.ctx.state === 'running') for (const ev of GESTURES) removeEventListener(ev, firstGesture, true); };
for (const ev of GESTURES) addEventListener(ev, firstGesture, true);
addEventListener('pageshow', () => audio.unlock());

// Let the loading screen paint (its dots animate on the compositor, so they keep moving while the game builds).
await nextFrames(2);

const hostedPlaytest = isHostedPlaytest(location.hostname) || !new URLSearchParams(location.search).has('locked');       // everything is open for testing wherever this runs (add ?locked to play with normal progression)
const testStorage = hostedPlaytest ? playtestStorage() : undefined;
const progress = new Progress(testStorage);
const campaign = new CampaignProgress(testStorage, { unlockAll: hostedPlaytest });
progress.syncCampaign(campaign);                    // anything an older save was owed under the new reward lists
let campRun = null;                                   // { i, mode, won, rewards, cleared } while a campaign match (or its results) is on screen
let campPick = 'eight';                               // the match picked on the chapter shelf
let campSel = -1, campMode = 'overview', campHitsRaf = 0;
// Testing build: start at the top level so every cue, power and arena can be tried. Set to 0 to play the real progression.
const TEST_LEVEL = 25;
if (TEST_LEVEL && progress.level < TEST_LEVEL) progress.setLevelForTesting(TEST_LEVEL);
if (hostedPlaytest) unlockPlaytestRewards(progress);
// an older save kept the wood finish in Settings
if (['padauk', 'ebony'].includes(settings.get('cue')) && progress.finish === 'maple') progress.setFinish(settings.get('cue'));
window.__progress = progress;
const touchUI = matchMedia('(pointer: coarse)').matches;
document.body.classList.add(touchUI ? 'touch' : 'rail-ui');
const systemReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Everything animates unless the player chose "follow my system" and their system asks for reduced motion.
const mrState = new MidnightRailState();
const ms = new MidnightState();                                   // the club's chapters, Style Points and cosmetics
const clips = new ClipLibrary(); let mrLast = null; let mrRun = null; const mrWin = { sp: 0 }; let mrStation = null, mrSel = { i: 0, game: '8ball' };
const MR_VIEW = { circle: 'mrCircle', lounge: 'mrLounge', cosmetics: 'mrCosm', vault: 'mrVault', challenges: 'mrChal', lab: 'mrLab', theater: 'mrTheater' };
const reducedNow = () => settings.get('motion') === 'system' && systemReduced();
const applyMotionClass = () => document.body.classList.toggle('reduced', reducedNow());
applyMotionClass();
const sleep = (ms) => new Promise((r) => setTimeout(r, reducedNow() ? Math.min(ms, 140) : ms));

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
    // freeze that frame as the loading picture and hide the live canvas until the game is ready
    const still = $('ld-still'), wc = world.canvas;
    still.width = wc.width; still.height = wc.height; still.getContext('2d').drawImage(wc, 0, 0);
    still.classList.add('on'); wc.style.visibility = 'hidden';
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
  scene.zoomWanted = settings.get('zoomAim') === true;
}
window.__game = game; window.__world = world;
game.replayUI = new ReplayUI();

// ------------------------------------------------------------------ layout
function applyMargins() {
  const H = innerHeight;
  if (touchUI) Object.assign(scene.margin, H < 520 ? { top: 100, bottom: 6, left: 96, right: 92 } : { top: 134, bottom: 30, left: 128, right: 122 });
  else Object.assign(scene.margin, { top: Math.round(H * 0.215) + (innerWidth < 700 ? 16 : 0), bottom: Math.round(H * 0.095), left: Math.round(innerWidth * 0.1), right: Math.round(innerWidth * 0.1) });   // table at about 80% width, with the room showing around it
}
let settingsMode = 'board';                   // 'board': on the 3D walnut board (from the menu); 'floating': a panel over a paused match
/** Fit an overlay exactly over the 3D walnut board (the board is a plane in the scene, so the screen position follows the camera). */
function placeBoard(el, board = world && world.board, flip = 1) {
  if (!world) { Object.assign(el.style, { left: '15%', top: '22%', width: '70%', height: '58%' }); return; }
  const { W, H } = board.userData.size, c = board.position, dz = 0.1 * flip;        // flip = -1 for a board on the south wall (facing the other way)
  const east = board.userData.facing === 'east';                                      // the Career board hangs on the west wall facing east: the viewer's left is +z
  const a = world.project(east ? new c.constructor(c.x + dz, c.y + H / 2, c.z + W / 2) : new c.constructor(c.x - flip * W / 2, c.y + H / 2, c.z + dz));
  const b = world.project(east ? new c.constructor(c.x + dz, c.y - H / 2, c.z - W / 2) : new c.constructor(c.x + flip * W / 2, c.y - H / 2, c.z + dz));
  Object.assign(el.style, { left: a.x + 'px', top: a.y + 'px', width: (b.x - a.x) + 'px', height: (b.y - a.y) + 'px' });
}
/** The same board drawn as a panel in the middle of the screen (Settings opened from a paused match: no camera move). */
function floatBoard(el) {
  const ratio = 2.18 / 1.17, h = Math.min(innerHeight * 0.88, innerWidth * 0.94 / ratio), w = h * ratio;
  Object.assign(el.style, { left: (innerWidth - w) / 2 + 'px', top: (innerHeight - h) / 2 + 'px', width: w + 'px', height: h + 'px' });
}
function positionBoardUI() {
  placeBoard($('board-ui'));
  if (world) placeBoard($('daily-board'), world.dailyBoard, 1);
  if (world) placeBoard($('career-board'), world.careerBoard, 1);
  if (settingsMode === 'floating') floatBoard($('settings-board')); else placeBoard($('settings-board'));
  requestAnimationFrame(() => placePills());       // the pills follow the board's size
}
/** While a camera move is still going, keep the board panel glued to the 3D board (it is placed by projecting the board), and once the move has settled put it exactly in place. */
async function settleBoards(move) {
  let live = true; const tick = () => { if (!live) return; positionBoardUI(); requestAnimationFrame(tick); }; tick();
  try { await move; } finally { live = false; }
  positionBoardUI(); requestAnimationFrame(positionBoardUI);
}
function relayout() { applyMargins(); scene.resize(); hud.layout(scene); if (currentView === 'select' || currentView === 'daily' || currentView === 'career' || $('settings-screen').classList.contains('on')) positionBoardUI(); moveUnderline(hotItem); }
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(relayout, 80); });

// ------------------------------------------------------------------ small helpers
let currentView = 'menu';
let renderOn = true;                         // the 3D view stops drawing while a fully opaque screen covers it
const on = (id, v) => { $(id).classList.toggle('on', v); if (id === 'menu-screen') document.body.classList.toggle('menu-on', v); };
async function blackout(fn) { $('fade').classList.add('on'); await sleep(300); await fn(); await sleep(60); $('fade').classList.remove('on'); }
/** Move the 3D room to an arena and give the campaign rooms their ambience (every other room has none of its own). */
const CAMPAIGN_ROOMS = CAMPAIGN_ARENAS.map((a) => a.id);
function setRoom(id) { if (world) world.setArena(id); audio.setVenue(CAMPAIGN_ROOMS.includes(id) ? id : null); }
const cam = {
  cut(name) { currentView = name; if (world) world.cut(name); },
  async go(name, duration, opts = {}) {
    currentView = name;
    if (!world) { await sleep(duration * 1000); return; }
    if (reducedNow()) {                           // reduced motion: a short dip to black, no sweeping move
      $('fade').classList.add('on'); await sleep(220); world.cut(name); await sleep(60); $('fade').classList.remove('on'); await sleep(220);
      return;
    }
    await world.goTo(name, { duration, ...opts });
  },
};
const venueUI = (arena) => {
  document.body.dataset.arena = arena.id;
  $('venue-name').textContent = arena.caption; $('venue-tier').textContent = arena.tier;
  $('venue-caption').classList.toggle('long', arena.caption.length > 16);
};
// each arena has its own music: Rookie, Hustler, Elite, World Champ
const ARENA_TRACK = { walnut: 'rookie', break: 'hustler', prohall: 'elite', arena: 'champ', cornerbar: 'hustler', backroom: 'elite', bowling: 'hustler', rooftop: 'elite' };
const flowState = { twoPlayer: false, mode: '8ball', arena: 'walnut', powersOn: settings.get('powersOn') === true };       // Power Rules: Powers Off unless the player chose otherwise
// what each opponent brings: the stronger the arena, the more situational tools they carry
// Elite brings one power (a different one each match), World Champ two; Rookie and Hustler none
const AI_POOL = { hard: [['explosion'], ['shield'], ['curve'], ['swap']], impossible: [['explosion', 'pull'], ['pull', 'shield'], ['explosion', 'swap'], ['curve', 'pull'], ['shield', 'curve']] };
const aiPowers = (difficulty) => { const pool = AI_POOL[difficulty]; if (!pool) return []; const pick = pool[Math.floor(Math.random() * pool.length)]; return pick.map((id) => ({ id, tier: difficulty === 'hard' ? 1 : 2 })); };
const myPowers = () => progress.activePowers().map((p) => ({ id: p.id, tier: p.tier, builtIn: p.builtIn }));
/** The powers for each player of a match about to start. Loadouts are read here, so they are locked for the match. */
function matchPowers({ practice, two, difficulty }) {
  const mine = myPowers();
  // Two Players: powers follow the Power Rules choice (off by default), the same equipped loadout for each player
  // Practice is the testing ground: every power, always ready (the match makes them free), at the highest tier you have reached
  const all = POWER_IDS.map((id) => ({ id, tier: Math.max(1, tierFor(id, progress.level)), builtIn: false }));
  if (!practice && !two && !(flowState.powersOn && powersUnlocked())) return [[], []];             // Powers Off: classic pool for both players
  if (two) {                                                       // Two Players: with Powers on, each player is dealt two different random powers (a fresh deal every match and rematch)
    if (!flowState.powersOn) return [[], []];
    const deal = () => { const ids = POWER_IDS.slice(); for (let k = ids.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [ids[k], ids[j]] = [ids[j], ids[k]]; } return ids.slice(0, 2).map((id) => ({ id, tier: Math.max(1, tierFor(id, progress.level)), builtIn: false })); };
    return [deal(), deal()];
  }
  return practice ? [all, []] : [mine, aiPowers(difficulty)];
}

// ------------------------------------------------------------------ Save & Resume
let saved = readSave();                                   // the match in progress, if any (kept in memory so the menu never has to read storage again)
function refreshContinue() {
  const btn = $('menu-continue'); if (!btn) return;
  saved = saved && Array.isArray(saved.balls) ? saved : null;
  btn.classList.toggle('hidden', !saved); document.querySelector('.menu-list').classList.toggle('has-save', !!saved);
  if (saved) { const a = arenaById(saved.arena || 'walnut'); $('menu-continue-sub').textContent = saved.campaign ? `CAMPAIGN · CHAPTER ${saved.campaign.i + 1} · ${MODE_LABEL[saved.campaign.mode] || '8-BALL'} · ${saved.score[0]} – ${saved.score[1]}` : describeSave(saved, a && a.tier); }
  requestAnimationFrame(() => moveUnderline(hotItem && !hotItem.classList.contains('hidden') ? hotItem : firstItem()));
}
/** Store the match at the start of a turn (the game only offers a snapshot when everything is at rest). */
function saveNow() {
  const snap = game.snapshotMatch(); if (!snap) return;
  snap.arena = campRun ? chap(campRun.i).arena : flowState.arena; snap.powersOn = flowState.powersOn;
  snap.campaign = campRun ? { i: campRun.i, mode: campRun.mode } : null;          // a campaign match resumes into its chapter, so it keeps its place on the wall
  if (writeSave(snap)) { saved = readSave(); refreshContinue(); }
}
function discardSave() { clearSave(); saved = null; refreshContinue(); }
game.events.onTurnStart = saveNow;
game.events.onView3dOff = () => flow.leaveAim3D();
addEventListener('pagehide', saveNow);                    // closing the tab or the phone sleeping: save if the table is at rest (otherwise the last turn start is kept)
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

// ------------------------------------------------------------------ Daily Challenge
const CAREER_VIA = [-1.6, 0.9, 2.0];                      // the camera swings out round the south side to turn from the table to the wall behind it
const CAMPAIGN_ENTER_VIA = [-2.5, 1.55, -1.9];            // out round the west end of the main table and up, to the north side of the room, looking back south at the campaign wall
const DAILY_VIA = [1.5, 0.95, 1.9];                       // the camera swings round the south side of the main table on its way to the back table
const daily = new DailyStore();
let chal = null;                                        // the challenge being played: { def, best }
const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'], WEEKDAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
const dots = (n, total) => Array.from({ length: total }, (_, i) => `<u class="${i < n ? '' : 'off'}"></u>`).join('');
function refreshMenuDaily() {
  $('menu-daily-new').classList.toggle('hidden', !daily.isFresh());
  const st = daily.streak();
  $('ms-streak').textContent = `STREAK ${st} DAY${st === 1 ? '' : 'S'}`;
  $('ms-reset').textContent = `RESETS IN ${fmtClock(secondsToReset())}`;
}
setInterval(refreshMenuDaily, 1000); refreshMenuDaily();
function renderDaily() {
  const key = dayKey(), def = challengeFor(key), today = daily.day(key), left = daily.attemptsLeft(key), pv = daily.preview(key), now = new Date();
  $('d-date').textContent = `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]}`;
  $('d-name').textContent = def.name; $('d-goal').textContent = def.goal;
  $('d-stars').innerHTML = [1, 2, 3].map((i) => i <= def.stars ? '★' : '<span class="off">★</span>').join('');
  drawChallengeMini($('d-mini'), def);
  $('d-xp').textContent = `+${pv.base} XP`; $('d-bonus').textContent = `STREAK BONUS +${pv.pct}%`;
  $('d-att-l').textContent = today.result ? 'TODAY IS DONE' : `ATTEMPTS: ${left} LEFT`; $('d-dots').innerHTML = dots(today.result ? 0 : left, ATTEMPTS);
  const done = $('d-done'); done.classList.toggle('hidden', !today.result);
  if (today.result === 'won') { $('d-done-t').textContent = 'COMPLETED'; $('d-done-s').textContent = `NEXT CHALLENGE IN ${fmtClock(secondsToReset())}`; }
  else if (today.result === 'lost') { $('d-done-t').textContent = 'OUT OF ATTEMPTS'; $('d-done-s').textContent = `NEXT CHALLENGE IN ${fmtClock(secondsToReset())}`; }
  const blocked = !!today.result || left === 0;
  $('daily-start').classList.toggle('disabled', blocked); $('daily-start-t').textContent = blocked ? 'COME BACK TOMORROW' : 'START CHALLENGE';
  $('d-week').innerHTML = daily.week(key).map((d) => `<div class="d-day ${d.won ? 'won' : ''} ${d.lost ? 'lost' : ''} ${d.today ? 'today' : ''} ${d.future ? 'future' : ''}"><span>${d.label}</span><u>${d.won ? '✓' : d.lost ? '✕' : ''}</u></div>`).join('');
  $('d-hist').innerHTML = daily.history(14, key).map((h) => { const dt = new Date(h.key + 'T12:00:00'); return `<div class="d-row"><span>${WEEKDAYS[dt.getDay()].slice(0, 3)} ${dt.getDate()} ${MONTHS[dt.getMonth()].slice(0, 3)}</span><b>${h.name || '—'}</b><span class="res ${h.result || 'none'}">${h.result === 'won' ? 'SOLVED' : h.result === 'lost' ? 'MISSED' : h.played ? 'IN PROGRESS' : '—'}</span></div>`; }).join('');
}
function showDailyTab(name) {
  for (const t of document.querySelectorAll('[data-dtab]')) { const o = t.dataset.dtab === name; t.classList.toggle('on', o); t.setAttribute('aria-selected', o); t.tabIndex = o ? 0 : -1; }
  $('dpane-today').classList.toggle('on', name === 'today'); $('dpane-history').classList.toggle('on', name === 'history');
}
for (const t of document.querySelectorAll('[data-dtab]')) t.addEventListener('click', () => { if (!t.classList.contains('on')) audio.play('tick'); showDailyTab(t.dataset.dtab); });
$('daily-back').addEventListener('click', () => flow.dailyToMenu());
$('daily-start').addEventListener('click', () => flow.startDaily());
function updateChalHud() {
  if (!chal) return;
  const d = chal.def, left = daily.attemptsLeft(), many = d.kind === 'pots';
  $('ch-name').textContent = d.name; $('ch-goal').textContent = d.goal.toUpperCase();
  const need = many ? d.n : 1;
  $('ch-count').textContent = `${Math.min(chal.best, need)} / ${need}`;
  $('ch-rings').innerHTML = Array.from({ length: need }, (_, i) => `<u class="${i < chal.best ? 'on' : ''}"></u>`).join('');
  if (chal.wall) { $('ch-att-n').textContent = chal.tries || 0; $('ch-att-dots').innerHTML = ''; } else { $('ch-att-n').textContent = left; $('ch-att-dots').innerHTML = dots(left, ATTEMPTS); }
  hud.layout(scene);
}
function leaveChallenge() {
  document.body.classList.remove('challenge'); $('results-screen').classList.remove('chal-mode', 'chal-lost');
  game.challenge = null; chal = null;
}
game.events.onReplayStart = (rec, info) => { try { clips.add(rec, info); } catch (e) { /* storage unavailable: the clip is simply not kept */ } };
/** A challenge shot has been judged. */
game.events.onChallengeShot = async (ev) => {
  if (!chal) return;
  if (chal.wall) {                                                 // a Challenge Wall puzzle: unlimited tries; a solve pays Style Points once and returns to the wall
    chal.tries = (chal.tries || 0) + 1; chal.best = Math.max(chal.best, ev.pots || 0); updateChalHud();
    if (ev.ok) {
      const { disc, level } = chal.wall, pts = ms.completeChallenge(disc, level);
      hud.toast('SOLVED', 'good', pts ? `+${pts} STYLE POINTS` : 'ALREADY SOLVED'); await sleep(1500);
      await flow.clubMatchToHub(); flow.mrStationOpen('challenges'); return;
    }
    hud.toast(ev.scratch ? 'SCRATCH' : 'NOT QUITE', 'foul', `TRY ${chal.tries + 1}`); await sleep(1300); if (chal) { game.retryChallenge(); updateChalHud(); } return;
  }
  const key = dayKey(); chal.best = Math.max(chal.best, ev.pots || 0);
  daily.useAttempt(key); updateChalHud();
  if (ev.ok) { hud.toast('SOLVED', 'good', chal.def.name); await sleep(1100); challengeOver(true); return; }
  const left = daily.attemptsLeft(key);
  if (left > 0) { hud.toast(ev.scratch ? 'SCRATCH' : 'NOT QUITE', 'foul', `ATTEMPT ${ATTEMPTS - left + 1} OF ${ATTEMPTS}`); await sleep(1500); if (chal) { game.retryChallenge(); updateChalHud(); } return; }
  hud.toast('OUT OF ATTEMPTS', 'foul'); await sleep(1100); challengeOver(false);
};
async function challengeOver(won) {
  if (!chal) return;
  const key = dayKey(), def = chal.def;
  const reward = won ? daily.win(key) : daily.lose(key);
  progress.addXP(reward.total);
  const pocketed = (game.lastResult && game.lastResult.pocketed) || [], pocket = pocketed.length ? pocketed[pocketed.length - 1].pocket : 4;
  const lost = !won, scr = $('results-screen');
  $('cp-kicker').textContent = 'CHALLENGE'; $('cp-title').textContent = won ? 'COMPLETE' : 'OUT OF ATTEMPTS';
  $('cp-name').textContent = won ? def.name : 'COME BACK TOMORROW';
  $('cp-xp').textContent = won ? `+${reward.base} XP` : `+${reward.total} XP FOR TRYING`; $('cp-sub').textContent = won ? `+${reward.bonus} STREAK BONUS` : '';
  $('cp-days').textContent = `${reward.streak} DAY${reward.streak === 1 ? '' : 'S'}`;
  $('cp-a').textContent = won ? "SEE TOMORROW'S" : 'TRY PRACTICE'; $('cp-b').textContent = 'MAIN MENU';
  $('cp-a').onclick = () => (won ? flow.resultsToDaily() : (on('results-screen', false), leaveChallenge(), flow.startPlay({ mode: 'practice', practice: true })));
  $('cp-b').onclick = () => flow.gameToMenu();
  scr.classList.add('chal-mode'); scr.classList.toggle('chal-lost', lost);
  hud.show(false); game.stop();
  if (world) world.setResults({ kind: 8, pocket });
  const dur = 2.7, move = cam.go('results', dur, { orbit: true });
  if (reducedNow()) await move; else await sleep(dur * 780);
  on('results-screen', true); audio.play(won ? 'win' : 'lose');
  await move;
  refreshMenuDaily();
}

// ------------------------------------------------------------------ main menu: dust under the lamp, gliding underline
const items = [...document.querySelectorAll('.menu-item')];
const firstItem = () => items.find((i) => !i.classList.contains('hidden')) || items[0];
let hotItem = firstItem();
function moveUnderline(el) {
  const u = $('menu-underline'); if (!u || !el) return;
  hotItem = el;
  u.style.width = el.offsetWidth + 'px';
  u.style.transform = `translate3d(${el.offsetLeft}px, ${el.offsetTop + el.offsetHeight - 2}px, 0)`;
  items.forEach((i) => i.classList.toggle('hot', i === el));
}
for (const el of items) { el.addEventListener('mouseenter', () => moveUnderline(el)); el.addEventListener('focus', () => moveUnderline(el)); }
document.querySelector('.menu-list').addEventListener('mouseleave', () => moveUnderline(firstItem()));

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
    const open = progress.arenaUnlocked(a.id);
    b.type = 'button'; b.className = 'dcard' + (open ? '' : ' locked'); b.dataset.id = a.id; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', flowState.twoPlayer ? a.venue : `${a.tier}, ${a.venue}`);
    const img = document.createElement('img'); img.alt = ''; const art = (arenaArt[flowState.mode] || arenaArt['8ball'] || {}).card; if (art && art[a.id]) img.src = art[a.id];
    const cap = document.createElement('span'); cap.className = 'cap';
    // against the computer a card says who you are facing; for two players it is only the map
    cap.innerHTML = flowState.twoPlayer ? `<span class="venue">${a.venue}</span>` : `<span class="tier">${a.tier}</span><span class="hair"></span><span class="venue">${a.venue}</span><span class="blurb">${a.blurb}</span>`;
    if (!open) cap.insertAdjacentHTML('afterbegin', `<span class="lockbadge">&#128274; REACH LEVEL ${ARENA_LEVELS[a.id]}</span>`);
    b.append(img, cap);
    b.addEventListener('click', () => pickArena(a.id));
    box.appendChild(b);
  }
  pickArena(flowState.arena, true);
}
function pickArena(id, silent) {
  if (!progress.arenaUnlocked(id)) { audio.play('deny'); id = progress.arenaUnlocked(flowState.arena) ? flowState.arena : 'walnut'; silent = true; }
  flowState.arena = id;
  audio.preload(ARENA_TRACK[id] || 'rookie');          // decode the track while the player is still choosing
  document.querySelectorAll('#diff-cards .dcard').forEach((c) => { const sel = c.dataset.id === id; c.classList.toggle('selected', sel); c.setAttribute('aria-checked', sel); });
  if (!silent) audio.play('tick');
}

/** Add up what the match earned, save it, and describe it for the results screen. Practice and two-player earn nothing. */
function bookMatch(info) {
  if (!game.xpMatch) return null;
  const won = info.winner === 1;
  const flawless = won && game.ledger.oppPots === 0 && game.score[1] === 0;
  const rows = game.ledger.rows();
  if (won) rows.push(game.ledger.winRow(flawless));
  const total = rows.reduce((t, r) => t + r.xp, 0);
  const before = { level: progress.level, into: progress.progress.into, of: progress.progress.of };
  const res = progress.addXP(total);
  progress.recordPots(game.ledger.balls, game.ledger.trick);
  progress.recordMatch({ won, flawless });
  return { rows, total, before, after: { level: progress.level, ...progress.progress }, unlocks: res.unlocks, flawless, won };
}
/** The match stats tiles: the person's own play (player 1). The win streak only counts matches against the computer. */
function showStats(info, earned) {
  const s = game.matchStats || {}, st = progress.stats;
  const set = (id, v) => { $(id).textContent = v; };
  set('rs-pots', s.pots || 0);
  set('rs-acc', s.shots ? Math.round((s.hits / s.shots) * 100) + '%' : '—');
  set('rs-run', s.bestRun || 0);
  set('rs-best', s.bestShot ? `${s.bestShot}-BALL` : '—');
  set('rs-powers', s.powers || 0);
  const counted = !!earned;
  set('rs-streak', counted ? st.streak : '—'); set('rs-streak-best', counted ? `BEST: ${st.bestStreak}` : '');
  $('rs-streak-best').style.visibility = counted ? '' : 'hidden';
}
/** The first win over a rival (and a passed challenge) pays out: chips fly in one after another under the score. */
/** The results panel never scrolls: if the content is taller than the screen, tighten it step by step (fit1..fit5 in the stylesheet) until it fits. */
function fitResults() {
  const scr = $('results-screen'), panel = scr.querySelector('.main-panel'); if (!panel || !scr.classList.contains('on') || scr.classList.contains('chal-mode')) return;
  scr.classList.add('fit-measure');
  for (let k = 0; k <= 5; k++) {
    for (let j = 1; j <= 5; j++) panel.classList.toggle('fit' + j, j <= k);
    if (panel.scrollHeight <= panel.clientHeight + 1) break;
  }
  scr.classList.remove('fit-measure');
}
addEventListener('resize', () => { if ($('results-screen').classList.contains('on')) fitResults(); });
function showRewards(list, challenge = null) {
  const box = $('res-rewards'), panel = document.querySelector('#results-screen .main-panel');
  const any = (list && list.length) || challenge;
  box.classList.toggle('hidden', !any); panel.classList.toggle('has-rewards', !!any);
  if (!any) { box.innerHTML = ''; return; }
  const chip = (r, i) => {
    const d = `style="--d:${(0.5 + i * 0.28).toFixed(2)}s"`;
    if (r.kind === 'cue') return `<div class="rw-chip" ${d}><div class="rw-ic" style="background-image:url(${cueThumb(r.id)})"></div><div>${cueById(r.id).name.toUpperCase()}<small>NEW CUE</small></div></div>`;
    if (LOOKS[r.kind]) { const o = lookOption(r.kind, r.id); return `<div class="rw-chip" ${d}><div class="rw-ic" style="background:linear-gradient(135deg,${o.swatch[0]},${o.swatch[1]})"></div><div>${o.name.toUpperCase()}<small>${LOOKS[r.kind].label}</small></div></div>`; }
    if (r.kind === 'title') return `<div class="rw-chip" ${d}><div class="rw-ic round">&#9733;</div><div>${rewardLabel(r).replace('Title: ', '').toUpperCase()}<small>NEW TITLE</small></div></div>`;
    return `<div class="rw-chip" ${d}><div class="rw-ic round">&#9830;</div><div>${rewardLabel(r).replace('Trophy: ', '').toUpperCase()}<small>TROPHY CASE</small></div></div>`;
  };
  const ch = challenge ? `<div class="rw-challenge ${challenge.passed ? 'ok' : 'no'}">${challenge.passed ? '&#10003;' : '&#10007;'} CHALLENGE · ${challenge.name.toUpperCase()} · ${challenge.passed ? 'COMPLETE' : challenge.text.toUpperCase()}</div>` : '';
  box.innerHTML = `<div class="rw-head"><i></i>${list && list.length ? 'REWARDS UNLOCKED' : 'CHALLENGE'}<i></i></div>${ch}${list && list.length ? `<div class="rw-list">${list.map(chip).join('')}</div>` : ''}`;
}
function showXP(e) {
  const box = $('res-xp'), none = $('res-noxp');
  if (!e) {
    box.classList.add('hidden'); none.classList.remove('hidden');
    none.textContent = game.mode === 'practice' ? 'PRACTICE EARNS NO XP' : 'TWO-PLAYER MATCHES EARN NO XP';
    return;
  }
  none.classList.add('hidden'); box.classList.remove('hidden');
  $('xp-rows').innerHTML = e.rows.length ? e.rows.map((r) => `<div class="xp-row"><span>${r.label.toUpperCase()}${r.count > 1 && r.key !== 'ball' ? '' : ''}${r.key === 'ball' || r.count > 1 ? ' ×' + r.count : ''}</span><b>+${r.xp} XP</b></div>`).join('') : '<div class="xp-row"><span>NO XP THIS MATCH</span><b>0</b></div>';
  $('xp-total').textContent = `+${e.total} XP`;
  $('xp-lvl').textContent = e.after.level;
  const fill = $('xp-fill'); fill.style.transition = 'none'; fill.style.width = Math.round((e.before.into / e.before.of) * 100) + '%';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    fill.style.transition = ''; fill.style.width = (e.after.level > e.before.level || progress.atMax) ? '100%' : Math.round((e.after.into / e.after.of) * 100) + '%';
    if (e.after.level > e.before.level) setTimeout(() => { fill.style.transition = 'none'; fill.style.width = '0%'; requestAnimationFrame(() => { fill.style.transition = ''; fill.style.width = Math.round((e.after.into / e.after.of) * 100) + '%'; }); }, 950);
  }));
  $('xp-text').textContent = progress.atMax ? 'MAX LEVEL · CHAMPION' : `LEVEL ${e.after.level}  ·  ${e.after.into.toLocaleString()} / ${e.after.of.toLocaleString()} XP`;
  const up = $('xp-unlocks'); up.innerHTML = '';
  if (e.flawless) up.insertAdjacentHTML('beforeend', '<div class="up">PERFECT CLEAR · FLAWLESS VICTORY</div>');
  if (e.after.level > e.before.level) up.insertAdjacentHTML('beforeend', `<div class="up">LEVEL UP · ${e.after.level}</div>`);
  for (const u of e.unlocks) up.insertAdjacentHTML('beforeend', `<div class="up">NEW: ${unlockName(u).toUpperCase()}</div>`);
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

  // ---- settings: the same board and the same camera move as Play
  async menuToSettings() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    settingsMode = 'board'; $('settings-screen').classList.remove('floating'); syncSettings();
    on('menu-screen', false);
    await cam.go('select', 0.8);                    // Play's own path, timing and framing: the controls fade in on the wood as the camera settles
    positionBoardUI(); on('settings-screen', true);
    this.busy = false;
    setTimeout(() => { const t = document.querySelector('.s-tab.on'); if (t && $('settings-screen').classList.contains('on')) t.focus({ preventScroll: true }); }, 380);
  },
  async settingsToMenu() {
    if (this.busy) return; this.busy = true;
    audio.play('back'); on('settings-screen', false);
    await cam.go('menu', 0.9);                      // Back and Done both reverse the move to the exact main-menu framing
    on('menu-screen', true);
    this.busy = false;
  },
  /** From a paused match: the same board as a panel over the table. The rack is untouched; closing returns to the pause menu. */
  pauseToSettings() {
    audio.play('tick'); on('pause-screen', false);
    settingsMode = 'floating'; $('settings-screen').classList.add('floating'); syncSettings();
    positionBoardUI(); on('settings-screen', true);
    setTimeout(() => { const t = document.querySelector('.s-tab.on'); if (t) t.focus({ preventScroll: true }); }, 60);
  },
  settingsToPause() {
    audio.play('back'); on('settings-screen', false); on('pause-screen', true);
    setTimeout(() => { if (!$('settings-screen').classList.contains('on')) $('settings-screen').classList.remove('floating'); }, 420);
  },

  // ---- game select -> power rules (walnut wall) -> choose difficulty / arena (the night windows)
  /** Start Match on the game board. Against the computer the camera goes to the Power Rules screen first; Two Players has no powers, so it goes straight to the maps. */
  async selectToDiff() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    flowState.mode = settings.get('mode') === '9ball' ? '9ball' : '8ball';
    on('select-screen', false);
    refreshPowerCards(); setPowerChoice(flowState.powersOn);
    await cam.go('picker', 1.0);                       // the camera leaves the sign board for the walnut wall
    on('powers-screen', true);
    this.busy = false;
  },
  async powersBack() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('powers-screen', false);
    await cam.go('select', 1.0);
    positionBoardUI(); on('select-screen', true);
    this.busy = false;
  },
  /** Power Rules -> the map and opponent picker. */
  async powersNext() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    settings.set('powersOn', flowState.powersOn);
    on('powers-screen', false);
    await this._toMapPicker();
  },
  /** Fly to the night windows and show the opponent / arena cards there. */
  async _toMapPicker() {
    $('diff-title').textContent = flowState.twoPlayer ? 'CHOOSE ARENA' : 'CHOOSE DIFFICULTY';
    $('diff-screen').classList.toggle('arena-only', flowState.twoPlayer);
    $('diff-screen').classList.remove('zooming');
    if (!flowState.twoPlayer) flowState.arena = ARENAS.find((a) => a.difficulty === settings.get('difficulty'))?.id || 'walnut';
    if (!progress.arenaUnlocked(flowState.arena)) flowState.arena = 'walnut';
    buildArenaCards();
    await cam.go('window', 1.1);
    on('diff-screen', true);
    this.busy = false;
  },
  async diffBack() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('diff-screen', false);
    await cam.go('picker', 1.0); on('powers-screen', true);                 // back to the Power Rules wall (two players too)
    this.busy = false;
  },

  /** Choose difficulty -> arena entrance (low angle) -> overhead; or Practice straight from the menu. */
  async startPlay({ mode, practice = false }) {
    if (this.busy) return; this.busy = true;
    campRun = null; mrRun = null;
    audio.unlock(); audio.play('tick');
    const arena = practice ? arenaById('walnut') : arenaById(flowState.arena);
    const two = !practice && flowState.twoPlayer;
    settings.set('mode', mode);
    if (!practice && !two) settings.set('difficulty', arena.difficulty);
    const p1 = settings.get('name1') || 'PLAYER 1';
    game.names = practice ? [p1, 'OPPONENT'] : two ? [p1, settings.get('name2') || 'PLAYER 2'] : [p1, randomOpponent([p1])]; hud.faces = { p1: null, p2: null };
    venueUI(arena);
    audio.setTrack(ARENA_TRACK[arena.id] || 'rookie');   // this arena's track crossfades in as the camera moves into the match
    if (practice) {
      on('menu-screen', false); on('select-screen', false);
      setRoom(arena.id);
      game.startMatch({ mode, difficulty: settings.get('difficulty'), raceTo: 99, hold: true, twoPlayer: false, powers: matchPowers({ practice: true }) });
      applyPlayModes();
      await cam.go('gameplay', 1.1);               // lands exactly on the overhead camera: no jump
    } else {
      game.startMatch({ mode, difficulty: arena.difficulty, raceTo: settings.get('raceTo'), hold: true, twoPlayer: two, seed: true, powers: matchPowers({ two, difficulty: arena.difficulty }), xp: !two });
      applyPlayModes();
      await expandCard(arena.id);                   // the card grows to fill the screen
      const mine = game.names[0].toUpperCase(), theirs = game.names[1].toUpperCase();
      const lookL = lookFor(mine), idL = ballFor(game.names[0]);
      const vs = versusIntro({ left: { name: mine, role: two ? 'PLAYER 1' : 'YOU', ball: 'eight', ballId: idL, look: lookL }, right: { name: theirs, role: two ? 'PLAYER 2' : 'OPPONENT', ball: 'nine', ballId: ballFor(game.names[1], idL), look: lookFor(theirs, lookL) },
        foot: { big: `RACE TO ${settings.get('raceTo')}`, small: `${arena.venue} · ${mode === '9ball' ? '9-BALL' : '8-BALL'}` }, fast: reducedNow(), onImpact: () => { audio.play('place'); if (scene.shake) scene.shake(8, 0.4); } });
      await vs.ready;                               // the versus screen covers the card, so the match can be set up behind it
      setRoom(arena.id);
      cam.cut('entrance');                          // exactly the shot the card showed, now live
      await nextFrames(4);
      fadeOutZoom(); on('diff-screen', false);
      await vs.out();
      await sleep(reducedNow() ? 400 : 800);        // hold the low-angle entrance still for a beat
      await cam.go('gameplay', 1.5);                // orbit up over the table into the overhead
    }
    hud.show(true); hud.layout(scene);
    game.release();
    this.busy = false;
  },

  async openPause() {
    if (!game.running || game.paused || (currentView !== 'gameplay' && currentView !== 'aim3d')) return;
    game.paused = true; on('pause-screen', true); unlock3d();
  },
  closePause() { game.paused = false; on('pause-screen', false); },

  /** Back to the main menu from a match, pause or the results: one continuous camera glide into the menu framing, with the menu appearing as it settles (no fade to black). */
  async gameToMenu() {
    if (world && world._clubMatch) return this.clubMatchToHub();
    if (this.busy) return; this.busy = true;
    campRun = null; mrRun = null; refreshMenuCampaign();
    on('pause-screen', false); on('results-screen', false); on('settings-screen', false);
    leaveChallenge(); unlock3d();
    game.stop(); game.paused = false; hud.show(false);
    audio.setTrack('menu');                           // back to the menu track
    const fromPlay = currentView === 'gameplay' || currentView === 'aim3d', swap = () => { setRoom('walnut'); document.body.dataset.arena = 'walnut'; };
    if (!fromPlay || reducedNow()) swap();
    flowState.twoPlayer = false;
    const menu = $('menu-screen');
    // from the overhead the camera retraces the move into a match: it lifts off the table and swings down into the menu framing
    const dur = fromPlay ? 2.5 : 2.6, move = cam.go('menu', dur, { orbit: fromPlay });
    if (fromPlay && !reducedNow()) { await sleep(dur * 560); swap(); await sleep(dur * 200); }     // the old room is replaced while the camera is still high above it
    else await sleep(1000);
    menu.classList.toggle('intro', !reducedNow()); on('menu-screen', true); moveUnderline(firstItem());
    await move;
    currentView = 'menu'; menu.classList.remove('intro');
    this.busy = false;
  },

  async matchOver(info) {
    discardSave();                                         // a finished match is not resumable
    const winnerName = game.names[info.winner - 1];
    // the last ball drops, then the crowd (World Championship Arena only) gets to its feet before the camera leaves the table
    const crowd = !!(world && world.hasCrowd) && settings.get('calmCrowd') !== true;
    if (crowd) scene.cheer(1, 2.8);
    await sleep(crowd ? 2900 : 900);
    hud.show(false); game.stop();
    $('res-title').textContent = `${winnerName} WINS`;
    const [a, b] = info.winner === 1 ? [info.score[0], info.score[1]] : [info.score[1], info.score[0]];
    $('res-score').textContent = `${a} – ${b}`;
    $('res-ball-num').textContent = info.mode === '9ball' ? '9' : '8';
    $('res-ball-disc').setAttribute('fill', '#f4efe2');
    let challengeInfo = null;
    if (campRun) {
      campRun.won = info.winner === 1; campRun.rewards = []; campRun.cleared = false; campRun.first = false; const m = campRun.mode, i = campRun.i;
      if (campRun.won) {
        if (m === 'challenge') {                                // the challenge pays only when its objective is met
          const c = CHALLENGES[i], got = progress.grantChallenge(i, game.matchStats || {}, info.score);
          if (got.passed) { campRun.first = campaign.win(i, 'challenge').first; campRun.rewards = got.rewards; }
          challengeInfo = { name: c.name, text: c.text, passed: got.passed };
        } else {
          const r = campaign.win(i, m); campRun.first = r.first; campRun.cleared = r.cleared;
          campRun.rewards = progress.grantMode(i, m, { cleared: r.cleared });
          campRun.finale = r.cleared && i === CHAPTERS.length - 1 && !campaign.epilogueSeen;
        }
      }
    }
    if (mrRun) {                                                              // a Midnight Rail match: clears, rewards and Style Points
      const won = info.winner === 1, r = RIVALS[mrRun.i]; let note = '';
      if (won && !mrRun.casual) {
        const m = mrRun.mode, obj = m !== 'challenge' || { rico: (mrRun.banks || 0) >= 2, selene: mrRun.kinds.has('spin'), duke: mrRun.kinds.has('combo'), ivy: mrRun.kinds.has('kick'), vincent: mrRun.kinds.size >= 2 }[r.id];
        if (obj) { const w = ms.win(mrRun.i, m); if (w.reward) note = ' · NEW: ' + w.reward; if (w.cleared) note += ' · CHAPTER CLEARED'; } else note = ' · OBJECTIVE NOT MET';
      }
      ms.noteMatch({ rival: r.id, race: info.score[0] + info.score[1] > 0 ? Math.max(...info.score) : 0, rackDropped: info.score[1] > 0 || !won, fouls: mrRun.fouls, powers: mrRun.powers });
      $('res-score').textContent += ` · +${mrRun.sp} SP${note}`;
      $('rematch-button').textContent = 'REMATCH'; mrRun = null;
    }
    if (campRun) { $('rematch-button').textContent = campRun.won ? 'CONTINUE' : 'TRY AGAIN'; } else if (!document.getElementById('rematch-button').textContent) $('rematch-button').textContent = 'REMATCH';
    const earned = bookMatch(info);
    if (world) world.setResults({ kind: info.mode === '9ball' ? 9 : 8, pocket: info.pocket });
    const dur = 2.7, move = cam.go('results', dur, { orbit: true });      // the overhead lifts off the table and swings down to the winning ball
    if (reducedNow()) await move;
    else await sleep(dur * 780);                                          // the results panel rises as the camera settles
    showStats(info, earned); showXP(earned); showRewards(campRun ? campRun.rewards : [], challengeInfo); on('results-screen', true); fitText($('res-title'), { minScale: 0.72, maxLines: 2 }); fitResults();       // a long winner's name still shows in full
    audio.play(game.twoPlayer || info.winner === 1 ? 'win' : 'lose');
    await move;
    if (earned && (earned.after.level > earned.before.level || earned.unlocks.some((u) => u.kind === 'cue'))) { await sleep(900); audio.play('celebrate'); }
  },

  // ---- Daily Challenge: a board on the south wall; the camera glides over from the menu and back
  async menuToDaily() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    renderDaily(); on('menu-screen', false);
    const dur = 2.6, move = cam.go('daily', dur, { via: DAILY_VIA });            // down the room, round the near end of the main table, to the back table
    await sleep(reducedNow() ? 0 : dur * 720);
    positionBoardUI(); on('daily-screen', true);
    await settleBoards(move);
    this.busy = false;
  },
  async dailyToMenu() {
    if (this.busy) return; this.busy = true;
    audio.play('back'); on('daily-screen', false);
    const dur = 2.4, move = cam.go('menu', dur, { via: DAILY_VIA });
    await sleep(reducedNow() ? 0 : dur * 620); on('menu-screen', true); moveUnderline(firstItem());
    await move; currentView = 'menu';
    this.busy = false;
  },
  async startDaily() {
    if (this.busy) return;
    if (daily.attemptsLeft() === 0) return;
    this.busy = true; audio.unlock(); audio.play('tick');
    on('daily-screen', false);
    const def = challengeFor();
    flowState.twoPlayer = false; flowState.arena = 'walnut';
    setRoom('walnut'); venueUI(arenaById('walnut'));
    audio.setTrack(ARENA_TRACK.walnut);
    game.names = [settings.get('name1') || 'PLAYER 1', 'OPPONENT']; hud.faces = { p1: null, p2: null };
    game.startMatch({ mode: 'practice', difficulty: 'easy', raceTo: 99, hold: true, twoPlayer: false, powers: [[], []], challenge: def });
    applyPlayModes();
    chal = { def, best: 0 }; document.body.classList.add('challenge'); updateChalHud();
    await cam.go('gameplay', 2.5);                 // ONE unbroken move: from the back table, across the room and up into the overhead of the main table
    hud.show(true); hud.layout(scene); game.release();
    this.busy = false;
  },
  async resultsToDaily() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('results-screen', false); leaveChallenge(); game.stop();
    renderDaily();
    const move = cam.go('daily', 2.6);
    await sleep(reducedNow() ? 0 : 1800); positionBoardUI(); on('daily-screen', true);
    await settleBoards(move);
    this.busy = false;
  },

  /** The 3D aim view: the camera drops from the overhead to behind the cue ball, looking down the aim line (button or V). */
  async toggleAim3D() {
    if (this.aim3dBusy || !game.running) return;
    const turnOn = !game.view3d;
    if (turnOn && !(game.canAct && currentView === 'gameplay')) { audio.play('deny'); return; }
    if (!turnOn && currentView !== 'aim3d') { game.view3d = false; return; }
    this.aim3dBusy = true; audio.play('tick');
    game.view3d = turnOn; if (turnOn) { game.cancelCharge(); if (world) world.resetAim3D(); lock3d(); hud.english3d(true, game); } else { unlock3d(); hud.english3d(false, game); }       // the mouse is locked while aiming in 3D, so it can keep turning without leaving the screen
    hud.coach(game);
    try { await cam.go(turnOn ? 'aim3d' : 'gameplay', turnOn ? 1.15 : 1.0, turnOn ? { orbit: true } : {}); } finally { this.aim3dBusy = false; }
    hud.layout(scene);
  },
  async leaveAim3D() { if (currentView === 'aim3d' && !this.aim3dBusy) { game.view3d = true; await this.toggleAim3D(); } },

  /** MAIN MENU -> CONTINUE: back to the saved match, at the start of the saved turn. */
  async continueMatch() {
    if (this.busy) return;
    const d = readSave(); if (!d) { saved = null; refreshContinue(); return; }
    this.busy = true; audio.unlock(); audio.play('tick');
    flowState.twoPlayer = !!d.twoPlayer; flowState.arena = d.arena || 'walnut'; flowState.powersOn = !!d.powersOn; flowState.mode = d.mode;
    const arena = arenaById(flowState.arena);
    if (d.campaign && CHAPTERS[d.campaign.i]) { campRun = { i: d.campaign.i, mode: MODES.includes(d.campaign.mode) ? d.campaign.mode : d.campaign.hard ? 'eightHard' : 'eight', won: false }; }       // back into the chapter it was saved in
    on('menu-screen', false);
    $('fade').classList.add('on'); await sleep(reducedNow() ? 200 : 350);
    setRoom(arena.id);
    venueUI(arena); audio.setTrack(ARENA_TRACK[arena.id] || 'rookie');
    hud.faces = { p1: null, p2: campRun ? PORTRAITS[campRun.i] : null }; if (campRun) d.names = [d.names[0], CHAPTERS[campRun.i].rival.toUpperCase()];       // a saved campaign match shows the rival's portrait and full name
    try { game.restoreMatch(d); } catch (e) { console.error(e); discardSave(); $('fade').classList.remove('on'); on('menu-screen', true); this.busy = false; return; }
    applyPlayModes();
    cam.cut('entrance'); await nextFrames(4);
    $('fade').classList.remove('on'); await sleep(reducedNow() ? 0 : 800);
    await cam.go('gameplay', 1.6);                         // the same orbit up over the table as a new match
    hud.show(true); hud.layout(scene); game.release();
    this.busy = false;
  },

  async rematch() {
    if (world && world._clubMatch && mrLast) return this.startMidnightMatch(mrLast.i, mrLast.mode, mrLast.opts);
    if (campRun) return campRun.won ? this.resultsToCampaign() : this.retryChapter();       // in the campaign the left-hand button is CONTINUE (to the wall) or TRY AGAIN
    if (this.busy) return; this.busy = true;
    audio.play('tick'); on('results-screen', false);
    $('fade').classList.add('on'); await sleep(300);
    game.startMatch({ mode: game.mode, difficulty: game.difficulty, raceTo: game.raceTo, hold: true, powers: matchPowers({ practice: game.mode === 'practice', two: game.twoPlayer, difficulty: game.difficulty }), xp: !game.twoPlayer && game.mode !== 'practice' });
    applyPlayModes();
    $('fade').classList.remove('on');
    await cam.go('gameplay', 1.1);               // back to the overhead view while the new rack is set
    hud.show(true); hud.layout(scene); game.release();
    this.busy = false;
  },

  // ---- career
  async openCareer() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    on('menu-screen', false);
    renderCareer();
    const dur = 2.0, move = cam.go('career', dur, { via: CAREER_VIA });             // the camera turns round, away from the table, to the wall behind it
    await sleep(reducedNow() ? 0 : dur * 700);
    positionBoardUI(); on('career-screen', true);
    await settleBoards(move);
    this.busy = false;
  },
  async closeCareer() {
    if (this.busy) return; this.busy = true;
    audio.play('back'); on('career-screen', false);
    const dur = 1.8, move = cam.go('menu', dur, { via: CAREER_VIA });
    await sleep(reducedNow() ? 0 : dur * 600); on('menu-screen', true); moveUnderline(firstItem());
    await move; currentView = 'menu';
    this.busy = false;
  },


  // ---- campaign: the south wall. The camera turns away from the table and glides there; each chapter is a frame on the wall.
  async menuToCampaign() {
    if (this.busy) return; this.busy = true;
    audio.unlock(); audio.play('tick');
    buildCampHits(); campMode = 'overview'; campSel = -1;
    if (world) world.campaign.setStates(campStates(), campaign.current, campBadges());
    on('menu-screen', false);
    const dur = 3.1, move = cam.go('campaign', dur, { via: CAMPAIGN_ENTER_VIA });
    await sleep(reducedNow() ? 0 : dur * 520);
    if (world) world.campaign.reveal({ delay: 0 });                       // the lights come up along the wall while the camera is still arriving
    await move;
    on('campaign-screen', true); if (!campHitsRaf) campHitsRaf = requestAnimationFrame(placeCampHits);
    await showCampCard('overview');
    this.busy = false;
  },
  /** BACK, from the wall or from a chapter's shelf, always returns to the main menu. */
  async campaignToMenu() {
    if (this.busy) return; this.busy = true;
    audio.play('back'); hideCampPanels(); on('campaign-screen', false);
    if (world) world.campaign.dim();
    const dur = campMode === 'focus' ? 2.9 : 2.6, move = cam.go('menu', dur, { via: campMode === 'focus' ? wallVia('menu') : CAMPAIGN_ENTER_VIA });
    await sleep(reducedNow() ? 0 : dur * 600); on('menu-screen', true); moveUnderline(firstItem()); refreshMenuCampaign();
    await move; currentView = 'menu'; campMode = 'overview'; campSel = -1;
    this.busy = false;
  },
  async focusChapter(i) {
    if (this.busy || i < 0 || i >= CHAPTERS.length || !$('campaign-screen').classList.contains('on')) return; this.busy = true;
    audio.play('tick'); hideCampPanels();
    campMode = 'focus'; campSel = i; campPick = defaultPick(i);
    const name = 'campaign' + (i + 1);
    if (world) world.campaign.focus(i);
    await cam.go(name, 1.7, world ? { via: wallVia(name) } : {});
    await showCampCard('focus', i);
    this.busy = false;
  },
  /** Pick a match on the chapter's shelf. */
  pickMode(mode) {
    if (campMode !== 'focus' || campSel < 0) return;
    if (!campaign.available(campSel, mode)) { audio.play('deny'); shakeShelfItem(mode); return; }
    if (campPick !== mode) audio.play('tick'); campPick = mode; paintShelf();
  },
  async campaignOverview() {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); hideCampPanels(); campMode = 'overview'; campSel = -1;
    await cam.go('campaign', 1.7, world ? { via: wallVia('campaign') } : {});
    await showCampCard('overview');
    this.busy = false;
  },
  /** PLAY: the camera pushes in on the rival's frame, the screen dips through black, and the match opens on the venue's low entrance shot. */
  async beginChapter(i, mode = campPick) {
    if (this.busy || !campaign.available(i, mode)) return; this.busy = true;
    const ch = chap(i, mode);
    audio.unlock(); audio.play('tick');
    if (!campaign.has(i, mode)) campaign.attempt(i);
    campRun = { i, mode, won: false };
    hideCampPanels(); on('campaign-screen', false); cancelAnimationFrame(campHitsRaf); campHitsRaf = 0;
    const push = cam.go('campaignIn' + (i + 1), 1.2);
    await sleep(reducedNow() ? 0 : 820); $('fade').classList.add('on'); await push; await sleep(340);
    await playStory(i, ch, mode);                            // the rival's short typed intro on black, then the versus opening, then up onto the entrance shot
    if (world) world.campaign.dim();
    const arena = arenaById(ch.arena), p1 = settings.get('name1') || 'PLAYER 1';
    const lookL = lookFor(p1), vs = versusIntro({ left: { name: p1.toUpperCase(), role: 'YOU', ball: 'eight', ballId: ballFor(p1), look: lookL }, right: { name: ch.rival.toUpperCase(), role: `CHAPTER ${i + 1} · ${ch.title.toUpperCase()}`, img: PORTRAITS[i], look: lookFor(ch.rival, lookL) },
      foot: { big: `FIRST TO ${ch.raceTo}`, small: `${ch.venue.toUpperCase()} · ${MODE_LABEL[mode] || ''}` }, fast: reducedNow(), onImpact: () => { audio.play('place'); if (scene.shake) scene.shake(8, 0.4); } });
    $('fade').classList.remove('on');                        // the versus screen is opaque, so the black can lift
    await vs.ready;
    game.names = [p1, ch.rival.toUpperCase()]; hud.faces = { p1: null, p2: PORTRAITS[i] }; flowState.twoPlayer = false; settings.set('mode', gameMode(mode)); settings.set('difficulty', ch.difficulty);
    venueUI(arena); audio.setTrack(ARENA_TRACK[arena.id] || 'rookie');
    game.startMatch({ mode: gameMode(mode), difficulty: ch.difficulty, raceTo: ch.raceTo, hold: true, twoPlayer: false, seed: true, powers: campaignPowers(ch), xp: true });
    applyPlayModes();
    setRoom(arena.id);
    cam.cut('entrance'); await nextFrames(4);
    await vs.out();                                                        // the two halves part onto the entrance shot
    await sleep(reducedNow() ? 400 : 800);
    await cam.go('gameplay', 1.5);
    hud.show(true); hud.layout(scene); game.release();
    this.busy = false;
  },
  async retryChapter() {
    if (this.busy) return; this.busy = true;
    const ch = chap(campRun.i, campRun.mode), mode = campRun.mode; audio.play('tick'); on('results-screen', false);
    campaign.attempt(campRun.i); campRun.won = false;
    $('fade').classList.add('on'); await sleep(320);
    game.names = [settings.get('name1') || 'PLAYER 1', ch.rival.toUpperCase()]; hud.faces = { p1: null, p2: PORTRAITS[campRun.i] };
    game.startMatch({ mode: gameMode(mode), difficulty: ch.difficulty, raceTo: ch.raceTo, hold: true, twoPlayer: false, seed: true, powers: campaignPowers(ch), xp: true });
    applyPlayModes(); $('fade').classList.remove('on');
    await cam.go('gameplay', 1.1);
    hud.show(true); hud.layout(scene); game.release();
    this.busy = false;
  },
  /** After a campaign match: back through black to the wall. A first clear stamps the chapter's seal and slides on to the next frame; a new badge pops into the plaque; otherwise the camera settles on the chapter's shelf. */
  async resultsToCampaign() {
    if (this.busy) return; this.busy = true;
    const i = campRun.i, mode = campRun.mode, cleared = !!campRun.cleared, gotBadge = !!campRun.first, finale = !!campRun.finale;
    audio.play('tick'); on('results-screen', false);
    $('fade').classList.add('on'); await sleep(440);
    game.stop(); game.paused = false; hud.show(false); audio.setTrack('menu'); flowState.twoPlayer = false;
    if (world) { setRoom('walnut'); document.body.dataset.arena = 'walnut'; }
    const pre = campStates(); if (cleared) pre[i] = 'current';                    // the wall as it was before the win: this chapter lit and uncovered, not yet sealed
    const preBadges = campBadges(); if (gotBadge) preBadges[i][MODES.indexOf(mode)] = false;
    buildCampHits(); campMode = 'focus'; campSel = i; campPick = mode; campRun = null;
    if (world) { world.campaign.setStates(pre, i, preBadges); world.campaign.settle(); }
    cam.cut('campaignIn' + (i + 1)); await nextFrames(3);
    $('fade').classList.remove('on');
    const move = cam.go('campaign' + (i + 1), 1.9);
    await sleep(reducedNow() ? 0 : 900);
    if (cleared && world) { world.campaign.stamp(i, () => { audio.play('place'); if (scene.shake) scene.shake(7, 0.45); }); await sleep(2300); }
    if (gotBadge && world) { world.campaign.award(i, mode, () => audio.play('place')); await sleep(cleared ? 900 : 1500); }
    await move;
    audio.playVoice('w' + i);                                // the rival's parting line, as the wall settles
    if (cleared && i < CHAPTERS.length - 1) {
      if (world) world.campaign.advance(i + 1);
      await sleep(1000); campSel = i + 1; campPick = defaultPick(i + 1); if (world) world.campaign.focus(i + 1);
      const name = 'campaign' + (i + 2); await cam.go(name, 2.0, world ? { via: wallVia(name) } : {});
    } else if (cleared) {
      campMode = 'overview'; campSel = -1; await cam.go('campaign', 2.6, world ? { via: wallVia('campaign') } : {});
      if (finale) { await sleep(reducedNow() ? 0 : 600); $('fade').classList.add('on'); await sleep(reducedNow() ? 0 : 420); await playEpilogue(); campaign.markEpilogue(); $('fade').classList.remove('on'); await sleep(reducedNow() ? 0 : 500); }
    }
    on('campaign-screen', true); if (!campHitsRaf) campHitsRaf = requestAnimationFrame(placeCampHits);
    await showCampCard(campMode, campSel);
    this.busy = false;
  },

  // ---- The Midnight Rail: the club under the hall, reached by ONE continuous camera move (rug slides off, hatch opens, down the stairs); no fade, no cut
  async openMidnightRail() {
    if (this.busy || !world || !(hostedPlaytest || mrState.isUnlocked(campaign))) return; this.busy = true;
    audio.unlock(); audio.play('tick'); on('menu-screen', false);
    world.ensureMidnightRail(MR_PORTRAITS);
    syncAvatar();
    const first = !mrState.revealSeen, dur = reducedNow() ? 3.2 : first ? 8.5 : 4.6, r = routeIn();
    world.animateHatch(1, Math.min(2.6, dur * 0.3));                     // the carpet slides aside and the hatch opens while the camera is on its way
    currentView = 'mrHub';
    await world.goTo('mrHub', { duration: dur, via: r.pos, viaTarget: r.target });
    mrState.markRevealSeen(); on('mr-screen', true);
    this.busy = false;
  },
  /** Go to a station: one continuous camera move inside the club, then its panel. */
  async mrStationOpen(st) {
    if (this.busy || !world) return; this.busy = true;
    audio.play('tick'); mrStation = st; $('mr-panel').classList.add('hidden');
    $('mr-hub-btn').classList.remove('hidden');
    const v = MR_VIEW[st]; if (v && currentView !== v) { currentView = v; await world.goTo(v, { duration: reducedNow() ? 1.2 : 2.2 }); }
    paintMrPanel(); this.busy = false;
  },
  async mrStationBack() {
    if (this.busy || !world) return; this.busy = true;
    $('mr-panel').classList.add('hidden'); mrStation = null; $('mr-hub-btn').classList.add('hidden');
    if (currentView !== 'mrHub') { currentView = 'mrHub'; await world.goTo('mrHub', { duration: reducedNow() ? 1.2 : 2.0 }); }
    this.busy = false;
  },
  /** Play a Midnight Rail match: the camera climbs out of the club and across the hall to the table (one continuous move), then the normal match. */
  async startMidnightMatch(i, mode, { casual = false, game9 = false } = {}) {
    if (this.busy || !world) return; this.busy = true;
    const r = RIVALS[i], nine = casual ? game9 : (mode === 'nine' || mode === 'nineHard'), p1 = settings.get('name1') || 'PLAYER 1', inClubNow = !!world._clubMatch;
    audio.unlock(); audio.play('tick'); $('mr-panel').classList.add('hidden'); on('mr-screen', false); on('results-screen', false);
    mrLast = { i, mode, opts: { casual, game9 } };
    mrRun = { i, mode, casual, won: false, fouls: 0, powers: 0, kinds: new Set(), id: Math.random().toString(36).slice(2, 8), sp: 0 };
    game.names = [p1, r.name.toUpperCase()]; hud.faces = { p1: null, p2: MR_PORTRAITS[r.id] }; flowState.twoPlayer = false;
    const gm = nine ? '9ball' : '8ball', race = casual ? r.race : raceFor(r, mode);
    settings.set('mode', gm); flowState.mode = gm; if (!inClubNow) { setRoom('walnut'); venueUI(arenaById('walnut')); } audio.setTrack('rookie');
    game.startMatch({ mode: gm, difficulty: r.difficulty, raceTo: race, hold: true, twoPlayer: false, seed: false, powers: matchPowers({ two: false, difficulty: 'easy' }).map((x, k) => (k ? [] : x)), xp: false, aiStyle: r.bias });
    applyPlayModes(); $('venue-name').textContent = 'The Midnight Rail'; $('venue-tier').textContent = 'MIDNIGHT'; $('venue-caption').classList.toggle('long', true);
    // the match is played on the club's own Grand Table: the camera steps up to it, then the hall is carried so the table lands on the match table (the picture does not change)
    if (!inClubNow) {
      currentView = 'mrTable'; await world.goTo('mrTable', { duration: reducedNow() ? 1.2 : 2.4 });
      world.balls.setFade(0); world.setClubMatch(true);
    }
    currentView = 'entrance';
    const fade = (async () => { for (let k = 0; k <= 12; k++) { world.balls.setFade(k / 12); await sleep(60); } })();
    await world.goTo('entrance', { duration: reducedNow() ? 1.2 : 2.6 }); await fade;
    await sleep(reducedNow() ? 0 : 300); await cam.go('gameplay', 1.5);
    hud.show(true); hud.layout(scene); game.release(); this.busy = false;
  },
  /** A Challenge Wall puzzle, played on the club's own table: the same step-up to the table as a match, then one shot at a time. */
  async startWallPuzzle(disc, level) {
    if (this.busy || !world) return;
    const def = WALL_PUZZLES.find((p) => p.disc === disc && p.level === level); if (!def || !ms.challengeOpen(disc, level)) return;
    this.busy = true; audio.unlock(); audio.play('tick'); $('mr-panel').classList.add('hidden'); on('mr-screen', false);
    mrRun = null; flowState.twoPlayer = false; game.names = [settings.get('name1') || 'PLAYER 1', 'OPPONENT']; hud.faces = { p1: null, p2: null };
    const inClubNow = !!world._clubMatch; if (!inClubNow) { setRoom('walnut'); venueUI(arenaById('walnut')); } audio.setTrack('rookie');
    game.startMatch({ mode: 'practice', difficulty: 'easy', raceTo: 99, hold: true, twoPlayer: false, powers: [[], []], challenge: def });
    applyPlayModes(); $('venue-name').textContent = 'The Challenge Wall'; $('venue-tier').textContent = 'MIDNIGHT';
    chal = { def, best: 0, wall: { disc, level }, tries: 0 }; document.body.classList.add('challenge'); updateChalHud();
    if (!inClubNow) { currentView = 'mrTable'; await world.goTo('mrTable', { duration: reducedNow() ? 1.2 : 2.4 }); world.balls.setFade(0); world.setClubMatch(true); }
    currentView = 'entrance';
    const fade = (async () => { for (let k = 0; k <= 12; k++) { world.balls.setFade(k / 12); await sleep(60); } })();
    await world.goTo('entrance', { duration: reducedNow() ? 1.2 : 2.6 }); await fade;
    await sleep(reducedNow() ? 0 : 300); await cam.go('gameplay', 1.5);
    hud.show(true); hud.layout(scene); game.release(); this.busy = false;
  },
  /** The Laboratory: free practice on the club's Grand Table (all powers, no opponent, no XP). */
  async startLab() {
    if (this.busy || !world) return; this.busy = true; audio.unlock(); audio.play('tick'); $('mr-panel').classList.add('hidden'); on('mr-screen', false);
    mrRun = null; flowState.twoPlayer = false; game.names = [settings.get('name1') || 'PLAYER 1', 'PRACTICE']; hud.faces = { p1: null, p2: null };
    const inClubNow = !!world._clubMatch; if (!inClubNow) { setRoom('walnut'); venueUI(arenaById('walnut')); } audio.setTrack('rookie');
    settings.set('mode', 'practice'); flowState.mode = 'practice';
    game.startMatch({ mode: 'practice', difficulty: 'easy', raceTo: 99, hold: true, twoPlayer: false, powers: matchPowers({ practice: true, two: false, difficulty: 'easy' }), xp: false });
    applyPlayModes(); $('venue-name').textContent = 'The Laboratory'; $('venue-tier').textContent = 'MIDNIGHT';
    if (!inClubNow) { currentView = 'mrTable'; await world.goTo('mrTable', { duration: reducedNow() ? 1.2 : 2.4 }); world.balls.setFade(0); world.setClubMatch(true); }
    currentView = 'entrance';
    const fade = (async () => { for (let k = 0; k <= 12; k++) { world.balls.setFade(k / 12); await sleep(60); } })();
    await world.goTo('entrance', { duration: reducedNow() ? 1.2 : 2.6 }); await fade;
    await sleep(reducedNow() ? 0 : 300); await cam.go('gameplay', 1.5);
    hud.show(true); hud.layout(scene); game.release(); this.busy = false;
  },
  /** The Replay Theater: a saved clip is played on the Grand Table through the normal replay screen; Continue returns to the theater. */
  async playClip(i) {
    if (this.busy || !world) return; const rec = clips.get(i), info = clips.info(i); if (!rec || !info) return;
    this.busy = true; audio.unlock(); audio.play('tick'); $('mr-panel').classList.add('hidden'); on('mr-screen', false);
    mrRun = null; flowState.twoPlayer = false; game.names = [settings.get('name1') || 'PLAYER 1', 'REPLAY']; hud.faces = { p1: null, p2: null };
    const inClubNow = !!world._clubMatch; if (!inClubNow) { setRoom('walnut'); venueUI(arenaById('walnut')); } audio.setTrack('rookie');
    settings.set('mode', 'practice'); flowState.mode = 'practice';
    game.startMatch({ mode: 'practice', difficulty: 'easy', raceTo: 99, hold: true, twoPlayer: false, powers: [[], []], xp: false });
    applyPlayModes(); $('venue-name').textContent = 'The Replay Theater'; $('venue-tier').textContent = 'MIDNIGHT';
    if (!inClubNow) { currentView = 'mrTable'; await world.goTo('mrTable', { duration: reducedNow() ? 1.2 : 2.4 }); world.balls.setFade(0); world.setClubMatch(true); }
    currentView = 'entrance';
    const fade = (async () => { for (let k = 0; k <= 12; k++) { world.balls.setFade(k / 12); await sleep(60); } })();
    await world.goTo('entrance', { duration: reducedNow() ? 1.2 : 2.0 }); await fade; await cam.go('gameplay', 1.3);
    hud.layout(scene); game._clipPlayback = true; game._rec = rec; game.release();
    game.events.onClipEnd = () => { game._clipPlayback = false; game.events.onClipEnd = null; flow.clubMatchToHub().then(() => flow.mrStationOpen('theater')); };
    this.busy = false;
    if (!game.startReplay(info)) { game._clipPlayback = false; await flow.clubMatchToHub(); flow.mrStationOpen('theater'); }
  },
  /** Leave a club match for the Midnight Rail hub (the hall is carried back first; the picture does not change). */
  async clubMatchToHub() {
    if (this.busy) return; this.busy = true;
    mrRun = null; on('pause-screen', false); on('results-screen', false); leaveChallenge(); unlock3d();
    game.stop(); game.paused = false; hud.show(false); audio.setTrack('menu');
    const fromPlay = currentView === 'gameplay' || currentView === 'aim3d';
    if (fromPlay) { await cam.go('entrance', reducedNow() ? 0.3 : 1.3); }
    world.setClubMatch(false); currentView = 'mrHub';
    await world.goTo('mrHub', { duration: reducedNow() ? 1.2 : 2.6 });
    mrStation = null; $('mr-hub-btn').classList.add('hidden'); on('mr-screen', true);
    this.busy = false;
  },
  async closeMidnightRail() {
    if (this.busy || !world) return; this.busy = true;
    audio.play('back'); on('mr-screen', false);
    const dur = reducedNow() ? 3.2 : 4.4, r = routeOut(); currentView = 'menu';
    setTimeout(() => world.animateHatch(0, 1.6), dur * 550);                     // the hatch shuts and the carpet slides back once the camera is up the stairs
    await world.goTo('menu', { duration: dur, via: r.pos, viaTarget: r.target });
    await sleep(reducedNow() ? 0 : 1200); on('menu-screen', true);
    this.busy = false;
  },

  // ---- the Trophy Room: out of Career through a door in the west wall, into a hall of its own, wall by wall
  async openTrophyRoom() {
    if (this.busy || !world) return; this.busy = true;
    audio.unlock(); audio.play('tick'); on('career-screen', false);
    const room = world.ensureTrophyRoom(); room.level = 0; trophySync();
    const toDoor = cam.go('trophyDoor', reducedNow() ? 0.3 : 2.2, { via: [-2.9, 1.1, 2.1] });     // along the Career wall to the door
    fadeTrophyLight(1, false);                                                                        // the hall's lights come up as the camera arrives
    await toDoor; await sleep(reducedNow() ? 0 : 300);
    audio.play('place'); await world.animateDoor(1, reducedNow() ? 0.05 : 1.5);                      // the doors swing inward, light spills out
    trophyWall = 'N'; trophyFocus = null; paintTrophyUI();
    await cam.go('troomN', reducedNow() ? 0.3 : 3.8);                                                // and the camera flies in through the doorway, down the passage and into the hall
    on('trophy-screen', true); buildTrophyHits(); if (!trHitsRaf) trHitsRaf = requestAnimationFrame(placeTrophyHits);
    await revealTrophies('N');
    this.busy = false;
  },
  async trophyGoWall(w) {
    if (this.busy || !WALL_INFO[w] || w === trophyWall && !trophyFocus) return; this.busy = true;
    audio.play('tick'); hideTrophyCard(); trophyFocus = null; trophyWall = w; paintTrophyUI();
    await cam.go('troom' + w, reducedNow() ? 0.3 : 2.4);
    await revealTrophies(w);
    this.busy = false;
  },
  async trophyFocusSlot(s) {
    if (this.busy) return; this.busy = true;
    audio.play('tick'); trophyFocus = s; const room = world.trophyRoom, c = room.centerArr(s), n = room.normalArr(s.wall);
    // frame the trophy by its own size: it should fill about half the picture's height, in the upper part (the info card takes the lower part), however big or small it is
    const hgt = Math.max(0.5, (s.trophy.userData.height || 1)), vis = hgt / 0.46, dist = Math.max(1.7, Math.min(4.2, vis / 0.689 + 0.4)), tgt = [c[0], c[1] - 0.23 * vis, c[2]];
    const flip = (trophyFlip = !trophyFlip), name = flip ? 'troomFocusA' : 'troomFocusB', pos = [tgt[0] + n[0] * dist, tgt[1] + n[1] * dist + 0.05, tgt[2] + n[2] * dist];
    VIEWS[name] = { pos, target: tgt, fov: 38, focus: dist, aperture: 0.0006, maxblur: 0.006, light: { key: 3.6, fill: 0.9, hemi: 0.8, env: 1.0, kp: [pos[0], 4.4, pos[2]], kt: tgt } };
    hideTrophyCard(); await cam.go(name, reducedNow() ? 0.3 : 1.5);
    const info = trophyInfo(s); $('tr-card-title').textContent = s.earned ? info.title : '? ? ?  ·  ' + (s.kind === 'match' ? 'LOCKED' : 'LOCKED');
    $('tr-card-state').textContent = s.earned ? 'EARNED' : 'NOT YET EARNED'; $('tr-card-state').classList.toggle('locked', !s.earned); $('tr-card-how').textContent = s.earned ? info.how.replace(/^(WIN|PASS|CLEAR)/, 'EARNED BY: $1') : info.how;
    $('tr-card').classList.add('show');
    this.busy = false;
  },
  async trophyUnfocus() { if (this.busy || !trophyFocus) return; this.busy = true; hideTrophyCard(); trophyFocus = null; await cam.go('troom' + trophyWall, reducedNow() ? 0.3 : 1.4); this.busy = false; },
  async closeTrophyRoom() {
    if (this.busy) return; this.busy = true;
    audio.play('back'); hideTrophyCard(); on('trophy-screen', false); cancelAnimationFrame(trHitsRaf); trHitsRaf = 0;
    // One unbroken move from wherever the camera is: it turns toward the door (the short way round), flies down the hall and through the doorway,
    // then bends left and glides on to the Career board. The doors swing shut behind it. (Position and look-at each run along one smooth curve.)
    trophyFocus = null;
    const D = reducedNow() ? 0.3 : 7.0, cur = world.state.cur, C = cur.pos, T0 = cur.target;
    let back;
    if (reducedNow()) back = cam.go('career', D);
    else {
      const sx = Math.min(-8.3, Math.max(-9.6, C.x + 1.0)), P1 = [sx, 1.0, 3.4];
      const phi0 = Math.atan2(T0.z - C.z, T0.x - C.x);                                    // the way the camera faces now (x east, z south on the plan)
      let left = ((phi0 % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);                  // how far it must turn LEFT (phi decreasing) to face east
      const turn = left > Math.PI + 0.01 ? left - 2 * Math.PI : left;                     // over half a turn: go the short way round (to the right) instead
      const ph1 = phi0 - turn * 0.8, far = (pt, a, r = 15) => [pt[0] + Math.cos(a) * r, 1.0, pt[2] + Math.sin(a) * r];
      back = cam.go('career', D, {
        via: [P1, [-7.6, 0.9, 3.4], [-5.0, 0.9, 3.4], [-2.8, 0.8, 2.4]],
        viaTarget: [far(P1, ph1), far([-7.6, 0, 3.4], 0), far([-5.0, 0, 3.4], 0), [-1.0, 0.8, -4.0]],
      });
    }
    setTimeout(() => { audio.play('place'); world.animateDoor(0, reducedNow() ? 0.05 : 1.4); }, reducedNow() ? 0 : D * 0.58 * 1000);
    await sleep(reducedNow() ? 0 : D * 0.78 * 1000); positionBoardUI(); on('career-screen', true);
    await settleBoards(back); currentView = 'career'; fadeTrophyLight(0, true); positionBoardUI();
    this.busy = false;
  },

  // ---- cue collection
  cuesFrom: null,
  async openCues(fromScreen, fromView) {
    if (this.busy) return; this.busy = true;
    audio.play('tick');
    this.cuesFrom = { fromScreen, fromView };
    on(fromScreen, false);                          // the menu controls fade out as the camera starts to move
    buildSwatches();
    const move = cam.go('cues', 1.1);               // the same table, a closer angle: the cue and both balls stay put
    await sleep(900); on('cues-screen', true);      // the collection controls fade in as the camera settles
    await move;
    this.busy = false;
  },
  async closeCues() {
    if (this.busy) return; this.busy = true;
    audio.play('tick');
    const { fromScreen, fromView } = this.cuesFrom;
    on('cues-screen', false);
    if (world) world.displayCue.setFinish(progress.lookFor(progress.cue));      // the table shows the equipped cue again
    const move = cam.go(fromView, 1.1);             // the camera moves back across the same table to the exact framing it left
    await sleep(900); if (fromView === 'select') positionBoardUI(); on(fromScreen, true);
    await move;
    this.busy = false;
  },
};
game.events.onMatchOver = (info) => flow.matchOver(info);
game.events.onStyleShot = ({ events, a, result, english, power, idx }) => {
  if (!mrRun) return; if (result.foul) mrRun.fouls++; if (power) mrRun.powers++;
  const fin = !!(result.gameOver && result.gameOver.winner === 1), c = classifyStyle(events, a, { finish: fin, english, power });
  if (c.kind) mrRun.kinds.add(c.kind === 'double' || c.kind === 'triple' ? 'combo' : c.kind); if (c.spin) mrRun.kinds.add('spin');
  if (c.kind === 'bank') mrRun.banks = (mrRun.banks || 0) + 1;
  if (c.pts > 0) { const got = ms.award(`${mrRun.id}:${idx}`, c.pts); mrRun.sp += got; if (got) hud.notice(`${(c.kind || 'spin').toUpperCase()} · +${got} SP`); }
  ms.noteBigShot({ potted: a.pots.length, power, threeRailFinish: fin && c.rails >= 3 });
};

// ------------------------------------------------------------------ modes (Pool Pool / Wavepool)
function applyPlayModes() { game.setModes({ pool: false, wave: false }); }       // Pool Pool and Wavepool are gone from Settings, so they are always off

// ------------------------------------------------------------------ menu / select / results buttons
$('menu-play').addEventListener('click', () => flow.menuToSelect());
$('menu-campaign').addEventListener('click', () => flow.menuToCampaign());
$('camp-back').addEventListener('click', () => flow.campaignToMenu());
$('shelf-back').addEventListener('click', () => flow.campaignToMenu());
$('cc-begin').addEventListener('click', () => flow.focusChapter(Number($('cc-begin').dataset.i)));
$('shelf-play').addEventListener('click', () => flow.beginChapter(campSel, campPick));
$('cc-prev').addEventListener('click', () => flow.focusChapter(campSel - 1));
$('cc-next').addEventListener('click', () => flow.focusChapter(campSel + 1));
refreshMenuCampaign();
$('menu-two').addEventListener('click', () => flow.menuToPlayers());
$('menu-continue').addEventListener('click', () => flow.continueMatch());
$('view3d-btn').addEventListener('click', () => flow.toggleAim3D());
setInterval(() => {                                          // the 3D button reads 3D / 2D and is dimmed whenever the aim view can't be used
  const b = $('view3d-btn'); if (!b) return;
  b.classList.toggle('on', !!game.view3d); b.classList.toggle('off', !game.view3d && !(game.canAct && currentView === 'gameplay'));
  const t = game.view3d ? '2D' : '3D'; if (b.textContent !== t) b.textContent = t;
  document.body.classList.toggle('aim3d', !!game.view3d); if (!game.view3d && hud._eb) hud.english3d(false, game);
  canvas.style.cursor = game.view3d ? (document.pointerLockElement ? 'none' : 'crosshair') : '';
}, 200);
$('zoom-btn').addEventListener('click', () => toggleZoom());
function toggleZoom() { scene.zoomWanted = !scene.zoomWanted; settings.set && settings.set('zoomAim', scene.zoomWanted); }
setInterval(() => {                                          // zoom button state + the aim-angle readout under the spin pad
  const b = $('zoom-btn'); if (b) { b.classList.toggle('on', !!scene.zoomWanted); b.classList.toggle('off', !(game.canAct && currentView === 'gameplay' && !game.view3d)); }
  const a = $('aim-angle'); if (a && game.running) { const d = (((-game.aim * 180 / Math.PI) % 360) + 360) % 360; const t = d.toFixed(1) + '°'; if (a.textContent !== t) a.textContent = t; }
}, 150);
$('menu-daily').addEventListener('click', () => flow.menuToDaily());
$('menu-midnight').addEventListener('click', () => flow.openMidnightRail());
function syncAvatar() { const a = world && world.club && world.club.group.userData.avatar; if (a) a.set(ms.d.equipped); }
function paintMrPanel() { const el = $('mr-panel'); if (!mrStation) { el.classList.add('hidden'); return; } el.innerHTML = renderPanel(mrStation, ms, { ...mrSel, clips: clips.list() }); el.classList.remove('hidden'); $('mr-hub-btn').classList.toggle('hidden', !mrStation); }
$('mr-nav').addEventListener('click', (e) => { const b = e.target.closest('button[data-st]'); if (!b) return; const st = b.dataset.st; if (st === 'up') flow.closeMidnightRail(); else if (st === 'hub') flow.mrStationBack(); else flow.mrStationOpen(st); });
$('mr-panel').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]'); if (!b || b.disabled) return; const a = b.dataset.act, d = b.dataset;
  if (a === 'rival') { mrSel.i = +d.i; paintMrPanel(); } else if (a === 'play') flow.startMidnightMatch(+d.i, d.m);
  else if (a === 'lopp') { mrSel.i = +d.i; paintMrPanel(); } else if (a === 'lgame') { mrSel.game = d.g; paintMrPanel(); }
  else if (a === 'lplay') flow.startMidnightMatch(+d.i, 'eight', { casual: true, game9: d.g === '9ball' });
  else if (a === 'wall') flow.startWallPuzzle(d.d, +d.l);
  else if (a === 'lab') flow.startLab();
  else if (a === 'clip') flow.playClip(+d.i);
  else if (a === 'clipdel') { clips.remove(+d.i); audio.play('tick'); paintMrPanel(); }
  else if (a === 'buy') { const r = ms.buy(d.id); audio.play(r.ok ? 'place' : 'deny'); paintMrPanel(); } else if (a === 'equip') { ms.equip(d.cat, ms.d.equipped[d.cat] === d.id ? null : d.id); syncAvatar(); audio.play('tick'); paintMrPanel(); }
});
$('menu-practice').addEventListener('click', () => flow.startPlay({ mode: 'practice', practice: true }));
$('menu-cues').addEventListener('click', () => flow.openCues('menu-screen', 'menu'));
$('menu-career').addEventListener('click', () => flow.openCareer());
$('career-back').addEventListener('click', () => flow.closeCareer());
$('career-trophies').addEventListener('click', () => flow.openTrophyRoom());
$('tr-back').addEventListener('click', () => flow.closeTrophyRoom());
$('tr-card-close').addEventListener('click', () => flow.trophyUnfocus());
const wallStep = (d) => WALL_ORDER[(WALL_ORDER.indexOf(trophyWall) + d + WALL_ORDER.length) % WALL_ORDER.length];
$('tr-prev').addEventListener('click', () => flow.trophyGoWall(wallStep(-1)));
$('tr-next').addEventListener('click', () => flow.trophyGoWall(wallStep(1)));
$('menu-settings').addEventListener('click', () => flow.menuToSettings());
$('players-continue').addEventListener('click', () => flow.playersToSelect());
$('players-back').addEventListener('click', () => flow.playersToMenu());
for (const id of ['pname-1', 'pname-2']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') flow.playersToSelect(); });
$('select-back').addEventListener('click', () => flow.selectBack());
$('select-cues').addEventListener('click', () => flow.openCues('select-screen', 'select'));
$('start-match').addEventListener('click', () => flow.selectToDiff());
$('diff-back').addEventListener('click', () => flow.diffBack());
$('powers-back').addEventListener('click', () => flow.powersBack());
$('powers-start').addEventListener('click', () => flow.powersNext());
// Powers On opens up with your first power (level 3); until then the card is locked and the game stays classic pool
const POWERS_UNLOCK = Math.min(...POWER_IDS.map((id) => POWERS[id].tierLevels[0]));
const powersUnlocked = () => progress.level >= POWERS_UNLOCK;
function refreshPowerCards() {
  const open = powersUnlocked(), card = $('pw-on'), cap = card.querySelector('.cap');
  card.classList.toggle('locked', !open); card.setAttribute('aria-disabled', !open);
  const old = cap.querySelector('.lockbadge'); if (old) old.remove();
  if (!open) { cap.insertAdjacentHTML('afterbegin', `<span class="lockbadge">&#128274; REACH LEVEL ${POWERS_UNLOCK}</span>`); setPowerChoice(false); }
}
function setPowerChoice(on_) {
  flowState.powersOn = !!on_ && powersUnlocked();
  for (const c of document.querySelectorAll('.pcard')) { const sel = (c.dataset.powers === 'on') === flowState.powersOn; c.classList.toggle('selected', sel); c.setAttribute('aria-checked', sel); }
}
for (const c of document.querySelectorAll('.pcard')) c.addEventListener('click', () => {
  audio.unlock();
  if (c.dataset.powers === 'on' && !powersUnlocked()) { audio.play('deny'); return; }
  audio.play('tick'); setPowerChoice(c.dataset.powers === 'on');
});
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
$('restart-button').addEventListener('click', () => { flow.closePause(); game.startMatch({ mode: game.mode, difficulty: game.difficulty, raceTo: game.raceTo, powers: matchPowers({ practice: game.mode === 'practice', two: game.twoPlayer, difficulty: game.difficulty }), xp: !game.twoPlayer && game.mode !== 'practice' }); applyPlayModes(); });
$('quit-button').addEventListener('click', () => flow.gameToMenu());
$('pause-settings').addEventListener('click', () => flow.pauseToSettings());

// ------------------------------------------------------------------ settings (on the walnut board)
function closeSettings() { if (settingsMode === 'floating') flow.settingsToPause(); else flow.settingsToMenu(); }
$('settings-close').addEventListener('click', closeSettings);
$('settings-back').addEventListener('click', closeSettings);

function segSet(id, value) {
  for (const b of $(id).children) if (b.dataset.v !== undefined) b.setAttribute('aria-checked', b.dataset.v === String(value));
}
/** Put a segmented control's gold pill under its chosen option. Animated when the player changes the choice, instant otherwise. */
function placePill(seg, animate = false) {
  let pill = seg.querySelector('.seg-pill');
  if (!pill) { pill = document.createElement('i'); pill.className = 'seg-pill'; pill.setAttribute('aria-hidden', 'true'); seg.prepend(pill); }
  const sel = seg.querySelector('[aria-checked="true"]');
  if (!sel || !seg.offsetWidth) return;
  pill.classList.toggle('nt', !animate);
  pill.style.left = sel.offsetLeft + 'px'; pill.style.width = sel.offsetWidth + 'px';
  if (!animate) { pill.getBoundingClientRect(); pill.classList.remove('nt'); }
}
const placePills = () => document.querySelectorAll('.seg').forEach((s) => placePill(s, false));
function setRange(id, valId, v) { $(id).value = v; $(id).style.setProperty('--p', v + '%'); $(valId).textContent = v + '%'; }
/** Show the saved values in every control (called each time Settings opens). */
function syncSettings() {
  $('name-1').value = settings.get('name1');
  segSet('race-to', settings.get('raceTo')); segSet('assist-select', settings.get('aimAssist')); segSet('replays-select', settings.get('replays')); segSet('balls-select', settings.get('ballStyle')); segSet('motion-select', settings.get('motion')); segSet('quality-select', String(settings.get('quality')));
  for (const [id, key, dflt] of TOGGLES) { const v = settings.get(key); $(id).checked = v === undefined ? dflt : !!v; }
  syncCalmMaster(); drawBallPreview();
  setRange('music-volume', 'music-val', Math.round(audio.musicVol * 100)); setRange('sfx-volume', 'sfx-val', Math.round(audio.sfxVol * 100));
  $('tips-toggle').checked = settings.get('tips') !== false;
  $('voices-toggle').checked = settings.get('voices') !== false; $('ambience-toggle').checked = settings.get('ambience') !== false; $('mute-toggle').checked = audio.muted;
  placePills(); requestAnimationFrame(updateMore);
}
// ---- Calm Mode, Accessibility: every control applies the moment it is changed and is saved
const TOGGLES = [['turncard-toggle', 'turnCard', true], ['calm-lights', 'calmLights', false], ['calm-crowd', 'calmCrowd', false], ['calm-shake', 'calmShake', false], ['calm-flash', 'calmFlash', false],
  ['largetext-toggle', 'largeText', false], ['muteind-toggle', 'muteIndicator', true], ['reduceflash-toggle', 'reduceFlash', false], ['higuides-toggle', 'hiGuides', false], ['lastpocket-toggle', 'lastPocket', true]];
const CALM_KEYS = ['calmLights', 'calmCrowd', 'calmShake', 'calmFlash'];
function syncCalmMaster() { $('calm-toggle').checked = CALM_KEYS.every((k) => settings.get(k) === true); }
function applyCalm() {
  const rf = settings.get('reduceFlash') === true;
  if (scene.setCalm) scene.setCalm({ lights: settings.get('calmLights') === true || rf, crowd: settings.get('calmCrowd') === true, shake: settings.get('calmShake') === true || rf, flash: settings.get('calmFlash') === true || rf ? 0.3 : 1 });
}
function applyAccess() {
  const style = settings.get('ballStyle') || 'off';
  document.body.classList.toggle('large-text', settings.get('largeText') === true);
  document.body.classList.toggle('balls-patterns', style === 'patterns'); document.body.classList.toggle('balls-contrast', style === 'contrast');
  if (world) world.balls.setStyle(style);
  hud.muteIndicator(); relayout();
}
function drawBallPreview() {
  const c = $('ball-preview'); if (!c) return; const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  const style = settings.get('ballStyle') || 'off', ids = [1, 3, 6, 8, 9, 11, 13, 15], r = 56;
  ids.forEach((id, i) => drawBallFace(g, id, style, c.width * (i + 0.5) / ids.length, c.height / 2, r));
}
for (const [id, key] of TOGGLES) $(id).addEventListener('change', (e) => {
  settings.set(key, e.target.checked); audio.play('tick');
  if (CALM_KEYS.includes(key)) syncCalmMaster();
  if (key === 'largeText') applyAccess(); else if (key === 'muteIndicator') hud.muteIndicator();
  applyCalm();
});
$('calm-toggle').addEventListener('change', (e) => { audio.play('tick'); for (const k of CALM_KEYS) settings.set(k, e.target.checked); for (const [id, key] of TOGGLES) if (CALM_KEYS.includes(key)) $(id).checked = e.target.checked; applyCalm(); });
/** Show a soft fade at the bottom of a pane while there is more to scroll to. */
function updateMore() { for (const p of document.querySelectorAll('.s-pane')) p.classList.toggle('more', p.scrollHeight > p.clientHeight + 14 && p.scrollTop + p.clientHeight < p.scrollHeight - 6); }
document.querySelectorAll('.s-pane').forEach((p) => p.addEventListener('scroll', updateMore, { passive: true }));
// tabs: switching changes the controls in place; the camera stays still
function showTab(name) {
  for (const t of document.querySelectorAll('.s-tab')) { const on_ = t.dataset.tab === name; t.classList.toggle('on', on_); t.setAttribute('aria-selected', on_); t.tabIndex = on_ ? 0 : -1; }
  for (const p of document.querySelectorAll('.s-pane')) { p.classList.toggle('on', p.id === 'pane-' + name); if (p.id === 'pane-' + name) p.scrollTop = 0; }
  placePills(); requestAnimationFrame(updateMore);
}
const tabs = [...document.querySelectorAll('.s-tab')];
tabs.forEach((t, i) => {
  t.addEventListener('click', () => { if (!t.classList.contains('on')) audio.play('tick'); showTab(t.dataset.tab); });
  t.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
    const n = tabs[(i + d + tabs.length) % tabs.length]; showTab(n.dataset.tab); n.focus(); audio.play('tick'); e.preventDefault();
  });
});
// choices apply the moment they are picked and are saved
const SEG = {
  'race-to': (v) => { settings.set('raceTo', +v); game.raceTo = settings.get('mode') === 'practice' ? 99 : +v; },
  'assist-select': (v) => settings.set('aimAssist', v),
  'replays-select': (v) => settings.set('replays', v),
  'balls-select': (v) => { settings.set('ballStyle', v); applyAccess(); drawBallPreview(); },
  'motion-select': (v) => { settings.set('motion', v); applyMotionClass(); },
  'quality-select': (v) => {
    settings.set('quality', v);
    if (!world) return;
    if (v === 'auto') { world.auto = true; world.setQuality(3); } else { world.auto = false; world.setQuality(Number(v)); }
    scene.resize(); hud.layout(scene); positionBoardUI();
  },
};
for (const [id, fn] of Object.entries(SEG)) for (const b of $(id).children) b.addEventListener('click', () => { audio.play('tick'); segSet(id, b.dataset.v); placePill($(id), true); fn(b.dataset.v); });
$('name-1').addEventListener('input', (e) => {
  const v = (e.target.value || '').toUpperCase().slice(0, 12) || 'YOU';
  settings.set('name1', v); game.names[0] = v; hud.setNames(game.names);
});
// Audio: every change applies immediately and is saved
$('music-volume').addEventListener('input', (e) => { const v = +e.target.value; settings.set('musicVol', v / 100); setRange('music-volume', 'music-val', v); audio.unlock(); audio.applyVolumes(); hud.muteIndicator(); });
$('sfx-volume').addEventListener('input', (e) => { const v = +e.target.value; settings.set('sfxVol', v / 100); setRange('sfx-volume', 'sfx-val', v); audio.applyVolumes(); hud.muteIndicator(); });
$('sfx-volume').addEventListener('change', () => { audio.unlock(); audio.play('preview'); });                    // one quick preview when the slider is released (silent at zero or while muted)
$('tips-toggle').addEventListener('change', (e) => { settings.set('tips', e.target.checked); hud._renderSlot(); });          // applies at once: tips vanish, results stay
$('voices-toggle').addEventListener('change', (e) => { settings.set('voices', e.target.checked); audio.stopVoice(); });
$('ambience-toggle').addEventListener('change', (e) => { settings.set('ambience', e.target.checked); audio.unlock(); audio.applyVolumes(); });
$('mute-toggle').addEventListener('change', (e) => { settings.set('muteAll', e.target.checked); audio.unlock(); audio.applyVolumes(); hud.muteIndicator(); });
$('settings-credits').addEventListener('click', () => { audio.play('tick'); on('credits-screen', true); });
$('credits-close').addEventListener('click', () => { audio.play('back'); on('credits-screen', false); });

// ------------------------------------------------------------------ cue collection
import { CUES, cueById, tierFor, nextTierLevel, powerUnlocked, POWER_IDS } from './progress/data.js';

const thumbCache = {};
/** A little diagonal picture of a cue, drawn from its own texture. */
function cueThumb(look) {
  if (thumbCache[look]) return thumbCache[look];
  const f = CUE_FINISHES.find((x) => x.id === look) || CUE_FINISHES[0];
  const c = document.createElement('canvas'); c.width = 440; c.height = 190; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 190); bg.addColorStop(0, '#1b1a1d'); bg.addColorStop(1, '#070708'); g.fillStyle = bg; g.fillRect(0, 0, 440, 190);
  g.translate(220, 98); g.rotate(-0.36);
  const img = cueTexture(f).image;
  g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 8; g.shadowOffsetY = 6;
  g.drawImage(img, 0, 0, img.width, img.height, -330, -15, 660, 32);
  return (thumbCache[look] = c.toDataURL('image/jpeg', 0.9));
}

let cueSel = progress.cue, cueFocus = null;
const lookOf = (id) => (id === 'maple' ? progress.finish : id);
const powerLevelText = (id) => `LEVEL ${POWERS[id].tierLevels[0]}`;

/** Put every equipped look on the world: cloth, rails, hardware, ball set and chalk. */
function applyLooks() {
  if (!world) return; const v = (c) => lookOption(c, progress.look(c)).value;
  world.setCloth(v('cloth')); world.setTableLook({ rail: v('rail'), hardware: v('hardware') });
  world.setBallSet(v('ballset') || 'classic', settings.get('ballStyle') || 'off'); world.setChalk(v('chalk'));
}
let looksTab = 'cloth';
const earnText = (o, cat) => { const e = cat ? earnOf(cat, o.id) : null; return e ? `CHAPTER ${e.chapter} · ${MODE_LABEL[e.mode]}` : ''; };
/** The earned looks: tabs for each kind and a row of swatches. Locked ones show where they come from. */
function renderLooks() {
  const tabs = $('looks-tabs'), row = $('cue-cloth');
  if (!tabs.children.length) for (const cat of Object.keys(LOOKS)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'looks-tab'; b.dataset.cat = cat; b.textContent = LOOKS[cat].label; b.setAttribute('role', 'tab');
    b.addEventListener('click', () => { looksTab = cat; audio.play('tick'); renderLooks(); }); tabs.appendChild(b);
  }
  tabs.querySelectorAll('.looks-tab').forEach((b) => { const on = b.dataset.cat === looksTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  row.innerHTML = '';
  for (const o of LOOKS[looksTab].options) {
    const own = o.id === 'house' || progress.owns(looksTab, o.id);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch' + (own ? '' : ' locked') + (progress.look(looksTab) === o.id ? ' selected' : ''); b.dataset.id = o.id; b.setAttribute('role', 'radio');
    b.style.backgroundImage = `linear-gradient(135deg, ${o.swatch[0]}, ${o.swatch[1]})`; b.setAttribute('aria-checked', progress.look(looksTab) === o.id);
    b.title = own ? o.name : `${o.name} · ${earnText(o, looksTab)}`; b.setAttribute('aria-label', b.title);
    b.addEventListener('click', () => { if (!progress.equipLook(looksTab, o.id)) { audio.play('deny'); $('looks-note').textContent = `${o.name.toUpperCase()} · ${earnText(o, looksTab)}`; return; } applyLooks(); audio.play('place'); renderLooks(); });
    b.addEventListener('mouseenter', () => { $('looks-note').textContent = own ? o.name.toUpperCase() : `${o.name.toUpperCase()} · ${earnText(o, looksTab)}`; });
    row.appendChild(b);
  }
  $('looks-note').textContent = lookOption(looksTab, progress.look(looksTab)).name.toUpperCase();
}
function renderCues() {
  const lvl = progress.level, c = cueById(cueSel), unlocked = progress.cueUnlocked(c.id);
  $('cue-name').textContent = c.name.toUpperCase();
  // wood finishes belong to the Classic Maple
  const fin = $('cue-finish'); fin.classList.toggle('hidden', c.id !== 'maple');
  if (c.id === 'maple' && !fin.children.length) for (const f of CUE_FINISHES.filter((x) => !x.special)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch'; b.dataset.id = f.id; b.setAttribute('aria-label', f.name);
    b.style.backgroundImage = `url(${woodTexture({ w: 256, h: 150, base: f.swatch[1], dark: '#000', light: f.swatch[0], seed: 5 + f.id.length, figure: 1.8 }).image.toDataURL()})`; b.style.backgroundSize = 'cover';
    b.addEventListener('click', () => { progress.setFinish(f.id); audio.play('tick'); renderCues(); });
    fin.appendChild(b);
  }
  fin.querySelectorAll('.swatch').forEach((b) => b.classList.toggle('selected', b.dataset.id === progress.finish));
  renderLooks();
  if (world) world.displayCue.setFinish(lookOf(c.id));

  // carousel
  const car = $('cue-carousel'); car.innerHTML = '';
  for (const cu of CUES) {
    const ok = progress.cueUnlocked(cu.id), eq = progress.cue === cu.id;
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', cu.id === cueSel); b.dataset.id = cu.id;
    b.className = 'cue-card' + (cu.id === cueSel ? ' selected' : '') + (ok ? '' : ' locked') + (eq ? ' equipped' : '');
    b.innerHTML = `<div class="thumb" style="background-image:url(${cueThumb(lookOf(cu.id))})"></div><div class="nm">${cu.name.toUpperCase().replace('CLASSIC ', '')}</div>${ok ? '' : `<div class="lock">&#128274; ${cu.reward ? 'CH ' + cu.reward + ' · 8-BALL' : 'LVL ' + cu.level}</div>`}`;
    b.addEventListener('click', () => { cueSel = cu.id; cueFocus = null; audio.play('tick'); renderCues(); });
    car.appendChild(b);
  }

  // built-in power, the one customisable slot, and the tiers of whichever is in focus
  const row = (el, powerId, label, empty) => {
    el.className = 'power-row' + (powerId ? '' : ' empty');
    el.innerHTML = powerId ? `${powerIcon(powerId, 30)}<span>${POWERS[powerId].name.toUpperCase()}</span><small>${tierFor(powerId, lvl) ? 'TIER ' + 'I'.repeat(tierFor(powerId, lvl)) : powerLevelText(powerId)}</small>` : `<span>${empty}</span>`;
  };
  const builtIn = c.builtIn, slot = progress.loadout(c.id);
  row($('cue-builtin'), builtIn, 'built-in', 'NONE');
  row($('cue-slot'), slot, 'slot', unlocked ? (progress.powerUnlocked('explosion') ? 'EMPTY — CHOOSE' : 'LOCKED — REACH LEVEL 3') : 'LOCKED');
  const focus = cueFocus === 'slot' && slot ? slot : cueFocus === 'builtin' && builtIn ? builtIn : (builtIn || slot);
  $('cue-builtin').classList.toggle('focus', !!focus && focus === builtIn && cueFocus !== 'slot');
  $('cue-slot').classList.toggle('focus', !!focus && focus === slot && (cueFocus === 'slot' || !builtIn));
  const tiers = $('cue-tiers'); tiers.innerHTML = '';
  if (focus) {
    const cur = tierFor(focus, lvl);
    for (let t = 1; t <= 3; t++) {
      const need = POWERS[focus].tierLevels[t - 1], open = lvl >= need;
      const d = document.createElement('div'); d.className = 'tier' + (open ? '' : ' locked') + (open && cur === t ? ' on' : '');
      d.innerHTML = `<span>TIER ${'I'.repeat(t)}</span>` + (open ? `<span class="pips">${[1, 2, 3].map((i) => `<b class="${i <= t ? '' : 'off'}"></b>`).join('')}</span>` : `<small>&#128274; LEVEL ${need}</small>`);
      tiers.appendChild(d);
    }
    const nx = nextTierLevel(focus, lvl);
    $('cue-next').textContent = cur === 0 ? `${POWERS[focus].name.toUpperCase()} UNLOCKS AT LEVEL ${POWERS[focus].tierLevels[0]}` : nx ? `NEXT UPGRADE: LEVEL ${nx}  ·  YOU ARE LEVEL ${lvl}` : 'MAXIMUM TIER REACHED';
  } else $('cue-next').textContent = unlocked ? 'THIS CUE HAS A FREE SLOT: PICK A POWER FROM THE LOCKER' : '';
  const eq = $('cue-equip');
  eq.className = 'equip-btn' + (progress.cue === c.id ? ' equipped' : !unlocked ? ' locked' : '');
  eq.textContent = progress.cue === c.id ? 'EQUIPPED' : unlocked ? 'EQUIP' : c.reward ? `LOCKED · WIN CHAPTER ${c.reward} IN 8-BALL` : `LOCKED · LEVEL ${c.level}`;
}
$('cue-builtin').addEventListener('click', () => { if (cueById(cueSel).builtIn) { cueFocus = 'builtin'; audio.play('tick'); renderCues(); } });
$('cue-slot').addEventListener('click', () => { if (!progress.cueUnlocked(cueSel)) { audio.play('deny'); return; } if (progress.loadout(cueSel) && cueFocus !== 'slot') { cueFocus = 'slot'; audio.play('tick'); renderCues(); } else openLocker(); });
$('cue-equip').addEventListener('click', () => {
  if (progress.equipCue(cueSel)) { if (world) world.setCueFinish(progress.lookFor(progress.cue)); audio.play('place'); renderCues(); } else audio.play('deny');
});
const stepCue = (d) => { const i = CUES.findIndex((c) => c.id === cueSel); cueSel = CUES[(i + d + CUES.length) % CUES.length].id; cueFocus = null; audio.play('tick'); renderCues(); };
$('cue-prev').addEventListener('click', () => stepCue(-1)); $('cue-next-btn').addEventListener('click', () => stepCue(1));
$('cues-back').addEventListener('click', () => flow.closeCues());
function buildSwatches() { cueSel = progress.cue; cueFocus = null; renderCues(); }

// ------------------------------------------------------------------ the Power Locker (the four-card layout lives here only)
function openLocker() {
  $('locker-sub').textContent = `Choose a power for the ${cueById(cueSel).name}'s slot`;
  renderLocker(); on('locker-screen', true); audio.play('tick');
}
function renderLocker() {
  const lvl = progress.level, c = cueById(cueSel), cur = progress.loadout(c.id), g = $('locker-grid'); g.innerHTML = '';
  for (const id of POWER_IDS) {
    const ok = powerUnlocked(id, lvl), dup = c.builtIn === id;
    const b = document.createElement('button'); b.type = 'button'; b.dataset.id = id;
    b.className = 'lk-card' + (cur === id ? ' selected' : '') + (!ok ? ' locked' : '') + (dup ? ' dup' : '');
    b.innerHTML = `<div class="art">${powerIcon(id, 80)}</div><div class="nm">${POWERS[id].name.toUpperCase()}</div><div class="st">${!ok ? '&#128274; ' + powerLevelText(id) : dup ? 'ALREADY BUILT IN' : cur === id ? 'IN THE SLOT · TIER ' + 'I'.repeat(tierFor(id, lvl)) : POWERS[id].short.split('.')[0].toUpperCase().slice(0, 44)}</div>`;
    b.addEventListener('click', () => { if (ok && !dup && progress.setLoadout(c.id, id)) { audio.play('place'); renderLocker(); renderCues(); } else audio.play('deny'); });
    g.appendChild(b);
  }
}
$('locker-clear').addEventListener('click', () => { progress.setLoadout(cueSel, null); audio.play('tick'); renderLocker(); renderCues(); });
$('locker-done').addEventListener('click', () => { on('locker-screen', false); renderCues(); });

// ------------------------------------------------------------------ career
function renderCareer() {
  const st = progress.stats, p = progress.progress, lvl = progress.level;
  $('car-level').textContent = lvl;
  $('car-xptext').textContent = progress.atMax ? `${progress.xp.toLocaleString()} XP · MAX LEVEL` : `${p.into.toLocaleString()} / ${p.of.toLocaleString()} XP`;
  $('car-xpfill').style.width = '0%'; requestAnimationFrame(() => requestAnimationFrame(() => { $('car-xpfill').style.width = Math.round((p.into / p.of) * 100) + '%'; }));
  $('car-title').textContent = progress.campaignTitle ? 'TITLE: ' + progress.campaignTitle.toUpperCase() : progress.title ? 'TITLE: CHAMPION' : '';
  for (const [id, v] of [['wins', st.wins], ['losses', st.losses], ['trick', st.trick], ['matches', st.matches], ['balls', st.balls], ['streak', st.bestStreak]]) $('car-' + id).textContent = v;
  $('car-rate').textContent = progress.winRate + '%';
  const n = progress.counts();
  $('car-cuecount').textContent = `${n.cues} / ${n.cuesTotal}`; $('car-powercount').textContent = `${n.powers} / ${n.powersTotal}`;
  $('car-cues').innerHTML = CUES.map((c) => `<div class="ct${progress.cueUnlocked(c.id) ? '' : ' locked'}" title="${c.name}" style="background-image:url(${cueThumb(lookOf(c.id))})"></div>`).join('');
  $('car-powers').innerHTML = POWER_IDS.map((id) => `<div class="cp${powerUnlocked(id, lvl) ? '' : ' locked'}">${powerIcon(id, 22)}<span>${POWERS[id].name.toUpperCase()}</span></div>`).join('');
  const nx = progress.next();
  $('car-next').innerHTML = nx ? `NEXT REWARD &nbsp;·&nbsp; <b>${unlockName(nx).toUpperCase()}</b> AT LEVEL ${nx.level}` : 'EVERYTHING UNLOCKED';
}


// ------------------------------------------------------------------ the Trophy Room
let trophyWall = 'N', trophyFocus = null, trHitsRaf = 0, trophyFlip = false;
const SEEN_KEY = 'explodingpool.trophyseen.v1';
const seenTrophies = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } };
const markSeen = (k) => { try { const s = seenTrophies(); s.add(k); localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } catch { /* storage blocked */ } };
/** What is earned, in the shape the hall wants: a flag for each of a chapter's five matches, and each rival's trophy. */
const trophyEarned = () => ({ badges: CHAPTERS.map((_, i) => campaign.badges(i)), rivals: CHAPTERS.map((_, i) => progress.owns('trophy', i + 1)) });
/** Fill the hall: what has been seen before is a trophy straight away; what is new waits as a shadow until its wall is revealed. */
function trophySync() {
  const room = world.ensureTrophyRoom(), full = trophyEarned(), seen = seenTrophies();
  const keyOf = (i, k) => `m:${i}:${MODES5[k]}`, seenState = { badges: full.badges.map((row, i) => row.map((v, k) => v && seen.has(keyOf(i, k)))), rivals: full.rivals.map((v, i) => v && seen.has(`r:${i}`)) };
  room.setEarned(seenState, { instant: true }); room.setEarned(full, { instant: false });
  const all = full.badges.flat().every(Boolean) && full.rivals.every(Boolean); if (all && seen.has('g')) { const g = room.slots.find((x) => x.kind === 'grand'); if (g) { g.earned = true; g.pendingReveal = false; } }
}
/** Ease the hall's lights up (or down) so it warms rather than switching on. */
function fadeTrophyLight(to, instant) {
  const room = world.trophyRoom; if (!room) return; if (instant || reducedNow()) { room.level = to; return; }
  const from = room.level, t0 = performance.now(), dur = 1400; const step = (now) => { const u = Math.min(1, (now - t0) / dur); room.level = from + (to - from) * (u * u * (3 - 2 * u)); if (u < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
async function revealTrophies(w) {
  const room = world.trophyRoom; if (!room || !room.pendingOn(w)) return;
  await sleep(reducedNow() ? 0 : 500);
  const n = room.revealWall(w, (s) => { s.reveal.onSwap = (sl) => { audio.play('celebrate'); markSeen(sl.key); paintTrophyUI(); }; });
  if (n) await sleep(reducedNow() ? 0 : 900 + n * 900);
  paintTrophyUI();
}
function paintTrophyUI() {
  const room = world.trophyRoom; if (!room) return; const w = trophyWall, here = room.slots.filter((s) => s.wall === w), got = here.filter((s) => s.earned || s.reveal).length;
  $('tr-wall-name').textContent = WALL_INFO[w].name; $('tr-wall-count').textContent = `${here.filter((s) => s.earned).length} OF ${here.length} EARNED`;
  const matches = room.slots.filter((s) => s.kind === 'match'); $('tr-total').innerHTML = `<b>${matches.filter((s) => s.earned).length}</b> OF ${matches.length} MATCH TROPHIES`; void got;
}
function hideTrophyCard() { $('tr-card').classList.remove('show'); }
function buildTrophyHits() {
  const box = $('tr-hits'); box.innerHTML = ''; const room = world.trophyRoom;
  room.slots.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tr-hit'; b.dataset.i = i; b.setAttribute('aria-label', trophyInfo(s).title); b.addEventListener('click', () => { if ($('trophy-screen').classList.contains('on')) flow.trophyFocusSlot(s); }); box.appendChild(b); });
}
function placeTrophyHits() {
  if (!$('trophy-screen').classList.contains('on')) { trHitsRaf = 0; return; }
  const room = world.trophyRoom, hits = $('tr-hits').children;
  room.slots.forEach((s, i) => { const h = hits[i]; if (!h) return; const show = !trophyFocus && s.wall === trophyWall && !flow.busy; if (!show) { h.style.display = 'none'; return; } const r = room.rect(s, (v) => world.project(v)); h.style.display = r.w < 14 ? 'none' : ''; h.style.left = r.x + 'px'; h.style.top = r.y + 'px'; h.style.width = r.w + 'px'; h.style.height = r.h + 'px'; });
  trHitsRaf = requestAnimationFrame(placeTrophyHits);
}

// ------------------------------------------------------------------ campaign: the wall, its card, and the chapter flow
const campStates = () => CHAPTERS.map((_, i) => campaign.state(i));
const campBadges = () => CHAPTERS.map((_, i) => campaign.badges(i));
const campBeaten = () => campaign.beaten.filter(Boolean).length;
/** The chapter as it is played in a given mode (a Hard match raises the rival's tier, the race and their powers; a 9-Ball race is a rack shorter). */
const chap = (i, mode = 'eight') => chapterFor(i, isHard(mode), mode === 'nine' || mode === 'nineHard');
/** What the shelf has picked when a chapter opens: the first standard match not yet won, else the first thing left to earn, else the 8-Ball match. */
function defaultPick(i) {
  if (campaign.state(i) === 'locked') return 'eight';
  return MODES.find((m) => campaign.available(i, m) && !campaign.has(i, m)) || 'eight';
}

/** A typed scene on a black screen: the rival's portrait slides in, the lines type out, click or Space skips. `lines` is [[who, text], ...]. */
async function playScene({ portrait, kicker, name, lines, race, emblem = false }) {
  const scr = $('story-screen'), pt = $('story-portrait'), box = $('story-lines'), fast = reducedNow();
  pt.className = 'story-portrait' + (emblem ? ' emblem' : ''); pt.style.backgroundImage = portrait ? `url(${portrait})` : '';
  $('story-kicker').textContent = kicker; $('story-name').textContent = name; box.innerHTML = ''; $('story-race').textContent = race || ''; $('story-race').classList.remove('show');
  scr.classList.remove('story-screen-in'); on('story-screen', true); $('fade').classList.remove('on');
  let skip = false; const onSkip = (e) => { if (e.type === 'keydown' && !['Space', 'Enter', 'Escape'].includes(e.code)) return; skip = true; audio.stopVoice(); e.preventDefault && e.preventDefault(); };
  addEventListener('pointerdown', onSkip); addEventListener('keydown', onSkip);
  const wait = (ms) => new Promise((r) => { const t = setTimeout(r, ms); const iv = setInterval(() => { if (skip) { clearTimeout(t); clearInterval(iv); r(); } }, 40); setTimeout(() => clearInterval(iv), ms + 60); });
  try {
    await nextFrames(2); scr.classList.add('story-screen-in'); await wait(fast ? 0 : 1100);
    for (const [who, text, vid] of lines) {
      const el = document.createElement('div'); el.className = 'story-line'; el.innerHTML = (who ? `<b>${who}</b>` : '') + '<span></span><i class="caret"></i>'; box.appendChild(el);
      const span = el.querySelector('span'), vlen = vid ? audio.voiceLength(vid) : 0;
      let vdone = true; if (vlen && audio.voiceOn) { vdone = false; audio.playVoice(vid).then(() => { vdone = true; }); }          // the line is spoken while it types; the typing is paced to the clip
      const per = vdone ? 26 : Math.max(14, (vlen * 1000 * 0.9) / Math.max(1, text.length));
      if (fast) span.textContent = text;
      else for (let k = 1; k <= text.length; k++) { span.textContent = text.slice(0, k); if (skip) { span.textContent = text; break; } if (vdone && k % 3 === 0) audio.play('tick'); await wait(per); }
      span.textContent = text; while (!vdone && !skip) await wait(60);                                                                 // let the voice finish unless skipped
      if (skip) audio.stopVoice();
      el.querySelector('.caret').remove(); skip = false; await wait(fast ? 0 : 700);
    }
    if (race) { $('story-race').classList.add('show'); skip = false; await wait(fast ? 0 : 1400); }
  } finally { removeEventListener('pointerdown', onSkip); removeEventListener('keydown', onSkip); }
  $('fade').classList.add('on'); await sleep(reducedNow() ? 0 : 420); on('story-screen', false); scr.classList.remove('story-screen-in');
}
const playStory = (i, ch, mode = 'eight') => playScene({ portrait: PORTRAITS[i], kicker: `CHAPTER ${i + 1} OF ${CHAPTERS.length}${mode === 'eight' ? '' : ' · ' + MODE_LABEL[mode]}`, name: ch.rival.toUpperCase(), lines: SCENES[i].map(([w, t], k) => [w, t, 's' + i + (k ? 'r' : 'n')]).concat(ch.hard ? [['', HARD_SCENE_TAG, 'hard']] : []), race: `${ch.venue.toUpperCase()} · ${mode === 'challenge' ? CHALLENGES[i].name.toUpperCase() + ' · ' : ''}FIRST TO ${ch.raceTo}` });
const playEpilogue = () => playScene({ emblem: true, kicker: 'THE CAMPAIGN', name: 'THE LEAGUE IS YOURS', lines: EPILOGUE.map((t, k) => ['', t, 'e' + k]), race: '' });
function refreshMidnight() { const b = $('menu-midnight'); if (b) b.classList.toggle('hidden', !(hostedPlaytest || mrState.isUnlocked(campaign))); }
function refreshMenuCampaign() {
  refreshMidnight();
  const el = $('menu-campaign-sub'); if (!el) return;
  el.textContent = campaign.complete ? `${campaign.badgeCount} / ${campaign.badgeTotal} BADGES` : campaign.started ? `CHAPTER ${campaign.current + 1}` : 'NEW';
}
/** A camera path for a sideways slide along the wall: out from the wall and a touch up in the middle, so it arcs instead of sliding flat. */
const wallVia = (name) => { const a = world.persp.position, b = VIEWS[name].pos; return [(a.x + b[0]) / 2, Math.max(a.y, b[1]) + 0.12, (a.z + b[2]) / 2 - 0.6]; };
function buildCampHits() {
  const box = $('camp-hits'); if (box.children.length) return;
  CHAPTERS.forEach((ch, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'camp-hit'; b.dataset.i = i; b.setAttribute('aria-label', `Chapter ${i + 1}: ${ch.title}`); b.addEventListener('click', () => { if ($('campaign-screen').classList.contains('on')) flow.focusChapter(i); }); box.appendChild(b); });
}
function placeCampHits() {
  if (!world || !$('campaign-screen').classList.contains('on')) { campHitsRaf = 0; return; }
  const hits = $('camp-hits').children, st = campStates();
  for (let i = 0; i < hits.length; i++) {
    const r = world.campaign.rect(i, (v) => world.project(v)), h = hits[i];
    h.style.left = r.x + 'px'; h.style.top = r.y + 'px'; h.style.width = r.w + 'px'; h.style.height = r.h + 'px';
    h.classList.toggle('sel', campMode === 'focus' && campSel === i); h.classList.toggle('locked', st[i] === 'locked'); h.style.display = r.w < 12 ? 'none' : '';
  }
  campHitsRaf = requestAnimationFrame(placeCampHits);
}
const SHELF_NAME = { eight: '8-BALL', nine: '9-BALL', challenge: 'CHALLENGE', eightHard: '8-BALL HARD', nineHard: '9-BALL HARD' };
let shelf3d = null, shelfFallback = false, shelfRaf = 0, shelfLast = 0, shelfHideAt = 0, shelfHover = null, shelfLocked = {};
function ensureShelf3d() {
  if (shelf3d || shelfFallback) return;
  try { shelf3d = new Shelf3D($('sh-canvas')); } catch (e) { console.warn('shelf 3D unavailable, using flat art', e); shelfFallback = true; $('sh-canvas').style.display = 'none'; }
}
function shelfTick(now) {
  const shown = $('camp-shelf').classList.contains('show');
  if (!shown && now - shelfHideAt > 800) { shelfRaf = 0; return; }
  shelfRaf = requestAnimationFrame(shelfTick);
  if (!shelf3d || document.hidden) return;
  const cv = $('sh-canvas'), cr = cv.getBoundingClientRect(), rects = {}, done = {};
  document.querySelectorAll('.sh-item').forEach((b) => { const r = b.querySelector('.sh-art').getBoundingClientRect(); rects[b.dataset.mode] = { x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height }; done[b.dataset.mode] = b.classList.contains('done'); });
  const dt = shelfLast ? (now - shelfLast) / 1000 : 0.016; shelfLast = now;
  shelf3d.frame({ width: cr.width, height: cr.height, rects, pick: campPick, hover: shelfHover, locked: shelfLocked, done, dt });
}
function startShelf() { ensureShelf3d(); if (!shelfRaf) { shelfLast = 0; shelfRaf = requestAnimationFrame(shelfTick); } }
function hideCampPanels() { $('camp-card').classList.remove('show'); if ($('camp-shelf').classList.contains('show')) shelfHideAt = performance.now(); $('camp-shelf').classList.remove('show'); }
/** Fill the shelf for the open chapter: five items, their checks and locks, the picked one underlined, and what PLAY will do. */
function paintShelf() {
  const i = campSel, ch = CHAPTERS[i], st = campaign.state(i), box = $('sh-items');
  if (box.dataset.i !== String(i)) {                                     // first paint of this chapter: build the five items
    box.dataset.i = String(i);
    box.innerHTML = MODES.map((m) => `<button type="button" class="sh-item" data-mode="${m}"><span class="sh-art"></span><span class="sh-name"></span><span class="sh-sub"></span></button>`).join('');
    box.querySelectorAll('.sh-item').forEach((b) => { b.addEventListener('click', () => flow.pickMode(b.dataset.mode)); b.addEventListener('mouseenter', () => { shelfHover = b.dataset.mode; }); b.addEventListener('mouseleave', () => { if (shelfHover === b.dataset.mode) shelfHover = null; }); });
  }
  box.querySelectorAll('.sh-item').forEach((b) => {
    const m = b.dataset.mode, ok = campaign.available(i, m), done = campaign.has(i, m), need = campaign.waitingFor(i, m);
    const locked = !ok; b.classList.toggle('locked', locked); b.classList.toggle('done', done); b.classList.toggle('sel', m === campPick && ok); b.setAttribute('aria-disabled', locked);
    shelfLocked[m] = !!need || st === 'locked';
    if (shelfFallback) { const art = b.querySelector('.sh-art'), key = (locked ? 'L' : 'U') + m; if (art.dataset.k !== key) { art.innerHTML = shelfArt(m, { locked: !!need }); art.dataset.k = key; } }
    b.querySelector('.sh-name').innerHTML = SHELF_NAME[m] + (done ? ' <em class="chk" aria-label="completed">&#10003;</em>' : '');
    b.querySelector('.sh-sub').textContent = m === 'challenge' ? CHALLENGES[i].name.toUpperCase() : need ? `WIN ${SHELF_NAME[need]} TO UNLOCK` : st === 'locked' ? 'LOCKED' : '';
  });
  const ok = campaign.available(i, campPick), playBtn = $('shelf-play');
  playBtn.disabled = !ok; playBtn.textContent = st === 'locked' ? 'LOCKED' : 'PLAY';
  const c = chap(i, campPick), rwText = rewardsFor(i, campPick).map((r) => rewardLabel(r, (id) => cueById(id).name)).join(' + '), earned = campaign.has(i, campPick) ? ' (earned)' : '';
  const pickNote = st === 'locked' ? 'Beat the rival before this one to open the door.'
    : campPick === 'challenge' ? `${CHALLENGES[i].text} · Reward: ${rwText}${earned}`
    : `${gameMode(campPick) === '9ball' ? '9-Ball' : '8-Ball'} · first to ${c.raceTo}${isHard(campPick) ? ' · tougher, and they come armed' : ''} · Reward: ${rwText}${earned}`;
  $('sh-note').textContent = pickNote;
  $('cc-prev').disabled = i === 0; $('cc-next').disabled = i === CHAPTERS.length - 1;
}
function shakeShelfItem(mode) { const b = document.querySelector(`.sh-item[data-mode="${mode}"]`); if (!b) return; b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
/** Fade the panel out, change its words while it is hidden, and bring back the right one: the wall overview, or one chapter's shelf. */
async function showCampCard(mode, i = campSel) {
  const card = $('camp-card'), shelf = $('camp-shelf'); hideCampPanels(); await sleep(card.dataset.ready ? 420 : 0); card.dataset.ready = '1';
  if (mode === 'overview') {
    const cur = Math.min(campaign.current, CHAPTERS.length - 1), st = campStates();
    $('cc-chap').textContent = 'THE CAMPAIGN'; $('cc-state').textContent = `${campBeaten()} OF ${CHAPTERS.length} RIVALS BEATEN`;
    $('cc-title').textContent = campaign.complete ? 'THE LEAGUE IS YOURS' : 'CLIMB THE WALL';
    $('cc-intro').textContent = hostedPlaytest ? 'PLAYTEST: all chapters and match types are open. Earn badges by playing.' : campaign.complete ? 'Every frame is sealed. Pick any rival to earn the badges you are missing.' : 'Beat seven rivals to open new chapters and earn badges.';
    $('cc-pips').innerHTML = st.map((s, k) => `<button type="button" class="cc-chip ${s}${k === cur && !campaign.complete ? ' now' : ''}" data-i="${k}" aria-label="Chapter ${k + 1}: ${CHAPTERS[k].title}"${s === 'locked' ? ' disabled' : ''}><b>${s === 'beaten' ? '&#10003;' : k + 1}</b><small>${campaign.badges(k).filter(Boolean).length}/${MODES.length}</small></button>`).join('');
    $('cc-pips').querySelectorAll('.cc-chip').forEach((b) => b.addEventListener('click', () => flow.focusChapter(Number(b.dataset.i))));
    $('cc-bar').style.width = (100 * campaign.badgeCount / campaign.badgeTotal).toFixed(1) + '%';
    $('cc-badges').innerHTML = `<b>${campaign.badgeCount}</b> OF ${campaign.badgeTotal} BADGES`;
    const b = $('cc-begin'); b.textContent = campaign.complete ? 'REVISIT THE FINAL' : campaign.started ? `CONTINUE · CHAPTER ${cur + 1}` : 'BEGIN THE CAMPAIGN'; b.disabled = false; b.dataset.i = cur;
    card.classList.add('show');
  } else {
    const ch = CHAPTERS[i], st = campaign.state(i);
    $('sh-title').textContent = ch.title.toUpperCase();
    $('sh-sub').textContent = `${ch.rival.toUpperCase()} · ${ch.venue.toUpperCase()}`;
    $('camp-shelf').classList.toggle('locked', st === 'locked');
    ensureShelf3d(); paintShelf(); shelf.classList.add('show'); startShelf();
  }
}
/** The powers for a campaign match: the player's own loadout, and the rival's signature powers. */
function campaignPowers(ch) {
  // The campaign always plays with powers (the Power Rules toggle is for Play): you bring your equipped cue's, and the rival brings
  // their signature ones, but only once you have powers of your own, so an early player is never out-gunned
  const mine = myPowers();
  return [mine, mine.length ? ch.powers.map((p) => ({ ...p })) : []];
}

// ------------------------------------------------------------------ canvas input (gameplay)
const canvas = scene.canvas;
const pt = (e) => scene.toWorld(e.clientX, e.clientY);
const opts = (e) => ({ shift: e.shiftKey, touch: e.pointerType !== 'mouse' });
let aim3dX = null, aimPX = null;
// 3D aim: the mouse is locked to the game (Pointer Lock), so turning never stops at the edge of the screen. Esc (or the browser) frees it; clicking the table locks it again.
// Where locking is not allowed, moving the mouse into the left or right edge keeps turning, so it cannot run out of room either.
function lock3d() {
  if (!canvas.requestPointerLock || document.pointerLockElement === canvas) return;
  const again = () => { try { canvas.requestPointerLock(); } catch (e) { /* not allowed here: the edge turning below takes over */ } };
  try { const r = canvas.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(again); } catch (e) { again(); }
}
function unlock3d() { if (document.pointerLockElement) document.exitPointerLock(); }
let lockBlocked = false;
document.addEventListener('pointerlockchange', () => { hud.coach(game); });
document.addEventListener('pointerlockerror', () => { lockBlocked = true; hud.coach(game); });
let edgeT = 0;
function edgeTurn(t) {
  requestAnimationFrame(edgeTurn); const dt = Math.min(0.05, (t - edgeT) / 1000); edgeT = t;
  if (!game.running || !game.view3d || document.pointerLockElement || aimPX == null || game.charging || game.paused) return;
  const w = innerWidth, z = w * 0.13; let k = 0;
  if (aimPX < z) k = -(1 - Math.max(0, aimPX) / z); else if (aimPX > w - z) k = (Math.min(w, aimPX) - (w - z)) / z;
  if (k) game.aimDrag(k * 620 * dt, false);
}
requestAnimationFrame(edgeTurn);
canvas.addEventListener('pointermove', (e) => {
  if (!game.running || game.paused) return;
  if (game.view3d) {
    aimPX = e.clientX;
    const dx = e.pointerType === 'mouse' ? e.movementX : (aim3dX == null ? 0 : e.clientX - aim3dX); aim3dX = e.clientX;
    if (e.pointerType === 'mouse' || e.buttons) game.aimDrag(dx, e.shiftKey);
    if (e.pointerType === 'mouse' && world && document.pointerLockElement && !game.charging) world.tuneAim3D(-e.movementY * 0.0007);          // up lifts the camera over the ball, down drops it low
    return;
  }
  const p = pt(e); game.pointerMove(p.x, p.y, opts(e));
});
canvas.addEventListener('pointerdown', (e) => {
  if (!game.running || game.paused) return;
  if (!document.pointerLockElement) { try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* the browser refused (a locked or already released pointer): the events still arrive */ } }          // a locked mouse cannot be captured, and does not need to be
  if (game.view3d) {                                         // 3D aim view: the mouse turns the aim by moving, holding the button charges, releasing shoots
    aim3dX = e.clientX; game.audio.unlock();
    if (e.pointerType === 'mouse' && canvas.requestPointerLock && !lockBlocked && !document.pointerLockElement && e.button === 0) { lock3d(); return; }          // the click that locks the mouse does not start a shot
    if (e.button === 2) game.cancelCharge(); else if (e.pointerType === 'mouse' && game.canAct) game.chargeStart('mouse');
    return;
  }
  const p = pt(e); game.pointerMove(p.x, p.y, opts(e)); game.pointerDown(p.x, p.y, e.button, opts(e));
});
canvas.addEventListener('pointerup', (e) => game.pointerUp(opts(e)));
canvas.addEventListener('pointercancel', (e) => game.pointerUp(opts(e)));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { if (!game.running || game.paused) return; e.preventDefault(); if (game.view3d && world) { const k = Math.max(-90, Math.min(90, e.deltaY)); world.tuneAim3D(k * 0.0005, k * 0.001); return; }          /* scroll (wheel or trackpad): out and up, or back in and down */
  game.nudgeAim(Math.sign(e.deltaY) * (e.shiftKey ? 0.0008 : 0.004)); }, { passive: false });

addEventListener('keydown', (e) => {
  if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.key !== 'Escape') return;
  if ($('campaign-screen').classList.contains('on')) {                                   // the campaign wall: arrows move between chapters, Enter begins, Escape steps back
    if (flow.busy) return;
    if (e.key === 'Escape') { flow.campaignToMenu(); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { flow.focusChapter(campMode === 'focus' ? campSel + 1 : Math.min(campaign.current, CHAPTERS.length - 1)); e.preventDefault(); }
    else if (e.key === 'ArrowLeft') { flow.focusChapter(campMode === 'focus' ? campSel - 1 : Math.min(campaign.current, CHAPTERS.length - 1)); e.preventDefault(); }
    else if (e.key === 'Enter') { const b = campMode === 'focus' ? $('shelf-play') : $('cc-begin'); if (!b.disabled) b.click(); e.preventDefault(); }
    return;
  }
  if ($('trophy-screen').classList.contains('on')) {                                      // the Trophy Room: arrows turn to the next wall, Escape steps back
    if (flow.busy) return;
    if (e.key === 'Escape') { trophyFocus ? flow.trophyUnfocus() : flow.closeTrophyRoom(); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { flow.trophyGoWall(wallStep(1)); e.preventDefault(); } else if (e.key === 'ArrowLeft') { flow.trophyGoWall(wallStep(-1)); e.preventDefault(); }
    return;
  }
  if (e.key === 'Escape') {
    if ($('credits-screen').classList.contains('on')) { on('credits-screen', false); return; }
    if ($('settings-screen').classList.contains('on')) { closeSettings(); return; }
    if (game.charging) { game.cancelCharge(); return; }
    if ($('locker-screen').classList.contains('on')) { on('locker-screen', false); renderCues(); return; }
    if ($('career-screen').classList.contains('on')) { flow.closeCareer(); return; }
    if ($('cues-screen').classList.contains('on')) { flow.closeCues(); return; }
    if ($('diff-screen').classList.contains('on')) { flow.diffBack(); return; }
    if ($('powers-screen').classList.contains('on')) { flow.powersBack(); return; }
    if ($('select-screen').classList.contains('on')) { flow.selectBack(); return; }
    if ($('players-screen').classList.contains('on')) { flow.playersToMenu(); return; }
    if (game.paused) { flow.closePause(); return; }
    flow.openPause(); return;
  }
  if (!game.running || game.paused) return;
  const fine = e.shiftKey ? 0.0006 : 0.003;
  if (game.view3d && world && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown')) { const d = (e.key === 'ArrowUp' || e.key === 'PageUp') ? -1 : 1; world.tuneAim3D(d * -0.02, d * -0.045); e.preventDefault(); }          // 3D view: Up = out and above, Down = back in
  else if (e.key === 'ArrowLeft') { game.nudgeAim(fine); e.preventDefault(); }
  else if (e.key === 'ArrowRight') { game.nudgeAim(-fine); e.preventDefault(); }
  else if ((e.key === ' ' || e.key === 'Enter') && game.phase === 'place') { game.acceptPlacement(); e.preventDefault(); }
  else if (e.key === ' ' && !e.repeat) { game.chargeStart('key'); e.preventDefault(); }
  else if (game.view3d && /^[wWsSaAdD]$/.test(e.key)) { const st = e.shiftKey ? 0.03 : 0.1, k = e.key.toLowerCase(); game.nudgeEnglish(k === 'a' ? -st : k === 'd' ? st : 0, k === 'w' ? -st : k === 's' ? st : 0); e.preventDefault(); }       // 3D view: W / S = top / draw, A / D = left / right
  else if (e.key === 'c' || e.key === 'C') game.chalkUp();
  else if ((e.key === 'z' || e.key === 'Z') && !e.repeat && !game.view3d) { toggleZoom(); e.preventDefault(); }
  else if ((e.key === 'v' || e.key === 'V') && !e.repeat) { flow.toggleAim3D(); e.preventDefault(); }
  else if (['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) { const ps = game.powers[game.owner - 1], sl = ps && ps.slots[+e.key - 1]; if (sl) { if (sl.id === 'second') game.useRewind(); else game.armPower(sl.id); } }
  else if (e.key === 'r' || e.key === 'R') game.useRewind();
  else if ((e.key === 'p' || e.key === 'P') && !e.repeat) game.togglePushOut();
});
addEventListener('keyup', (e) => { if (e.key === ' ' && game.charging && game.chargeSource === 'key') game.chargeEnd(); });
addEventListener('blur', () => { if (game.charging) game.cancelCharge(); });

// ------------------------------------------------------------------ boot: build everything while the loading screen shows
document.querySelectorAll('.sel-card').forEach((c) => { const sel = c.dataset.mode === settings.get('mode'); c.classList.toggle('selected', sel); });
if (world) world.setCueFinish(progress.lookFor(progress.cue));
applyLooks();
if (world) world.onVenueEvent = (k) => audio.venueEvent(k);
try { const t = renderCardThumbs(); $('thumb-8').src = t.eight; $('thumb-9').src = t.nine; } catch (err) { console.warn('card art unavailable', err); }
try { const t = renderPowerThumbs(); $('pthumb-off').src = t.off; $('pthumb-on').src = t.on; } catch (err) { console.warn('power card art unavailable', err); }
await tick();
relayout();
if (world) {
  for (const a of [...ARENAS, ...CAMPAIGN_ARENAS]) { world.ensureVenue(a.id); await tick(); }          // every room, built up front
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
$('rw-ico').innerHTML = powerIcon('second', 38);
window.__app = { get world() { return world; }, clips, get campRun() { return campRun; }, set campRun(v) { campRun = v; }, audio, flow, cam, settings, relayout, positionBoardUI, flowState, game, ready: false };

/** The menu reveal used on first open and on every return from a match: menu controls fade in as the camera settles into the menu framing. */
async function menuIntro() {
  const menu = $('menu-screen');
  const animated = !reducedNow();
  menu.classList.toggle('intro', animated);
  on('menu-screen', true);
  moveUnderline(firstItem());
  if (world && animated) await world.goTo('menu', { duration: 2.8 });
  else cam.cut('menu');
  currentView = 'menu';
  menu.classList.remove('intro');
}

async function enterMenu() {
  await nextFrames(3);                                    // a couple of frames of the first room before the reveal
  const menu = $('menu-screen');
  const animated = !reducedNow();
  if (world) world.canvas.style.visibility = '';          // the live scene (already showing the menu's first frame) is revealed under the loading still
  $('loading').classList.add('done');                     // the loading screen fades straight into the menu's own entrance (no title animation in between)
  menu.classList.toggle('intro', animated);
  on('menu-screen', true);
  moveUnderline(firstItem());
  if (world && animated) await world.goTo('menu', { duration: 2.8 });
  else { cam.cut('menu'); }
  currentView = 'menu';
  menu.classList.remove('intro');
  setTimeout(() => $('loading') && $('loading').remove(), 1200);
  applyCalm(); applyAccess(); refreshContinue();
  window.__app.ready = true;
}
enterMenu();
