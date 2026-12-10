// Progression rules: levels, XP, what unlocks when. Pure data and small functions, so menus,
// the match code and the tests all read the same table.

export const MAX_LEVEL = 25;

/** XP awards. */
export const XP = { ball: 10, bank: 25, combo: 30, double: 50, triple: 100, win: 150, flawless: 300 };

/** XP needed to climb from `level` to `level + 1`. */
export const needFor = (level) => 400 + 120 * level;
/** Total XP at which `level` is reached. */
export function xpToReach(level) { let t = 0; for (let k = 1; k < Math.min(level, MAX_LEVEL); k++) t += needFor(k); return t; }
export function levelForXp(xp) { let l = 1; while (l < MAX_LEVEL && xp >= xpToReach(l + 1)) l++; return l; }

export const POWER_IDS = ['explosion', 'ghost', 'pull', 'second', 'curve', 'shield', 'swap'];
export const POWERS = {
  explosion: {
    id: 'explosion', name: 'Explosion', short: 'Once per game. On the cue ball\'s first legal contact, the object ball sends out a short-range blast.',
    tierLevels: [3, 9, 16], radius: [0.22, 0.25, 0.28], peak: [1.1, 1.3, 1.5], charge: [1, 1.12, 1.25],
  },
  ghost: {
    id: 'ghost', name: 'Ghost Shot', short: 'Three uses a match, any time, but not on back-to-back turns. The cue ball passes through the first ball in its line.',
    tierLevels: [12, 17, 22], charge: [1, 1.12, 1.25],
  },
  pull: {
    id: 'pull', name: 'Pocket Pull', short: 'Once per game, after your first turn. Helps hard pots: a moving legal ball near the chosen pocket curves toward the opening. Holds 1 / 2 / 3 balls, reach grows by tier.',
    tierLevels: [18, 21, 24], maxBalls: [1, 2, 3], radius: [0.47, 0.53, 0.6], bendDeg: [5, 7, 9], pull: [0.5, 0.7, 0.8], charge: [1, 1.12, 1.25],
  },
  second: {
    id: 'second', name: 'Second Chance', short: 'Once per game. Undo your last shot before the opponent shoots.',
    tierLevels: [8, 14, 23], charge: [1, 1.12, 1.25],
  },
  curve: {
    id: 'curve', name: 'Curve Shot', short: 'Once per game, after your first turn. Pick a ball and the cue ball curves round anything in the way to hit it. Aim to change the curve. It can turn up to 35 / 50 / 70 degrees.',
    tierLevels: [5, 11, 19], bendDeg: [35, 50, 70], charge: [1, 1.12, 1.25],
  },
  shield: {
    id: 'shield', name: 'Shield', short: 'Once per game, after your first turn. Click a ball: nothing can pocket it until your opponent\'s next shot is over. Covers 1 / 2 / 3 balls.',
    tierLevels: [10, 16, 22], maxBalls: [1, 2, 3], charge: [1, 1.12, 1.25],
  },
  swap: {
    id: 'swap', name: 'Swap', short: 'Once per game, after your first turn. Click two balls and they trade places. Reach: 1.0 m / 1.6 m / anywhere.',
    tierLevels: [15, 20, 25], reach: [1.0, 1.6, 9], charge: [1, 1.12, 1.25],
  },
};

export const CUES = [
  { id: 'maple', name: 'Classic Maple', level: 1, builtIn: null },
  { id: 'inferno', name: 'Inferno', level: 3, builtIn: 'explosion' },
  { id: 'voltage', name: 'Voltage', level: 7, builtIn: 'curve' },
  { id: 'phantom', name: 'Phantom', level: 12, builtIn: 'ghost' },
  { id: 'frostbite', name: 'Frostbite', level: 15, builtIn: 'shield' },
  { id: 'gravity', name: 'Gravity', level: 18, builtIn: 'pull' },
  { id: 'royal', name: 'Royal', level: 25, builtIn: 'swap' },
  // campaign cues: earned by beating a rival for the first time, not by level (reward = the chapter), and they come with a free power slot
  { id: 'petes', name: "Pete's Old Maple", level: Infinity, reward: 1, builtIn: null },
  { id: 'lucky', name: 'Lucky Charm', level: Infinity, reward: 2, builtIn: null },
  { id: 'twofingers', name: 'Two-Finger Pinstripe', level: Infinity, reward: 3, builtIn: null },
  { id: 'strikezone', name: 'Strike Zone', level: Infinity, reward: 4, builtIn: null },
  { id: 'angle', name: 'Angle of Attack', level: Infinity, reward: 5, builtIn: null },
  { id: 'comet', name: 'Comet Tail', level: Infinity, reward: 6, builtIn: null },
  { id: 'blast', name: 'The Blast', level: Infinity, reward: 7, builtIn: null },
];
export const cueById = (id) => CUES.find((c) => c.id === id) || CUES[0];

/** Natural wood finishes: cosmetic options for the Classic Maple. */
export const WOOD_FINISHES = ['maple', 'padauk', 'ebony'];

export const ARENA_LEVELS = { walnut: 1, break: 5, prohall: 10, arena: 20 };

/** Everything that unlocks, in order. */
export const UNLOCKS = [
  { level: 1, kind: 'cue', id: 'maple' }, { level: 1, kind: 'arena', id: 'walnut' },
  { level: 3, kind: 'cue', id: 'inferno' }, { level: 3, kind: 'power', id: 'explosion' },
  { level: 5, kind: 'arena', id: 'break' }, { level: 5, kind: 'power', id: 'curve' },
  { level: 7, kind: 'cue', id: 'voltage' },
  { level: 8, kind: 'power', id: 'second' },
  { level: 10, kind: 'arena', id: 'prohall' }, { level: 10, kind: 'power', id: 'shield' },
  { level: 12, kind: 'cue', id: 'phantom' }, { level: 12, kind: 'power', id: 'ghost' },
  { level: 15, kind: 'cue', id: 'frostbite' }, { level: 15, kind: 'power', id: 'swap' },
  { level: 18, kind: 'cue', id: 'gravity' }, { level: 18, kind: 'power', id: 'pull' },
  { level: 20, kind: 'arena', id: 'arena' },
  { level: 25, kind: 'cue', id: 'royal' }, { level: 25, kind: 'title', id: 'champion' },
];

export function unlockName(u) {
  if (u.kind === 'cue') return `${cueById(u.id).name} cue`;
  if (u.kind === 'power') return POWERS[u.id].name;
  if (u.kind === 'arena') return { walnut: 'Rookie arena', break: 'Hustler arena', prohall: 'Elite arena', arena: 'World Champ arena' }[u.id];
  return 'Champion title';
}

/** The next unlock above `level`, or null at the top. */
export const nextUnlock = (level) => UNLOCKS.find((u) => u.level > level) || null;
export const unlocksBetween = (from, to) => UNLOCKS.filter((u) => u.level > from && u.level <= to);

export const powerUnlocked = (id, level) => level >= POWERS[id].tierLevels[0];
export const unlockedPlayerPowers = level => POWER_IDS.filter(id=>powerUnlocked(id,level)).map(id=>({id,tier:tierFor(id,level),builtIn:false}));
/** 0 = locked, 1..3 = the tier reached at this level. */
export const tierFor = (id, level) => POWERS[id].tierLevels.filter((l) => level >= l).length;
/** The level at which the next tier of a power arrives, or null at tier III. */
export function nextTierLevel(id, level) { return POWERS[id].tierLevels.find((l) => l > level) || null; }
/** `owned` is the list of campaign cue ids the player has earned. */
export const cueUnlocked = (id, level, owned = []) => level >= cueById(id).level || owned.includes(id);
export const arenaUnlocked = (id, level) => level >= (ARENA_LEVELS[id] || 1);

/** Per-power numbers for a tier (1..3), clamped. */
export function powerStats(id, tier) {
  const t = Math.max(1, Math.min(3, tier || 1)) - 1, p = POWERS[id];
  const pick = (a) => (a ? a[t] : undefined);
  return { radius: pick(p.radius), peak: pick(p.peak), bendDeg: pick(p.bendDeg), pull: pick(p.pull), maxBalls: pick(p.maxBalls), reach: pick(p.reach), charge: pick(p.charge) || 1 };
}
