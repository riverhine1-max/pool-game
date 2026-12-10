// Keep hosted test access separate from normal campaign progression and saves.
import { LOOKS, TITLES, TROPHIES } from '../campaign/rewards.js';
import { CUES, MAX_LEVEL } from './data.js';

export function isHostedPlaytest(host) {
  return /^river-exploding-pool(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(host);
}

// Copy an existing save on first use, but never write test grants into its original key.
// Web previews stay unlocked; a packaged/offline build uses normal progression.
export function shouldUnlockPlaytest({ hostname = '', protocol = '', search = '' } = {}) {
  const params = new URLSearchParams(search);
  if (params.has('locked')) return false;
  if (params.has('playtest')) return true;
  return isHostedPlaytest(hostname) || protocol === 'http:' || protocol === 'https:';
}

export function playtestStorage(storage) {
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  const memory = new Map(), prefix = 'explodingpool.hosted-playtest.';
  return {
    getItem(key) {
      const k = prefix + key;
      if (memory.has(k)) return memory.get(k);
      try { return storage?.getItem(k) ?? storage?.getItem(key) ?? null; } catch { return null; }
    },
    removeItem(key) { this.setItem(key, ''); }, // tombstone prevents a deleted test save falling back to the original
    setItem(key, value) {
      const k = prefix + key;
      memory.set(k, value);
      try { storage?.setItem(k, value); } catch { /* private window */ }
    },
  };
}

export function unlockPlaytestRewards(progress) {
  progress.setLevelForTesting(MAX_LEVEL);
  progress.grantList([
    ...CUES.filter(c => c.reward).map(c => ({ kind: 'cue', id: c.id })),
    ...Object.entries(LOOKS).flatMap(([kind, look]) => look.options.filter(o => o.id !== 'house').map(o => ({ kind, id: o.id }))),
    ...TITLES.map(t => ({ kind: 'title', id: t.id })),
    ...TROPHIES.map(t => ({ kind: 'trophy', id: t.id })),
  ]);
}
