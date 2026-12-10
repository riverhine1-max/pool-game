// The Replay Theater's library: every replay-worthy shot is kept (the last 50), compactly, in guarded local storage.
// A clip is the shot's recorded frames (down-sampled to 20 per second, as integers) and its sound/pocket events; it plays back through the same
// replay machinery as the live replay, so the theater needs no player of its own.

const KEY = 'explodingpool.clips.v1', MAX = 50, STEP = 1 / 20;
const q = (v, k = 1000) => Math.round(v * k);

export function encodeClip(rec, info = {}) {
  const frames = []; let last = -1;
  rec.frames.forEach((f, i) => { if (i === 0 || f.t - last >= STEP || i === rec.frames.length - 1) { frames.push([+f.t.toFixed(3), Array.from(f.s, (v, j) => (j % 7 === 6 ? (v > 0.5 ? 1 : 0) : q(v)))]); last = f.t; } });
  const events = rec.events.map((e) => [e.type, +e.rt.toFixed(3), e.ball ?? 0, e.pocket ?? -1, q(e.speed || 0, 100), q(e.x || 0), q(e.y || 0), q(e.vx || 0), q(e.vy || 0)]);
  return { v: 1, at: Date.now(), title: info.title || 'SHOT', sub: info.sub || '', frames, events };
}
export function decodeClip(c) {
  return {
    frames: c.frames.map(([t, a]) => ({ t, s: Float32Array.from(a, (v, j) => (j % 7 === 6 ? v : v / 1000)) })),
    events: c.events.map(([type, rt, ball, pocket, speed, x, y, vx, vy]) => ({ type, rt, ball, pocket, speed: speed / 100, x: x / 1000, y: y / 1000, vx: vx / 1000, vy: vy / 1000 })),
  };
}

export class ClipLibrary {
  constructor(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
    this.storage = storage; this.clips = [];
    try { const raw = storage && storage.getItem(KEY); const d = raw ? JSON.parse(raw) : []; if (Array.isArray(d)) this.clips = d.filter((c) => c && c.v === 1 && Array.isArray(c.frames)).slice(-MAX); } catch (e) { this.clips = []; }
  }
  _save() {
    for (let i = 0; i < 12; i++) { try { if (this.storage) this.storage.setItem(KEY, JSON.stringify(this.clips)); return true; } catch (e) { if (!this.clips.length) return false; this.clips.shift(); } }       // out of room: the oldest clip goes
    return false;
  }
  add(rec, info) { if (!rec || !rec.frames || rec.frames.length < 8) return false; this.clips.push(encodeClip(rec, info)); while (this.clips.length > MAX) this.clips.shift(); return this._save(); }
  list() { return this.clips.map((c, i) => ({ i, title: c.title, sub: c.sub, at: c.at, seconds: c.frames.length ? c.frames[c.frames.length - 1][0] : 0 })).reverse(); }
  get(i) { const c = this.clips[i]; return c ? decodeClip(c) : null; }
  info(i) { const c = this.clips[i]; return c ? { title: c.title, sub: c.sub } : null; }
  remove(i) { if (i < 0 || i >= this.clips.length) return; this.clips.splice(i, 1); this._save(); }
  get count() { return this.clips.length; }
}
