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
