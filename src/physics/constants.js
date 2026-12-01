// Physical constants. SI units everywhere (metres, seconds, kilograms, radians).
// Values are drawn from published pool-physics work (Alciatore, Mathavan, Han,
// the Pooltool defaults) and then tuned for game feel.

export const R = 0.028575;            // ball radius: 2.25" ball
export const BALL_MASS = 0.17;         // kg
export const G = 9.81;
export const I_FACTOR = 2 / 5;         // solid sphere: I = 2/5 m R^2

// Regulation 9 ft table: 100" x 50" playing surface (cushion nose to cushion nose).
export const TABLE_L = 2.54;
export const TABLE_W = 1.27;

export const CLOTH = {
  muSlide: 0.2,        // sliding friction, ball on cloth
  muRoll: 0.03,        // rolling resistance (game-tuned: a real cloth is ~0.01, which feels floaty on screen)
  spinDecay: 12,       // rad/s^2 lost by english (z-spin) on the cloth
  stopSpeed: 0.006,    // below this a rolling ball just stops (m/s)
};

export const BALL_BALL = {
  restitution: 0.95,
  friction: 0.05,      // ball-ball sliding friction -> cut-induced throw + spin transfer
};

export const CUSHION = {
  // Nose height is 63.5% of ball diameter on a regulation table (1.27 R above the bed),
  // so the contact point on the ball sits 0.27 R above its centre.
  sinTheta: 0.27,
  minRestitution: 0.55,
  maxRestitution: 0.92,
  jawRestitution: 0.55, // pocket knuckles are harder and deader than rail rubber
};

export const POCKETS = {
  cornerCapR: 0.056,   // radius at which a ball is considered gone
  sideCapR: 0.052,
  cornerSetBack: 0.088, // where the rail rubber stops, measured from the corner
  sideHalfMouth: 0.062, // side pocket: rail stops this far either side of centre
  knuckleR: 0.0115,     // rounded rubber ends at the pocket mouth
};

// Cue / stick
export const CUE = {
  maxSpeed: 9.4,        // m/s off a full-power stroke (a pro break is ~9-10)
  powerCurve: 1.55,     // finer control at low power
  maxOffset: 0.6,       // max tip offset from centre as a fraction of R before miscue territory
  squirtPerOffset: 0.05,// rad of deflection per unit of side offset (opposite the english)
  maxElevation: 0.6,    // rad (~34 deg) of butt elevation for masse
};

export const EPS = 1e-9;
