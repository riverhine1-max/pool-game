// What a match has earned so far, shot by shot, so a rewound shot can hand its rewards back
// and the results screen can show an honest breakdown. Nothing here touches the save until the match ends.

import { XP } from './data.js';

export class Ledger {
  constructor() { this.items = []; this.shot = 0; this.oppPots = 0; this.myPots = 0; }

  beginShot() { this.shot++; return this.shot; }

  addShot(analysis) {
    for (const a of analysis.awards) this.items.push({ shot: this.shot, key: a.key, label: a.label, xp: a.xp, count: a.count });
    this.items.push({ shot: this.shot, key: '_stats', label: '', xp: 0, count: 0, balls: analysis.pots.length, trick: analysis.trick });
    this.myPots += analysis.pots.length;
  }
  noteOpponentPots(n) { this.oppPots += n; }

  /** Throw away everything the given shot earned. */
  revertShot(shot) {
    const gone = this.items.filter((i) => i.shot === shot);
    this.items = this.items.filter((i) => i.shot !== shot);
    this.myPots -= gone.reduce((a, i) => a + (i.balls || 0), 0);
    return gone.reduce((a, i) => a + i.xp, 0);
  }

  get balls() { return this.items.reduce((a, i) => a + (i.balls || 0), 0); }
  get trick() { return this.items.reduce((a, i) => a + (i.trick || 0), 0); }
  get shotXP() { return this.items.reduce((a, i) => a + i.xp, 0); }

  /** Rows for the results screen, one per kind of award. */
  rows(extra = []) {
    const by = new Map();
    for (const i of this.items) { if (i.key === '_stats') continue; const r = by.get(i.key) || { key: i.key, label: i.label, xp: 0, count: 0 }; r.xp += i.xp; r.count += i.count; by.set(i.key, r); }
    return [...by.values(), ...extra];
  }

  /** The win award: a flawless victory replaces the ordinary one. */
  winRow(flawless) { return flawless ? { key: 'flawless', label: 'Flawless victory', xp: XP.flawless, count: 1 } : { key: 'win', label: 'Victory', xp: XP.win, count: 1 }; }
}
