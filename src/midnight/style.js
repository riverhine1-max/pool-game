// Style classification of a finished player shot, from engine events (not from aim settings): which trick it was, and whether it earns the spin / finish extras.
import { SP_VALUES } from './catalog.js';

/**
 * @param events  the shot's engine events
 * @param a       analyseShot() result (legal pots, bank, combo, multi)
 * @param ctx     { finish: this shot won the match, english: {x, y} dialled in, power: a power was used }
 * @returns { kind: 'triple'|'double'|'combo'|'kick'|'bank'|null, spin, finish, kick, rails, pts }
 */
export function classifyStyle(events, a, { finish = false, english = { x: 0, y: 0 }, power = false } = {}) {
  if (!a || !a.pots || !a.pots.length || power) return { kind: null, spin: false, finish: false, kick: false, rails: 0, pts: 0 };
  let seenContact = false, kick = false, rails = 0;
  for (const e of events) {
    if (e.type === 'ball' && (e.a === 0 || e.b === 0)) seenContact = true;
    else if (e.type === 'rail') { if (e.ball === 0 && !seenContact) { kick = true; rails++; } else if (seenContact) rails++; }
  }
  const kind = a.multi === 'triple' ? 'triple' : a.multi === 'double' ? 'double' : a.combo ? 'combo' : kick ? 'kick' : a.bank ? 'bank' : null;
  const spin = Math.hypot(english.x || 0, english.y || 0) >= 0.4 && rails >= 1;          // a legal pot with real spin that sends the cue ball to a rail afterwards
  const base = kind ? SP_VALUES[kind] + (spin ? 25 : 0) : spin ? 25 : 0;
  const fin = !!finish && (kind || spin);
  return { kind, spin, finish: fin, kick, rails, pts: base + (fin ? SP_VALUES.finish : 0) };
}
