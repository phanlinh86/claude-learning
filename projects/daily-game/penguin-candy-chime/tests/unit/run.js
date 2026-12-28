#!/usr/bin/env node
// Bonbon's Candy Chime Tower — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/penguin-candy-chime:   node tests/unit/run.js
'use strict';
const assert = require('assert');
const { load } = require('./load');

const BCC = load();
const C = BCC.World.CONFIG;
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const J = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
const deq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

// ---------- helpers ----------
function mk(diff, seed, w, h, level) {
  return new BCC.World({ seed: seed || 1, difficulty: diff || 'normal', width: w || 960, height: h || 540, level: level || 0 });
}
function run(w, s, onEv) {
  const n = Math.round(s / H), ev = [];
  for (let i = 0; i < n; i++) { w.update(H); for (const e of w.drainEvents()) { ev.push(e); if (onEv) onEv(e, w); } }
  return ev;
}
/** release the held crate so that it touches the top surface at rest offset dx (no sideways speed, no sway) */
function dropAt(w, dx) {
  w.tower.sway = w.tower.swayV = 0;
  w.held.x = w.tower.topX + dx; w.held.hvx = 0;
  w.saucer.vx = 0;
  assert.ok(w.drop(), 'drop accepted');
}
/** run until the next crate is held (or game over / goal), returning the events */
function resolve(w, max) {
  const ev = []; let t = 0; max = max || 6;
  do { w.update(H); t += H; ev.push(...w.drainEvents()); } while (!(w.phase === 'swing' && w.held && w.held.t === 0 && t > 0.05) && w.phase !== 'over' && w.phase !== 'goal' && t < max);
  return ev;
}
const types = ev => ev.map(e => e.type);
const of = (ev, t) => ev.filter(e => e.type === t);
/** switch the golden note off for a test that checks plain stacking numbers */
function noGold(w) { w._goldNext = 1e9; w.goldList.length = 0; return w; }
function playBot(diff, seed, skill, maxS, opts) {
  opts = opts || {};
  const w = mk(diff, seed, opts.w, opts.h);
  const bot = new BCC.Bot(w, { skill, seed: seed * 3 + 1 });
  const wx = opts.weather ? new BCC.Weather({ width: w.layout.width, height: w.layout.height, seed }) : null;
  let t = 0, maxP = 0, firstLevel = null, camBad = 0, lightBad = 0; const ev = [], dt = opts.dt || 1 / 60, lightTrack = {};
  while (w.phase !== 'over' && t < maxS) {
    bot.step(dt); w.update(dt);
    if (w.light !== 1 || !(w.dayT >= 0 && w.dayT < 4 + 1e-9) || w.lightTint !== w.planet.key) lightBad++;
    if (opts.track) opts.track(w, t);
    for (const x of w.drainEvents()) {
      ev.push(x.type);
      if (x.type === 'levelUp' && firstLevel === null) firstLevel = t;
      if (wx) {
        if (x.type === 'levelUp') wx.setLevel(x.zone);
        if (x.type === 'perfect') wx.burst('perfect', x.crate.x, x.crate.y);
        if (x.type === 'land') wx.burst('land', x.crate.x, x.crate.y + x.crate.h / 2);
        if (x.type === 'miss') wx.burst('miss', x.crate.x, x.crate.y);
        if (x.type === 'goal') wx.burst('goal', x.x, x.y);
        if (x.type === 'apple') wx.burst('apple', x.x, x.y);
        if (x.type === 'pie') wx.burst('pie', w.saucer.x, w.saucer.y);
        if (x.type === 'gold') wx.burst('gold', x.x, x.y);
        if (x.type === 'goldGone') wx.burst('goldGone', x.x, x.y);
        if (x.type === 'lantern') wx.burst('spark', x.crate.x, x.crate.y, 8, { glow: true });
      }
    }
    if (opts.camCheck && (w.phase === 'swing' || w.phase === 'fall' || w.phase === 'settle')) {
      if (w.tower.topY - w.cam.y < w.layout.topLine - 1) camBad++;
    }
    if (wx) { wx.update(dt, w.cam.y); maxP = Math.max(maxP, wx.particles.length); }
    t += dt;
  }
  return { w, t, bot, ev, maxP, firstLevel, camBad, lightBad, lightTrack };
}

// ---------- RNG / layout ----------
test('rng: deterministic, in range, API', () => {
  const a = new BCC.RNG(42), b = new BCC.RNG(42), c = new BCC.RNG('x');
  for (let i = 0; i < 300; i++) { const x = a.next(); assert.strictEqual(x, b.next()); assert.ok(x >= 0 && x < 1); }
  for (const f of ['next', 'range', 'int', 'pick', 'chance', 'gauss', 'sign', 'fork']) assert.strictEqual(typeof c[f], 'function', f);
});

test('layout: DESIGN §2 numbers (landscape, portrait, wide)', () => {
  const L = BCC.World.computeLayout(960, 540);
  assert.strictEqual(L.unit, 100); assert.strictEqual(L.groundY, 400); assert.strictEqual(L.cx, 480);
  near(L.saucerScreenY, 172, 1e-9); near(L.topLine, 362, 1e-9);   // QA 2026-11-19: Ziggy below the HUD, apple band kept
  // the apple band (topLine − saucer − 1.65 unit) stays open in landscape, and 4:3 iPads get the full 1.95-unit clearance
  for (const [vw, vh] of [[960, 540], [1280, 720], [844, 390], [1366, 1024], [1024, 768], [1180, 820]]) {
    const Q = BCC.World.computeLayout(vw, vh);
    assert.ok(Q.topLine - Q.saucerScreenY - 1.65 * Q.unit >= 0.25 * Q.unit - 1e-9, vw + 'x' + vh + ' apple band');
    assert.ok(Q.saucerScreenY >= 1.72 * Q.unit - 1e-9 && Q.saucerScreenY >= 0.17 * vh + 34 - 1e-9, vw + 'x' + vh + ' below the HUD');
  }
  near(BCC.World.computeLayout(1366, 1024).saucerScreenY, 1.95 * (1366 / 9.6), 1e-9); near(BCC.World.computeLayout(1366, 1024).topLine, 0.6 * 1024, 1e-9); near(L.crateW0, 110, 1e-9); near(L.crateH0, 110 * 2 / 3, 1e-9);
  near(L.swingA, 288, 1e-9); assert.ok(!L.portrait);
  const P = BCC.World.computeLayout(560, 1000);
  assert.ok(P.portrait); near(P.unit, 560 / 6, 1e-9); near(P.topLine, 560, 1e-9); near(P.swingA, 0.34 * 560, 1e-9);
  near(BCC.World.computeLayout(1280, 540).swingA, 300, 1e-9);
  const w = mk(); near(w.base.w, 240, 1e-9); near(w.base.h, 64, 1e-9); near(w.base.top, 400 - 64 + 4, 1e-9);
});

// ---------- determinism ----------
test('determinism: same seed + same inputs → same state; different seed differs', () => {
  const sim = (seed) => {
    const w = mk('normal', seed); const drops = [0.9, 2.3, 4.1, 5.0, 7.7, 9.2, 11.5, 13.0, 15.2, 18.8];
    let t = 0, k = 0;
    while (t < 22) { if (k < drops.length && t >= drops[k]) { w.drop(); k++; } w.update(1 / 60); t += 1 / 60; }
    return w;
  };
  const a = sim(5), b = sim(5), c = sim(6);
  deq(a.getState(), b.getState());
  assert.ok(a.stats.drops >= 3, 'drops ' + a.stats.drops);
  assert.notDeepStrictEqual(J(a.getState()), J(c.getState()));
  // frame-rate independence: 1/60 frames vs 1/30 frames with the same press times (on step boundaries)
  const f = (dt) => { const w = mk('easy', 9); let t = 0; const press = [1, 3, 5]; let k = 0;
    while (t < 8 - 1e-9) { if (k < press.length && t >= press[k] - 1e-9) { w.drop(); k++; } w.update(dt); t += dt; } return w; };
  deq(f(1 / 60).getState(), f(1 / 30).getState());
});

// ---------- saucer ----------
test('saucer: x = cx + swingA·sin(phase), eases at the edges, held crate lags on a spring', () => {
  const w = mk('normal'); const L = w.layout, W = w.planet.swingW;
  let minX = 1e9, maxX = -1e9, maxLag = 0, edgeV = 1e9, midV = 0;
  for (let i = 0; i < 120 * 8; i++) {
    w.update(H);
    near(w.saucer.x, L.cx + L.swingA * Math.sin(w.saucer.phase), 1e-6);
    minX = Math.min(minX, w.saucer.x); maxX = Math.max(maxX, w.saucer.x);
    const v = Math.abs(w.saucer.vx);
    if (Math.abs(w.saucer.x - L.cx) > 0.98 * L.swingA) edgeV = Math.min(edgeV, v);
    if (Math.abs(w.saucer.x - L.cx) < 0.05 * L.swingA) midV = Math.max(midV, v);
    maxLag = Math.max(maxLag, Math.abs(w.held.x - w.saucer.x));
    near(w.held.y, w.saucer.y + C.emitterDY * L.unit + C.beamGap * L.unit + w.held.h / 2, 1e-6);
    assert.strictEqual(w.saucer.scale, 1);
  }
  near(maxX - L.cx, L.swingA, 2); near(L.cx - minX, L.swingA, 2);
  near(midV, L.swingA * W, 1, 'peak speed at the centre');
  assert.ok(edgeV < 0.25 * midV, 'slow at the edges ' + edgeV);
  assert.ok(maxLag > 2 && maxLag < 0.4 * w.held.w, 'spring lag ' + maxLag);
  // Easy swings slower than Normal, later loops faster
  assert.ok(mk('easy').planet.swingW < W && mk('normal', 1, 960, 540, 4).planet.swingW > W);
  assert.ok(Math.abs(w.saucer.tilt) <= C.tiltMax + 1e-9);
});

// ---------- falling ----------
test('fall: parabolic y(t) = ½gt², keeps inherit·vx, small spin (dawn: no drag)', () => {
  const w = mk('normal');
  w.update(0.4);                            // saucer moving
  const vx0 = w.saucer.vx; assert.ok(Math.abs(vx0) > 100);
  const c = w.held, x0 = c.x, y0 = c.y;
  w.drainEvents(); w.drop();
  const ev = w.drainEvents(); assert.strictEqual(ev[0].type, 'drop'); near(ev[0].vx, C.inherit * vx0, 1e-9);
  const g = w.planet.g * w.layout.unit / 100;
  let t = 0;
  while (c.state === 'falling') {
    w.update(H); t += H;
    if (c.state !== 'falling') break;
    near(c.y - y0, 0.5 * g * t * t, 1e-6, 'y at ' + t.toFixed(3));
    near(c.x - x0, C.inherit * vx0 * t, 1e-6, 'x at ' + t.toFixed(3));
  }
  assert.ok(t > 0.3 && t < 1.2, 'fall time ' + t);
  // drag zones slow the drift (noon breeze)
  const d = mk('normal', 1, 960, 540, 1); d.update(0.4); const vxd = d.saucer.vx, x1 = d.held.x; d.drop();
  d.update(0.3); assert.ok(Math.abs(d.held === null && d.falling ? d.falling.x - x1 : 0) < Math.abs(C.inherit * vxd * 0.3));
});

test('predictLanding: pure and matches the real landing (with sway and sideways speed)', () => {
  const w = mk('normal', 3);
  w.setTower([0, 10, 0]); w.tower.swayV = 60;
  w.update(0.37);
  const before = J(w.getState());
  const p = w.predictLanding();
  deq(w.getState(), before, 'pure');
  assert.ok(p && 'x' in p && 'dx' in p && 'perfect' in p && 'ok' in p && 'landY' in p && 'lit' in p);
  assert.strictEqual(p.lit, 1, 'no darkness: always lit'); assert.strictEqual(typeof p.gold, 'boolean'); assert.strictEqual(typeof p.notes, 'number');
  w.drop();
  const ev = resolve(w);
  const land = of(ev, 'land')[0] || null;
  if (p.ok) { assert.ok(land); near(land.dx, p.dx, 1e-6); assert.strictEqual(land.perfect, p.perfect); }
  else assert.ok(of(ev, 'miss').length === 1);
  assert.strictEqual(mk().predictLanding() !== null, true);
});

// ---------- landing rules ----------
test('perfect: within perfectTol·w snaps to the top centre, combo +1, light sway, squash', () => {
  const w = mk('normal');
  dropAt(w, 0.1 * w.held.w);
  const ev = resolve(w);
  const p = of(ev, 'perfect')[0]; assert.ok(p, types(ev).join(','));
  assert.strictEqual(p.combo, 1);
  const c = p.crate;
  assert.strictEqual(c.state, 'placed'); assert.ok(c.perfect);
  near(c.x, w.base.x, 0.05, 'snapped');
  near(c.y, w.base.top - c.h / 2, 1e-9);
  assert.strictEqual(w.placed, 1);
  assert.ok(Math.abs(w.tower.sway) < 4, 'perfect drops barely sway');
  const land = of(ev, 'land')[0]; assert.ok(land.speed > 0 && land.perfect);
  // squash decays
  const w2 = mk('normal'); dropAt(w2, 0); let sq = 0;
  for (let i = 0; i < 240 && !sq; i++) { w2.update(H); const c2 = w2.crates.find(k => k.state === 'placed'); if (c2) sq = c2.squash; }
  assert.ok(sq >= C.squashMin, 'squash ' + sq);
});

test('edge: off-centre but centre over the top → stays, combo breaks, tower sways (assist on Easy)', () => {
  const w = mk('hard');                    // hard: a small beam assist → stays near where it touched
  dropAt(w, 0); resolve(w);
  dropAt(w, 0); resolve(w);
  const top = w.tower.topX, dx = 0.38 * w.held.w;
  dropAt(w, dx);
  const ev = resolve(w);
  const e = of(ev, 'edge')[0]; assert.ok(e, types(ev).join(','));
  near(e.dx, dx, 1e-6);
  assert.ok(of(ev, 'comboBreak').length === 1 && w.combo === 0);
  const c = e.crate; near(c.tx, top + dx * (1 - C.difficulty.hard.assist), 1e-6); near(c.x, c.tx, 0.1); assert.strictEqual(c.state, 'placed');
  let maxS = 0; for (let i = 0; i < 240; i++) { w.update(H); maxS = Math.max(maxS, Math.abs(w.tower.sway)); }
  assert.ok(maxS > 5, 'sways ' + maxS);
  // Easy: the beam pulls it 40 % back to the centre (smoothly)
  const e2 = mk('easy'); const dx2 = 0.35 * e2.held.w; dropAt(e2, dx2);
  let jumps = 0, last = null;
  for (let i = 0; i < 120; i++) { e2.update(H); const c2 = e2.tower.list[0]; if (c2) { if (last !== null && Math.abs(c2.x - last) > 0.3 * dx2) jumps++; last = c2.x; } }
  near(e2.tower.list[0].x, e2.base.x + dx2 * (1 - C.difficulty.easy.assist), 0.1); assert.strictEqual(jumps, 0);
});

test('miss: centre past the edge → pivots on the corner, tumbles to the ground, gone; heart lost', () => {
  const w = mk('normal');
  dropAt(w, 0); resolve(w);
  const h0 = w.hearts, top = w.tower.list[0], c = w.held, dx = 0.72 * c.w;
  dropAt(w, dx);
  const ev = [];
  let maxRot = 0, minX = 1e9, grounded = false, wentAway = false, pivotTrack = [];
  for (let i = 0; i < 120 * 5; i++) {
    w.update(H); ev.push(...w.drainEvents());
    if (c.state === 'toppling') {
      maxRot = Math.max(maxRot, c.rot);
      if (c.pivot) pivotTrack.push(Math.hypot(c.x - (top.x + top.w / 2), c.y - (top.y - top.h / 2)));
      if (c.onGround) grounded = true;
      if (c.x > top.x + top.w / 2 + c.w / 2) wentAway = true;
      minX = Math.min(minX, c.x);
    }
    if (c.state === 'gone') break;
  }
  assert.ok(of(ev, 'miss').length === 1, types(ev).join(','));
  assert.strictEqual(w.hearts, h0 - 1); assert.ok(of(ev, 'heartLost').length === 1);
  assert.ok(pivotTrack.length > 3, 'pivoted for a while');
  const r0 = pivotTrack[0]; for (const r of pivotTrack) near(r, r0, 0.01, 'rigid rotation about the corner');
  assert.ok(maxRot > 1.0, 'tumbles (rot ' + maxRot.toFixed(2) + ')');
  assert.ok(wentAway && grounded, 'falls beside the tower to the ground');
  assert.strictEqual(c.state, 'gone'); assert.ok(!w.crates.includes(c));
  assert.strictEqual(w.placed, 1);
  // a crate that misses the tower completely also counts as a miss
  const w2 = mk('normal'); dropAt(w2, 2.5 * w2.held.w); const ev2 = resolve(w2);
  assert.ok(of(ev2, 'miss').length === 1 && of(ev2, 'land').length === 0);
});

test('centre of mass: a leaning tower topples its top part off the heavier side (one heart)', () => {
  const w = mk('hard', 1);
  w.setTower([0, 30, 60]);                // each crate's centre is over the one below; COMs still inside
  assert.strictEqual(w.placed, 3);
  const h0 = w.hearts, wc = w.held.w;
  const above = w.tower.list.slice(1);
  dropAt(w, 35);                           // x = cx + 95: COM of the 3 crates above the bottom one = cx + 61.7 > its edge (55)
  const ev = [];
  for (let i = 0; i < 120 * 3; i++) { w.update(H); ev.push(...w.drainEvents()); }
  const tp = of(ev, 'topple')[0]; assert.ok(tp, types(ev).join(','));
  assert.strictEqual(tp.count, 3);
  assert.strictEqual(w.tower.list.length, 1); assert.strictEqual(w.placed, 1);
  assert.strictEqual(w.hearts, h0 - 1);
  assert.strictEqual(of(ev, 'heartLost').length, 1);
  for (const c of above) assert.ok(c.state === 'toppling' || c.state === 'gone');
  assert.ok(above.every(c => c.x > w.layout.cx + 55 || c.state === 'gone'), 'fell to the right (heavier side)');
  assert.ok(above.some(c => c.rot > 0.5 || c.state === 'gone'), 'rotated clockwise');
  assert.ok(wc > 0);
  // a stable lean does not topple
  const s = mk('hard'); s.setTower([0, 30, 60]); dropAt(s, -20); const ev2 = resolve(s);
  assert.strictEqual(of(ev2, 'topple').length, 0); assert.strictEqual(s.placed, 4);
});

test('scoring: +10 per block, perfect +10×combo (cap 5), note +5, golden note +25, goal bonus', () => {
  const w = noGold(mk('normal')); w.planet.appleChance = 0; w.appleList.length = 0;
  for (let i = 0; i < 3; i++) { dropAt(w, 0); resolve(w); }
  assert.strictEqual(w.score, 3 * 10 + 10 * (1 + 2 + 3)); assert.strictEqual(w.combo, 3); assert.strictEqual(w.maxCombo, 3);
  for (let i = 0; i < 3; i++) { dropAt(w, 0); resolve(w); }
  assert.strictEqual(w.score, 6 * 10 + 10 * (1 + 2 + 3 + 4 + 5 + 5), 'combo multiplier capped at 5');
  const s0 = w.score; dropAt(w, 0.4 * w.held.w); resolve(w);
  assert.strictEqual(w.score, s0 + 10); assert.strictEqual(w.combo, 0);
  const s1 = w.score;
  w.appleList.push(w._newApple(0, 0, 0)); w.appleList[0].y = 0; w._collectApples({ x: 0, y: 0, w: 2, h: 2 });
  assert.strictEqual(w.score, s1 + C.applePoints);
  const ae = of(w.drainEvents(), 'apple')[0]; assert.ok(ae.points === 5 && !('magnet' in ae));
  assert.strictEqual(C.applePoints, 5); assert.strictEqual(C.gold.points, 25); assert.strictEqual(C.gold.notes, 5); assert.strictEqual(C.pieEvery, 10);
  for (const k of ['magnet', 'magnetApplePoints']) assert.ok(!(k in C), 'CONFIG.' + k + ' removed');
  assert.ok(!('magnet' in C.lights) && 'gold' in C.lights);
  const g = noGold(mk('normal', 1, 960, 540, 6)); g.planet.appleChance = 0; g.appleList.length = 0; g.setTower(new Array(g.goal - 1).fill(0));
  dropAt(g, 0); const s2 = g.score; const ev = run(g, 1.5);
  assert.strictEqual(of(ev, 'goal')[0].bonus, 100 * 3 * 2); assert.strictEqual(g.score, s2 + 20 + 600);
});

function putApple(w, x, y) {
  const a = w._newApple(x, y - w._camTarget(), 0); a.baseY = a.y = y; w.appleList.push(a); return a;
}

test('notes: collected by a falling block (+5, event, total), at most 3 alive, in the fall band, flutter + rock', () => {
  const w = noGold(mk('normal', 2));
  let maxAlive = 0, frames = new Set(), maxRot = 0;
  const sim = mk('normal', 4); const bot = new BCC.Bot(sim, { skill: 1, seed: 1 });
  for (let i = 0; i < 60 * 60; i++) {
    bot.step(1 / 60); sim.update(1 / 60);
    const fl = sim.appleList.filter(c => c.state === 'float');
    maxAlive = Math.max(maxAlive, fl.length);
    for (const c of fl) {
      assert.ok(c.y > sim.saucer.y + 0.5 * sim.layout.unit && c.y < sim.tower.topY, 'in the fall band');
      assert.ok(Math.abs(c.x - sim.layout.cx) <= sim.layout.swingA + 1e-6);
      for (const k of ['id', 'x', 'y', 'prevX', 'prevY', 'r', 't', 'frame', 'rot', 'state', 'glow']) assert.ok(k in c, k);
      frames.add(c.frame); maxRot = Math.max(maxRot, Math.abs(c.rot));
      assert.strictEqual(c.glow, true, 'always a halo');
    }
  }
  assert.ok(maxAlive >= 1 && maxAlive <= 3, 'alive ' + maxAlive);
  assert.ok(sim.stats.apples > 0, 'the bot picked some up');
  assert.ok(frames.has(0) && frames.has(1), 'leaf flutter frames');
  assert.ok(maxRot > 0.05 && maxRot <= C.apples.rock + 1e-9, 'rock ' + maxRot);
  // an apple right in the path is collected
  const c = w.held; w.appleList.length = 0;
  putApple(w, w.tower.topX, c.y + 60);
  const s0 = w.score;
  dropAt(w, 0);
  const ev = resolve(w);
  const ce = of(ev, 'apple')[0]; assert.ok(ce, types(ev).join(','));
  assert.strictEqual(ce.total, 1); assert.strictEqual(w.apples, 1); assert.strictEqual(ce.apple.state !== 'float', true);
  assert.strictEqual(ce.points, 5);
  assert.strictEqual(w.score, s0 + 5 + 20);
});

test('Encore: every 10 notes → +1 heart (up to max), the remainder carries over', () => {
  const w = noGold(mk('normal', 2));
  w.hearts = 2; w.pieApples = 9; w.appleList.length = 0;
  putApple(w, w.tower.topX, w.held.y + 60);
  dropAt(w, 0);
  const ev = resolve(w);
  const p = of(ev, 'pie')[0]; assert.ok(p, types(ev).join(','));
  assert.strictEqual(p.gained, true); assert.strictEqual(p.hearts, 3); assert.strictEqual(w.hearts, 3);
  assert.strictEqual(w.pieApples, 0); assert.strictEqual(w.stats.pies, 1);
  // 10 single notes from zero → exactly one Encore, at the 10th
  const q = noGold(mk('normal', 2)); q.hearts = 1; const got = [];
  for (let i = 0; i < 10; i++) { putApple(q, 0, 0).y = 0; q._collectApples({ x: 0, y: 0, w: 2, h: 2 }); got.push(of(q.drainEvents(), 'pie').length); q.appleList.length = 0; }
  deq(got, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]); assert.strictEqual(q.hearts, 2); assert.strictEqual(q.apples, 10);
  // full hearts: the Encore still comes, no heart gained
  w.pieApples = 9; w.appleList.length = 0;
  putApple(w, 0, 0).y = 0; const e2 = []; w._collectApples({ x: 0, y: 0, w: 2, h: 2 }); e2.push(...w.drainEvents());
  const p2 = of(e2, 'pie')[0]; assert.ok(p2 && p2.gained === false && w.hearts === w.maxHearts);
  assert.strictEqual(w.saucer.scale, 1, 'no grow/shrink');
});

test('light: removed — world.light is always 1, lit = 1, no glow apples; dayT = zone + eased progress, lightTint = zone key', () => {
  for (let z = 0; z < 4; z++) {
    const w = mk('normal', 1, 960, 540, z);
    assert.strictEqual(w.light, 1); assert.strictEqual(w.lightTint, C.zones[z].key); near(w.dayT, z, 1e-9);
    w.setTower(new Array(w.goal - 1).fill(0)); run(w, 3);
    assert.strictEqual(w.light, 1); assert.ok(w.dayT > z + 0.8 && w.dayT < z + 1, 'dayT ' + w.dayT);
    assert.strictEqual(w.predictLanding().lit, 1); assert.strictEqual(w._dark(), false); assert.strictEqual(w.litAt(0, 0), 1);
  }
  for (const k of ['darkNoise', 'nightEnd', 'glowBelow', 'appleGlowPoints', 'lightRate']) assert.ok(!(k in C), 'CONFIG.' + k + ' removed');
  for (const z of C.zones) assert.ok(!('light' in z));
  const r = playBot('normal', 5, 1, 200);
  assert.ok(r.w.level >= 3, 'level ' + r.w.level); assert.strictEqual(r.lightBad, 0, 'light stayed 1 through play');
});

test('lanterns: a perfect landing hangs a lantern (alternating sides, swings on its hook), event lantern', () => {
  const w = noGold(mk('normal'));
  dropAt(w, 0); const ev = resolve(w);
  const le = of(ev, 'lantern')[0]; assert.ok(le, types(ev).join(','));
  const c1 = le.crate; assert.ok(c1.lantern && Math.abs(c1.lanternSide) === 1);
  dropAt(w, 0); const c2 = of(resolve(w), 'lantern')[0].crate;
  assert.strictEqual(c2.lanternSide, -c1.lanternSide, 'alternates');
  assert.strictEqual(w.getState().lanterns, 2); assert.strictEqual(w.lanterns, 2);
  // an edge landing does not
  dropAt(w, 0.4 * w.held.w); const ev3 = resolve(w); assert.strictEqual(of(ev3, 'lantern').length, 0);
  assert.strictEqual(of(ev3, 'edge')[0].crate.lantern, false);
  // the pendulum: kicked when hung, driven by sway, damped, bounded
  let maxR = 0; for (let i = 0; i < 120; i++) { w.update(H); maxR = Math.max(maxR, Math.abs(c1.lanternRot)); }
  assert.ok(maxR > 0.05 && maxR <= C.lantern.maxRot + 1e-9, 'swings ' + maxR);
  run(w, 8); assert.ok(Math.abs(c2.lanternRot) < 0.05, 'settles ' + c2.lanternRot);
  const lp = w.lanternPos(c1);
  assert.ok(Math.abs(lp.x - (c1.x + w.swayOffset(c1.y) + c1.lanternSide * (c1.w / 2 - C.lantern.hookIn * w.layout.unit))) < 0.5);
  assert.ok(lp.ly > lp.y && lp.y > c1.y - c1.h / 2, 'hangs below the hook on the crate face');
});

test('lights(): pure halo list — Bonbon, held block, top 10 bells, every note, the golden note, flag', () => {
  const w = mk('normal', 1, 960, 540, 3);
  const U = w.layout.unit;
  const st = J(w.getState()); const L0 = w.lights(); deq(w.getState(), st, 'pure');
  deq(J(w.lights()), J(L0), 'repeatable');
  const z = L0.find(l => l.kind === 'bonbon'); assert.ok(z); near(z.r, 2.0 * U, 1e-9); near(z.a, 1, 1e-9);
  near(z.x, w.saucer.x, 1e-9); near(z.y, w.saucer.y + C.emitterDY * U, 1e-9);
  const hl = L0.find(l => l.kind === 'held'); assert.ok(hl); near(hl.r, 1.1 * U, 1e-9); near(hl.a, 0.6, 1e-9);
  for (const l of L0) for (const k of ['x', 'y', 'r', 'a']) assert.ok(isFinite(l[k]), k);
  w.setTower(new Array(14).fill(0), { lanterns: true });
  const lan = w.lights().filter(l => l.kind === 'lantern');
  assert.strictEqual(lan.length, 10); near(lan[0].r, 1.5 * U, 1e-9); near(lan[0].a, 0.9, 1e-9);
  const topY = w.tower.topY; assert.ok(lan.every(l => l.y > topY - 1 && l.y < topY + 10.5 * w.held.h), 'the top ones');
  w.appleList.length = 0; putApple(w, w.layout.cx, w.held.y + 60);
  assert.strictEqual(w.lights().filter(l => l.kind === 'apple').length, 1, 'note halo always');
  w.goldList.length = 0; w.spawnGold();
  const gl = w.lights().filter(l => l.kind === 'gold'); assert.strictEqual(gl.length, 1); near(gl[0].r, C.lights.gold.r * U, 1e-9);
  const g = noGold(mk('normal')); g.setTower(new Array(g.goal - 1).fill(0)); dropAt(g, 0); run(g, 1.2);
  assert.strictEqual(g.phase, 'goal'); const fl = g.lights().find(l => l.kind === 'flag'); assert.ok(fl); near(fl.r, 1.2 * g.layout.unit, 1e-9);
});

test('goal → flag → Trill flies in (ease-out arc), hovers + waves, floats up in travel → levelUp', () => {
  const w = noGold(mk('normal', 1));
  w.setTower(new Array(w.goal - 1).fill(0));
  w.hearts = 2;
  dropAt(w, 0);
  const ev = []; const at = {}; let t = 0, home = null; const path = [], hov = [], out = []; let waved = false;
  for (let i = 0; i < 120 * 7; i++) {
    w.update(H); t += H;
    for (const e of w.drainEvents()) { ev.push(e); if (!(e.type in at)) at[e.type] = t; }
    const g = w.ghost;
    if (g) {
      for (const k of ['x', 'y', 'prevX', 'prevY', 'state', 't', 'wave']) assert.ok(k in g, k);
      if (g.state === 'in') path.push([g.x, g.y]);
      if (g.state === 'hover') { hov.push([g.x, g.y]); if (!home) home = w._ghostHome(g.side); if (g.wave) waved = true; }
      if (g.state === 'out') out.push([g.x, g.y, w.cam.y]);
    }
    if (w.level === 1 && w.phase === 'swing' && t > at.levelUp) break;
  }
  const seq = types(ev).filter(x => ['land', 'goal', 'ghost', 'levelUp'].includes(x));
  deq(seq, ['land', 'goal', 'ghost', 'levelUp']);
  const goal = of(ev, 'goal')[0]; assert.strictEqual(goal.bonus, 100);
  assert.ok(Math.abs(at.ghost - at.goal - C.ghostArrive) < 0.1, 'ghost after ' + (at.ghost - at.goal));
  assert.ok(Math.abs(at.levelUp - at.goal - C.goalTime - C.travelTime) < 0.1, 'levelUp after ' + (at.levelUp - at.goal));
  // arc: starts off-screen at the side, x approaches monotonically and decelerates, y descends; arrives without a jump
  assert.ok(path.length > 30);
  assert.ok(path[0][0] > w.layout.width, 'starts off-screen right');
  for (let i = 1; i < path.length; i++) { assert.ok(path[i][0] <= path[i - 1][0] + 1e-9, 'x monotonic'); assert.ok(path[i][1] >= path[i - 1][1] - 1e-9, 'y floats down'); }
  const vEnd = Math.hypot(path[path.length - 1][0] - path[path.length - 2][0], path[path.length - 1][1] - path[path.length - 2][1]) / H;
  const vMax = Math.max(...path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]) / H));
  assert.ok(vEnd < 0.1 * vMax, 'eases out: ' + vEnd.toFixed(1) + ' / ' + vMax.toFixed(1));
  // hover beside the tower top with a gentle bob, then waves
  assert.ok(hov.length > 100 && waved);
  for (const [x, y] of hov) { near(x, home.x, 1e-6); assert.ok(Math.abs(y - home.y) <= C.ghostBob * w.layout.unit + 1e-6); }
  assert.ok(Math.abs(home.x - w.layout.cx) > 1.0 * w.layout.unit, 'beside the tower');
  // out: floats up (and away), accelerating
  assert.ok(out.length > 10); assert.ok(out[out.length - 1][1] < out[0][1] - 50, 'rises');
  const lu = of(ev, 'levelUp')[0]; assert.strictEqual(lu.level, 1); assert.strictEqual(lu.zone, 1);
  assert.strictEqual(w.level, 1); assert.strictEqual(w.zone, 1); assert.strictEqual(w.placed, 0); assert.strictEqual(w.tower.list.length, 0);
  assert.strictEqual(w.goal, 12); assert.strictEqual(w.hearts, 3); assert.ok(w.held && w.phase === 'swing');
  assert.strictEqual(w.flag, null); assert.strictEqual(w.ghost, null);
  near(w.cam.y, w._camTarget(), 0.5, 'camera glided back down exactly onto the fresh tower\'s target');
  assert.ok(of(ev, 'spawn').length >= 1);
  // gotoLevel jumps and emits levelUp; loops
  w.gotoLevel(5); const e2 = w.drainEvents(); assert.strictEqual(of(e2, 'levelUp')[0].level, 5);
  assert.strictEqual(w.zone, 1); assert.strictEqual(w.loop, 1); assert.strictEqual(w.goal, C.zones[1].goal + C.loopGoal);
});

test('levels: spring → summer → autumn → winter → spring (loop): zone keys, goals, harder each season and loop', () => {
  const w = mk('easy', 3);
  const keys = [], goals = [];
  for (let lv = 0; lv < 9; lv++) {
    assert.strictEqual(w.level, lv); assert.strictEqual(w.zone, lv % 4); assert.strictEqual(w.planet.key, ['spring', 'summer', 'autumn', 'winter'][lv % 4]);
    keys.push(w.planet.key); goals.push(w.goal);
    assert.strictEqual(w.lightTint, w.planet.key); assert.strictEqual(w.light, 1);
    assert.ok(w.planet.goldOmega > 0); assert.strictEqual(w.songIdx, 0, 'melody starts over');
    w.setTower(new Array(w.goal - 1).fill(0)); dropAt(w, 0);
    let guard = 0;
    while (w.level === lv && guard++ < 120 * 8) w.update(H);
    const ev = w.drainEvents(); assert.strictEqual(of(ev, 'levelUp').length, 1, 'level ' + lv);
    assert.strictEqual(w.goldList.filter(m => m.state === 'float').length, 0, 'fresh season: no golden note yet');
  }
  deq(keys, ['spring', 'summer', 'autumn', 'winter', 'spring', 'summer', 'autumn', 'winter', 'spring']);
  deq(C.zones.map(z => z.key), ['spring', 'summer', 'autumn', 'winter']); deq(C.zones.map(z => z.goal), [10, 12, 13, 15]);
  for (const z of C.zones) assert.ok(!('magnetEvery' in z));
  deq(goals.slice(0, 4), [10, 12, 13, 15]); deq(goals.slice(4, 8), [11, 13, 14, 16]);
  for (let z = 1; z < 4; z++) { assert.ok(C.zones[z].g > C.zones[z - 1].g); assert.ok(C.zones[z].swingW > C.zones[z - 1].swingW); }
  assert.strictEqual(w.loop, 2); assert.ok(w.planet.swingW > C.zones[0].swingW * C.difficulty.easy.swing);
});

test('game over at 0 hearts (after the tumble), input ignored afterwards', () => {
  const w = mk('normal'); w.hearts = 1;
  dropAt(w, 3 * w.held.w);
  const ev = []; for (let i = 0; i < 120 * 3; i++) { w.update(H); ev.push(...w.drainEvents()); }
  deq(types(ev).filter(t => ['miss', 'heartLost', 'gameOver'].includes(t)), ['miss', 'heartLost', 'gameOver']);
  assert.strictEqual(w.phase, 'over'); assert.strictEqual(w.hearts, 0);
  assert.strictEqual(w.drop(), false); run(w, 1); assert.strictEqual(w.stats.drops, 1);
  assert.strictEqual(mk('easy').hearts, C.difficulty.easy.hearts); assert.strictEqual(mk('hard').maxHearts, 3);
});

test('drop buffer: a press during settle (≤ 0.25 s before the spawn) drops the next crate; older presses are ignored', () => {
  const w = mk('normal'); dropAt(w, 0);
  let t = 0; while (w.phase !== 'settle') { w.update(H); t += H; }
  run(w, C.settleTime - 0.15); w.drop(); run(w, 0.3);
  assert.strictEqual(w.stats.drops, 2, 'buffered press used');
  const v = mk('normal'); dropAt(v, 0);
  while (v.phase !== 'settle') v.update(H);
  v.drop(); run(v, C.settleTime + 0.2);
  assert.strictEqual(v.stats.drops, 1, 'stale press ignored'); assert.ok(v.held);
});

test('sway: damped spring — kicked by off-centre landings, decays, never overshoots wildly', () => {
  const w = mk('hard'); w.setTower([0, 0, 0, 0, 0]);
  w.tower.swayV = 150;
  const peaks = []; let last = 0, lastV = 1, maxAbs = 0;
  for (let i = 0; i < 120 * 6; i++) {
    w.update(H);
    const s = w.tower.sway; maxAbs = Math.max(maxAbs, Math.abs(s));
    if (Math.sign(w.tower.swayV) !== Math.sign(lastV)) peaks.push(Math.abs(s));
    lastV = w.tower.swayV; last = s;
  }
  assert.ok(maxAbs <= C.swayMax * w.layout.unit + 1e-9);
  assert.ok(peaks.length >= 3);
  for (let i = 1; i < peaks.length; i++) assert.ok(peaks[i] < peaks[i - 1] * 0.45, 'each swing smaller ' + peaks.map(p => p.toFixed(1)));
  assert.ok(Math.abs(last) < 0.5, 'settles');
  // swayOffset shape and lerp
  w.tower.sway = 20; w.tower.prevSway = 10;
  near(w.swayOffset(w.tower.topY), 20, 1e-9); near(w.swayOffset(w.layout.groundY), 0, 1e-9);
  const mid = w.layout.groundY - w.tower.height / 2; near(w.swayOffset(mid), 20 * Math.pow(0.5, 1.5), 1e-9);
  near(w.swayOffsetLerp(w.tower.topY, 0.5), 15, 1e-9);
});

// ---------- layout changes / camera ----------
test('setLayout: 960×540 → 560×1000 → 1280×540 re-anchors tower, gondola, notes, golden note and camera', () => {
  const w = mk('normal', 7);
  w.setTower([0, 20, 10, -10, 0, 15, 5]); w.goldList.length = 0; w.spawnGold();
  assert.strictEqual(w.goldList.length, 1);
  const rel = (W) => W.tower.list.map(c => [(c.x - W.layout.cx) / W.layout.unit, (W.layout.groundY - c.y) / W.layout.unit, c.w / W.layout.unit]);
  const r0 = rel(w);
  for (const [W, Hh] of [[560, 1000], [1280, 540], [960, 540]]) {
    w.setLayout(W, Hh);
    const L = w.layout; assert.strictEqual(L.width, W); assert.strictEqual(L.height, Hh);
    const r = rel(w);
    for (let i = 0; i < r.length; i++) for (let k = 0; k < 3; k++) near(r[i][k], r0[i][k], 1e-9, W + 'x' + Hh + ' crate ' + i);
    near(w.base.x, L.cx, 1e-9); near(w.base.top, L.groundY - 0.64 * L.unit + 0.04 * L.unit, 1e-9);
    assert.ok(w.tower.topY - w.cam.y >= L.topLine - 1e-6, 'top below topLine');
    assert.ok(w.cam.y <= 0);
    near(w.saucer.y - w.cam.y, L.saucerScreenY, 0.05 * L.unit);
    assert.ok(Math.abs(w.saucer.x - L.cx) <= L.swingA + 1e-6);
    for (const c of w.appleList) assert.ok(c.x >= 0 && c.x <= W);
    for (const m of w.goldList) { assert.ok(m.x >= 0 && m.x <= W); near(m.r, C.gold.r * L.unit, 1e-6); assert.ok(m.y < w.tower.topY, 'above the top'); }
    run(w, 1);
  }
  // still plays after resizing
  noGold(w); dropAt(w, 0); const ev = resolve(w); assert.ok(of(ev, 'perfect').length === 1);
});

test('camera: critically damped, keeps the tower top at or below topLine, returns to the ground in a new season', () => {
  for (const [W, Hh] of [[960, 540], [560, 1000], [720, 1600]]) {
    const r = playBot('normal', 2, 1, 70, { w: W, h: Hh, camCheck: true });
    assert.strictEqual(r.camBad, 0, W + 'x' + Hh);
    assert.ok(r.w.level >= 1);
  }
  // no overshoot: after a tall tower appears the camera approaches monotonically
  const w = mk('normal'); w.setTower(new Array(8).fill(0)); w.cam.y = 0; w.cam.v = 0;
  let prev = 0, mono = true; for (let i = 0; i < 400; i++) { w.update(H); if (w.cam.y > prev + 1e-9) mono = false; prev = w.cam.y; }
  assert.ok(mono); near(w.cam.y, w._camTarget(), 0.5);
});

// ---------- melody index (DESIGN §6.1) ----------
test('melody: land.note = blocks that stayed before it in this level (0, 1, 2 …); a miss does not advance it; resets per level', () => {
  const w = noGold(mk('normal', 4)); w.planet.appleChance = 0;
  const notes = [];
  const step = (dx) => { dropAt(w, dx); const ev = resolve(w); for (const e of of(ev, 'land')) notes.push([e.stay, e.note]); return ev; };
  step(0); step(0.3 * w.held.w); step(3 * w.held.w); step(0.72 * w.held.w); step(0);
  deq(notes, [[true, 0], [true, 1], [false, -1], [true, 2]], 'stay 0, stay 1, (air miss: no land), pivot miss −1, stay 2');
  assert.strictEqual(w.songIdx, 3); assert.strictEqual(w.getState().songIdx, 3);
  assert.strictEqual(w.tower.list[2].note, 2); assert.strictEqual(w.getState().crates.find(c => c.state === 'placed').note, 0);
  // perfect landings carry it too; a new level starts over at 0
  const g = noGold(mk('normal', 1)); g.setTower(new Array(g.goal - 1).fill(0)); dropAt(g, 0);
  const ev = run(g, 6); const lands = of(ev, 'land'); assert.strictEqual(lands[0].note, 0, 'setTower blocks are not counted (they never "stayed")');
  assert.strictEqual(g.level, 1); assert.strictEqual(g.songIdx, 0);
  dropAt(g, 0); const e2 = of(resolve(g), 'land')[0]; assert.strictEqual(e2.note, 0); assert.ok(e2.perfect && e2.stay);
});

// ---------- the golden note (DESIGN §6.1) ----------
test('golden note: deterministic per seed, cadence 6–8 placed blocks (Easy 4–6, Hard 7–9), never on the first 2 blocks, ≤ 1 alive', () => {
  const sim = (seed, diff) => {
    const w = mk(diff || 'normal', seed); w.planet.appleChance = 0; const spawns = [], gaps = [];
    let lastPlaced = 0, maxAlive = 0;
    for (let i = 0; i < 40 && w.phase !== 'over'; i++) {
      for (const gg of w.goldList) gg.x = gg.ax = w.layout.cx + w.layout.swingA * 0.95;   // keep it out of reach: pure cadence
      dropAt(w, 0); const ev = resolve(w, 10);
      for (const e of ev) if (e.type === 'goldSpawn') {
        spawns.push([w.level, w.placed, Math.round(e.x), Math.round(e.y)]);
        assert.ok(w.placed >= C.gold.noFirst, 'not on the first 2 blocks (placed ' + w.placed + ')');
      }
      maxAlive = Math.max(maxAlive, w.goldList.filter(g => g.state === 'float').length);
      if (w.phase === 'goal') run(w, 5);
    }
    return { spawns, maxAlive, w };
  };
  const a = sim(4), b = sim(4), c = sim(9);
  deq(a.spawns, b.spawns, 'same seed → same golden notes'); assert.notDeepStrictEqual(a.spawns, c.spawns);
  assert.ok(a.spawns.length >= 3, 'spawns ' + a.spawns.length); assert.strictEqual(a.maxAlive, 1);
  // cadence: _goldNext is always within the scaled range
  for (const [d, lo, hi] of [['easy', 6, 8], ['normal', 6, 8], ['hard', 7, 9]]) {
    const w = mk(d, 3), seen = new Set();
    for (let i = 0; i < 300; i++) { const n = w._goldEvery(); seen.add(n); assert.ok(n >= lo && n <= hi, d + ' ' + n); }
    assert.strictEqual(seen.size, hi - lo + 1, d + ' all values');
  }
  // the first golden note of spring on Normal comes when the 6th–8th block is placed (life 2 → gaps ≥ 8 between)
  const first = a.spawns[0]; assert.ok(first[0] === 0 && first[1] >= 6 && first[1] <= 8, 'first at ' + first);
  // gold has its own RNG stream: spawning one never draws from the main (block/note) stream
  const rs = mk('normal', 12); rs.appleList.length = 0; const st0 = rs.rng.state, gs0 = rs.grng.state;
  assert.ok(rs.spawnGold()); assert.strictEqual(rs.rng.state, st0); assert.notStrictEqual(rs.grng.state, gs0);
  // different-seed / same-state determinism of whole games incl. gold (bot play)
  const g1 = playBot('normal', 21, 0.8, 120).w.getState(), g2 = playBot('normal', 21, 0.8, 120).w.getState();
  deq(g1, g2); assert.ok(g1.stats.goldSpawns >= 1, 'gold in a 2-min game'); assert.ok('goldList' in g1 && 'golds' in g1 && 'songIdx' in g1);
});

test('golden note: figure-8 motion within Ax/Ay of the anchor, banks into its turns (rot ∝ vx), smooth, follows the tower up', () => {
  for (const diff of ['easy', 'normal']) {
    const w = noGold(mk(diff, 5)); w.planet.appleChance = 0; w.setTower([0, 0, 0]);
    const g = w.spawnGold(); assert.ok(g && g.state === 'float');
    for (const k of ['id', 'x', 'y', 'prevX', 'prevY', 'ax', 'ay', 'r', 't', 'ph', 'rot', 'life', 'state', 'fade']) assert.ok(k in g, k);
    const U = w.layout.unit, Ax = C.gold.Ax * U, Ay = C.gold.Ay * U;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, agree = 0, n = 0, maxStep = 0, px = g.x, py = g.y, crossY = [];
    const T = C.gold.period / C.difficulty[diff].goldSpeed, steps = Math.round(T * 120);
    for (let i = 0; i < steps; i++) {
      w.update(H);
      const dx = g.x - g.ax, dy = g.y - g.ay;
      assert.ok(Math.abs(dx) <= Ax + 1e-6 && Math.abs(dy) <= Ay + 1e-6, 'in bounds');
      minX = Math.min(minX, dx); maxX = Math.max(maxX, dx); minY = Math.min(minY, dy); maxY = Math.max(maxY, dy);
      const vx = (g.x - g.prevX) / H; if (Math.abs(vx) > 5) { n++; if (Math.sign(vx) === Math.sign(g.rot)) agree++; }
      assert.ok(Math.abs(g.rot) <= C.gold.bank + 1e-9);
      maxStep = Math.max(maxStep, Math.hypot(g.x - px, g.y - py)); px = g.x; py = g.y;
      if (Math.abs(dx) < 0.5) crossY.push(Math.round(dy));
    }
    near(maxX, Ax, 0.5); near(minX, -Ax, 0.5); near(maxY, Ay, 0.5); near(minY, -Ay, 0.5);
    assert.ok(agree / n > 0.98, 'banks into the flight ' + agree + '/' + n);
    assert.ok(maxStep < 0.02 * U, diff + ' smooth ' + maxStep.toFixed(2));
    assert.ok(crossY.every(v => Math.abs(v) < 1.5), 'a figure-8: crosses the anchor height at the middle');
    // Easy loops slower
    if (diff === 'easy') near(w.planet.goldOmega, 2 * Math.PI / C.gold.period * 0.7, 1e-9);
    // follows the tower up: anchor tracks the camera target
    const sy = g.ay - w._camTarget(); w.setTower([0, 0, 0, 0, 0, 0, 0]); run(w, 2);
    near(g.ay - w._camTarget(), sy, 0.5, 'anchor stays in the band'); assert.ok(g.y < w.tower.topY - g.r + 1e-6);
  }
  // spawn positions: anchor in the note band, figure-8 inside the swing, 65 % over the drop path
  let onPath = 0, N = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const w = noGold(mk('normal', seed)); w.setTower([0, 0, 0]); w._goldNext = 0; w._goldN = 0; w.appleList.length = 0;
    const g = w._spawnGold(false); if (!g) continue; N++;
    const band = w._appleBand(), L = w.layout;
    assert.ok(g.sy >= band.top - 1e-6 && g.sy <= Math.max(band.top + C.gold.Ay * L.unit, band.bot) + 1e-6, 'band');
    assert.ok(g.ax - C.gold.Ax * L.unit >= L.cx - L.swingA - 1e-6 && g.ax + C.gold.Ax * L.unit <= L.cx + L.swingA + 1e-6, 'inside the swing');
    if (Math.abs(g.ax - w.tower.topX) <= C.gold.pathW * w.held.w + 1e-6) onPath++;
    else assert.ok(Math.abs(g.ax - w.tower.topX) >= C.gold.offMin * w.held.w - 1e-6 || Math.abs(Math.abs(g.ax - L.cx) - (L.swingA - C.gold.Ax * L.unit)) < 1e-6, 'off-path ones sit beside the path');
  }
  assert.ok(N >= 55 && onPath / N > 0.35 && onPath / N < 0.65, 'on path ' + onPath + '/' + N);
});

test('golden note: a falling block that overlaps it catches it → +25, +5 notes, stats.golds; gold event BEFORE pie; caught zips up and fades', () => {
  const w = noGold(mk('normal', 2)); w.planet.appleChance = 0; w.appleList.length = 0; w.setTower([0, 0]);
  w.hearts = 2; w.pieApples = 7;
  const g = w.spawnGold(); g.ax = w.tower.topX; w.drainEvents();
  const s0 = w.score; dropAt(w, 0);
  const ev = resolve(w);
  const ts = types(ev).filter(t => ['gold', 'pie', 'land'].includes(t));
  deq(ts, ['gold', 'pie', 'land'], types(ev).join(','));
  const ge = of(ev, 'gold')[0]; assert.strictEqual(ge.points, 25); assert.strictEqual(ge.notes, 5); assert.strictEqual(ge.total, 5); assert.ok(isFinite(ge.x) && isFinite(ge.y));
  assert.strictEqual(w.apples, 5); assert.strictEqual(w.pieApples, 2, '7 + 5 = 12 → one Encore, 2 carried'); assert.strictEqual(w.hearts, 3);
  assert.strictEqual(w.golds, 1); assert.strictEqual(w.stats.golds, 1); assert.strictEqual(w.getState().golds, 1);
  assert.strictEqual(w.score, s0 + 25 + 10 + 10, 'gold + place + perfect ×1');
  assert.ok(!w.goldList.includes(g), 'removed after the caught animation');
  // caught animation: state 'caught', rises, fade 1 → 0 over caughtTime
  const q = noGold(mk('normal', 2)); q.planet.appleChance = 0; q.setTower([0, 0]);
  const g2 = q.spawnGold(); g2.ax = q.tower.topX; dropAt(q, 0);
  const track = []; for (let i = 0; i < 120 && q.phase !== 'swing'; i++) { q.update(H); if (g2.state === 'caught') track.push([g2.y, g2.fade]); }
  assert.ok(track.length >= 0.3 * 120 && track.length <= 0.36 * 120 + 2, 'caught for ≈ 0.35 s: ' + track.length);
  for (let i = 1; i < track.length; i++) { assert.ok(track[i][0] <= track[i - 1][0] + 1e-9, 'zips up'); assert.ok(track[i][1] <= track[i - 1][1] + 1e-9, 'fades'); }
  near(g2.y0 - track[track.length - 1][0], C.gold.caughtUp * q.layout.unit, 1);
  // a block that passes far from it does not catch it
  const f = noGold(mk('normal', 2)); f.planet.appleChance = 0; f.setTower([0, 0]); const g3 = f.spawnGold(); g3.ax = f.layout.cx + f.layout.swingA - C.gold.Ax * f.layout.unit;
  dropAt(f, 0); assert.strictEqual(of(resolve(f), 'gold').length, 0); assert.strictEqual(g3.state, 'float');
  // predictLanding knows: gold true for a drop that will catch it
  const p = noGold(mk('normal', 2)); p.planet.appleChance = 0; p.setTower([0, 0]); const g4 = p.spawnGold(); g4.ax = p.tower.topX;
  p.held.x = p.tower.topX; p.held.hvx = 0; p.saucer.vx = 0; const pl = p.predictLanding(); assert.strictEqual(pl.gold, true);
});

test('golden note: uncaught, it leaves after 2 new blocks (goldGone at the start), floats up 1 unit while fading 0.8 s; leaves at the goal too', () => {
  const w = noGold(mk('normal', 2)); w.planet.appleChance = 0; w.setTower([0, 0]);
  const g = w.spawnGold(); g.ax = w.layout.cx + w.layout.swingA - C.gold.Ax * w.layout.unit; w.drainEvents();
  const ev = [];
  dropAt(w, 0); ev.push(...resolve(w)); assert.strictEqual(g.state, 'float'); assert.strictEqual(g.life, 1);
  dropAt(w, 0); const e2 = resolve(w); ev.push(...e2);
  const gg = of(ev, 'goldGone'); assert.strictEqual(gg.length, 1); assert.strictEqual(gg[0].gold, g);
  assert.ok(g.state === 'leaving' || g.state === 'gone'); assert.strictEqual(w.stats.goldGone, 1);
  const y0 = g.y0, track = [];
  for (let i = 0; i < 130; i++) { w.update(H); if (g.state === 'leaving') track.push([g.y - (g.y0 + C.gold.Ay * w.layout.unit * Math.sin(2 * g.th)), g.fade]); }
  assert.ok(track.length > 0.7 * 120 && track.length <= 0.8 * 120 + 1, 'fades for 0.8 s: ' + track.length);
  near(track[track.length - 1][0], -C.gold.leaveUp * w.layout.unit, 2, 'floats up 1 unit');
  for (let i = 1; i < track.length; i++) assert.ok(track[i][1] <= track[i - 1][1] + 1e-9);
  assert.ok(!w.goldList.includes(g)); assert.ok(isFinite(y0));
  assert.strictEqual(w.hearts, 3, 'no penalty');
  // the goal makes a floating golden note leave
  const q = noGold(mk('normal', 1)); q.setTower(new Array(q.goal - 1).fill(0)); const gq = q.spawnGold();
  gq.ax = q.layout.cx + q.layout.swingA - C.gold.Ax * q.layout.unit; dropAt(q, 0);
  const eq = run(q, 1.2); assert.strictEqual(of(eq, 'goldGone').length, 1); assert.strictEqual(q.phase, 'goal');
  // spawnGold refuses a second one while one floats
  const s = mk('normal', 3); assert.ok(s.spawnGold()); assert.strictEqual(s.spawnGold(), null);
  // goldSpawn event fields
  const s2 = mk('normal', 3); s2.drainEvents(); s2.spawnGold(); const sp = of(s2.drainEvents(), 'goldSpawn')[0]; assert.ok(sp && isFinite(sp.x) && isFinite(sp.y) && sp.gold);
});

test('golden note and notes keep their distance (minGap along the figure-8 path)', () => {
  let checked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const w = mk('easy', seed); const bot = new BCC.Bot(w, { skill: 0.9, seed });
    for (let i = 0; i < 60 * 90 && w.phase !== 'over'; i++) {
      bot.step(1 / 60); w.update(1 / 60); w.drainEvents();
      const g = w.goldList.find(q => q.state === 'float'); if (!g) continue;
      for (const a of w.appleList) if (a.state === 'float' && a.t < 0.02) {
        const dx = Math.max(0, Math.abs(a.x - g.ax) - C.gold.Ax * w.layout.unit);
        assert.ok(Math.hypot(dx, a.sy - g.sy) >= C.apples.minGap * w.layout.unit - 1e-6, 'gap'); checked++;
      }
    }
  }
  assert.ok(checked > 5, 'checked ' + checked);
});

// ---------- weather ----------
test('weather: bounded particles for every season and size, allowed sprites + fields, front ambient avoids the tower column', () => {
  const sizes = [[960, 540], [560, 1000], [720, 1600], [1280, 540], [1366, 1024], [390, 844]];
  const SPR = new Set(['star', 'sparkle', 'puff', 'heart', 'spark', 'crumb', 'petal', 'bubble', 'leaf', 'snow', 'goldspark', 'notep']);
  deq([...SPR].sort(), BCC.Weather.SPRITES.slice().sort());
  const KINDS = ['land', 'perfect', 'miss', 'apple', 'pie', 'goal', 'gold', 'goldGone'];
  for (const [W, Hh] of sizes) {
    const L = BCC.World.computeLayout(W, Hh);
    const wx = new BCC.Weather({ width: W, height: Hh, seed: 3 });
    for (let z = 0; z < 4; z++) {
      wx.setLevel(z, { instant: z === 0 });
      const spr = new Set(); let maxP = 0, cam = 0, pops = 0; const tints = new Set();
      for (let i = 0; i < 60 * 14; i++) {
        cam -= 0.8;                                                // camera rising
        if (i % 6 === 0) wx.burst(KINDS[(i / 6) % KINDS.length], L.cx, L.groundY - 200 + cam);
        wx.update(1 / 60, cam);
        maxP = Math.max(maxP, wx.particles.length);
        for (const p of wx.particles) {
          spr.add(p.sprite);
          assert.ok(SPR.has(p.sprite), 'sprite name ' + p.sprite);
          if (p.kind === 'pop') pops++;
          if (p.tint) tints.add(p.tint);
          if (p.kind === 'burst') assert.strictEqual(p.world, true); else assert.ok(!p.world);
          if (p.layer === 'front' && p.kind !== 'burst') {
            assert.ok(Math.abs(p.x - L.cx) >= 1.6 * L.unit - 1e-6, W + 'x' + Hh + ' zone ' + z + ' ' + p.kind + ' in the column at ' + p.x.toFixed(0));
          }
          assert.ok(p.alpha >= 0 && p.alpha <= 1.0001 && isFinite(p.x) && isFinite(p.y) && isFinite(p.rot) && p.size > 0);
          for (const k of ['sprite', 'x', 'y', 'size', 'rot', 'flipX', 'alpha', 'layer', 'glow', 'tint', 'world']) assert.ok(k in p, k);
        }
      }
      assert.ok(maxP < 140, 'cap ' + maxP);
      const want = [['petal', 'sparkle'], ['bubble', 'sparkle'], ['leaf'], ['snow', 'star']][z];
      for (const s2 of want) assert.ok(spr.has(s2), W + 'x' + Hh + ' zone ' + z + ' has ' + s2);
      for (const s2 of ['puff', 'crumb', 'goldspark', 'notep', 'star', 'heart']) assert.ok(spr.has(s2), 'burst sprite ' + s2);
      if (z === 1) assert.ok(pops > 0, 'bubbles pop');
      if (z === 2) assert.ok(tints.size >= 4, 'leaf tints ' + tints.size);
      assert.ok(wx.ambient.tint);
      const amb = wx.particles.filter(p => !['burst', 'pop'].includes(p.kind) && !p.dying);
      assert.ok(amb.length >= 15, 'ambient present ' + amb.length);
      assert.ok(amb.filter(p => p.layer === 'front').length > 0, 'some front particles zone ' + z);
      const other = ['petal', 'bubble', 'leaf', 'snow'].filter((k, i) => i !== z);
      assert.ok(!amb.some(p => other.includes(p.kind)), 'only this season\'s ambient');
    }
    wx.resize(W === 960 ? 560 : 960, 1200); wx.update(1 / 60, 0);
    assert.ok(wx.particles.length < 140);
  }
  // raw bursts still work; presets return their count; tint option
  const wx = new BCC.Weather({ seed: 1 }); assert.ok(wx.burst('spark', 100, 100, 5, { glow: true }) === 5);
  assert.ok(wx.burst('apple', 100, 100, { tint: '#ff6fa5' }) >= 5); assert.ok(wx.particles.some(p => p.sprite === 'notep' && p.tint === '#ff6fa5'));
  // gold: a shower that falls with gravity and spins
  const g = new BCC.Weather({ seed: 2 }); g.setLevel(3, { instant: true }); assert.ok(g.burst('gold', 300, 300) >= 18);
  const gs = g.particles.filter(p => p.sprite === 'goldspark'); assert.ok(gs.length >= 18 && gs.every(p => p.glow && p.g > 0));
  assert.ok(gs.filter(p => p.vy < 0).length > 0.7 * gs.length, 'bursts upward first');
  for (let i = 0; i < 40; i++) g.update(1 / 60, 0);
  assert.ok(gs.filter(p => p.vy > 0).length > 0.5 * gs.length, 'then falls'); assert.ok(gs.some(p => Math.abs(p.spin) > 3), 'spins');
  assert.ok(g.burst('goldGone', 300, 300) >= 4);
});

test('weather motion: petals bank with their sway, bubbles rise + wobble + pop, leaves swing like pendulums (+ gusts), snow by depth, stars twinkle', () => {
  const wx = new BCC.Weather({ width: 960, height: 540, seed: 5 });
  const dt = 1 / 60;
  // spring: falls near its terminal speed; rot − rot0 follows the sway velocity (cos φ)
  wx.setLevel(0, { instant: true });
  const pt = wx.particles.find(p => p.kind === 'petal'); const y0 = pt.by; let agree = 0, n = 0, maxStep = 0, px = pt.x, py = pt.y;
  for (let i = 0; i < 180; i++) {
    const x0 = pt.x, b0 = pt.bx; wx.update(dt, 0);
    const v = (pt.x - x0) - (pt.bx - b0); if (Math.abs(v) > 0.05) { n++; if (Math.sign(v) === Math.sign(pt.rot - pt.rot0)) agree++; }
    if (pt.by > y0) maxStep = Math.max(maxStep, Math.hypot(pt.x - px, pt.y - py)); px = pt.x; py = pt.y;
  }
  assert.ok(pt.by > y0 + 40 || pt.by < y0, 'falls'); assert.ok(n > 60 && agree / n > 0.95, 'banks with the sway ' + agree + '/' + n);
  near(pt.vy, pt.vt, 0.05 * pt.vt, 'terminal speed');
  assert.ok(maxStep < 4, 'smooth ' + maxStep.toFixed(2));
  assert.ok(wx.particles.filter(p => p.kind === 'twinkle').length >= 5);
  // summer: bubbles rise, wobble, and pop (then are replaced)
  wx.setLevel(1, { instant: true });
  const bb = wx.particles.find(p => p.kind === 'bubble' && p.by > 300); const by0 = bb.by; const xs = [];
  for (let i = 0; i < 90; i++) { wx.update(dt, 0); if (wx.particles.includes(bb)) xs.push(bb.x - bb.bx); }
  assert.ok(!wx.particles.includes(bb) || bb.by < by0 - 20, 'rises');
  assert.ok(Math.max(...xs) - Math.min(...xs) > 4, 'wobbles');
  let popped = 0; for (let i = 0; i < 600; i++) { wx.update(dt, 0); popped += wx.particles.filter(p => p.kind === 'pop' && p.age <= dt + 1e-9).length; }
  assert.ok(popped > 10, 'pops ' + popped); assert.ok(wx.particles.filter(p => p.kind === 'bubble').length >= 20, 'refilled');
  // autumn: leaves lie along their arc (rot = atan(−2B sin φ / A)), lift at the swing ends, some tumble, gusts blow
  wx.setLevel(2, { instant: true });
  const lf = wx.particles.find(p => p.kind === 'leaf' && !p.tumble);
  let ok = 0, m = 0;
  for (let i = 0; i < 120; i++) { wx.update(dt, 0); m++; if (Math.abs(lf.rot - Math.atan2(-2 * lf.B * Math.sin(lf.ph), lf.A)) < 1e-9) ok++;
    const lift = lf.y - lf.by; assert.ok(Math.abs(lift - 0.5 * lf.B * Math.cos(2 * lf.ph)) < 1e-9); }
  assert.strictEqual(ok, m, 'rotation tied to the swing');
  assert.ok(wx.particles.some(p => p.kind === 'leaf' && p.tumble), 'some tumble');
  let maxWind = 0; for (let i = 0; i < 60 * 16; i++) { wx.update(dt, 0); maxWind = Math.max(maxWind, Math.abs(wx.wind)); }
  assert.ok(maxWind > 40, 'a gust within 16 s: ' + maxWind.toFixed(0));
  // winter: 3 depth bands; nearer = bigger, faster, brighter; stars high up
  wx.setLevel(3, { instant: true });
  const by = [0, 1, 2].map(b => wx.particles.filter(p => p.kind === 'snow' && p.band === b));
  assert.ok(by.every(l => l.length >= 5), 'bands ' + by.map(l => l.length));
  const avg = (l, f) => l.reduce((a, p) => a + f(p), 0) / l.length;
  for (const f of [p => p.size, p => p.vy, p => p.base]) assert.ok(avg(by[0], f) < avg(by[1], f) && avg(by[1], f) < avg(by[2], f));
  assert.ok(by[2].every(p => p.pref === 'front') && by[0].every(p => p.pref === 'back'));
  const st = wx.particles.filter(p => p.kind === 'starsky'); assert.ok(st.length >= 5 && st.every(p => p.y < 0.31 * 540 && p.sprite === 'star' && p.glow));
  let lo = 1, hi = 0; for (let i = 0; i < 600; i++) { wx.update(dt, 0); lo = Math.min(lo, st[0].alpha); hi = Math.max(hi, st[0].alpha); }
  assert.ok(hi - lo > 0.15, 'twinkles ' + lo.toFixed(2) + '..' + hi.toFixed(2));
});

// ---------- bot ----------
test('bot: skill 1 clears spring on every difficulty and survives long (perfect most of the time); goes for golden notes without missing', () => {
  for (const d of ['easy', 'normal', 'hard']) {
    const r = playBot(d, 3, 1, 240);
    assert.ok(r.firstLevel !== null && r.firstLevel < 60, d + ' cleared spring in ' + r.firstLevel);
    assert.ok(r.w.phase !== 'over', d + ' survives 4 min');
    assert.ok(r.w.level >= 4, d + ' level ' + r.w.level);
    assert.ok(r.w.stats.perfect / r.w.stats.drops > 0.8, d + ' perfect ' + r.w.stats.perfect + '/' + r.w.stats.drops);
    assert.ok(r.w.stats.golds >= 0.6 * r.w.stats.goldSpawns && r.w.stats.golds >= 3, d + ' golds ' + r.w.stats.golds + '/' + r.w.stats.goldSpawns);
    assert.strictEqual(r.w.stats.misses, 0, d + ' never misses for gold');
    assert.ok(r.bot.stats.goldHunts > 0 && !('magnetAims' in r.bot.stats));
  }
});

test('first level (spring) is easy: Easy + bot skill 0.35 (≈ a 6-year-old) clears it most of the time, in a casual pace; Normal bot 0.5 survives spring', () => {
  let clear = 0, sum = 0; const N = 20;
  for (let seed = 1; seed <= N; seed++) {
    const r = playBot('easy', seed, 0.35, 150);
    if (r.firstLevel !== null) { clear++; sum += r.firstLevel; }
  }
  assert.ok(clear >= 0.9 * N, 'cleared ' + clear + '/' + N);
  const avg = sum / clear;
  assert.ok(avg > 30 && avg < 90, 'avg ' + avg.toFixed(1));
  console.log('     (Easy spring, skill 0.35: cleared ' + clear + '/' + N + ', avg ' + avg.toFixed(1) + ' s)');
  let nc = 0; for (let seed = 1; seed <= 10; seed++) if (playBot('normal', seed, 0.5, 120).firstLevel !== null) nc++;
  assert.ok(nc >= 8, 'normal bot 0.5 cleared spring ' + nc + '/10');
  // skill matters: Normal is harder than Easy for the same player
  let missE = 0, dE = 0, missN = 0, dN = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const a = playBot('easy', seed, 0.5, 120).w, b = playBot('normal', seed, 0.5, 120).w;
    missE += a.stats.misses + a.stats.topples; dE += a.stats.drops; missN += b.stats.misses + b.stats.topples; dN += b.stats.drops;
  }
  assert.ok(missN / dN > missE / dE, 'normal harder');
});

// ---------- long run ----------
test('10 simulated minutes of bot play (+ weather) run in ≈2 s', () => {
  const t0 = Date.now();
  const r = playBot('easy', 11, 0.9, 600, { weather: true });
  const ms = Date.now() - t0;
  assert.ok(ms < 3000, 'took ' + ms + ' ms');
  assert.ok(r.t >= 599 || r.w.phase === 'over');
  assert.ok(r.maxP < 140); assert.strictEqual(r.lightBad, 0);
  assert.ok(r.w.level >= 6, 'level ' + r.w.level);
  for (const e of ['drop', 'land', 'perfect', 'lantern', 'apple', 'pie', 'goal', 'ghost', 'levelUp', 'spawn', 'goldSpawn', 'gold']) assert.ok(r.ev.includes(e), e);
  for (const e of r.ev) assert.ok(!/^magnet|applePull/.test(e), 'no magnet events: ' + e);
  const st = r.w.getState();
  assert.ok(st.stats.drops > 100 && st.score > 3000);
  console.log('     (10 min: ' + ms + ' ms, level ' + st.level + ', score ' + st.score + ', drops ' + st.stats.drops + ', apples ' + st.apples + ', pies ' + st.stats.pies + ', lanterns placed ' + st.stats.lanterns + ', golden notes ' + st.golds + '/' + st.stats.goldSpawns + ')');
});

// ---------- run ----------
let pass = 0, fail = 0;
for (const t of tests) {
  try { t.fn(); pass++; console.log('PASS ' + t.name); }
  catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
console.log('\n' + pass + '/' + tests.length + ' passed' + (fail ? ', ' + fail + ' FAILED' : ''));
process.exit(fail ? 1 : 0);
