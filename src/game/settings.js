// Persistent settings. Storage can be blocked (private windows, embedded previews), so every
// access is guarded and the game works fine without it.

const KEY = 'explodingpool.settings.v1';
const OLD_KEYS = ['railclub.settings.v1'];      // saves from before the rename stay readable
const DEFAULTS = {
  guide: 'pro',          // 'pro' (line + ghost + deflection lines) | 'line' | 'off'
  musicVol: 0.3,         // 0..1  (Settings > Audio)
  sfxVol: 0.65,          // 0..1
  powersOn: false,       // Power Rules choice for matches against the computer (Powers Off first)
  tips: true,            // Settings > Gameplay > Show Gameplay Tips
  ambience: true,        // the quiet room tone
  voices: true,          // the spoken lines in the story scenes and rival quotes
  muteAll: false,
  difficulty: 'medium',
  pool: false,
  wave: false,
  wins: [0, 0],          // lifetime: [you, opponent]
  name1: 'PLAYER 1',
  name2: 'PLAYER 2',
  raceTo: 3,
  mode: '8ball',
  cue: 'maple',
  quality: 'auto',
  aimAssist: 'normal',   // 'easy' full guide + gentler opponent | 'normal' | 'hard' short guide + sharper opponent
  turnCard: true,        // the YOUR TURN / OPPONENT'S TURN banner
  replays: 'big',        // 'all' | 'big' | 'off'  (shot replays)
  calmLights: false,     // Calm Mode: each part can be quieted on its own
  calmCrowd: false,
  calmShake: false,
  calmFlash: false,
  ballStyle: 'off',      // Accessibility: 'off' | 'patterns' | 'contrast'
  largeText: false,
  muteIndicator: true,
  reduceFlash: false,
  hiGuides: false,
  lastPocket: true,      // 8-ball bar rules: the 8 goes in the pocket of the group's last ball, and the 8 sunk on the break wins (off = the national BCA rules)
  motion: 'on',          // 'on' = always glide, 'system' = follow the OS reduce-motion setting
};

export class Settings {
  constructor() {
    this.data = { ...DEFAULTS };
    try {
      let raw = localStorage.getItem(KEY);
      if (!raw) for (const k of OLD_KEYS) { raw = localStorage.getItem(k); if (raw) break; }
      if (raw) Object.assign(this.data, JSON.parse(raw));
    } catch { /* storage unavailable */ }
  }
  get(k) { return this.data[k]; }
  set(k, v) {
    this.data[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ }
  }
}
