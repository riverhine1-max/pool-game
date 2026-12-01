// Software sphere shader for billiard balls.
//
// Every ball is shaded per pixel as a real sphere: the lighting (lamp highlight, felt bounce
// light, rim darkening) is fixed in screen space, while the colour, stripe band and the two
// number decals are looked up through the ball's orientation quaternion. That means numbers
// and stripes genuinely roll, tumble and swing round the side as the ball spins, including
// english, which a flat sprite can never show.

export const BALL_BASE = {
  1: [245, 197, 24], 2: [24, 82, 190], 3: [212, 48, 43], 4: [92, 46, 146],
  5: [238, 122, 28], 6: [16, 128, 72], 7: [128, 28, 46], 8: [18, 18, 20],
};
const WHITE = [247, 244, 234];
const CUE_COLOR = [246, 242, 230];

const LIGHT = norm3(-0.42, 0.52, 0.74);       // overhead lamp, up-left of the viewer
const HALF = norm3(LIGHT[0], LIGHT[1], LIGHT[2] + 1);

function norm3(x, y, z) { const n = Math.hypot(x, y, z); return [x / n, y / n, z / n]; }

// ---- decals ---------------------------------------------------------------------------

const DECAL_SIZE = 192;
const decalCache = new Map();

/** White disc with the ball number (and the 6/9 underline). RGBA, DECAL_SIZE square. */
function makeDecal(num) {
  if (decalCache.has(num)) return decalCache.get(num);
  const c = document.createElement('canvas');
  c.width = c.height = DECAL_SIZE;
  const g = c.getContext('2d');
  const s = DECAL_SIZE;
  g.clearRect(0, 0, s, s);
  g.fillStyle = '#f7f3e6';
  g.beginPath(); g.arc(s / 2, s / 2, s * 0.458, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#141414';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const text = String(num);
  g.font = `700 ${text.length > 1 ? s * 0.42 : s * 0.54}px "Oswald","Barlow Condensed","Arial Narrow",Arial,sans-serif`;
  g.fillText(text, s / 2, s / 2 + s * 0.025);
  if (num === 6 || num === 9) { // underline so the 6 and 9 read as the right way up
    g.fillRect(s * 0.40, s * 0.77, s * 0.2, s * 0.032);
  }
  const data = g.getImageData(0, 0, s, s);
  decalCache.set(num, data);
  return data;
}

// ---- sphere precompute ----------------------------------------------------------------

function buildMask(r) {
  const size = r * 2 + 2;
  const n = size * size;
  const m = {
    r, size,
    nx: new Float32Array(n), ny: new Float32Array(n), nz: new Float32Array(n),
    alpha: new Float32Array(n), lit: new Float32Array(n), spec: new Float32Array(n), bounce: new Float32Array(n),
  };
  const c = size / 2;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const p = j * size + i;
      const x = (i + 0.5 - c) / r, y = -(j + 0.5 - c) / r;
      const d2 = x * x + y * y;
      const d = Math.sqrt(d2);
      m.alpha[p] = Math.max(0, Math.min(1, (1 - d) * r + 0.5));
      if (d2 >= 1) { m.nz[p] = 0; m.nx[p] = x / d; m.ny[p] = y / d; continue; }
      const z = Math.sqrt(1 - d2);
      m.nx[p] = x; m.ny[p] = y; m.nz[p] = z;
      const diff = Math.max(0, x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]);
      const nh = Math.max(0, x * HALF[0] + y * HALF[1] + z * HALF[2]);
      m.lit[p] = 0.30 + 0.78 * diff + 0.10 * Math.pow(z, 0.5);
      // tight clear-coat glint + a soft broad sheen
      m.spec[p] = 1.0 * Math.pow(nh, 150) + 0.30 * Math.pow(nh, 22) + 0.05 * Math.pow(nh, 6);
      // felt bounce: the green cloth lights the underside of the ball
      m.bounce[p] = Math.pow(Math.max(0, -y), 1.6) * 0.30;
    }
  }
  return m;
}

// ---- renderer --------------------------------------------------------------------------

export class BallRenderer {
  constructor() {
    this.r = 0;
    this.mask = null;
    this.sprites = new Map();
  }

  /** (Re)size for a ball radius in device pixels. */
  setRadius(rPx) {
    const r = Math.max(4, Math.round(rPx));
    if (r === this.r) return;
    this.r = r;
    this.mask = buildMask(r);
    this.sprites.clear();
  }

  _sprite(id) {
    let s = this.sprites.get(id);
    if (!s) {
      const size = this.mask.size;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      s = { canvas, ctx, img: ctx.createImageData(size, size), q: [NaN, 0, 0, 0] };
      this.sprites.set(id, s);
    }
    return s;
  }

  /** Render (or reuse) the sprite for a ball in its current orientation. */
  sprite(ball) {
    const s = this._sprite(ball.id);
    const q = s.q;
    if (Math.abs(q[0] - ball.qw) + Math.abs(q[1] - ball.qx) + Math.abs(q[2] - ball.qy) + Math.abs(q[3] - ball.qz) < 2e-5) return s.canvas;
    q[0] = ball.qw; q[1] = ball.qx; q[2] = ball.qy; q[3] = ball.qz;
    this._shade(ball.id, s, ball.qw, ball.qx, ball.qy, ball.qz);
    return s.canvas;
  }

  _shade(id, s, w, x, y, z) {
    const m = this.mask;
    const out = s.img.data;
    const n = m.size * m.size;

    // rotation matrix (local -> view); we need its transpose to bring view normals into the ball
    const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - w * z), r02 = 2 * (x * z + w * y);
    const r10 = 2 * (x * y + w * z), r11 = 1 - 2 * (x * x + z * z), r12 = 2 * (y * z - w * x);
    const r20 = 2 * (x * z - w * y), r21 = 2 * (y * z + w * x), r22 = 1 - 2 * (x * x + y * y);

    const solid = id >= 1 && id <= 8;
    const stripe = id >= 9;
    const cue = id === 0;
    const base = cue ? CUE_COLOR : solid ? BALL_BASE[id] : stripe ? BALL_BASE[id - 8] : WHITE;
    const decal = cue ? null : makeDecal(id);
    const dd = decal ? decal.data : null;
    const D = DECAL_SIZE;
    const DR = 0.436;                      // decal footprint on the sphere (sin of the cap angle)
    const bandHalf = 0.60;                 // stripe band half-height (fraction of the radius)

    for (let p = 0; p < n; p++) {
      const o = p * 4;
      const a = m.alpha[p];
      if (a <= 0) { out[o + 3] = 0; continue; }
      const nx = m.nx[p], ny = m.ny[p], nz = m.nz[p];
      // view normal -> ball-local direction
      const lx = r00 * nx + r10 * ny + r20 * nz;
      const ly = r01 * nx + r11 * ny + r21 * nz;
      const lz = r02 * nx + r12 * ny + r22 * nz;

      let cr, cg, cb;
      if (stripe) {
        if (Math.abs(lx) < bandHalf) { cr = base[0]; cg = base[1]; cb = base[2]; }
        else { cr = WHITE[0]; cg = WHITE[1]; cb = WHITE[2]; }
      } else { cr = base[0]; cg = base[1]; cb = base[2]; }

      if (dd && (lx > 0.9 || lx < -0.9)) {
        const sgn = lx > 0 ? 1 : -1;
        const u = (sgn * ly / DR + 1) * 0.5 * (D - 1);
        const v = (lz / DR + 1) * 0.5 * (D - 1);
        if (u >= 0 && v >= 0 && u < D - 1 && v < D - 1) {
          const iu = u | 0, iv = v | 0, fu = u - iu, fv = v - iv;
          const i00 = (iv * D + iu) * 4, i10 = i00 + 4, i01 = i00 + D * 4, i11 = i01 + 4;
          const w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv;
          const da = (dd[i00 + 3] * w00 + dd[i10 + 3] * w10 + dd[i01 + 3] * w01 + dd[i11 + 3] * w11) / 255;
          if (da > 0) {
            const dr = dd[i00] * w00 + dd[i10] * w10 + dd[i01] * w01 + dd[i11] * w11;
            const dg = dd[i00 + 1] * w00 + dd[i10 + 1] * w10 + dd[i01 + 1] * w01 + dd[i11 + 1] * w11;
            const db = dd[i00 + 2] * w00 + dd[i10 + 2] * w10 + dd[i01 + 2] * w01 + dd[i11 + 2] * w11;
            cr += (dr - cr) * da; cg += (dg - cg) * da; cb += (db - cb) * da;
          }
        }
      }

      const lit = m.lit[p], sp = m.spec[p] * 255, bo = m.bounce[p];
      // felt bounce tints the lower rim teal; everything is lifted a touch by the spec glint
      let R = cr * lit + sp + 20 * bo;
      let G = cg * lit + sp + 105 * bo;
      let B = cb * lit + sp + 98 * bo;
      out[o] = R > 255 ? 255 : R; out[o + 1] = G > 255 ? 255 : G; out[o + 2] = B > 255 ? 255 : B;
      out[o + 3] = a * 255;
    }
    s.ctx.putImageData(s.img, 0, 0);
  }

  /** Draw a ball centred at device-pixel (cx, cy). */
  draw(ctx, ball, cx, cy, scale = 1, alpha = 1) {
    const sp = this.sprite(ball);
    const half = this.mask.size / 2;
    if (scale === 1 && alpha === 1) { ctx.drawImage(sp, cx - half, cy - half); return; }
    const prev = ctx.globalAlpha;
    ctx.globalAlpha = prev * alpha;
    ctx.drawImage(sp, cx - half * scale, cy - half * scale, half * 2 * scale, half * 2 * scale);
    ctx.globalAlpha = prev;
  }
}
