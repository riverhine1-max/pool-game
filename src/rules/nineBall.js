// 9-ball (WPA): always hit the lowest numbered ball first; any ball pocketed on a legal shot
// keeps you at the table; the 9 pocketed on a legal shot wins the rack at any time (including
// a combination or the break). Fouls give the opponent ball-in-hand; a 9 pocketed on a foul is
// spotted. Same interface as EightBall so the controller and the AI need no special cases.

import { summariseShot, FOUL } from './eightBall.js';

const FOUL_TEXT = {
  [FOUL.SCRATCH]: 'Scratch', [FOUL.NO_CONTACT]: 'No ball hit', [FOUL.WRONG_BALL]: 'Must hit the lowest ball first',
  [FOUL.NO_RAIL]: 'No rail after contact', [FOUL.ILLEGAL_BREAK]: 'Illegal break',
};
const other = (p) => (p === 1 ? 2 : 1);

export class NineBall {
  constructor({ breaker = 1 } = {}) {
    this.type = '9ball';
    this.current = breaker; this.breaker = breaker;
    this.phase = 'break';
    this.groups = { 1: null, 2: null };
    this.ballInHand = { kitchen: true };
    this.onTable = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    this.pocketedLog = [];
    this.winner = null; this.endReason = '';
    this.shots = 0;
    this.consecutiveFouls = { 1: 0, 2: 0 };
  }

  lowest() { return this.onTable.size ? Math.min(...this.onTable) : null; }
  targets() { const l = this.lowest(); return l === null ? [] : [l]; }
  remaining() { return [...this.onTable].sort((a, b) => a - b); }
  needsCall() { return false; }
  onEight() { return false; }
  groupLabel() { return this.lowest() === null ? '9-BALL' : `NEXT: ${this.lowest()}`; }

  resolveShot({ events }) {
    const me = this.current, opp = other(me);
    const s = summariseShot(events);
    const wasBreak = this.phase === 'break';
    const lowest = this.lowest();
    const cuePocketed = s.pocketed.some((p) => p.id === 0);
    const objectPocketed = s.pocketed.filter((p) => p.id !== 0);
    const fouls = [];

    if (s.firstContact === null) fouls.push(FOUL.NO_CONTACT);
    else if (s.firstContact !== lowest) fouls.push(FOUL.WRONG_BALL);
    if (cuePocketed) fouls.push(FOUL.SCRATCH);
    if (!wasBreak && s.firstContact !== null && !cuePocketed && objectPocketed.length === 0 && !s.railAfterContact) fouls.push(FOUL.NO_RAIL);
    if (wasBreak && !(objectPocketed.length > 0 || s.railBalls.size >= 4)) fouls.push(FOUL.ILLEGAL_BREAK);
    const foul = fouls.length > 0;

    const result = {
      player: me, fouls, foulText: fouls.map((f) => FOUL_TEXT[f]), foul, pocketed: s.pocketed, firstContact: s.firstContact,
      assigned: null, respot8: false, respot: [], gameOver: null, continues: false, nextPlayer: opp, ballInHand: null,
      messages: [], wasBreak, legalBreak: !fouls.includes(FOUL.ILLEGAL_BREAK), reRack: false,
    };

    for (const p of s.pocketed) {
      if (p.id === 0) this.pocketedLog.push({ number: 0, cue: true, player: me });
      else { this.onTable.delete(p.id); this.pocketedLog.push({ number: p.id, cue: false, player: me }); }
    }

    const nine = objectPocketed.find((p) => p.id === 9);
    if (nine) {
      if (!foul) {
        result.gameOver = { winner: me, loser: opp, reason: 'Sank the 9-ball', pocket: nine.pocket, ball: 9 };
      } else {
        this.onTable.add(9); result.respot = [9];
        this.pocketedLog = this.pocketedLog.filter((e) => e.number !== 9);
        result.messages.push('9-ball spotted');
      }
    }
    if (result.gameOver) {
      this.phase = 'over'; this.winner = me; this.endReason = result.gameOver.reason; this.ballInHand = null;
      result.nextPlayer = me;
      return this._finish(result);
    }
    if (this.phase === 'break') this.phase = 'play';

    if (foul) {
      result.nextPlayer = opp; result.continues = false;
      if (wasBreak && !cuePocketed && fouls.every((f) => f === FOUL.ILLEGAL_BREAK || f === FOUL.NO_CONTACT)) { result.reRack = true; result.ballInHand = null; result.messages.push('Re-rack: opponent breaks'); }       // an illegal break re-racks, it is not a free placement
      else { result.ballInHand = { kitchen: wasBreak && cuePocketed }; this.consecutiveFouls[me]++; }
    } else {
      this.consecutiveFouls[me] = 0;
      result.continues = objectPocketed.length > 0;
      result.nextPlayer = result.continues ? me : opp;
    }
    return this._finish(result);
  }

  _finish(result) {
    this.shots++;
    this.current = result.nextPlayer; this.ballInHand = result.ballInHand;
    for (const f of result.foulText.slice().reverse()) result.messages.unshift(f);
    return result;
  }
}
