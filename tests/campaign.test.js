import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignProgress, MODES, isHard, gameMode } from '../src/progress/campaign.js';
import { CHAPTERS, CHAPTER_COUNT } from '../src/campaign/chapters.js';
import { PORTRAITS } from '../src/campaign/portraits.js';

const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test('seven chapters: two Rookie, two Hustler, two Elite, one World Champ, each with a portrait and a longer race as it climbs', () => {
  assert.equal(CHAPTER_COUNT, 7); assert.equal(PORTRAITS.length, 7);
  assert.deepEqual(CHAPTERS.map((c) => c.difficulty), ['easy', 'easy', 'medium', 'medium', 'hard', 'hard', 'impossible']);
  assert.deepEqual(CHAPTERS.map((c) => c.raceTo), [3, 3, 4, 4, 5, 5, 7]);
  assert.equal(CHAPTERS.filter((c) => c.powers.length).length, 3); assert.equal(CHAPTERS[6].powers.length, 2);
  for (const p of PORTRAITS) assert.ok(p.startsWith('data:image/webp;base64,'));
});

test('progress: one chapter at a time, in order, saved; either standard match clears a chapter', () => {
  const st = memory(), c = new CampaignProgress(st);
  assert.equal(c.current, 0); assert.deepEqual([0, 1, 6].map((i) => c.state(i)), ['current', 'locked', 'locked']);
  assert.deepEqual(c.win(3, 'eight'), { first: false, cleared: false }, 'a locked chapter cannot be beaten');
  assert.deepEqual(c.win(0, 'nine'), { first: true, cleared: true }, 'a 9-Ball win clears the chapter too'); assert.equal(c.current, 1); assert.equal(c.state(0), 'beaten');
  assert.deepEqual(c.win(0, 'eight'), { first: true, cleared: false }, 'the second standard match is a new badge but the chapter was already clear');
  assert.deepEqual(c.win(0, 'eight'), { first: false, cleared: false }, 'a repeat win pays nothing new');
  const again = new CampaignProgress(st); assert.equal(again.current, 1, 'it survives a reload'); assert.ok(again.has(0, 'nine') && again.has(0, 'eight'));
  for (let i = 1; i < CHAPTER_COUNT; i++) c.win(i, 'eight');
  assert.ok(c.complete && c.current === CHAPTER_COUNT);
  c.reset(); assert.equal(c.current, 0); assert.equal(c.badgeCount, 0);
});

test('progress: a corrupt or out-of-order save is repaired', () => {
  const st = memory(); st.setItem('explodingpool.campaign.v1', JSON.stringify({ v: 1, beaten: [true, false, true, true], tries: [] }));
  const c = new CampaignProgress(st); assert.deepEqual(c.beaten.slice(0, 4), [true, false, false, false]);
  const bad = memory(); bad.setItem('explodingpool.campaign.v1', '{not json'); assert.equal(new CampaignProgress(bad).current, 0);
  const odd = memory(); odd.setItem('explodingpool.campaign.v1', JSON.stringify({ v: 2, done: [{ eightHard: true }, { eight: true }, { nine: true, nineHard: true }], tries: [] }));
  const o = new CampaignProgress(odd); assert.equal(o.has(0, 'eightHard'), false, 'a Hard badge needs its standard win'); assert.equal(o.cleared(1), false, 'chapter 2 cannot be clear while chapter 1 is not'); assert.equal(o.cleared(2), false);
});

test('the five matches: both standard ones open with the chapter, Hard ones need their own standard win, the challenge is always open', () => {
  const c = new CampaignProgress(memory());
  assert.deepEqual(MODES.map((m) => c.available(0, m)), [true, true, true, false, false]); assert.equal(c.waitingFor(0, 'nineHard'), 'nine'); assert.equal(c.waitingFor(0, 'eightHard'), 'eight');
  assert.deepEqual(MODES.map((m) => c.available(1, m)), [false, false, false, false, false], 'a locked chapter offers nothing');
  assert.equal(c.win(0, 'eightHard').first, false, 'locked Hard match cannot be won');
  c.win(0, 'eight'); assert.equal(c.available(0, 'eightHard'), true); assert.equal(c.available(0, 'nineHard'), false, 'the 9-Ball Hard match still waits for 9-Ball');
  c.win(0, 'eightHard'); assert.deepEqual(c.badges(0), [true, false, false, true, false]); assert.equal(c.badgeTotal, 35);
  assert.equal(c.available(0, 'eight'), true, 'completed matches stay playable'); assert.equal(c.available(1, 'nine'), true, 'the next chapter opened');
  assert.equal(isHard('nineHard'), true); assert.equal(gameMode('nine'), '9ball'); assert.equal(gameMode('eightHard'), '8ball');
  const ch = chapterFor(2, true, true); assert.equal(ch.raceTo, CHAPTERS[2].raceTo, 'Hard adds a rack, 9-Ball takes one off'); assert.ok(ch.hard && ch.nine);
});

test('saves from the first campaign are carried over: a win is an 8-Ball badge, a Hard run an 8-Ball Hard badge, the challenge flag the Challenge badge', () => {
  const st = memory(); st.setItem('explodingpool.campaign.v1', JSON.stringify({ v: 1, beaten: [1, 1, 1, 1, 1, 1, 1], hardBeaten: [1, 1, 0, 0, 0, 0, 0], bonus: [1, 0, 0, 0, 0, 0, 0], hardMode: true, tries: [2], epilogueSeen: true }));
  const c = new CampaignProgress(st); assert.ok(c.complete && c.epilogueSeen);
  assert.deepEqual(c.badges(0), [true, false, true, true, false]); assert.deepEqual(c.badges(1), [true, false, false, true, false]); assert.deepEqual(c.badges(2), [true, false, false, false, false]);
  assert.equal(JSON.parse(st.getItem('explodingpool.campaign.v1')).v, 1, 'nothing is rewritten until the player earns something');
  c.win(2, 'nine'); assert.equal(JSON.parse(st.getItem('explodingpool.campaign.v1')).v, 2);
});

import { ARENAS, CAMPAIGN_ARENAS, arenaById } from '../src/world/arenas.js';

test('every chapter plays in its own room; the campaign rooms are separate from the four difficulty rooms', () => {
  assert.equal(ARENAS.length, 4);
  assert.deepEqual(CAMPAIGN_ARENAS.map((a) => a.id).sort(), ['backroom', 'bowling', 'cornerbar', 'rooftop']);
  assert.deepEqual(CHAPTERS.map((c) => c.arena), ['walnut', 'cornerbar', 'backroom', 'bowling', 'prohall', 'rooftop', 'arena']);
  assert.equal(new Set(CHAPTERS.map((c) => c.arena)).size, 7);                       // seven chapters, seven different rooms
  for (const c of CHAPTERS) { const a = arenaById(c.arena); assert.equal(a.id, c.arena, c.arena); assert.equal(a.difficulty, c.difficulty, c.arena + ' keeps the chapter difficulty'); }
  for (const a of CAMPAIGN_ARENAS) { assert.equal(a.cloth.length, 3); assert.ok(a.caption && a.tier && a.keyColor != null); assert.ok(!ARENAS.some((x) => x.id === a.id)); }
});

import { Progress } from '../src/progress/progress.js';
import { MODE_REWARDS, rewardsFor, earnOf, CLOTHS, TITLES, TROPHIES, clothById } from '../src/campaign/rewards.js';
import { CUES, cueById } from '../src/progress/data.js';

test('rewards: each chapter pays 1 for 8-Ball, 1 for 9-Ball, 2 for the Challenge and 2 for each Hard match; every cosmetic is paid exactly once; nothing touches the cue ball', () => {
  assert.equal(MODE_REWARDS.length, 7);
  const seen = new Set();
  MODE_REWARDS.forEach((m, i) => {
    assert.deepEqual(Object.keys(m).sort(), ['challenge', 'eight', 'eightHard', 'nine', 'nineHard']);
    assert.deepEqual([m.eight.length, m.nine.length, m.challenge.length, m.eightHard.length, m.nineHard.length], [1, 1, 2, 2, 2], 'chapter ' + (i + 1));
    assert.equal(m.eight[0].kind, 'cue', 'the 8-Ball win pays the rival\'s cue'); assert.equal(cueById(m.eight[0].id).reward, i + 1, 'the cue knows which chapter pays it');
    for (const l of Object.values(m)) for (const r of l) { assert.ok(['cue', 'cloth', 'title', 'rail', 'hardware', 'ballset', 'chalk'].includes(r.kind), r.kind); const k = r.kind + ':' + r.id; assert.ok(!seen.has(k), 'paid twice: ' + k); seen.add(k); }
  });
  const everything = [...CUES.filter((c) => c.reward).map((c) => 'cue:' + c.id), ...TITLES.map((t) => 'title:' + t.id), ...Object.entries(LOOKS).flatMap(([cat, d]) => d.options.filter((o) => o.id !== 'house').map((o) => cat + ':' + o.id))];
  assert.deepEqual(everything.filter((k) => !seen.has(k)), [], 'every cosmetic can be earned'); assert.equal(seen.size, 56);
  assert.equal(TROPHIES.length, 7); for (const c of CLOTHS.slice(1)) assert.equal(c.cloth.length, 3);
  assert.equal(clothById('nope').id, 'house');
  assert.equal(titleHeight('legend') > titleHeight('hustler'), true, 'later titles outrank earlier ones'); assert.deepEqual(earnOf('rail', 'maple'), { chapter: 3, mode: 'eightHard' });
  assert.deepEqual(rewardsFor(0, 'nine'), [{ kind: 'title', id: 'rookie' }]);
});
function titleHeight(id) { return TITLES.findIndex((t) => t.id === id); }

test('rewards: a first win pays out once, shows up as owned, survives a reload, and a campaign cue can be equipped', () => {
  const st = memory(), p = new Progress(st);
  assert.equal(p.cueUnlocked('lucky'), false); assert.equal(p.equipCue('lucky'), false); assert.equal(p.equipCloth('burgundy'), false);
  const first = p.grantMode(1, 'eight', { cleared: true });
  assert.deepEqual(first.map((r) => r.kind).sort(), ['cue', 'trophy']);
  assert.deepEqual(p.grantMode(1, 'eight', { cleared: true }), [], 'beating it again pays nothing');
  assert.deepEqual(p.grantMode(1, 'nine').map((r) => r.id), ['barfly'], 'the 9-Ball win pays its own reward, and no second trophy');
  assert.equal(p.grantMode(1, 'eightHard').length, 2); assert.equal(p.grantMode(1, 'nineHard').length, 2);
  assert.ok(p.cueUnlocked('lucky') && p.owns('cloth', 'navy') && p.owns('title', 'lucky') && p.owns('trophy', 2));
  assert.equal(p.equipCue('lucky'), true); assert.equal(p.equipCloth('navy'), true); assert.equal(p.campaignTitle, 'Lucky');
  const again = new Progress(st);
  assert.equal(again.cue, 'lucky'); assert.equal(again.cloth, 'navy'); assert.ok(again.cueUnlocked('lucky')); assert.equal(again.campaignTitle, 'Lucky');
  p.grantMode(6, 'nineHard'); assert.equal(p.campaignTitle, 'Legend', 'the highest title earned shows');
});

test('rewards: an old campaign save is made whole under the new lists', () => {
  const p = new Progress(memory()), c = new CampaignProgress(memory());
  c.win(0, 'eight'); c.win(0, 'nine'); c.win(1, 'eight'); c.win(1, 'eightHard');
  p.syncCampaign(c);
  for (const [i, mode] of [[0, 'eight'], [0, 'nine'], [1, 'eight'], [1, 'eightHard']]) for (const r of rewardsFor(i, mode)) assert.ok(p.owns(r.kind, r.id), `${r.kind}:${r.id}`);
  assert.ok(p.owns('trophy', 1) && p.owns('trophy', 2)); assert.equal(p.owns('cue', 'twofingers'), false, 'nothing from chapters not won');
});

test('rewards: a save that names a cue or cloth it does not own is repaired, and an unknown reward is dropped', () => {
  const st = memory(); st.setItem('explodingpool.progress.v1', JSON.stringify({ v: 1, xp: 0, cue: 'comet', cloth: 'ember', owned: { cues: ['nope', 'petes'], cloths: ['violet', 'x'], titles: ['regular'], trophies: [1, 99] } }));
  const p = new Progress(st);
  assert.equal(p.cue, 'maple'); assert.equal(p.cloth, 'house');
  assert.deepEqual(p.data.owned.cues, ['petes']); assert.deepEqual(p.data.owned.cloths, ['violet']); assert.deepEqual(p.data.owned.trophies, [1]);
});

test('campaign cues have a free power slot that works like the Classic Maple\'s', () => {
  const p = new Progress(memory()); p.setLevelForTesting(25); p.grantMode(4, 'eight');
  assert.equal(p.equipCue('angle'), true);
  assert.deepEqual(p.activePowers('angle').map((x) => x.id), ['explosion'], 'the first unlocked power fills a fresh slot, nothing is built in');
  assert.equal(p.setLoadout('angle', 'pull'), true); assert.deepEqual(p.activePowers('angle').map((x) => [x.id, x.builtIn]), [['pull', false]]);
  assert.equal(p.setLoadout('angle', null), true); assert.deepEqual(p.activePowers('angle'), []);
  const q = new Progress(memory()); q.setLevelForTesting(25); assert.equal(q.setLoadout('comet', 'explosion'), true, 'the slot can be set even before the cue is earned, but the cue itself stays locked');
  assert.equal(q.cueUnlocked('comet'), false);
});

import { chapterFor, SCENES, EPILOGUE } from '../src/campaign/chapters.js';
import { CHALLENGES, LOOKS, lookOption } from '../src/campaign/rewards.js';

test('Hard matches make every rival tougher and armed', () => {
  CHAPTERS.forEach((ch, i) => { const h = chapterFor(i, true); assert.equal(h.raceTo, ch.raceTo + 1); assert.ok(h.powers.length >= 1, 'every hard rival is armed'); assert.ok(['medium', 'hard', 'impossible'].includes(h.difficulty)); assert.equal(chapterFor(i, false), ch); });
  assert.equal(chapterFor(0, true).difficulty, 'medium'); assert.equal(chapterFor(6, true).difficulty, 'impossible');
});

test('challenges: each chapter has one objective that reads the match stats, pays once, and shows in the collection', () => {
  assert.equal(CHALLENGES.length, 7); assert.equal(SCENES.length, 7); assert.ok(EPILOGUE.length >= 3);
  const none = { shots: 0, hits: 0, pots: 0, bestShot: 0, bestRun: 0, powers: 0, banks: 0, combos: 0 };
  const pass = [{ ...none }, { ...none, banks: 1 }, { ...none, bestRun: 4 }, { ...none, bestShot: 2 }, { ...none, powers: 0 }, { ...none, shots: 10, hits: 7 }, { ...none }];
  CHALLENGES.forEach((c, i) => assert.ok(c.test(pass[i], [3, 0]), c.id + ' passes with its goal met'));
  assert.equal(CHALLENGES[0].test(none, [3, 1]), false, 'losing a rack fails the Clean Sweep'); assert.equal(CHALLENGES[1].test(none, [3, 0]), false); assert.equal(CHALLENGES[5].test({ ...none, shots: 4, hits: 4 }, [3, 0]), false, 'too few shots to count');
  assert.equal(CHALLENGES[4].test({ ...none, powers: 1 }, [3, 0]), false);
  const p = new Progress(memory());
  const r = p.grantChallenge(1, { ...none, banks: 2 }, [3, 1]); assert.ok(r.passed); assert.deepEqual(r.rewards, rewardsFor(1, 'challenge'));
  assert.deepEqual(p.grantChallenge(1, { ...none, banks: 2 }, [3, 1]).rewards, [], 'pays once'); assert.equal(p.grantChallenge(1, none, [3, 1]).passed, false);
  assert.equal(p.equipLook('chalk', 'violet'), true); assert.equal(p.look('chalk'), 'violet'); assert.equal(p.equipLook('chalk', 'rose'), false, 'not earned'); assert.equal(p.equipLook('chalk', 'house'), true);
  assert.equal(p.equipLook('nope', 'x'), false);
  for (const [cat, def] of Object.entries(LOOKS)) for (const o of def.options) if (o.id !== 'house') assert.ok(earnOf(cat, o.id), cat + ' ' + o.id + ' can be earned');
  assert.equal(lookOption('rail', 'nope').id, 'house');
});

import { VOICE } from '../src/audio/voicedata.js';
test('voices: every scene line, hard-mode tag, epilogue line and rival quote has a clip with a sensible length', () => {
  const ids = [...SCENES.flatMap((_, i) => ['s' + i + 'n', 's' + i + 'r']), 'hard', ...EPILOGUE.map((_, k) => 'e' + k), ...CHAPTERS.map((_, i) => 'w' + i)];
  for (const id of ids) { assert.ok(VOICE[id], 'missing clip ' + id); assert.ok(VOICE[id].d > 0.3 && VOICE[id].d < 12, id + ' length'); assert.ok(VOICE[id].src.startsWith('data:audio/mpeg;base64,')); }
  assert.equal(Object.keys(VOICE).length, ids.length, 'no stray clips');
});

import { trophyLayout, trophyInfo, WALL_INFO, MODES5 as TROPHY_MODES } from '../src/world/trophyroom.js';
test('trophy room: 35 match trophies (5 per chapter), 7 rival trophies and the Grand Slam, each with a unique place and name, spread over four walls', () => {
  const slots = trophyLayout();
  assert.equal(slots.length, 43); assert.equal(new Set(slots.map((s) => s.key)).size, 43, 'unique keys');
  const matches = slots.filter((s) => s.kind === 'match'); assert.equal(matches.length, 35);
  for (let i = 0; i < 7; i++) assert.deepEqual(TROPHY_MODES.map((m) => matches.some((s) => s.chapter === i && s.mode === m)), [true, true, true, true, true], 'chapter ' + (i + 1));
  assert.deepEqual([...new Set(slots.map((s) => s.wall))].sort(), ['E', 'N', 'S', 'W']); for (const w of ['N', 'E', 'S', 'W']) assert.ok(WALL_INFO[w].name);
  assert.equal(new Set(slots.map((s) => trophyInfo(s).title)).size, 43, 'every trophy has its own name');
  const spots = new Set(slots.map((s) => `${s.wall}:${s.u}:${s.y}`)); assert.equal(spots.size, 43, 'no two trophies share a niche');
  assert.ok(trophyInfo(matches.find((s) => s.mode === 'challenge')).how.startsWith('PASS THE CHALLENGE'));
});
