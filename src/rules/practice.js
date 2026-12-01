// Practice: a free table. No turns, no fouls, nothing to win. Pocketed balls stay down, a
// scratch just gives you the cue ball back anywhere, and an empty table is re-racked.

export class Practice {
  constructor() {
    this.type = 'practice';
    this.current = 1; this.breaker = 1;
    this.phase = 'play';
    this.groups = { 1: null, 2: null };
    this.ballInHand = null;
    this.onTable = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    this.pocketedLog = [];
    this.winner = null; this.endReason = ''; this.shots = 0;
    this.consecutiveFouls = { 1: 0, 2: 0 };
  }
  targets() { return [...this.onTable]; }
  remaining() { return []; }
  needsCall() { return false; }
  onEight() { return false; }
  groupLabel() { return 'PRACTICE'; }
  resolveShot({ events }) {
    const pocketed = events.filter((e) => e.type === 'pocket').map((e) => ({ id: e.ball, pocket: e.pocket, t: e.t }));
    let scratch = false;
    for (const p of pocketed) { if (p.id === 0) scratch = true; else { this.onTable.delete(p.id); this.pocketedLog.push({ number: p.id, cue: false, player: 1 }); } }
    this.shots++;
    this.ballInHand = scratch ? { kitchen: false } : null;
    return {
      player: 1, fouls: [], foulText: [], foul: false, pocketed, firstContact: null, assigned: null, respot8: false, respot: [],
      gameOver: null, continues: true, nextPlayer: 1, ballInHand: this.ballInHand, messages: [], wasBreak: false, legalBreak: true,
      cleared: this.onTable.size === 0,
    };
  }
}
