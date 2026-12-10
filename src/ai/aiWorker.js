// The opponent's brain, on its own thread. The main thread sends a snapshot of the table and the
// rules state; the worker searches (real physics simulations) and posts back the chosen shot.
// Pure maths with no DOM, so nothing it does can make a frame late.

import { AIPlayer } from './ai.js';
import { Engine } from '../physics/engine.js';
import { TABLE } from '../physics/table.js';
import { EightBall } from '../rules/eightBall.js';
import { NineBall } from '../rules/nineBall.js';
import { mulberry32 } from '../rules/rack.js';

const ai = new AIPlayer();

function rebuild(es, rs) {
  const engine = new Engine(TABLE, { trackOrientation: false });
  for (const b of es.balls) { const nb = engine.addBall(b.id, b.x, b.y); Object.assign(nb, b); }
  const rules = rs.type === '9ball' ? new NineBall({ breaker: rs.breaker }) : new EightBall({ breaker: rs.breaker });
  Object.assign(rules, rs, { onTable: new Set(rs.onTable) });
  return { engine, rules };
}

self.onmessage = async (ev) => {
  const m = ev.data;
  if (m.cancel) { ai.cancel(); return; }
  try {
    const { engine, rules } = rebuild(m.engine, m.rules);
    const plan = await ai.choose({ engine, rules, difficulty: m.difficulty, assist: m.assist, style: m.style || null, rng: mulberry32(m.seed) });
    self.postMessage({ id: m.id, plan });
  } catch (err) {
    self.postMessage({ id: m.id, error: String(err && err.message || err) });
  }
};
