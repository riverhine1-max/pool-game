// Save & Resume: a match in progress is stored at the start of every turn (when everything is at rest), so closing the tab, quitting to the
// menu or losing power never loses more than the shot in flight. The menu then offers CONTINUE. Storage can be blocked, so every access is guarded.

const KEY = 'explodingpool.save.v1';
const VERSION = 1;

// Sets and Maps (the rules keep which balls are on the table in a Set) survive JSON through these markers.
const enc = (v) => JSON.stringify(v, (k, x) => (x instanceof Set ? { __set: [...x] } : x instanceof Map ? { __map: [...x] } : x));
const dec = (s) => JSON.parse(s, (k, x) => (x && x.__set ? new Set(x.__set) : x && x.__map ? new Map(x.__map) : x));
export { enc as encodeState, dec as decodeState };

/** The saved match, or null (missing, corrupt or from another version). */
export function readSave(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try {
    const raw = storage && storage.getItem(KEY); if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.v !== VERSION || !Array.isArray(d.balls) || d.balls.length < 2 || typeof d.rules !== 'string' || !Array.isArray(d.score) || !Array.isArray(d.names)) { clearSave(storage); return null; }
    return d;
  } catch { return null; }
}
export function writeSave(data, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try { storage && storage.setItem(KEY, JSON.stringify({ ...data, v: VERSION, savedAt: Date.now() })); return true; } catch { return false; }
}
export function clearSave(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) { try { storage && storage.removeItem(KEY); } catch { /* ignore */ } }

/** Everything needed to rebuild the match from the game's current (at rest) state. */
export function captureMatch(g) {
  return {
    mode: g.mode, difficulty: g.difficulty, raceTo: g.raceTo, twoPlayer: !!g.twoPlayer, xp: !!g.xpMatch,
    names: [...g.names], score: [...g.score], lastBreaker: g.lastBreaker, owner: g.rules.current,
    rules: enc(g.rules),
    balls: g.engine.balls.map((b) => ({ id: b.id, x: b.x, y: b.y, pocketed: !!b.pocketed, pocket: b.pocket, qw: b.qw, qx: b.qx, qy: b.qy, qz: b.qz })),
    powers: g.powers.map((ps) => ({ list: ps.slots.map((s) => ({ id: s.id, tier: s.tier, builtIn: s.builtIn })), snap: ps.snapshot() })),
    ledger: { items: g.ledger.items, shot: g.ledger.shot, oppPots: g.ledger.oppPots, myPots: g.ledger.myPots },
    stats: { ...g.matchStats }, aim: g.aim,
    shield: g.shield ? { ids: [...g.shield.ids], owner: g.shield.owner, tier: g.shield.tier } : null,       // a Shield that is still up when the opponent is about to shoot
  };
}

/** One line for the Continue button, e.g. "8-BALL · HUSTLER · 1 – 0". */
export function describeSave(d, tierName) {
  const mode = d.mode === '9ball' ? '9-BALL' : '8-BALL';
  return `${d.twoPlayer ? 'TWO PLAYERS · ' : ''}${mode}${tierName ? ' · ' + tierName : ''} · ${d.score[0]} – ${d.score[1]}`;
}
