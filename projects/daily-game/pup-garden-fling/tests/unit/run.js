#!/usr/bin/env node
// Tinker's Puddle Fling — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/pup-garden-fling:   node tests/unit/run.js        (add --stats for the long report)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const PGF = load();
const W = PGF.World, C = W.CONFIG, H = C.STEP, DEG = Math.PI / 180;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

// ---------- helpers ----------
function mk(diff, seed, extra) { return new W(Object.assign({ seed: seed || 1, difficulty: diff || 'normal' }, extra || {})); }
/** a world with no shells / cloudlets on the field */
function clean(diff, seed, extra) {
  const w = mk(diff, seed, extra);
  w.shells.length = 0; w.cloudlets.length = 0; w.drainEvents(); return w;
}
function steps(w, n) { const ev = []; for (let i = 0; i < n; i++) { w.update(H); ev.push(...w.drainEvents()); } return ev; }
function runUntil(w, pred, max) {
  const ev = []; let t = 0; max = max || 10;
  while (t < max) { w.update(H); t += H; const e = w.drainEvents(); ev.push(...e); if (pred(e, w)) break; }
  return { ev, t };
}
const of = (ev, t) => ev.filter(e => e.type === t);
const types = ev => ev.map(e => e.type);
/** the exact pull (released now, current floor) that lands Tinker at x X (angle a°) */
function pullTo(w, X, a) {
  const s = W.solveSpeed((a || 48) * DEG, X, w.dock.top, w.gravityK());
  assert.ok(s && s.pull, 'solvable'); return s.pull;
}
function shoot(w, pull) { w.aim(pull.x, pull.y); assert.ok(w.release(), 'released'); }
function shell(id, x, y, kind) { return { id, x, y, y0: y, px: x, py: y, kind: kind || 'fly', value: kind === 'gold' ? 3 : 1, taken: false, t: 0, ph: Math.PI, bonus: false }; }
function park(w) { w.dock.amp = 0; w.dock.fromX = w.dock.baseX; w.dock.x = w.dock.px = w.dock.baseX; }
function playBot(diff, seed, skill, maxS, opts) {
  opts = opts || {};
  const w = mk(diff, seed, opts.world);
  if (opts.immortal) w.hearts = w.maxHearts = 1e6;
  const bot = new PGF.Bot(w, { skill, seed: seed * 7 + 1 });
  const dt = 1 / 60; let t = 0, last = 0; const lv = [], ev = [], res = [];
  while (w.phase !== 'over' && t < maxS && (opts.untilLevel === undefined || w.level < opts.untilLevel)) {
    bot.step(dt); w.update(dt); t += dt;
    for (const e of w.drainEvents()) {
      if (opts.keep) ev.push(e);
      if (e.type === 'levelUp') { lv.push(t - last); last = t; }
      if (e.type === 'land' || e.type === 'plop' || e.type === 'flop') res.push({ land: e.type === 'land', level: w.level });
    }
  }
  return { w, t, lv, bot, ev, res };
}

// ---------- casual kid model ----------
// A 4–6-year-old: thinks 1.5–3.5 s, picks a random-ish angle (28°–62°), drags until the visible preview "points at"
// the pad where it is NOW (no lead), with hand error σ = KID_SIG u in the target point plus a power error that grows
// when the preview is too short to show the landing; shots 1 and 2 are clumsier (×1.7, ×1.3). Taps (umbrella) at a
// random moment in 25 % of the flights.
const KID_SIG = 0.9;
function kidPull(w, r, shot) {
  const learn = shot === 0 ? 1.7 : shot === 1 ? 1.3 : 1;
  const ang = r.range(28, 62) * DEG, target = w.dock.x + r.gauss() * KID_SIG * learn;
  const landAt = L => {
    const p = { x: -Math.cos(ang) * L, y: -Math.sin(ang) * L }, v = w.launchVelocity(p.x, p.y);
    return W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, w.dock.top, w.gravity());
  };
  let lo = C.PULL_MIN, hi = C.PULL_MAX;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (landAt(m).x < target) lo = m; else hi = m; }
  let L = (lo + hi) / 2;
  const seen = Math.min(1, Math.max(3, Math.round(w.P.preview)) * C.PREVIEW_DT / landAt(L).T);
  L *= 1 + r.gauss() * (0.03 + 0.10 * (1 - seen)) * learn;
  const a2 = ang + r.gauss() * 3 * DEG * learn;
  return { x: -Math.cos(a2) * L, y: -Math.sin(a2) * L };
}
function playKid(seed, diff, level, maxT) {
  const w = mk(diff, seed, { level }); w.hearts = w.maxHearts = 1e6;
  const r = new PGF.RNG(seed * 13 + 5), dt = 1 / 60;
  let t = 0, st = 'think', tt = 0, think = r.range(1.5, 3.5), drag = r.range(0.7, 1.4), pull = null, shot = 0, fl = -1, last = 0;
  const res = [], lv = [];
  while (t < maxT) {
    if (w.phase === 'aim') {
      tt += dt;
      if (st === 'think' && tt >= think) { pull = kidPull(w, r, shot); st = 'drag'; tt = 0; }
      if (st === 'drag') {
        const k = Math.min(1, tt / drag); w.aim(pull.x * k, pull.y * k);
        if (k >= 1) { w.release(); st = 'fly'; tt = 0; fl = r.chance(0.25) ? r.range(0.3, 1.4) : -1; }
      }
    } else if (w.phase === 'fly') { tt += dt; if (fl > 0 && tt >= fl) w.puff(); }
    else if (st !== 'think') { st = 'think'; tt = 0; think = r.range(1.5, 3.5); drag = r.range(0.7, 1.4); }
    w.update(dt); t += dt;
    for (const e of w.drainEvents()) {
      if (e.type === 'land' || e.type === 'plop' || e.type === 'flop') { res.push({ shot, land: e.type === 'land', level: w.level }); shot++; }
      if (e.type === 'levelUp') { lv.push({ level: e.level - 1, t: t - last }); last = t; }
    }
  }
  return { res, lv, w };
}

/** wait ARC_WAIT (pot parked by then on a still floor) and fire the world's own perfect shot */
function perfect(w) {
  const sol = w.solution; assert.ok(sol, 'solution');
  steps(w, Math.round(sol.wait / H)); shoot(w, sol.pull);
}
/** run to the next new shot (or game over); returns events */
function toNext(w, max) { return runUntil(w, (e, ww) => e.some(x => x.type === 'newShot' || x.type === 'gameOver'), max || 15).ev; }
function magWorld(diff, seed, extra) { const w = clean(diff, seed, extra); park(w); w.magnetBubble = null; w.giveMagnet(); w.drainEvents(); return w; }

// ================= tests =================

test('rng: deterministic, ranges', () => {
  const a = new PGF.RNG(5), b = new PGF.RNG(5);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new PGF.RNG('x');
  for (let i = 0; i < 1000; i++) { const v = r.int(2, 4); assert.ok(v >= 2 && v <= 4); const f = r.range(-1, 1); assert.ok(f >= -1 && f < 1); }
});

test('determinism: same seed → same states and events (magnets included); another seed differs', () => {
  const run = seed => { const { w, ev } = playBot('normal', seed, 0.8, 60, { keep: true }); return JSON.stringify([w.getState(), ev]); };
  const a = run(3);
  assert.strictEqual(a, run(3));
  assert.notStrictEqual(a, run(4));
  assert.ok(a.indexOf('"magnet"') >= 0 && a.indexOf('magnetPull') >= 0, 'a minute of play sees the magnet');
});

test('contract: floors (keys, names, 1 g), gravity() 9 / gravityK() 1, state + stats fields', () => {
  assert.strictEqual(W.LEVELS.map(l => l.key).join(), 'shed,fern,pond,roof');
  assert.strictEqual(W.LEVELS.map(l => l.name).join(), 'Potting Shed,Fern Glasshouse,Lily Pond Balcony,Rooftop Rain Garden');
  for (const L of W.LEVELS) {
    for (const k of ['key', 'name', 'x', 'hw', 'bull', 'amp', 'period', 'cloudlets', 'PREVIEW']) assert.ok(k in L, L.key + '.' + k);
    assert.strictEqual(L.g, 1);
  }
  assert.strictEqual(C.LOOP_G, 0);
  for (let lv = 0; lv < 12; lv++) { const w = mk('normal', 1, { level: lv }); assert.strictEqual(w.gravityK(), 1); assert.strictEqual(w.gravity(), 9); }
  // floor progression: floor 1 still pot + longest preview; pot shrinks, drift and cloudlets grow
  const L = W.LEVELS;
  assert.strictEqual(L[0].amp, 0); assert.strictEqual(L[0].cloudlets, 0); assert.strictEqual(L[1].cloudlets, 0);
  assert.ok(L[1].amp > 0 && L[1].amp < L[2].amp); assert.strictEqual(L[2].cloudlets, 1); assert.strictEqual(L[3].cloudlets, 2);
  for (let i = 1; i < 4; i++) { assert.ok(L[i].hw < L[i - 1].hw && L[i].PREVIEW < L[i - 1].PREVIEW, 'floor ' + i); }
  const w = mk(); assert.strictEqual(w.tinker.size, 1); w.setSize(1.7); assert.strictEqual(w.tinker.size, 1, 'setSize is a no-op');
  for (const k of ['shells', 'goldShells', 'landings', 'bulls', 'plops', 'puffs', 'bumps', 'hearts', 'shots', 'maxStreak', 'flops', 'magnets', 'magnetShells']) assert.ok(k in w.stats, k);
  assert.strictEqual(w.dock.top, 0.55); assert.strictEqual(w.sling.x, 2.3); assert.strictEqual(w.sling.y, 2.9);
  const st = w.getState();
  for (const k of ['magnetBubble', 'magnetOn', 'magnetShots', 'magR']) assert.ok(k in st, k);
  assert.strictEqual(st.magnetBubble, null); assert.strictEqual(st.magnetOn, false); assert.strictEqual(st.magnetShots, 0);
  for (const s of st.shells) for (const k of ['id', 'x', 'y', 'kind', 'value', 'pulled', 'vx', 'vy']) assert.ok(k in s, 'shell.' + k);
  assert.deepStrictEqual(['easy', 'normal', 'hard'].map(d => W.DIFF[d].magnetEvery), [3, 4, 5]);
  assert.deepStrictEqual(['easy', 'normal', 'hard'].map(d => W.DIFF[d].magR), [2.9, 2.5, 2.2]);
  assert.deepStrictEqual(['easy', 'normal', 'hard'].map(d => mk(d).magR), [2.9, 2.5, 2.2]);
  assert.strictEqual(C.MAG_SHOTS, 3);
});

test('launch velocity: v = −pull/PULL_MAX · VMAX, clamps', () => {
  const w = mk(), vm = C.VMAX;
  const v = w.launchVelocity(-0.9, -0.6);
  near(v.vx, 0.9 / C.PULL_MAX * vm, 1e-12); near(v.vy, 0.6 / C.PULL_MAX * vm, 1e-12);
  const big = w.launchVelocity(-10, -10); near(Math.hypot(big.vx, big.vy), vm, 1e-9, 'clamped to full pull');
  near(big.vy / Math.hypot(big.vx, big.vy), C.PULL_DOWN / Math.hypot(10, C.PULL_DOWN), 1e-9, 'down limit first, then length');
  near(W.puffVy(1), C.PUFF_VY, 1e-12);
  w.aim(0.5, 0.5); assert.ok(w.pull.x <= C.PULL_FWD && w.pull.y >= 0);
});

test('aim: first call emits pull; tiny pull release cancels; cancelAim', () => {
  const w = clean(); w.aim(-0.5, -0.5); w.aim(-0.6, -0.5);
  assert.strictEqual(of(w.drainEvents(), 'pull').length, 1);
  w.aim(-0.1, -0.1); assert.strictEqual(w.release(), false); assert.strictEqual(w.phase, 'aim'); assert.strictEqual(w.pull, null);
  w.aim(-1, -1); w.cancelAim(); assert.strictEqual(w.pull, null); assert.strictEqual(w.release(), false);
});

test('flight = analytic parabola at 9 u/s² (error < 1e-9 u); solveSpeed lands where it says', () => {
  for (let lv = 0; lv < 8; lv++) {
    const w = clean('normal', 3, { level: lv }), g = 9;
    w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;
    const pull = { x: -1.1, y: -0.8 }, v = w.launchVelocity(pull.x, pull.y), x0 = C.SLING.x + pull.x, y0 = C.SLING.y + pull.y;
    shoot(w, pull);
    for (let i = 1; i <= 120 && w.phase === 'fly'; i++) {
      w.update(H); const t = i * H;
      near(w.tinker.x, x0 + v.vx * t, 1e-9, 'x lv' + lv); near(w.tinker.y, y0 + v.vy * t - 0.5 * g * t * t, 1e-9, 'y lv' + lv);
      near(w.tinker.vy, v.vy - g * t, 1e-9);
    }
    const w2 = clean('normal', 3, { level: lv }); park(w2);
    for (const a of [35, 48, 60]) {
      const s = W.solveSpeed(a * DEG, w2.dock.x + 0.3, w2.dock.top, 1);
      const p = w2.predictShot(s.pull, 0); assert.strictEqual(p.type, 'land'); near(p.x, w2.dock.x + 0.3, 2e-3, 'solve lv' + lv);
      near(p.flightT, s.T, 2 * H);
    }
  }
});

test('reach: full pull reaches every pot x on every floor/diff/loop; the softest pull falls short of the nearest pot; pot clear of the crates', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let lv = 0; lv < 16; lv++) {
    const w = mk(d, 1, { level: lv }), P = w.P;
    let best = -1e9, minFar = -1e9;
    for (let a = 15; a <= 80; a++) {
      const ang = a * DEG;
      for (const Lp of [C.PULL_MAX, C.PULL_MIN]) {
        const p = { x: -Math.cos(ang) * Lp, y: Math.max(-Math.sin(ang) * Lp, -C.PULL_DOWN) }, v = W.launchVelocity(p.x, p.y);
        const r = W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, C.DOCK_TOP, 9);
        if (Lp === C.PULL_MAX) best = Math.max(best, r.x); else minFar = Math.max(minFar, r.x);
      }
    }
    assert.ok(best > P.xmax + P.hw + 2, d + ' lv' + lv + ' full-pull reach ' + best.toFixed(2));
    assert.ok(minFar < P.xmin - P.hw - 0.4, d + ' lv' + lv + ' min pull lands at ' + minFar.toFixed(2) + ' near pot edge ' + (P.xmin - P.hw).toFixed(2));
    assert.ok(P.xmin - P.amp - P.hw > C.HILL_X + 0.4, d + lv + ' pot clear of the crate stack');
    const sNear = W.solveSpeed(45 * DEG, P.xmin, C.DOCK_TOP, 1);
    assert.ok(Math.hypot(sNear.pull.x, sNear.pull.y) >= 1.5 * C.PULL_MIN, 'near pull ' + d + lv);
    const wf = clean(d, 1, { level: lv }); wf.dock.x = wf.dock.baseX = P.xmax; wf.dock.amp = 0;
    const p45 = { x: -Math.cos(45 * DEG) * C.PULL_MAX, y: -Math.sin(45 * DEG) * C.PULL_MAX }, pr = wf.predictShot(p45, 0);
    assert.ok(pr.type === 'plop' && pr.x > P.xmax, 'full pull flies past ' + d + lv);
  }
});

test('preview == actual flight point for point (every floor, shells + a cloudlet on the way)', () => {
  for (let lv = 0; lv < 4; lv++) {
    const w = mk('normal', 7 + lv, { level: lv });
    const pull = w.solution ? w.solution.pull : { x: -1, y: -0.9 };
    w.aim(pull.x, pull.y);
    const pts = w.preview(400, H);
    assert.ok(pts.length > 50);
    w.release(); w.drainEvents();
    for (let i = 0; i < pts.length; i++) { w.update(H); near(w.tinker.x, pts[i].x, 1e-9, 'x lv' + lv + ' i' + i); near(w.tinker.y, pts[i].y, 1e-9, 'y'); }
  }
  const w = clean('normal', 9, { level: 3 }); park(w);
  const pull = pullTo(w, w.dock.x, 45), v = w.launchVelocity(pull.x, pull.y), t = 0.6 * W.solveSpeed(45 * DEG, w.dock.x, w.dock.top, 1).T;
  const mx = C.SLING.x + pull.x + v.vx * t, my = C.SLING.y + pull.y + v.vy * t - 0.5 * 9 * t * t;
  w.cloudlets.push({ id: 99, x0: mx, vx: 0, baseY: my, ph: 0, t: 0, r: C.CLOUDLET_R, flap: 0, x: mx, y: my, px: mx, py: my });
  w.shells.push(shell(98, mx - 1.2, my - 0.4));
  w.aim(pull.x, pull.y); const pts = w.preview(600, H); w.release(); w.drainEvents();
  let bumps = 0;
  for (let i = 0; i < pts.length; i++) { w.update(H); bumps += of(w.drainEvents(), 'bump').length; near(w.tinker.x, pts[i].x, 1e-9); near(w.tinker.y, pts[i].y, 1e-9); }
  assert.ok(bumps >= 1, 'bumped');
  const e = mk('easy'); e.aim(-1, -1); assert.strictEqual(e.previewCount(), Math.round(W.LEVELS[0].PREVIEW * W.DIFF.easy.previewK));
});

test('preview / predictShot == real flight with the magnet: bubble pickup step, pulled shells (positions), collected ids', () => {
  let checked = 0, pulledSeen = 0;
  for (let seed = 1; seed <= 12; seed++) {
    // A: a bubble out (forced), the perfect shot picks it up; B: magnet already active
    for (const mode of ['bubble', 'active']) {
      const w = mk(['easy', 'normal', 'hard'][seed % 3], 40 + seed, { level: seed % 4 }); w.cloudlets.length = 0;
      if (mode === 'bubble') { w.shotsSinceMagnet = 99; w._newShot(false); if (!w.magnetBubble) continue; }
      else { w.giveMagnet(); w._makeShells(false); }
      w.drainEvents(); park(w);
      const pull = w.solution.pull;
      w.aim(pull.x, pull.y);
      // the predictor's own ctx, stepped by the shared code: record its pulled shells per step
      const ctx = w._ctxCopy(null, false), simSh = [], simMag = [];
      const pred = w._simulate(ctx, pull, 0, null, null, (f, o) => { simSh.push(ctx.shells.map(l => [l.id, l.x, l.y, l.pulled])); simMag.push(!!ctx.magnetOn); return false; });
      const pts = w.preview(400, H);
      w.release(); w.drainEvents();
      const got = [];
      for (let i = 0; w.phase === 'fly'; i++) {
        w.update(H);
        for (const e of w.drainEvents()) if (e.type === 'fly') got.push(e.id);
        if (i < pts.length) { near(w.tinker.x, pts[i].x, 1e-9); near(w.tinker.y, pts[i].y, 1e-9); assert.strictEqual(!!pts[i].magnet, w.magnetOn, 'magnet flag on the dot ' + i); }
        if (w.phase === 'fly') {
          const real = w.shells.map(l => [l.id, l.x, l.y, !!l.pulled]);
          assert.strictEqual(JSON.stringify(real), JSON.stringify(simSh[i].map(a => [a[0], a[1], a[2], !!a[3]])), 'shells at step ' + i);
          assert.strictEqual(simMag[i], w.magnetOn);
          pulledSeen += real.filter(a => a[3]).length;
        }
      }
      for (const e of toNext(w)) if (e.type === 'fly') got.push(e.id);
      assert.strictEqual(pred.magnet, mode === 'bubble', 'predictShot reports the bubble pickup');
      // after the land phase every shell the predictor counted has really been collected
      assert.strictEqual(JSON.stringify(pred.ids.slice().sort()), JSON.stringify(got.slice().sort()), mode + ' seed ' + seed + ' ids');
      checked++;
    }
  }
  assert.ok(checked >= 18 && pulledSeen > 100, 'checked ' + checked + ', pulled steps ' + pulledSeen);
});

test('umbrella: once per flight, only when vy ≤ PUFF_VY; soft lift with air drag; predictShot(puffAt) == real flight', () => {
  const w = clean('normal', 1); w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;
  shoot(w, { x: -1.0, y: -1.0 });
  assert.strictEqual(w.puff(), false, 'still shooting up: ignored'); assert.strictEqual(w.puffed, false);
  runUntil(w, (e, ww) => ww.tinker.vy < -1);
  const y0 = w.tinker.y, vx0 = w.tinker.vx; assert.ok(w.puff()); near(w.tinker.vy, C.PUFF_VY, 1e-12);
  assert.strictEqual(w.tinker.state, 'puff'); assert.strictEqual(w.puff(), false, 'once');
  assert.ok(of(w.drainEvents(), 'puff').length === 1);
  let top = y0; while (w.tinker.vy > 0) { w.update(H); top = Math.max(top, w.tinker.y); }
  const lift = top - y0, free = C.PUFF_VY * C.PUFF_VY / (2 * C.G);
  assert.ok(lift > 0.75 * free && lift < free, 'drag softens the lift: ' + lift.toFixed(3) + ' vs ' + free.toFixed(3));
  steps(w, Math.ceil(C.PUFF_T / H) + 2);
  near(w.tinker.vx, vx0 * Math.exp(-C.PUFF_DRAG * C.PUFF_T), 0.02, 'horizontal drag only while open');
  const vxAfter = w.tinker.vx; steps(w, 20); near(w.tinker.vx, vxAfter, 1e-12, 'closed: no drag');
  // an umbrella still extends the flight
  const a = clean('normal', 2), b = clean('normal', 2); park(a); park(b);
  const p = pullTo(a, a.dock.x - 3), A = a.predictShot(p, 0), B = b.predictShot(p, 0, 0.6);
  assert.ok(B.x > A.x + 0.3 && B.flightT > A.flightT, 'umbrella extends ' + A.x.toFixed(2) + ' → ' + B.x.toFixed(2));
  // the predictor applies the very same lift + drag as the live flight
  const c = clean('normal', 3); c.dock.x = c.dock.baseX = 40; c.dock.amp = 0; park(c);
  const pull = { x: -1.1, y: -0.9 }; const path = [];
  const ctx = c._ctxCopy(null, false); c._simulate(ctx, pull, 0, 0.9, path);
  shoot(c, pull); let i = 0, ft = 0, popped = false;
  while (c.phase === 'fly' && i < path.length) {
    if (!popped && ft >= 0.9 && c.tinker.vy <= C.PUFF_VY) popped = c.puff();
    c.update(H); ft += H; if (c.phase !== 'fly') break;
    near(c.tinker.x, path[i].x, 1e-9, 'x ' + i); near(c.tinker.y, path[i].y, 1e-9, 'y ' + i); i++;
  }
  assert.ok(popped && i > 100);
});

test('tilt eases along the velocity; launch stretch and landing squash spring', () => {
  const w = clean('normal', 4); park(w); shoot(w, pullTo(w, w.dock.x, 55));
  assert.ok(w.tinker.squash < 0, 'stretched on launch');
  let maxJump = 0, last = w.tinker.rot, sawUp = false, sawDown = false;
  while (w.phase === 'fly') {
    w.update(H); maxJump = Math.max(maxJump, Math.abs(w.tinker.rot - last)); last = w.tinker.rot;
    if (w.tinker.rot > 0.3) sawUp = true; if (w.tinker.rot < -0.3) sawDown = true;
  }
  assert.ok(maxJump < 0.05, 'smooth tilt ' + maxJump); assert.ok(sawUp && sawDown, 'nose follows the arc');
  assert.strictEqual(w.phase, 'land'); assert.ok(w.tinker.squash > 0.25, 'squash on touchdown');
  let min = 0; for (let i = 0; i < 60; i++) { w.update(H); min = Math.min(min, w.tinker.squash); }
  assert.ok(min < 0, 'rebounds (jelly)'); steps(w, 120); near(w.tinker.squash, 0, 0.02, 'settles');
  // a high lob lands harder than a flat shot
  const sq = a => { const x = clean('normal', 4); park(x); shoot(x, pullTo(x, x.dock.x, a)); runUntil(x, e => e.some(q => q.type === 'land')); return x.tinker.squash; };
  assert.ok(sq(65) > sq(35), 'lob squash > flat squash');
});

test('shell pickup: radius R_TINKER + R_GEM, event fields, score', () => {
  const w = clean('normal', 5); w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;
  shoot(w, { x: -1.2, y: -0.6 });
  steps(w, 30); const f = w.tinker, R = C.R_TINKER + C.R_GEM;
  w.shells.push(shell(1, f.x + 0.1 + R * 0.98 + f.vx * H, f.y + f.vy * H - 0.5 * 9 * H * H, 'gold'));
  w.shells.push(shell(2, f.x, f.y + R + 0.3));
  const ev = steps(w, 1); assert.strictEqual(of(ev, 'fly').length, 0, 'just outside');
  w.shells[0].x -= 0.1; const g2 = of(steps(w, 1), 'fly');
  assert.strictEqual(g2.length, 1); assert.strictEqual(g2[0].kind, 'gold'); assert.strictEqual(g2[0].value, 3); assert.strictEqual(g2[0].count, 1);
  assert.strictEqual(g2[0].pulled, false);
  assert.strictEqual(w.score, 3); assert.strictEqual(w.stats.goldShells, 1); assert.strictEqual(w.shells.length, 1);
});

test('cloudlet bump: circle bounce (normal component reversed × BUMP_E), tumble, then tilt follows velocity', () => {
  const w = clean('normal', 6, { level: 2 }); w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;
  const save = C.CLOUDLET_BOB, saveX = C.CLOUDLET_CLEAR_X; C.CLOUDLET_BOB = 0; C.CLOUDLET_CLEAR_X = -100;
  shoot(w, { x: -1.4, y: 0 });
  steps(w, 2); const f = w.tinker;
  const mx = f.x + C.R_TINKER + C.CLOUDLET_R + 0.02, my = f.y;
  w.cloudlets.push({ id: 7, x0: mx, vx: 0, baseY: my, ph: 0, t: 0, r: C.CLOUDLET_R, flap: 0, x: mx, y: my, px: mx, py: my });
  const vx0 = f.vx;
  let ev = []; for (let i = 0; i < 10 && !ev.some(e => e.type === 'bump'); i++) ev = ev.concat(steps(w, 1));
  C.CLOUDLET_BOB = save; C.CLOUDLET_CLEAR_X = saveX;
  const b = of(ev, 'bump'); assert.strictEqual(b.length, 1); assert.strictEqual(b[0].id, 7);
  assert.ok(f.vx < 0 && Math.abs(f.vx) < vx0 * C.BUMP_E + 0.3 && Math.abs(f.vx) > vx0 * C.BUMP_E - 0.3, 'bounced back ' + f.vx + ' from ' + vx0);
  assert.strictEqual(f.state, 'bonk'); assert.ok(f.bonkT > 0);
  assert.ok(Math.hypot(f.x - mx, f.y - my) >= C.R_TINKER + C.CLOUDLET_R, 'pushed out');
  steps(w, Math.ceil(C.BONK_T / H) + 2); assert.ok(f.state === 'fly' || w.phase !== 'fly');
  assert.strictEqual(w.stats.bumps, 1);
});

test('landing / bullseye / streak scoring; puddle splash costs a heart; flop on the crates retries the same shot', () => {
  const w = clean('normal', 8); park(w);
  shoot(w, pullTo(w, w.dock.x, 45));
  let r = runUntil(w, e => e.some(x => x.type === 'land' || x.type === 'plop'));
  let L = of(r.ev, 'land')[0]; assert.ok(L, 'landed'); assert.ok(L.bull); assert.strictEqual(L.points, C.POINTS.land + C.POINTS.bull); assert.strictEqual(L.streak, 1);
  assert.strictEqual(w.tinker.state, 'rain'); near(w.tinker.y, w.dock.top + C.FOOT, 1e-9);
  runUntil(w, e => e.some(x => x.type === 'newShot')); w.shells.length = 0; w.cloudlets.length = 0; w.magnetBubble = null; park(w);
  shoot(w, pullTo(w, w.dock.x + w.dock.hw - 0.05, 45));
  r = runUntil(w, e => e.some(x => x.type === 'land' || x.type === 'plop'));
  L = of(r.ev, 'land')[0]; assert.ok(L && !L.bull); assert.strictEqual(L.points, C.POINTS.land + 1, 'streak +1'); assert.strictEqual(L.streak, 2);
  runUntil(w, e => e.some(x => x.type === 'newShot')); w.shells.length = 0; w.cloudlets.length = 0; w.magnetBubble = null; park(w);
  const h0 = w.hearts;
  shoot(w, pullTo(w, w.dock.x + w.dock.hw + C.LAND_PAD + 0.6, 45));
  r = runUntil(w, e => e.some(x => x.type === 'land' || x.type === 'plop'));
  assert.ok(of(r.ev, 'plop').length === 1 && of(r.ev, 'heartLost')[0].hearts === h0 - 1);
  assert.strictEqual(w.streak, 0); assert.strictEqual(w.tinker.state, 'plop');
  steps(w, Math.ceil(C.PLOP_T / H) - 5); near(w.tinker.y, C.FOOT * C.PLOP_SQUASH, 0.02, 'sits in the puddle');
  runUntil(w, e => e.some(x => x.type === 'newShot'));
  const before = w.dock.baseX; w.shells.length = 0; const bub = w.magnetBubble;
  shoot(w, { x: -0.35, y: -0.3 });
  r = runUntil(w, e => e.some(x => x.type === 'flop' || x.type === 'plop'));
  assert.ok(of(r.ev, 'flop').length === 1, types(r.ev).join(','));
  const h1 = w.hearts; r = runUntil(w, e => e.some(x => x.type === 'newShot'));
  assert.strictEqual(of(r.ev, 'newShot')[0].retry, true); assert.strictEqual(w.hearts, h1); assert.strictEqual(w.dock.baseX, before);
  assert.strictEqual(w.magnetBubble, bub, 'the bubble stays for the retry');
});

test('off the field / too long is a plop', () => {
  const w = clean('normal', 9); w.dock.x = w.dock.baseX = 40;
  shoot(w, { x: -1.8, y: 0 });
  const r = runUntil(w, e => e.some(x => x.type === 'plop'));
  assert.ok(of(r.ev, 'plop').length === 1);
});

test('pot: drifts smoothly, stays in range, glides (no teleport) between shots, clear of the sling', () => {
  for (const d of ['easy', 'hard']) for (let lv = 0; lv < 8; lv++) {
    const w = mk(d, 11 + lv, { level: lv }), P = w.P;
    if (lv === 0) assert.strictEqual(P.amp, 0, 'shed pot is still');
    for (let s = 0; s < 6; s++) {
      let last = w.dock.x;
      for (let i = 0; i < 600; i++) {
        w.update(H); const x = w.dock.x;
        assert.ok(Math.abs(x - last) < 0.12, 'smooth ' + Math.abs(x - last)); last = x;
        if (w.dock.t > C.DOCK_GLIDE) assert.ok(x >= P.xmin - 1e-9 && x <= P.xmax + 1e-9, d + lv + ' range ' + x);
        assert.ok(x - w.dock.hw > C.SLING.x + 2);
      }
      w._newShot(false);
    }
  }
});

test('shells: on a reachable arc (the solution shot takes them all and lands), + bonus, avoid cloudlets, gold ≈ 1/8', () => {
  let gold = 0, all = 0, perfect = 0, n = 0, bonus = 0, fb = 0, cloudletHit = 0, mn = 0;
  for (let seed = 1; seed <= 30; seed++) for (let lv = 0; lv < 8; lv++) {
    const w = mk(seed % 2 ? 'normal' : 'hard', seed * 10 + lv, { level: lv });
    if (!w.shells.length) { fb++; continue; }
    n++;
    for (const g of w.shells) { all++; if (g.kind === 'gold') gold++; if (g.bonus && !g.magnetBonus) bonus++;
      assert.ok(g.y >= C.SHELL_Y[0] - 0.1 && g.y <= C.SHELL_Y[1] + 0.1 && g.x >= C.SHELL_MIN_X - 1e-9); }
    const arc = w.shells.filter(g => !g.bonus).length; assert.ok(arc >= 3 && arc <= 5);
    const sol = w.solution, ctx = w._ctxCopy(null, true); ctx.cloudlets = []; ctx.magnetOn = false; ctx.magnetBubble = null;
    const p = w._simulate(ctx, sol.pull, sol.wait);
    if (p.type === 'land' && p.shells >= arc) perfect++;
    if (w.cloudlets.length) { mn++; const q = w.predictShot(sol.pull, 1.0); if (q.bumps) cloudletHit++; }
  }
  console.log('      shell arcs: ' + n + ' shots, fallback ' + fb + ', perfect ' + perfect + ', bonus/shot ' + (bonus / n).toFixed(2) + ', gold ' + (100 * gold / all).toFixed(1) + ' %, solution bumps a cloudlet ' + cloudletHit + '/' + mn);
  assert.ok(fb <= 2); assert.strictEqual(perfect, n);
  assert.ok(bonus / n >= 0.9 && bonus / n <= 2);
  assert.ok(gold / all > 0.07 && gold / all < 0.19);
  assert.ok(cloudletHit / Math.max(1, mn) < 0.1, 'arcs avoid cloudlets');
});

test('cloudlets: per floor count, y band, never on the sling, slow drift with wrap', () => {
  const cnt = (d, lv) => mk(d, 1, { level: lv }).cloudlets.length;
  assert.deepStrictEqual([0, 1, 2, 3].map(lv => cnt('normal', lv)), [0, 0, 1, 2]);
  assert.deepStrictEqual([0, 1, 2, 3].map(lv => cnt('hard', lv)), [0, 0, 2, 3]);
  assert.deepStrictEqual([0, 1, 2, 3].map(lv => cnt('easy', lv)), [0, 0, 0, 0]);
  const w = mk('normal', 3, { level: 3 }); w.hearts = 1e6;
  for (let i = 0; i < 120 * 40; i++) {
    w.update(H);
    for (const g of w.cloudlets) {
      assert.ok(g.y >= C.CLOUDLET_Y[0] - C.CLOUDLET_BOB - 1e-9 && g.y <= C.CLOUDLET_CLEAR_Y + C.CLOUDLET_BOB + 3);
      if (g.x < C.CLOUDLET_CLEAR_X - 1.6) assert.ok(g.y >= C.CLOUDLET_CLEAR_Y - C.CLOUDLET_BOB - 1e-9, 'over the sling');
    }
  }
});

test('level up after DIFF.landings landings → levelUp {zone, level, loop}; loops a bit harder', () => {
  const w = mk('easy', 12); w.hearts = 1e6;
  const bot = new PGF.Bot(w, { skill: 1, seed: 2 }); let ev = [];
  for (let i = 0; i < 60 * 400 && w.level < 5; i++) { bot.step(1 / 60); w.update(1 / 60); ev = ev.concat(w.drainEvents()); }
  const lu = of(ev, 'levelUp');
  assert.ok(lu.length >= 5);
  lu.forEach((e, i) => { assert.strictEqual(e.level, i + 1); assert.strictEqual(e.zone, (i + 1) % 4); assert.strictEqual(e.loop, Math.floor((i + 1) / 4)); });
  const idx = ev.findIndex(e => e.type === 'levelUp'), lands = ev.slice(0, idx).filter(e => e.type === 'land').length;
  assert.strictEqual(lands, W.DIFF.easy.landings); assert.strictEqual(ev[idx + 1].type, 'newShot');
  const P0 = w.levelParams(1), P1 = w.levelParams(5), P3 = w.levelParams(13), P9 = w.levelParams(41);
  assert.ok(P1.hw < P0.hw && P1.preview < P0.preview && P1.amp > P0.amp);
  assert.ok(w.levelParams(4).amp > 0, 'loop 2: even the shed pot drifts');
  assert.strictEqual(JSON.stringify(P3), JSON.stringify(Object.assign({}, P9, { key: P3.key })));
  const w2 = mk(); w2.drainEvents(); w2.gotoLevel(2); const e2 = of(w2.drainEvents(), 'levelUp')[0];
  assert.strictEqual(e2.zone, 2); assert.strictEqual(w2.levelName, 'Lily Pond Balcony');
});

test('hearts: a heart back every heartEvery shells (capped at maxHearts); game over after the last heart, world freezes', () => {
  const w = clean('easy', 13); w.hearts = 3;
  for (let i = 0; i < W.DIFF.easy.heartEvery; i++) w._hit('fly', shell(100 + i, 0, 0));
  assert.strictEqual(w.hearts, 4); assert.ok(of(w.drainEvents(), 'heartGain').length === 1);
  w.hearts = w.maxHearts; for (let i = 0; i < W.DIFF.easy.heartEvery; i++) w._hit('fly', shell(200 + i, 0, 0));
  assert.strictEqual(w.hearts, w.maxHearts);
  const g = clean('normal', 14); g.hearts = 1;
  shoot(g, { x: -1.8, y: 0 }); g.dock.x = g.dock.baseX = 40;
  const r = runUntil(g, e => e.some(x => x.type === 'gameOver'), 20);
  assert.ok(of(r.ev, 'gameOver').length === 1 && g.phase === 'over');
  const s = JSON.stringify(g.getState().tinker); steps(g, 100); assert.strictEqual(JSON.stringify(g.getState().tinker), s);
  assert.deepStrictEqual([W.DIFF.easy.hearts, W.DIFF.normal.hearts, W.DIFF.hard.hearts], [6, 3, 3]);
});

test('update(): fixed steps with accumulator, alpha, prev positions; getState is JSON', () => {
  const w = clean(); park(w); shoot(w, pullTo(w, w.dock.x));
  w.update(H * 2.5); near(w.alpha, 0.5, 1e-6);
  assert.ok(w.tinker.px !== w.tinker.x);
  const a = clean('normal', 2), b = clean('normal', 2); shoot(a, pullTo(a, a.dock.x)); shoot(b, pullTo(b, b.dock.x));
  for (let i = 0; i < 120; i++) a.update(1 / 60);
  for (let i = 0; i < 240; i++) b.update(1 / 120);
  near(a.tinker.x, b.tinker.x, 1e-9); near(a.tinker.y, b.tinker.y, 1e-9);
  const m = magWorld(); const st = m.getState(); assert.strictEqual(JSON.stringify(JSON.parse(JSON.stringify(st))), JSON.stringify(st));
  for (const k of ['phase', 'tinker', 'dock', 'shells', 'cloudlets', 'score', 'hearts', 'stats', 'level', 'zone', 'loop', 'shellCount', 'magnetBubble', 'magnetOn', 'magnetShots']) assert.ok(k in st, k);
});

// ---------- magnet ----------
test('magnet schedule: first bubble on shot 2, then every DIFF.magnetEvery shots (missed bubbles, and after a magnet ends)', () => {
  let placeFail = 0, offered = 0;
  for (const d of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 6; seed++) {
    const every = W.DIFF[d].magnetEvery;
    // (a) a player who never touches the bubble
    let w = mk(d, seed * 3 + 1); w.hearts = 1e6; w.cloudlets.length = 0;
    const seen = [];
    for (let s = 1; s <= 2 + 3 * every; s++) {
      seen.push(!!w.magnetBubble);
      assert.strictEqual(w.getState().magnetBubble !== null, !!w.magnetBubble);
      w.magnetBubble = null; perfect(w); toNext(w);
      assert.strictEqual(w.stats.magnets, 0);
    }
    const want = seen.map((b, i) => (i + 1 - 2) % every === 0 && i >= 1);
    // a bubble may come late if it could not be placed, never early
    let lastAt = -1;
    seen.forEach((b, i) => { if (b) { assert.ok(lastAt < 0 ? i === 1 || i > 1 : i - lastAt >= every, d + ' early bubble at shot ' + (i + 1)); lastAt = i; } });
    for (let i = 0; i < seen.length; i++) { if (want[i]) offered++; if (want[i] && !seen[i]) placeFail++; }
    assert.strictEqual(seen[0], false, 'no bubble on shot 1');
    // (b) the perfect player picks it up: shots 2, 3, 4 magnetised, next bubble on shot 4 + every
    w = mk(d, seed * 3 + 2); w.hearts = 1e6; w.cloudlets.length = 0;
    const mag = [], bub = [];
    for (let s = 1; s <= 4 + every; s++) {
      bub.push(!!w.magnetBubble);
      const ev = []; perfect(w); ev.push(...w.drainEvents()); ev.push(...toNext(w));
      mag.push(of(ev, 'launch')[0].magnet || of(ev, 'magnet').length > 0);
    }
    if (bub[1]) {
      assert.deepStrictEqual(mag.slice(0, 4), [false, true, true, true], d + ' seed ' + seed + ' ' + mag);
      assert.ok(!mag[4], 'magnet over after 3 flings');
      for (let i = 2; i < 3 + every; i++) assert.ok(!bub[i], 'no bubble while magnetised or too soon: shot ' + (i + 1));
    }
  }
  console.log('      bubble placement misses: ' + placeFail + '/' + offered);
  assert.ok(placeFail / offered < 0.1, 'bubble placed on schedule ' + placeFail + '/' + offered);
});

test('magnet bubble: on the perfect arc at fraction 0.15–0.4, the perfect shot picks it up (predictShot magnet: true), magnet event', () => {
  let n = 0, picked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const lv = seed % 8, w = mk(['easy', 'normal', 'hard'][seed % 3], seed * 7, { level: lv });
    w.shotsSinceMagnet = 99; w._newShot(false); w.drainEvents();
    const b = w.magnetBubble; if (!b) continue; n++;
    const ctx = w._ctxCopy(null, true); ctx.cloudlets = []; ctx.magnetBubble = null; ctx.magnetOn = false; const path = [];
    w._simulate(ctx, w.solution.pull, w.solution.wait, null, path);
    let bi = 0, bd = 1e9; path.forEach((p, i) => { const d = Math.hypot(p.x - b.x, p.y - b.y); if (d < bd) { bd = d; bi = i; } });
    assert.ok(bd < 0.05, 'on the arc ' + bd); const fr = bi / (path.length - 1);
    assert.ok(fr >= 0.14 && fr <= 0.41, 'arc fraction ' + fr.toFixed(3));
    assert.ok(b.x >= C.BUBBLE_MIN_X && b.y >= C.SHELL_Y[0] && b.y <= C.SHELL_Y[1]);
    const ctx2 = w._ctxCopy(null, true); ctx2.cloudlets = [];
    const pr = w._simulate(ctx2, w.solution.pull, w.solution.wait);
    if (pr.magnet && pr.type === 'land') picked++;
  }
  assert.ok(n >= 35, 'bubbles ' + n); assert.strictEqual(picked, n, 'the perfect shot always picks it up');
  // live: event + state
  const w = mk('normal', 5); w.cloudlets.length = 0; w.shotsSinceMagnet = 99; w._newShot(false); w.drainEvents(); park(w);
  assert.ok(w.magnetBubble); const bid = w.magnetBubble.id;
  const pr = w.predictShot(w.solution.pull, 0); assert.strictEqual(pr.magnet, true);
  shoot(w, w.solution.pull); const lev = of(w.drainEvents(), 'launch')[0]; assert.strictEqual(lev.magnet, false);
  const r = runUntil(w, e => e.some(x => x.type === 'magnet'));
  const m = of(r.ev, 'magnet')[0]; assert.ok(m && m.shots === 3 && m.id === bid);
  assert.strictEqual(w.magnetOn, true); assert.strictEqual(w.magnetShots, 3); assert.strictEqual(w.magnetBubble, null); assert.strictEqual(w.stats.magnets, 1);
  // a missed bubble disappears when the shot ends
  const x = mk('normal', 6); x.cloudlets.length = 0; x.shotsSinceMagnet = 99; x._newShot(false); x.drainEvents(); assert.ok(x.magnetBubble);
  x.dock.x = x.dock.baseX = 40; shoot(x, { x: -1.8, y: 0 }); toNext(x); assert.strictEqual(x.magnetBubble, null); assert.strictEqual(x.magnetShots, 0);
});

test('magnet count-down: MAG_SHOTS flings including the pickup flight (land, splash or flop), launch {magnet}, magnetEnd', () => {
  const w = mk('normal', 7); w.hearts = 1e6; w.cloudlets.length = 0; w.shotsSinceMagnet = 99; w._newShot(false); w.drainEvents();
  perfect(w); let ev = w.drainEvents().concat(toNext(w));
  assert.ok(of(ev, 'magnet').length === 1); assert.strictEqual(w.magnetShots, 2); assert.strictEqual(w.magnetOn, true, 'next flight magnetised (aiming)');
  assert.ok(!of(ev, 'magnetEnd').length);
  // a splash still uses a fling
  w.dock.x = w.dock.baseX = 40; w.dock.amp = 0; shoot(w, { x: -1.8, y: 0 }); ev = w.drainEvents().concat(toNext(w));
  assert.strictEqual(of(ev, 'launch')[0].magnet, true); assert.strictEqual(w.magnetShots, 1);
  perfect(w); ev = w.drainEvents().concat(toNext(w));
  assert.strictEqual(of(ev, 'launch')[0].magnet, true); assert.strictEqual(w.magnetShots, 0); assert.strictEqual(w.magnetOn, false);
  assert.strictEqual(of(ev, 'magnetEnd').length, 1);
  const iEnd = ev.findIndex(e => e.type === 'magnetEnd'), iOut = ev.findIndex(e => e.type === 'land' || e.type === 'plop');
  assert.ok(iEnd > iOut, 'magnetEnd right after the outcome');
  perfect(w); ev = w.drainEvents(); assert.strictEqual(of(ev, 'launch')[0].magnet, false);
  // giveMagnet (debug): 3 flings while aiming, not while flying
  const g = clean('normal', 8); assert.ok(g.giveMagnet()); assert.strictEqual(g.magnetShots, 3); assert.strictEqual(g.magnetOn, true);
  assert.strictEqual(of(g.drainEvents(), 'magnet').length, 1);
  g.magnetShots = 0; g.magnetOn = false; park(g); shoot(g, pullTo(g, g.dock.x)); assert.strictEqual(g.giveMagnet(), false);
});

test('magnet pull: shells within magR curve in (sideways kick, not a straight line) over ≈ 0.15–0.8 s and get collected', () => {
  const durs = [], devs = [];
  for (const d of ['easy', 'normal', 'hard']) for (let k = 0; k < 6; k++) {
    const w = magWorld(d, 20 + k);
    const pull = pullTo(w, w.dock.x, 40 + 4 * k), path = [];
    const ctx = w._ctxCopy(null, true); w._simulate(ctx, pull, 0, null, path);
    const p = path[Math.floor(path.length * (0.35 + 0.05 * k))], vl = Math.hypot(p.vx, p.vy);
    const off = Math.min(w.magR - 0.15, 1.5 + 0.12 * k), side = k % 2 ? 1 : -1;
    const sx = p.x - p.vy / vl * off * side, sy = p.y + p.vx / vl * off * side;
    w.shells.push(shell(500, sx, sy));
    // a magnet-free flight would miss it
    w.magnetShots = 0; w.magnetOn = false; assert.strictEqual(w.predictShot(pull, 0).shells, 0, 'out of plain reach'); w.giveMagnet(); w.drainEvents();
    shoot(w, pull); w.drainEvents();
    let t = 0, t0 = -1, t1 = -1; const track = [];
    while (t < 6 && t1 < 0) {
      w.update(H); t += H;
      const s = w.shells.find(q => q.id === 500);
      for (const e of w.drainEvents()) {
        if (e.type === 'magnetPull' && e.id === 500) { t0 = t; assert.ok(Math.hypot(e.x - w.tinker.x, e.y - w.tinker.y) <= w.magR + 1e-9); }
        if (e.type === 'fly' && e.id === 500) { t1 = t; assert.strictEqual(e.pulled, true); }
      }
      if (s && s.pulled) track.push([s.x, s.y]);
    }
    assert.ok(t0 > 0 && t1 > t0, d + k + ' pulled and collected ' + t0 + ' ' + t1);
    durs.push(t1 - t0);
    // deviation of the shell path from its chord
    const A = track[0], B = track[track.length - 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    let dev = 0; for (const q of track) dev = Math.max(dev, Math.abs((B[0] - A[0]) * (A[1] - q[1]) - (A[0] - q[0]) * (B[1] - A[1])) / L);
    devs.push(dev);
    assert.strictEqual(w.stats.magnetShells, 1);
  }
  const mn = Math.min(...durs), mx = Math.max(...durs), md = durs.slice().sort((a, b) => a - b)[durs.length >> 1];
  console.log('      pull → collect: ' + mn.toFixed(2) + ' … ' + mx.toFixed(2) + ' s (median ' + md.toFixed(2) + '), curve bulge ' + Math.min(...devs).toFixed(2) + ' … ' + Math.max(...devs).toFixed(2) + ' u');
  assert.ok(mn >= 0.15 && mx <= 0.8, 'durations'); assert.ok(md >= 0.25 && md <= 0.6, 'median');
  assert.ok(Math.min(...devs) > 0.15, 'every pulled shell curves');
  // pulled shells stop bobbing and carry a velocity in getState
  const w = magWorld('normal', 3); const pull = pullTo(w, w.dock.x, 45);
  shoot(w, pull); w.shells.push(shell(600, w.tinker.x + 2.0, w.tinker.y + 0.6)); steps(w, 2);
  const s = w.getState().shells.find(q => q.id === 600); assert.ok(s.pulled && Math.hypot(s.vx, s.vy) > 1);
});

test('magnet: no pulled shell left hanging after the outcome (land, splash, flop) — they finish flying in and count', () => {
  let found = { land: 0, plop: 0 };
  for (const kind of ['land', 'plop']) for (let k = 0; k < 40 && found[kind] < 3; k++) {
    const w = magWorld('easy', 30 + k);
    const target = kind === 'land' ? w.dock.x - 0.4 : w.dock.x + w.dock.hw + 1.4;
    const pull = pullTo(w, target, 50);
    // a shell just inside magR when Tinker is about to touch down
    const land = w.predictShot(pull, 0), ang = -0.3 + 0.12 * k;
    const sx = land.x + Math.cos(ang) * (w.magR - 0.05) * (k % 2 ? 1 : -1), sy = C.DOCK_TOP + C.FOOT + Math.abs(Math.sin(ang)) * (w.magR - 0.05) + 0.3;
    if (sy > C.SHELL_Y[1]) continue;
    w.shells.push(shell(700, sx, sy));
    shoot(w, pull);
    const r = runUntil(w, e => e.some(x => x.type === kind || x.type === 'plop' || x.type === 'land' || x.type === 'flop'), 8);
    if (!r.ev.some(e => e.type === kind)) continue;
    const s = w.shells.find(q => q.id === 700);
    if (!s || !s.pulled) continue;                                   // want: still in the air, pulled, at the outcome
    found[kind]++;
    const after = toNext(w);
    const fl = of(after, 'fly').find(e => e.id === 700);
    assert.ok(fl && fl.pulled, 'collected after the ' + kind);
    const iNew = after.findIndex(e => e.type === 'newShot'), iFly = after.findIndex(e => e.type === 'fly' && e.id === 700);
    assert.ok(iFly >= 0 && iFly < iNew, 'before the next shot');
    assert.ok(!w.shells.some(q => q.pulled), 'nothing pulled hanging');
    assert.strictEqual(w.stats.magnetShells, 1);
  }
  assert.ok(found.land >= 1 && found.plop >= 1, 'cases found ' + JSON.stringify(found));
  // and over whole bot games: never a pulled shell in aim phase; every magnetPull ends in a fly
  for (const d of ['easy', 'hard']) {
    const { w, ev } = playBot(d, 9, 0.85, 240, { keep: true, immortal: true });
    const pulled = new Set(of(ev, 'magnetPull').map(e => e.id)), got = new Set(of(ev, 'fly').filter(e => e.pulled).map(e => e.id));
    let left = 0; for (const id of pulled) if (!got.has(id) && !w.shells.some(q => q.id === id)) left++;
    assert.strictEqual(left, 0, 'every pulled shell is collected');
    assert.ok(pulled.size > 20, d + ' pulls ' + pulled.size);
  }
  const w = magWorld('normal', 5); park(w); shoot(w, pullTo(w, w.dock.x)); w.shells.push(shell(800, w.tinker.x + 1.6, w.tinker.y));
  for (let i = 0; i < 2000; i++) { w.update(H); if (w.phase === 'aim') assert.ok(!w.shells.some(q => q.pulled), 'aim phase with a pulled shell'); }
});

test('magnet flights get 2–3 extra off-arc shells (1.3–2.3 u from the arc, within magR) that only the magnet takes', () => {
  let n = 0, extra = 0, plainTakes = 0, magTakes = 0, tot = 0;
  for (let seed = 1; seed <= 30; seed++) for (const d of ['easy', 'normal', 'hard']) {
    const w = mk(d, seed * 5, { level: seed % 4 }); w.cloudlets.length = 0;
    const base = mk(d, seed * 5, { level: seed % 4 }).shells.length;
    w.giveMagnet(); w._makeShells(false);
    const ex = w.shells.filter(s => s.magnetBonus);
    n++; extra += ex.length;
    assert.ok(ex.length <= 3);
    const ctx = w._ctxCopy(null, true); ctx.cloudlets = []; ctx.magnetOn = false; const path = [];
    const plain = w._simulate(ctx, w.solution.pull, w.solution.wait, null, path);
    for (const s of ex) {
      let dm = 1e9; for (const p of path) dm = Math.min(dm, Math.hypot(p.x - s.x, p.y - s.y0));
      assert.ok(dm >= C.MAG_EXTRA_D[0] - 0.1 && dm <= Math.min(C.MAG_EXTRA_D[1], w.magR) + 0.1, 'distance ' + dm.toFixed(2));
      if (plain.ids.includes(s.id)) plainTakes++;
    }
    const ctx2 = w._ctxCopy(null, true); ctx2.cloudlets = [];
    const mg = w._simulate(ctx2, w.solution.pull, w.solution.wait);
    for (const s of ex) if (mg.ids.includes(s.id)) magTakes++;
    tot += mg.shells; void base;
  }
  console.log('      magnet extras: ' + (extra / n).toFixed(2) + ' per magnet flight, magnetised perfect shot takes ' + magTakes + '/' + extra + ', shells/flight ' + (tot / n).toFixed(2));
  assert.ok(extra / n >= 1.7, 'extras per flight ' + extra / n);
  assert.strictEqual(plainTakes, 0, 'a plain shot never takes them'); assert.strictEqual(magTakes, extra);
});

// ---------- bot ----------
const BOT = {};
test('bot: skill 1 lands ≥ 95 % on every difficulty; skill 0.85 ≈ 85 %; picks up most magnet bubbles; survives', () => {
  const rate = (skill, diff) => { let l = 0, s = 0, mg = 0; for (let seed = 1; seed <= 4; seed++) {
    const { w } = playBot(diff, seed, skill, 200, { immortal: true }); l += w.stats.landings; s += w.stats.shots; mg += w.stats.magnets; } return { r: l / s, mg }; };
  const line = [];
  for (const diff of ['easy', 'normal', 'hard']) {
    const a = rate(1, diff), b = rate(0.85, diff); BOT[diff] = { r1: a.r, r85: b.r };
    line.push(diff + ' ' + (100 * a.r).toFixed(1) + ' / ' + (100 * b.r).toFixed(1) + ' % (magnets ' + a.mg + ' / ' + b.mg + ')');
    assert.ok(a.r >= 0.95, diff + ' skill 1: ' + a.r);
    assert.ok(b.r >= 0.72 && b.r <= (diff === 'easy' ? 0.995 : 0.97), diff + ' skill 0.85: ' + b.r);
  }
  console.log('      bot land rate (skill 1 / 0.85): ' + line.join(', '));
  // bubble pickup rate of a skill-1 bot
  let offered = 0, taken = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const w = mk('normal', seed); w.hearts = 1e6; const bot = new PGF.Bot(w, { skill: 1, seed });
    let had = false;
    for (let i = 0; i < 60 * 200; i++) {
      if (w.phase === 'aim' && !had && w.magnetBubble) { had = true; offered++; }
      bot.step(1 / 60); w.update(1 / 60);
      for (const e of w.drainEvents()) { if (e.type === 'magnet') taken++; if (e.type === 'newShot' && !e.retry) had = false; }
    }
  }
  console.log('      skill-1 bot picks up ' + taken + '/' + offered + ' bubbles');
  assert.ok(taken / offered >= 0.8, 'bubble pickup');
  const { w, t } = playBot('normal', 21, 1, 240);
  assert.ok(w.phase !== 'over' && t >= 239 && w.level >= 4, 'survived, level ' + w.level);
});

test('bot: thinks, animates the pull over ~0.5 s, then releases', () => {
  const w = mk('normal', 15), bot = new PGF.Bot(w, { skill: 1, seed: 1 }); const dt = 1 / 60;
  let t = 0, firstPull = -1, launch = -1;
  while (t < 3 && launch < 0) {
    bot.step(dt); w.update(dt); t += dt;
    for (const e of w.drainEvents()) { if (e.type === 'pull') firstPull = t; if (e.type === 'launch') launch = t; }
  }
  assert.ok(firstPull >= PGF.Bot.THINK[0] && firstPull <= PGF.Bot.THINK[1] + 0.05, 'think ' + firstPull);
  near(launch - firstPull, PGF.Bot.AIM_T, 0.05, 'aim time');
});

test('floor 1 is easy for a 4–6-year-old: kid model lands ≥ 90 % of Potting Shed shots on Easy from attempt 3', () => {
  let L = 0, N = 0; const by = [[0, 0], [0, 0], [0, 0]];
  for (let s = 1; s <= 150; s++) {
    for (const x of playKid(s, 'easy', 0, 40).res) {
      if (x.level !== 0) continue;
      const i = Math.min(2, x.shot); by[i][0] += x.land; by[i][1]++;
      if (x.shot >= 2) { L += x.land; N++; }
    }
  }
  const r = L / N;
  let bl = 0, bn = 0;
  for (let s = 1; s <= 30; s++) { const { res } = playBot('easy', s, 0.5, 60, { immortal: true, untilLevel: 1 }); res.slice(2).forEach(x => { bl += x.land; bn++; }); }
  console.log('      kid in the Potting Shed (easy): shot 1 ' + (100 * by[0][0] / by[0][1]).toFixed(0) + ' %, shot 2 ' + (100 * by[1][0] / by[1][1]).toFixed(0) +
    ' %, shot 3+ ' + (100 * r).toFixed(1) + ' %; bot 0.5 shot 3+ ' + (100 * bl / bn).toFixed(1) + ' %');
  assert.ok(r >= 0.9, 'kid rate ' + r);
  assert.ok(bl / bn > 0.6, 'bot 0.5 rate ' + bl / bn);
});

// ---------- weather ----------
const SPR = ['p_drop', 'p_streak', 'p_ripple', 'p_splash', 'p_petal', 'p_leaf', 'p_mote', 'p_mist', 'p_sparkle', 'p_star', 'p_puff', 'p_spark', 'p_glow', 'p_shell'];
function amb(z, sec, seed) {
  const wx = new PGF.Weather({ width: 960, height: 540, seed: seed || 4 }); wx.setLevel(z, { instant: true });
  const seen = {}; for (let i = 0; i < 60 * (sec || 10); i++) { wx.update(1 / 60); for (const p of wx.particles) seen[p.kind] = (seen[p.kind] || 0) + 1; }
  return { wx, seen };
}
function bare(seed) { const wx = new PGF.Weather({ width: 960, height: 540, seed: seed || 2 }); wx.particles.length = 0; wx._topUp = () => {}; return wx; }

test('weather: bounded ≤ 180, deterministic, only the 14 particle sprites, layers, alpha range, unknown kinds ignored', () => {
  const run = seed => {
    const wx = new PGF.Weather({ width: 1024, height: 768, seed });
    let max = 0;
    for (let i = 0; i < 60 * 60; i++) {
      if (i % 600 === 0) wx.setLevel((i / 600) % 4);
      if (i % 5 === 0) wx.burst(['plop', 'fly', 'land', 'bump', 'puff', 'magnet', 'zip'][i % 7], 500, 300, 14, { width: 120, vx: 3, vy: -2 });
      wx.update(1 / 60); max = Math.max(max, wx.particles.length);
      for (const p of wx.particles) {
        assert.ok(SPR.includes(p.sprite), 'sprite ' + p.sprite + ' ' + p.kind);
        assert.ok(['sky', 'back', 'front'].includes(p.layer));
        assert.ok(isFinite(p.x) && isFinite(p.y) && isFinite(p.size) && p.size > 0 && p.alpha >= -1e-9 && p.alpha <= 1 + 1e-9, p.kind + ' ' + p.alpha);
      }
    }
    return { max, sig: JSON.stringify(wx.particles.map(p => [p.sprite, p.x.toFixed(3), p.y.toFixed(3)])) };
  };
  const a = run(3), b = run(3);
  assert.ok(a.max <= 180, 'cap ' + a.max); assert.strictEqual(a.sig, b.sig);
  const wx = bare(); wx.burst('grow', 1, 1, 5); wx.burst('nope', 1, 1, 5); assert.strictEqual(wx.particles.length, 0, 'unknown kinds ignored');
});

test('weather: four floor ambients (shed motes + drips, fern mist layers + creeping drops, pond rain + ripples + petals, roof slanted rain + leaves + ripples)', () => {
  const s0 = amb(0, 12).seen, s1 = amb(1, 10).seen, s2 = amb(2, 10).seen, s3 = amb(3, 10).seen;
  assert.ok(s0.mote && s0.drip && !s0.rainBack && !s0.mistMid, 'shed ' + Object.keys(s0));
  assert.ok(s1.mistFar && s1.mistMid && s1.mistNear && s1.creep && !s1.rainBack, 'fern ' + Object.keys(s1));
  assert.ok(s2.rainBack && s2.rainFront && s2.ripple && s2.petal && !s2.leaf, 'pond ' + Object.keys(s2));
  assert.ok(s3.rainBack && s3.rainFront && s3.ripple && s3.leaf && !s3.petal, 'roof ' + Object.keys(s3));
  for (const s of [s0, s1, s2, s3]) assert.ok(!s.shell, 'no ambient shell twinkles (visual QA: they looked like collectibles)');
  // crossfade: old floor's particles die out after a setLevel (not instant)
  const { wx } = amb(2, 2); wx.setLevel(0); for (let i = 0; i < 90; i++) wx.update(1 / 60);
  assert.ok(!wx.particles.some(p => p.kind === 'rainBack'), 'rain faded out in the shed');
});

test('weather physics: rain falls fast + slant (roof > pond), front rain faint ≤ 0.35; ripples expand & fade on the ground; petals/leaves tumble; motes slow; drips accelerate', () => {
  const rain = z => { const { wx } = amb(z, 2); return wx.particles.filter(p => p.kind === 'rainBack' || p.kind === 'rainFront'); };
  const pr = rain(2), rr = rain(3);
  const vy = a => a.reduce((s, p) => s + p.vy, 0) / a.length, sl = a => a.reduce((s, p) => s + p.vx / p.vy, 0) / a.length;
  assert.ok(vy(pr) > 350 && vy(rr) > vy(pr), 'rain speed ' + vy(pr).toFixed(0) + ' / ' + vy(rr).toFixed(0) + ' px/s');
  assert.ok(sl(rr) > 2 * sl(pr) && sl(pr) > 0, 'slant ' + sl(pr).toFixed(2) + ' / ' + sl(rr).toFixed(2));
  for (const z of [2, 3]) { const { wx } = amb(z, 6, 9); for (let i = 0; i < 600; i++) { wx.update(1 / 60); for (const p of wx.particles) if (p.layer === 'front' && (p.kind === 'rainFront')) assert.ok(p.alpha <= 0.35 + 1e-9, 'front rain alpha ' + p.alpha); } }
  // streaks move in a straight line at constant velocity (terminal speed) and point along their travel
  const { wx: w2 } = amb(2, 1); const st = w2.particles.find(p => p.kind === 'rainBack' && p.y < 100);
  const x0 = st.x, y0 = st.y; w2.update(1 / 60); if (w2.particles.includes(st)) { near((st.y - y0) * 60, st.vy, 1e-6); near((st.x - x0) * 60, st.vx, 1e-6); near(st.rot, -Math.atan2(st.vx, st.vy), 1e-9); }
  // ripples: on/below the ground line, grow, fade
  const { wx: w3 } = amb(3, 1); const gr = w3._ground();
  const rp = w3.particles.filter(p => p.kind === 'ripple'); assert.ok(rp.length >= 4);
  for (const p of rp) assert.ok(p.y >= gr, 'ripple on the ground ' + p.y + ' ' + gr);
  const one = rp.find(p => p.wait <= 0 && p.age < 0.2 * p.life && !p.dying) || rp[0];
  w3.update(1 / 60); const sA = one.size, aA = one.alpha; for (let i = 0; i < 24; i++) w3.update(1 / 60);
  const grew = one.wait > 0 || one.size > sA + 5, faded = one.wait > 0 || one.alpha < aA - 0.08;
  assert.ok(grew && faded, 'ripple grows + fades');
  // petals (pond) and leaves (roof): fall slowly with sway + spin; leaves blow sideways
  const { wx: w4 } = amb(2, 1); const pt = w4.particles.filter(p => p.kind === 'petal');
  assert.ok(pt.every(p => p.vy > 0 && p.vy < 60 && p.spin !== 0 && p.swing > 0));
  const { wx: w5 } = amb(3, 1); const lf = w5.particles.filter(p => p.kind === 'leaf');
  assert.ok(lf.length && lf.every(p => p.vx > 40 && p.vy < 40));
  // motes drift slowly inside the beam
  const { wx: w6 } = amb(0, 8); const mo = w6.particles.filter(p => p.kind === 'mote');
  assert.ok(mo.length >= 15 && mo.every(p => Math.hypot(p.vx, p.vy) < 30 && p.x > 0.4 * 960 && p.x < 0.95 * 960), 'motes slow, in the beam');
  // drips: hang, then fall with gravity (speed grows ≈ 9 u/s²)
  const w7 = bare(3); const d = w7._spawn('drip', false); d.hang = 0; const v = []; for (let i = 0; i < 20; i++) { w7.update(1 / 60); v.push(d.vy); }
  near((v[19] - v[9]) / (10 / 60), 9 * 540 / 9, 1, 'drip accelerates at g');
});

test('weather bursts: plop splash (drops on gravity arcs never under the ground, ripples), fly, land petals, bump, umbrella puff, magnet ring, zip', () => {
  const G = 9 * 540 / 9;
  // plop
  let wx = bare(); wx.burst('plop', 480, 400, 10);
  assert.strictEqual(wx.particles.filter(p => p.sprite === 'p_drop').length, 10);
  assert.ok(wx.particles.some(p => p.sprite === 'p_splash') && wx.particles.filter(p => p.sprite === 'p_ripple').length === 2);
  const dr = wx.particles.filter(p => p.sprite === 'p_drop'); assert.ok(dr.every(p => p.vy < 0 && p.g === G), 'thrown up, real g');
  for (let i = 0; i < 120; i++) { wx.update(1 / 60); assert.ok(wx.particles.filter(p => p.sprite === 'p_drop').every(p => p.y <= 404), 'never under the ground'); }
  assert.strictEqual(wx.particles.length, 0, 'plop ends');
  // fly
  wx = bare(); wx.burst('fly', 300, 300, 7); assert.strictEqual(wx.particles.filter(p => p.sprite === 'p_sparkle').length, 7); assert.ok(wx.particles.some(p => p.sprite === 'p_glow'));
  // land: petals pop up then fall back
  wx = bare(); wx.burst('land', 480, 300, 12, { width: 160, fall: 30 });
  const pe = wx.particles.filter(p => p.sprite === 'p_petal'); assert.strictEqual(pe.length, 12); assert.ok(pe.every(p => p.vy < 0));
  let t = 0; while (wx.particles.length && t < 5) { wx.update(1 / 60); t += 1 / 60; } assert.ok(t > 0.5 && t < 2.5, 'petal hang ' + t);
  // bump
  wx = bare(); wx.burst('bump', 300, 300, 6); assert.strictEqual(wx.particles.filter(p => p.sprite === 'p_star').length, 6); assert.ok(wx.particles.some(p => p.sprite === 'p_drop'));
  // puff: drops flicked OUT from the umbrella above Tinker, falling under g
  wx = bare(); wx.burst('puff', 480, 300, 6, { vx: 10, vy: -4 });
  const pd = wx.particles.filter(p => p.sprite === 'p_drop'); assert.strictEqual(pd.length, 6); assert.ok(wx.particles.some(p => p.sprite === 'p_puff'));
  assert.ok(pd.every(p => p.y < 300), 'from the umbrella above'); assert.ok(pd.some(p => p.vx < -20) && pd.some(p => p.vx > 0), 'spray both sides');
  for (let i = 0; i < 120; i++) wx.update(1 / 60); assert.strictEqual(wx.particles.length, 0, 'bursts end');
  // magnet ring: evenly spread electric sparks + glow
  wx = bare(); wx.burst('magnet', 400, 300, 10);
  const sp = wx.particles.filter(p => p.sprite === 'p_spark'); assert.strictEqual(sp.length, 10); assert.ok(wx.particles.some(p => p.sprite === 'p_glow'));
  const ang = sp.map(p => Math.atan2(p.vy, p.vx)).sort((a, b) => a - b); for (let i = 1; i < ang.length; i++) assert.ok(ang[i] - ang[i - 1] < 1.0, 'a ring');
  // zip: a few small quick sparks
  wx = bare(); wx.burst('zip', 400, 300); const z = wx.particles.filter(p => p.sprite === 'p_spark'); assert.strictEqual(z.length, 3); assert.ok(z.every(p => p.life < 0.4));
  // bursts respect the cap
  wx = bare(); for (let i = 0; i < 40; i++) wx.burst('plop', 400, 300, 20); assert.ok(wx.particles.length <= 180);
});

test('10 simulated minutes (bot + world + weather + preview) in ~2 s', () => {
  const t0 = Date.now();
  const w = mk('normal', 16); w.hearts = w.maxHearts = 1e6;
  const bot = new PGF.Bot(w, { skill: 0.85, seed: 1 }), wx = new PGF.Weather({ width: 960, height: 540, seed: 1 });
  let maxP = 0;
  for (let i = 0; i < 600 * 60; i++) {
    bot.step(1 / 60); w.update(1 / 60); wx.update(1 / 60); maxP = Math.max(maxP, wx.particles.length);
    for (const e of w.drainEvents()) {
      if (e.type === 'fly') wx.burst('fly', 400, 200, 6); else if (e.type === 'land') wx.burst('land', 500, 300, 12, { width: 100 });
      else if (e.type === 'puff') wx.burst('puff', 300, 300, 5, { vx: w.tinker.vx, vy: -w.tinker.vy });
      else if (e.type === 'magnet') wx.burst('magnet', 300, 300, 10); else if (e.type === 'magnetPull') wx.burst('zip', 300, 300, 3);
      else if (e.type === 'plop') wx.burst('plop', 300, 420, 10);
      else if (e.type === 'levelUp') wx.setLevel(e.zone);
    }
    if (i % 2 === 0 && w.phase === 'aim' && w.pull) w.preview();
  }
  const ms = Date.now() - t0;
  console.log('      10 min simulated in ' + ms + ' ms; level ' + w.level + ', landings ' + w.stats.landings + '/' + w.stats.shots + ', magnets ' + w.stats.magnets + ', magnet shells ' + w.stats.magnetShells + ', max particles ' + maxP);
  assert.ok(ms < 4000, ms + ' ms'); assert.ok(w.level >= 8); assert.ok(maxP <= 180);
});

// ---------- long report (--stats) ----------
function report() {
  console.log('\n--- stats ---');
  for (const skill of [1, 0.85, 0.6, 0.5]) for (const diff of ['easy', 'normal', 'hard']) {
    let l = 0, s = 0, lv = [], shells = 0, bumps = 0, pf = 0, mg = 0; const z = [[0, 0], [0, 0], [0, 0], [0, 0]];
    for (let seed = 1; seed <= 6; seed++) {
      const r = playBot(diff, seed, skill, 300, { immortal: true });
      l += r.w.stats.landings; s += r.w.stats.shots; lv.push(...r.lv); shells += r.w.stats.shells; bumps += r.w.stats.bumps; pf += r.w.stats.puffs; mg += r.w.stats.magnets;
      for (const x of r.res) { z[x.level % 4][1]++; z[x.level % 4][0] += x.land; }
    }
    console.log(`bot ${skill} ${diff}: land ${(100 * l / s).toFixed(1)} % (${z.map(a => (100 * a[0] / Math.max(1, a[1])).toFixed(0)).join('/')}), shells/shot ${(shells / s).toFixed(2)}, bumps/shot ${(bumps / s).toFixed(2)}, umbrellas/shot ${(pf / s).toFixed(2)}, magnets/5 min ${(mg / 6).toFixed(1)}, s/floor ${(lv.reduce((a, b) => a + b, 0) / lv.length).toFixed(1)}`);
  }
  for (const diff of ['easy', 'normal', 'hard']) {
    const per = [[], [], [], []], land = [[0, 0], [0, 0], [0, 0], [0, 0]];
    for (let s = 1; s <= 40; s++) { const { lv, res } = playKid(s, diff, 0, 600); for (const x of lv) per[x.level % 4].push(x.t); for (const x of res) { land[x.level % 4][0] += x.land; land[x.level % 4][1]++; } }
    console.log('kid ' + diff + ': ' + per.map((a, i) => W.LEVELS[i].key + ' ' + (a.reduce((p, q) => p + q, 0) / a.length).toFixed(0) + ' s (land ' + (100 * land[i][0] / land[i][1]).toFixed(0) + ' %)').join(' | '));
  }
}

// ---------- run ----------
const only = process.argv.slice(2).filter(a => !a.startsWith('--'));
let fail = 0, ran = 0; const T0 = Date.now();
for (const t of tests) {
  if (only.length && !only.some(o => t.name.indexOf(o) >= 0)) continue;
  ran++;
  const t1 = Date.now();
  try { t.fn(); console.log('PASS  ' + t.name + '  (' + (Date.now() - t1) + ' ms)'); }
  catch (e) { fail++; console.log('FAIL  ' + t.name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n      ') : e)); }
}
console.log('\n' + (ran - fail) + '/' + ran + ' passed in ' + (Date.now() - T0) + ' ms');
if (process.argv.includes('--stats')) report();
process.exit(fail ? 1 : 0);
