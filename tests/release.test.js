import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../src/game/game.js';
import { readSave, writeSave, clearSave } from '../src/game/savegame.js';

test('pointer cancellation clears aiming and cancels rather than releasing a charged shot', () => {
  let cancelled=0;
  const g={touchAiming:true,charging:true,cancelCharge(){cancelled++;this.charging=false;},chargeEnd(){throw Error('must not shoot');}};
  Game.prototype.cancelPointer.call(g);
  assert.equal(g.touchAiming,false); assert.equal(cancelled,1);
  Game.prototype.cancelPointer.call(g);
  assert.equal(cancelled,1);
});
test('save helpers handle unavailable storage and round-trip a valid snapshot', () => {
  assert.equal(writeSave({},null),false);assert.equal(readSave(null),null);
  const map=new Map(), storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const snap={balls:[{id:0},{id:1}],rules:'{}',score:[0,0],names:['A','B']};
  assert.equal(writeSave(snap,storage),true);assert.deepEqual(readSave(storage).names,snap.names);
  clearSave(storage);assert.equal(readSave(storage),null);
});
