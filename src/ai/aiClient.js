// Talks to the AI worker. Same interface as AIPlayer (choose / cancel), so the controller does
// not care where the thinking happens. If workers are unavailable it falls back to thinking on
// the main thread in short slices.

import { AIPlayer } from './ai.js';

function snapshotEngine(e) {
  return { balls: e.balls.map((b) => ({ id: b.id, x: b.x, y: b.y, vx: b.vx, vy: b.vy, wx: b.wx, wy: b.wy, wz: b.wz, pocketed: b.pocketed, pocket: b.pocket })) };
}
function snapshotRules(r) {
  return {
    type: r.type || '8ball', breaker: r.breaker, current: r.current, phase: r.phase,
    groups: { ...r.groups }, ballInHand: r.ballInHand ? { ...r.ballInHand } : null, onTable: [...r.onTable],
    shots: r.shots, consecutiveFouls: { ...r.consecutiveFouls }, pocketedLog: [],
  };
}

export class AIClient {
  constructor() {
    this.local = new AIPlayer();
    this.worker = null; this.failed = false;
    this.pending = new Map(); this.nextId = 1; this.current = 0;
  }

  _start() {
    if (this.worker || this.failed) return;
    try {
      const src = globalThis.__RAILCLUB_AI_WORKER_SRC;
      this.worker = src
        ? new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })))
        : new Worker(new URL('./aiWorker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (ev) => {
        const { id, plan, error } = ev.data, p = this.pending.get(id);
        if (!p) return;
        this.pending.delete(id);
        if (error) { console.warn('AI worker error', error); p.resolve(null); } else p.resolve(plan);
      };
      this.worker.onerror = (e) => { console.warn('AI worker failed, thinking on the main thread', e.message); this.failed = true; this.worker = null; for (const p of this.pending.values()) p.fallback(); this.pending.clear(); };
    } catch (err) { this.failed = true; this.worker = null; }
  }

  cancel() {
    this.local.cancel();
    if (this.worker) this.worker.postMessage({ cancel: true });
    for (const p of this.pending.values()) p.resolve(null);
    this.pending.clear();
  }

  choose(args) {
    this._start();
    if (!this.worker) return this.local.choose(args);
    const id = this.nextId++;
    this.current = id;
    return new Promise((resolve) => {
      this.pending.set(id, { resolve, fallback: () => resolve(this.local.choose(args)) });
      this.worker.postMessage({
        id, engine: snapshotEngine(args.engine), rules: snapshotRules(args.rules), difficulty: args.difficulty, assist: args.assist, style: args.style || null,
        seed: (Math.random() * 2 ** 32) >>> 0,
      });
    });
  }
}
