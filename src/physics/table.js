// Table geometry. Coordinates are right-handed with +z up out of the cloth:
// x runs along the long axis (head of table at x=0, foot at x=L), y across it.
// The renderer flips y so +y is toward the top of the screen.

import { TABLE_L, TABLE_W, POCKETS } from './constants.js';

export function buildTable(L = TABLE_L, W = TABLE_W) {
  const a = POCKETS.cornerSetBack;
  const s = POCKETS.sideHalfMouth;

  // Rail segments: n = inward normal, t = tangent, ball centre must keep n.p >= c + R.
  // Each segment only exists between s0..s1 along t; the pocket mouths are the gaps.
  const walls = [
    { n: [0, 1], t: [1, 0], c: 0, s0: a, s1: L / 2 - s, name: 'bottom-left' },
    { n: [0, 1], t: [1, 0], c: 0, s0: L / 2 + s, s1: L - a, name: 'bottom-right' },
    { n: [0, -1], t: [1, 0], c: -W, s0: a, s1: L / 2 - s, name: 'top-left' },
    { n: [0, -1], t: [1, 0], c: -W, s0: L / 2 + s, s1: L - a, name: 'top-right' },
    { n: [1, 0], t: [0, 1], c: 0, s0: a, s1: W - a, name: 'head' },
    { n: [-1, 0], t: [0, 1], c: -L, s0: a, s1: W - a, name: 'foot' },
  ];

  // No knuckle posts at the pocket mouths: the cushions simply end and the ball runs into the pocket.
  const knuckles = [];

  const o = 0.012; // corner pockets sit slightly outside the playing area
  const so = 0.022;
  const pockets = [
    { x: -o, y: -o, r: POCKETS.cornerCapR, kind: 'corner', name: 'BL' },
    { x: L / 2, y: -so, r: POCKETS.sideCapR, kind: 'side', name: 'BM' },
    { x: L + o, y: -o, r: POCKETS.cornerCapR, kind: 'corner', name: 'BR' },
    { x: -o, y: W + o, r: POCKETS.cornerCapR, kind: 'corner', name: 'TL' },
    { x: L / 2, y: W + so, r: POCKETS.sideCapR, kind: 'side', name: 'TM' },
    { x: L + o, y: W + o, r: POCKETS.cornerCapR, kind: 'corner', name: 'TR' },
  ].map((p, index) => ({ ...p, index }));

  return {
    L, W, walls, knuckles, pockets,
    headStringX: L / 4,
    footSpot: { x: L * 0.75, y: W / 2 },
    headSpot: { x: L * 0.25, y: W / 2 },
    centerSpot: { x: L / 2, y: W / 2 },
  };
}

export const TABLE = buildTable();
