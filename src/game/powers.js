// Power state for one player in one match: charge, the one-use Second Chance, what is armed.

import { POWERS, powerStats } from '../progress/data.js';

// How many times each power can be used in one match, and how many of the player's own shots it must rest after a use.
// Powers are not charged: they are available from the start of the match, until they run out.
export const USES = { explosion: 1, ghost: 3, pull: 1, second: 1 };
export const REST = { ghost: 1 };            // Ghost Shot cannot be used on two of the player's shots in a row

export class PowerSet {
  /** @param list [{id, tier, builtIn}] */
  constructor(list = []) {
    this.slots = list.map((p) => ({ id: p.id, tier: p.tier || 1, builtIn: !!p.builtIn, charge: 100, spent: false, uses: USES[p.id] ?? 1, maxUses: USES[p.id] ?? 1, rest: 0 }));
    this.armed = null;          // power id chosen for the next shot
    this.target = null;         // ghost: blocking ball id; pull: pocket index
    this.manual = false;        // the player clicked a pocket, so the automatic pick leaves it alone
    this.usedThisShot = null;   // the power the current/last shot used
  }

  get(id) { return this.slots.find((s) => s.id === id) || null; }
  has(id) { return !!this.get(id); }
  /** Usable right now: it has uses left and is not resting (Practice, where `free` is set, never runs out). */
  ready(id) { const s = this.get(id); return !!s && (this.free || (!s.spent && s.uses > 0 && s.rest === 0)); }
  /** Why a power cannot be used, for the message. */
  why(id) { const s = this.get(id); return !s ? 'NOT EQUIPPED' : (s.spent || s.uses <= 0) ? 'NO USES LEFT THIS MATCH' : s.rest > 0 ? 'RESTING THIS TURN' : ''; }

  /** Kept so older callers still work: powers no longer charge up. */
  gain() { return []; }

  arm(id) {
    if (id !== 'second' && !this.ready(id)) return false;
    this.armed = this.armed === id ? null : id; this.target = null; this.manual = false; return true;
  }
  disarm() { this.armed = null; this.target = null; this.manual = false; }

  /** Needs a target (a ball or a pocket) before it can be used. */
  needsTarget(id = this.armed) { return id === 'ghost' || id === 'pull'; }
  armedReady() { return !!this.armed && (!this.needsTarget() || this.target != null); }

  /** Spend the armed power as the shot is fired. One power per shot. */
  commit() {
    if (!this.armed || !this.armedReady()) { this.usedThisShot = null; return null; }
    const s = this.get(this.armed);
    if (!this.free) { s.uses = Math.max(0, s.uses - 1); if (s.uses === 0) s.spent = true; s.rest = REST[s.id] || 0; }
    const used = { id: this.armed, tier: s.tier, target: this.target };
    this.usedThisShot = this.armed; this.armed = null; this.target = null; this.manual = false;
    return used;
  }
  /** Second Chance can undo a shot only if that shot used no other power. */
  canRewind() { const s = this.get('second'); return !!s && (this.free || (!s.spent && s.uses > 0)) && !this.usedThisShot; }
  spendSecond() { const s = this.get('second'); if (s && !this.free) { s.spent = true; s.uses = 0; } }
  /** Call after each of this player's shots: a power that rested through this shot becomes usable again. */
  afterShot() { for (const s of this.slots) if (s.id !== this.usedThisShot && s.rest > 0) s.rest--; }

  snapshot() { return JSON.parse(JSON.stringify({ slots: this.slots, usedThisShot: this.usedThisShot })); }
  restore(snap) { this.slots = JSON.parse(JSON.stringify(snap.slots)); this.usedThisShot = null; this.armed = null; this.target = null; }

  static label(id) { return POWERS[id].name; }
}
