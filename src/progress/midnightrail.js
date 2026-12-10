// The Midnight Rail's own save namespace (versioned, separate from the main progress): whether the club is unlocked, and whether the first reveal has played.
// The club unlocks once the original campaign is complete (every chapter won) and stays unlocked.

const KEY = 'explodingpool.midnightrail.v1';

export class MidnightRailState {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    this.storage = storage; this.data = { v: 1, unlocked: false, revealSeen: false };
    try { const raw = storage && storage.getItem(KEY); if (raw) { const d = JSON.parse(raw); if (d && d.v === 1) this.data = { ...this.data, unlocked: !!d.unlocked, revealSeen: !!d.revealSeen }; } } catch { /* storage unavailable */ }
  }
  save() { try { this.storage && this.storage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ } }
  /** Is the club open? Unlocks (and remembers) as soon as the original campaign is complete. */
  isUnlocked(campaign) { if (!this.data.unlocked && campaign && campaign.complete) { this.data.unlocked = true; this.save(); } return this.data.unlocked; }
  get revealSeen() { return this.data.revealSeen; }
  markRevealSeen() { if (!this.data.revealSeen) { this.data.revealSeen = true; this.save(); } }
}
