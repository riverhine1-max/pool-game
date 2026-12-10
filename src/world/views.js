// Named camera positions inside the one billiards room. Units: metres, three.js axes
// (X along the table's long side, Y up, Z toward the viewer; the table is centred on the origin,
// the cloth is at Y = 0 and north is -Z).
//
// `focus` / `aperture` / `maxblur` drive the shallow depth of field in the cinematic views.
// The gameplay view is computed (orthographic overhead) in world.js.

// One lighting rig for the menu, the names screen and the cue collection, so moving between them changes only the camera.
const MENU_LIGHT = { key: 3.2, fill: 0.5, kp: [-1.5, 1.1, -0.2], kt: [-1.0, 0, -0.35] };

import { FRAME_X, FRAME_Y, WALL_Z } from './campaigndims.js';

export const VIEWS = {
  menu: {
    pos: [-1.70, 0.21, -0.34], target: [-0.9, 0.10, -0.5], fov: 48,
    focus: 0.55, aperture: 0.0026, maxblur: 0.013,
    light: MENU_LIGHT,
  },
  // the loading shot: a low camera behind the 8-ball, looking down the cloth toward the lamp
  loading: {
    pos: [-0.78, 0.125, 0.0], target: [0.5, 0.105, 0.0], fov: 40,
    focus: 0.78, aperture: 0.0032, maxblur: 0.012,
    light: { key: 5.0, fill: 0.7, hemi: 0.3, env: 0.3, kp: [0.15, 1.3, 0.75], kt: [0.1, 0, 0.0] },
  },
  // the settling move at the start: a few inches further along the walnut rail
  menuStart: {
    pos: [-1.60, 0.205, -0.30], target: [-0.9, 0.10, -0.5], fov: 48,
    focus: 0.55, aperture: 0.0026, maxblur: 0.013,
    light: MENU_LIGHT,
  },
  // the low-angle entrance used for every arena, from the head of the table over the rack
  entrance: {
    pos: [-1.55, 0.42, 0.98], target: [0.75, 0.06, -0.85], fov: 42,
    focus: 2.6, aperture: 0.0009, maxblur: 0.006,
    light: { key: 3.0, fill: 1.3, hemi: 0.95, env: 0.55, kp: [-0.9, 1.5, 0.1], kt: [0.3, 0, -0.2] },
  },
  // the portrait framing used for the arena cards on the Choose Difficulty screen (same angle, wider lens)
  card: {
    pos: [-1.55, 0.40, 0.98], target: [0.9, 0.05, -0.9], fov: 60,
    focus: 2.6, aperture: 0.0008, maxblur: 0.005,
    light: { key: 3.0, fill: 1.3, hemi: 0.95, env: 0.55, kp: [-0.9, 1.5, 0.1], kt: [0.3, 0, -0.2] },
  },
  // the names screen: the camera slides a little further along the rail
  players: {
    pos: [-1.42, 0.235, -0.12], target: [-0.7, 0.11, -0.52], fov: 48,
    focus: 0.6, aperture: 0.0026, maxblur: 0.013,
    light: MENU_LIGHT,
  },
  // the Career wall: the west wall, directly behind the main-menu camera. The camera turns round to it (see `via` in main.js), the board
  // about 62% of the frame wide.
  career: {
    pos: [-1.85, 0.66, 0.0], target: [-5.1, 0.93, 0.0], fov: 37,
    focus: 3.3, aperture: 0.0004, maxblur: 0.004,
    light: { key: 2.8, fill: 0.55, kp: [-3.2, 1.4, 0.5], kt: [-5.1, 0.9, 0.0] },
  },
  // behind the Choose Difficulty cards: a dark walnut wall, a brass sconce, the edge of a round table
  picker: {
    pos: [-2.7, 0.52, 0.2], target: [-2.75, 0.9, -2.6], fov: 40,
    focus: 2.8, aperture: 0.0007, maxblur: 0.006,
    light: { key: 5.0, fill: 1.5, hemi: 0.9, env: 0.5, kp: [-2.2, 1.5, 0.3], kt: [-2.8, 0.8, -2.3] },
  },
  // the map and opponent picker: from the table's end, straight across the room to the rainy night windows
  window: {
    pos: [4.7, 0.62, 0.3], target: [8.6, 1.3, -0.8], fov: 44,
    focus: 4.4, aperture: 0.0008, maxblur: 0.006,
    light: { key: 2.8, fill: 0.7, hemi: 0.35, env: 0.35, kp: [2.2, 1.5, 0.8], kt: [5.5, 0.8, -0.6] },
  },
  // the Daily Challenge wall: the north wall behind the back table. The camera glides there from the menu (round the near end of the main
  // table, see `via` in main.js), the board about 62% of the frame wide with the back table's near rail along the bottom.
  daily: {
    pos: [4.2, 0.66, 0.76], target: [4.2, 0.93, -2.55], fov: 34,
    focus: 3.3, aperture: 0.0004, maxblur: 0.004,
    light: { key: 2.8, fill: 0.55, kp: [3.2, 1.4, -0.2], kt: [4.2, 0.9, -2.6] },
  },
  // the 3D aim view: behind the cue ball looking down the aim line (the position is computed from the live aim in world.js)
  aim3d: {
    pos: [-1.0, 0.25, 0.0], target: [0.5, 0.02, 0.0], fov: 44,
    focus: 1.2, aperture: 0, maxblur: 0,
    light: { key: 3.0, fill: 1.3, hemi: 0.95, env: 0.55, kp: [-0.9, 1.5, 0.1], kt: [0.3, 0, -0.2] },
  },
  select: {
    // the board is 70% of the frame wide at this distance (the reference measurement)
    pos: [0, 0.55, 1.21], target: [0, 0.84, -1.62], fov: 34,
    focus: 2.83, aperture: 0.0004, maxblur: 0.004,
    light: { key: 2.6, fill: 0.5, kp: [-1.7, 1.2, 0.5], kt: [0, 0.8, -1.6] },
  },
  cues: {
    // the collection screen is about the cue: the camera moves right round the table's end and turns back, so the cue on the cloth runs
    // across the middle of the frame (clear of the name block on the left and the power panel on the right). Fitted with tools/camfit
    // so the tip lands near (925, 210) and the butt runs off the left edge of a 1280x720 frame; lit from just above it.
    pos: [0.304, 0.498, 1.268], target: [-0.176, -0.015, 0.282], fov: 36,
    focus: 1.45, aperture: 0.0014, maxblur: 0.008,
    light: { key: 4.4, fill: 0.7, kp: [-0.1, 1.15, 0.95], kt: [-0.62, 0, 0.1] },
  },
  results: {
    pos: [1.06, 0.21, 0.33], target: [1.09, 0.12, 0.58], fov: 46,
    focus: 0.3, aperture: 0.0035, maxblur: 0.014,
    light: { key: 3.0, fill: 0.5, kp: [0.85, 1.0, 0.1], kt: [1.26, 0, 0.62] },
  },
  // the Campaign wall (the south wall). The overview stands on the north side of the room looking south over the main table's far end, all
  // seven frames in view; each chapter view stands in front of its frame (the frame sits high in the picture, leaving room for the story card).
  campaign: {
    pos: [0.1, 1.15, -2.15], target: [1.35, -0.15, WALL_Z], fov: 64,
    focus: 6.4, aperture: 0.0006, maxblur: 0.006,
    light: { key: 2.6, fill: 0.7, hemi: 0.5, env: 0.35, kp: [1.6, 2.2, 1.2], kt: [1.6, 0.4, WALL_Z] },
  },
  props: {
    loadBall: [-0.02, 0.0486, 0.0], loadBallScale: 1.9, loadLamp: [1.1, 0.6, 0.0],
    menuBallScale: 1.7,
    menuOne: [-0.98, 0.0486, -0.34], menuOneRot: [0, 0.1, -0.45],
    menuNine: [-0.80, 0.0486, -0.20], menuNineRot: [0, 0.05, -0.5],
    board: [0, 0.8, -1.62],
    // the one cue lies on the menu table beside the 1 and 9; the collection camera simply moves in on it
    cueTip: [0.0, 0.0155, -0.3], cueDir: [-0.85, 0.0, 0.52],
    resultBallScale: 1.45,
    resultBall: [1.235, 0.058, 0.640], resultBallRot: [0.2, 0.5, 0.1], resultBallFace: [-0.3, 0.35, -0.9],
    resultCueTip: [0.85, 0.0155, 0.28], resultCueDir: [1, 0, 0.12],
  },
};

for (let i = 0; i < FRAME_X.length; i++) {
  VIEWS['campaignIn' + (i + 1)] = {                                  // the push-in on a rival's frame, as a match begins or a seal lands
    pos: [FRAME_X[i], FRAME_Y[i] + 0.03, WALL_Z - (i === 6 ? 2.2 : 1.7)], target: [FRAME_X[i], FRAME_Y[i] - 0.03, WALL_Z], fov: i === 6 ? 30 : 27,
    focus: i === 6 ? 2.2 : 1.7, aperture: 0.0012, maxblur: 0.008,
    light: { key: 2.6, fill: 0.7, hemi: 0.5, env: 0.35, kp: [FRAME_X[i], 2.2, 1.2], kt: [FRAME_X[i], 0.4, WALL_Z] },
  };
  VIEWS['campaign' + (i + 1)] = {
    pos: [FRAME_X[i] + 0.3, FRAME_Y[i] + 0.3, i === 6 ? -3.5 : -2.5], target: [FRAME_X[i], FRAME_Y[i] - (i === 6 ? 1.36 : 1.03), WALL_Z], fov: i === 6 ? 40 : 36,
    focus: i === 6 ? 8.1 : 7.1, aperture: 0.0007, maxblur: 0.006,
    light: { key: 2.6, fill: 0.7, hemi: 0.5, env: 0.35, kp: [FRAME_X[i], 2.2, 1.2], kt: [FRAME_X[i], 0.4, WALL_Z] },
  };
}

// ---- the Trophy Room: the doorway in the billiards room's west wall, the passage behind it, and the hall beyond (see ROOM_ORIGIN in trophyroom.js).
// Hall coordinates are (x across the south wall, y up, z from the north wall to the south); the hall is turned so its south wall faces east.
const HALFR = 6.4, OX = -13.4, OY = -0.8, OZ = 3.4;
const H = (lx, ly, lz) => [OX + lz, OY + ly, OZ - lx];
const hallLight = (cam, tgt) => { const c = H(...cam), t = H(...tgt); return { key: 3.4, fill: 0.9, hemi: 0.8, env: 1.0, kp: [c[0], 3.9, c[2]], kt: [t[0], OY + 1.6, t[2]] }; };
const wallView = (cam, tgt, fov = 50) => ({ pos: H(...cam), target: H(...tgt), fov, focus: 7.8, aperture: 0.0002, maxblur: 0.002, light: hallLight(cam, tgt) });
VIEWS.trophyDoor = { pos: [-2.5, 0.8, 3.4], target: [-5.2, 0.5, 3.4], fov: 46, focus: 2.7, aperture: 0.0003, maxblur: 0.004, light: { key: 2.8, fill: 0.7, hemi: 0.5, env: 0.4, kp: [-3.6, 1.6, 3.9], kt: [-5.2, 0.4, 3.4] } };
VIEWS.troomEntry = wallView([0, 1.7, 5.7], [0, 1.9, -HALFR], 56);
// each wall: the camera stands a little off-centre on the far side, looking square at it
VIEWS.troomN = wallView([0, 2.0, 1.4], [0, 2.3, -HALFR]);
VIEWS.troomE = wallView([-1.4, 2.0, 0], [HALFR, 2.3, 0]);
VIEWS.troomS = wallView([0, 1.85, -1.4], [0, 2.0, HALFR]);
VIEWS.troomW = wallView([1.4, 2.0, 0], [-HALFR, 2.3, 0]);
VIEWS.troomFocusA = { ...wallView([0, 1.6, 0], [0, 1.6, -4], 36), focus: 2.4, aperture: 0.0006, maxblur: 0.006 };      // set per trophy by main.js
VIEWS.troomFocusB = { ...VIEWS.troomFocusA };

// leaving: out of the doorway facing east, then turned round (via facing south) to look back at the door from the billiards room
VIEWS.trophyOutA = { pos: [-3.3, 0.9, 3.4], target: [1.0, 0.8, 3.4], fov: 52, focus: 4, aperture: 0.0002, maxblur: 0.002, light: { key: 2.8, fill: 0.7, hemi: 0.5, env: 0.4, kp: [-3.6, 1.6, 3.9], kt: [-5.2, 0.4, 3.4] } };
VIEWS.trophyOutB = { ...VIEWS.trophyOutA, target: [-3.2, 0.9, 8.4] };

// ---- the Midnight Rail hub: standing at the foot of the stairs, looking north across the Grand Table to the Inner Circle wall
import { MR_VIEW_HUB } from './midnightrail.js';
VIEWS.mrHub = { pos: MR_VIEW_HUB.pos, target: MR_VIEW_HUB.target, fov: MR_VIEW_HUB.fov, focus: 7, aperture: 0.0002, maxblur: 0.002, light: { key: 1.6, fill: 0.6, hemi: 0.9, env: 0.6, kp: [2.6, -2.4, -4], kt: [2.6, -4.4, -8] } };

// station cameras inside the club (world metres); each is reached from the hub by one continuous move
const mrv = (pos, target, fov = 50) => ({ pos, target, fov, focus: 5, aperture: 0.0002, maxblur: 0.002, light: { key: 1.6, fill: 0.6, hemi: 0.9, env: 0.6, kp: [2.6, -2.4, -4], kt: [2.6, -4.4, -8] } });
VIEWS.mrTable = mrv([0.85, -2.9, -3.9], [0.85, -4.3, -6.7], 50);          // stepping up to the Grand Table: the match is played on it
VIEWS.mrCircle = mrv([2.6, -3.5, -5.0], [2.6, -3.0, -9.4], 54);
VIEWS.mrLounge = mrv([1.8, -3.7, -5.2], [-4.35, -3.3, -4.85], 58);
VIEWS.mrTheater = mrv([1.6, -3.7, -7.4], [-4.35, -3.3, -7.3], 62);
VIEWS.mrCosm = mrv([3.6, -3.7, -5.6], [9.55, -3.7, -6.2], 62);
VIEWS.mrVault = mrv([5.0, -3.6, -5.4], [9.55, -3.9, -3.0], 54);
VIEWS.mrChal = mrv([-1.0, -3.7, -6.6], [-1.2, -3.3, -2.1], 56);
VIEWS.mrLab = mrv([5.0, -3.6, -6.2], [6.7, -3.6, -2.1], 56);
