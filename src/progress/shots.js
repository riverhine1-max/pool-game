// Reading one resolved shot: which balls were legal pots, and which trick-shot bonuses it earned.
// Works from the engine's event list, so it is testable without a table.

import { XP } from './data.js';

/**
 * @param events    engine events of the shot ({type:'ball'|'rail'|'pocket'|'strike', ...})
 * @param legal     ids that count as legal pots for the shooter (empty when the shot was a foul)
 */
export function analyseShot(events, legal) {
  const legalSet = new Set(legal || []);
  const firstTouch = new Map();            // object ball -> id of the ball that first hit it
  const railAfterHit = new Set();          // object balls that struck a rail after being hit
  const potted = [];
  for (const e of events) {
    if (e.type === 'ball') {
      for (const [x, y] of [[e.a, e.b], [e.b, e.a]]) if (x !== 0 && !firstTouch.has(x)) firstTouch.set(x, y);
    } else if (e.type === 'rail' && e.ball !== 0 && firstTouch.has(e.ball)) railAfterHit.add(e.ball);
    else if (e.type === 'pocket' && e.ball !== 0 && !potted.includes(e.ball)) potted.push(e.ball);
  }
  const pots = potted.filter((id) => legalSet.has(id));
  const bank = pots.some((id) => railAfterHit.has(id));
  const combo = pots.some((id) => firstTouch.has(id) && firstTouch.get(id) !== 0);
  const multi = pots.length >= 3 ? 'triple' : pots.length === 2 ? 'double' : null;

  const awards = [];
  if (pots.length) awards.push({ key: 'ball', label: 'Balls pocketed', xp: XP.ball * pots.length, count: pots.length });
  if (bank) awards.push({ key: 'bank', label: 'Bank shot', xp: XP.bank, count: 1, notice: 'BANK SHOT' });
  if (combo) awards.push({ key: 'combo', label: 'Combination', xp: XP.combo, count: 1, notice: 'COMBO' });
  if (multi) awards.push({ key: multi, label: multi === 'triple' ? 'Triple pocket' : 'Double pocket', xp: multi === 'triple' ? XP.triple : XP.double, count: 1, notice: multi === 'triple' ? 'TRIPLE POCKET' : 'DOUBLE POCKET' });
  return {
    pots, bank, combo, multi, awards,
    xp: awards.reduce((a, r) => a + r.xp, 0),
    trick: (bank ? 1 : 0) + (combo ? 1 : 0) + (multi ? 1 : 0),
    notices: awards.filter((a) => a.notice).map((a) => a.notice),
    // charge for the shot's powers: a little per ball, more for the trick shots
    chargePoints: pots.length * 14 + (bank ? 20 : 0) + (combo ? 25 : 0) + (multi === 'triple' ? 50 : multi === 'double' ? 30 : 0),
  };
}

/** Which of the shot's pocketed balls count for the shooter. Fouls earn nothing. */
export function legalPots({ result, targetsBefore, openTable, mode }) {
  if (!result || result.foul) return [];
  const own = new Set(targetsBefore || []);
  return (result.pocketed || []).map((p) => p.id).filter((id) => {
    if (id === 0) return false;
    if (result.respot8 && id === 8) return false;                       // 8 spotted back on the break
    if (mode === '9ball') return true;
    if (id === 8) return own.has(8);                                    // only when it was the ball on
    return openTable ? true : own.has(id);
  });
}
