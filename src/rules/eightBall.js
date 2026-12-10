// 8-ball rules: the US national (BCA) rules, with the 8-ball "called pocket" rule. See docs/RULES.md for the rule-by-rule list.
//
// The rules engine never touches the physics. It is handed what happened during a shot
// (the physics event log plus which balls were on the table beforehand) and decides:
//   * was it a foul, and which kind
//   * who shoots next, and whether they get ball-in-hand (anywhere, or only behind the head string)
//   * which group each player owns once the table closes
//   * whether the rack is over

import { R } from '../physics/constants.js';
import { TABLE } from '../physics/table.js';
import { groupOf, isSolid, isStripe } from './rack.js';

export const FOUL = {
  SCRATCH: 'SCRATCH',
  NO_CONTACT: 'NO_CONTACT',
  WRONG_BALL: 'WRONG_BALL',
  EIGHT_FIRST: 'EIGHT_FIRST',
  NO_RAIL: 'NO_RAIL',
  ILLEGAL_BREAK: 'ILLEGAL_BREAK',
};

const FOUL_TEXT = {
  [FOUL.SCRATCH]: 'Scratch',
  [FOUL.NO_CONTACT]: 'No ball hit',
  [FOUL.WRONG_BALL]: 'Wrong ball first',
  [FOUL.EIGHT_FIRST]: 'Cannot hit the 8 first',
  [FOUL.NO_RAIL]: 'No rail after contact',
  [FOUL.ILLEGAL_BREAK]: 'Illegal break',
};

const other = (p) => (p === 1 ? 2 : 1);

/** Summarise a physics event log into the facts the rules care about. */
export function summariseShot(events) {
  let firstContact = null, contactTime = Infinity;
  const pocketed = [];                 // [{id, pocket, t, how}]
  const railBalls = new Set();         // object balls driven to a rail (for the break)
  let railAfterContact = false;
  let cueRail = false;

  for (const ev of events) {
    if (ev.type === 'ball') {
      if (firstContact === null && (ev.a === 0 || ev.b === 0)) {
        firstContact = ev.a === 0 ? ev.b : ev.a;
        contactTime = ev.t;
      }
    } else if (ev.type === 'rail' || ev.type === 'jaw') {
      if (ev.ball !== 0) railBalls.add(ev.ball);
      else cueRail = true;
      if (firstContact !== null && ev.t >= contactTime) railAfterContact = true;
    } else if (ev.type === 'pocket') {
      pocketed.push({ id: ev.ball, pocket: ev.pocket, t: ev.t, how: ev.how });
    }
  }
  return { firstContact, pocketed, railBalls, railAfterContact, cueRail };
}

export class EightBall {
  /**
   * @param {object} opts
   * @param {1|2} opts.breaker  who breaks this rack
   */
  constructor({ breaker = 1 } = {}) {
    this.current = breaker;
    this.breaker = breaker;
    this.phase = 'break';                // break -> open -> groups -> over
    this.groups = { 1: null, 2: null };  // 'solids' | 'stripes'
    this.ballInHand = { kitchen: true }; // cue ball starts in hand behind the head string
    this.onTable = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    this.pocketedLog = [];               // [{number, cue, player}] for the HUD tracker
    this.winner = null;
    this.endReason = '';
    this.shots = 0;
    this.consecutiveFouls = { 1: 0, 2: 0 };
    this.lastPocketRule = false;                         // an optional house rule (Settings): the 8 must go in the pocket of the group's last ball
    this.lastPocket = { solids: null, stripes: null };   // the pocket each group's most recent ball went into (the 8-ball must go in the same one)
  }

  // -- queries ---------------------------------------------------------------

  groupBalls(group) {
    const ids = [];
    for (const id of this.onTable) if (id !== 8 && groupOf(id) === group) ids.push(id);
    return ids.sort((a, b) => a - b);
  }

  /** Balls the given player still has to pocket before the 8. */
  remaining(player = this.current) {
    const g = this.groups[player];
    return g ? this.groupBalls(g) : [];
  }

  /** True when the player has pocketed their whole group and is now shooting at the 8. */
  onEight(player = this.current) {
    return this.groups[player] !== null && this.remaining(player).length === 0 && this.onTable.has(8);
  }

  /** Legal first-contact balls for the player at the table. */
  targets(player = this.current) {
    if (this.phase === 'break' || this.phase === 'open') {
      const ids = [...this.onTable].filter((id) => id !== 8);
      return this.phase === 'break' ? [...this.onTable] : ids;
    }
    if (this.onEight(player)) return [8];
    return this.remaining(player);
  }

  /** Is the shooter now required to call a pocket for the 8-ball? */
  needsCall(player = this.current) { return this.onEight(player); }

  /**
   * "Last pocket" rule: the 8-ball has to go in the same pocket as the last ball of the shooter's group. Returns that pocket's index while the
   * player is on the 8-ball, or null when it is not known (then any called pocket will do).
   */
  forcedPocket(player = this.current) {
    if (!this.lastPocketRule || !this.onEight(player)) return null;
    const p = (this.lastPocket || {})[this.groups[player]];
    return p == null ? null : p;
  }

  groupLabel(player) {
    const g = this.groups[player];
    return g ? g.toUpperCase() : 'OPEN TABLE';
  }

  // -- the shot --------------------------------------------------------------

  /**
   * Decide what a completed shot meant.
   * @param {object} shot
   * @param {Array}  shot.events        physics event log
   * @param {number|null} shot.calledPocket  pocket index called for the 8 (if shooting at it)
   * @returns {object} result (see bottom of function)
   */
  resolveShot({ events, calledPocket = null }) {
    const me = this.current, opp = other(me);
    const s = summariseShot(events);
    const wasBreak = this.phase === 'break';
    const wasOpen = this.phase === 'open' || wasBreak;
    const hadToHit8 = this.onEight(me);
    const forced = this.forcedPocket(me); if (forced !== null) calledPocket = forced;               // last pocket: the 8-ball goes where the last ball of the group went
    const myGroup = this.groups[me];
    const eightFirst = !wasBreak && wasOpen && s.firstContact === 8;                     // open table, the 8 was hit first

    const cuePocketed = s.pocketed.some((p) => p.id === 0);
    const objectPocketed = s.pocketed.filter((p) => p.id !== 0);
    const fouls = [];

    // --- contact / rail fouls -----------------------------------------------
    if (s.firstContact === null) fouls.push(FOUL.NO_CONTACT);
    else if (!wasBreak) {
      if (wasOpen) {
        // BCA: on an open table it is legal to hit the 8 first, but nothing can score for the shooter (see `eightFirst` below); it is not a foul
      } else if (hadToHit8) {
        if (s.firstContact !== 8) fouls.push(FOUL.WRONG_BALL);
      } else if (groupOf(s.firstContact) !== myGroup) {
        fouls.push(FOUL.WRONG_BALL);
      }
    }
    if (cuePocketed) fouls.push(FOUL.SCRATCH);

    // Nothing pocketed and nothing driven to a rail after contact is a foul (not on the break,
    // which has its own requirement).
    if (!wasBreak && s.firstContact !== null && !fouls.includes(FOUL.SCRATCH)
        && objectPocketed.length === 0 && !s.railAfterContact) {
      fouls.push(FOUL.NO_RAIL);
    }

    // --- break requirement ------------------------------------------------------
    let legalBreak = true;
    if (wasBreak) {
      legalBreak = objectPocketed.length > 0 || s.railBalls.size >= 4;
      if (!legalBreak) fouls.push(FOUL.ILLEGAL_BREAK);
    }

    const foul = fouls.length > 0;
    const result = {
      player: me, fouls, foulText: fouls.map((f) => FOUL_TEXT[f]),
      foul, pocketed: s.pocketed, firstContact: s.firstContact,
      assigned: null, respot8: false, gameOver: null,
      continues: false, nextPlayer: opp, ballInHand: null,
      messages: [], wasBreak, legalBreak, reRack: false,
    };

    // --- update the table ------------------------------------------------------
    for (const p of s.pocketed) {
      if (p.id === 0) this.pocketedLog.push({ number: 0, cue: true, player: me });
      else { this.onTable.delete(p.id); this.pocketedLog.push({ number: p.id, cue: false, player: me }); if (p.id !== 8 && p.pocket != null) { this.lastPocket = this.lastPocket || { solids: null, stripes: null }; this.lastPocket[groupOf(p.id)] = p.pocket; } }
    }

    // --- the 8-ball ------------------------------------------------------------
    const eightIn = objectPocketed.find((p) => p.id === 8);
    if (eightIn) {
      if (wasBreak && this.breakEightWins) {
        // bar rules: the 8 sunk on the break wins the game, unless the cue ball went in too (then it is a loss)
        result.gameOver = cuePocketed ? { winner: opp, loser: me, reason: 'Scratched while sinking the 8-ball on the break' } : { winner: me, loser: opp, reason: 'Sank the 8-ball on the break' };
      } else if (wasBreak) {
        // BCA: 8 on the break: spot it and play on (the breaker may keep shooting)
        this.onTable.add(8);
        this.pocketedLog = this.pocketedLog.filter((e) => e.number !== 8);
        result.respot8 = true;
        result.messages.push('8-ball spotted');
        // BCA: the breaker may ask for a re-rack instead; after a scratch with it the incoming player chooses (re-rack, or the 8 spotted and ball in hand)
        result.choice = { kind: 'eightOnBreak', chooser: cuePocketed ? opp : me, breaker: me };
      } else {
        let loss = null;
        if (!hadToHit8) loss = 'Pocketed the 8-ball early';
        else if (foul) loss = 'Fouled while pocketing the 8-ball';
        else if (calledPocket !== null && eightIn.pocket !== calledPocket) loss = 'Pocketed the 8-ball in the wrong pocket';
        if (loss) result.gameOver = { winner: opp, loser: me, reason: loss };
        else result.gameOver = { winner: me, loser: opp, reason: 'Sank the 8-ball' };
      }
    }

    if (result.gameOver) {
      this.phase = 'over';
      this.winner = result.gameOver.winner;
      this.endReason = result.gameOver.reason;
      this.ballInHand = null;
      result.nextPlayer = me;
      return this._finish(result);
    }

    // --- group assignment ------------------------------------------------------
    if (this.phase === 'open' && !foul && !eightFirst) {
      const first = objectPocketed.filter((p) => p.id !== 8).sort((a, b) => a.t - b.t)[0];
      if (first) {
        const g = groupOf(first.id);
        this.groups[me] = g;
        this.groups[opp] = g === 'solids' ? 'stripes' : 'solids';
        this.phase = 'groups';
        result.assigned = { player: me, group: g };
        result.messages.push(`${g === 'solids' ? 'Solids' : 'Stripes'} assigned`);
      }
    }
    if (this.phase === 'break') this.phase = 'open';

    // --- who shoots next --------------------------------------------------------
    if (foul) {
      result.nextPlayer = opp;
      result.continues = false;
      if (wasBreak && !cuePocketed && fouls.every((f) => f === FOUL.ILLEGAL_BREAK || f === FOUL.NO_CONTACT)) {
        // An illegal break (nothing pocketed and fewer than four balls to a rail) is not a free placement; only a scratch on the break gives
        // ball in hand, and then only behind the head string.
        // BCA: it is a foul, and the incoming player chooses: play the table as it stands, or have it re-racked (and decide who breaks)
        result.ballInHand = null; result.messages.push('Illegal break'); result.choice = { kind: 'illegalBreak', chooser: opp, breaker: me };
      } else {
        // behind the head string only after a scratch on the break; otherwise anywhere
        result.ballInHand = { kitchen: wasBreak && cuePocketed };
        this.consecutiveFouls[me]++;
      }
    } else {
      this.consecutiveFouls[me] = 0;
      let kept = false;
      if (eightFirst) { kept = false; result.messages.push('8-ball hit first: nothing scores, turn over'); }
      else if (wasBreak) kept = (objectPocketed.length > 0 && !eightIn) || (!!eightIn && result.respot8);
      else if (this.phase === 'groups' || result.assigned) {
        const g = this.groups[me];
        kept = objectPocketed.some((p) => groupOf(p.id) === g);
      } else kept = objectPocketed.length > 0;
      result.continues = Boolean(kept);
      result.nextPlayer = kept ? me : opp;
    }

    return this._finish(result);
  }

  _finish(result) {
    this.shots++;
    this.current = result.nextPlayer;
    this.ballInHand = result.ballInHand;
    for (const f of result.fouls) result.messages.unshift(FOUL_TEXT[f]);
    return result;
  }
}

// ---------------------------------------------------------------------------
// Placement helpers
// ---------------------------------------------------------------------------

/** Is (x, y) a legal place to drop the cue ball? */
export function validPlacement(engine, x, y, kitchen, table = TABLE) {
  if (x < R || x > table.L - R || y < R || y > table.W - R) return false;
  if (kitchen && x > table.headStringX) return false;
  for (const b of engine.balls) {
    if (b.id === 0 || b.pocketed) continue;
    if (Math.hypot(b.x - x, b.y - y) < 2 * R + 1e-4) return false;
  }
  // keep clear of the pocket mouths (the ball would be pocketed on the spot)
  for (const p of table.pockets) if (Math.hypot(p.x - x, p.y - y) < p.r + 0.005) return false;
  return true;
}

/** Nearest legal spot to (x, y) for ball-in-hand placement. */
export function nearestPlacement(engine, x, y, kitchen, table = TABLE) {
  const maxX = kitchen ? table.headStringX : table.L - R;
  let px = Math.min(Math.max(x, R), maxX), py = Math.min(Math.max(y, R), table.W - R);
  if (validPlacement(engine, px, py, kitchen, table)) return { x: px, y: py };
  for (let r = 0.01; r < 1.2; r += 0.01) {
    for (let a = 0; a < 24; a++) {
      const qx = Math.min(Math.max(px + Math.cos((a / 24) * Math.PI * 2) * r, R), maxX);
      const qy = Math.min(Math.max(py + Math.sin((a / 24) * Math.PI * 2) * r, R), table.W - R);
      if (validPlacement(engine, qx, qy, kitchen, table)) return { x: qx, y: qy };
    }
  }
  return { x: px, y: py };
}

/** Where a spotted 8-ball goes: the foot spot, or as close behind it (toward the foot rail) as it fits. */
export function respotPosition(engine, table = TABLE) {
  const y = table.footSpot.y;
  for (let x = table.footSpot.x; x < table.L - R; x += 0.004) {
    let free = true;
    for (const b of engine.balls) {
      if (b.id === 8 || b.pocketed) continue;
      if (Math.hypot(b.x - x, b.y - y) < 2 * R + 1e-4) { free = false; break; }
    }
    if (free) return { x, y };
  }
  return { x: table.footSpot.x, y };
}

export { isSolid, isStripe };
