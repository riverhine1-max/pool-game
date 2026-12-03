import test from 'node:test';
import assert from 'node:assert/strict';
import { Engine, advanceBall, Ball, powerToSpeed } from '../src/physics/engine.js';
import { R, G, CLOTH, BALL_MASS as M, TABLE_L, TABLE_W } from '../src/physics/constants.js';
import { TABLE } from '../src/physics/table.js';
import { newRack, mulberry32 } from '../src/rules/rack.js';

const I = 0.4 * M * R * R;
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} expected ${b} ± ${tol}, got ${a}`);
const deg = (r) => (r * 180) / Math.PI;

function ke(engine) {
  let e = 0;
  for (const b of engine.balls) {
    if (b.pocketed) continue;
    e += 0.5 * M * (b.vx * b.vx + b.vy * b.vy) + 0.5 * I * (b.wx * b.wx + b.wy * b.wy + b.wz * b.wz);
  }
  return e;
}

test('a rolling ball decelerates at mu_r * g and stops at v^2 / (2 mu_r g)', () => {
  const e = new Engine(TABLE);
  const b = e.addBall(0, 0.4, TABLE_W / 2);
  b.vx = 0.6; b.wy = 0.6 / R;
  e.runUntilSettled(60);
  near(b.x - 0.4, 0.36 / (2 * CLOTH.muRoll * G), 0.005, 'roll distance');
  assert.equal(b.vx, 0);
});

test('a stun shot slides for (2/7) v/(mu g) and leaves 5/7 of the speed when it starts rolling', () => {
  const b = new Ball(0, 0.5, 0.6);
  b.vx = 2.0;
  const tTrans = (2 / 7) * 2.0 / (CLOTH.muSlide * G);
  advanceBall(b, tTrans + 1e-9);
  near(b.vx, (5 / 7) * 2.0, 1e-3, 'speed at roll onset');
  near(b.wy * R, b.vx, 1e-6, 'rolling constraint');
  near(b.x - 0.5, 2.0 * tTrans - 0.5 * CLOTH.muSlide * G * tTrans * tTrans, 1e-4, 'slide distance');
});

test('head-on shot: object ball takes (1+e)/2 of the speed, a stun cue ball nearly stops', () => {
  const e = new Engine(TABLE);
  const c = e.addBall(0, 0.8, TABLE_W / 2);
  const o = e.addBall(1, 1.2, TABLE_W / 2);
  c.vx = 3; // pure slide (no spin)
  while (e.events.length === 0) e.step(0.0005);
  const closing = e.events[0].speed;          // friction slowed it a little before contact
  near(o.vx, 0.975 * closing, 0.02, 'object speed');
  assert.ok(Math.abs(c.vx) < 0.2, `cue ball nearly dead, got ${c.vx}`);
  assert.ok(Math.abs(o.vy) < 1e-6 && Math.abs(c.vy) < 1e-6);
});

test('follow and draw: topspin carries through, backspin pulls back', () => {
  for (const [offsetY, sign] of [[0.4, 1], [-0.5, -1]]) {
    const e = new Engine(TABLE);
    const c = e.addBall(0, 0.7, TABLE_W / 2);
    e.addBall(1, 1.5, TABLE_W / 2);
    e.strike({ angle: 0, speed: 2.4, offsetY });
    while (!e.events.some((v) => v.type === 'ball')) e.step(0.0005);
    e.step(0.3);
    if (sign > 0) assert.ok(c.vx > 0.1, `follow: cue ball keeps going forward, vx=${c.vx}`);
    else assert.ok(c.vx < -0.1, `draw: cue ball comes back, vx=${c.vx}`);
  }
});

test('the 90 degree rule: a stun cue ball leaves roughly perpendicular to the object ball', () => {
  const cut = (30 * Math.PI) / 180;
  const e = new Engine(TABLE);
  const o = e.addBall(1, 1.5, TABLE_W / 2);
  // aim so the ghost ball sits 2R from the object ball at an angle `cut` off the line of centres
  const gy = o.y - 2 * R * Math.sin(cut);
  const c = e.addBall(0, 0.5, gy); // travels along +x and meets the object ball `cut` off the line of centres
  c.vx = 2.5;
  while (e.events.length === 0) e.step(0.0005);
  e.step(0.002);
  const objAng = Math.atan2(o.vy, o.vx), cueAng = Math.atan2(c.vy, c.vx);
  near(deg(objAng), 30, 3, 'object ball goes along the line of centres (minus a little throw)');
  near(Math.abs(deg(cueAng - objAng)), 90, 6, 'tangent line');
});

test('cut-induced throw is small and pulls the object ball toward the cue ball direction', () => {
  const cut = (35 * Math.PI) / 180;
  const e = new Engine(TABLE);
  const o = e.addBall(1, 1.5, TABLE_W / 2);
  const c = e.addBall(0, 0.5, o.y - 2 * R * Math.sin(cut));
  c.vx = 1.2; // slow, so friction has time to matter
  while (e.events.length === 0) e.step(0.0005);
  e.step(0.001);
  const objDeg = deg(Math.atan2(o.vy, o.vx));
  const throwDeg = 35 - objDeg;
  assert.ok(throwDeg > 0.2 && throwDeg < 4, `throw ${throwDeg.toFixed(2)} deg`);
});

test('english transfers between balls (spin throw): right english throws the object ball left', () => {
  const run = (offsetX) => {
    const e = new Engine(TABLE);
    const o = e.addBall(1, 1.5, TABLE_W / 2);
    e.addBall(0, 0.5, TABLE_W / 2);
    e.strike({ angle: 0, speed: 1.5, offsetX, squirt: false });
    while (e.events.filter((v) => v.type === 'ball').length === 0) e.step(0.0005);
    e.step(0.002);
    return deg(Math.atan2(o.vy, o.vx));
  };
  const right = run(0.5), left = run(-0.5), none = run(0);
  assert.ok(right > none + 0.1, `right english should throw object ball to the left (+y): ${right} vs ${none}`);
  assert.ok(left < none - 0.1, `left english should throw object ball right: ${left} vs ${none}`);
});

test('rail rebound: shorter at speed, never faster than it came in', () => {
  const out = [];
  for (const v of [0.7, 1, 2, 4, 7]) {
    const e = new Engine(TABLE);
    const b = e.addBall(0, 1.0, TABLE_W - 0.3);   // close to the top rail so even gentle shots reach it
    b.vy = v; b.wx = -v / R; // rolling straight at the top rail, no english
    let hit = null;
    while (!hit && e.time < 5) { e.step(0.0005); hit = e.events.find((x) => x.type === 'rail'); }
    assert.ok(hit, 'hit the rail');
    e.events.length = 0;
    e.step(0.0008);
    out.push([v, -b.vy / hit.speed]);
    assert.ok(-b.vy < hit.speed, 'must not gain speed');
    assert.ok(-b.vy > 0.4 * hit.speed, 'must not die at the rail');
  }
  // restitution falls off with speed
  assert.ok(out[0][1] > out[4][1], `ratio should drop with speed: ${JSON.stringify(out)}`);
  assert.ok(out[1][1] > 0.6 && out[1][1] < 0.95, `1 m/s ratio ${out[1][1]}`);
});

test('running english speeds up the rebound along the rail; reverse english kills it', () => {
  const run = (wz) => {
    const e = new Engine(TABLE);
    const b = e.addBall(0, 1.0, TABLE_W / 2);
    b.vx = 1.2; b.vy = 1.8; b.wy = b.vx / R; b.wx = -b.vy / R; b.wz = wz; // 33 deg-ish into the top rail
    while (!e.events.some((x) => x.type === 'rail') && e.time < 5) e.step(0.0005);
    e.step(0.0008);
    return b.vx;
  };
  const rev = run(-60), none = run(0), run_ = run(60);
  assert.ok(run_ !== none && rev !== none, 'english changes the rebound');
  assert.ok(Math.abs(run_ - rev) > 0.15, `english must matter: ${rev} ${none} ${run_}`);
});

test('corner and side pockets swallow well-struck balls and rails reject rail-huggers', () => {
  const sink = (x, y, vx, vy) => {
    const e = new Engine(TABLE);
    const b = e.addBall(0, x, y);
    b.vx = vx; b.vy = vy; b.wy = vx / R; b.wx = -vy / R;
    e.runUntilSettled(20);
    return b;
  };
  // aimed at the middle of the top-right corner pocket
  const corner = sink(2.0, 0.73, 1.0, 1.0); // down the diagonal into the top-right corner
  assert.equal(corner.pocketed, true);
  assert.equal(corner.pocket, 5);
  // dead centre into the side pocket
  assert.equal(sink(TABLE_L / 2, 0.5, 0, 1.2).pocketed, true);
  assert.equal(sink(TABLE_L / 2, 0.5, 0, 1.2).pocket, 4);
  // gliding along the long rail at the corner mouth is not a pot
  const hug = sink(1.0, R + 0.001, -1.5, 0);
  assert.equal(hug.pocketed, false, 'rail hugger should rattle out, not drop');
});

test('a hard break from the head spot: finite, stays on the table, settles, balls sink and spread', () => {
  const rng = mulberry32(7);
  for (let i = 0; i < 6; i++) {
    const e = newRack(TABLE, rng, { trackOrientation: true });
    e.strike({ angle: (rng() - 0.5) * 0.04, speed: 8 + rng() * 1.2, offsetY: (rng() - 0.5) * 0.4 });
    const t = e.runUntilSettled(60);
    assert.ok(t < 59, `break did not settle (${t}s)`);
    let pocketed = 0, moved = 0;
    for (const b of e.balls) {
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), 'finite');
      if (b.pocketed) { pocketed++; continue; }
      assert.ok(b.x > R * 0.5 && b.x < TABLE_L - R * 0.5 && b.y > R * 0.5 && b.y < TABLE_W - R * 0.5, `ball ${b.id} on cloth: ${b.x},${b.y}`);
      if (Math.hypot(b.x - TABLE.footSpot.x, b.y - TABLE.footSpot.y) > 0.3) moved++;
    }
    assert.ok(moved >= 4, `break should scatter balls (moved ${moved})`);
    // no two settled balls overlap
    const live = e.balls.filter((b) => !b.pocketed);
    for (let a = 0; a < live.length; a++) for (let c = a + 1; c < live.length; c++) {
      const d = Math.hypot(live[a].x - live[c].x, live[a].y - live[c].y);
      assert.ok(d > 2 * R - 2e-4, `overlap ${live[a].id}/${live[c].id}: ${d}`);
    }
  }
});

test('energy never increases through collisions, rails and friction (random shots with spin)', () => {
  const rng = mulberry32(99);
  let worst = 0;
  for (let i = 0; i < 40; i++) {
    const e = newRack(TABLE, rng, { trackOrientation: false });
    // scatter the rack a bit by an opening shot, then fire more shots
    e.strike({ angle: (rng() - 0.5) * 0.1, speed: 6 + rng() * 3, offsetY: (rng() - 0.5) * 0.6, offsetX: (rng() - 0.5) * 0.8 });
    let prev = ke(e);
    for (let s = 0; s < 60 * 20 && !e.settled; s++) {
      e.step(1 / 120);
      const k = ke(e);
      // balls leaving through a pocket remove their energy, so only look at increases
      worst = Math.max(worst, k - prev);
      prev = k;
    }
  }
  assert.ok(worst < 0.02, `largest energy gain in one step: ${worst} J`);
});

test('the simulation is deterministic', () => {
  const run = () => {
    const e = newRack(TABLE, mulberry32(5), { trackOrientation: true });
    e.strike({ angle: 0.01, speed: 7.5, offsetY: 0.2, offsetX: 0.1 });
    e.runUntilSettled(40);
    return e.balls.map((b) => `${b.id}:${b.pocketed ? 'p' : b.x.toFixed(9) + ',' + b.y.toFixed(9)}`).join('|');
  };
  assert.equal(run(), run());
});

test('results do not depend on the time step used to drive the engine', () => {
  // A few balls, several rails, a cut, spin: deterministic but not chaotic like a full break.
  const run = (dt) => {
    const e = new Engine(TABLE, { trackOrientation: false });
    e.addBall(0, 0.6, 0.5);
    e.addBall(1, 1.4, 0.62);
    e.addBall(2, 1.45, 0.8);
    e.addBall(3, 1.9, 0.3);
    e.strike({ angle: 0.12, speed: 4.2, offsetY: 0.25, offsetX: 0.3 });
    const steps = Math.round(5 / dt);   // exact count: float accumulation would add a stray step
    for (let i = 0; i < steps; i++) e.step(dt);
    return e.balls.map((b) => [b.x, b.y]);
  };
  const ref = run(1 / 1000);
  for (const dt of [1 / 240, 1 / 60, 1 / 20]) {
    const o = run(dt);
    let maxd = 0;
    for (let i = 0; i < ref.length; i++) maxd = Math.max(maxd, Math.hypot(ref[i][0] - o[i][0], ref[i][1] - o[i][1]));
    assert.ok(maxd < 1e-4, `positions diverge by ${maxd} m at dt=${dt}`);
  }
});

test('masse: an elevated cue with side offset curves the cue ball', () => {
  const e = new Engine(TABLE);
  const c = e.addBall(0, 0.6, TABLE_W / 2);
  e.strike({ angle: 0, speed: 1.6, offsetX: 0.55, offsetY: 0, elevation: 0.5 });
  e.runUntilSettled(10);
  assert.ok(Math.abs(c.y - TABLE_W / 2) > 0.05, `ball should swerve sideways, drift = ${c.y - TABLE_W / 2}`);
});

test('power curve gives fine control at the low end and a ~9 m/s break at the top', () => {
  assert.ok(powerToSpeed(0.2) < 1.0);
  assert.ok(powerToSpeed(1) > 9 && powerToSpeed(1) < 10);
  assert.ok(powerToSpeed(0.5) > powerToSpeed(0.4));
});

test('aim guide traces: pockets, rails and the ball a kick finds', async () => {
  const { traceBall, computeGuide } = await import('../src/render/guide.js');
  const { Engine } = await import('../src/physics/engine.js');
  const { TABLE } = await import('../src/physics/table.js');
  const { R } = await import('../src/physics/constants.js');
  const e = new Engine(TABLE); e.addBall(0, 0.6, 0.6);
  // straight down the middle toward the foot rail: one bounce back, no pocket
  let t = traceBall(e, 1.0, TABLE.W / 2, 1, 0, { skip: [0], maxRails: 1, maxLen: 9 });
  assert.ok(t.pts.length >= 3); assert.ok(Math.abs(t.pts[1].x - (TABLE.L - R)) < 1e-9, 'first bounce at the foot rail');
  assert.equal(t.end.type, 'rail');
  // aimed at the corner pocket along the diagonal
  t = traceBall(e, 0.4, 0.4, -1, -1, { maxRails: 0 }); const d = Math.SQRT1_2;
  t = traceBall(e, 0.4, 0.4, -d, -d, { maxRails: 0 });
  assert.equal(t.end.type, 'pocket'); assert.equal(t.end.pocket, 0);
  // a ball in the way ends the line
  e.addBall(5, 1.5, TABLE.W / 2);
  t = traceBall(e, 0.6, TABLE.W / 2, 1, 0, { skip: [0] });
  assert.equal(t.end.type, 'ball'); assert.equal(t.end.ballId, 5);
  // the guide attaches the paths
  e.cue.x = 0.6; e.cue.y = TABLE.W / 2;
  const g = computeGuide(e, 0); assert.equal(g.type, 'ball'); assert.ok(g.objPath.pts.length >= 2); assert.ok(g.cuePath === null || g.cuePath.pts.length >= 2);
  const k = computeGuide(e, Math.PI / 2); assert.equal(k.type, 'rail'); assert.ok(k.railPath.pts.length >= 3, 'a kick shot is traced round the table');
});
