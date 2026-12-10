import test from 'node:test';
import assert from 'node:assert/strict';
import { isHostedPlaytest, shouldUnlockPlaytest, playtestStorage, unlockPlaytestRewards } from '../src/progress/playtest.js';
import { Progress } from '../src/progress/progress.js';
import { CampaignProgress, MODES } from '../src/progress/campaign.js';
import { CHAPTER_COUNT } from '../src/campaign/chapters.js';
import { LOOKS, TITLES, TROPHIES } from '../src/campaign/rewards.js';
import { CUES, POWER_IDS, ARENA_LEVELS, MAX_LEVEL } from '../src/progress/data.js';

test('hosted playtest opens all items and modes without marking matches won or changing normal saves', () => {
  const map = new Map();
  const storage = { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v) };
  const normal = new Progress(storage); normal.addXP(20);
  const original = map.get('explodingpool.progress.v1');
  const normalCampaign = new CampaignProgress(storage); normalCampaign.attempt(0);
  const originalCampaign = map.get('explodingpool.campaign.v1');
  const p = new Progress(playtestStorage(storage));
  unlockPlaytestRewards(p);
  assert.equal(p.level, MAX_LEVEL);
  for (const c of CUES) assert.ok(p.equipCue(c.id), c.id);
  for (const power of POWER_IDS) assert.equal(p.tier(power), 3);
  for (const arena of Object.keys(ARENA_LEVELS)) assert.ok(p.arenaUnlocked(arena));
  for (const [kind, look] of Object.entries(LOOKS)) for (const opt of look.options) assert.ok(p.equipLook(kind, opt.id));
  for (const title of TITLES) assert.ok(p.owns('title', title.id));
  for (const trophy of TROPHIES) assert.ok(p.owns('trophy', trophy.id));
  let c = new CampaignProgress(playtestStorage(storage), { unlockAll: true });
  assert.equal(c.badgeCount, 0);
  for (let i=0; i<CHAPTER_COUNT; i++) for (const mode of MODES) { assert.ok(c.available(i, mode)); assert.equal(c.waitingFor(i, mode), null); }
  assert.ok(c.win(CHAPTER_COUNT-1, 'nineHard').first);
  c = new CampaignProgress(playtestStorage(storage), { unlockAll: true });
  assert.ok(c.has(CHAPTER_COUNT-1, 'nineHard'));
  assert.equal(c.badgeCount, 1);
  assert.equal(map.get('explodingpool.progress.v1'), original);
  assert.equal(map.get('explodingpool.campaign.v1'), originalCampaign);
  assert.equal(new CampaignProgress(storage).available(1, 'eight'), false);
  assert.ok(isHostedPlaytest('river-exploding-pool.vercel.app'));
  assert.ok(isHostedPlaytest('river-exploding-pool-abc-river-5835.vercel.app'));
  assert.equal(isHostedPlaytest('localhost'), false);
});

test('preview unlocks remain on while offline and explicitly locked builds use normal progression', () => {
  assert.equal(shouldUnlockPlaytest({hostname:'river-exploding-pool.vercel.app',protocol:'https:'}),true);
  assert.equal(shouldUnlockPlaytest({hostname:'river-exploding-pool.vercel.app',protocol:'https:',search:'?locked'}),false);
  assert.equal(shouldUnlockPlaytest({protocol:'file:'}),false);
  assert.equal(shouldUnlockPlaytest({protocol:'file:',search:'?playtest'}),true);
  assert.equal(shouldUnlockPlaytest({protocol:'file:',search:'?playtest&locked'}),false);
});
test('deleting a test match does not erase or resurrect a normal save', () => {
  const map=new Map([['match','original']]);
  const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
  const preview=playtestStorage(storage);
  assert.equal(preview.getItem('match'),'original');
  preview.setItem('match','preview');
  preview.removeItem('match');
  assert.equal(playtestStorage(storage).getItem('match'),'');
  assert.equal(map.get('match'),'original');
});
