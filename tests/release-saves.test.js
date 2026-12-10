import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateReleaseSaves } from '../src/progress/releaseSaves.js';
import { Progress } from '../src/progress/progress.js';
import { CampaignProgress } from '../src/progress/campaign.js';
import { unlockedPlayerPowers, MAX_LEVEL } from '../src/progress/data.js';
import { playtestStorage, unlockPlaytestRewards } from '../src/progress/playtest.js';
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}};
test('new and inactive preview players start with only starter items',()=>{
 for(const opened of [false,true]){
  const s=memory(); if(opened)unlockPlaytestRewards(new Progress(playtestStorage(s)));
  migrateReleaseSaves(s); const p=new Progress(s),c=new CampaignProgress(s);
  assert.equal(p.level,1); assert.equal(p.counts().cues,1); assert.equal(p.counts().powers,0);
  assert.equal(p.arenaUnlocked('break'),false);assert.equal(c.available(1,'eight'),false);
  assert.equal(c.available(0,'eightHard'),false);assert.deepEqual(unlockedPlayerPowers(1),[]);
 }
});
test('normal returning player saves are untouched',()=>{
 const s=memory(),p=new Progress(s);p.addXP(555);const c=new CampaignProgress(s);c.win(0,'eight');
 const a=s.getItem('explodingpool.progress.v1'),b=s.getItem('explodingpool.campaign.v1');
 migrateReleaseSaves(s);assert.equal(s.getItem('explodingpool.progress.v1'),a);assert.equal(s.getItem('explodingpool.campaign.v1'),b);
});
test('active preview player keeps their profile and earned badges but unplayed modes lock',()=>{
 const s=memory(),ps=playtestStorage(s),p=new Progress(ps);unlockPlaytestRewards(p);p.recordMatch({won:true,flawless:false});
 const c=new CampaignProgress(ps,{unlockAll:true});c.win(4,'nineHard'); const original=s.getItem('explodingpool.hosted-playtest.explodingpool.progress.v1');
 migrateReleaseSaves(s);assert.equal(s.getItem('explodingpool.progress.v1'),original);assert.equal(new Progress(s).level,MAX_LEVEL);
 const r=new CampaignProgress(s);assert.equal(r.state(4),'current');assert.equal(r.available(4,'eight'),false);assert.equal(r.has(4,'nineHard'),true);assert.equal(r.available(4,'nineHard'),true);assert.equal(r.available(3,'eight'),false);
 assert.equal(r.available(0,'eightHard'),false);r.win(0,'eight');assert.equal(new CampaignProgress(s).has(4,'nineHard'),true);
 assert.equal(migrateReleaseSaves(s),false);assert.equal(s.getItem('explodingpool.hosted-playtest.explodingpool.progress.v1'),original);
});
test('starter powers remain locked even in the practice and local deal pool',()=>{
 assert.deepEqual(unlockedPlayerPowers(1),[]);assert.deepEqual(unlockedPlayerPowers(3),[{id:'explosion',tier:1,builtIn:false}]);assert.equal(unlockedPlayerPowers(25).length,7);
});

test('active preview daily history and suspended match migrate without deleting the originals',()=>{
 const s=memory(), ps=playtestStorage(s);
 const d={days:{'2026-12-09':{attempts:1,result:'won'}},streak:1,best:1,last:'2026-12-09'};
 const m={v:1,balls:[{id:0},{id:1}],rules:'{}',names:['A','B'],score:[1,0],savedAt:10};
 ps.setItem('explodingpool.daily.v1',JSON.stringify(d));ps.setItem('explodingpool.save.v1',JSON.stringify(m));
 migrateReleaseSaves(s);assert.deepEqual(JSON.parse(s.getItem('explodingpool.daily.v1')),d);assert.deepEqual(JSON.parse(s.getItem('explodingpool.save.v1')),m);
 s.removeItem('explodingpool.save.v1');migrateReleaseSaves(s);assert.equal(s.getItem('explodingpool.save.v1'),null);
});
