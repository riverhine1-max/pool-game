// Named camera positions inside the one billiards room. Units: metres, three.js axes
// (X along the table's long side, Y up, Z toward the viewer; the table is centred on the origin,
// the cloth is at Y = 0 and north is -Z).
//
// `focus` / `aperture` / `maxblur` drive the shallow depth of field in the cinematic views.
// The gameplay view is computed (orthographic overhead) in world.js.

export const VIEWS = {
  menu: {
    pos: [-1.70, 0.21, -0.34], target: [-0.9, 0.10, -0.5], fov: 48,
    focus: 0.55, aperture: 0.0026, maxblur: 0.013,
    light: { key: 3.2, fill: 0.5, kp: [-1.5, 1.1, -0.2], kt: [-1.0, 0, -0.35] },
  },
  select: {
    // the board is 70% of the frame wide at this distance (the reference measurement)
    pos: [0, 0.55, 1.21], target: [0, 0.84, -1.62], fov: 34,
    focus: 2.83, aperture: 0.0004, maxblur: 0.004,
    light: { key: 2.6, fill: 0.5, kp: [-1.7, 1.2, 0.5], kt: [0, 0.8, -1.6] },
  },
  cues: {
    // butt (brass cap) lower-right, shaft running away to the upper-left, as in the reference
    pos: [0.40, 0.17, 0.66], target: [-0.20, 0.0, 0.05], fov: 38,
    focus: 0.45, aperture: 0.0022, maxblur: 0.013,
    light: { key: 3.4, fill: 0.5, kp: [0.3, 1.0, 0.5], kt: [0.2, 0, 0.3] },
  },
  results: {
    pos: [1.06, 0.21, 0.33], target: [1.09, 0.12, 0.58], fov: 46,
    focus: 0.3, aperture: 0.0035, maxblur: 0.014,
    light: { key: 3.0, fill: 0.5, kp: [0.85, 1.0, 0.1], kt: [1.26, 0, 0.62] },
  },
  props: {
    menuBallScale: 1.7,
    menuOne: [-0.98, 0.0486, -0.34], menuOneRot: [0, 0.1, -0.45],
    menuNine: [-0.80, 0.0486, -0.20], menuNineRot: [0, 0.05, -0.5],
    board: [0, 0.8, -1.62],
    cueTip: [-1.07, 0.0155, -0.08], cueDir: [0.964, 0.0, 0.268],
    resultBallScale: 1.45,
    resultBall: [1.235, 0.058, 0.640], resultBallRot: [0.2, 0.5, 0.1], resultBallFace: [-0.3, 0.35, -0.9],
    resultCueTip: [0.85, 0.0155, 0.28], resultCueDir: [1, 0, 0.12],
  },
};
