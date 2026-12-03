// Local saves: XP, level, stats, equipped cue, per-cue power loadouts. Every storage access is
// guarded (private windows, embedded previews) and old saves are migrated, never discarded.

import { CHALLENGES, LOOKS, BUCKET, TITLES, MODE_REWARDS, rewardsFor } from '../campaign/rewards.js';
import { MAX_LEVEL, levelForXp, xpToReach, needFor, cueById, CUES, POWERS, POWER_IDS, tierFor, powerUnlocked, cueUnlocked, arenaUnlocked, unlocksBetween, nextUnlock, WOOD_FINISHES } from './data.js';

const KEY = 'explodingpool.progress.v1';
const OLD_KEYS = ['railclub.progress.v1'];
const REMOVED_POWERS = { shockwave: 'explosion', explosive: 'explosion', ghostball: 'ghost', magnetic: 'pull', magneticpocket: 'pull', deadeye: null, 'deadeye+': null, deadeyeplus: null, overdrive: null, freeze: null, ricochet: null };

const fresh = () => ({
  v: 1, xp: 0, cue: 'maple', finish: 'maple', looks: { cloth: 'house', rail: 'house', hardware: 'house', ballset: 'house', chalk: 'house' }, owned: { cues: [], cloths: [], rails: [], hardware: [], ballsets: [], chalks: [], titles: [], trophies: [] }, loadouts: {}, tiers: {},
  stats: { matches: 0, wins: 0, losses: 0, balls: 0, trick: 0, streak: 0, bestStreak: 0, flawless: 0 },
});

export class Progress {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    this.storage = storage;
    this.data = fresh();
    this.load();
  }

  load() {
    let raw = null;
    try { raw = this.storage && this.storage.getItem(KEY); if (!raw && this.storage) for (const k of OLD_KEYS) { raw = this.storage.getItem(k); if (raw) break; } } catch { raw = null; }
    if (raw) { try { this._merge(JSON.parse(raw)); } catch { /* corrupt save: start fresh */ } }
    this._normalise();
  }

  _merge(saved) {
    const d = this.data;
    if (typeof saved.xp === 'number' && isFinite(saved.xp)) d.xp = Math.max(0, Math.floor(saved.xp));
    if (typeof saved.cue === 'string') d.cue = saved.cue;
    if (typeof saved.finish === 'string') d.finish = saved.finish;
    if (typeof saved.cloth === 'string') d.looks.cloth = saved.cloth;          // saves from before the other looks existed
    if (saved.looks && typeof saved.looks === 'object') for (const k of Object.keys(d.looks)) if (typeof saved.looks[k] === 'string') d.looks[k] = saved.looks[k];
    if (saved.owned && typeof saved.owned === 'object') for (const k of Object.keys(d.owned)) if (Array.isArray(saved.owned[k])) d.owned[k] = saved.owned[k].filter((x) => typeof x === 'string' || typeof x === 'number');
    if (saved.loadouts && typeof saved.loadouts === 'object') d.loadouts = { ...saved.loadouts };
    if (saved.stats && typeof saved.stats === 'object') for (const k of Object.keys(d.stats)) if (typeof saved.stats[k] === 'number') d.stats[k] = saved.stats[k];
  }

  /** Keep every saved value valid: migrate renamed powers, clear removed ones, drop duplicates and locked picks. */
  _normalise() {
    const d = this.data, lvl = this.level;
    const migrate = (id) => (id == null ? null : (id in REMOVED_POWERS ? REMOVED_POWERS[id] : id));
    const clean = {};
    for (const [cue, p] of Object.entries(d.loadouts)) {
      if (!CUES.some((c) => c.id === cue)) continue;
      let id = migrate(p);
      if (id && !POWERS[id]) id = null;
      if (id && cueById(cue).builtIn === id) id = null;               // no duplicate of the cue's built-in power
      if (id && !powerUnlocked(id, lvl)) id = null;
      clean[cue] = id;
    }
    d.loadouts = clean;
    const valid = { cues: CUES.filter((c) => c.reward).map((c) => c.id), cloths: LOOKS.cloth.options.map((c) => c.id), rails: LOOKS.rail.options.map((c) => c.id), hardware: LOOKS.hardware.options.map((c) => c.id), ballsets: LOOKS.ballset.options.map((c) => c.id), chalks: LOOKS.chalk.options.map((c) => c.id), titles: TITLES.map((t) => t.id), trophies: MODE_REWARDS.map((_, i) => i + 1) };
    for (const k of Object.keys(d.owned)) d.owned[k] = [...new Set(d.owned[k])].filter((x) => valid[k].includes(x));
    if (!CUES.some((c) => c.id === d.cue) || !cueUnlocked(d.cue, lvl, d.owned.cues)) d.cue = 'maple';
    for (const [cat, bucket] of [['cloth', 'cloths'], ['rail', 'rails'], ['hardware', 'hardware'], ['ballset', 'ballsets'], ['chalk', 'chalks']]) if (d.looks[cat] !== 'house' && !d.owned[bucket].includes(d.looks[cat])) d.looks[cat] = 'house';
    if (!WOOD_FINISHES.includes(d.finish)) d.finish = 'maple';
    d.tiers = {}; for (const id of POWER_IDS) d.tiers[id] = tierFor(id, lvl);
  }

  save() { try { this.storage && this.storage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ } }

  // ---- level and XP
  get xp() { return this.data.xp; }
  get level() { return levelForXp(this.data.xp); }
  get atMax() { return this.level >= MAX_LEVEL; }
  /** XP into the current level and the size of the level. */
  get progress() { const l = this.level; return this.atMax ? { into: 1, of: 1 } : { into: this.data.xp - xpToReach(l), of: needFor(l) }; }
  get stats() { return this.data.stats; }
  get title() { return this.level >= MAX_LEVEL ? 'Champion' : null; }

  /** Add XP. Returns the new level and anything that unlocked on the way. */
  addXP(n) {
    const before = this.level;
    this.data.xp = Math.max(0, this.data.xp + Math.round(n));
    const after = this.level;
    this._normalise();
    this.save();
    return { before, after, unlocks: unlocksBetween(before, after) };
  }

  /** Testing aid: jump to a level (never lowers it), so every cue, power and arena can be tried. */
  setLevelForTesting(level) {
    const target = xpToReach(Math.min(level, MAX_LEVEL));
    if (this.data.xp < target) { this.data.xp = target; this._normalise(); this.save(); }
  }

  /** Remove XP (a rewound shot gives its rewards back). Never drops a level that was already announced. */
  removeXP(n) { this.data.xp = Math.max(xpToReach(this.level), this.data.xp - Math.round(n)); this.save(); }

  next() { return nextUnlock(this.level); }

  // ---- cues and loadouts
  get cue() { return this.data.cue; }
  get finish() { return this.data.finish; }
  equipCue(id) { if (!cueUnlocked(id, this.level, this.data.owned.cues)) return false; this.data.cue = id; this.save(); return true; }
  setFinish(f) { if (WOOD_FINISHES.includes(f)) { this.data.finish = f; this.save(); } }
  /** The look to draw for a cue id (the maple takes the chosen wood finish). */
  lookFor(id) { return id === 'maple' ? this.data.finish : id; }

  /** The power in a cue's slot. A cue nobody has chosen for yet starts with the first power you have unlocked (Explosion first), so a match never begins empty-handed; CLEAR SLOT still empties it. */
  loadout(cueId = this.data.cue) {
    if (cueId in this.data.loadouts) return this.data.loadouts[cueId] || null;
    const lvl = this.level, built = cueById(cueId).builtIn;
    return POWER_IDS.find((id) => id !== built && powerUnlocked(id, lvl)) || null;
  }
  /** Pick a power for the cue's one customisable slot. Returns false when the pick is not allowed. */
  setLoadout(cueId, powerId) {
    if (powerId == null) { this.data.loadouts[cueId] = null; this.save(); return true; }
    if (!POWERS[powerId] || !powerUnlocked(powerId, this.level)) return false;
    if (cueById(cueId).builtIn === powerId) return false;               // already built in
    this.data.loadouts[cueId] = powerId; this.save(); return true;
  }
  /** The powers the equipped cue brings to a match: the built-in one (if any) and the slot. */
  activePowers(cueId = this.data.cue) {
    const out = []; const c = cueById(cueId);
    if (c.builtIn) out.push({ id: c.builtIn, tier: tierFor(c.builtIn, this.level) || 1, builtIn: true });
    const s = this.loadout(cueId);
    if (s && s !== c.builtIn) out.push({ id: s, tier: tierFor(s, this.level) || 1, builtIn: false });
    return out;
  }
  tier(id) { return tierFor(id, this.level); }
  powerUnlocked(id) { return powerUnlocked(id, this.level); }
  cueUnlocked(id) { return cueUnlocked(id, this.level, this.data.owned.cues); }

  // ---- campaign rewards (cosmetic only)
  /** Put a list of rewards in the player's collection. Returns only what was new, so nothing pays twice. */
  grantList(list) {
    const fresh = [];
    for (const r of list || []) { const arr = this.data.owned[BUCKET[r.kind]]; if (arr && !arr.includes(r.id)) { arr.push(r.id); fresh.push(r); } }
    if (fresh.length) this.save();
    return fresh;
  }
  /** What a match pays when it is won: its own rewards (nothing new on a repeat win), and the rival's trophy when this win cleared the chapter. */
  grantMode(index, mode, { cleared = false } = {}) { const list = rewardsFor(index, mode).slice(); if (cleared) list.push({ kind: 'trophy', id: index + 1 }); return this.grantList(list); }
  /** The Challenge: pays only when the objective was met. Returns { passed, rewards }. */
  grantChallenge(index, stats, score) { const c = CHALLENGES[index]; if (!c || !c.test(stats, score)) return { passed: false, rewards: [] }; return { passed: true, rewards: this.grantList(rewardsFor(index, 'challenge')) }; }
  /** Hand over everything a saved campaign has already earned (used at start-up, so a save made before the rewards were spread out loses nothing). */
  syncCampaign(campaign) { for (let i = 0; i < campaign.done.length; i++) { for (const m of Object.keys(campaign.done[i])) if (campaign.has(i, m)) this.grantList(rewardsFor(i, m)); if (campaign.cleared(i)) this.grantList([{ kind: 'trophy', id: i + 1 }]); } }
  owns(kind, id) { const arr = this.data.owned[BUCKET[kind]]; return !!arr && arr.includes(id); }
  get cloth() { return this.data.looks.cloth; }
  /** The equipped look in a category ('house' = the room's own). */
  look(cat) { return this.data.looks[cat] || 'house'; }
  equipLook(cat, id) { if (!LOOKS[cat] || !LOOKS[cat].options.some((o) => o.id === id)) return false; if (id !== 'house' && !this.owns(cat, id)) return false; this.data.looks[cat] = id; this.save(); return true; }
  equipCloth(id) { return this.equipLook('cloth', id); }
  /** The best campaign title earned (the latest chapter's), or null. */
  get campaignTitle() { const best = TITLES.filter((t) => this.data.owned.titles.includes(t.id)).pop(); return best ? best.name : null; }
  arenaUnlocked(id) { return arenaUnlocked(id, this.level); }

  // ---- stats
  recordPots(n, trick) { this.data.stats.balls += n; this.data.stats.trick += trick; this.save(); }
  unrecordPots(n, trick) { this.data.stats.balls = Math.max(0, this.data.stats.balls - n); this.data.stats.trick = Math.max(0, this.data.stats.trick - trick); this.save(); }
  recordMatch({ won, flawless }) {
    const s = this.data.stats; s.matches++;
    if (won) { s.wins++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); if (flawless) s.flawless++; } else { s.losses++; s.streak = 0; }
    this.save();
  }
  get winRate() { const s = this.data.stats; return s.matches ? Math.round((s.wins / s.matches) * 100) : 0; }
  counts() {
    const l = this.level;
    return { cues: CUES.filter((c) => cueUnlocked(c.id, l, this.data.owned.cues)).length, cuesTotal: CUES.length, powers: POWER_IDS.filter((p) => powerUnlocked(p, l)).length, powersTotal: POWER_IDS.length };
  }
}
