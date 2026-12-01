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
  },
  select: {
    pos: [0, 0.62, 1.55], target: [0, 0.78, -1.6], fov: 34,
    focus: 3.1, aperture: 0.0004, maxblur: 0.004,
  },
  cues: {
    pos: [-0.2, 0.42, 0.9], target: [0.45, 0.02, -0.2], fov: 38,
    focus: 1.0, aperture: 0.0012, maxblur: 0.01,
  },
  results: {
    pos: [0.55, 0.2, 0.15], target: [1.25, 0.03, 0.6], fov: 46,
    focus: 0.55, aperture: 0.0018, maxblur: 0.014,
  },
  props: {
    menuBallScale: 1.7,
    menuOne: [-0.98, 0.0486, -0.34], menuOneRot: [0, 0.1, -0.45],
    menuNine: [-0.80, 0.0486, -0.20], menuNineRot: [0, 0.05, -0.5],
    board: [0, 0.8, -1.62],
    cueTip: [0.6, 0.0155, -0.3], cueDir: [-0.82, 0.0, 0.57],
    resultBall: [1.215, 0.0286, 0.585], resultBallRot: [0.2, 0.5, 0.1],
    resultCueTip: [0.4, 0.0155, 0.35], resultCueDir: [-1, 0, -0.15],
  },
};
