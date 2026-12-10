// Midnight Rail progress and economy: chapter clears per rival (five match types each), Style Points (earned only: lifetime and balance), owned and
// equipped cosmetics, Challenge Wall clears. Kept in its own save namespace; every change is validated and idempotent (settlement ids).

import { RIVALS, MR_MODES, REGULAR, VAULT, CHALLENGE_REWARD, SP_VALUES } from './catalog.js';

const KEY = 'explodingpool.midnightrail.v2';
const fresh = () => ({ v: 2, done: Object.fromEntries(RIVALS.map((r) => [r.id, {}])), lifetimeSP: 0, balance: 0, owned: [], vault: [], equipped: {}, challenges: {}, settled: [], progress: { discs: {}, blank: {}, untouchable: false } });

export class MidnightState {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    this.storage = storage; this.d = fresh();
    try { const raw = storage && storage.getItem(KEY); if (raw) { const o = JSON.parse(raw); if (o && o.v === 2) this.d = { ...fresh(), ...o, done: { ...fresh().done, ...(o.done || {}) } }; } } catch { /* storage unavailable */ }
  }
  save() { try { this.storage && this.storage.setItem(KEY, JSON.stringify(this.d)); } catch { /* ignore */ } }

  // ---- campaign
  /** Chapter i (0..4) is open when the previous rival's chapter is cleared (either standard win). */
  chapterCleared(i) { const m = this.d.done[RIVALS[i].id] || {}; return !!(m.eight || m.nine); }
  chapterOpen(i) { return i === 0 || this.chapterCleared(i - 1); }
  /** A match type is playable: standard ones and the challenge when the chapter is open, hard ones after the matching standard win. */
  available(i, mode) { if (!this.chapterOpen(i)) return false; const m = this.d.done[RIVALS[i].id] || {}; return mode === 'eightHard' ? !!m.eight : mode === 'nineHard' ? !!m.nine : MR_MODES.includes(mode); }
  /** Record a win. Returns { first, cleared, reward } where reward is the cosmetic id earned by this clear (once). */
  win(i, mode) {
    if (!this.available(i, mode)) return { first: false, cleared: false, reward: null };
    const r = RIVALS[i], m = this.d.done[r.id], wasCleared = this.chapterCleared(i), first = !m[mode]; m[mode] = true;
    let reward = null;
    if (!wasCleared && this.chapterCleared(i)) { const c = REGULAR.find((x) => x.reward === r.id); if (c) reward = this._own(c.id); }
    if (this.allCleared && !this.d.owned.includes('MR21')) { const e = this._own('MR21'); reward = reward || e; }
    this._vaultCheck(); this.save(); return { first, cleared: !wasCleared && this.chapterCleared(i), reward };
  }
  get allCleared() { return RIVALS.every((_, i) => this.chapterCleared(i)); }
  get vincentAll() { const m = this.d.done.vincent || {}; return MR_MODES.every((k) => m[k]); }

  // ---- Style Points
  /** Credit points for a settled shot, once per settlement id. */
  award(id, pts) { if (!(pts > 0) || this.d.settled.includes(id)) return 0; this.d.settled.push(id); if (this.d.settled.length > 400) this.d.settled.shift(); this.d.lifetimeSP += pts; this.d.balance += pts; this._vaultCheck(); this.save(); return pts; }
  /** The points a classified shot is worth: { kind: 'bank'|'kick'|'combo'|'double'|'triple', finish: bool, spin: bool }. */
  static points(shot) { if (!shot || !shot.kind) return 0; const base = SP_VALUES[shot.kind] || 0; return base + (shot.spin ? 25 : 0) + (shot.finish ? SP_VALUES.finish : 0); }

  // ---- cosmetics
  _own(id) { if (!this.d.owned.includes(id)) { this.d.owned.push(id); return id; } return null; }
  owns(id) { return this.d.owned.includes(id) || this.d.vault.includes(id); }
  /** Buy a Style-Point item: atomic, no duplicates, no overdraft. Returns { ok, reason }. */
  buy(id) {
    const c = REGULAR.find((x) => x.id === id); if (!c || c.sp == null) return { ok: false, reason: 'not for sale' };
    if (this.d.owned.includes(id)) return { ok: false, reason: 'already owned' };
    if (this.d.balance < c.sp) return { ok: false, reason: 'not enough Style Points' };
    this.d.balance -= c.sp; this.d.owned.push(id); this._vaultCheck(); this.save(); return { ok: true };
  }
  equip(slot, id) { if (id != null && !this.owns(id)) return false; this.d.equipped[slot] = id; this.save(); return true; }

  // ---- Vault: each reward is granted once, never revoked
  _grant(id) { if (!this.d.vault.includes(id)) { this.d.vault.push(id); return true; } return false; }
  _vaultCheck() {
    if (this.vincentAll) this._grant('V01');
    if (this.d.lifetimeSP >= 10000) this._grant('V06');
    if (REGULAR.every((c) => this.d.owned.includes(c.id))) this._grant('V07');
    if (Object.values(this.d.challenges).filter(Boolean).length >= 25) this._grant('V03');
    if (RIVALS.every((r) => this.d.progress.blank[r.id])) this._grant('V02');
    if (this.d.progress.untouchable) this._grant('V08');
    if (['bank', 'spin', 'combo', 'kick', 'mixed'].every((k) => this.d.progress.discs[k])) this._grant('V09');
  }
  /** Event hooks for the accomplishments that need match / replay context. */
  noteMatch({ rival, race, rackDropped, fouls, powers }) { if (rival && race >= 2 && !rackDropped) this.d.progress.blank[rival] = true; if (rival === 'vincent' && !fouls && !powers) this.d.progress.untouchable = true; this._vaultCheck(); this.save(); }
  noteBigShot({ potted, power, threeRailFinish }) { if (potted >= 3 && !power) this._grant('V04'); if (threeRailFinish) this._grant('V05'); this.save(); }
  noteReplayDiscipline(d) { this.d.progress.discs[d] = true; this._vaultCheck(); this.save(); }

  // ---- Challenge Wall (levels 1..5 per discipline; sequential; pays once)
  challengeOpen(disc, level) { return level === 1 || !!this.d.challenges[`${disc}${level - 1}`]; }
  challengeDone(disc, level) { return !!this.d.challenges[`${disc}${level}`]; }
  completeChallenge(disc, level) {
    if (!this.challengeOpen(disc, level) || this.challengeDone(disc, level)) return 0;
    this.d.challenges[`${disc}${level}`] = true; const pts = CHALLENGE_REWARD[level - 1]; this.d.balance += pts; this._vaultCheck(); this.save(); return pts;
  }
  get vaultCount() { return this.d.vault.length; }
}
export { VAULT, REGULAR };
