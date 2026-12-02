// Power state for one player in one match: charge, the one-use Second Chance, what is armed.

import { POWERS, powerStats } from '../progress/data.js';

// How many times each power can be used in one match, and how many of the player's own shots it must rest after a use.
// Powers are not charged: they are available from the start of the match, until they run out.
export const USES = { explosion: 1, ghost: 3, pull: 1, second: 1, curve: 1, shield: 1, swap: 1 };
export const REST = { ghost: 1 };            // Ghost Shot cannot be used on two of the player's shots in a row
// Explosion and Second Chance are ready from the start; Ghost Shot and Pocket Pull only after the player's first turn.
export const START_REST = { ghost: 1, pull: 1, curve: 1, shield: 1, swap: 1 };

export class PowerSet {
  /** @param list [{id, tier, builtIn}] */
  constructor(list = []) {
    this.slots = list.map((p) => ({ id: p.id, tier: p.tier || 1, builtIn: !!p.builtIn, charge: 100, spent: false, uses: USES[p.id] ?? 1, maxUses: USES[p.id] ?? 1, rest: START_REST[p.id] || 0, first: !!START_REST[p.id] }));
    this.armed = null;          // power id chosen for the next shot
    this.target = null;         // ghost: blocking ball id; pull: pocket index
    this.manual = false;        // the player clicked a pocket, so the automatic pick leaves it alone
    this.usedThisShot = null;   // the power the current/last shot used
    this.targets = [];          // shield / swap: the balls chosen so far
    this.dir = -1;              // curve: -1 bends right, +1 bends left
    this.pending = null;        // a power already carried out before the shot (Swap), to be booked against that shot
  }

  get(id) { return this.slots.find((s) => s.id === id) || null; }
  has(id) { return !!this.get(id); }
  /** Usable right now: it has uses left and is not resting (Practice, where `free` is set, never runs out). */
  ready(id) { const s = this.get(id); return !!s && (this.free || (!s.spent && s.uses > 0 && s.rest === 0)); }
  /** Why a power cannot be used, for the message. */
  why(id) { const s = this.get(id); return !s ? 'NOT EQUIPPED' : (s.spent || s.uses <= 0) ? 'NO USES LEFT THIS MATCH' : s.rest > 0 ? (s.first ? 'READY AFTER YOUR FIRST TURN' : 'RESTING THIS TURN') : ''; }

  /** Kept so older callers still work: powers no longer charge up. */
  gain() { return []; }

  arm(id) {
    if (id !== 'second' && !this.ready(id)) return false;
    this.armed = this.armed === id ? null : id; this.target = null; this.manual = false; this.targets = []; this.dir = -1; return true;
  }
  disarm() { this.armed = null; this.target = null; this.manual = false; this.targets = []; }

  /** Needs a target (a ball or a pocket) before it can be used. */
  needsTarget(id = this.armed) { return id === 'ghost' || id === 'pull' || id === 'shield' || id === 'swap'; }
  /** Everything it needs is chosen: a ball or pocket, or for Shield at least one ball, for Swap two. */
  armedReady() {
    if (!this.armed) return false;
    if (this.armed === 'shield') return this.targets.length > 0;
    if (this.armed === 'swap') return this.targets.length === 2;
    return !this.needsTarget() || this.target != null;
  }

  /** Spend the armed power as the shot is fired. One power per shot. */
  commit() {
    if (this.pending) { const u = this.pending; this.pending = null; this.usedThisShot = u.id; return u; }          // Swap was carried out before the shot
    if (!this.armed || !this.armedReady()) { this.usedThisShot = null; return null; }
    const s = this.get(this.armed);
    if (!this.free) { s.uses = Math.max(0, s.uses - 1); if (s.uses === 0) s.spent = true; s.rest = REST[s.id] || 0; s.first = false; }
    const used = { id: this.armed, tier: s.tier, target: this.target, targets: this.targets.slice(), dir: this.dir };
    this.usedThisShot = this.armed; this.armed = null; this.target = null; this.manual = false; this.targets = [];
    return used;
  }
  /** Spend a use now, before the shot (Swap acts as soon as its second ball is chosen); the shot that follows counts as using it. */
  spendNow(id) {
    const s = this.get(id); if (!s) return null;
    if (!this.free) { s.uses = Math.max(0, s.uses - 1); if (s.uses === 0) s.spent = true; s.rest = REST[id] || 0; s.first = false; }
    this.pending = { id, tier: s.tier, target: null, targets: [], dir: this.dir }; this.usedThisShot = id; this.armed = null; this.target = null; this.targets = [];
    return this.pending;
  }
  /** Give a use back (an Explosion whose first contact was illegal went off for nothing). */
  refund(id) { const s = this.get(id); if (s && !this.free) { s.uses = Math.min(s.maxUses, s.uses + 1); s.spent = false; s.rest = 0; s.first = false; } }
  /** Second Chance can undo a shot only if that shot used no other power. */
  canRewind() { const s = this.get('second'); return !!s && (this.free || (!s.spent && s.uses > 0)) && !this.usedThisShot; }
  spendSecond() { const s = this.get('second'); if (s && !this.free) { s.spent = true; s.uses = 0; } }
  /** Call after each of this player's shots: a power that rested through this shot becomes usable again. */
  afterShot() { for (const s of this.slots) if (s.id !== this.usedThisShot && s.rest > 0) { s.rest--; if (s.rest === 0) s.first = false; } }

  snapshot() { return JSON.parse(JSON.stringify({ slots: this.slots, usedThisShot: this.usedThisShot })); }
  restore(snap) { this.slots = JSON.parse(JSON.stringify(snap.slots)); this.usedThisShot = null; this.armed = null; this.target = null; this.targets = []; this.pending = null; }

  static label(id) { return POWERS[id].name; }
}
