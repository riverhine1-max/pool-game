// Campaign rewards: what each rival hands over when you beat them for the first time. All of it is cosmetic
// (cues, table cloths, titles and the trophies in the wall's case) and none of it touches the cue ball.
// Pure data, so the menus and the tests can read it without touching the 3D code.

/** Table cloths. `cloth` is [r, g, b] for the felt; null means "whatever the room uses". */
export const CLOTHS = [
  { id: 'house', name: 'House Cloth', cloth: null, swatch: ['#1c8a96', '#06303a'] },
  { id: 'burgundy', name: 'Burgundy Felt', cloth: [122, 16, 40], swatch: ['#b02a4a', '#44081a'] },
  { id: 'violet', name: 'Midnight Violet', cloth: [74, 34, 138], swatch: ['#8a5ae0', '#26104a'] },
  { id: 'slate', name: 'Rooftop Slate', cloth: [62, 76, 94], swatch: ['#8aa0b8', '#222c38'] },
  { id: 'ember', name: 'Champion Ember', cloth: [156, 54, 22], swatch: ['#f08a3a', '#4a1606'] },
  { id: 'obsidian', name: 'Legend Obsidian', cloth: [30, 34, 46], swatch: ['#5a6480', '#0a0c14'] },
  { id: 'emerald', name: 'Emerald Baize', cloth: [20, 112, 66], swatch: ['#3ab07a', '#0a3a22'] },
  { id: 'navy', name: 'Harbour Navy', cloth: [24, 52, 112], swatch: ['#4a7ad0', '#0c1a46'] },
  { id: 'sand', name: 'Desert Sand', cloth: [158, 134, 88], swatch: ['#d8c088', '#5a4824'] },
  { id: 'graphite', name: 'Graphite', cloth: [56, 60, 66], swatch: ['#8a9098', '#1c1e22'] },
  { id: 'plum', name: 'Plum Velvet', cloth: [92, 30, 86], swatch: ['#b05aa8', '#32102e'] },
  { id: 'coral', name: 'Sunset Coral', cloth: [196, 82, 70], swatch: ['#ff9a86', '#6a1e16'] },
];
export const clothById = (id) => CLOTHS.find((c) => c.id === id) || CLOTHS[0];

/** Titles, shown on the Career board and the chapter wall. The best one you have earned is the one that shows. */
export const TITLES = [                                   // in order of standing: the highest one you own is the one that shows
  { id: 'rookie', name: 'Rack Rookie' },
  { id: 'regular', name: 'Regular' },
  { id: 'barfly', name: 'Barfly' },
  { id: 'lucky', name: 'Lucky' },
  { id: 'hustler', name: 'Hustler' },
  { id: 'highroller', name: 'High Roller' },
  { id: 'laneshark', name: 'Lane Shark' },
  { id: 'pinsplitter', name: 'Pin Splitter' },
  { id: 'professor', name: 'The Professor' },
  { id: 'straight', name: 'Straight Shooter' },
  { id: 'shootingstar', name: 'Shooting Star' },
  { id: 'worldchamp', name: 'World Champion' },
  { id: 'legend', name: 'Legend' },
];
export const titleById = (id) => TITLES.find((t) => t.id === id) || null;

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
  cloth: { label: 'TABLE CLOTH', options: CLOTHS.map((c) => ({ id: c.id, name: c.name, swatch: c.swatch, value: c.cloth })) },
  rail: { label: 'RAILS', options: [
    { id: 'house', name: 'Room Rails', swatch: ['#8a6a4a', '#2a1a0e'], value: null },
    { id: 'ebony', name: 'Midnight Ebony', swatch: ['#3a2a24', '#0c0706'], value: 'ebony' },
    { id: 'carbon', name: 'Brushed Carbon', swatch: ['#8a8e98', '#22242a'], value: 'carbon' },
    { id: 'walnut', name: 'Heritage Walnut', swatch: ['#b27a4a', '#3a1a0a'], value: 'walnut' },
    { id: 'maple', name: 'Honey Maple', swatch: ['#e0b878', '#6a4a22'], value: 'maple' },
    { id: 'cherry', name: 'Red Cherry', swatch: ['#b04a2a', '#3a1208'], value: 'cherry' },
    { id: 'ivory', name: 'Ivory Lacquer', swatch: ['#f2ead6', '#a89a7a'], value: 'ivory' },
  ] },
  hardware: { label: 'HARDWARE', options: [
    { id: 'house', name: 'Room Hardware', swatch: ['#d2a850', '#6a5020'], value: null },
    { id: 'gold', name: 'Polished Gold', swatch: ['#f6d27a', '#a87a1c'], value: 'gold' },
    { id: 'chrome', name: 'Mirror Chrome', swatch: ['#e8eef6', '#7a8696'], value: 'chrome' },
    { id: 'nickel', name: 'Satin Nickel', swatch: ['#c0c4ca', '#6a6e76'], value: 'nickel' },
    { id: 'copper', name: 'Burnished Copper', swatch: ['#e09a6a', '#7a3a18'], value: 'copper' },
    { id: 'gunmetal', name: 'Gunmetal', swatch: ['#8a8f98', '#2a2c32'], value: 'gunmetal' },
    { id: 'rosegold', name: 'Rose Gold', swatch: ['#f0b8a0', '#a8604a'], value: 'rosegold' },
  ] },
  ballset: { label: 'BALL SET', options: [
    { id: 'house', name: 'Classic Set', swatch: ['#f5c518', '#d4302b'], value: null },
    { id: 'neon', name: 'Neon Set', swatch: ['#ff2a4d', '#00e08a'], value: 'neon' },
    { id: 'jewel', name: 'Jewel Set', swatch: ['#b0122e', '#0c7a4a'], value: 'jewel' },
    { id: 'pastel', name: 'Pastel Set', swatch: ['#f08a8a', '#7aa6e8'], value: 'pastel' },
    { id: 'ocean', name: 'Ocean Set', swatch: ['#1aa6c8', '#12408a'], value: 'ocean' },
    { id: 'sunset', name: 'Sunset Set', swatch: ['#ff8a3a', '#c02a5a'], value: 'sunset' },
    { id: 'mono', name: 'Mono Set', swatch: ['#d8d8dc', '#3a3a42'], value: 'mono' },
  ] },
  chalk: { label: 'CHALK', options: [
    { id: 'house', name: 'Blue Chalk', swatch: ['#6a9ad8', '#2a4a88'], value: null },
    { id: 'gold', name: 'Gold Chalk', swatch: ['#f6d27a', '#a87a1c'], value: 0xe8b84a },
    { id: 'ember', name: 'Ember Chalk', swatch: ['#ff9a3a', '#8a2a06'], value: 0xff7a28 },
    { id: 'lime', name: 'Lime Chalk', swatch: ['#b6f05a', '#4a8a14'], value: 0x9ee03a },
    { id: 'rose', name: 'Rose Chalk', swatch: ['#ff8ab4', '#a02a5a'], value: 0xf06a98 },
    { id: 'violet', name: 'Violet Chalk', swatch: ['#c49aff', '#5a2aa0'], value: 0xa87aee },
    { id: 'cyan', name: 'Cyan Chalk', swatch: ['#7aeaf2', '#1a7a88'], value: 0x4ad8e6 },
    { id: 'silver', name: 'Silver Chalk', swatch: ['#f0f2f6', '#8a909c'], value: 0xdfe3ea },
  ] },
};
export const lookOption = (cat, id) => { const o = LOOKS[cat].options; return o.find((x) => x.id === id) || o[0]; };

/** Reward kinds and the save bucket each lives in. */
export const BUCKET = { cue: 'cues', cloth: 'cloths', rail: 'rails', hardware: 'hardware', ballset: 'ballsets', chalk: 'chalks', title: 'titles', trophy: 'trophies' };

/** One optional objective per chapter. `test(stats, [yourRacks, theirRacks])` is checked when you win the Challenge match. */
export const CHALLENGES = [
  { id: 'sweep', name: 'Clean Sweep', text: 'Win without losing a rack', test: (s, sc) => sc[1] === 0 },
  { id: 'bank', name: 'Lucky Bank', text: 'Bank a shot off the rail', test: (s) => s.banks >= 1 },
  { id: 'run4', name: 'Run of Four', text: 'Pot four balls in a row', test: (s) => s.bestRun >= 4 },
  { id: 'double', name: 'Double Strike', text: 'Pot two balls with one shot', test: (s) => s.bestShot >= 2 },
  { id: 'pure', name: 'Pure Geometry', text: 'Win without using a power', test: (s) => s.powers === 0 },
  { id: 'sharp', name: 'Sharpshooter', text: 'Hit 60% of your shots (8 or more)', test: (s) => s.shots >= 8 && s.hits / s.shots >= 0.6 },
  { id: 'perfect', name: 'The Perfect Finish', text: 'Win without losing a rack', test: (s, sc) => sc[1] === 0 },
];

// ---------------------------------------------------------------------------------------------------------------------
// What each of a chapter's five matches pays the first time it is won: 8-Ball and 9-Ball one reward each, the Challenge two, and each
// Hard match two. The better the match, the better the prize, and later chapters pay better than earlier ones. Every cosmetic in the
// game is earned exactly once here (the tests check that nothing is missing or paid twice). The rival's trophy for the wall's case is
// a bonus on a chapter's first clear and is not counted here.
const R = (kind, id) => ({ kind, id });
export const MODE_REWARDS = [
  { eight: [R('cue', 'petes')], nine: [R('title', 'rookie')],
    challenge: [R('rail', 'ebony'), R('chalk', 'gold')], eightHard: [R('title', 'regular'), R('chalk', 'lime')], nineHard: [R('cloth', 'emerald'), R('chalk', 'cyan')] },
  { eight: [R('cue', 'lucky')], nine: [R('title', 'barfly')],
    challenge: [R('cloth', 'burgundy'), R('chalk', 'violet')], eightHard: [R('title', 'lucky'), R('cloth', 'navy')], nineHard: [R('ballset', 'pastel'), R('chalk', 'silver')] },
  { eight: [R('cue', 'twofingers')], nine: [R('title', 'highroller')],
    challenge: [R('hardware', 'gold'), R('ballset', 'mono')], eightHard: [R('title', 'hustler'), R('rail', 'maple')], nineHard: [R('cloth', 'sand'), R('hardware', 'copper')] },
  { eight: [R('cue', 'strikezone')], nine: [R('title', 'pinsplitter')],
    challenge: [R('ballset', 'neon'), R('cloth', 'violet')], eightHard: [R('title', 'laneshark'), R('chalk', 'rose')], nineHard: [R('ballset', 'ocean'), R('rail', 'cherry')] },
  { eight: [R('cue', 'angle')], nine: [R('title', 'straight')],
    challenge: [R('rail', 'carbon'), R('cloth', 'graphite')], eightHard: [R('title', 'professor'), R('hardware', 'gunmetal')], nineHard: [R('ballset', 'sunset'), R('cloth', 'plum')] },
  { eight: [R('cue', 'comet')], nine: [R('cloth', 'coral')],
    challenge: [R('ballset', 'jewel'), R('rail', 'ivory')], eightHard: [R('title', 'shootingstar'), R('hardware', 'nickel')], nineHard: [R('hardware', 'rosegold'), R('cloth', 'slate')] },
  { eight: [R('cue', 'blast')], nine: [R('cloth', 'ember')],
    challenge: [R('hardware', 'chrome'), R('chalk', 'ember')], eightHard: [R('title', 'worldchamp'), R('cloth', 'obsidian')], nineHard: [R('title', 'legend'), R('rail', 'walnut')] },
];
/** The rewards a match pays the first time it is won. */
export const rewardsFor = (i, mode) => (MODE_REWARDS[i] && MODE_REWARDS[i][mode]) || [];
/** Where a cosmetic comes from: { chapter (1-based), mode } or null, for the lock labels. */
export function earnOf(kind, id) {
  for (let i = 0; i < MODE_REWARDS.length; i++) for (const [mode, list] of Object.entries(MODE_REWARDS[i])) if (list.some((r) => r.kind === kind && r.id === id)) return { chapter: i + 1, mode };
  return null;
}
