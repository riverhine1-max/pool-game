// The opening title: the title stands, cracks creep out from its centre while a glow builds behind it, the
// 8-ball breaks through from behind, and the burst hands over to the main menu. Built from the burst artwork
// (assets/title/title-burst.webp) plus an intact copy of the title drawn here so the two line up.
//
// Every moving part is one Web Animation over the same timeline (`TOTAL` ms), so the whole sequence can be
// skipped or inspected by setting one time.

const W = 1774, H = 887;                                   // the artwork's pixel size; all coordinates below are in it
const BALL = { x: 918, y: 521 };                           // where the 8-ball sits in the burst
const ROWS = [
  { text: 'EXPLODING', x0: 294, y0: 88, x1: 1470, y1: 420 },
  { text: 'POOL', x0: 280, y0: 455, x1: 1521, y1: 815 },
];
const T = { rumble: 700, impact: 1900, hold: 2350, exit: 3500, total: 4400 };
const ORIGIN = `${(BALL.x / W * 100).toFixed(2)}% ${(BALL.y / H * 100).toFixed(2)}%`;

const titleUrl = () => globalThis.__EP_TITLE || new URL('../../assets/title/title-burst.webp', import.meta.url).href;
export async function loadTitleArt() { const img = new Image(); img.src = titleUrl(); await img.decode(); return img; }

// -------------------------------------------------------------------------------------------- drawing
/** Run `paint` with the context set up so the row's text fills its rectangle exactly. */
function fitRow(ctx, row, paint) {
  ctx.save();
  ctx.font = '700 200px Oswald, Impact, sans-serif'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  const m = ctx.measureText(row.text), asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
  const sx = (row.x1 - row.x0) / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight), sy = (row.y1 - row.y0) / (asc + desc);
  ctx.translate(row.x0, row.y0 + asc * sy); ctx.scale(sx, sy); ctx.translate(m.actualBoundingBoxLeft, 0);
  paint(ctx, row.text, asc, desc);
  ctx.restore();
}

/** The whole title standing intact: cream faces, a gold edge, a soft shadow. */
function drawIntact(cv) {
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  for (const row of ROWS) fitRow(g, row, (c, text, asc, desc) => {
    c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 26; c.shadowOffsetY = 10; c.strokeStyle = '#6a4710'; c.lineWidth = 11; c.strokeText(text, 0, 0);
    c.shadowColor = 'transparent'; c.strokeStyle = '#c99a38'; c.lineWidth = 8; c.strokeText(text, 0, 0);
    c.strokeStyle = '#8b6218'; c.lineWidth = 3.2; c.strokeText(text, 0, 0);
    const face = c.createLinearGradient(0, -asc, 0, desc); face.addColorStop(0, '#f4e6c2'); face.addColorStop(0.55, '#ecd9aa'); face.addColorStop(1, '#d9bd84');
    c.fillStyle = face; c.fillText(text, 0, 0);
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.9; c.strokeText(text, 0, 0);       // a thin bright edge on the face
  });
}

/** Cracks radiating from the ball's position, kept only where there are letters. */
function drawCracks(cv) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H;
  const t = tmp.getContext('2d'); t.lineCap = 'round'; t.lineJoin = 'round';
  const bolt = (x, y, a, len, w, depth) => {
    const pts = [[x, y]]; let d = 0;
    while (d < len) { const step = 26 + rnd() * 24; a += (rnd() - 0.5) * 0.7; x += Math.cos(a) * step; y += Math.sin(a) * step; d += step; pts.push([x, y]); if (depth < 2 && rnd() < 0.14) bolt(x, y, a + (rnd() < 0.5 ? -1 : 1) * (0.5 + rnd() * 0.5), len * 0.38, w * 0.7, depth + 1); }
    for (const [col, lw, blur] of [['#241404', w * 2, 0], ['#ff9d3a', w * 0.7, 10]]) { t.strokeStyle = col; t.lineWidth = lw; t.shadowColor = '#ffb74a'; t.shadowBlur = blur; t.beginPath(); pts.forEach(([px, py], i) => (i ? t.lineTo(px, py) : t.moveTo(px, py))); t.stroke(); }
  };
  const n = 11;
  for (let i = 0; i < n; i++) bolt(BALL.x, BALL.y, (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.3, 380 + rnd() * 260, 4, 0);
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
  for (const row of ROWS) fitRow(g, row, (c, text) => { c.fillStyle = '#000'; c.strokeStyle = '#000'; c.lineWidth = 8; c.strokeText(text, 0, 0); c.fillText(text, 0, 0); });
  g.globalCompositeOperation = 'source-in'; g.drawImage(tmp, 0, 0); g.globalCompositeOperation = 'source-over';
}

// -------------------------------------------------------------------------------------------- animation helpers
const ease = (x) => x * x * (3 - 2 * x);
/** One animation over the whole timeline from keyframes given in absolute milliseconds. */
function track(el, frames, { ease = 'linear', ...extra } = {}) {
  const kf = frames.map(([t, props]) => ({ offset: Math.min(1, t / T.total), easing: ease, ...props }));
  if (kf[0].offset > 0) kf.unshift({ ...kf[0], offset: 0 });
  if (kf[kf.length - 1].offset < 1) kf.push({ ...kf[kf.length - 1], offset: 1 });
  return el.animate(kf, { duration: T.total, fill: 'both', easing: 'linear', ...extra });
}
const E = (cls, parent, tag = 'div') => { const e = document.createElement(tag); e.className = cls; parent.appendChild(e); return e; };

/**
 * Play the opening. Resolves `exiting` when the title starts to leave (the caller starts the menu then) and `done` when it is gone.
 * Returns null when the artwork is missing, so the caller just goes to the menu.
 */
export function playTitleCinematic({ art, audio } = {}) {
  if (!art || !document.body.animate) return null;
  const root = E('', document.body); root.id = 'cine'; root.setAttribute('aria-hidden', 'true');
  const bg = E('cine-bg', root), stage = E('cine-stage', root);
  const glow = E('cine-glow', stage);
  const letters = E('cine-letters', stage, 'canvas'), cracks = E('cine-cracks', stage, 'canvas');
  for (const c of [letters, cracks]) { c.width = W; c.height = H; }
  drawIntact(letters); drawCracks(cracks);
  const burst = E('cine-burst', stage, 'img'); burst.src = art.src; burst.alt = '';
  const fx = E('cine-fx', stage), flash = E('cine-flash', stage);
  const anims = [];
  const A = (el, frames, extra) => { const a = track(el, frames, extra); anims.push(a); return a; };

  A(bg, [[0, { opacity: 0 }], [T.rumble, { opacity: 1 }], [T.exit, { opacity: 1 }], [T.total, { opacity: 0 }]]);
  // the stage: shakes harder as the ball nears, jolts at the impact, eases in, then rushes at the camera as the menu takes over
  const frames = [];
  for (let t = 0; t <= T.total; t += 40) {
    const amp = t < 900 ? 0 : t < T.impact ? 0.6 + 5.4 * ease((t - 900) / (T.impact - 900)) : t < T.impact + 480 ? 20 * (1 - (t - T.impact) / 480) ** 2 : 0;
    const dx = (Math.random() - 0.5) * 2 * amp, dy = (Math.random() - 0.5) * 2 * amp;
    const s = t < T.hold ? 1 : t < T.exit ? 1 + 0.045 * ease((t - T.hold) / (T.exit - T.hold)) : 1.045 + 1.4 * ((t - T.exit) / (T.total - T.exit)) ** 2.4;
    const fade = t < 100 ? t / 100 : t < T.exit + 200 ? 1 : Math.max(0, 1 - (t - T.exit - 200) / (T.total - T.exit - 200));
    frames.push([t, { transform: `translate(-50%,-50%) translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${s.toFixed(4)})`, opacity: fade }]);
  }
  A(stage, frames);
  // the intact title fades up out of the dark, then is gone the instant the ball breaks through
  A(letters, [[0, { opacity: 0, transform: 'scale(1.07)', filter: 'blur(7px)' }], [1100, { opacity: 1, transform: 'scale(1)', filter: 'blur(0px)' }], [T.impact - 1, { opacity: 1, transform: 'scale(1)' }], [T.impact, { opacity: 0, transform: 'scale(1.06)' }], [T.total, { opacity: 0, transform: 'scale(1.06)' }]], { ease: 'ease-out' });
  letters.style.transformOrigin = cracks.style.transformOrigin = burst.style.transformOrigin = ORIGIN;
  // cracks spread from the centre while a glow builds behind the letters
  A(cracks, [[0, { opacity: 0, clipPath: `circle(0% at ${ORIGIN})` }], [T.rumble + 100, { opacity: 0, clipPath: `circle(0% at ${ORIGIN})` }], [T.rumble + 160, { opacity: 1, clipPath: `circle(2% at ${ORIGIN})` }], [T.impact - 20, { opacity: 1, clipPath: `circle(62% at ${ORIGIN})` }], [T.impact, { opacity: 0, clipPath: `circle(62% at ${ORIGIN})` }], [T.total, { opacity: 0 }]], { ease: 'cubic-bezier(.3,.1,.4,1)' });
  glow.style.left = `${BALL.x / W * 100}%`; glow.style.top = `${BALL.y / H * 100}%`;
  A(glow, [[0, { opacity: 0, transform: 'translate(-50%,-50%) scale(.5)' }], [T.rumble, { opacity: 0.05, transform: 'translate(-50%,-50%) scale(.6)' }], [T.impact - 40, { opacity: 0.95, transform: 'translate(-50%,-50%) scale(1)' }], [T.impact + 80, { opacity: 1, transform: 'translate(-50%,-50%) scale(1.25)' }], [T.hold + 600, { opacity: 0.55, transform: 'translate(-50%,-50%) scale(1.05)' }], [T.exit, { opacity: 0.7, transform: 'translate(-50%,-50%) scale(1.15)' }], [T.total, { opacity: 0.2, transform: 'translate(-50%,-50%) scale(1.5)' }]]);
  // the burst: the ball punches forward out of the letters and settles
  A(burst, [[T.impact - 1, { opacity: 0, transform: 'scale(.78)', filter: 'brightness(3.2)' }], [T.impact, { opacity: 1, transform: 'scale(.78)', filter: 'brightness(3.2)' }], [T.impact + 170, { opacity: 1, transform: 'scale(1.07)', filter: 'brightness(1.6)' }], [T.impact + 380, { opacity: 1, transform: 'scale(1)', filter: 'brightness(1.05)' }], [T.total, { opacity: 1, transform: 'scale(1)', filter: 'brightness(1)' }]]);
  flash.style.left = `${BALL.x / W * 100}%`; flash.style.top = `${BALL.y / H * 100}%`;
  A(flash, [[T.impact - 30, { opacity: 0, transform: 'translate(-50%,-50%) scale(.3)' }], [T.impact + 40, { opacity: 1, transform: 'translate(-50%,-50%) scale(.9)' }], [T.impact + 260, { opacity: 0.45, transform: 'translate(-50%,-50%) scale(1.5)' }], [T.impact + 650, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.9)' }], [T.total, { opacity: 0 }]]);

  // the title itself blows apart: the intact letters are cut into triangular pieces that fly out from the ball, big ones first
  {
    const img = letters.toDataURL('image/png'), px = letters.getContext('2d').getImageData(0, 0, W, H).data;
    const COLS = 16, ROWS = 8, cw = W / COLS, ch = H / ROWS;
    let sd = 5; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
      // skip cells with no letters in them
      let covered = 0; for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) covered += px[(((j * ch + (yy + 0.5) * ch / 4) | 0) * W + ((i * cw + (xx + 0.5) * cw / 4) | 0)) * 4 + 3] > 40 ? 1 : 0;
      if (covered < 2) continue;
      const cx = (i + 0.5) * cw, cy = (j + 0.5) * ch, dx = cx - BALL.x, dy = cy - BALL.y, dist = Math.hypot(dx, dy) || 1;
      if (dist > 760) continue;                                  // the far ends of the words are only jolted (the burst art pops in under them)
      for (const tri of [[0, 0, 1, 0, 0, 1], [1, 1, 1, 0, 0, 1]]) {
        const el = E('cine-piece', fx);
        el.style.cssText += `left:${i / COLS * 100}%;top:${j / ROWS * 100}%;width:${100 / COLS}%;height:${100 / ROWS}%;background-image:url(${img});background-size:${COLS * 100}% ${ROWS * 100}%;background-position:${i / (COLS - 1) * 100}% ${j / (ROWS - 1) * 100}%;clip-path:polygon(${tri.map((v, k) => (k % 2 ? v : v) * 100 + '%' + (k % 2 ? ',' : ' ')).join('').replace(/,$/, '')});`;
        const a = Math.atan2(dy, dx) + (r() - 0.5) * 0.5, power = (1.3 - dist / 900) * (0.7 + r() * 0.7), d = (20 + 62 * power) * (0.8 + r() * 0.5);
        const mx = Math.cos(a) * d, my = Math.sin(a) * d * 0.75, rot = (r() - 0.5) * 1100, sc = 1 + r() * 0.9, dur = 900 + r() * 700;
        anims.push(el.animate([
          { opacity: 0, offset: 0, transform: 'translate(0,0) rotate(0deg) scale(1)' },
          { opacity: 1, offset: 0.002, transform: 'translate(0,0) rotate(0deg) scale(1)' },
          { opacity: 1, offset: 0.14, transform: `translate(${mx * 0.35}cqw,${my * 0.35}cqw) rotate(${rot * 0.2}deg) scale(${1 + (sc - 1) * 0.3})` },
          { opacity: 1, offset: 0.6, transform: `translate(${mx * 0.85}cqw,${my * 0.85 + 6}cqw) rotate(${rot * 0.7}deg) scale(${sc})` },
          { opacity: 0, transform: `translate(${mx}cqw,${my + 14}cqw) rotate(${rot}deg) scale(${sc * 1.1})` },
        ], { delay: T.impact, duration: dur, fill: 'both', easing: 'cubic-bezier(.1,.75,.3,1)' }));
      }
    }
  }
  // a shockwave ring from the ball
  { const ring = E('cine-ring', stage); ring.style.left = `${BALL.x / W * 100}%`; ring.style.top = `${BALL.y / H * 100}%`;
    anims.push(ring.animate([{ opacity: 0.95, transform: 'translate(-50%,-50%) scale(.05)' }, { opacity: 0.6, offset: 0.35, transform: 'translate(-50%,-50%) scale(.7)' }, { opacity: 0, transform: 'translate(-50%,-50%) scale(1.7)' }], { delay: T.impact, duration: 900, fill: 'both', easing: 'cubic-bezier(.1,.7,.3,1)' })); }

  // sparks and shards thrown out of the break (positions in container units, so they scale with the title)
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bx = `${BALL.x / W * 100}%`, by = `${BALL.y / H * 100}%`;
  for (let i = 0; i < 54; i++) {
    const s = E('cine-spark', fx), a = rnd() * 360, d = 16 + rnd() * 46, len = 2.2 + rnd() * 5.5, dur = 520 + rnd() * 620;
    s.style.left = bx; s.style.top = by;
    const an = s.animate([{ opacity: 0, transform: `rotate(${a}deg) translateX(4cqw) scaleX(.2)` }, { opacity: 1, offset: 0.12, transform: `rotate(${a}deg) translateX(${d * 0.35}cqw) scaleX(${len})` }, { opacity: 0, transform: `rotate(${a}deg) translateX(${d}cqw) scaleX(${len * 0.4})` }], { delay: T.impact + 10 + rnd() * 90, duration: dur, fill: 'both', easing: 'cubic-bezier(.1,.7,.3,1)' });
    anims.push(an);
  }
  for (let i = 0; i < 30; i++) {
    const s = E('cine-shard', fx), a = rnd() * Math.PI * 2, d = 14 + rnd() * 48, dur = 1000 + rnd() * 900, rot = (rnd() - 0.5) * 900;
    s.style.left = bx; s.style.top = by; s.style.width = `${1.2 + rnd() * 2.6}cqw`; s.style.height = `${0.9 + rnd() * 1.8}cqw`;
    s.style.clipPath = `polygon(${rnd() * 30}% 0, 100% ${rnd() * 40}%, ${70 + rnd() * 30}% 100%, 0 ${60 + rnd() * 40}%)`;
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d * 0.7;
    const an = s.animate([{ opacity: 0, transform: 'translate(0,0) rotate(0deg)' }, { opacity: 1, offset: 0.08, transform: `translate(${dx * 0.3}cqw,${dy * 0.3}cqw) rotate(${rot * 0.2}deg)` }, { opacity: 1, offset: 0.7, transform: `translate(${dx}cqw,${dy + 8}cqw) rotate(${rot * 0.8}deg)` }, { opacity: 0, transform: `translate(${dx * 1.1}cqw,${dy + 16}cqw) rotate(${rot}deg)` }], { delay: T.impact + rnd() * 60, duration: dur, fill: 'both', easing: 'cubic-bezier(.15,.7,.35,1)' });
    anims.push(an);
  }

  // timing and sound ride on the wall clock, so a slow frame never stretches the sequence
  let resolveExit, resolveDone; const exiting = new Promise((r) => { resolveExit = r; }), done = new Promise((r) => { resolveDone = r; });
  const timers = []; let exited = false, finished = false;
  const exitNow = () => { if (!exited) { exited = true; resolveExit(); } };
  const finish = () => { if (finished) return; finished = true; for (const t of timers) clearTimeout(t); for (const a of anims) { try { a.cancel(); } catch { /* gone */ } } removeEventListener('pointerdown', skip, true); removeEventListener('keydown', skip, true); root.remove(); resolveDone(); };
  if (/cinehold/.test(location.search)) { for (const a of anims) a.pause(); return { exiting, done, anims, root, T }; }       // debug: freeze the sequence so frames can be inspected
  timers.push(setTimeout(() => audio && audio.play('whoosh'), T.impact - 420));
  timers.push(setTimeout(() => audio && audio.play('boom'), T.impact));
  timers.push(setTimeout(exitNow, T.exit));
  timers.push(setTimeout(finish, T.total));
  // a press or key skips ahead to the hand-over (after a short grace so the first click that started audio does not skip it)
  const t0 = performance.now();
  function skip(e) {
    if (performance.now() - t0 < 500 || exited) return;
    if (e && e.type === 'pointerdown') e.stopPropagation();
    for (const t of timers) clearTimeout(t); timers.length = 0;
    const jump = Math.max(...anims.map((a) => a.currentTime || 0), 0);
    if (jump < T.exit) for (const a of anims) a.currentTime = T.exit;
    exitNow(); timers.push(setTimeout(finish, T.total - T.exit));
  }
  addEventListener('pointerdown', skip, true); addEventListener('keydown', skip, true);
  return { exiting, done, anims, root, T };
}
