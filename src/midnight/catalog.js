// The Midnight Rail's catalogue: the five rivals, the 30 regular cosmetics (24 bought with Style Points, 6 earned by clearing chapters) and the 9 Vault
// cosmetics (accomplishment only). Names, prices and assignments are the handoff's proposed defaults (specs 02 and 03).

export const RIVALS = [
  { id: 'rico', name: 'Rico "The Rail" Mendez', short: 'RICO', num: 'I', specialty: 'BANKS', difficulty: 'medium', race: 3, bias: 'bank', blurb: 'Rail-first creativity: single and double banks.' },
  { id: 'selene', name: 'Selene Vale', short: 'SELENE', num: 'II', specialty: 'SPIN', difficulty: 'hard', race: 3, bias: 'spin', blurb: 'Finesse: draw, follow, side spin and position.' },
  { id: 'duke', name: 'Duke Mercer', short: 'DUKE', num: 'III', specialty: 'COMBINATIONS', difficulty: 'hard', race: 4, bias: 'combo', blurb: 'Chain reactions, combinations and multi-pots.' },
  { id: 'ivy', name: 'Ivy Knox', short: 'IVY', num: 'IV', specialty: 'KICKS', difficulty: 'hard', race: 4, bias: 'kick', blurb: 'Cushion-first contacts and recoveries.' },
  { id: 'vincent', name: 'Vincent "The Magician" Cross', short: 'VINCENT', num: 'V', specialty: 'TRICKSHOTS', difficulty: 'impossible', race: 5, bias: 'all', blurb: 'Every trickshot; poor at routine pots.' },
];
export const MR_MODES = ['eight', 'nine', 'challenge', 'eightHard', 'nineHard'];

const R = (id, cat, name, sp, reward) => ({ id, cat, name, sp: sp ?? null, reward: reward ?? null });
export const REGULAR = [
  R('MR01', 'Shirt', 'Ivory Oxford', 150), R('MR02', 'Shirt', 'Obsidian Dress Shirt', 200), R('MR03', 'Shirt', 'Burgundy Silk', 300), R('MR04', 'Shirt', 'Slate Pinstripe', 250),
  R('MR05', 'Outer layer', 'Walnut Waistcoat', 350), R('MR06', 'Outer layer', 'Emerald Velvet', null, 'selene'), R('MR07', 'Outer layer', 'Rail Burgundy Vest', null, 'rico'), R('MR08', 'Outer layer', 'Midnight Blazer', 550),
  R('MR09', 'Hairstyle', 'Swept Back', 200), R('MR10', 'Hairstyle', 'Side Part', 200), R('MR11', 'Hairstyle', 'Textured Crop', 200),
  R('MR12', 'Accessory', 'Brass Cufflinks', 200), R('MR13', 'Accessory', 'Black Leather Billiards Glove', 300), R('MR14', 'Accessory', 'Silver Chronograph', 400),
  R('MR15', 'Pose', 'The Professional', 250), R('MR16', 'Pose', 'The Challenger', 250), R('MR17', 'Pose', 'The Gentleman', 350), R('MR18', 'Pose', 'The Showman', 450),
  R('MR19', 'Match intro', 'Brass Spotlight', 350), R('MR20', 'Match intro', 'Midnight Curtain', 500), R('MR21', 'Match intro', 'Inner Circle', null, 'all'),
  R('MR22', 'Ball trail', 'Copper Chain', null, 'duke'), R('MR23', 'Ball trail', 'Blue Rail', null, 'ivy'), R('MR24', 'Ball trail', 'Emerald Whisper', 500),
  R('MR25', 'Table finish', 'Smoked Walnut', 500), R('MR26', 'Table finish', 'Ebony Brass', 650),
  R('MR27', 'Table cloth', 'Deep Violet', null, 'vincent'), R('MR28', 'Table cloth', 'Midnight Teal', 350),
  R('MR29', 'Nameplate', 'Brass Engraving', 250), R('MR30', 'Nameplate', 'Velvet Crest', 350),
];
export const VAULT = [
  { id: 'V01', name: 'Blackrail Legacy', cat: 'Cue appearance', rule: 'Clear all five of Vincent\'s matches' },
  { id: 'V02', name: 'Midnight Monarch', cat: 'Table finish', rule: 'Win a race-to-2 or longer match against each of the five without dropping a rack' },
  { id: 'V03', name: 'Royal Velvet', cat: 'Table cloth', rule: 'Complete all 25 Challenge Wall puzzles' },
  { id: 'V04', name: 'Golden Phantom', cat: 'Ball trail', rule: 'Pot three balls in one legal competitive shot without a power' },
  { id: 'V05', name: 'Eclipse', cat: 'Ball trail', rule: 'Win a match with a legal three-rail trickshot finish' },
  { id: 'V06', name: 'The Aristocrat', cat: 'Outfit', rule: 'Earn 10,000 lifetime Style Points from matches' },
  { id: 'V07', name: 'The Collector', cat: 'Accessory set', rule: 'Own all 30 regular Midnight Rail cosmetics' },
  { id: 'V08', name: 'The Untouchable', cat: 'Pose', rule: 'Beat Vincent with zero fouls and zero powers' },
  { id: 'V09', name: 'The Grand Illusion', cat: 'Match intro', rule: 'Save an exceptional replay in each of the five disciplines' },
];
export const DISCIPLINES = ['bank', 'spin', 'combo', 'kick', 'mixed'];
export const CHALLENGE_REWARD = [100, 200, 350, 500, 1000];          // per level, 1 to 5
export const CHALLENGE_TOTAL = CHALLENGE_REWARD.reduce((a, b) => a + b, 0) * 5;

/** Style Point values for a legal shot (highest eligible category once, plus the finish bonus). */
export const SP_VALUES = { bank: 25, kick: 35, combo: 40, double: 60, triple: 150, finish: 200 };
