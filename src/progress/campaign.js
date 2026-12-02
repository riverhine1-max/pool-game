// Campaign progress: which chapters are beaten, in either the normal run or Hard Mode (a second run through the wall that opens
// once the first is finished). The next unbeaten chapter of the mode being played is the one in play; the rest are locked.
import { CHAPTER_COUNT } from '../campaign/chapters.js';

const KEY = 'explodingpool.campaign.v1';
const flags = () => new Array(CHAPTER_COUNT).fill(false);

export class CampaignProgress {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    this.storage = storage; this.beaten = flags(); this.tries = new Array(CHAPTER_COUNT).fill(0);
    this.hardBeaten = flags(); this.bonus = flags(); this.hardMode = false; this.epilogueSeen = false;
    try {
      const raw = storage && storage.getItem(KEY), d = raw && JSON.parse(raw);
      if (d && d.v === 1 && Array.isArray(d.beaten)) {
        for (let i = 0; i < CHAPTER_COUNT; i++) {
          this.beaten[i] = !!d.beaten[i]; this.tries[i] = Number(d.tries && d.tries[i]) || 0;
          this.hardBeaten[i] = !!(d.hardBeaten && d.hardBeaten[i]); this.bonus[i] = !!(d.bonus && d.bonus[i]);
        }
        this.hardMode = !!d.hardMode; this.epilogueSeen = !!d.epilogueSeen;
      }
      for (const list of [this.beaten, this.hardBeaten]) for (let i = 1; i < CHAPTER_COUNT; i++) if (list[i] && !list[i - 1]) list[i] = false;      // never beaten out of order
      if (!this.beaten.every(Boolean)) { this.hardBeaten.fill(false); this.hardMode = false; }                                                      // Hard Mode needs the normal run finished
    } catch { /* storage blocked or corrupt: start fresh */ }
  }
  /** The chapters of the mode being played. */
  get list() { return this.hardMode ? this.hardBeaten : this.beaten; }
  /** The chapter in play: the first one not yet beaten, or CHAPTER_COUNT when this run is finished. */
  get current() { const i = this.list.indexOf(false); return i < 0 ? CHAPTER_COUNT : i; }
  get done() { return this.current >= CHAPTER_COUNT; }
  /** The normal run is finished, so Hard Mode can be chosen. */
  get hardAvailable() { return this.beaten.every(Boolean); }
  get started() { return this.beaten[0] || this.tries.some((t) => t > 0); }
  /** 'beaten', 'current' or 'locked'. */
  state(i) { return this.list[i] ? 'beaten' : i === this.current ? 'current' : 'locked'; }
  attempt(i) { this.tries[i]++; this._save(); }
  win(i) { if (i === this.current) { this.list[i] = true; this._save(); return true; } return false; }
  /** Switch between the normal run and Hard Mode. Hard Mode only opens once the normal run is finished. */
  setHardMode(on) { if (on && !this.hardAvailable) return false; this.hardMode = !!on; this._save(); return true; }
  markBonus(i) { if (!this.bonus[i]) { this.bonus[i] = true; this._save(); return true; } return false; }
  markEpilogue() { this.epilogueSeen = true; this._save(); }
  reset() { this.beaten.fill(false); this.hardBeaten.fill(false); this.bonus.fill(false); this.tries.fill(0); this.hardMode = false; this.epilogueSeen = false; this._save(); }
  _save() { try { this.storage && this.storage.setItem(KEY, JSON.stringify({ v: 1, beaten: this.beaten, tries: this.tries, hardBeaten: this.hardBeaten, bonus: this.bonus, hardMode: this.hardMode, epilogueSeen: this.epilogueSeen })); } catch { /* ignore */ } }
}
