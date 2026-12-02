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
