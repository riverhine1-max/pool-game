// Campaign progress: which chapters are beaten. The next unbeaten chapter is the one in play; the rest are locked.
import { CHAPTER_COUNT } from '../campaign/chapters.js';

const KEY = 'explodingpool.campaign.v1';

export class CampaignProgress {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    this.storage = storage; this.beaten = new Array(CHAPTER_COUNT).fill(false); this.tries = new Array(CHAPTER_COUNT).fill(0);
    try {
      const raw = storage && storage.getItem(KEY), d = raw && JSON.parse(raw);
      if (d && d.v === 1 && Array.isArray(d.beaten)) for (let i = 0; i < CHAPTER_COUNT; i++) { this.beaten[i] = !!d.beaten[i]; this.tries[i] = Number(d.tries && d.tries[i]) || 0; }
      for (let i = 1; i < CHAPTER_COUNT; i++) if (this.beaten[i] && !this.beaten[i - 1]) this.beaten[i] = false;      // never beaten out of order
    } catch { /* storage blocked or corrupt: start fresh */ }
  }
  /** The chapter in play: the first one not yet beaten, or CHAPTER_COUNT when the campaign is finished. */
  get current() { const i = this.beaten.indexOf(false); return i < 0 ? CHAPTER_COUNT : i; }
  get done() { return this.current >= CHAPTER_COUNT; }
  get started() { return this.beaten[0] || this.tries.some((t) => t > 0); }
  /** 'beaten', 'current' or 'locked'. */
  state(i) { return this.beaten[i] ? 'beaten' : i === this.current ? 'current' : 'locked'; }
  attempt(i) { this.tries[i]++; this._save(); }
  win(i) { if (i === this.current) { this.beaten[i] = true; this._save(); return true; } return false; }
  reset() { this.beaten.fill(false); this.tries.fill(0); this._save(); }
  _save() { try { this.storage && this.storage.setItem(KEY, JSON.stringify({ v: 1, beaten: this.beaten, tries: this.tries })); } catch { /* ignore */ } }
}
