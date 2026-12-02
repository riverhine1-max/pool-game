// Power state for one player in one match: charge, the one-use Second Chance, what is armed.

import { POWERS, powerStats } from '../progress/data.js';

export class PowerSet {
  /** @param list [{id, tier, builtIn}] */
  constructor(list = []) {
    this.slots = list.map((p) => ({ id: p.id, tier: p.tier || 1, builtIn: !!p.builtIn, charge: 0, spent: false }));
    this.armed = null;          // power id chosen for the next shot
    this.target = null;         // ghost: blocking ball id; pull: pocket index
    this.manual = false;        // the player clicked a ball or pocket, so the automatic pick leaves it alone
    this.usedThisShot = null;   // the power the current/last shot used
  }

  get(id) { return this.slots.find((s) => s.id === id) || null; }
  has(id) { return !!this.get(id); }
  ready(id) { const s = this.get(id); return !!s && !s.spent && s.charge >= 100; }

  /** All powers charge independently, a little faster at higher tiers. */
  gain(points) {
    const filled = [];
    for (const s of this.slots) if (!s.spent) { const was = s.charge; s.charge = Math.min(100, s.charge + points * powerStats(s.id, s.tier).charge); if (was < 100 && s.charge >= 100) filled.push(s.id); }
    return filled;                                  // the powers that just became full (for the chime)
  }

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
    const s = this.get(this.armed); s.charge = 0;
    const used = { id: this.armed, tier: s.tier, target: this.target };
    this.usedThisShot = this.armed; this.armed = null; this.target = null; this.manual = false;
    return used;
  }
  /** Second Chance can undo a shot only if that shot used no other power. */
  canRewind() { const s = this.get('second'); return !!s && !s.spent && s.charge >= 100 && !this.usedThisShot; }
  spendSecond() { const s = this.get('second'); if (s) { s.spent = true; s.charge = 0; } }

  snapshot() { return JSON.parse(JSON.stringify({ slots: this.slots, usedThisShot: this.usedThisShot })); }
  restore(snap) { this.slots = JSON.parse(JSON.stringify(snap.slots)); this.usedThisShot = null; this.armed = null; this.target = null; }

  static label(id) { return POWERS[id].name; }
}
