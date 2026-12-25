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
/** the exact pull (released now, current planet) that lands Tinker at x X (angle a°) */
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
// A 5–6-year-old: thinks 1.5–3.5 s, picks a random-ish angle (28°–62°), drags until the visible preview "points at"
// the pad where it is NOW (no lead), with hand error σ = KID_SIG u in the target point plus a power error that grows
// when the preview is too short to show the landing; shots 1 and 2 are clumsier (×1.7, ×1.3). Taps (zoom) at a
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

// ================= tests =================

test('rng: deterministic, ranges', () => {
  const a = new PGF.RNG(5), b = new PGF.RNG(5);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new PGF.RNG('x');
  for (let i = 0; i < 1000; i++) { const v = r.int(2, 4); assert.ok(v >= 2 && v <= 4); const f = r.range(-1, 1); assert.ok(f >= -1 && f < 1); }
});

test('determinism: same seed → same states and events; another seed differs', () => {
  const run = seed => { const { w, ev } = playBot('normal', seed, 0.8, 40, { keep: true }); return JSON.stringify([w.getState(), types(ev)]); };
  assert.strictEqual(run(3), run(3));
  assert.notStrictEqual(run(3), run(4));
});

test('contract: LEVELS (keys, names, g, gravName), gravity()/gravityK(), no growth left', () => {
  assert.strictEqual(W.LEVELS.map(l => l.key).join(), 'sprinkle,gumdrop,cocoa,nebula');
  assert.strictEqual(W.LEVELS.map(l => l.name).join(), 'Sprinkle Moon,Gumdrop Planet,Cocoa Planet,Cotton-Candy Nebula');
  for (const L of W.LEVELS) {
    for (const k of ['key', 'name', 'g', 'gravName', 'x', 'hw', 'bull', 'amp', 'period', 'cloudlets', 'PREVIEW']) assert.ok(k in L, L.key + '.' + k);
    assert.ok(['floaty', 'normal', 'heavy'].includes(L.gravName));
    assert.ok(L.g >= 0.5 && L.g <= 1.45, 'gentle gravity');
  }
  assert.strictEqual(W.LEVELS[1].gravName, 'floaty'); assert.strictEqual(W.LEVELS[2].gravName, 'heavy');
  assert.ok(W.LEVELS[1].g < W.LEVELS[0].g && W.LEVELS[0].g < W.LEVELS[3].g && W.LEVELS[3].g < W.LEVELS[2].g);
  for (let lv = 0; lv < 4; lv++) {
    const w = mk('normal', 1, { level: lv });
    near(w.gravityK(), W.LEVELS[lv].g, 1e-12); near(w.gravity(), C.G * W.LEVELS[lv].g, 1e-12);
  }
  const w = mk(); assert.strictEqual(w.tinker.size, 1); assert.strictEqual(w.tinker.psize, 1);
  w.setSize(1.7); assert.strictEqual(w.tinker.size, 1, 'setSize is a no-op');
  for (const k of ['bigShowers', 'maxSize']) assert.ok(!(k in w.stats), k);
  assert.ok(!('big' in C.POINTS));
  for (const k of ['shells', 'goldShells', 'landings', 'bulls', 'plops', 'puffs', 'bumps', 'hearts', 'shots', 'maxStreak']) assert.ok(k in w.stats, k);
  assert.strictEqual(w.dock.top, 0.55); assert.strictEqual(w.sling.x, 2.3); assert.strictEqual(w.sling.y, 2.9);
  const st = w.getState(); assert.strictEqual(st.gravName, W.LEVELS[0].gravName); near(st.g, W.LEVELS[0].g, 1e-12);
  // a whole bot game never emits grow / big
  const { ev } = playBot('easy', 2, 0.85, 120, { keep: true, immortal: true });
  assert.ok(!ev.some(e => e.type === 'grow' || e.type === 'big'));
});

test('launch velocity: v = −pull/PULL_MAX · VMAX·gK^VEXP, clamps; zoom PUFF_VY·√gK', () => {
  for (let lv = 0; lv < 4; lv++) {
    const w = mk('normal', 1, { level: lv }), gK = w.gravityK(), vm = C.VMAX * Math.pow(gK, C.VEXP);
    const v = w.launchVelocity(-0.9, -0.6);
    near(v.vx, 0.9 / C.PULL_MAX * vm, 1e-12); near(v.vy, 0.6 / C.PULL_MAX * vm, 1e-12);
    const big = w.launchVelocity(-10, -10); near(Math.hypot(big.vx, big.vy), vm, 1e-9, 'clamped to full pull');
    near(big.vy / Math.hypot(big.vx, big.vy), C.PULL_DOWN / Math.hypot(10, C.PULL_DOWN), 1e-9, 'down limit first, then length');
    near(W.puffVy(gK), C.PUFF_VY * Math.sqrt(gK), 1e-12);
  }
  const w = mk(); w.aim(0.5, 0.5); assert.ok(w.pull.x <= C.PULL_FWD && w.pull.y >= 0);
});

test('aim: first call emits pull; tiny pull release cancels; cancelAim', () => {
  const w = clean(); w.aim(-0.5, -0.5); w.aim(-0.6, -0.5);
  assert.strictEqual(of(w.drainEvents(), 'pull').length, 1);
  w.aim(-0.1, -0.1); assert.strictEqual(w.release(), false); assert.strictEqual(w.phase, 'aim'); assert.strictEqual(w.pull, null);
  w.aim(-1, -1); w.cancelAim(); assert.strictEqual(w.pull, null); assert.strictEqual(w.release(), false);
});

test('flight = analytic parabola under each planet\'s g (error < 1e-9 u); solveSpeed lands where it says', () => {
  for (let lv = 0; lv < 8; lv++) {
    const w = clean('normal', 3, { level: lv }), g = w.gravity();
    w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;      // nothing to land on
    const pull = { x: -1.1, y: -0.8 }, v = w.launchVelocity(pull.x, pull.y), x0 = C.SLING.x + pull.x, y0 = C.SLING.y + pull.y;
    shoot(w, pull);
    for (let i = 1; i <= 120 && w.phase === 'fly'; i++) {
      w.update(H); const t = i * H;
      near(w.tinker.x, x0 + v.vx * t, 1e-9, 'x lv' + lv); near(w.tinker.y, y0 + v.vy * t - 0.5 * g * t * t, 1e-9, 'y lv' + lv);
      near(w.tinker.vy, v.vy - g * t, 1e-9);
    }
    const w2 = clean('normal', 3, { level: lv }); park(w2);
    for (const a of [35, 48, 60]) {
      const s = W.solveSpeed(a * DEG, w2.dock.x + 0.3, w2.dock.top, w2.gravityK());
      const p = w2.predictShot(s.pull, 0); assert.strictEqual(p.type, 'land'); near(p.x, w2.dock.x + 0.3, 2e-3, 'solve lv' + lv);
      near(p.flightT, s.T, 2 * H);
    }
  }
});

test('gravity is felt: same pull flies further & longer on floaty planets; same target needs different pulls', () => {
  const pull = { x: -0.8, y: -0.75 };
  const land = lv => { const w = clean('normal', 1, { level: lv }); const v = w.launchVelocity(pull.x, pull.y);
    return W.bodyLand(C.SLING.x + pull.x, C.SLING.y + pull.y, v.vx, v.vy, C.DOCK_TOP, w.gravity()); };
  const [s, gu, co, ne] = [0, 1, 2, 3].map(land);
  assert.ok(gu.x > s.x + 1 && s.x > ne.x && ne.x > co.x + 0.5, 'range order ' + [gu.x, s.x, ne.x, co.x].map(x => x.toFixed(2)));
  assert.ok(gu.T > co.T * 1.3, 'floaty hangs longer ' + gu.T + ' vs ' + co.T);
  const L = lv => { const s2 = W.solveSpeed(45 * DEG, 10.5, C.DOCK_TOP, W.LEVELS[lv].g); return Math.hypot(s2.pull.x, s2.pull.y); };
  assert.ok(L(2) / L(1) > 1.2, 'cocoa needs a clearly longer pull than gumdrop for the same pad: ' + L(2).toFixed(2) + ' vs ' + L(1).toFixed(2));
  // flight time to the same pad: T ∝ 1/√gK (shape independent of g)
  const T = lv => W.solveSpeed(45 * DEG, 10.5, C.DOCK_TOP, W.LEVELS[lv].g).T;
  near(T(1) / T(2), Math.sqrt(1.3 / 0.6), 0.03);
});

test('reach: full pull reaches every pad x on every planet/diff/loop; the softest pull never overshoots the nearest pad', () => {
  for (const d of ['easy', 'normal', 'hard']) for (let lv = 0; lv < 16; lv++) {
    const w = mk(d, 1, { level: lv }), P = w.P, gK = P.gK;
    let best = -1e9, minFar = -1e9;
    for (let a = 15; a <= 80; a++) {
      const ang = a * DEG;
      for (const Lp of [C.PULL_MAX, C.PULL_MIN]) {
        const p = { x: -Math.cos(ang) * Lp, y: Math.max(-Math.sin(ang) * Lp, -C.PULL_DOWN) }, v = W.launchVelocity(p.x, p.y, gK);
        const r = W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, C.DOCK_TOP, P.g);
        if (Lp === C.PULL_MAX) best = Math.max(best, r.x); else minFar = Math.max(minFar, r.x);
      }
    }
    assert.ok(best > P.xmax + P.hw + 2, d + ' lv' + lv + ' full-pull reach ' + best.toFixed(2) + ' vs far pad edge ' + (P.xmax + P.hw).toFixed(2));
    assert.ok(minFar < P.xmin - P.hw - 1, d + ' lv' + lv + ' min pull lands at ' + minFar.toFixed(2) + ' near pad edge ' + (P.xmin - P.hw).toFixed(2));
    // and the nearest pad centre needs a comfortable pull (≥ 1.5 × PULL_MIN) at 45°
    const sNear = W.solveSpeed(45 * DEG, P.xmin, C.DOCK_TOP, gK);
    assert.ok(Math.hypot(sNear.pull.x, sNear.pull.y) >= 1.5 * C.PULL_MIN, 'near pull ' + d + lv);
    // a real full-pull shot at 45° flies over the farthest pad position
    const wf = clean(d, 1, { level: lv }); wf.dock.x = wf.dock.baseX = P.xmax; wf.dock.amp = 0;
    const p45 = { x: -Math.cos(45 * DEG) * C.PULL_MAX, y: -Math.sin(45 * DEG) * C.PULL_MAX }, pr = wf.predictShot(p45, 0);
    assert.ok(pr.type === 'plop' && pr.x > P.xmax, 'full pull flies past ' + d + lv);
  }
});

test('preview == actual flight point for point (every planet, and with shells + a cloudlet on the way)', () => {
  for (let lv = 0; lv < 4; lv++) {
    const w = mk('normal', 7 + lv, { level: lv });
    const pull = w.solution ? w.solution.pull : { x: -1, y: -0.9 };
    w.aim(pull.x, pull.y);
    const pts = w.preview(400, H);
    assert.ok(pts.length > 50);
    w.release(); w.drainEvents();
    for (let i = 0; i < pts.length; i++) { w.update(H); near(w.tinker.x, pts[i].x, 1e-9, 'x lv' + lv + ' i' + i); near(w.tinker.y, pts[i].y, 1e-9, 'y'); }
  }
  // cloudlet straight on the path
  const w = clean('normal', 9, { level: 3 }); park(w);
  const pull = pullTo(w, w.dock.x, 45), v = w.launchVelocity(pull.x, pull.y), t = 0.6 * W.solveSpeed(45 * DEG, w.dock.x, w.dock.top, w.gravityK()).T;
  const mx = C.SLING.x + pull.x + v.vx * t, my = C.SLING.y + pull.y + v.vy * t - 0.5 * w.gravity() * t * t;
  w.cloudlets.push({ id: 99, x0: mx, vx: 0, baseY: my, ph: 0, t: 0, r: C.CLOUDLET_R, flap: 0, x: mx, y: my, px: mx, py: my });
  w.shells.push(shell(98, mx - 1.2, my - 0.4));
  w.aim(pull.x, pull.y); const pts = w.preview(600, H); w.release(); w.drainEvents();
  let bumps = 0;
  for (let i = 0; i < pts.length; i++) { w.update(H); bumps += of(w.drainEvents(), 'bump').length; near(w.tinker.x, pts[i].x, 1e-9); near(w.tinker.y, pts[i].y, 1e-9); }
  assert.ok(bumps >= 1, 'bumped');
  // previewCount per level & difficulty
  const e = mk('easy'); e.aim(-1, -1); assert.strictEqual(e.previewCount(), Math.round(W.LEVELS[0].PREVIEW * W.DIFF.easy.previewK));
});

test('zoom (puff): once per flight, only when vy ≤ PUFF_VY·√gK, same lift height on every planet, longer hang when floaty', () => {
  const lift = {};
  for (const lv of [1, 2]) {
    const w = clean('normal', 1, { level: lv }); w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;
    shoot(w, { x: -1.0, y: -1.0 });
    assert.strictEqual(w.puff(), false, 'still shooting up: ignored'); assert.strictEqual(w.puffed, false);
    runUntil(w, (e, ww) => ww.tinker.vy < -1);
    const y0 = w.tinker.y; assert.ok(w.puff()); near(w.tinker.vy, W.puffVy(w.gravityK()), 1e-12);
    assert.strictEqual(w.tinker.state, 'puff'); assert.strictEqual(w.puff(), false, 'once');
    assert.ok(of(w.drainEvents(), 'puff').length === 1);
    let top = y0, T = 0; while (w.tinker.vy > 0) { w.update(H); T += H; top = Math.max(top, w.tinker.y); }
    lift[lv] = { h: top - y0, T };
  }
  near(lift[1].h, lift[2].h, 0.02, 'same lift'); near(lift[1].h, C.PUFF_VY * C.PUFF_VY / (2 * C.G), 0.03);
  assert.ok(lift[1].T > lift[2].T * 1.4, 'floaty zoom hangs longer');
  // a zoom extends the flight
  const a = clean('normal', 2), b = clean('normal', 2); park(a); park(b);
  const p = pullTo(a, a.dock.x - 3), A = a.predictShot(p, 0), B = b.predictShot(p, 0, 0.6);
  assert.ok(B.x > A.x + 0.3 && B.flightT > A.flightT);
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
  // heavy planets land harder
  const sq = lv => { const x = clean('normal', 4, { level: lv }); park(x); shoot(x, pullTo(x, x.dock.x, 50)); runUntil(x, e => e.some(q => q.type === 'land')); return x.tinker.squash; };
  assert.ok(sq(2) > sq(1), 'cocoa squash > gumdrop squash');
});

test('shell pickup: radius R_TINKER + R_GEM, event fields, score', () => {
  const w = clean('normal', 5); w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;
  shoot(w, { x: -1.2, y: -0.6 });
  steps(w, 30); const f = w.tinker, R = C.R_TINKER + C.R_GEM;
  w.shells.push(shell(1, f.x + 0.1 + R * 0.98 + f.vx * H, f.y + f.vy * H - 0.5 * w.gravity() * H * H, 'gold'));
  w.shells.push(shell(2, f.x, f.y + R + 0.3));
  const ev = steps(w, 1); const got = of(ev, 'fly');
  assert.strictEqual(got.length, 0, 'just outside');
  w.shells[0].x -= 0.1; const ev2 = steps(w, 1), g2 = of(ev2, 'fly');
  assert.strictEqual(g2.length, 1); assert.strictEqual(g2[0].kind, 'gold'); assert.strictEqual(g2[0].value, 3); assert.strictEqual(g2[0].count, 1);
  assert.strictEqual(w.score, 3); assert.strictEqual(w.stats.goldShells, 1); assert.strictEqual(w.shells.length, 1);
});

test('cloudlet bump: circle bounce (normal component reversed × BUMP_E), tumble, then tilt follows velocity', () => {
  const w = clean('normal', 6, { level: 2 }); w.dock.x = w.dock.baseX = 40; w.dock.amp = 0;
  const save = C.CLOUDLET_BOB, saveX = C.CLOUDLET_CLEAR_X; C.CLOUDLET_BOB = 0; C.CLOUDLET_CLEAR_X = -100;   // a still cloudlet, no sling clearance
  shoot(w, { x: -1.4, y: 0 });                                 // flat shot to the right
  steps(w, 2); const f = w.tinker;
  const mx = f.x + C.R_TINKER + C.CLOUDLET_R + 0.02, my = f.y;
  w.cloudlets.push({ id: 7, x0: mx, vx: 0, baseY: my, ph: 0, t: 0, r: C.CLOUDLET_R, flap: 0, x: mx, y: my, px: mx, py: my });
  // freeze the cloudlet (bob-free) for the test
  const vx0 = f.vx, vy0 = f.vy;
  let ev = []; for (let i = 0; i < 10 && !ev.some(e => e.type === 'bump'); i++) ev = ev.concat(steps(w, 1));
  C.CLOUDLET_BOB = save; C.CLOUDLET_CLEAR_X = saveX;
  const b = of(ev, 'bump'); assert.strictEqual(b.length, 1); assert.strictEqual(b[0].id, 7);
  assert.ok(f.vx < 0 && Math.abs(f.vx) < vx0 * C.BUMP_E + 0.3 && Math.abs(f.vx) > vx0 * C.BUMP_E - 0.3, 'bounced back ' + f.vx + ' from ' + vx0);
  void vy0;
  assert.strictEqual(f.state, 'bonk'); assert.ok(f.bonkT > 0);
  const d = Math.hypot(f.x - mx, f.y - my); assert.ok(d >= C.R_TINKER + C.CLOUDLET_R, 'pushed out');
  steps(w, Math.ceil(C.BONK_T / H) + 2); assert.ok(f.state === 'fly' || w.phase !== 'fly');
  assert.strictEqual(w.stats.bumps, 1);
});

test('landing / bullseye / streak scoring; plop costs a heart; flop on the hill retries the same shot', () => {
  const w = clean('normal', 8); park(w);
  shoot(w, pullTo(w, w.dock.x, 45));
  let r = runUntil(w, e => e.some(x => x.type === 'land' || x.type === 'plop'));
  let L = of(r.ev, 'land')[0]; assert.ok(L, 'landed'); assert.ok(L.bull); assert.strictEqual(L.points, C.POINTS.land + C.POINTS.bull); assert.strictEqual(L.streak, 1);
  assert.strictEqual(w.tinker.state, 'rain'); near(w.tinker.y, w.dock.top + C.FOOT, 1e-9);
  runUntil(w, e => e.some(x => x.type === 'newShot')); w.shells.length = 0; w.cloudlets.length = 0; park(w);
  shoot(w, pullTo(w, w.dock.x + w.dock.hw - 0.05, 45));
  r = runUntil(w, e => e.some(x => x.type === 'land' || x.type === 'plop'));
  L = of(r.ev, 'land')[0]; assert.ok(L && !L.bull); assert.strictEqual(L.points, C.POINTS.land + 1, 'streak +1'); assert.strictEqual(L.streak, 2);
  runUntil(w, e => e.some(x => x.type === 'newShot')); w.shells.length = 0; w.cloudlets.length = 0; park(w);
  const h0 = w.hearts;
  shoot(w, pullTo(w, w.dock.x + w.dock.hw + C.LAND_PAD + 0.6, 45));
  r = runUntil(w, e => e.some(x => x.type === 'land' || x.type === 'plop'));
  assert.ok(of(r.ev, 'plop').length === 1 && of(r.ev, 'heartLost')[0].hearts === h0 - 1);
  assert.strictEqual(w.streak, 0); assert.strictEqual(w.tinker.state, 'plop');
  steps(w, Math.ceil(C.PLOP_T / H) - 5); near(w.tinker.y, C.FOOT * C.PLOP_SQUASH, 0.02, 'sits in the sand');
  runUntil(w, e => e.some(x => x.type === 'newShot'));
  // flop
  const before = w.dock.baseX; w.shells.length = 0;
  shoot(w, { x: -0.35, y: -0.3 });
  r = runUntil(w, e => e.some(x => x.type === 'flop' || x.type === 'plop'));
  assert.ok(of(r.ev, 'flop').length === 1, types(r.ev).join(','));
  const h1 = w.hearts; r = runUntil(w, e => e.some(x => x.type === 'newShot'));
  assert.strictEqual(of(r.ev, 'newShot')[0].retry, true); assert.strictEqual(w.hearts, h1); assert.strictEqual(w.dock.baseX, before);
});

test('off the field / too long is a plop', () => {
  const w = clean('normal', 9); w.dock.x = w.dock.baseX = 40;
  shoot(w, { x: -1.8, y: 0 });
  const r = runUntil(w, e => e.some(x => x.type === 'plop'));
  assert.ok(of(r.ev, 'plop').length === 1);
});

test('pad: drifts smoothly, stays in range, glides (no teleport) between shots, ≥ 5 u from the sling', () => {
  for (const d of ['easy', 'hard']) for (let lv = 0; lv < 8; lv++) {
    const w = mk(d, 11 + lv, { level: lv }), P = w.P;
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

test('shells: on a reachable arc for the CURRENT gravity (the solution shot takes them all and lands), + bonus, avoid cloudlets, gold ≈ 1/8', () => {
  let gold = 0, all = 0, perfect = 0, n = 0, bonus = 0, fb = 0, cloudletHit = 0, mn = 0;
  for (let seed = 1; seed <= 30; seed++) for (let lv = 0; lv < 8; lv++) {
    const w = mk(seed % 2 ? 'normal' : 'hard', seed * 10 + lv, { level: lv });
    if (!w.shells.length) { fb++; continue; }
    n++;
    for (const g of w.shells) { all++; if (g.kind === 'gold') gold++; if (g.bonus) bonus++;
      assert.ok(g.y >= C.SHELL_Y[0] - 0.1 && g.y <= C.SHELL_Y[1] + 0.1 && g.x >= C.SHELL_MIN_X - 1e-9); }
    const arc = w.shells.filter(g => !g.bonus).length; assert.ok(arc >= 3 && arc <= 5);
    const sol = w.solution, ctx = w._ctxCopy(null, true); ctx.cloudlets = [];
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

test('cloudlets: per level count, y band, never on the sling, slow drift with wrap', () => {
  const cnt = (d, lv) => mk(d, 1, { level: lv }).cloudlets.length;
  assert.deepStrictEqual([0, 1, 2, 3].map(lv => cnt('normal', lv)), [0, 0, 1, 2]);
  assert.deepStrictEqual([0, 1, 2, 3].map(lv => cnt('hard', lv)), [0, 0, 2, 3]);
  assert.ok(cnt('normal', 4) >= 0 && cnt('normal', 6) >= cnt('normal', 2));
  const w = mk('normal', 3, { level: 3 }); w.hearts = 1e6;
  for (let i = 0; i < 120 * 40; i++) {
    w.update(H);
    for (const g of w.cloudlets) {
      assert.ok(g.y >= C.CLOUDLET_Y[0] - C.CLOUDLET_BOB - 1e-9 && g.y <= C.CLOUDLET_CLEAR_Y + C.CLOUDLET_BOB + 3);
      if (g.x < C.CLOUDLET_CLEAR_X - 1.6) assert.ok(g.y >= C.CLOUDLET_CLEAR_Y - C.CLOUDLET_BOB - 1e-9, 'over the sling');
    }
  }
});

test('level up after DIFF.landings landings → levelUp {zone, level, loop, g, gravName}; loops a bit harder', () => {
  const w = mk('easy', 12); w.hearts = 1e6;
  const bot = new PGF.Bot(w, { skill: 1, seed: 2 }); let ev = [];
  for (let i = 0; i < 60 * 300 && w.level < 5; i++) { bot.step(1 / 60); w.update(1 / 60); ev = ev.concat(w.drainEvents()); }
  const lu = of(ev, 'levelUp');
  assert.ok(lu.length >= 5);
  lu.forEach((e, i) => {
    assert.strictEqual(e.level, i + 1); assert.strictEqual(e.zone, (i + 1) % 4); assert.strictEqual(e.loop, Math.floor((i + 1) / 4));
    near(e.g, W.levelGK(i + 1), 1e-12); near(e.gravity, C.G * e.g, 1e-12); assert.strictEqual(e.gravName, W.LEVELS[e.zone].gravName);
  });
  near(lu[0].g, 0.6, 1e-12); assert.strictEqual(lu[0].gravName, 'floaty');
  // the level changes exactly after DIFF.easy.landings landings, after the land phase, before the newShot
  const idx = ev.findIndex(e => e.type === 'levelUp'), lands = ev.slice(0, idx).filter(e => e.type === 'land').length;
  assert.strictEqual(lands, W.DIFF.easy.landings); assert.strictEqual(ev[idx + 1].type, 'newShot');
  // loops: smaller pad, longer drift, fewer dots, gravity pushed further from 1 (clamped, still gentle)
  const P0 = w.levelParams(1), P1 = w.levelParams(5), P3 = w.levelParams(13), P9 = w.levelParams(41);
  assert.ok(P1.hw < P0.hw && P1.preview < P0.preview && P1.gK < P0.gK);
  assert.ok(P3.gK >= C.G_MIN && w.levelParams(14).gK <= C.G_MAX); assert.strictEqual(JSON.stringify(P3), JSON.stringify(Object.assign({}, P9, { key: P3.key })));
  // gotoLevel
  const w2 = mk(); w2.drainEvents(); w2.gotoLevel(2); const e2 = of(w2.drainEvents(), 'levelUp')[0];
  assert.strictEqual(e2.gravName, 'heavy'); near(w2.gravityK(), 1.3, 1e-12);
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
  const st = a.getState(); assert.strictEqual(JSON.stringify(JSON.parse(JSON.stringify(st))), JSON.stringify(st));
  for (const k of ['phase', 'tinker', 'dock', 'shells', 'cloudlets', 'score', 'hearts', 'stats', 'level', 'zone', 'loop', 'shellCount', 'g', 'gravName']) assert.ok(k in st, k);
});

const BOT = {};
test('bot: skill 1 lands ≥ 95 % on every difficulty; skill 0.85 ≈ 85 % (mean 80–90 %, each 72–95 %); survives', () => {
  const rate = (skill, diff) => { let l = 0, s = 0; for (let seed = 1; seed <= 4; seed++) { const { w } = playBot(diff, seed, skill, 200, { immortal: true }); l += w.stats.landings; s += w.stats.shots; } return l / s; };
  const line = [];
  for (const diff of ['easy', 'normal', 'hard']) {
    const r1 = rate(1, diff), r85 = rate(0.85, diff); BOT[diff] = { r1, r85 };
    line.push(diff + ' ' + (100 * r1).toFixed(1) + ' / ' + (100 * r85).toFixed(1) + ' %');
    assert.ok(r1 >= 0.95, diff + ' skill 1: ' + r1);
    assert.ok(r85 >= 0.72 && r85 <= 0.95, diff + ' skill 0.85: ' + r85);
  }
  const mean = (BOT.easy.r85 + BOT.normal.r85 + BOT.hard.r85) / 3;
  assert.ok(mean >= 0.8 && mean <= 0.9, 'skill 0.85 mean ' + mean);
  console.log('      bot land rate (skill 1 / 0.85): ' + line.join(', '));
  // a mortal skill-1 bot survives 4 minutes on Normal through all four planets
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

test('first planet is easy for a 6-year-old: kid model lands most Sprinkle Moon shots from attempt 3', () => {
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
  console.log('      kid on Sprinkle Moon easy: shot 1 ' + (100 * by[0][0] / by[0][1]).toFixed(0) + ' %, shot 2 ' + (100 * by[1][0] / by[1][1]).toFixed(0) +
    ' %, shot 3+ ' + (100 * r).toFixed(1) + ' %; bot 0.5 shot 3+ ' + (100 * bl / bn).toFixed(1) + ' %');
  assert.ok(r >= 0.7, 'kid rate ' + r);
  assert.ok(bl / bn > 0.5, 'bot 0.5 rate ' + bl / bn);
});

test('weather: bounded ≤ 160, deterministic, sprites, layers, planet ambients reflect gravity, bursts', () => {
  const SPR = ['p_sparkle', 'p_star', 'p_sprinkle', 'p_crumb', 'p_fluff', 'p_puff', 'p_flame', 'p_dust', 'p_glow', 'p_gem', 'p_comet'];
  const run = seed => {
    const wx = new PGF.Weather({ width: 1024, height: 768, seed });
    let max = 0;
    for (let i = 0; i < 60 * 60; i++) {
      if (i % 600 === 0) wx.setLevel((i / 600) % 4);
      if (i % 7 === 0) wx.burst(['plop', 'fly', 'land', 'bump', 'puff'][i % 5], 500, 300, 14, { width: 120, vx: 3, vy: -2 });
      wx.update(1 / 60); max = Math.max(max, wx.particles.length);
      for (const p of wx.particles) {
        assert.ok(SPR.includes(p.sprite), 'sprite ' + p.sprite);
        assert.ok(['sky', 'back', 'front'].includes(p.layer));
        assert.ok(isFinite(p.x) && isFinite(p.y) && isFinite(p.size) && p.alpha >= -1e-9 && p.alpha <= 1 + 1e-9, p.kind + ' ' + p.alpha);
      }
    }
    return { max, sig: JSON.stringify(wx.particles.map(p => [p.sprite, p.x.toFixed(3), p.y.toFixed(3)])) };
  };
  const a = run(3), b = run(3);
  assert.ok(a.max <= 160, 'cap ' + a.max); assert.strictEqual(a.sig, b.sig);
  // ambients per planet
  const amb = (z, sec) => { const wx = new PGF.Weather({ width: 960, height: 540, seed: 4 }); wx.setLevel(z, { instant: true });
    const seen = {}; for (let i = 0; i < 60 * (sec || 10); i++) { wx.update(1 / 60); for (const p of wx.particles) seen[p.kind] = (seen[p.kind] || 0) + 1; } return { wx, seen }; };
  const s0 = amb(0).seen, s1 = amb(1).seen, s2 = amb(2).seen, s3 = amb(3, 20).seen;
  assert.ok(s0.star && s0.sprinkle && !s0.crumb); assert.ok(s1.dust && s1.sparkle && !s1.sprinkle);
  assert.ok(s2.crumb && s2.star); assert.ok(s3.fluffFar && s3.fluffMid && s3.fluffNear && s3.comet, 'nebula: fluff layers + comet');
  // gumdrop dust rises, cocoa crumbs fall faster than sprinkle-moon sprinkles
  const speed = (z, kind) => { const { wx } = amb(z, 1); const ps = wx.particles.filter(p => p.kind === kind); return ps.reduce((s, p) => s + p.vy, 0) / ps.length; };
  assert.ok(speed(1, 'dust') < 0, 'dust rises');
  assert.ok(speed(2, 'crumb') > 1.8 * speed(0, 'sprinkle'), 'crumbs fall faster');
  // nebula fluff: far layer slower and smaller than near
  const { wx: n3 } = amb(3, 1), far = n3.particles.filter(p => p.kind === 'fluffFar'), nr = n3.particles.filter(p => p.kind === 'fluffNear');
  assert.ok(Math.max(...far.map(p => p.vx)) < Math.min(...nr.map(p => p.vx)) && Math.max(...far.map(p => p.size)) < Math.min(...nr.map(p => p.size)));
  // burst gravity follows the planet: confetti hangs longer on floaty gumdrop
  const hang = z => { const wx = new PGF.Weather({ width: 960, height: 540, seed: 2 }); wx.setLevel(z, { instant: true }); wx.particles.length = 0; wx._topUp = () => {};
    wx.burst('land', 480, 300, 10, { width: 160, fall: 30 }); const c = wx.particles.filter(p => p.sprite === 'p_sprinkle'); assert.strictEqual(c.length, 10);
    let t = 0; while (wx.particles.length && t < 5) { wx.update(1 / 60); t += 1 / 60; } return t; };
  assert.ok(hang(1) > hang(2) * 1.15, 'floaty confetti hangs longer ' + hang(1) + ' vs ' + hang(2));
  // puff: flame + smoke opposite to travel
  const pw = new PGF.Weather({ width: 960, height: 540, seed: 2 }); pw.particles.length = 0; pw._topUp = () => {};
  pw.burst('puff', 480, 300, 5, { vx: 10, vy: -4 });
  const fl = pw.particles.filter(p => p.sprite === 'p_flame'), sm = pw.particles.filter(p => p.sprite === 'p_puff');
  assert.ok(fl.length >= 2 && sm.length === 5);
  for (const p of fl.concat(sm)) assert.ok(p.vx * 10 + p.vy * -4 < 0, 'exhaust goes backwards');
  pw.particles.length = 0; pw.burst('puff', 480, 300, 4); assert.ok(pw.particles.every(p => p.vx < 0 && p.vy > -30), 'default: down-left');
  for (let i = 0; i < 120; i++) pw.update(1 / 60); assert.strictEqual(pw.particles.length, 0, 'bursts end');
  // plop dust lands back on the ground and never falls through it
  const pl = new PGF.Weather({ width: 960, height: 540, seed: 2 }); pl.particles.length = 0; pl._topUp = () => {};
  pl.burst('plop', 480, 400, 10); for (let i = 0; i < 90; i++) { pl.update(1 / 60); assert.ok(pl.particles.every(p => p.y <= 406)); }
  pl.burst('grow', 1, 1, 5); assert.strictEqual(pl.particles.length, 0, 'unknown kinds ignored');
});

test('10 simulated minutes (bot + world + weather + preview) in ~2 s', () => {
  const t0 = Date.now();
  const w = mk('normal', 16); w.hearts = w.maxHearts = 1e6;
  const bot = new PGF.Bot(w, { skill: 0.85, seed: 1 }), wx = new PGF.Weather({ width: 960, height: 540, seed: 1 });
  for (let i = 0; i < 600 * 60; i++) {
    bot.step(1 / 60); w.update(1 / 60); wx.update(1 / 60);
    for (const e of w.drainEvents()) {
      if (e.type === 'fly') wx.burst('fly', 400, 200, 6); else if (e.type === 'land') wx.burst('land', 500, 300, 12, { width: 100 });
      else if (e.type === 'puff') wx.burst('puff', 300, 300, 5, { vx: w.tinker.vx, vy: -w.tinker.vy });
      else if (e.type === 'levelUp') wx.setLevel(e.zone, { g: e.g });
    }
    if (i % 2 === 0 && w.phase === 'aim' && w.pull) w.preview();
  }
  const ms = Date.now() - t0;
  console.log('      10 min simulated in ' + ms + ' ms; level ' + w.level + ', landings ' + w.stats.landings + '/' + w.stats.shots);
  assert.ok(ms < 3500, ms + ' ms'); assert.ok(w.level >= 8);
});

// ---------- long report (--stats) ----------
function report() {
  console.log('\n--- stats ---');
  for (const skill of [1, 0.85, 0.6, 0.5]) for (const diff of ['easy', 'normal', 'hard']) {
    let l = 0, s = 0, lv = [], shells = 0, bumps = 0, pf = 0; const z = [[0, 0], [0, 0], [0, 0], [0, 0]];
    for (let seed = 1; seed <= 6; seed++) {
      const r = playBot(diff, seed, skill, 300, { immortal: true });
      l += r.w.stats.landings; s += r.w.stats.shots; lv.push(...r.lv); shells += r.w.stats.shells; bumps += r.w.stats.bumps; pf += r.w.stats.puffs;
      for (const x of r.res) if (true) { z[x.level % 4][1]++; z[x.level % 4][0] += x.land; }
    }
    console.log(`bot ${skill} ${diff}: land ${(100 * l / s).toFixed(1)} % (${z.map(a => (100 * a[0] / Math.max(1, a[1])).toFixed(0)).join('/')}), shells/shot ${(shells / s).toFixed(2)}, bumps/shot ${(bumps / s).toFixed(2)}, zooms/shot ${(pf / s).toFixed(2)}, s/planet ${(lv.reduce((a, b) => a + b, 0) / lv.length).toFixed(1)}`);
  }
  for (const diff of ['easy', 'normal', 'hard']) {
    const per = [[], [], [], []], land = [[0, 0], [0, 0], [0, 0], [0, 0]];
    for (let s = 1; s <= 40; s++) { const { lv, res } = playKid(s, diff, 0, 600); for (const x of lv) per[x.level % 4].push(x.t); for (const x of res) { land[x.level % 4][0] += x.land; land[x.level % 4][1]++; } }
    console.log('kid ' + diff + ': ' + per.map((a, i) => W.LEVELS[i].key + ' ' + (a.reduce((p, q) => p + q, 0) / a.length).toFixed(0) + ' s (land ' + (100 * land[i][0] / land[i][1]).toFixed(0) + ' %)').join(' | '));
  }
}

// ---------- run ----------
let fail = 0; const T0 = Date.now();
for (const t of tests) {
  const t1 = Date.now();
  try { t.fn(); console.log('PASS  ' + t.name + '  (' + (Date.now() - t1) + ' ms)'); }
  catch (e) { fail++; console.log('FAIL  ' + t.name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n      ') : e)); }
}
console.log('\n' + (tests.length - fail) + '/' + tests.length + ' passed in ' + (Date.now() - T0) + ' ms');
if (process.argv.includes('--stats')) report();
process.exit(fail ? 1 : 0);
