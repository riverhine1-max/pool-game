// The seven chapters of the campaign: who you play, where, how hard, how long, and the words around each match.
// `arena` is the venue the match is played in today; `venue` is the venue it is meant to have once the new scenes exist.
export const CHAPTERS = [
  { id: 1, title: 'The First Rack', rival: 'Dusty Pete', short: 'DUSTY PETE', venue: 'The Walnut Room', arena: 'walnut', difficulty: 'easy', raceTo: 3, powers: [],
    intro: 'Pete has run this room since before you could hold a cue. Beat him and the League will learn your name.', win: 'Pete tips his cap. "Keep that maple close, kid."' },
  { id: 2, title: 'The Corner Bar', rival: 'Lucy "Lucky" Moreno', short: 'LUCKY MORENO', venue: 'The Corner Bar', arena: 'cornerbar', difficulty: 'easy', raceTo: 3, powers: [],
    intro: 'Lucky has never lost a rack under the jukebox. The coin round her neck says she never will.', win: 'Lucy flips the coin to you. "Luck runs out. Skill doesn\'t."' },
  { id: 3, title: 'The Back Room', rival: 'Vince "Two-Fingers" Calloway', short: 'TWO-FINGERS', venue: 'The Back Room', arena: 'backroom', difficulty: 'medium', raceTo: 4, powers: [],
    intro: 'Money talks in the back room, and Vince does most of the talking. Keep your head and take his roll.', win: 'Vince peels off a bill and slides it across the rail. "Fair."' },
  { id: 4, title: 'The Bowling Lounge', rival: 'Mina Okafor', short: 'MINA OKAFOR', venue: 'The Bowling Lounge', arena: 'bowling', difficulty: 'medium', raceTo: 4, powers: [],
    intro: 'Mina captains the league that rents the lanes next door. She plays pool the way she bowls: clean, and without mercy.', win: 'Mina smirks. "Come back when you\'ve earned a seat."' },
  { id: 5, title: 'The Qualifier', rival: 'Dr. Elias Hart', short: 'DR. HART', venue: 'The Pro Hall', arena: 'prohall', difficulty: 'hard', raceTo: 5, powers: [{ id: 'shield', tier: 1 }],
    intro: 'Hart used to teach physics. Now he teaches angles, and his Shield turns your best shot away.', win: 'Hart closes his notebook. "Your angles surprised me. That is rare."' },
  { id: 6, title: 'The Rooftop Semifinal', rival: 'Sofia "The Comet" Reyes', short: 'THE COMET', venue: 'The Rooftop', arena: 'rooftop', difficulty: 'hard', raceTo: 5, powers: [{ id: 'curve', tier: 1 }],
    intro: 'Sofia bends the cue ball round anything in her way. Under the city lights, nothing is ever a straight shot.', win: 'Sofia salutes with her cue. "See you in the final."' },
  { id: 7, title: 'The Final Rack', rival: 'Julian "The Blast" Voss', short: 'THE BLAST', venue: 'The World Championship Arena', arena: 'arena', difficulty: 'impossible', raceTo: 7, powers: [{ id: 'explosion', tier: 2 }, { id: 'pull', tier: 2 }],
    intro: 'Voss invented the exploding break and has not lost in years. One rack decides who the League remembers.', win: 'The crowd rises. The Blast bows his head. The League has a new champion.' },
];
export const CHAPTER_COUNT = CHAPTERS.length;

// ---- Hard matches: the same rival, a tier tougher, a rack longer, and armed ----
const UP = { easy: 'medium', medium: 'hard', hard: 'impossible', impossible: 'impossible' };
const HARD_POWERS = [
  [{ id: 'curve', tier: 1 }], [{ id: 'shield', tier: 1 }], [{ id: 'swap', tier: 1 }], [{ id: 'explosion', tier: 1 }],
  [{ id: 'shield', tier: 2 }, { id: 'curve', tier: 1 }], [{ id: 'curve', tier: 2 }, { id: 'shield', tier: 1 }], [{ id: 'explosion', tier: 3 }, { id: 'pull', tier: 3 }],
];
/** The chapter as it is played: a Hard match raises the AI a tier, adds a rack to the race and arms the rival. A 9-Ball race is a rack shorter (a 9-Ball rack is quick). */
export function chapterFor(i, hard = false, nine = false) {
  const c = CHAPTERS[i]; if (!hard && !nine) return c;
  const base = hard ? { ...c, hard: true, difficulty: UP[c.difficulty] || c.difficulty, raceTo: c.raceTo + 1, powers: HARD_POWERS[i] } : { ...c };
  if (nine) { base.nine = true; base.raceTo = Math.max(2, base.raceTo - 1); }
  return base;
}

// ---- the words around each match, played as a short typed scene before the first rack ----
export const SCENES = [
  [['', 'The Walnut Room. Rain on the windows, and a rack waiting.'], ['DUSTY PETE', '"Sit down, kid. I\'ll go easy on you. Once."']],
  [['', 'The Corner Bar. The jukebox thumps through the wall.'], ['LUCKY MORENO', '"Call it in the air. I never need to."']],
  [['', 'The Back Room. Smoke, green lamps and a roll of cash on the rail.'], ['TWO-FINGERS', '"Money talks, friend. Let\'s hear what yours says."']],
  [['', 'The Bowling Lounge. Pins crash next door; neon hums overhead.'], ['MINA OKAFOR', '"Strikes are boring. I prefer a clean sweep."']],
  [['', 'The Pro Hall. Silence, tiers of seats and a scoreboard.'], ['DR. HART', '"Every shot is a theorem. Let me show you the proof."']],
  [['', 'The Rooftop. The city glitters below; the wind is rising.'], ['THE COMET', '"Straight shots are for people with no imagination."']],
  [['', 'The World Championship Arena. The crowd is on its feet.'], ['THE BLAST', '"Seven years undefeated. Make it count."']],
];
export const HARD_SCENE_TAG = 'HARD MODE · A TIER TOUGHER · ONE RACK LONGER';
export const EPILOGUE = [
  'The last frame is sealed. The wall is full.',
  'Seven rivals, seven rooms, and a case of trophies that was empty this morning.',
  'The League has a new champion.',
  'But the rivals have been practising. The wall is open again: harder rivals, longer races, and rewards you have not seen.',
];
