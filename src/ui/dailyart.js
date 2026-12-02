// A small overhead picture of a Daily Challenge layout (the card on the Daily Challenge board).
import { TABLE } from '../physics/table.js';
import { drawBallFace } from '../world/ballstyle.js';

/** Draw the puzzle layout: felt, rails, pockets (the called one ringed in gold), the cue ball and the numbered balls. */
export function drawChallengeMini(canvas, def) {
  const g = canvas.getContext('2d'), CW = canvas.width, CH = canvas.height;
  g.clearRect(0, 0, CW, CH);
  const pad = 16, rail = 22, s = (CW - 2 * (pad + rail)) / TABLE.L;
  const fx = pad + rail, fy = (CH - TABLE.W * s) / 2;
  // wooden rail
  const rg = g.createLinearGradient(0, pad, 0, CH - pad); rg.addColorStop(0, '#7a4423'); rg.addColorStop(0.5, '#4a2410'); rg.addColorStop(1, '#2c1308');
  g.fillStyle = rg; g.beginPath(); g.roundRect(pad, fy - rail, CW - 2 * pad, TABLE.W * s + 2 * rail, 14); g.fill();
  g.strokeStyle = '#c9a24a'; g.lineWidth = 2; g.stroke();
  // felt
  const fg = g.createRadialGradient(CW / 2, CH / 2, 20, CW / 2, CH / 2, CW * 0.6); fg.addColorStop(0, '#1b6a62'); fg.addColorStop(1, '#0d3d3a');
  g.fillStyle = fg; g.fillRect(fx, fy, TABLE.L * s, TABLE.W * s);
  const P = (x, y) => [fx + x * s, fy + (TABLE.W - y) * s];
  // pockets
  for (const p of TABLE.pockets) {
    const [px, py] = P(Math.min(TABLE.L, Math.max(0, p.x)), Math.min(TABLE.W, Math.max(0, p.y)));
    g.fillStyle = '#050505'; g.beginPath(); g.arc(px, py, p.r * s * 1.05, 0, 6.3); g.fill();
    g.strokeStyle = '#d9b15c'; g.lineWidth = 3; g.stroke();
    if (def.kind === 'pocket' && p.index === def.pocket) { g.strokeStyle = '#ffe27a'; g.lineWidth = 3.5; g.setLineDash([5, 4]); g.beginPath(); g.arc(px, py, p.r * s * 1.9, 0, 6.3); g.stroke(); g.setLineDash([]); }
  }
  const r = 0.02858 * s * 1.05;
  const [cx, cy] = P(def.cue[0], def.cue[1]);
  g.fillStyle = '#f4efe0'; g.beginPath(); g.arc(cx, cy, r, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.stroke();
  for (const [id, x, y] of def.balls) { const [bx, by] = P(x, y); drawBallFace(g, id, 'off', bx, by, r); }
}
