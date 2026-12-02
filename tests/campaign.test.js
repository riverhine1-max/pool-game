import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignProgress } from '../src/progress/campaign.js';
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

test('progress: one chapter at a time, in order, saved', () => {
  const st = memory(), c = new CampaignProgress(st);
  assert.equal(c.current, 0); assert.deepEqual([0, 1, 6].map((i) => c.state(i)), ['current', 'locked', 'locked']);
  assert.equal(c.win(3), false, 'a locked chapter cannot be beaten');
  assert.equal(c.win(0), true); assert.equal(c.current, 1); assert.equal(c.state(0), 'beaten');
  const again = new CampaignProgress(st); assert.equal(again.current, 1, 'it survives a reload');
  for (let i = 1; i < CHAPTER_COUNT; i++) c.win(i);
  assert.ok(c.done && c.current === CHAPTER_COUNT);
  c.reset(); assert.equal(c.current, 0);
});

test('progress: a corrupt or out-of-order save is repaired', () => {
  const st = memory(); st.setItem('explodingpool.campaign.v1', JSON.stringify({ v: 1, beaten: [true, false, true, true], tries: [] }));
  const c = new CampaignProgress(st); assert.deepEqual(c.beaten.slice(0, 4), [true, false, false, false]);
  const bad = memory(); bad.setItem('explodingpool.campaign.v1', '{not json'); assert.equal(new CampaignProgress(bad).current, 0);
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
import { CHAPTER_REWARDS, CLOTHS, TITLES, TROPHIES, clothById } from '../src/campaign/rewards.js';
import { CUES, cueById } from '../src/progress/data.js';

test('rewards: every chapter pays a cue, a title and a trophy; four chapters also pay a cloth; nothing touches the cue ball', () => {
  assert.equal(CHAPTER_REWARDS.length, 7);
  CHAPTER_REWARDS.forEach((list, i) => {
    assert.equal(list.filter((r) => r.kind === 'cue').length, 1); assert.equal(list.filter((r) => r.kind === 'title').length, 1); assert.equal(list.filter((r) => r.kind === 'trophy').length, 1);
    for (const r of list) { assert.ok(['cue', 'cloth', 'title', 'trophy'].includes(r.kind), r.kind); }
    const cue = cueById(list.find((r) => r.kind === 'cue').id); assert.equal(cue.reward, i + 1, 'the cue knows which chapter pays it');
  });
  assert.deepEqual(CHAPTER_REWARDS.map((l) => l.some((r) => r.kind === 'cloth')), [false, true, false, true, false, true, true]);
  assert.equal(CUES.filter((c) => c.reward).length, 7); assert.equal(TITLES.length, 7); assert.equal(TROPHIES.length, 7);
  for (const c of CLOTHS.filter((c) => c.id !== 'house')) { assert.equal(c.cloth.length, 3); assert.ok(CHAPTER_REWARDS[c.chapter - 1].some((r) => r.kind === 'cloth' && r.id === c.id), c.id); }
  assert.equal(clothById('nope').id, 'house');
});

test('rewards: a first win pays out once, shows up as owned, survives a reload, and a campaign cue can be equipped', () => {
  const st = memory(), p = new Progress(st);
  assert.equal(p.cueUnlocked('lucky'), false); assert.equal(p.equipCue('lucky'), false); assert.equal(p.equipCloth('burgundy'), false);
  const first = p.grantChapter(1);
  assert.deepEqual(first.map((r) => r.kind).sort(), ['cloth', 'cue', 'title', 'trophy']);
  assert.deepEqual(p.grantChapter(1), [], 'beating it again pays nothing');
  assert.ok(p.cueUnlocked('lucky') && p.owns('cloth', 'burgundy') && p.owns('title', 'lucky') && p.owns('trophy', 2));
  assert.equal(p.equipCue('lucky'), true); assert.equal(p.equipCloth('burgundy'), true); assert.equal(p.campaignTitle, 'Lucky');
  const again = new Progress(st);                                  // reloaded from storage
  assert.equal(again.cue, 'lucky'); assert.equal(again.cloth, 'burgundy'); assert.ok(again.cueUnlocked('lucky')); assert.equal(again.campaignTitle, 'Lucky');
  p.grantChapter(0); assert.equal(p.campaignTitle, 'Lucky', 'the best (latest chapter) title shows');
  p.grantChapter(6); assert.equal(p.campaignTitle, 'World Champion');
});

test('rewards: a save that names a cue or cloth it does not own is repaired, and an unknown reward is dropped', () => {
  const st = memory(); st.setItem('explodingpool.progress.v1', JSON.stringify({ v: 1, xp: 0, cue: 'comet', cloth: 'ember', owned: { cues: ['nope', 'petes'], cloths: ['violet', 'x'], titles: ['regular'], trophies: [1, 99] } }));
  const p = new Progress(st);
  assert.equal(p.cue, 'maple'); assert.equal(p.cloth, 'house');
  assert.deepEqual(p.data.owned.cues, ['petes']); assert.deepEqual(p.data.owned.cloths, ['violet']); assert.deepEqual(p.data.owned.trophies, [1]);
});

test('campaign cues have a free power slot that works like the Classic Maple\'s', () => {
  const p = new Progress(memory()); p.setLevelForTesting(25); p.grantChapter(4);
  assert.equal(p.equipCue('angle'), true);
  assert.deepEqual(p.activePowers('angle').map((x) => x.id), ['explosion'], 'the first unlocked power fills a fresh slot, nothing is built in');
  assert.equal(p.setLoadout('angle', 'pull'), true); assert.deepEqual(p.activePowers('angle').map((x) => [x.id, x.builtIn]), [['pull', false]]);
  assert.equal(p.setLoadout('angle', null), true); assert.deepEqual(p.activePowers('angle'), []);
  const q = new Progress(memory()); q.setLevelForTesting(25); assert.equal(q.setLoadout('comet', 'explosion'), true, 'the slot can be set even before the cue is earned, but the cue itself stays locked');
  assert.equal(q.cueUnlocked('comet'), false);
});
