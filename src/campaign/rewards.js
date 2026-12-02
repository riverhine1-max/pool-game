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
  return `Trophy: ${(TROPHIES.find((t) => t.id === r.id) || { name: '' }).name}`;
}
