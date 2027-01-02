#!/usr/bin/env node
// Mika's City Rocket — headless unit tests for rng / content / world / weather / bot (DESIGN §2, §5.1–5.5, docs/MECHANICS.md).
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
// (tests/unit/i18n_voice.test.js and isle_art.test.js are the other engineers' suites and run on their own.)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const KG = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const AGES = [3, 4, 5, 6, 7];
const C = KG.Content;
const CFG = KG.CONFIG;
const W_ = KG.World;
const J = v => JSON.parse(JSON.stringify(v));   // objects from the vm sandbox have other prototypes
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);
const fin = (...v) => v.every(Number.isFinite);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const STEP = 1 / 120;

// ---------- independent copies of the DESIGN tables (§2, §3, §5.1)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange'], ['red', 'orange']];
const S_BASE = { 3: 190, 4: 190, 5: 176, 6: 160, 7: 160 };
const OBJS = ['flower', 'umbrella', 'ball', 'can', 'boot'];   // garden §00: kite → can, drum → boot
/** (k flights, m isles) per age / round (DESIGN §5.1 = the base's rows × stones); chapter 0 round 0 = warm-up (2, 2); short = 2 flights × the age's isles. */
function wantKM(age, ri, level, short) {
  if (ri === 0 && level === 0) return [2, 2];
  const km = (age <= 3 ? [[2, 2], [2, 2], [3, 2], [3, 2]] : age === 4 ? (level === 0 ? [[2, 2], [2, 3], [3, 2], [3, 3]] : [[2, 2], [3, 2], [3, 3], [3, 3]])
    : age === 5 ? [[3, 2], [3, 3], [3, 3], [4, 3]] : [[3, 3], [4, 3], [4, 3], [4, 3]])[ri].slice();
  if (short && ri > 0) km[0] = 2;
  return km;
}
const AGE_MAX = { 3: [3, [2]], 4: [3, [2, 3]], 5: [4, [2, 3]], 6: [4, [2, 3]], 7: [4, [2, 3]] };   // the biggest k and the m values per age
const DESIGN_EVENTS = ['session', 'level', 'round', 'rise', 'ask', 'next', 'right', 'aim', 'launch', 'dock', 'sink', 'stone', 'count', 'homeBadge', 'garland',
  'finale', 'finaleLift', 'loop', 'homeLand', 'fireworks', 'roundDone', 'wipe', 'wrong', 'squish', 'soft', 'hint', 'assistArmed', 'assist', 'idle', 'pokeMika',
  'robin', 'robinTap', 'possum', 'possumTap', 'snowflakes', 'snowflakesTap', 'talk', 'talkAsk', 'talkResult', 'levelDone', 'sessionDone'];
const NON_POSITIONAL = ['session', 'talkAsk', 'talkResult', 'levelDone', 'sessionDone'];

/** CSS viewport + CSS safe-area insets → logical {W, H, ins} (short side 720). */
function dev(name, cw, ch, ci) {
  const { W, H } = W_.logicalSize(cw, ch), s = Math.min(W, H) / Math.min(cw, ch), ins = {};
  for (const k of ['top', 'right', 'bottom', 'left']) ins[k] = Math.round(((ci || {})[k] || 0) * s);
  return { W, H, ins, name };
}
// the device shapes of the task (iPhone / iPad both ways with their safe areas, the clamp extremes) + iPad 4:3 / mini / SE
const VIEWPORTS = [
  dev('iPhone 393×852 portrait (notch)', 393, 852, { top: 59, bottom: 34 }),
  dev('iPhone 852×393 landscape (notch)', 852, 393, { left: 59, right: 59, bottom: 21 }),
  dev('iPad 820×1180 portrait', 820, 1180, { top: 24, bottom: 20 }),
  dev('iPad 1180×820 landscape', 1180, 820, { top: 24, bottom: 20 }),
  { W: 1600, H: 720, ins: null, name: '1600×720' },
  { W: 720, H: 1600, ins: null, name: '720×1600' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: '960×720 (iPad 4:3) insets' },
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: '720×960 (iPad 4:3 portrait) insets' },
  dev('iPad mini 744×1133', 744, 1133, { top: 24, bottom: 20 }),
  dev('iPhone SE 667×375', 667, 375, {}),
  dev('iPhone SE 375×667', 375, 667, { top: 20 })
];
const SHAPES6 = VIEWPORTS.slice(0, 6);
const VP_PORT = VIEWPORTS[0], VP_LAND = VIEWPORTS[1], VP_IPAD = VIEWPORTS[3];
const ins0 = v => v.ins || { top: 0, right: 0, bottom: 0, left: 0 };

// ---------- helpers
function mkWorld(o) {
  o = o || {};
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [], nightSurprise: null }, o.config || {});
  const w = new KG.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
  const v = o.vp || VP_IPAD;
  w.setViewport(v.W, v.H, v.ins);
  return w;
}
/** Steps the world (dt) until pred(w) or maxT seconds; returns the events seen (also passed to onEv). */
function run(w, pred, maxT, onEv, dt) {
  dt = dt || 1 / 60;
  const evs = [];
  let t = 0;
  while (t < maxT) {
    if (pred && pred(w)) break;
    w.update(dt); t += dt;
    for (const e of w.drainEvents()) { evs.push(e); if (onEv) onEv(e); }
  }
  return evs;
}
const until = (w, pred, maxT, onEv, dt) => run(w, pred, maxT || 60, onEv, dt);
const wait = (w, T, onEv) => run(w, null, T, onEv);
function startTopic(w, topic, level) {
  w.newSession();
  if (topic) { w.levels = [topic, topic, topic, topic]; w.startLevel(level || 0); }
  w.drainEvents();
}
const inPlay = w => w.interactive && w.phase === 'play';
function toPlay(w, topic, level) { startTopic(w, topic, level); until(w, inPlay, 20); assert.ok(inPlay(w), 'reached play'); }
function tap(w, x, y) { const r = w.pointerDown(x, y); w.pointerUp(x, y); return r; }
function tapIsle(w, id) { const h = w.isleHit(id); assert.ok(h, 'isle ' + id + ' tappable'); return tap(w, h.x, h.y); }
function wrongOf(w) { return w.isles.find(m => m.flight === w.flight && !m.target && m.state === 'rest'); }
function skyPoint(w) {   // open sky away from every isle, stone and the rocket
  const L = w.layout, s = L.sky, rb = w.rocketBox();
  for (let y = s.y0 + 20; y < s.y1 - 10; y += 10) for (let x = s.x0 + 20; x < s.x1 - 20; x += 10) {
    if (x > rb.x - 10 && x < rb.x + rb.w + 10 && y > rb.y - 10 && y < rb.y + rb.h + 10) continue;
    if (w.isles.every(m => m.state === 'gone' || m.state === 'hidden' || Math.hypot(x - m.x, y - (m.y - CFG.hitLift * L.itemH * m.scale)) > L.hitR + 10)) return { x, y };
  }
  return null;
}
function overlap(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
/** Taps the target and flies (1/120 s frames); returns {dock, trace} where trace samples the flight. onStep(w, t) may act. */
function fly(w, opts) {
  opts = opts || {};
  const a = w.answer(); assert.ok(a && a.isle, 'an answer in play');
  const id = a.isle, m = w.isleById(id), ev = [];
  assert.strictEqual(tapIsle(w, id), 'isle');
  const start = { x: w.rocket.x, y: w.rocket.y, onPad: !w.rocket.on };
  const trace = { pts: [], events: ev, start, id, aimT: -1, launchT: -1, plan: null };
  let dock = null, t = 0;
  const onEv = e => { ev.push(e); if (e.type === 'dock') dock = e; if (e.type === 'launch') trace.launchT = t; };
  for (const e of w.drainEvents()) onEv(e);
  while (!dock && t < 6) {
    if (opts.onStep) opts.onStep(w, t);
    w.update(STEP); t += STEP;
    for (const e of w.drainEvents()) onEv(e);
    const r = w.rocket, F = w._fl;
    if (F && !trace.plan) trace.plan = F.plan;
    if (F) trace.pts.push({ t, x: r.x, y: r.y, rot: r.rot, vx: r.vx, vy: r.vy, speed: r.speed, rem: F.plan.len - W_.profS(F.plan.prof, F.t), state: r.state, W: w.layout.W, H: w.layout.H, plan: F.plan });
  }
  assert.ok(dock, 'docked');
  trace.isle = m;
  return { id, dock, trace };
}
/** Plays the current round to its roundDone with right taps only (1/60 s frames). */
function playRound(w, onEv) {
  const evs = [];
  for (let n = 0; n < 8 && w.state === 'round'; n++) {
    until(w, x => inPlay(x) || x.state !== 'round', 15, e => { evs.push(e); if (onEv) onEv(e); });
    if (!inPlay(w)) break;
    tapIsle(w, w._target().id);
    for (const e of w.drainEvents()) { evs.push(e); if (onEv) onEv(e); }
    until(w, x => x.phase !== 'aim' && x.phase !== 'flight', 6, e => { evs.push(e); if (onEv) onEv(e); });
  }
  until(w, x => x.state !== 'round', 20, e => { evs.push(e); if (onEv) onEv(e); });
  return evs;
}

// =====================================================================================================================  RNG / basics
test('rng: deterministic, ranges', () => {
  const a = new KG.RNG(42), b = new KG.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new KG.RNG('x');
  for (let i = 0; i < 1000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); }
  assert.strictEqual(new KG.RNG(7).fork(1).next(), new KG.RNG(7).fork(1).next());
});
test('logicalSize: short side 720, long side clamped 960..1600', () => {
  assert.deepStrictEqual(W_.logicalSize(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(W_.logicalSize(393, 852), { W: 720, H: 1561 });
  assert.deepStrictEqual(W_.logicalSize(1180, 820), { W: 1036, H: 720 });
  assert.deepStrictEqual(W_.logicalSize(820, 1180), { W: 720, H: 1036 });
  assert.deepStrictEqual(W_.logicalSize(1024, 768), { W: 960, H: 720 });
  assert.deepStrictEqual(W_.logicalSize(3000, 700), { W: 1600, H: 720 });
});

// =====================================================================================================================  layout
test('layout: DESIGN §2 fields — home (treehouse), sky, canopy line, pad, platform, vine + slots, sizes, on every viewport × age', () => {
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = W_.computeLayout(v.W, v.H, v.ins, {}, age, null), tag = `${v.name} age ${age}`;
    for (const f of ['W', 'H', 'ins', 'portrait', 'tall', 'phone', 'bubble', 'hud', 'play', 'home', 'sky', 'canopyY', 'pad', 'platform', 'vine', 'slots', 'vineBox',
      'mikaH', 'rocketH', 'rocketS', 'S', 'itemH', 'hitR', 'perch', 'liana']) assert.ok(L[f] !== undefined, tag + ': layout.' + f);
    const sk = L.phone && L.portrait ? 1.15 : 1;
    assert.ok(L.S <= Math.round(S_BASE[age] * sk) && L.S >= 140, tag + ' S ' + L.S);
    assert.ok(Math.abs(L.itemH - 0.55 * L.S) < 1e-9, tag + ' itemH');
    assert.ok(Math.abs(L.hitR - Math.max(0.75 * L.S * 0.85 + 14, L.phone ? 92 : 0)) < 1e-9, tag + ' hitR');
    assert.strictEqual(L.rocketH, L.phone ? 165 : 150);
    const ins = L.ins, yb = L.H - ins.bottom;
    if (L.portrait) {
      assert.ok(Math.abs(L.home.y0 - (yb - Math.round(280 * (L.tall ? 1.15 : 1)))) < 1e-9 && L.home.x0 === 0 && L.home.x1 === L.W, tag + ' home band');
      assert.ok(Math.abs(L.pad.x - (ins.left + 170)) < 1e-9 && Math.abs(L.pad.y - (yb - 80)) < 1e-9, tag + ' pad');
      assert.ok(Math.abs(L.canopyY - (L.home.y0 + 30)) < 1e-9, tag + ' canopy line');
      assert.ok(Math.abs(L.vine.x - (L.W - ins.right - 60)) < 1e-9 && Math.abs(L.vine.y0 - (L.home.y0 - 4 * (L.phone ? 70 : 56) - 70)) < 1e-9, tag + ' vine');
      assert.ok(L.sky.x0 === ins.left && L.sky.x1 === L.W - ins.right && L.sky.y1 === L.canopyY, tag + ' sky above the home band');
    } else {
      const hw = L.home.x1 - ins.left, k = hw / 272;
      assert.ok(hw >= 230 - 1e-9 && hw <= 272 + 1e-9, tag + ' home column');
      assert.ok(Math.abs(L.pad.x - (ins.left + 150 * k)) < 1e-9 && Math.abs(L.pad.y - (yb - 70)) < 1e-9, tag + ' pad');
      assert.ok(Math.abs(L.canopyY - (yb - 70)) < 1e-9, tag + ' canopy line');
      assert.ok(Math.abs(L.vine.x - (ins.left + 44 * k)) < 1e-9 && Math.abs(L.vine.y0 - (L.play.y0 + 6)) < 1e-9, tag + ' vine');
      assert.ok(L.sky.x0 === L.home.x1 && L.sky.x1 === L.W - ins.right && L.sky.y1 === L.canopyY, tag + ' sky right of the home column');
    }
    assert.ok(L.play.y0 >= L.bubble.y + L.bubble.h + 10 - 1e-9 && L.sky.y0 === L.play.y0, tag + ' play below the bubble');
    assert.ok(L.platform.x1 - L.platform.x0 >= 160 && L.platform.x0 < L.pad.x && L.platform.x1 > L.pad.x && L.platform.y === L.pad.y, tag + ' platform under the pad');
    assert.strictEqual(L.slots.length, 4);
    // fix round 2 (visual P2-3): phones hang bigger lanterns (64 × 80 on a 70 px pitch), tablets 48 × 60 on 56
    const lw = L.phone ? 64 : 48, lh = L.phone ? 80 : 60, pitch = L.phone ? 70 : 56;
    assert.ok(L.lanternW === lw && L.lanternH === lh && L.slotPitch === pitch, tag + ' lantern size ' + L.lanternW + '×' + L.lanternH);
    for (let j = 0; j < 4; j++) assert.ok(Math.abs(L.slots[j].y - (L.vine.y0 + 46 + pitch * j)) < 1e-9 && L.slots[j].x === L.vine.x, tag + ' slot ' + j);
    const vb = L.vineBox;
    assert.ok(vb.x <= L.vine.x - lw / 2 && vb.x + vb.w >= L.vine.x + lw / 2 && vb.y <= L.vine.y0 && vb.y + vb.h >= L.slots[3].y + lh, tag + ' vineBox holds the 4 lanterns');
    assert.ok(vb.x >= 0 && vb.x + vb.w <= L.W && vb.y + vb.h <= L.H - ins.bottom, tag + ' lanterns on screen');
    for (const K of L.keep) assert.ok(!overlap(vb, K), tag + ' the garland clear of the ' + K.kind);
    // the rocket parked on the pad: inside the home, on screen, clear of the garland and the bubble
    const rb = W_.rocketBoxAt(L, L.pad.x, L.pad.y, 0, 0);
    assert.ok(rb.x >= ins.left && rb.x + rb.w <= L.W - ins.right && rb.y >= L.play.y0 && rb.y + rb.h <= yb, tag + ' rocket on the pad on screen');
    assert.ok(L.portrait ? rb.y >= L.home.y0 : rb.x + rb.w <= L.home.x1, tag + ' rocket in the home');
    assert.ok(!overlap(rb, vb), tag + ' rocket clear of the garland');
    assert.ok(Math.abs(rb.h - 4 - L.rocketH) < 1e-6, tag + ' rocketH = nozzle → Mika\'s head');
    assert.ok(Math.abs(L.mikaH - 200 * L.mikaS) < 1e-9 && L.mikaS > 0 && L.rocketS > 0, tag + ' Mika scale');
    assert.ok(L.perch.x > ins.left && L.perch.x < L.W - ins.right && L.perch.y > L.play.y0 && L.perch.y < yb, tag + ' robin perch on screen');
    assert.ok(!overlap(L.perchBox, vb) && !overlap(L.perchBox, rb), tag + ' perch clear of the garland and the rocket');
  }
});
test('layout: isle homes of whole rounds (11 viewports × 5 ages × m 2–3 × k ≤ 4, stones accumulating × 40 seeds) — in the sky, never overlapping each other / stones / rocket / garland / bubble / HUD', () => {
  let n = 0, strict = 0, lenOk = 0;
  const per = [];
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = W_.computeLayout(v.W, v.H, v.ins, {}, age, null), [K, MS] = AGE_MAX[age], ins = L.ins;
    let nn = 0, ss = 0;
    for (const m of MS) for (let seed = 1; seed <= 40; seed++) {
      const rr = new KG.RNG(seed * 31 + m), tg = [0, 1, 2, 3].map(() => rr.int(0, m - 1));
      const R = { k: K, m, seed: seed * 977 + 13, targets: tg }, RH = W_.roundHomes(L, R, {}), tag = `${v.name} age ${age} m ${m} seed ${seed}`;
      assert.strictEqual(RH.length, K);
      const stones = [];
      let start = { x: L.pad.x, y: L.pad.y };
      RH.forEach((F, j) => {
        const lv = F.relax, Rx = CFG.relax[Math.min(lv, 2)], t2 = tag + ' flight ' + j + ' (relax ' + lv + ')';
        assert.ok(lv <= 2, t2 + ' never a forced placement');
        assert.strictEqual(F.homes.length, m);
        assert.ok(Math.abs(F.start.x - start.x) < 1e-9 && Math.abs(F.start.y - start.y) < 1e-9, t2 + ' chained from the last stop');
        const rocket = W_.rocketBoxAt(L, start.x, start.y, 0, 0), feet = F.homes.map(p => W_.isleFoot(L, p.x, p.y));
        F.homes.forEach((p, i) => {
          const b = feet[i];
          assert.ok(fin(p.x, p.y), t2);
          assert.ok(b.x >= ins.left + Rx.edge - 1e-9 && b.x + b.w <= L.W - ins.right - Rx.edge + 1e-9 && b.y >= ins.top + Rx.edge - 1e-9, t2 + ' inside the screen edges');
          assert.ok(b.y >= L.sky.y0 - 1e-9, t2 + ' inside the sky rect (below the bubble band)');
          assert.ok(b.y + b.h <= L.canopyY - Rx.canopy + 1e-9, t2 + ' above the canopy line');
          if (!L.portrait) assert.ok(b.x >= L.home.x1 + Rx.edge - 1e-9, t2 + ' right of the home column');
          for (const Kp of L.keep) assert.ok(W_.boxGap(b, Kp) >= Rx.keep - 1e-9, t2 + ' clear of the ' + Kp.kind);
          assert.ok(W_.boxGap(b, L.vineBox) >= Rx.vine - 1e-9, t2 + ' clear of the garland');
          assert.ok(W_.boxGap(b, rocket) >= Rx.obst - 1e-9, t2 + ' clear of the rocket where it sits');
          for (const s of stones) assert.ok(W_.boxGap(b, s) >= Rx.obst - 1e-9, t2 + ' clear of the stones');
          for (let q = i + 1; q < m; q++) {
            const hp = W_.hitPt(L, p.x, p.y), hq = W_.hitPt(L, F.homes[q].x, F.homes[q].y);
            const rr = F.homes.relax >= CFG.relax.length - 1 ? W_.sepR(L, CFG) : L.hitR;   // garden: the last relax level spaces by the city circle (sepK); taps go to the nearest flower
            assert.ok(Math.hypot(hp.x - hq.x, hp.y - hq.y) >= 2 * rr + Rx.gap - 1e-6, t2 + ' hit circles apart');
            assert.ok(!overlap(b, feet[q]), t2 + ' footprints never overlap');
          }
        });
        if (lv === 0) { strict++; ss++; }
        if (F.homes.len) lenOk++;
        n++; nn++;
        const T = F.homes[F.ti];
        stones.push(W_.stoneFoot(L, T.x, T.y));
        start = F.land;
      });
      assert.deepStrictEqual(W_.roundHomes(L, R, {}), RH, tag + ' deterministic');
    }
    per.push([v.name, age, ss / nn]);
    // garden: the wide petals (visK 0.82) squeeze iPad portrait at ages 5–7 (iPad mini 720×960 portrait ≈ 70 %); relax levels still keep footprints and hit circles apart
    assert.ok(ss / nn >= (v.W * v.H <= 720 * 1040 && v.H > v.W ? 0.65 : 0.8), `${v.name} age ${age}: strict rules hold in ${(100 * ss / nn).toFixed(0)} % of flights`);
  }
  assert.ok(strict / n >= 0.97, 'strict overall ' + (100 * strict / n).toFixed(1) + ' %');
  console.log(`    ${n} flights: strict ${(100 * strict / n).toFixed(1)} %, flight length 200–900 px kept in ${(100 * lenOk / n).toFixed(1)} %; lowest: ` +
    per.sort((a, b) => a[2] - b[2]).slice(0, 3).map(p => `${p[0]} age ${p[1]} ${(100 * p[2]).toFixed(0)} %`).join(', '));
});
test('layout: the right isle\'s place varies (not always nearest / farthest from the rocket); homes vary by seed; a hudKeep box pushes isles', () => {
  const L = W_.computeLayout(1036, 720, { top: 18, bottom: 14 }, {}, 4, null);
  const rank = new Set(), keys = new Set();
  for (let s = 1; s <= 60; s++) {
    const r = C.makeRound('colors', { age: 4, rng: new KG.RNG(s), roundIndex: 2 }), tg = r.launches.map(row => row.findIndex(q => q.target));
    const RH = W_.roundHomes(L, { k: r.k, m: r.m, seed: r.seed, targets: tg }, {}), H = RH[0].homes;
    const d = H.map(p => Math.hypot(p.x - L.pad.x, p.y - L.pad.y)), sorted = d.slice().sort((a, b) => a - b);
    rank.add(sorted.indexOf(d[tg[0]])); keys.add(JSON.stringify(H.map(p => [Math.round(p.x / 40), Math.round(p.y / 40)])));
  }
  assert.ok(rank.size >= 2, 'target distance rank varies: ' + [...rank]);
  assert.ok(keys.size > 30, 'home sets vary: ' + keys.size);
  const v = VIEWPORTS[3], hk = [{ x: v.W - v.ins.right - 300, y: 0, w: 300, h: 260 }], L2 = W_.computeLayout(v.W, v.H, v.ins, {}, 4, hk);
  for (let s = 1; s < 20; s++) W_.isleHomes(L2, 3, s, {}).forEach(p => { for (const K of L2.keep) assert.ok(W_.boxGap(W_.isleFoot(L2, p.x, p.y), K) >= 10 - 1e-9, 'clear of hudKeep'); });
});

// =====================================================================================================================  content
const POOL_TOPICS = AGES.flatMap(a => KG.AGE_POOLS[a].map(t => [a, t]));
test('content: DESIGN §00 objects (flower umbrella ball can boot), launches = flights = rows, isle ids', () => {
  assert.deepStrictEqual(KG.OBJS, OBJS);
  assert.strictEqual(KG.FRUITS, undefined);
  for (const o of OBJS) { assert.ok(KG.THING_NAMES.en[o], 'EN name ' + o); assert.ok(KG.THING_NAMES.vi[o], 'VI name ' + o); }
  const r = C.makeRound('colors', { age: 4, rng: new KG.RNG(2), roundIndex: 1 });
  assert.strictEqual(r.rows, r.launches); assert.strictEqual(r.flights, r.launches);
  r.launches.forEach((L, j) => L.forEach((q, i) => { assert.strictEqual(q.id, 'm' + j + '_' + i); assert.strictEqual(q.launch, j); assert.strictEqual(q.flight, j); }));
});
test('content: every topic × age 3..7 × 200 seeds × 4 rounds passes the self-check + independent checks (exactly one target per flight)', () => {
  let n = 0;
  for (const [age, topic] of POOL_TOPICS) {
    const keys = new Set(), targetIdx = new Set(), values = new Set();
    for (let s = 0; s < 200; s++) {
      const rng = new KG.RNG(1000 + s * 31 + age), level = s % 4 === 0 ? 0 : 1 + (s % 3), used = [];
      let prev = null;
      for (let ri = 0; ri < 4; ri++) {
        const short = ri === 3 && s % 7 === 0;
        const r = C.makeRound(topic, { age, lang: s % 2 ? 'vi' : 'en', rng, roundIndex: ri, level, short, usedKeys: used, prevRule: prev && prev.rule });
        const tag = `${topic} age ${age} seed ${s} round ${ri}`;
        assert.strictEqual(C.validate(r), null, tag);
        const [k, m] = wantKM(age, ri, level, short);
        assert.strictEqual(r.k, k, tag + ' k'); assert.strictEqual(r.m, m, tag + ' m');
        assert.strictEqual(r.flights.length, k);
        const tIdx = [];
        r.flights.forEach((row, j) => {
          assert.strictEqual(row.length, m);
          const tg = row.filter(q => q.target);
          assert.strictEqual(tg.length, 1, tag + ' exactly one target in flight ' + j);
          tIdx.push(row.indexOf(tg[0]));
          row.forEach(q => { assert.strictEqual(q.flight, j); assert.strictEqual(C.ruleHolds(r.rule, q.thing, r, j), q.target, tag + ' rule ' + q.id); if (q.thing.kind === 'obj') assert.ok(OBJS.includes(q.thing.obj)); });
          if (r.mode === 'countSeq') {
            assert.strictEqual(tg[0].thing.n, j + 1, tag + ' countSeq target');
            row.filter(q => !q.target).forEach(q => { assert.ok(q.thing.n !== j + 1 && q.thing.n >= 1 && q.thing.n <= k + 2, tag + ' countSeq distractor'); if (age <= 4) assert.ok(q.thing.n !== j + 2, tag + ' no j+2 at age ≤ 4'); });
            assert.ok(row.every(q => q.thing.numeral === true));
          }
          if (r.mode === 'countSel') {
            row.filter(q => !q.target).forEach(q => { const g = Math.abs(q.thing.n - r.rule.value); assert.ok(age <= 4 ? g >= 2 : g >= 1, tag + ' countSel gap'); });
            assert.ok(row.every(q => q.thing.numeral === false && q.thing.n === (q.target ? r.rule.value : q.thing.n)));
          }
        });
        if (k >= 2) assert.ok(tIdx.some(x => x !== tIdx[0]), tag + ' target position varies');
        tIdx.forEach(x => targetIdx.add(x));
        const cols = [...new Set(r.flights.flat().map(q => q.thing.color).filter(Boolean))];
        if (age < 5) { for (const [a, b] of CLASH) assert.ok(!(cols.includes(a) && cols.includes(b)), tag + ' CVD clash ' + cols); assert.ok(!cols.includes('pink'), tag + ' no pink < 5'); }
        assert.ok(!used.includes(r.key), tag + ' a new set every round');
        if (prev && r.mode !== 'countSeq' && prev.mode !== 'countSeq' && !(topic === 'animals' && r.rule.kind !== prev.rule.kind))
          assert.notStrictEqual(String(r.rule.value), String(prev.rule.value), tag + ' the asked value changes');
        assert.strictEqual(r.surprise, null);
        assert.ok(Number.isInteger(r.seed));
        used.push(r.key); keys.add(r.key); values.add(String(r.rule.value));
        prev = r; n++;
      }
    }
    // (age-3 count: a new distractor each flight (R6) leaves fewer combinations of 2..5 dots — ≈ 59 distinct sets)
    assert.ok(keys.size > (age === 3 && topic === 'count' ? 50 : age === 3 || topic === 'size' || topic === 'count' ? 60 : 300), `${topic} age ${age}: variety (${keys.size} distinct sets)`);
    assert.ok(targetIdx.size >= 2, `${topic} age ${age}: target positions`);
    if (topic !== 'size' && topic !== 'oddeven') assert.ok(values.size >= 3, `${topic} age ${age}: asked values ${[...values]}`);
  }
  assert.ok(n >= 20000);
});
test('content: a new picture each flight — never the same pictures with the same target again (age-3 animals, warm-up colours, countSel; playtest R6)', () => {
  const key = t => JSON.stringify([t.kind, t.color, t.text, t.obj, t.shape, t.animal, t.n, t.big, t.numeral]);
  const bad = [];
  for (const age of AGES) for (const topic of KG.AGE_POOLS[age]) {
    let same = 0, pairs = 0;
    for (let c = 0; c < 150; c++) {
      const rng = new KG.RNG(9000 + c * 13 + age), used = [];
      let prev = null;
      for (let ri = 0; ri < 3; ri++) {
        const r = C.makeRound(topic, { age, lang: c % 2 ? 'vi' : 'en', rng, roundIndex: ri, level: c % 4 ? 1 : 0, short: ri > 0, usedKeys: used, prevRule: prev && prev.rule });
        used.push(r.key); prev = r;
        for (let j = 1; j < r.launches.length; j++) {
          pairs++;
          const A = r.launches[j - 1], B = r.launches[j], set = row => row.map(q => key(q.thing)).sort().join('|'), tg = row => key(row.find(q => q.target).thing);
          if (set(A) === set(B) && tg(A) === tg(B)) same++;
        }
      }
    }
    if (same) bad.push(`age ${age} ${topic}: ${same}/${pairs}`);
  }
  assert.deepStrictEqual(bad, [], 'flights repeating the previous flight: ' + bad.join(', '));
  // age 3 animals: one distractor per flight, and each flight's distractor is a new animal
  for (let c = 0; c < 100; c++) {
    const r = C.makeRound('animals', { age: 3, lang: 'en', rng: new KG.RNG(300 + c), roundIndex: 1, level: 1 });
    const ds = r.launches.map(row => row.filter(q => !q.target).map(q => q.thing.animal).join());
    assert.strictEqual(new Set(ds).size, ds.length, 'age 3 animals: a new distractor each flight ' + ds.join(' / '));
  }
});
test('world: a soft press that just missed a surprise (≤ 70 px from its hit circle — a swinging possum) is never "no progress" (QA P3-4)', () => {
  const w = mkWorld({ seed: 5 }); toPlay(w, 'colors', 1);
  const L = w.layout, free = [];
  for (let y = L.sky.y0 + 20; y < L.sky.y1 - 20; y += 24) for (let x = L.sky.x0 + 20; x < L.sky.x1 - 20; x += 24) {
    const near = w.isles.some(m => m.state !== 'gone' && Math.hypot(x - m.x, y - (m.y - 0.35 * L.itemH)) < L.hitR + 140);
    const rb = w.rocketBox(); if (!near && !(x > rb.x - 140 && x < rb.x + rb.w + 140 && y > rb.y - 140 && y < rb.y + rb.h + 140)) free.push({ x, y });
  }
  assert.ok(free.length > 2, 'free sky points');
  const p = free[0];
  w.possum = { state: 'hang', a: 1, bx: p.x + CFG.possumR + 40, by: p.y, x: p.x + CFG.possumR + 40, y: p.y, hx: p.x, spot: p.x, rot: 0, _prot: 0, flip: 0, _pflip: 0 };
  const n0 = w._noProg;
  assert.strictEqual(w.pointerDown(p.x, p.y), 'soft'); w.pointerUp(p.x, p.y);
  assert.strictEqual(w._noProg, n0, 'a near-miss of the possum adds no no-progress press');
  w.possum = null;
  assert.strictEqual(w.pointerDown(p.x, p.y), 'soft'); w.pointerUp(p.x, p.y);
  assert.strictEqual(w._noProg, n0 + 1, 'an empty-sky press still counts');
});
test('content: deterministic per seed; surprise robin / possum / snowflakes never in round 0; prompts', () => {
  for (const [age, topic] of POOL_TOPICS) for (const sp of ['robin', 'possum', 'snowflakes']) {
    const a = C.makeRound(topic, { age, rng: new KG.RNG(5), roundIndex: 2, surprise: sp }), b = C.makeRound(topic, { age, rng: new KG.RNG(5), roundIndex: 2, surprise: sp });
    assert.deepStrictEqual(a, b);
    assert.strictEqual(a.surprise, sp);
    assert.strictEqual(C.makeRound(topic, { age, rng: new KG.RNG(5), roundIndex: 0, surprise: sp }).surprise, null);
    assert.ok(/^p\./.test(a.promptKey));
  }
  const cs = C.makeRound('count', { age: 4, rng: new KG.RNG(3), roundIndex: 2 });
  assert.strictEqual(cs.mode, 'countSeq'); assert.strictEqual(cs.promptKey, 'p.countSeq'); assert.deepStrictEqual(cs.params, { n: cs.k });
  const cl = C.makeRound('count', { age: 4, rng: new KG.RNG(3), roundIndex: 1 });
  assert.strictEqual(cl.mode, 'countSel'); assert.ok(cl.params.n >= 2 && cl.params.n <= 5);
  const an = C.makeRound('animals', { age: 4, rng: new KG.RNG(3), roundIndex: 1 });
  assert.strictEqual(an.promptKey, 'p.home');
  assert.strictEqual(C.makeRound('animals', { age: 3, rng: new KG.RNG(3), roundIndex: 2 }).promptKey, 'p.animal');
});
test('content: validate catches broken rounds', () => {
  const r = C.makeRound('colors', { age: 4, rng: new KG.RNG(9), roundIndex: 1 });
  const bad = J(r); bad.launches[0].forEach(q => { q.target = false; }); bad.rows = bad.flights = bad.launches; assert.ok(C.validate(bad));
  const bad2 = J(r); bad2.launches[0][0].thing.color = bad2.rule.value; bad2.launches[0][1].thing.color = bad2.rule.value; bad2.rows = bad2.flights = bad2.launches; assert.ok(C.validate(bad2));
  const bad4 = J(r); bad4.rows = J(r.launches); bad4.rows[0][0].thing.color = 'pink'; assert.ok(C.validate(bad4), 'rows ≠ launches');
  assert.strictEqual(C.validate(J(r)), null, 'a JSON copy validates');
});
test('content: Talk time for every topic × age (2 choices at age 3, else 3; answer among them; count shows a strawberry sign)', () => {
  for (const [age, topic] of POOL_TOPICS) for (let s = 0; s < 40; s++) {
    const t = C.makeTalk(topic, { age, lang: s % 2 ? 'vi' : 'en', rng: new KG.RNG(s * 13 + age) });
    assert.ok(t.choices.some(c => c.id === t.answer), topic + ' answer');
    const want = topic === 'size' ? 2 : age <= 3 && !['letters', 'lower', 'initial', 'add', 'sub', 'oddeven'].includes(topic) ? 2 : 3;
    assert.strictEqual(t.choices.length, want, `${topic} age ${age} choices`);
    assert.strictEqual(new Set(t.choices.map(c => JSON.stringify(c.thing))).size, t.choices.length);
    assert.ok(/^talk\./.test(t.promptKey));
    if (topic === 'count') assert.strictEqual(t.show.kind, 'dots');
  }
});
test('content: topicsFor — first session = AGE_TOPICS, later rotate; initials of the garden things (EN F U B W, the boot (rain boot R / boot B) never; VI hoa H, bóng B, ủng U; the VI umbrella (ô / dù by region) and the watering can (bình B = bóng B) never)', () => {
  for (const a of AGES) assert.deepStrictEqual(C.topicsFor(a), AGE_TOPICS[a]);
  const t = C.topicsFor(4, new KG.RNG(1), AGE_TOPICS[4]);
  assert.strictEqual(t.length, 4); assert.notDeepStrictEqual(t, AGE_TOPICS[4]);
  const vi = o => C.initialOf({ kind: 'obj', obj: o }, 'vi', 'table'), en = o => C.initialOf({ kind: 'obj', obj: o }, 'en', 'table');
  assert.deepStrictEqual(OBJS.map(vi), ['H', 'Ô', 'B', 'B', 'U']);
  assert.deepStrictEqual(OBJS.map(en), ['F', 'U', 'B', 'W', 'R']);
  assert.deepStrictEqual(C.initialObjs('en'), ['flower', 'umbrella', 'ball', 'can']);
  assert.deepStrictEqual(C.initialObjs('vi'), ['flower', 'ball', 'boot']);
  for (const lang of ['en', 'vi']) {   // the objs used in initial rounds have unique first letters per language
    const Ls = C.initialObjs(lang).map(o => C.initialOf({ kind: 'obj', obj: o }, lang, 'table'));
    assert.strictEqual(new Set(Ls).size, Ls.length, lang + ' unique obj initials ' + Ls);
  }
  for (const src of ['table', 'i18n']) {
    const g = C.initialGroups('vi', src);
    assert.ok(!Object.values(g).some(l => l.some(q => q.kind === 'obj' && q.value === 'umbrella')), 'no VI umbrella in initial groups (' + src + ')');
    assert.ok(Object.values(C.initialGroups('en', src)).some(l => l.some(q => q.kind === 'obj' && q.value === 'umbrella')), 'EN umbrella (U) stays');
  }
  for (const lang of ['en', 'vi']) for (let s = 0; s < 40; s++) {
    const r = C.makeRound('initial', { age: 6, lang, rng: new KG.RNG(s + 1), roundIndex: 1 });
    assert.strictEqual(C.validate(r), null);
    r.flights.flat().forEach(q => { if (q.thing.kind === 'obj') assert.ok(OBJS.includes(q.thing.obj) && C.initialOf(q.thing, lang, r.nameSrc), 'initial things have an initial'); });
    if (lang === 'vi') assert.ok(!r.flights.flat().some(q => q.thing.obj === 'umbrella' || q.thing.obj === 'can'), 'no umbrella / can in a VI initial round');
    if (lang === 'en') assert.ok(!r.flights.flat().some(q => q.thing.obj === 'boot'), 'no boot in an EN initial round');
  }
});

// =====================================================================================================================  world: flow + isles
test('world: session flow — intro → rise (0.35 s lead + 0.18 s per isle) → ask → play; exactly one target', () => {
  const w = mkWorld({ seed: 3 });
  w.newSession();
  const t0 = w.time, riseT = [];
  let roundT = -1;
  const ev = until(w, inPlay, 20, e => { if (e.type === 'round') roundT = w.time; if (e.type === 'rise') riseT.push(w.time - roundT); }, STEP);
  const types = ev.map(e => e.type);
  assert.ok(types.indexOf('level') < types.indexOf('round') && types.indexOf('round') < types.indexOf('rise') && types.lastIndexOf('rise') < types.indexOf('ask'));
  const ask = ev.find(e => e.type === 'ask');
  assert.ok(ask.promptKey && ask.params && ask.first === true && ask.mode === 'match');
  assert.strictEqual(riseT.length, w.cur.m);
  riseT.forEach((t, i) => assert.ok(Math.abs(t - (0.35 + 0.18 * i)) < 0.02, 'rise ' + i + ' at ' + t.toFixed(3)));
  assert.ok(roundT - t0 >= CFG.introTime - 0.02);
  assert.strictEqual(w.phase, 'play'); assert.strictEqual(w.flight, 0); assert.strictEqual(w.launch, 0);
  const own = w.isles.filter(m => m.flight === 0);
  assert.ok(own.every(m => m.state === 'rest' && m.rise === 1 && m.thingA > 0.9 && m.alpha === 1));
  assert.strictEqual(own.filter(m => m.target).length, 1);
  assert.deepStrictEqual(w.targets(), [w._target().id]);
  assert.deepStrictEqual(w.answer(), { isle: w._target().id, id: w._target().id });
  const p = w.prompt(); assert.ok(p && p.promptKey === ask.promptKey && p.left === w.cur.k && p.flight === 0);
});
test('world: isle motion — rise from below the canopy with a small back-out overshoot (0.55 s), then hover bob ± 4 px + sway ± 0.03 rad', () => {
  const w = mkWorld({ seed: 4 });
  startTopic(w, 'colors', 1);
  until(w, x => x.isles.some(m => m.state === 'rise'), 5, null, STEP);
  const m = w.isles.find(q => q.state === 'rise'), L = w.layout;
  assert.ok(m.y - L.itemH > L.canopyY - 30, 'it starts hidden below the canopy line');
  let t = 0, minY = 1e9;
  while (m.state === 'rise' && t < 1) { w.update(STEP); t += STEP; minY = Math.min(minY, m.y - m.dip); }
  assert.ok(Math.abs(t - 0.55) < 0.02, 'rise time ' + t.toFixed(3));
  const dist = L.canopyY + L.itemH + CFG.riseBelow - m.hy, over = m.hy - 4 - minY;
  assert.ok(over > 2 && over < 0.1 * dist, 'small overshoot ' + over.toFixed(1) + ' of ' + dist.toFixed(0));
  until(w, inPlay, 3);
  const ys = [], rs = [];
  for (let i = 0; i < 360 * 2; i++) { w.update(STEP); ys.push(m.y - m.hy); rs.push(m.rot); }
  const amp = (Math.max(...ys) - Math.min(...ys)) / 2;
  assert.ok(amp > 3.4 && amp <= 4.01, 'hover bob ' + amp.toFixed(2));
  assert.ok(Math.max(...rs.map(Math.abs)) <= 0.0301 && Math.max(...rs) - Math.min(...rs) > 0.02, 'sway');
  // the other isles bob with their own phases
  const o = w.isles.find(q => q !== m && q.flight === 0);
  assert.ok(o.bobPh !== m.bobPh);
});
test('world: right → aim (1.3 s — the launch lands on "go!"; the rocket turns towards its heading ≤ 0.25 rad, sputters, 16 aim points) → launch', () => {
  for (const vp of SHAPES6) {
    const w = mkWorld({ seed: 5, vp });
    toPlay(w, 'colors', 1);
    const t = w._target(), ev = [];
    assert.strictEqual(tapIsle(w, t.id), 'isle');
    ev.push(...w.drainEvents());
    const right = ev.find(e => e.type === 'right'), aim = ev.find(e => e.type === 'aim');
    assert.ok(right && right.id === t.id && right.flight === 0 && right.left === w.cur.k - 1 && right.thing, vp.name + ' right');
    assert.ok(aim && aim.id === t.id && Math.abs(aim.angle) <= 0.25 + 1e-9, vp.name + ' aim');
    assert.strictEqual(w.phase, 'aim'); assert.ok(!w.interactive); assert.strictEqual(w.mika.mood, 'look');
    assert.strictEqual(w.aimPts.length, 16);
    const last = w.aimPts[15], lp = w.landPt(t);
    assert.ok(Math.hypot(last.x - lp.x, last.y - lp.y) < 1, vp.name + ' aim curve ends on the touchdown point');
    assert.ok(Math.abs(Math.abs(lp.x - t.x) - 0.42 * w.layout.S) < 2 && Math.sign(lp.x - t.x) === Math.sign(w.rocket.x - t.x || 1), vp.name + ' touchdown beside the thing, on the side the rocket comes from');
    let launch = null, thr = 0;
    const ev2 = run(w, () => !!launch, 2, e => { if (e.type === 'launch') launch = e; }, STEP);
    for (const e of ev2) if (e.type === 'launch') launch = e;
    assert.ok(launch && Math.abs(w.phaseTime) < 0.02 && w.phase === 'flight', vp.name + ' launch after the aim');
    void thr;
    assert.ok(Math.abs(wrap(w.rocket.rot - aim.angle)) < 0.06, vp.name + ' the rocket turned to its heading ' + w.rocket.rot.toFixed(3) + ' vs ' + aim.angle.toFixed(3));
    assert.ok(t.active > 0.9, vp.name + ' the chosen isle is active');
    assert.strictEqual(w.prompt(), null); assert.deepStrictEqual(w.targets(), []); assert.strictEqual(w.answer(), null);
  }
  const w = mkWorld({ seed: 5 }); toPlay(w, 'colors', 1); tapIsle(w, w._target().id); w.drainEvents();
  const ths = [], pn = w.puffs.length; for (let i = 0; i < 50; i++) { w.update(STEP); ths.push(w.rocket.thrust); }
  assert.ok(Math.max(...ths) > 0.1 && Math.max(...ths) < 0.4, 'the engine sputters (thrust ≈ 0.2)');
  for (let i = 0; i < 100; i++) w.update(STEP);   // the aim lasts 1.3 s: its 3 puffs are spread over it
  assert.ok(w.phase === 'aim' && w._aimPuffN >= 3 && pn >= 0, 'tiny puffs during the aim (' + w._aimPuffN + ')');
});
test('world: flight physics — a guided powered flight: straight lift-off ≥ 70 px, arcs ≥ 80 px above the chord (never into the bubble band), banks along the tangent, brakes upright; 1.2–2.4 s; cruise ≤ 760 px/s; dock ≤ 2 px — on every shape', () => {
  const durs = [], allRate = [], allBank = [];
  for (const vp of VIEWPORTS) for (let s = 0; s < 3; s++) {
    const w = mkWorld({ seed: 10 + s, vp, age: 5 });
    toPlay(w, 'colors', 1);
    for (let j = 0; j < w.cur.k; j++) {
      if (j > 0) { until(w, inPlay, 10); assert.ok(inPlay(w), vp.name + ' next flight'); }
      const { dock, trace } = fly(w), L = w.layout, P = trace.plan, tag = `${vp.name} seed ${s} flight ${j}`;
      assert.ok(dock.err <= 2, tag + ' dock err ' + dock.err);
      assert.ok(dock.time >= 1.2 - 1e-6 && dock.time <= 2.4 + 0.02, tag + ' flight time ' + dock.time.toFixed(3));
      durs.push(dock.time);
      const lp = w.landPt(trace.isle); assert.ok(Math.hypot(w.rocket.x - lp.x, w.rocket.y - lp.y) < 1e-6, tag + ' sits on the isle');
      // ≥ 80 px above the chord (less on short hops: 0.35·distance, and × the flight's horizontal share), unless the ceiling caps it
      const capped = P.top <= P.yTop + 2 || P.C2.y <= P.yTop + 1;
      assert.ok(P.bulge >= P.arcMin - 1.5 || capped, tag + ' arc bulge ' + P.bulge.toFixed(0) + ' < ' + P.arcMin.toFixed(0));
      if (Math.abs(P.P3.x - P.P1.x) > 0.6 * Math.hypot(P.P3.x - P.P1.x, P.P3.y - P.P1.y) && Math.hypot(P.P3.x - P.P1.x, P.P3.y - P.P1.y) > 230) assert.ok(P.arcMin >= CFG.arcMin - 0.5 || capped, tag + ' a real arc ' + P.arcMin.toFixed(1) + ' dist ' + Math.hypot(P.P3.x - P.P1.x, P.P3.y - P.P1.y).toFixed(0) + ' cdx ' + (P.P3.x - P.P1.x).toFixed(0));
      assert.ok(P.prof.vc <= CFG.vMax + 1e-6, tag + ' cruise ' + P.prof.vc.toFixed(0));
      let maxA = 0, prev = null, bankErr = 0, banked = 0, maxRate = 0;
      for (const q of trace.pts) {
        assert.ok(q.y >= P.yTop - 7, tag + ' never above its ceiling (bubble band)');
        assert.ok(Math.abs(P.yTop - (L.play.y0 + CFG.arcTop)) < 1e-9, tag + ' the ceiling is the bubble band (play.y0 + 36)');
        if (prev) maxRate = Math.max(maxRate, Math.abs(q.rot - prev.rot) / STEP);
        assert.ok(q.x >= L.ins.left - 1 && q.x <= L.W - L.ins.right + 1 && q.y <= L.H, tag + ' on screen');
        assert.ok(q.speed <= CFG.vMax + 1, tag + ' speed');
        if (prev) maxA = Math.max(maxA, Math.abs(q.speed - prev.speed) / STEP);
        const sp = Math.hypot(q.vx, q.vy);
        if (sp > 300 && q.rem > CFG.brakeLen * CFG.brakeBlend + 20 && q.t > 0.35) { bankErr = Math.max(bankErr, Math.abs(wrap(q.rot - W_.noseAngle(q.vx, q.vy)))); if (Math.abs(q.rot) > 0.5) banked++; }
        assert.ok(Math.abs(wrap(q.rot)) <= Math.PI / 2 + 0.25, tag + ' the nose never points down');
        prev = q;
      }
      assert.ok(maxA < 3500, tag + ' smooth speed (max accel ' + maxA.toFixed(0) + ')');
      assert.ok(bankErr < 0.85, tag + ' the nose follows the path (max ' + bankErr.toFixed(2) + ' rad)');
      assert.ok(maxRate < 25, tag + ' no snap turns (max ' + maxRate.toFixed(1) + ' rad/s)');
      allRate.push(maxRate); allBank.push(bankErr);
      // the lift-off: the first ≥ 70 px (pad) / 55 px (stone) straight along the nose (garden: a stone bud rocks on its stem → 4.5 px)
      const lift = trace.start.onPad ? CFG.liftPad : CFG.liftStone, n0 = { x: Math.sin(P.heading), y: -Math.cos(P.heading) };
      for (const q of trace.pts) {
        const dx = q.x - trace.start.x, dy = q.y - trace.start.y, along = dx * n0.x + dy * n0.y;
        if (along > lift - 5) break;
        assert.ok(Math.abs(dx * n0.y - dy * n0.x) < (trace.start.onPad ? 3 : 4.5), tag + ' straight lift-off ' + (dx * n0.y - dy * n0.x).toFixed(2) + ' along ' + along.toFixed(1) + ' pad ' + trace.start.onPad);
      }
      if (trace.start.onPad) assert.ok(lift >= 70);
      // the brake: upright at touchdown, flare (thrust up), the last metres slow
      const end = trace.pts.slice(-12);
      assert.ok(Math.abs(wrap(trace.pts[trace.pts.length - 1].rot - trace.isle.rot)) < 0.2, tag + ' upright at the dock');
      assert.ok(end.every(q => q.speed < 260), tag + ' slow touchdown');
      assert.ok(trace.pts.some(q => q.state === 'brake'), tag + ' brake state');
      until(w, x => x.phase !== 'collect', 6);
    }
  }
  const mean = durs.reduce((a, b) => a + b, 0) / durs.length;
  const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  console.log(`    ${durs.length} flights: ${Math.min(...durs).toFixed(2)}–${Math.max(...durs).toFixed(2)} s, mean ${mean.toFixed(2)} s; nose turn rate median ${med(allRate).toFixed(1)} / max ${Math.max(...allRate).toFixed(1)} rad/s; nose vs path median ${med(allBank).toFixed(2)} / max ${Math.max(...allBank).toFixed(2)} rad`);
});
test('world: planFlight / planLoop — pure functions (the start, the end, a loop that is a true circle)', () => {
  const L = W_.computeLayout(1036, 720, null, {}, 4, null);
  const P = W_.planFlight({ x: L.pad.x, y: L.pad.y, rot: 0.2 }, { x: 800, y: 330, side: -1 }, L, {});
  const a = W_.pathAt(P.path, 0), b = W_.pathAt(P.path, P.len);
  assert.ok(Math.hypot(a.x - L.pad.x, a.y - L.pad.y) < 1e-9 && Math.hypot(b.x - 800, b.y - 330) < 1e-6);
  assert.ok(Math.abs(W_.profS(P.prof, P.T) - P.len) < 1e-6 && W_.profV(P.prof, 0) === 0 && W_.profV(P.prof, P.T) < 1e-6);
  assert.ok(b.ty > 0.6, 'arrives from above');
  const Q = W_.planLoop({ x: 800, y: 330, rot: 0 }, L, {});
  for (let s = Q.loopS0; s <= Q.loopS1; s += 5) { const q = W_.pathAt(Q.path, s); assert.ok(Math.abs(Math.hypot(q.x - Q.centre.x, q.y - Q.centre.y) - Q.r) < 0.6, 'loop radius'); }
  assert.ok(Q.r >= 70 && Q.r <= 90 && Q.centre.y - Q.r >= L.play.y0 + 30, 'loop r 70–90 under the bubble');
  const e = W_.pathAt(Q.path, Q.len); assert.ok(Math.hypot(e.x - L.pad.x, e.y - L.pad.y) < 1e-6, 'ends on the pad');
});
test('world: resize / rotation mid-flight (lift, cruise, brake) — re-plans to the moved isle, docks within 2 px, everything on screen', () => {
  const pairs = [[VP_IPAD, VIEWPORTS[2]], [VP_LAND, VP_PORT], [VIEWPORTS[4], VIEWPORTS[6]], [VIEWPORTS[7], VIEWPORTS[3]]];
  for (const [a, b] of pairs) for (const at of [0.15, 0.6, 1.0, 1.15]) {
    const w = mkWorld({ seed: 21, vp: a, age: 4 });
    toPlay(w, 'colors', 1);
    let done = false;
    const { dock, trace } = fly(w, { onStep: (x, t) => { if (!done && x.phase === 'flight' && x.rocket.t >= at) { done = true; x.setViewport(b.W, b.H, b.ins); } } });
    const L = w.layout, tag = `${a.name} → ${b.name} at ${at}`;
    assert.ok(done, tag + ' resized in flight');
    assert.ok(dock.err <= 2, tag + ' dock err ' + dock.err);
    const lp = w.landPt(trace.isle); assert.ok(Math.hypot(w.rocket.x - lp.x, w.rocket.y - lp.y) < 1e-6);
    const after = trace.pts.filter(q => q.W === L.W);
    for (const q of after) assert.ok(q.x >= -40 && q.x <= L.W + 40 && q.y >= -40 && q.y <= L.H + 40 && fin(q.x, q.y, q.rot), tag + ' on screen');
    for (const tr of w.trail) for (const p of tr.pts) assert.ok(p.x >= 0 && p.x <= L.W && p.y >= L.play.y0 && p.y <= L.H, tag + ' trail inside');
    // the isles (incl. this round's stones) glide to their new homes and stay apart
    wait(w, 1.5);
    const vis = w.isles.filter(m => m.state === 'rest' || m.state === 'stone' || m.state === 'docked');
    for (const m of vis) assert.ok(m.x > 0 && m.x < L.W && m.y > L.play.y0 && m.y < L.canopyY + 10, tag + ' isle on screen');
  }
});
test('world: resize while parked on a stone — the rocket rides its stone; stones + new isles stay apart', () => {
  const w = mkWorld({ seed: 23, vp: VP_IPAD, age: 6 });
  toPlay(w, 'add', 1);
  fly(w); until(w, inPlay, 10);
  w.setViewport(VIEWPORTS[2].W, VIEWPORTS[2].H, VIEWPORTS[2].ins);
  wait(w, 0.5);
  const L = w.layout, st = w.isles.find(m => m.state === 'stone'), lp = w.landPt(st);
  assert.ok(st && w.rocket.on === st.id && Math.hypot(w.rocket.x - lp.x, w.rocket.y - lp.y) < 1e-6, 'rides the stone');
  const cur = w.isles.filter(m => m.flight === w.flight && m.state === 'rest');
  for (const m of cur) assert.ok(!overlap(W_.isleFoot(L, m.hx, m.hy), W_.stoneFoot(L, st.hx, st.hy)), 'a new isle clear of the stone');
  assert.ok(inPlay(w)); fly(w);
});
test('world: dock → the others sink; collect → the thing flies into lantern j (pendulum swing); the isle becomes a stone (0.5) the rocket keeps sitting on; a trail per flight', () => {
  const w = mkWorld({ seed: 31, age: 5 });
  toPlay(w, 'colors', 1);
  const k = w.cur.k;
  for (let j = 0; j < k; j++) {
    if (j > 0) until(w, inPlay, 10);
    const { id, dock, trace } = fly(w), m = w.isleById(id), le = trace.events.find(e => e.type === 'launch'), start = { x: le.x, y: le.y };
    assert.strictEqual(w.phase, 'collect');
    assert.strictEqual(m.state, 'docked'); assert.ok(m.dipV > 0, 'the isle dips (spring)');
    assert.ok(w.rocket.sqV < 0 && w.rocket.on === id, 'squash on dock');
    const others = w.isles.filter(q => q.flight === j && q.id !== id);
    assert.ok(others.every(q => q.state === 'sink') && trace.events.filter(e => e.type === 'sink').length === others.length, 'the others sink');
    const tr = w.trail[j];
    assert.ok(tr && Math.hypot(tr.pts[0].x - start.x, tr.pts[0].y - start.y) < 1e-6 && Math.hypot(tr.pts[tr.pts.length - 1].x - dock.x, tr.pts[tr.pts.length - 1].y - dock.y) < 1e-6, 'trail from start to stop');
    for (let i = 1; i < tr.pts.length - 1; i++) assert.ok(Math.hypot(tr.pts[i].x - tr.pts[i - 1].x, tr.pts[i].y - tr.pts[i - 1].y) >= 16 - 1e-6, 'a trail point every 16 px');
    let gar = null, stoneEv = null, minScale = 1, dipMax = 0;
    const evs = until(w, x => !!gar && m.scale <= 0.5 + 1e-9, 4, e => { if (e.type === 'garland' && e.id === id) gar = e; if (e.type === 'stone') stoneEv = e; }, STEP);
    void evs;
    for (let i = 0; i < 10; i++) { w.update(STEP); minScale = Math.min(minScale, m.scale); dipMax = Math.max(dipMax, Math.abs(m.dip)); }
    assert.ok(gar && gar.slot === j && w.garland[j].thing === m.thing, 'lantern ' + j);
    assert.ok(stoneEv && m.state === 'stone' && Math.abs(m.scale - 0.5) < 1e-9 && m.gold > 0.99, 'a golden stone at scale 0.5');
    const lp = w.landPt(m); assert.ok(Math.hypot(w.rocket.x - lp.x, w.rocket.y - lp.y) < 1e-6, 'the rocket sits on the stone');
    const q = w.garland[j]; assert.ok(Math.abs(q.swingV) > 0 || Math.abs(q.swing) > 0, 'the lantern swings');
  }
  // lantern pendulum: oscillates and settles (no wind)
  w.setBreeze(0);
  const q = w.garland[0], sw = []; for (let i = 0; i < 240; i++) { w.update(STEP); sw.push(q.swing); }
  let flips = 0; for (let i = 1; i < sw.length; i++) if (Math.sign(sw[i]) !== Math.sign(sw[i - 1])) flips++;
  assert.ok(flips >= 1, 'pendulum swings back and forth');
});
test('world: collect — countSel counts the strawberries aloud on the isle (0.4 s apart); animals show the home badge 1 s', () => {
  const w = mkWorld({ seed: 33 });
  startTopic(w, 'count', 1);
  w.round = 1; w.cur = null; w._prepareRound(); w._beginRise(true);
  until(w, inPlay, 10);
  assert.strictEqual(w.cur.mode, 'countSel');
  const n = w._target().thing.n, counts = [];
  fly(w);
  until(w, x => x.flyer || x.phase !== 'collect', 8, e => { if (e.type === 'count' && !e.camp) counts.push([e.i, +w.time.toFixed(3)]); }, STEP);
  assert.deepStrictEqual(counts.map(c => c[0]), Array.from({ length: n }, (_, i) => i + 1));
  for (let i = 1; i < counts.length; i++) assert.ok(Math.abs(counts[i][1] - counts[i - 1][1] - 0.4) < 0.02);
  const w2 = mkWorld({ seed: 34 });
  toPlay(w2, 'animals', 1);
  fly(w2); let badge = null;
  until(w2, x => !!x.flyer, 5, e => { if (e.type === 'homeBadge') badge = e; });
  assert.ok(badge && badge.home, 'home badge');
});
test('world: finale — the spark lights the trail stop by stop (count 1..n in collection order), the rocket loops-the-loop (a true circle) home to the pad, fireworks, roundDone; the leaf wipe clears it all → the next round rises', () => {
  for (const vp of [VP_IPAD, VP_PORT, VP_LAND]) {
    const w = mkWorld({ seed: 41, vp, age: 5 });
    toPlay(w, 'colors', 1);
    const order = [], seq = [], loopD = [], loopV = [];
    let F = null;
    const evs = playRound(w, e => { seq.push(e.type); if (e.type === 'count' && e.camp) order.push(e.i); });
    void evs;
    const n = w.garland.length;
    assert.ok(n >= 2 && n === w.cur.k, vp.name + ' lanterns ' + n);
    assert.deepStrictEqual(order, Array.from({ length: n }, (_, i) => i + 1), vp.name + ' counted in order');
    const want = ['finale', 'count', 'finaleLift', 'loop', 'homeLand', 'fireworks', 'roundDone'];
    let at = -1; for (const t of want) { const i = seq.indexOf(t, at + 1); assert.ok(i > at, vp.name + ' order: ' + t); at = i; }
    assert.strictEqual(w.state, 'roundDone'); assert.strictEqual(w.rocket.state === 'parked' || w.rocket.state === 'home', true);
    assert.ok(Math.hypot(w.rocket.x - w.layout.pad.x, w.rocket.y - w.layout.pad.y) < 1e-6, vp.name + ' back on the pad');
    assert.ok(w.trail.every(t => t.lit > 0.999), vp.name + ' the whole trail lit');
    // a second round: watch the loop itself
    until(w, x => x.state === 'round' && x.phase === 'rise', 4);
    assert.ok(w.trail.length === 0 && w.garland.length === 0 && !w.isles.some(m => m.state === 'stone'), vp.name + ' wiped');
    until(w, inPlay, 6);
    for (let j = 0; j < 6 && w.phase !== 'finale'; j++) { if (inPlay(w)) { fly(w); } until(w, x => inPlay(x) || x.phase === 'finale', 8); }
    until(w, x => x._fl && x._fl.kind === 'loop', 8, null, STEP);
    F = w._fl;
    const Pl = F.plan;
    while (w._fl === F) {
      w.update(STEP);
      if (w._fl !== F) break;
      const s = W_.profS(Pl.prof, F.t);
      if (s > Pl.loopS0 + 2 && s < Pl.loopS1 - 2) { loopD.push(Math.hypot(w.rocket.x - Pl.centre.x, w.rocket.y - Pl.centre.y)); loopV.push(w.rocket.speed); }
    }
    assert.ok(loopD.length > 20, vp.name + ' loop samples');
    assert.ok(Math.max(...loopD.map(d => Math.abs(d - Pl.r))) < 3, vp.name + ' the loop is a circle (r ' + Pl.r + ')');
    assert.ok(Math.max(...loopV) / Math.min(...loopV) < 1.2, vp.name + ' constant-ish loop speed');
    assert.ok(w.mika.mood === 'cheer' || w.mika.mood === 'dance', 'Mika cheers');
  }
});
test('world: wrong / squish / soft / hint after 2 misses / assist after 4 / poke Mika — as the base', () => {
  const w = mkWorld({ seed: 61 });
  toPlay(w, 'colors', 1);
  const g = skyPoint(w);
  for (let i = 0; i < 2; i++) assert.strictEqual(tap(w, g.x, g.y), 'soft');
  assert.ok(!w.hintHand);
  assert.strictEqual(tap(w, g.x, g.y), 'soft');
  let ev = w.drainEvents();
  assert.ok(ev.some(e => e.type === 'hint' && e.id === w._target().id), '3 soft → hint');
  const w2 = mkWorld({ seed: 62 }); toPlay(w2, 'colors', 1);
  const bad = wrongOf(w2);
  assert.strictEqual(tapIsle(w2, bad.id), 'isle');
  ev = w2.drainEvents();
  const wr = ev.find(e => e.type === 'wrong');
  assert.ok(wr && wr.id === bad.id && wr.got && wr.want && wr.streak === 1 && wr.misses === 1 && wr.flight === 0);
  assert.ok(bad.wobV !== 0 && bad.wigV !== 0 && w2.mika.mood === 'oops' && w2.mika._leanT > 0);
  assert.strictEqual(tapIsle(w2, bad.id), 'squish', 'the same isle again < 1 s');
  assert.ok(w2.drainEvents().some(e => e.type === 'squish' && e.repeat));
  assert.strictEqual(w2.misses, 1);
  wait(w2, 1.1);
  tapIsle(w2, bad.id);
  ev = w2.drainEvents();
  assert.ok(ev.some(e => e.type === 'wrong') && ev.some(e => e.type === 'hint'), '2 misses → hint');
  const w3 = mkWorld({ seed: 63 }); toPlay(w3, 'colors', 1);
  const g3 = skyPoint(w3);
  ev = [];
  for (let i = 0; i < CFG.assistAfter; i++) { tap(w3, g3.x, g3.y); ev.push(...w3.drainEvents()); wait(w3, 0.05, e => ev.push(e)); }
  assert.ok(ev.some(e => e.type === 'assistArmed'), 'assist armed');
  const target = w3._target();
  assert.strictEqual(tap(w3, g3.x, g3.y), 'isle');
  ev = w3.drainEvents();
  assert.ok(ev.some(e => e.type === 'assist' && e.id === target.id) && ev.some(e => e.type === 'right' && e.id === target.id));
  const rd = playRound(w3).find(e => e.type === 'roundDone');
  assert.ok(rd && rd.assisted && rd.stars <= 2, 'assisted ≤ 2★');
  const w4 = mkWorld({ seed: 64 }); toPlay(w4, 'colors', 1);
  const bb = w4.mikaHit();
  assert.strictEqual(w4.pointerDown(bb.cx, bb.cy), 'mika');
  assert.strictEqual(w4.pointerUp(bb.cx, bb.cy), 'pokeMika');
  ev = w4.drainEvents();
  const pk = ev.find(e => e.type === 'pokeMika');
  assert.ok(pk && pk.promptKey && !pk.busy && w4.misses === 0 && w4.mika.mood === 'giggle' && w4.rocket.hopV > 0);
  const w5 = mkWorld({ seed: 65 }); toPlay(w5, 'colors', 1); tapIsle(w5, w5._target().id);
  const other = w5.isles.find(m => !m.target && m.state === 'rest');
  until(w5, x => x.phase === 'flight', 2, null);
  const h = w5.isleHit(other.id); assert.strictEqual(tap(w5, h.x, h.y), 'squish'); assert.ok(w5.drainEvents().some(e => e.type === 'squish' && e.early));
  const b5 = w5.mikaHit(); w5.pointerDown(b5.cx, b5.cy); w5.pointerMove(b5.cx + 60, b5.cy); assert.strictEqual(w5.pointerUp(b5.cx + 60, b5.cy), 'up');
  assert.strictEqual(w5.misses, 0);
});
test('world: idle nudges after 12 s, backing off ×1.5 up to 30 s (also under a resting finger); the 2nd idle hints; hint cooldown = glow; a miss hint ignores it; hint() only in play', () => {
  const w = mkWorld({ seed: 71 });
  toPlay(w, 'colors', 1);
  const t0 = w.time, idles = [];
  let hints = 0;
  run(w, null, 125, e => { if (e.type === 'idle') idles.push(+(w.time - t0).toFixed(1)); if (e.type === 'hint') hints++; }, 1 / 30);
  assert.deepStrictEqual(idles.slice(0, 5), [12, 30, 57, 87, 117]);
  assert.ok(hints >= 3, 'idle hints ' + hints);
  const w2 = mkWorld({ seed: 72 }); toPlay(w2, 'colors', 1);
  assert.ok(w2.hint()); w2.drainEvents();
  wait(w2, 4.5);
  assert.strictEqual(w2._autoHint(false), null, 'no new hint while the glow is on');
  wait(w2, 0.6);
  assert.strictEqual(w2._autoHint(false), null, 'the glow is over but the 6 s cooldown is not (skill rule: no new hint within 6 s)');
  wait(w2, 1.0);
  assert.ok(w2._autoHint(false), 'cooldown (6 s) over → a new hint');
  const w6 = mkWorld({ seed: 73 }); toPlay(w6, 'colors', 1);
  w6._autoHint(true); w6.drainEvents(); wait(w6, 3.9);
  const bad6 = wrongOf(w6); tapIsle(w6, bad6.id); wait(w6, 1.3); tapIsle(w6, bad6.id);
  assert.strictEqual(w6.misses, 2); assert.ok(w6.drainEvents().some(e => e.type === 'hint'), '2 misses → hint even inside the cooldown');
  const w7 = mkWorld({ seed: 74 }); toPlay(w7, 'colors', 1);
  const g7 = skyPoint(w7); w7.pointerDown(g7.x, g7.y); w7.drainEvents();
  const id7 = []; run(w7, null, 16, e => { if (e.type === 'idle') id7.push(e); }, 1 / 30);
  assert.ok(id7.length >= 1, 'an idle nudge comes under a resting finger');
  w7.pointerUp(g7.x, g7.y);
  tapIsle(w2, w2._target().id);
  assert.strictEqual(w2.hint(), null, 'no hint outside play');
});
test('world: Talk time after round 4 (or the 75 s / 72 s chapter limits); re-ask 12 s, glow after the 2nd, Mika answers after the 3rd', () => {
  const w = mkWorld({ seed: 81 });
  w.newSession();
  const b = new KG.Bot(w, { skill: 1, seed: 1 });
  let talk = null;
  for (let i = 0; i < 30 * 200 && !talk; i++) { b.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'talk') talk = e; } }
  assert.ok(talk && w.state === 'talk');
  assert.ok(w.round >= 2 && w.round <= 4);
  b.enabled = false;
  const asks = []; let res = null;
  run(w, () => !!res, 60, e => { if (e.type === 'talkAsk') asks.push(e); if (e.type === 'talkResult') res = e; });
  assert.strictEqual(asks.length, 3); assert.ok(asks[1].glowAnswer);
  assert.ok(res.auto && !res.correct);
  const w2 = mkWorld({ seed: 82 }); startTopic(w2, 'colors', 1); w2.round = 1; w2.levelStartTime = w2.time - 73; w2._swap();
  assert.strictEqual(w2.state, 'talk', '72 s hard limit after 2 rounds');
  const w3 = mkWorld({ seed: 83, age: 6 }); startTopic(w3, 'add', 1);
  w3.levelStartTime = w3.time - 50; w3.round = 2; w3._prepareRound();
  assert.ok(w3.cur.short && w3.cur.k === 2 && w3.cur.m === 3, 'a late round is short (2 flights × the age\'s isles)');
  w3.round = 2; w3.levelStartTime = w3.time - 80; w3._swap();
  assert.strictEqual(w3.state, 'talk'); assert.strictEqual(w3.roundsPerLevel, 3, '75 s limit after ≥ 3 rounds');
});
test('world: surprises — robin (on its perch), possum (swings in hand over hand, hangs clear of every isle), snowflakes (≥ hitR + 40 from every isle; tap → a heart); chapters 0–2 rotate, night = snowflakes', () => {
  const kinds = { robin: 0, possum: 0, snowflakes: 0 }, taps = { robin: 0, possum: 0, snowflakes: 0 };
  let heart = 0, swings = 0;
  for (const vp of SHAPES6) for (let s = 0; s < 3; s++) {
    const w = mkWorld({ seed: 90 + s, vp, surprise: true }), b = new KG.Bot(w, { skill: 1, seed: s });
    b.step = ((orig) => function (dt) { this._surp = { robin: false, possum: false, snowflakes: false }; this._key = this.world.level + ':' + this.world.round; return orig.call(this, dt); })(b.step);
    w.newSession();
    const byLevel = {};
    for (let i = 0; i < 30 * 480 && w.state !== 'sessionDone'; i++) {
      b.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) { b.onEvent(e); if (kinds[e.type] !== undefined) { kinds[e.type]++; byLevel[w.level] = e.type; } if (/Tap$/.test(e.type)) taps[e.type.replace('Tap', '')]++; }
      const L = w.layout;
      if (w.robin && w.robin.state === 'perch') { assert.ok(w.robin.x === L.perch.x && w.robin.y === L.perch.y, 'robin on its perch'); const h = w.robinHit(); if (h && !w._g && taps.robin < 3) assert.strictEqual(tap(w, h.x, h.y), 'robin'); }
      if (w.possum) {
        const g = w.possum;
        assert.ok(Math.abs(Math.hypot(g.bx - g.x, g.by - g.y) - CFG.possumArm) < 1e-6 && Math.abs(g.y - W_.lianaY(L, g.x)) < 1e-6, 'the body hangs at arm length under the hand on the liana');
        if (g.state === 'in' && g.t > 0.1) swings++;
        if (g.state === 'hang') {
          const box = { x: g.x - CFG.possumW / 2, y: g.y - 6, w: CFG.possumW, h: CFG.possumArm + CFG.possumH * 0.6 };
          for (const m of w.isles) if (m.state === 'rest') assert.ok(!overlap(box, W_.isleFoot(L, m.x, m.y)), vp.name + ' possum clear of the isles');
          const h = w.possumHit(); if (h && !w._g && taps.possum < 3) assert.strictEqual(tap(w, h.x, h.y), 'possum');
        }
      }
      if (w.snowflakes && w.snowflakes.state === 'swarm') {
        const F = w.snowflakes;
        for (const m of w.isles) if (m.state === 'rest') assert.ok(Math.hypot(F.x - m.x, F.y - (m.y - CFG.hitLift * L.itemH)) >= L.hitR + 40 - 6, vp.name + ' snowflakes clear of the isles');
        const h = w.snowflakesHit(); if (h && !w._g && taps.snowflakes < 3) { assert.strictEqual(tap(w, h.x, h.y), 'snowflakes'); assert.strictEqual(F.state, 'heart'); heart++; }
      }
    }
    if (byLevel[3]) assert.ok(['snowflakes', 'robin'].includes(byLevel[3]), 'night chapter: snowflakes (the robin when no free sky spot)');
    for (const lv of [0, 1, 2]) if (byLevel[lv]) assert.ok(['robin', 'possum'].includes(byLevel[lv]), 'chapters 0–2: robin / possum');
  }
  assert.ok(kinds.robin > 0 && kinds.possum > 0 && kinds.snowflakes > 0, 'all three surprises seen ' + JSON.stringify(kinds));
  assert.ok(taps.robin > 0 && taps.possum > 0 && taps.snowflakes > 0 && heart > 0 && swings > 0, 'all three tapped ' + JSON.stringify(taps));
});
test('world: KG.MIKA_POINTS / KG.ROCKET_POINTS are read at runtime (defaults when missing); rocketBox / rocket.top', () => {
  const keepB = KG.MIKA_POINTS, keepR = KG.ROCKET_POINTS;
  delete KG.MIKA_POINTS; delete KG.ROCKET_POINTS;
  const R = W_.rocketPoints(), B = W_.mikaPoints();
  assert.deepStrictEqual(R, { nozzle: [80, 276], seat: [80, 70], nose: [80, 8], com: [80, 170], w: 110, mikaScale: 0.8 });
  assert.deepStrictEqual(B.waist, [100, 188]);
  const L0 = W_.computeLayout(1100, 720, null, {}, 4, null);
  KG.ROCKET_POINTS = { nozzle: [80, 276], seat: [80, 90], nose: [80, 20], com: [80, 170], w: 120, mikaScale: 0.6 };
  const L1 = W_.computeLayout(1100, 720, null, {}, 4, null);
  assert.ok(L1.rocketS !== L0.rocketS && Math.abs(L1.mikaS - 0.6 * L1.rocketS) < 1e-9, 'scale from ROCKET_POINTS');
  KG.MIKA_POINTS = { waist: [100, 188], box: [30, 40, 170, 196] };
  const L2 = W_.computeLayout(1100, 720, null, {}, 4, null);
  assert.ok(L2.rocketS > L1.rocketS, 'a shorter Mika → a bigger rocket for the same rocketH');
  if (keepB) KG.MIKA_POINTS = keepB; else delete KG.MIKA_POINTS;
  if (keepR) KG.ROCKET_POINTS = keepR; else delete KG.ROCKET_POINTS;
  const w = mkWorld({ seed: 3 }); toPlay(w, 'colors', 1);
  const rb = w.rocketBox(), r = w.rocket;
  assert.ok(rb.x < r.x && rb.x + rb.w > r.x && rb.y + rb.h >= r.y && Math.abs(rb.y + 8 - r.top) < 1e-6, 'box around the rocket; top = its highest point');
  assert.ok(Math.abs(w.mika.x - (r.x + w.layout.seatDx)) < 1e-6 && Math.abs(w.mika.y - (r.y - w.layout.seatUp)) < 1e-6, 'Mika sits on the seat');
});
test('world: determinism — the same seed + inputs give the same events', () => {
  const runOne = () => {
    const w = mkWorld({ seed: 77, age: 5, surprise: true }), b = new KG.Bot(w, { skill: 0.7, seed: 5 });
    w.newSession();
    const out = [];
    for (let i = 0; i < 60 * 90; i++) { b.step(1 / 60); w.update(1 / 60); for (const e of w.drainEvents()) { b.onEvent(e); out.push(e.type + ':' + (e.x !== undefined ? e.x.toFixed(3) + ',' + e.y.toFixed(3) : '') + ':' + (e.id || '')); } }
    return out;
  };
  const a = runOne(), b = runOne();
  assert.ok(a.length > 150, 'events ' + a.length);
  assert.deepStrictEqual(a, b);
});
test('world: interpolation twins + alpha; Mika frames + lean; sub-steps ≤ 1/120 s; a 1 s frame is capped', () => {
  const w = mkWorld({ seed: 3 });
  toPlay(w, 'colors', 1);
  w.update(1 / 200);
  assert.ok(w.alpha >= 0 && w.alpha < 1);
  for (const m of w.isles) for (const f of ['x', 'y', 'rise', 'dip', 'wob', 'gold', 'alpha', 'rot', 'scale', 'stone', 'thingHop', 'thingS', 'thingA', 'wig', 'active']) assert.ok(fin(m['_p' + f], m[f]), 'isle _p' + f);
  for (const f of ['x', 'y', 'rot', 'lean', 'scarf']) assert.ok(fin(w.mika['_p' + f]), 'mika _p' + f);
  for (const f of ['x', 'y', 'rot', 'sx', 'sy', 'thrust', 'hop', 'scarf', 'noseX', 'noseY']) assert.ok(fin(w.rocket['_p' + f]), 'rocket _p' + f);
  tapIsle(w, w._target().id); until(w, x => x.phase === 'flight', 2, null, STEP);
  wait(w, 0.5);
  w.update(STEP);
  assert.ok(w.rocket._px !== w.rocket.x || w.rocket._py !== w.rocket.y, 'twins lag one step');
  assert.strictEqual(w.mika.frame, 'look');
  assert.ok(w.puffs.length > 5 && w.puffs.every(p => fin(p._px, p._py, p.r, p.a)), 'exhaust puffs');
  assert.ok(Math.abs(w.mika.lean) <= 0.12 + 1e-9, 'inertial lean bounded');
  const frames = ['idle', 'blink', 'talk', 'happy', 'cheer', 'think', 'oops', 'wave', 'giggle', 'look'];
  assert.ok(frames.includes(w.mika.frame));
  assert.ok(CFG.step <= 1 / 120 + 1e-12);
  const w2 = mkWorld({ seed: 3 }); w2.newSession();
  const t0 = w2.time; w2.update(5); assert.ok(Math.abs(w2.time - t0 - 1) < 0.01);
  w2.update(0); w2.update(NaN); w2.update(-1);
  assert.ok(Math.abs(w2.time - t0 - 1) < 0.01);
});

// =====================================================================================================================  bot sessions (all events, timing)
function session(o) {
  const w = mkWorld(o), b = new KG.Bot(w, { skill: o.skill === undefined ? 0.8 : o.skill, seed: o.seed + 3, pace: o.pace || 'quick' });
  w.newSession();
  const S = { evs: [], chapters: [], rounds: [], types: {}, t: 0, dockErr: 0, flights: [], off: 0 };
  let c0 = 0, r0 = 0, sig = '', last = 0;
  const dt = 1 / 30;
  while (w.state !== 'sessionDone' && S.t < 900) {
    b.step(dt); w.update(dt); S.t += dt;
    const L = w.layout;
    for (const e of w.drainEvents()) {
      b.onEvent(e); S.types[e.type] = (S.types[e.type] || 0) + 1;
      if (!NON_POSITIONAL.includes(e.type)) {
        assert.ok(fin(e.x, e.y), e.type + ' has x, y');
        assert.ok(e.x >= 0 && e.x <= L.W && e.y >= 0 && e.y <= L.H, e.type + ' on screen');
      }
      if (e.type === 'level') c0 = w.time;
      if (e.type === 'levelDone') S.chapters.push(w.time - c0);
      if (e.type === 'round') r0 = w.time;
      if (e.type === 'roundDone') S.rounds.push({ dur: w.time - r0, stars: e.stars });
      if (e.type === 'dock') { S.dockErr = Math.max(S.dockErr, e.err); S.flights.push(e.time); }
      if (e.type === 'homeLand') S.dockErr = Math.max(S.dockErr, e.err);
      if (e.type === 'ask') assert.ok(e.promptKey && e.params && typeof e.first === 'boolean' && ['match', 'countSeq', 'countSel'].includes(e.mode));
      if (e.type === 'right') assert.ok(e.mode && e.flight >= 0 && e.k >= 2 && e.left >= 0 && e.thing && (e.mode !== 'countSeq' || e.count === e.flight + 1));
      assert.ok(DESIGN_EVENTS.includes(e.type), 'unknown event ' + e.type);
    }
    const r = w.rocket, bo = w.mika;
    assert.ok(fin(bo.x, bo.y, bo.lean, r.x, r.y, r.rot, r.sq, r.thrust) && w.isles.every(m => fin(m.x, m.y, m.dip, m.wob, m.scale, m.rot)) && w.puffs.every(p => fin(p.x, p.y)), 'no NaN');
    // everything on screen: resting isles + stones inside the safe screen, the rocket's nozzle on screen
    for (const m of w.isles) if (m.state === 'rest' || m.state === 'stone' || m.state === 'docked') {
      const f = m.state === 'stone' ? W_.stoneFoot(L, m.x, m.y) : W_.isleFoot(L, m.x, m.y);
      if (f.x < L.ins.left - 2 || f.x + f.w > L.W - L.ins.right + 2 || f.y < L.ins.top - 2 || f.y + f.h > L.H - L.ins.bottom + 2) S.off++;
    }
    if (r.x < L.ins.left - 2 || r.x > L.W - L.ins.right + 2 || r.y < L.play.y0 || r.y > L.H - L.ins.bottom) S.off++;
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.flight;
    if (s2 !== sig) { sig = s2; last = S.t; } else assert.ok(S.t - last < 60 || w.phase === 'play', 'stuck in ' + s2);
  }
  S.w = w; S.bot = b;
  return S;
}
test('bot: a full toddler-paced session per age reaches sessionDone; ≥ 1★ every round; chapters 45–105 s; ≤ 8 min; docks within 2 px; flights 1.2–2.4 s; no stuck state, no NaN, all on screen', () => {
  const all = {};
  for (const age of AGES) for (const vp of [VP_LAND, VP_PORT]) {
    const S = session({ seed: 40 + age, age, vp, pace: 'toddler', surprise: true, skill: 0.75 });
    assert.strictEqual(S.w.state, 'sessionDone', `age ${age} ${vp.name}`);
    assert.strictEqual(S.chapters.length, 4);
    assert.ok(S.rounds.length >= 8 && S.rounds.every(r => r.stars >= 1 && r.stars <= 3));
    const mean = S.chapters.reduce((a, b) => a + b, 0) / 4;
    assert.ok(mean >= 45 && mean <= 105, `age ${age} chapter mean ${mean.toFixed(1)} s`);   // DESIGN target 60–100 s for a typical 4-year-old (sims tune it)
    assert.ok(S.chapters.every(c => c < 125), 'every chapter < 125 s');
    assert.ok(S.t <= 8 * 60, 'session ' + (S.t / 60).toFixed(2) + ' min');
    assert.ok(S.rounds.every(r => r.dur < 70), 'no stuck round');
    assert.ok(S.dockErr <= 2, 'dock error ' + S.dockErr);
    assert.ok(S.flights.every(f => f >= 1.2 - 1e-6 && f <= 2.42), 'flight durations ' + Math.min(...S.flights).toFixed(2) + '–' + Math.max(...S.flights).toFixed(2));
    assert.strictEqual(S.off, 0, 'off screen frames');
    Object.assign(all, S.types);
    console.log(`    age ${age} ${vp.name.padEnd(34)} session ${(S.t / 60).toFixed(2)} min · chapters ${S.chapters.map(c => c.toFixed(0)).join(' / ')} s · rounds ${(S.rounds.reduce((a, r) => a + r.dur, 0) / S.rounds.length).toFixed(1)} s · ★ ${S.rounds.map(r => r.stars).join('')}`);
  }
  for (const t of ['session', 'level', 'round', 'rise', 'ask', 'next', 'right', 'aim', 'launch', 'dock', 'sink', 'stone', 'garland', 'finale', 'finaleLift', 'loop', 'homeLand',
    'fireworks', 'roundDone', 'wipe', 'wrong', 'talk', 'talkResult', 'levelDone', 'sessionDone', 'count', 'homeBadge']) assert.ok(all[t], 'event seen: ' + t);
});
test('bot: quick bot sessions (skill 1 and 0.5) on 4 viewports, every age; perfect play = 3★', () => {
  for (const age of AGES) for (const vp of [VP_LAND, VP_PORT, VP_IPAD, VIEWPORTS[7]]) {
    const S = session({ seed: 60 + age, age, vp, skill: 1, surprise: true });
    assert.strictEqual(S.w.state, 'sessionDone');
    assert.ok(S.rounds.every(r => r.stars === 3), 'skill 1 → 3★');
    assert.ok(S.t < 7 * 60, 'quick perfect session ' + (S.t / 60).toFixed(2));
    assert.strictEqual(S.off, 0, 'off screen');
    const S2 = session({ seed: 70 + age, age, vp, skill: 0.5, surprise: true });
    assert.strictEqual(S2.w.state, 'sessionDone');
    assert.ok(S2.rounds.every(r => r.stars >= 1), '≥ 1★');
    assert.ok(S2.t <= 8 * 60, 'session ≤ 8 min at skill 0.5: ' + (S2.t / 60).toFixed(2));
    assert.ok(S.bot.stats.right > 0 && S2.bot.stats.wrong > 0);
    assert.ok(S.dockErr <= 2 && S2.dockErr <= 2);
  }
});

test('integration: with KG.GardenArt loaded (its robin perch + sagging possum liana), bot sessions finish; surprises use the art anchors', () => {
  const fs = require('fs'), { resolve } = require('./load');
  if (!fs.existsSync(resolve('garden_art.js'))) { console.log('    (garden_art.js not there yet: skipped)'); return; }
  const B2 = load(['rng.js', 'content.js', 'mika_points.js', 'world.js', 'weather.js', 'bot.js', 'garden_art.js']);
  const seen = {};
  for (const vp of [VP_IPAD, VP_PORT, VP_LAND]) {
    const w = new B2.World({ seed: 5, age: 4 }); w.setViewport(vp.W, vp.H, vp.ins);
    const L = w.layout, P = B2.GardenArt.robinPerch(L);
    assert.ok(P && Math.abs(L.perch.x - P.x) < 1e-9 && Math.abs(L.perch.y - P.y) < 1e-9, vp.name + ' perch from GardenArt');
    const b = new B2.Bot(w, { skill: 0.8, seed: 2 }); w.newSession();
    let t = 0;
    while (w.state !== 'sessionDone' && t < 600) {
      b.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) { b.onEvent(e); seen[e.type] = (seen[e.type] || 0) + 1; }
      if (w.robin && w.robin.state === 'perch') assert.ok(w.robin.x === L.perch.x && w.robin.y === L.perch.y);
      if (w.possum) assert.ok(Math.abs(w.possum.y - B2.World.lianaY(L, w.possum.x)) < 1e-6, 'the possum\'s hand on the sagging liana');
    }
    assert.strictEqual(w.state, 'sessionDone', vp.name);
  }
  assert.ok(seen.robin || seen.possum || seen.snowflakes, 'surprises came');
});

// =====================================================================================================================  weather
test('weather: garden seasons (spring → summer → autumn → winter, all daylight), crossfade, ambient fields (night = lit windows, snow, stars 0), env names', () => {
  const sky = [['#A9D3EA', '#FBE3CF'], ['#6FBDE8', '#D2EDF7'], ['#B9A8D8', '#F8CFA8'], ['#AFC3D6', '#E4ECF2']];
  const names = ['spring', 'summer', 'autumn', 'winter'];
  for (let i = 0; i < 4; i++) {
    const wx = new KG.Weather({ width: 1280, height: 720, seed: 3, weather: i });
    wx.update(0.5);
    const a = wx.ambient;
    assert.strictEqual(a.skyTop, sky[i][0]); assert.strictEqual(a.skyBottom, sky[i][1]);
    assert.strictEqual(a.mood, names[i]); assert.strictEqual(a.env, names[i]); assert.strictEqual(a.moodIndex, i); assert.strictEqual(a.season, i);
    for (const f of ['skyTop', 'skyMid', 'skyBottom', 'tint', 'light', 'sunX', 'sunY', 'sunA', 'dark', 'wind', 'gust', 'rain', 'rainbow', 'mood', 'moodIndex', 'env', 'envFrom', 'envMix',
      'moonA', 'moonX', 'moonY', 'stars', 'night', 'mist', 'rays', 'snow', 'party']) assert.ok(a[f] !== undefined, 'ambient.' + f);
    assert.strictEqual(a.rainbow, 0); assert.strictEqual(a.gust, 0);
    if (i === 3) assert.strictEqual(a.rain, 0, 'no rain in winter'); else assert.ok(a.rain >= 0 && a.rain <= 0.6, 'rain ' + a.rain);
    assert.strictEqual(a.night, [0, 0, 0.1, 0.6][i], 'lit windows'); assert.strictEqual(a.snow, i === 3 ? 1 : 0);
    assert.strictEqual(a.moonA, 0); assert.strictEqual(a.stars, 0); assert.ok(a.sunA > 0 && a.light >= 0.9, 'daylight in every season');
    for (const p of wx.particles) { assert.ok(KG.Weather.SPRITES.includes(p.sprite) || p.kind === 'rain' || p.kind === 'splash', 'sprite ' + p.sprite); for (const f of ['type', 'sprite', 'x', 'y', 'size', 'rot', 'alpha', 'layer', 'kind']) assert.ok(p[f] !== undefined, 'particle.' + f); }
  }
  // winter is a pale snow day, not a night sky: every sky colour is light
  const lum = h => { const n = parseInt(h.slice(1), 16); return 0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255); };
  for (const [t, b] of sky) assert.ok(lum(t) > 150 && lum(b) > 150, 'light sky ' + t);
  const wx = new KG.Weather({ width: 1280, height: 720, seed: 3, weather: 0 });
  wx.setWeather(3);
  for (let i = 0; i < 75; i++) wx.update(1 / 60);
  assert.ok(wx.ambient.envMix > 0.2 && wx.ambient.envMix < 0.8 && wx.ambient.envFrom === 'spring' && wx.ambient.env === 'winter');
  assert.ok(wx.ambient.night > 0.1 && wx.ambient.night < 0.5 && wx.ambient.snow > 0.2 && wx.ambient.snow < 0.8, 'windows light up + snow fades in');
  for (let i = 0; i < 400; i++) wx.update(1 / 60);
  assert.strictEqual(wx.ambient.envMix, 1);
  const snow = wx.particles.filter(p => p.kind === 'snow');
  assert.ok(snow.length > 20 && snow.every(p => p.sprite === 'snow'), 'winter snowfall ' + snow.length);
  assert.ok(!wx.particles.some(p => p.kind === 'fall' || p.sprite === 'butterfly'), 'the spring petals / butterflies have gone');
  const y0 = snow.map(p => p.y); wx.update(1 / 60);
  const dy = snow.map((p, i) => p.y - y0[i]).filter(d => Math.abs(d) < 50);
  assert.ok(dy.every(d => d > 0 && d < 70 / 60 + 1e-6), 'snow falls gently (≤ 70 px/s)');
  assert.ok(wx.particles.length <= KG.Weather.CAP);
  const wm = new KG.Weather({ width: 1280, height: 720, seed: 3, weather: 0 }); wm.update(1);
  assert.ok(wm.particles.some(p => p.sprite === 'petal' && p.kind === 'fall') && wm.particles.some(p => p.sprite === 'butterfly'), 'spring petals + butterflies');
  const wn = new KG.Weather({ width: 1280, height: 720, seed: 3, weather: 1 }); wn.update(1);
  assert.ok(wn.particles.some(p => p.sprite === 'sparkle') && wn.particles.some(p => p.sprite === 'mote') && !wn.particles.some(p => p.kind === 'fall'), 'summer motes + glints');
  const ws = new KG.Weather({ width: 1280, height: 720, seed: 3, weather: 2 }); for (let i = 0; i < 120; i++) ws.update(1 / 60);
  const lv = ws.particles.filter(p => p.sprite === 'leaf');
  assert.ok(lv.length > 8 && lv.every(p => ['#C9A060', '#B8875A', '#D4B47C', '#A9805A'].includes(p.color)), 'autumn leaves (ochre / amber, never answer orange)');
  // the season wipe by season
  const main = ['petal', 'sparkle', 'leaf', 'snow'];
  for (let i = 0; i < 4; i++) {
    const wz = new KG.Weather({ width: 1280, height: 720, seed: 4, weather: i });
    wz.wipeParticles({ x: 1, y: 0 });
    const sw = wz.particles.filter(p => p.kind === 'sweep');
    assert.ok(sw.length > 40 && sw.length <= 60 && sw.filter(p => p.sprite === main[i]).length > 30, names[i] + ' wipe ' + sw.length);
    sw.forEach(p => assert.ok(KG.Weather.SPRITES.includes(p.sprite)));
  }
});
test('weather: windSource follows the world (summer: still air, no gusts; autumn: breezy, gentle gusts); bursts incl. snowflakes + leaves + snow; wipeParticles ≤ 120 + 60; party; resize with a layout', () => {
  const w = mkWorld({ seed: 5 }); w.newSession(); w.startLevel(1);
  const wx = new KG.Weather({ width: w.layout.W, height: w.layout.H, seed: 1, layout: w.layout, weather: 1 });
  wx.windSource = w;
  let maxW = 0;
  for (let i = 0; i < 60 * 20; i++) { w.update(1 / 60); wx.update(1 / 60); assert.strictEqual(wx.wind, w.wind); assert.strictEqual(w.gust, 0); maxW = Math.max(maxW, Math.abs(w.wind)); }
  assert.ok(maxW > 1 && maxW <= 8, 'gentle breeze ' + maxW.toFixed(1));
  { // autumn (level 2): a breeze with a few gentle gusts; spring a gentle breeze; winter calm
    const wa = mkWorld({ seed: 5 }); wa.newSession(); wa.startLevel(2);
    let mA = 0, g = 0;
    for (let i = 0; i < 60 * 40; i++) { wa.update(1 / 60); mA = Math.max(mA, Math.abs(wa.wind)); g = Math.max(g, wa.gust); }
    assert.ok(g > 0.5 && mA > 8 && mA <= 32, 'autumn gusts stay gentle ' + mA.toFixed(1));
    for (const [lv, hi] of [[0, 7], [3, 4]]) {
      const ww = mkWorld({ seed: 5 }); ww.newSession(); ww.startLevel(lv);
      let m = 0;
      for (let i = 0; i < 60 * 20; i++) { ww.update(1 / 60); assert.strictEqual(ww.gust, 0); m = Math.max(m, Math.abs(ww.wind)); }
      assert.ok(m <= hi, 'season ' + lv + ' breeze ' + m.toFixed(1));
    }
  }
  assert.strictEqual(wx.canopyY, w.layout.canopyY);
  for (const k of ['stars', 'sparkle', 'confetti', 'snowflakes', 'fireflies', 'leaves', 'petals', 'snow', 'season', 'dots']) wx.burst(400, 300, { kind: k, n: 30 });
  assert.ok(wx.particles.some(p => p.sprite === 'snow' && p.kind === 'puff'), 'a puff of snow');
  assert.ok(wx.particles.filter(p => p.kind !== 'sweep').length <= 120);
  wx.burst(400, 600, { kind: 'snowflakes', n: 40 });
  assert.ok(wx.particles.filter(p => p.kind === 'fburst').length >= 30, 'the finale snowflakes burst (warm sparkles)');
  for (let i = 0; i < 30; i++) wx.update(1 / 60);
  assert.ok(wx.particles.filter(p => p.kind === 'fburst').every(p => p.y < 600), 'the snowflakes fly up');
  wx.wipeParticles({ x: 1, y: 0 });
  const sw = wx.particles.filter(p => p.kind === 'sweep');
  assert.ok(sw.length > 40 && sw.length <= 60 && sw.filter(p => p.sprite === 'sparkle').length > 30, 'summer sparkle sweep ' + sw.length);
  for (let i = 0; i < 120; i++) wx.update(1 / 60);
  assert.strictEqual(wx.particles.filter(p => p.kind === 'sweep').length, 0, 'the sweep leaves');
  wx.setParty(true); for (let i = 0; i < 180; i++) wx.update(1 / 60);
  assert.ok(wx.ambient.party > 0.9 && wx.particles.some(p => /confetti/.test(p.sprite)));
  w.setViewport(720, 1561, null); wx.resize(720, 1561, w.layout);
  assert.strictEqual(wx.canopyY, w.layout.canopyY); assert.strictEqual(wx.width, 720);
  for (let i = 0; i < 60; i++) wx.update(1 / 60);
  wx.particles.forEach(p => assert.ok(fin(p.x, p.y, p.alpha)));
});

test('weather: garden rain (§00) — spring showers come and go (≈ 0.35), summer short sun showers (≈ 0.2), autumn steady drizzle (≈ 0.5), winter none; streaks ≤ 60 (≤ 25 % front, alpha ≤ 0.35), splashes only below canopyY; caps; smooth; deterministic; speed-invariant', () => {
  const L = { canopyY: 600, play: { y1: 600 } };
  const runSeason = (k, seed, T, dt) => {
    const wx = new KG.Weather({ width: 1280, height: 720, seed, layout: L, weather: k });
    const st = { rain: [], maxR: 0, maxS: 0, maxAll: 0, jump: 0, frontBad: 0, sig: '' };
    let prev = wx.ambient.rain;
    for (let f = 0, nF = Math.round(T / dt); f < nF; f++) {
      wx.update(dt);
      const a = wx.ambient.rain, R = wx.particles.filter(p => p.kind === 'rain'), S = wx.particles.filter(p => p.kind === 'splash');
      st.rain.push(a); st.jump = Math.max(st.jump, Math.abs(a - prev) / dt); prev = a;
      st.maxR = Math.max(st.maxR, R.length); st.maxS = Math.max(st.maxS, S.length);
      st.maxAll = Math.max(st.maxAll, wx.particles.filter(p => p.kind !== 'sweep').length);
      const fr = R.filter(p => p.layer === 'front').length;
      if (fr > Math.ceil(0.25 * R.length) + 1) st.frontBad++;
      for (const p of R) {
        assert.ok(fin(p.x, p.y, p.size, p.rot, p.alpha) && p.type === 'rain', 'rain fields');
        assert.ok(p.size >= 14 && p.size <= 26 && p.alpha <= 0.35 + 1e-9 && Math.abs(p.rot) <= 0.35 + 1e-9 && (p.layer === 'back' || p.layer === 'front'));
      }
      for (const p of S) { assert.ok(p.y > L.canopyY && p.layer === 'back' && p.type === 'splash' && p.alpha <= 0.35 + 1e-9 && fin(p.x, p.size), 'splash on the lawn'); }
    }
    st.sig = wx.particles.map(p => p.kind + p.x.toFixed(2) + ',' + p.y.toFixed(2)).join('|') + wx.ambient.rain.toFixed(6);
    st.wx = wx;
    return st;
  };
  const frac = (a, lo) => a.filter(v => v > lo).length / a.length;
  for (const seed of [3, 17]) {
    const sp = runSeason(0, seed, 100, 1 / 60), su = runSeason(1, seed, 200, 1 / 60), au = runSeason(2, seed, 60, 1 / 60), wi = runSeason(3, seed, 60, 1 / 60);
    // spring: showers of ≈ 0.35 for ≈ 6 s of every 20 s — some rain, some dry, never heavy
    assert.ok(Math.max(...sp.rain) > 0.3 && Math.max(...sp.rain) <= 0.36, 'spring peak ' + Math.max(...sp.rain));
    assert.ok(frac(sp.rain, 0.02) > 0.2 && frac(sp.rain, 0.02) < 0.5 && frac(sp.rain, 0.02) < 1, 'spring showers come and go ' + frac(sp.rain, 0.02));
    // summer: a short sun shower now and then (≈ 0.2)
    assert.ok(Math.max(...su.rain) > 0.15 && Math.max(...su.rain) <= 0.21 && frac(su.rain, 0.02) > 0.05 && frac(su.rain, 0.02) < 0.25, 'summer sun showers ' + frac(su.rain, 0.02));
    // autumn: steady drizzle ≈ 0.5 (+ the leaves)
    const au2 = au.rain.slice(60);
    assert.ok(Math.min(...au2) > 0.42 && Math.max(...au2) < 0.58, 'autumn drizzle');
    assert.ok(au.maxR > 30 && au.maxR <= KG.Weather.RAIN_CAP && au.maxS > 0 && au.maxS <= KG.Weather.SPLASH_CAP, 'autumn streaks ' + au.maxR + ' splashes ' + au.maxS);
    assert.ok(au.wx.particles.some(p => p.sprite === 'leaf'), 'autumn leaves still fall');
    // winter: snow, no rain
    assert.strictEqual(Math.max(...wi.rain), 0); assert.strictEqual(wi.maxR, 0); assert.strictEqual(wi.maxS, 0);
    for (const st of [sp, su, au, wi]) {
      assert.ok(st.maxAll <= KG.Weather.CAP, 'cap 120: ' + st.maxAll);
      assert.strictEqual(st.frontBad, 0, '≤ 25 % front streaks');
      assert.ok(st.jump < 1.2, 'rain fades in / out smoothly (' + st.jump.toFixed(2) + '/s)');
    }
    // determinism: same seed → the same rain; frame-rate / ?speed invariant (fixed 1/60 steps)
    assert.strictEqual(runSeason(2, seed, 20, 1 / 60).sig, runSeason(2, seed, 20, 1 / 60).sig);
    assert.strictEqual(runSeason(0, seed, 30, 1 / 60).sig, runSeason(0, seed, 30, 1 / 20).sig, 'same rain at 3× speed frames');
  }
  assert.notStrictEqual(runSeason(0, 3, 30, 1 / 60).sig, runSeason(0, 4, 30, 1 / 60).sig, 'the seed moves the showers');
  // caps with bursts + the wipe on top of the autumn drizzle; crossfade autumn → winter stops the rain smoothly; resize keeps splashes on the lawn
  const wx = runSeason(2, 5, 5, 1 / 60).wx;
  for (const k of ['confetti', 'snowflakes', 'leaves']) wx.burst(400, 300, { kind: k, n: 40 });
  wx.wipeParticles({ x: 1, y: 0 });
  for (let i = 0; i < 60; i++) { wx.update(1 / 60); assert.ok(wx.particles.filter(p => p.kind !== 'sweep').length <= 120 && wx.particles.filter(p => p.kind === 'sweep').length <= 60); }
  wx.resize(720, 1280, { canopyY: 1100, play: { y1: 1100 } });
  assert.ok(wx.particles.filter(p => p.kind === 'splash').every(p => p.y > 1100));
  wx.setWeather(3);
  let pr = wx.ambient.rain;
  for (let i = 0; i < 60 * 6; i++) { wx.update(1 / 60); assert.ok(Math.abs(wx.ambient.rain - pr) < 0.02, 'smooth stop'); pr = wx.ambient.rain; wx.particles.filter(p => p.kind === 'splash').forEach(p => assert.ok(p.y > 1100)); }
  assert.ok(wx.ambient.rain < 0.01 && !wx.particles.some(p => p.kind === 'rain'), 'winter: the rain has stopped');
});
test('world: flower fold (§00) over whole rounds — bud 1 while hidden, opening 1 → 0 as it rises, 0 at rest / docked, 0 → 1 as it sinks, → 0.55 as it shrinks to a stone; _pfold twin', () => {
  for (const seed of [2, 9]) {
    const w = mkWorld({ seed, age: 5 }); startTopic(w, 'colors', 1);
    const last = {}, seen = { rise: 0, sink: 0, stone: 0, rest: 0, docked: 0 };
    let rounds = 0;
    for (let i = 0; i < 120 * 80 && rounds < 2; i++) {
      if (inPlay(w)) { tapIsle(w, w._target().id); }
      w.update(STEP);
      for (const e of w.drainEvents()) if (e.type === 'roundDone') rounds++;
      for (const m of w.isles) {
        assert.ok(fin(m.fold, m._pfold) && m.fold >= 0 && m.fold <= 1, 'fold in 0..1');
        const p = last[m.id];
        if (m.state === 'hidden') assert.strictEqual(m.fold, 1);
        if (m.state === 'rest' || m.state === 'docked') { assert.strictEqual(m.fold, 0); seen[m.state]++; }
        if (m.state === 'rise') { seen.rise++; if (p && p.state === 'rise') assert.ok(m.fold <= p.fold + 1e-12, 'opens monotonically'); }
        if (m.state === 'sink') { seen.sink++; if (p && p.state === 'sink') assert.ok(m.fold >= p.fold - 1e-12, 'folds up as it sinks'); }
        if (m.state === 'stone') { seen.stone++; assert.ok(m.fold <= CFG.stoneFold + 1e-9 && m.fold >= 0); if (p && p.state === 'stone') assert.ok(m.fold >= p.fold - 1e-12); }
        if (m.state === 'gone' && p && p.state === 'sink') assert.ok(p.fold > 0.95, 'fully folded before it goes');
        if (p && m.state === 'stone' && m.stoneT >= CFG.stoneTime) assert.ok(Math.abs(m.fold - 0.55) < 1e-9, 'a stone is a half-closed bud');
        last[m.id] = { state: m.state, fold: m.fold };
      }
    }
    assert.ok(rounds >= 1 && Object.values(seen).every(n => n > 0), 'every state seen ' + JSON.stringify(seen));
  }
  assert.strictEqual(CFG.stoneFold, 0.55);
});

// =====================================================================================================================  runner
const only = process.argv[2];
let fail = 0, ran = 0;
const T0 = Date.now();
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  ran++;
  const t1 = Date.now();
  try { t.fn(); console.log('  ok  ' + t.name + ' (' + ((Date.now() - t1) / 1000).toFixed(1) + ' s)'); }
  catch (e) { fail++; console.log('  FAIL ' + t.name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n       ') : e)); }
}
console.log(`\n${ran - fail}/${ran} passed in ${((Date.now() - T0) / 1000).toFixed(1)} s`);
process.exit(fail ? 1 : 0);
