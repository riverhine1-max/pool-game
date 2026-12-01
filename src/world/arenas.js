// The four venues. Each one is a difficulty: a stronger opponent plays in a grander room.
// Pure data, so the menus can read it without touching the 3D code.

export const ARENAS = [
  {
    id: 'walnut', tier: 'ROOKIE', venue: 'THE WALNUT ROOM', caption: 'The Walnut Room', difficulty: 'easy', blurb: 'Forgiving accuracy and generous aiming help.',
    cloth: [0, 68, 82], rail: 'walnut', hardware: 'brass', sights: 0xd2a850, apron: 0x2a1209,
    keyColor: 0xfff1e6, board: 'teal',
  },
  {
    id: 'break', tier: 'HUSTLER', venue: 'THE BREAK ROOM', caption: 'The Break Room', difficulty: 'medium', blurb: 'Better accuracy and basic cue-ball positioning.',
    cloth: [4, 98, 118], rail: 'ebony', hardware: 'nickel', sights: 0xe8e4da, apron: 0x14110f,
    keyColor: 0xffe9cf, board: 'black',
  },
  {
    id: 'prohall', tier: 'ELITE', venue: 'THE PRO HALL', caption: 'The Pro Hall', difficulty: 'hard', blurb: 'Strong positioning, and powers used when it counts.',
    cloth: [0, 50, 236], rail: 'carbon', hardware: 'chrome', sights: 0xe6ebf0, apron: 0x0c0d10,
    keyColor: 0xe6eeff, board: 'black',
  },
  {
    id: 'arena', tier: 'WORLD CHAMP', venue: 'WORLD CHAMPIONSHIP ARENA', caption: 'World Championship Arena', difficulty: 'impossible', blurb: 'The best shot planning, with the least aiming help.',
    cloth: [0, 86, 248], rail: 'carbon', hardware: 'gold', sights: 0xf1e6b8, apron: 0x0b0b0e,
    keyColor: 0xf4f0ff, board: 'black',
  },
];

export const arenaById = (id) => ARENAS.find((a) => a.id === id) || ARENAS[0];
export const arenaForDifficulty = (d) => ARENAS.find((a) => a.difficulty === d) || ARENAS[0];

/** Names the computer opponent can carry. Never your own name; a fresh one each match. */
export const OPPONENT_NAMES = [
  'ALEX', 'JORDAN', 'CASEY', 'MORGAN', 'RILEY', 'QUINN', 'SAM', 'DEVON', 'TAYLOR', 'AVERY', 'JESSE', 'DREW', 'KAI', 'MAX',
  'NOVA', 'FINN', 'ROWAN', 'LEO', 'HARPER', 'SKYLER', 'REMY', 'BLAKE', 'EMERY', 'SAGE', 'CODY', 'PARKER', 'ZANE', 'MILO',
  'SLIM', 'RACK', 'EIGHT', 'COLE', 'DUKE', 'JUNO', 'TESS', 'WREN', 'BEN', 'NINA', 'OMAR', 'LUCA',
];
export function randomOpponent(avoid = []) {
  const bad = new Set(avoid.map((s) => String(s).toUpperCase()));
  const pool = OPPONENT_NAMES.filter((n) => !bad.has(n));
  return pool[Math.floor(Math.random() * pool.length)] || 'ALEX';
}
