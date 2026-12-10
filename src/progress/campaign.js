// Campaign progress. Every chapter offers five ways to play its rival:
//   eight, nine          the two standard matches (8-Ball and 9-Ball), both open as soon as the chapter is
//   challenge            the chapter's optional objective (an 8-Ball match; pass the objective for a bonus reward)
//   eightHard, nineHard  the Hard version of a match, opened by winning its standard match
// Winning either standard match clears the chapter and opens the next one. Everything beaten stays playable.
import { CHAPTER_COUNT } from '../campaign/chapters.js';

const KEY = 'explodingpool.campaign.v1';
export const MODES = ['eight', 'nine', 'challenge', 'eightHard', 'nineHard'];
export const MODE_LABEL = { eight: '8-BALL', nine: '9-BALL', challenge: 'CHALLENGE', eightHard: '8-BALL HARD', nineHard: '9-BALL HARD' };
/** The standard match that opens a Hard one. */
export const UNLOCKED_BY = { eightHard: 'eight', nineHard: 'nine' };
export const isHard = (mode) => mode === 'eightHard' || mode === 'nineHard';
export const gameMode = (mode) => (mode === 'nine' || mode === 'nineHard' ? '9ball' : '8ball');
const blank = () => ({ eight: false, nine: false, challenge: false, eightHard: false, nineHard: false });

export class CampaignProgress {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null), { unlockAll = false } = {}) {
    this.unlockAll = unlockAll;
    this.storage = storage; this.done = Array.from({ length: CHAPTER_COUNT }, blank); this.tries = new Array(CHAPTER_COUNT).fill(0); this.epilogueSeen = false; this.grandfathered = false;
    try {
      const raw = storage && storage.getItem(KEY), d = raw && JSON.parse(raw);
      if (d && d.v === 2 && Array.isArray(d.done)) {
        for (let i = 0; i < CHAPTER_COUNT; i++) { for (const m of MODES) this.done[i][m] = !!(d.done[i] && d.done[i][m]); this.tries[i] = Number(d.tries && d.tries[i]) || 0; }
        this.epilogueSeen = !!d.epilogueSeen; this.grandfathered = d.grandfathered === true;
      } else if (d && d.v === 1 && Array.isArray(d.beaten)) {                                  // the first campaign saves: one standard run, a Hard run and a challenge flag per chapter
        for (let i = 0; i < CHAPTER_COUNT; i++) {
          this.done[i].eight = !!d.beaten[i]; this.done[i].eightHard = !!(d.beaten[i] && d.hardBeaten && d.hardBeaten[i]); this.done[i].challenge = !!(d.bonus && d.bonus[i]); this.tries[i] = Number(d.tries && d.tries[i]) || 0;
        }
        this.epilogueSeen = !!d.epilogueSeen;
      }
      if (!this.unlockAll && !this.grandfathered) for (let i = 0; i < CHAPTER_COUNT; i++) {                                                // repair: never ahead of the chapter in front, a Hard win needs its standard win
        const open = i === 0 || this.cleared(i - 1), x = this.done[i];
        if (!open) Object.assign(x, blank());
        if (x.eightHard && !x.eight) x.eightHard = false; if (x.nineHard && !x.nine) x.nineHard = false;
      }
    } catch { /* storage blocked or corrupt: start fresh */ }
  }
  /** A chapter is cleared when either standard match is won. */
  cleared(i) { const x = this.done[i]; return !!x && (x.eight || x.nine); }
  /** One flag per chapter: cleared or not (what the wall's seals follow). */
  get beaten() { return this.done.map((_, i) => this.cleared(i)); }
  /** The chapter in play: the first one not yet cleared, or CHAPTER_COUNT when the wall is full. */
  get current() { const i = this.beaten.indexOf(false); return i < 0 ? CHAPTER_COUNT : i; }
  get complete() { return this.current >= CHAPTER_COUNT; }
  get started() { return this.cleared(0) || this.tries.some((t) => t > 0); }
  /** 'beaten', 'current' or 'locked'. */
  state(i) { return this.cleared(i) ? 'beaten' : (this.unlockAll || i === this.current || (this.grandfathered && MODES.some(m=>this.has(i,m)))) ? 'current' : 'locked'; }
  has(i, mode) { return !!(this.done[i] && this.done[i][mode]); }
  /** Can this match be played now? Standard matches and the challenge need the chapter open; a Hard match also needs its standard win. */
  available(i, mode) { if (!this.done[i] || !MODES.includes(mode)) return false; if (this.grandfathered && this.has(i, mode)) return true; if (!this.unlockAll && i !== this.current && !this.cleared(i)) return false; const need = UNLOCKED_BY[mode]; return this.unlockAll || !need || this.has(i, need); }
  /** What a locked Hard match is waiting for (a mode name), or null. */
  waitingFor(i, mode) { const need = UNLOCKED_BY[mode]; return !this.unlockAll && need && !this.has(i, need) && !(this.grandfathered && this.has(i,mode)) ? need : null; }
  /** The earned badges of one chapter, in shelf order. */
  badges(i) { return MODES.map((m) => this.has(i, m)); }
  count(mode) { return this.done.filter((x) => x[mode]).length; }
  /** How many badges are earned in all, and how many exist. */
  get badgeCount() { return MODES.reduce((n, m) => n + this.count(m), 0); }
  get badgeTotal() { return MODES.length * CHAPTER_COUNT; }
  attempt(i) { this.tries[i]++; this._save(); }
  /** Record a win. Returns { first: this mode was new, cleared: this win cleared the chapter for the first time }. */
  win(i, mode) {
    if (!this.available(i, mode)) return { first: false, cleared: false };
    const was = this.cleared(i), first = !this.done[i][mode]; this.done[i][mode] = true;
    if (first) this._save();
    return { first, cleared: !was && this.cleared(i) };
  }
  reset() { this.done = Array.from({ length: CHAPTER_COUNT }, blank); this.tries.fill(0); this.epilogueSeen = false; this.grandfathered = false; this._save(); }
  markEpilogue() { this.epilogueSeen = true; this._save(); }
  _save() { try { this.storage && this.storage.setItem(KEY, JSON.stringify({ v: 2, done: this.done, tries: this.tries, epilogueSeen: this.epilogueSeen, grandfathered: this.grandfathered })); } catch { /* ignore */ } }
}
