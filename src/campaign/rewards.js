// Campaign rewards: what each rival hands over when you beat them for the first time. All of it is cosmetic
// (cues, table cloths, titles and the trophies in the wall's case) and none of it touches the cue ball.
// Pure data, so the menus and the tests can read it without touching the 3D code.

/** Table cloths. `cloth` is [r, g, b] for the felt; null means "whatever the room uses". */
export const CLOTHS = [
  { id: 'house', name: 'House Cloth', cloth: null, swatch: ['#1c8a96', '#06303a'] },
  { id: 'burgundy', name: 'Burgundy Felt', cloth: [122, 16, 40], swatch: ['#b02a4a', '#44081a'], chapter: 2 },
  { id: 'violet', name: 'Midnight Violet', cloth: [74, 34, 138], swatch: ['#8a5ae0', '#26104a'], chapter: 4 },
  { id: 'slate', name: 'Rooftop Slate', cloth: [62, 76, 94], swatch: ['#8aa0b8', '#222c38'], chapter: 6 },
  { id: 'ember', name: 'Champion Ember', cloth: [156, 54, 22], swatch: ['#f08a3a', '#4a1606'], chapter: 7 },
  { id: 'obsidian', name: 'Legend Obsidian', cloth: [30, 34, 46], swatch: ['#5a6480', '#0a0c14'], hard: 6 },
];
export const clothById = (id) => CLOTHS.find((c) => c.id === id) || CLOTHS[0];

/** Titles, shown on the Career board and the chapter wall. The best one you have earned is the one that shows. */
export const TITLES = [
  { id: 'regular', name: 'Regular', chapter: 1 },
  { id: 'lucky', name: 'Lucky', chapter: 2 },
  { id: 'hustler', name: 'Hustler', chapter: 3 },
  { id: 'laneshark', name: 'Lane Shark', chapter: 4 },
  { id: 'professor', name: 'The Professor', chapter: 5 },
  { id: 'shootingstar', name: 'Shooting Star', chapter: 6 },
  { id: 'worldchamp', name: 'World Champion', chapter: 7 },
  { id: 'legend', name: 'Legend', hard: 7 },
];
export const titleById = (id) => TITLES.find((t) => t.id === id) || null;

/** What each chapter pays out the first time it is beaten (index 0 = chapter 1). */
export const CHAPTER_REWARDS = [
  [{ kind: 'cue', id: 'petes' }, { kind: 'title', id: 'regular' }, { kind: 'trophy', id: 1 }],
  [{ kind: 'cue', id: 'lucky' }, { kind: 'cloth', id: 'burgundy' }, { kind: 'title', id: 'lucky' }, { kind: 'trophy', id: 2 }],
  [{ kind: 'cue', id: 'twofingers' }, { kind: 'title', id: 'hustler' }, { kind: 'trophy', id: 3 }],
  [{ kind: 'cue', id: 'strikezone' }, { kind: 'cloth', id: 'violet' }, { kind: 'title', id: 'laneshark' }, { kind: 'trophy', id: 4 }],
  [{ kind: 'cue', id: 'angle' }, { kind: 'title', id: 'professor' }, { kind: 'trophy', id: 5 }],
  [{ kind: 'cue', id: 'comet' }, { kind: 'cloth', id: 'slate' }, { kind: 'title', id: 'shootingstar' }, { kind: 'trophy', id: 6 }],
  [{ kind: 'cue', id: 'blast' }, { kind: 'cloth', id: 'ember' }, { kind: 'title', id: 'worldchamp' }, { kind: 'trophy', id: 7 }],
];

/** The trophy each rival leaves in the wall's glass case (drawn in campaignwall.js). */
export const TROPHIES = [
  { id: 1, name: "Pete's Cup" }, { id: 2, name: 'Lucky Coin' }, { id: 3, name: 'Roll of Cash' }, { id: 4, name: 'Golden Pin' },
  { id: 5, name: 'Angle Globe' }, { id: 6, name: 'Comet' }, { id: 7, name: 'The Golden Eight' },
];

/** Plain-language names for the reward chips ("Pete's Old Maple cue"). `nameOf` is injected by callers that know the cue list. */
export function rewardLabel(r, cueName = (id) => id) {
  if (r.kind === 'cue') return `${cueName(r.id)} cue`;
  if (r.kind === 'cloth') return `${clothById(r.id).name} table cloth`;
  if (r.kind === 'title') return `Title: ${(titleById(r.id) || { name: r.id }).name}`;
  if (LOOKS[r.kind]) return `${lookOption(r.kind, r.id).name} (${LOOKS[r.kind].label.toLowerCase()})`;
  return `Trophy: ${(TROPHIES.find((t) => t.id === r.id) || { name: '' }).name}`;
}


// ---------------------------------------------------------------------------------------------------------------------
// More looks to earn (all cosmetic, none for the cue ball). A look's `value` is what the table, balls or cue are drawn with;
// 'house' means "whatever the room already uses". `earn` says where it comes from, for the lock label.

export const LOOKS = {
  cloth: { label: 'TABLE CLOTH', options: CLOTHS.map((c) => ({ id: c.id, name: c.name, swatch: c.swatch, value: c.cloth, earn: c.chapter ? { chapter: c.chapter } : c.hard ? { hard: c.hard } : null })) },
  rail: { label: 'RAILS', options: [
    { id: 'house', name: 'Room Rails', swatch: ['#8a6a4a', '#2a1a0e'], value: null },
    { id: 'ebony', name: 'Midnight Ebony', swatch: ['#3a2a24', '#0c0706'], value: 'ebony', earn: { challenge: 1 } },
    { id: 'carbon', name: 'Brushed Carbon', swatch: ['#8a8e98', '#22242a'], value: 'carbon', earn: { challenge: 5 } },
    { id: 'walnut', name: 'Heritage Walnut', swatch: ['#b27a4a', '#3a1a0a'], value: 'walnut', earn: { hard: 5 } },
  ] },
  hardware: { label: 'HARDWARE', options: [
    { id: 'house', name: 'Room Hardware', swatch: ['#d2a850', '#6a5020'], value: null },
    { id: 'gold', name: 'Polished Gold', swatch: ['#f6d27a', '#a87a1c'], value: 'gold', earn: { challenge: 3 } },
    { id: 'chrome', name: 'Mirror Chrome', swatch: ['#e8eef6', '#7a8696'], value: 'chrome', earn: { challenge: 7 } },
    { id: 'nickel', name: 'Satin Nickel', swatch: ['#c0c4ca', '#6a6e76'], value: 'nickel', earn: { hard: 3 } },
  ] },
  ballset: { label: 'BALL SET', options: [
    { id: 'house', name: 'Classic Set', swatch: ['#f5c518', '#d4302b'], value: null },
    { id: 'neon', name: 'Neon Set', swatch: ['#ff2a4d', '#00e08a'], value: 'neon', earn: { challenge: 4 } },
    { id: 'jewel', name: 'Jewel Set', swatch: ['#b0122e', '#0c7a4a'], value: 'jewel', earn: { challenge: 6 } },
    { id: 'pastel', name: 'Pastel Set', swatch: ['#f08a8a', '#7aa6e8'], value: 'pastel', earn: { hard: 2 } },
  ] },
  chalk: { label: 'CHALK', options: [
    { id: 'house', name: 'Blue Chalk', swatch: ['#6a9ad8', '#2a4a88'], value: null },
    { id: 'gold', name: 'Gold Chalk', swatch: ['#f6d27a', '#a87a1c'], value: 0xe8b84a, earn: { challenge: 2 } },
    { id: 'ember', name: 'Ember Chalk', swatch: ['#ff9a3a', '#8a2a06'], value: 0xff7a28, earn: { challenge: 7 } },
    { id: 'lime', name: 'Lime Chalk', swatch: ['#b6f05a', '#4a8a14'], value: 0x9ee03a, earn: { hard: 1 } },
    { id: 'rose', name: 'Rose Chalk', swatch: ['#ff8ab4', '#a02a5a'], value: 0xf06a98, earn: { hard: 4 } },
  ] },
};
export const lookOption = (cat, id) => { const o = LOOKS[cat].options; return o.find((x) => x.id === id) || o[0]; };

/** Reward kinds and the save bucket each lives in. */
export const BUCKET = { cue: 'cues', cloth: 'cloths', rail: 'rails', hardware: 'hardware', ballset: 'ballsets', chalk: 'chalks', title: 'titles', trophy: 'trophies' };

/** One optional objective per chapter. `test(stats, [yourRacks, theirRacks])` is checked when you win; passing pays `reward` once. */
export const CHALLENGES = [
  { id: 'sweep', name: 'Clean Sweep', text: "Win without losing a rack", test: (s, sc) => sc[1] === 0, reward: [{ kind: 'rail', id: 'ebony' }] },
  { id: 'bank', name: 'Lucky Bank', text: 'Bank a shot off the rail', test: (s) => s.banks >= 1, reward: [{ kind: 'chalk', id: 'gold' }] },
  { id: 'run4', name: 'Run of Four', text: 'Pot four balls in a row', test: (s) => s.bestRun >= 4, reward: [{ kind: 'hardware', id: 'gold' }] },
  { id: 'double', name: 'Double Strike', text: 'Pot two balls with one shot', test: (s) => s.bestShot >= 2, reward: [{ kind: 'ballset', id: 'neon' }] },
  { id: 'pure', name: 'Pure Geometry', text: 'Win without using a power', test: (s) => s.powers === 0, reward: [{ kind: 'rail', id: 'carbon' }] },
  { id: 'sharp', name: 'Sharpshooter', text: 'Hit 60% of your shots (8 or more)', test: (s) => s.shots >= 8 && s.hits / s.shots >= 0.6, reward: [{ kind: 'ballset', id: 'jewel' }] },
  { id: 'perfect', name: 'The Perfect Finish', text: 'Win without losing a rack', test: (s, sc) => sc[1] === 0, reward: [{ kind: 'hardware', id: 'chrome' }, { kind: 'chalk', id: 'ember' }] },
];

/** What beating a chapter in Hard Mode pays the first time (index 0 = chapter 1). */
export const HARD_REWARDS = [
  [{ kind: 'chalk', id: 'lime' }], [{ kind: 'ballset', id: 'pastel' }], [{ kind: 'hardware', id: 'nickel' }], [{ kind: 'chalk', id: 'rose' }],
  [{ kind: 'rail', id: 'walnut' }], [{ kind: 'cloth', id: 'obsidian' }], [{ kind: 'title', id: 'legend' }],
];
