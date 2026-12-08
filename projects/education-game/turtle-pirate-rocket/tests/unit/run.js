#!/usr/bin/env node
// Coco's Coconut Rocket — headless unit tests for rng / content / world / weather / bot (DESIGN §2, §5.1–5.5, docs/MECHANICS.md).
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
// (tests/unit/i18n_voice.test.js and isle_art.test.js are the other engineers' suites and run on their own.)
'use strict';
const assert = require('assert');
const fs = require('fs');
const { load, resolve } = require('./load');

const FILES = ['rng.js', 'content.js', 'coco_points.js', 'world.js', 'weather.js', 'bot.js'].filter(f => f !== 'coco_points.js' || fs.existsSync(resolve(f)));
const CR = load(FILES);
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const AGES = [3, 4, 5, 6, 7];
const C = CR.Content;
const CFG = CR.CONFIG;
const W_ = CR.World;
const J = v => JSON.parse(JSON.stringify(v));   // objects from the vm sandbox have other prototypes
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);
const fin = (...v) => v.every(Number.isFinite);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const STEP = 1 / 120;
const DEG = Math.PI / 180;

// ---------- independent copies of the DESIGN tables (§2, §3, §5.1)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange'], ['red', 'orange']];
const S_BASE = { 3: 190, 4: 190, 5: 176, 6: 160, 7: 160 };
const OBJS = ['ball', 'pail', 'shell', 'kite', 'umbrella'];
const CONE = { 3: 70, 4: 40, 5: 32, 6: 32, 7: 32 };
function wantKM(age, ri, level, short) {
  if (ri === 0 && level === 0) return [2, 2];
  const km = (age <= 3 ? [[2, 2], [2, 2], [3, 2], [3, 2]] : age === 4 ? (level === 0 ? [[2, 2], [2, 3], [3, 2], [3, 3]] : [[2, 2], [3, 2], [3, 3], [3, 3]])
    : age === 5 ? [[3, 2], [3, 3], [3, 3], [4, 3]] : [[3, 3], [4, 3], [4, 3], [4, 3]])[ri].slice();
  if (short && ri > 0) km[0] = 2;
  return km;
}
const AGE_MAX = { 3: [3, [2]], 4: [3, [2, 3]], 5: [4, [2, 3]], 6: [4, [2, 3]], 7: [4, [2, 3]] };
const DESIGN_EVENTS = ['session', 'level', 'round', 'rise', 'ask', 'next', 'right', 'aim', 'launch', 'dock', 'sink', 'stone', 'count', 'homeBadge', 'garland',
  'finale', 'finaleLift', 'loop', 'homeLand', 'fireworks', 'roundDone', 'wipe', 'wrong', 'squish', 'soft', 'hint', 'assistArmed', 'assist', 'idle', 'pokeBobo',
  'toucan', 'toucanTap', 'gibbon', 'gibbonTap', 'fireflies', 'firefliesTap', 'talk', 'talkAsk', 'talkResult', 'levelDone', 'sessionDone',
  'grab', 'aimChange', 'plop', 'slingHint', 'bounce', 'home', 'pouch', 'flag', 'treasure'];
const NON_POSITIONAL = ['session', 'talkAsk', 'talkResult', 'levelDone', 'sessionDone'];

function dev(name, cw, ch, ci) {
  const { W, H } = W_.logicalSize(cw, ch), s = Math.min(W, H) / Math.min(cw, ch), ins = {};
  for (const k of ['top', 'right', 'bottom', 'left']) ins[k] = Math.round(((ci || {})[k] || 0) * s);
  return { W, H, ins, name };
}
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

// ---------- helpers
function mkWorld(o) {
  o = o || {};
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [], nightSurprise: null }, o.config || {});
  const w = new CR.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
  const v = o.vp || VP_IPAD;
  w.setViewport(v.W, v.H, v.ins);
  return w;
}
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
/** Grab the rocket at its centre, drag in n moves (1/60 s apart) to the finger point f, let go → pointerUp's result. */
function pullTo(w, f, n, onEv) {
  const c = w.rocketHit(), d = w.pointerDown(c.x, c.y);
  assert.strictEqual(d, 'grab', 'grabbed the rocket');
  n = n || 6;
  for (let i = 1; i <= n; i++) { w.pointerMove(c.x + (f.x - c.x) * i / n, c.y + (f.y - c.y) * i / n); w.update(1 / 60); for (const e of w.drainEvents()) if (onEv) onEv(e); }
  return w.pointerUp(f.x, f.y);
}
const pullIsle = (w, id, onEv) => pullTo(w, w.pullFor(id), 6, onEv);
function seaPoint(w) {   // open sea away from every island, sandbar and the rocket's grab circle
  const L = w.layout, s = L.sky, c = w.rocketHit();
  for (let y = L.horizonY + 20; y < L.canopyY - 10; y += 10) for (let x = s.x0 + 20; x < s.x1 - 20; x += 10) {
    if (Math.hypot(x - c.x, y - c.y) < CFG.grabR + 20 || W_.boxGap({ x, y, w: 0, h: 0 }, w.rocketBox()) < 10) continue;
    if (w.isles.every(m => m.state === 'gone' || m.state === 'hidden' || Math.hypot(x - m.x, y - (m.y - CFG.hitLift * L.itemH * m.scale)) > L.hitR + 10)) return { x, y };
  }
  return null;
}
function overlap(a, b) { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h; }
/** Fly to the target (pull & release, or opts.tap) with 1/120 s frames → {id, dock, trace}; opts.onStep(w, t) may act. */
function fly(w, opts) {
  opts = opts || {};
  const a = w.answer(); assert.ok(a && a.isle, 'an answer in play');
  const id = a.isle, m = w.isleById(id), ev = [];
  let dock = null, t = 0;
  const trace = { pts: [], events: ev, id, plan: null, launch: null };
  const onEv = e => { ev.push(e); if (e.type === 'dock') dock = e; if (e.type === 'launch') { trace.launch = e; trace.launchT = t; } };
  if (opts.tap) assert.strictEqual(tapIsle(w, id), 'isle');
  else assert.strictEqual(pullIsle(w, id, onEv), 'launch');
  for (const e of w.drainEvents()) onEv(e);
  while (!dock && t < 6) {
    if (opts.onStep) opts.onStep(w, t);
    w.update(STEP); t += STEP;
    for (const e of w.drainEvents()) onEv(e);
    const r = w.rocket, F = w._fl;
    if (F && F.kind === 'flight' && !trace.plan) trace.plan = F.plan;
    if (F && F.kind === 'flight') trace.pts.push({ t: F.t, x: r.x, y: r.y, rot: r.rot, vx: r.vx, vy: r.vy, speed: r.speed, state: r.state, W: w.layout.W, H: w.layout.H, T: F.plan.T });
  }
  assert.ok(dock, 'docked ' + ev.map(e => e.type + (e.id ? ":" + e.id : "")).join(" ") + " want " + id);
  trace.isle = m;
  return { id, dock, trace };
}
/** Plays the current round to its roundDone with right answers only (pulls, or taps when opts.tap; alternating with 'mix'). */
function playRound(w, onEv, how) {
  const evs = [], on = e => { evs.push(e); if (onEv) onEv(e); };
  for (let n = 0; n < 8 && w.state === 'round'; n++) {
    until(w, x => inPlay(x) || x.state !== 'round', 15, on);
    if (!inPlay(w)) break;
    const id = w._target().id, useTap = how === 'tap' || (how === 'mix' && n % 2 === 1);
    if (useTap) tapIsle(w, id); else assert.strictEqual(pullIsle(w, id, on), 'launch');
    for (const e of w.drainEvents()) on(e);
    until(w, x => x.phase !== 'aim' && x.phase !== 'flight', 6, on);
  }
  until(w, x => x.state !== 'round', 20, on);
  return evs;
}

// =====================================================================================================================  RNG / basics
test('rng: deterministic, ranges', () => {
  const a = new CR.RNG(42), b = new CR.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new CR.RNG('x');
  for (let i = 0; i < 1000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); }
  assert.strictEqual(new CR.RNG(7).fork(1).next(), new CR.RNG(7).fork(1).next());
});
test('logicalSize: short side 720, long side clamped 960..1600', () => {
  assert.deepStrictEqual(W_.logicalSize(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(W_.logicalSize(393, 852), { W: 720, H: 1561 });
  assert.deepStrictEqual(W_.logicalSize(1180, 820), { W: 1036, H: 720 });
  assert.deepStrictEqual(W_.logicalSize(1024, 768), { W: 960, H: 720 });
  assert.deepStrictEqual(W_.logicalSize(3000, 700), { W: 1600, H: 720 });
});

// =====================================================================================================================  layout
test('layout: DESIGN §2 fields — beach (home), sky, horizon, sea, shoreline, pad, slingshot, pouch, treasure map + stamp route, on every viewport × age', () => {
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = W_.computeLayout(v.W, v.H, v.ins, {}, age, null), tag = `${v.name} age ${age}`;
    for (const f of ['W', 'H', 'ins', 'portrait', 'tall', 'phone', 'bubble', 'hud', 'play', 'home', 'sky', 'canopyY', 'horizonY', 'sea', 'pad', 'sling', 'pouch', 'maxPull',
      'map', 'slots', 'mapX', 'mapBox', 'vine', 'vineBox', 'slingBox', 'boboH', 'rocketH', 'rocketS', 'S', 'itemH', 'hitR', 'perch', 'lane', 'liana', 'stampD', 'lanternW']) assert.ok(L[f] !== undefined, tag + ': layout.' + f);
    const sk = L.phone && L.portrait ? 1.15 : 1;
    assert.ok(L.S <= Math.round(S_BASE[age] * sk) && L.S >= 140, tag + ' S ' + L.S);
    assert.ok(Math.abs(L.itemH - Math.max(0.55 * L.S, L.phone && L.portrait ? 110 : 100)) < 1e-9, tag + ' itemH (floored at 100 / 110 on phone portrait)');
    assert.strictEqual(L.rocketH, L.phone ? 165 : 150);
    const ins = L.ins, yb = L.H - ins.bottom;
    if (L.portrait) {
      assert.ok(Math.abs(L.home.y0 - (yb - Math.round(280 * (L.tall ? 1.15 : 1)))) < 1e-9, tag + ' home band');
      assert.ok(Math.abs(L.pad.x - (ins.left + 170)) < 1e-9 && Math.abs(L.pad.y - (yb - 80)) < 1e-9, tag + ' pad');
      assert.ok(Math.abs(L.canopyY - (L.home.y0 + 30)) < 1e-9, tag + ' shoreline');
      assert.ok(Math.abs(L.map.x1 - (L.W - ins.right - 14)) < 1e-9 && L.map.y0 >= L.canopyY, tag + ' map on the beach, right');
    } else {
      const hw = L.home.x1 - ins.left, k = hw / 272;
      assert.ok(hw >= 230 - 1e-9 && hw <= 272 + 1e-9, tag + ' home column');
      assert.ok(Math.abs(L.pad.x - (ins.left + 150 * k)) < 1e-9 && Math.abs(L.pad.y - (yb - 70)) < 1e-9, tag + ' pad');
      assert.ok(Math.abs(L.canopyY - (yb - 70)) < 1e-9, tag + ' shoreline');
      assert.ok(Math.abs(L.map.x0 - (ins.left + 14)) < 1e-9 && Math.abs(L.map.y0 - (L.play.y0 + 6)) < 1e-9 && L.map.x1 <= L.home.x1, tag + ' map at the top of the home column');
    }
    assert.strictEqual(L.horizonY, Math.round(L.sky.y0 + 0.26 * (L.canopyY - L.sky.y0)), tag + ' horizon');
    assert.ok(L.sea.y0 === L.horizonY && L.sea.y1 === L.canopyY, tag + ' sea band');
    const s = L.sling;
    assert.ok(Math.abs(s.lx - (L.pad.x - 70)) < 1e-9 && Math.abs(s.rx - (L.pad.x + 70)) < 1e-9 && Math.abs(s.ly - (L.pad.y - 120)) < 1e-9 && Math.abs(s.postY - (L.pad.y + 30)) < 1e-9, tag + ' sling posts');
    assert.ok(L.maxPull === 150 && Math.abs(L.pouch.x - L.pad.x) < 1e-9 && L.pouch.y < L.pad.y && L.pouch.y > L.pad.y - L.rocketH, tag + ' pouch = the rocket\'s centre at rest');
    // the map: 4 stamp slots (Ø stampD) inside it along a zig-zag, the X at the end, clear of the bubble / HUD / slingshot, on screen
    const M = L.map, sd = L.stampD;
    assert.strictEqual(L.slots.length, 4);
    assert.ok(sd === (L.phone ? 52 : 44) && L.lanternW === sd, tag + ' stamp size');
    L.slots.forEach((p, j) => {
      assert.ok(p.x - sd / 2 >= M.x0 && p.x + sd / 2 <= M.x1 && p.y - sd / 2 >= M.y0 && p.y + sd / 2 <= M.y1, tag + ' slot ' + j + ' on the map');
      if (j) { assert.ok(p.x > L.slots[j - 1].x && Math.sign(p.y - L.slots[j - 1].y) !== 0, tag + ' a zig-zag route'); assert.ok(Math.hypot(p.x - L.slots[j - 1].x, p.y - L.slots[j - 1].y) >= sd, tag + ' stamps apart'); }
    });
    assert.ok(L.mapX.x > L.slots[3].x && L.mapX.x <= M.x1 && L.mapX.y >= M.y0 && L.mapX.y <= M.y1, tag + ' the X ends the route');
    const mb = L.mapBox;
    assert.ok(mb.x <= M.x0 && mb.x + mb.w >= M.x1 && mb.y <= M.y0 && mb.y + mb.h >= M.y1 && L.vineBox === L.mapBox || J(L.vineBox).x === mb.x, tag + ' mapBox (= vineBox)');
    assert.ok(M.x0 >= ins.left && M.x1 <= L.W - ins.right && M.y0 >= ins.top && M.y1 <= yb, tag + ' map on screen');
    for (const K of L.keep) assert.ok(!overlap({ x: M.x0, y: M.y0, w: M.x1 - M.x0, h: M.y1 - M.y0 }, K), tag + ' the map clear of the ' + K.kind);
    const posts = { x: s.lx - 14, y: s.ly - 14, w: s.rx - s.lx + 28, h: s.postY - s.ly + 14 };
    assert.ok(!overlap(posts, { x: M.x0, y: M.y0, w: M.x1 - M.x0, h: M.y1 - M.y0 }), tag + ' map clear of the slingshot');
    const rb = W_.rocketBoxAt(L, L.pad.x, L.pad.y, 0, 0);
    assert.ok(rb.x >= ins.left && rb.x + rb.w <= L.W - ins.right && rb.y >= L.play.y0 && rb.y + rb.h <= yb, tag + ' rocket in the pouch on screen');
    assert.ok(Math.abs(rb.h - 4 - L.rocketH) < 1e-6, tag + ' rocketH = nozzle → Coco\'s hat');
    assert.ok(L.perch.x > ins.left && L.perch.x < L.W - ins.right && L.perch.y > L.play.y0 && L.perch.y < yb, tag + ' parrot perch on screen');
    assert.ok(L.lane.y > L.horizonY && L.lane.y < L.canopyY, tag + ' dolphin lane in the sea');
  }
});
test('layout: island homes of whole rounds (11 viewports × 5 ages × m 2–3 × k ≤ 4, sandbars accumulating × 30 seeds) — in the sea, never overlapping each other / sandbars / slingshot / map / bubble / HUD; bearings apart', () => {
  let n = 0, strict = 0, lenOk = 0;
  const per = [];
  for (const v of VIEWPORTS) for (const age of AGES) {
    const L = W_.computeLayout(v.W, v.H, v.ins, {}, age, null), [K, MS] = AGE_MAX[age], ins = L.ins;
    let nn = 0, ss = 0;
    for (const m of MS) for (let seed = 1; seed <= 30; seed++) {
      const rr = new CR.RNG(seed * 31 + m), tg = [0, 1, 2, 3].map(() => rr.int(0, m - 1));
      const R = { k: K, m, seed: seed * 977 + 13, targets: tg }, RH = W_.roundHomes(L, R, {}), tag = `${v.name} age ${age} m ${m} seed ${seed}`;
      assert.strictEqual(RH.length, K);
      const stones = [];
      RH.forEach((F, j) => {
        const lv = F.relax, Rx = CFG.relax[Math.min(lv, 2)], t2 = tag + ' flight ' + j + ' (relax ' + lv + ')';
        assert.ok(lv <= 2, t2 + ' never a forced placement');
        assert.strictEqual(F.homes.length, m);
        assert.ok(Math.abs(F.start.x - L.pad.x) < 1e-9 && Math.abs(F.start.y - L.pad.y) < 1e-9, t2 + ' every flight starts at the slingshot');
        const feet = F.homes.map(p => W_.isleFoot(L, p.x, p.y));
        F.homes.forEach((p, i) => {
          const b = feet[i];
          assert.ok(fin(p.x, p.y), t2);
          assert.ok(p.y >= L.horizonY + Rx.seaTop - 1e-9, t2 + ' island top in the sea (≥ horizon + ' + Rx.seaTop + ')');
          assert.ok(b.x >= ins.left + Rx.edge - 1e-9 && b.x + b.w <= L.W - ins.right - Rx.edge + 1e-9 && b.y >= Math.max(ins.top + Rx.edge, L.play.y0) - 1e-9, t2 + ' inside the screen edges');
          assert.ok(b.y + b.h <= L.canopyY - Rx.canopy + 1e-9, t2 + ' above the shoreline');
          if (!L.portrait) assert.ok(b.x >= L.home.x1 + Rx.edge - 1e-9, t2 + ' right of the beach column');
          for (const Kp of L.keep) assert.ok(W_.boxGap(b, Kp) >= Rx.keep - 1e-9, t2 + ' clear of the ' + Kp.kind);
          assert.ok(W_.boxGap(b, L.mapBox) >= Rx.vine - 1e-9, t2 + ' clear of the map');
          assert.ok(W_.boxGap(b, L.slingBox) >= Rx.obst - 1e-9, t2 + ' clear of the slingshot');
          for (const s of stones) assert.ok(W_.boxGap(b, s) >= Rx.obst - 1e-9, t2 + ' clear of the sandbars');
          for (let q = i + 1; q < m; q++) {
            const hp = W_.hitPt(L, p.x, p.y), hq = W_.hitPt(L, F.homes[q].x, F.homes[q].y);
            assert.ok(Math.hypot(hp.x - hq.x, hp.y - hq.y) >= 2 * L.hitR + Rx.gap - 1e-6, t2 + ' hit circles apart');
            assert.ok(!overlap(b, feet[q]), t2 + ' footprints never overlap');
            const ba = Math.atan2(p.y - L.pad.y, p.x - L.pad.x), bq = Math.atan2(F.homes[q].y - L.pad.y, F.homes[q].x - L.pad.x);
            assert.ok(Math.abs(wrap(ba - bq)) >= Rx.bear * DEG - 1e-9, t2 + ' bearings from the slingshot ≥ ' + Rx.bear + '° apart');
          }
          const d = Math.hypot(p.x - L.pad.x, p.y - L.pad.y);
          assert.ok(d >= CFG.flightMinHard[Math.min(lv, 2)] - 1e-9, t2 + ' flight ≥ ' + CFG.flightMinHard[Math.min(lv, 2)] + ' px');
        });
        if (lv === 0) { strict++; ss++; }
        if (F.homes.len) lenOk++;
        n++; nn++;
        const T = F.homes[F.ti];
        stones.push(W_.stoneFoot(L, T.x, T.y));
      });
      assert.deepStrictEqual(W_.roundHomes(L, R, {}), RH, tag + ' deterministic');
    }
    per.push([v.name, age, ss / nn]);
    assert.ok(ss / nn >= 0.6, `${v.name} age ${age}: strict rules hold in ${(100 * ss / nn).toFixed(0)} % of flights`);
  }
  assert.ok(strict / n >= 0.93, 'strict overall ' + (100 * strict / n).toFixed(1) + ' %');
  console.log(`    ${n} flights: strict ${(100 * strict / n).toFixed(1)} %, flight length 200–1000 px kept in ${(100 * lenOk / n).toFixed(1)} %; lowest: ` +
    per.sort((a, b) => a[2] - b[2]).slice(0, 4).map(p => `${p[0]} age ${p[1]} ${(100 * p[2]).toFixed(0)} %`).join(', '));
});
test('layout: the right island\'s place varies; homes vary by seed; a hudKeep box pushes islands', () => {
  const L = W_.computeLayout(1036, 720, { top: 18, bottom: 14 }, {}, 4, null);
  const rank = new Set(), keys = new Set();
  for (let s = 1; s <= 60; s++) {
    const r = C.makeRound('colors', { age: 4, rng: new CR.RNG(s), roundIndex: 2 }), tg = r.launches.map(row => row.findIndex(q => q.target));
    const RH = W_.roundHomes(L, { k: r.k, m: r.m, seed: r.seed, targets: tg }, {}), H = RH[0].homes;
    const d = H.map(p => Math.hypot(p.x - L.pad.x, p.y - L.pad.y)), sorted = d.slice().sort((a, b) => a - b);
    rank.add(sorted.indexOf(d[tg[0]])); keys.add(JSON.stringify(H.map(p => [Math.round(p.x / 40), Math.round(p.y / 40)])));
  }
  assert.ok(rank.size >= 2, 'target distance rank varies: ' + [...rank]);
  assert.ok(keys.size > 30, 'home sets vary: ' + keys.size);
  const v = VIEWPORTS[3], hk = [{ x: v.W - v.ins.right - 300, y: 0, w: 300, h: 330 }], L2 = W_.computeLayout(v.W, v.H, v.ins, {}, 4, hk);
  for (let s = 1; s < 20; s++) W_.isleHomes(L2, 3, s, {}).forEach(p => { for (const K of L2.keep) assert.ok(W_.boxGap(W_.isleFoot(L2, p.x, p.y), K) >= 10 - 1e-9, 'clear of hudKeep'); });
});

// =====================================================================================================================  content
const POOL_TOPICS = AGES.flatMap(a => CR.AGE_POOLS[a].map(t => [a, t]));
test('content: DESIGN §5.1 beach objects (ball pail shell kite umbrella), launches = flights = rows, isle ids, things carry .obj', () => {
  assert.deepStrictEqual(CR.OBJS, OBJS);
  for (const o of OBJS) { assert.ok(CR.THING_NAMES.en[o], 'EN name ' + o); assert.ok(CR.THING_NAMES.vi[o], 'VI name ' + o); }
  const r = C.makeRound('colors', { age: 4, rng: new CR.RNG(2), roundIndex: 1 });
  assert.strictEqual(r.rows, r.launches); assert.strictEqual(r.flights, r.launches);
  r.launches.forEach((L, j) => L.forEach((q, i) => { assert.strictEqual(q.id, 'm' + j + '_' + i); assert.strictEqual(q.launch, j); assert.strictEqual(q.flight, j); assert.ok(OBJS.includes(q.thing.obj), 'thing.obj ' + q.thing.obj); }));
});
test('content: every topic × age 3..7 × 200 seeds × 4 rounds passes the self-check + independent checks (exactly one target per flight)', () => {
  let n = 0;
  for (const [age, topic] of POOL_TOPICS) {
    const keys = new Set(), targetIdx = new Set(), values = new Set();
    for (let s = 0; s < 200; s++) {
      const rng = new CR.RNG(1000 + s * 31 + age), level = s % 4 === 0 ? 0 : 1 + (s % 3), used = [];
      let prev = null;
      for (let ri = 0; ri < 4; ri++) {
        const short = ri === 3 && s % 7 === 0;
        const r = C.makeRound(topic, { age, lang: s % 2 ? 'vi' : 'en', rng, roundIndex: ri, level, short, usedKeys: used, prevRule: prev && prev.rule });
        const tag = `${topic} age ${age} seed ${s} round ${ri}`;
        assert.strictEqual(C.validate(r), null, tag);
        const [k, m] = wantKM(age, ri, level, short);
        assert.strictEqual(r.k, k, tag + ' k'); assert.strictEqual(r.m, m, tag + ' m');
        const tIdx = [];
        r.flights.forEach((row, j) => {
          assert.strictEqual(row.length, m);
          const tg = row.filter(q => q.target);
          assert.strictEqual(tg.length, 1, tag + ' exactly one target in flight ' + j);
          tIdx.push(row.indexOf(tg[0]));
          row.forEach(q => { assert.strictEqual(C.ruleHolds(r.rule, q.thing, r, j), q.target, tag + ' rule ' + q.id); if (q.thing.kind === 'obj') assert.ok(OBJS.includes(q.thing.obj)); });
          if (r.mode === 'countSeq') { assert.strictEqual(tg[0].thing.n, j + 1, tag + ' countSeq target'); if (age <= 4) row.filter(q => !q.target).forEach(q => assert.ok(q.thing.n !== j + 2, tag + ' no j+2 at age ≤ 4')); }
          if (r.mode === 'countSel') row.filter(q => !q.target).forEach(q => { const g = Math.abs(q.thing.n - r.rule.value); assert.ok(age <= 4 ? g >= 2 : g >= 1, tag + ' countSel gap'); });
        });
        if (k >= 2) assert.ok(tIdx.some(x => x !== tIdx[0]), tag + ' target position varies');
        tIdx.forEach(x => targetIdx.add(x));
        const cols = [...new Set(r.flights.flat().map(q => q.thing.color).filter(Boolean))];
        if (age < 5) { for (const [a, b] of CLASH) assert.ok(!(cols.includes(a) && cols.includes(b)), tag + ' CVD clash ' + cols); assert.ok(!cols.includes('pink'), tag + ' no pink < 5'); }
        assert.ok(!used.includes(r.key), tag + ' a new set every round');
        used.push(r.key); keys.add(r.key); values.add(String(r.rule.value));
        prev = r; n++;
      }
    }
    assert.ok(keys.size > (age === 3 && topic === 'count' ? 50 : age === 3 || topic === 'size' || topic === 'count' ? 60 : 300), `${topic} age ${age}: variety (${keys.size} distinct sets)`);
    assert.ok(targetIdx.size >= 2, `${topic} age ${age}: target positions`);
    if (topic !== 'size' && topic !== 'oddeven') assert.ok(values.size >= 3, `${topic} age ${age}: asked values ${[...values]}`);
  }
  assert.ok(n >= 20000);
});
test('content: a new picture each flight (age-3 animals: a new distractor each flight); deterministic; surprises never in round 0; Talk time', () => {
  const key = t => JSON.stringify([t.kind, t.color, t.text, t.obj, t.shape, t.animal, t.n, t.big, t.numeral]);
  for (const age of AGES) for (const topic of CR.AGE_POOLS[age]) for (let c = 0; c < 60; c++) {
    const rng = new CR.RNG(9000 + c * 13 + age), used = [];
    let prev = null;
    for (let ri = 0; ri < 3; ri++) {
      const r = C.makeRound(topic, { age, lang: c % 2 ? 'vi' : 'en', rng, roundIndex: ri, level: c % 4 ? 1 : 0, short: ri > 0, usedKeys: used, prevRule: prev && prev.rule });
      used.push(r.key); prev = r;
      for (let j = 1; j < r.launches.length; j++) {
        const A = r.launches[j - 1], B = r.launches[j], set = row => row.map(q => key(q.thing)).sort().join('|'), tg = row => key(row.find(q => q.target).thing);
        assert.ok(!(set(A) === set(B) && tg(A) === tg(B)), `age ${age} ${topic}: a flight repeats the previous one`);
      }
    }
  }
  for (const [age, topic] of POOL_TOPICS) for (const sp of ['toucan', 'gibbon', 'fireflies']) {
    const a = C.makeRound(topic, { age, rng: new CR.RNG(5), roundIndex: 2, surprise: sp }), b = C.makeRound(topic, { age, rng: new CR.RNG(5), roundIndex: 2, surprise: sp });
    assert.deepStrictEqual(a, b); assert.strictEqual(a.surprise, sp);
    assert.strictEqual(C.makeRound(topic, { age, rng: new CR.RNG(5), roundIndex: 0, surprise: sp }).surprise, null);
  }
  for (const [age, topic] of POOL_TOPICS) for (let s = 0; s < 20; s++) {
    const t = C.makeTalk(topic, { age, lang: s % 2 ? 'vi' : 'en', rng: new CR.RNG(s * 13 + age) });
    assert.ok(t.choices.some(c => c.id === t.answer), topic + ' answer');
    if (topic === 'count') assert.strictEqual(t.show.kind, 'dots');
  }
  const r = C.makeRound('colors', { age: 4, rng: new CR.RNG(9), roundIndex: 1 });
  const bad = J(r); bad.launches[0].forEach(q => { q.target = false; }); bad.rows = bad.flights = bad.launches; assert.ok(C.validate(bad));
  assert.strictEqual(C.validate(J(r)), null, 'a JSON copy validates');
});
test('content: topicsFor; initials of the beach things (EN B P S K U · VI bóng B, xô X, vỏ sò V, diều D, ô Ô); initial rounds valid', () => {
  for (const a of AGES) assert.deepStrictEqual(C.topicsFor(a), AGE_TOPICS[a]);
  const vi = o => C.initialOf({ kind: 'obj', obj: o }, 'vi', 'table'), en = o => C.initialOf({ kind: 'obj', obj: o }, 'en', 'table');
  assert.deepStrictEqual(OBJS.map(en), ['B', 'P', 'S', 'K', 'U']);
  assert.deepStrictEqual(OBJS.map(vi), ['B', 'X', 'V', 'D', 'Ô']);
  const seen = new Set();
  for (const lang of ['en', 'vi']) for (let s = 0; s < 60; s++) {
    const r = C.makeRound('initial', { age: 6, lang, rng: new CR.RNG(s + 1), roundIndex: 1 });
    assert.strictEqual(C.validate(r), null);
    r.flights.flat().forEach(q => { if (q.thing.kind === 'obj') { assert.ok(OBJS.includes(q.thing.obj) && C.initialOf(q.thing, lang, r.nameSrc)); seen.add(q.thing.obj); } });
  }
  assert.ok(seen.size >= 4, 'beach things appear in initial rounds: ' + [...seen]);
});

// =====================================================================================================================  world: flow + islands
test('world: session flow — intro → rise (0.35 s lead + 0.18 s per island) → ask → play; exactly one target', () => {
  const w = mkWorld({ seed: 3 });
  w.newSession();
  const t0 = w.time, riseT = [];
  let roundT = -1;
  const ev = until(w, inPlay, 20, e => { if (e.type === 'round') roundT = w.time; if (e.type === 'rise') riseT.push(w.time - roundT); }, STEP);
  const types = ev.map(e => e.type);
  assert.ok(types.indexOf('level') < types.indexOf('round') && types.indexOf('round') < types.indexOf('rise') && types.lastIndexOf('rise') < types.indexOf('ask'));
  const lv = ev.find(e => e.type === 'level'); assert.strictEqual(lv.mood, 'sunny');
  const ask = ev.find(e => e.type === 'ask');
  assert.ok(ask.promptKey && ask.params && ask.first === true && ask.mode === 'match');
  assert.strictEqual(riseT.length, w.cur.m);
  riseT.forEach((t, i) => assert.ok(Math.abs(t - (0.35 + 0.18 * i)) < 0.02, 'rise ' + i + ' at ' + t.toFixed(3)));
  assert.ok(roundT - t0 >= CFG.introTime - 0.02);
  const own = w.isles.filter(m => m.flight === 0);
  assert.ok(own.every(m => m.state === 'rest' && m.rise === 1 && m.thingA > 0.9 && m.alpha === 1 && m.sub === 0));
  assert.strictEqual(own.filter(m => m.target).length, 1);
  assert.deepStrictEqual(w.targets(), [w._target().id]);
  assert.strictEqual(w.rocket.state, 'parked'); assert.ok(w.sling.attached);
});
test('world: island motion — rises out of the water (fully submerged first, 0.7 s back-out, a ring when it breaks the surface, water pours off), then bobs ± 3 px at ≈ 0.4 Hz with a tiny roll', () => {
  const w = mkWorld({ seed: 4 });
  startTopic(w, 'colors', 1);
  until(w, x => x.isles.some(m => m.state === 'rise'), 5, null, STEP);
  const m = w.isles.find(q => q.state === 'rise'), L = w.layout, deep = w._riseDepth();
  assert.ok(m.sub > L.itemH + 0.1 * L.S, 'starts with its thing under the waterline (sub ' + m.sub.toFixed(0) + ')');
  const r0 = w.ripples.length;
  let t = 0, minY = 1e9, drops = 0;
  while (m.state === 'rise' && t < 1.5) { w.update(STEP); t += STEP; minY = Math.min(minY, m.y - m.dip); drops = Math.max(drops, w.puffs.filter(p => p.kind === 'drop').length); }
  assert.ok(Math.abs(t - 0.7) < 0.02, 'rise time ' + t.toFixed(3));
  assert.ok(w.ripples.length > r0 && drops > 0, 'ripples + water pouring off');
  const over = m.hy - 3 - minY;
  assert.ok(over > 2 && over < 0.1 * deep, 'small overshoot ' + over.toFixed(1));
  until(w, inPlay, 3);
  const ys = [], rs = [];
  for (let i = 0; i < 120 * 6; i++) { w.update(STEP); ys.push(m.y - m.hy); rs.push(m.rot); }
  const amp = (Math.max(...ys) - Math.min(...ys)) / 2;
  assert.ok(amp > 2.5 && amp <= 3.01, 'wave bob ' + amp.toFixed(2));
  assert.ok(m.bobHz >= 0.36 && m.bobHz <= 0.44, 'about 0.4 Hz');
  assert.ok(Math.max(...rs.map(Math.abs)) <= 0.0251 && Math.max(...rs) - Math.min(...rs) > 0.02, 'tiny roll');
});

// =====================================================================================================================  world: slingshot
test('slingshot: grab within 120 px of the rocket\'s centre (not further); the rocket follows the finger on a spring (ω 26, ζ 0.7); maxPull + screen clamp keep the finger\'s direction; band stretch + lean', () => {
  for (const vp of SHAPES6) {
    const w = mkWorld({ seed: 7, vp });
    toPlay(w, 'colors', 1);
    const L = w.layout, c = w.rocketHit(), tag = vp.name;
    assert.ok(Math.abs(c.x - L.pouch.x) < 1e-6 && Math.abs(c.y - L.pouch.y) < 1e-6 && c.r === 120, tag + ' rocketHit = the pouch');
    // a press 130 px away is not a grab
    const far = { x: c.x + 130, y: c.y - 10 };
    const d0 = w.pointerDown(far.x, far.y); w.pointerUp(far.x, far.y);
    assert.notStrictEqual(d0, 'grab', tag + ' 130 px away is not a grab');
    w.drainEvents();
    const g = { x: c.x + 100, y: c.y + 20 };
    assert.strictEqual(w.pointerDown(g.x, g.y), 'grab', tag + ' 102 px away grabs');
    assert.ok(w.drainEvents().some(e => e.type === 'grab'), tag + ' grab event');
    assert.strictEqual(w.rocket.state, 'pull');
    // move: the rocket springs after the finger (no jump at the grab)
    const want = { x: -60, y: 40 };
    w.pointerMove(g.x + want.x, g.y + want.y);
    const xs = [];
    for (let i = 0; i < 60; i++) { w.update(STEP); xs.push(w.rocket.x - L.pad.x); }
    assert.ok(Math.abs(xs[0]) < Math.abs(want.x) * 0.2, tag + ' spring follow, not a jump');
    const allowed = w._clampPull(want.x, want.y);
    assert.ok(Math.abs(xs[xs.length - 1] - allowed.x) < 1.5 && Math.abs(w.rocket.y - L.pad.y - allowed.y) < 1.5, tag + ' settles on the finger pull');
    const over = Math.max(...xs.map(x => -x)) - Math.abs(allowed.x);
    assert.ok(over >= 0 && over < 0.08 * Math.abs(allowed.x) + 0.5, tag + ' a small overshoot ' + over.toFixed(2));
    assert.ok(w.sling.stretch > 0.2 && w.sling.attached && Math.hypot(w.sling.pouch.x - w.rocket.cx, w.sling.pouch.y - w.rocket.cy) < 1e-6, tag + ' band stretched, pouch at the rocket');
    // a huge drag: ≤ maxPull, the WHOLE tilted rocket stays on screen (QA P3-1); the aim keeps the finger's direction
    for (const [fx, fy] of [[-900, 600], [0, 900], [300, 900], [-900, 0], [500, 500]]) {
      w.pointerMove(g.x + fx, g.y + fy);
      for (let i = 0; i < 90; i++) w.update(STEP);
      const q = w.sling, n = Math.hypot(q.tx, q.ty), bend = Math.abs(wrap(Math.atan2(q.ty, q.tx) - Math.atan2(fy, fx))) / DEG;
      assert.ok(n <= 150 + 1e-9, tag + ' ≤ maxPull');
      assert.ok(bend < 1e-6, tag + ' direction kept (' + bend.toFixed(1) + '°)');
      const rb = W_.rocketBoxAt(L, w.rocket.x, w.rocket.y, w.rocket.rot, 0);
      assert.ok(rb.x >= L.ins.left - 1 && rb.x + rb.w <= L.W - L.ins.right + 1 && rb.y >= L.ins.top - 1 && rb.y + rb.h <= L.H - L.ins.bottom + 1, tag + ' the whole pulled rocket on screen ' + [fx, fy] + ' ' + JSON.stringify(rb) + ' H ' + L.H);
      if (fy >= 900) console.log(`    ${tag.padEnd(34)} pull ${[fx, fy]}: ${n.toFixed(0)} px (bent ${bend.toFixed(0)}°)`);
    }
    w.cancelDrag();
    for (let i = 0; i < 120; i++) w.update(STEP);
    assert.ok(Math.hypot(w.rocket.x - L.pad.x, w.rocket.y - L.pad.y) < 1 && w.rocket.state === 'parked', tag + ' cancel → springs back');
    assert.strictEqual(w.misses, 0);
  }
});
test('slingshot: aim help per age — snaps within the cone (±70° age 3, ±40° age 4, ±32° 5+) and not outside; forwards-drag fallback; aimChange; 18 aim points to the landing point; pullFor aims', () => {
  for (const age of [3, 4, 5, 7]) for (const vp of [VP_IPAD, VP_PORT]) {
    const w = mkWorld({ seed: 11 + age, vp, age });
    toPlay(w, 'colors', 1);
    const L = w.layout, t = w._target(), tag = `age ${age} ${vp.name}`;
    for (const o of w.isles) if (o !== t) o.visited = true;   // only the target can be aimed in this check
    const b = w._bearing(t), base = Math.atan2(-b.y, -b.x), cone = CONE[age] * DEG;
    const aimAt = ang => { const len = 90; return w._aimFor(Math.cos(ang) * len, Math.sin(ang) * len); };
    assert.strictEqual(aimAt(base).id, t.id, tag + ' straight back');
    assert.strictEqual(aimAt(base + cone - 2 * DEG).id, t.id, tag + ' inside the cone');
    assert.strictEqual(aimAt(base - cone + 2 * DEG).id, t.id, tag + ' inside the cone (other side)');
    assert.strictEqual(aimAt(base + cone + 3 * DEG), null, tag + ' outside the cone');
    assert.strictEqual(aimAt(base + Math.PI).id, t.id, tag + ' forwards drag (towards the island) aims it too');
    assert.strictEqual(aimAt(base + Math.PI + cone + 3 * DEG), null, tag + ' forwards outside the cone');
    for (const o of w.isles) o.visited = false;
    // a real pull: aimChange when it snaps, 18 dotted points ending on the landing point, the island\'s aim halo
    const f = w.pullFor(t.id), c = w.rocketHit(), evs = [];
    w.pointerDown(c.x, c.y);
    for (let i = 1; i <= 8; i++) { w.pointerMove(c.x + (f.x - c.x) * i / 8, c.y + (f.y - c.y) * i / 8); w.update(1 / 60); evs.push(...w.drainEvents()); }
    for (let i = 0; i < 20; i++) w.update(1 / 60);
    const ch = evs.filter(e => e.type === 'aimChange');
    assert.ok(ch.length >= 1 && ch[ch.length - 1].id === t.id, tag + ' aimChange → the target');
    assert.strictEqual(w.sling.aimId, t.id);
    assert.ok(w.aimPts && w.aimPts.length === 18, tag + ' 18 aim points');
    const lp = w.landPt(t), last = w.aimPts[17], first = w.aimPts[0];
    assert.ok(Math.hypot(last.x - lp.x, last.y - lp.y) < 2, tag + ' the arc ends on the landing point');
    assert.ok(Math.hypot(first.x - w.rocket.x, first.y - w.rocket.y) < 3, tag + ' the arc starts at the rocket');
    assert.ok(w.aimAlpha > 0.5 && w.sling.snapped > 0.8 && t.aim > 0.8, tag + ' arc shown, snapped (gold), halo');
    const p = Math.hypot(f.px, f.py);
    assert.ok(p >= CFG.pullMin + 10, tag + ' pullFor is a real pull (' + p.toFixed(0) + ' px)');
    w.cancelDrag();
  }
});
test('slingshot: release → right + launch {power} → a ballistic flight: parabola (constant g), apex ≥ 110 above the higher end and ≥ 50 above the chord (or the ceiling play.y0 + 30), 0.9–1.7 s, nose along the velocity, spin on long flights, puff-brake, upright, dock ≤ 2 px — every shape', () => {
  const durs = [], spins = [];
  let ceilingHit = 0, nFl = 0;
  for (const vp of VIEWPORTS) for (let s = 0; s < 2; s++) {
    const w = mkWorld({ seed: 10 + s, vp, age: 5 });
    toPlay(w, 'colors', 1);
    for (let j = 0; j < w.cur.k; j++) {
      if (j > 0) { until(w, inPlay, 10); assert.ok(inPlay(w), vp.name + ' next flight'); }
      const { dock, trace } = fly(w, { tap: j % 2 === 1 }), L = w.layout, P = trace.plan, tag = `${vp.name} seed ${s} flight ${j}`;
      assert.ok(trace.events.some(e => e.type === 'right') && trace.launch, tag + ' right + launch');
      if (j % 2 === 0) assert.ok(trace.launch.power > 0.2 && !trace.launch.tap, tag + ' launch power from the pull');
      else assert.ok(trace.launch.tap, tag + ' the tap path');
      assert.ok(dock.err <= 2, tag + ' dock err ' + dock.err);
      const T = Math.min(1.7, Math.max(0.9, 0.75 + P.L / 900));
      assert.ok(Math.abs(P.T - T) < 1e-9 && dock.time >= 0.9 - 1e-6 && dock.time <= 1.7 + 0.02, tag + ' flight time ' + dock.time.toFixed(3));
      durs.push(dock.time); nFl++;
      const high = Math.min(P.S.y, P.E.y), ceil = L.play.y0 + CFG.arcTop;
      if (P.apexY <= ceil + 1e-6) ceilingHit++;
      else assert.ok(P.apexY <= high - 110 + 1e-6 && P.apexY <= (P.S.y + P.E.y) / 2 - 50 + 1e-6, tag + ' apex rules');
      assert.ok(P.apexY >= ceil - 1e-6 || P.apexY >= high - 4 - 1e-6, tag + ' never above the ceiling');
      // the samples follow the parabola (constant g: second differences of y equal), nose ≈ velocity mid-flight
      let maxErrPar = 0, noseErr = 0, spun = 0, prevRot = null;
      for (const q of trace.pts) {
        assert.ok(q.y >= ceil - 6 && q.x >= L.ins.left - 1 && q.x <= L.W - L.ins.right + 1 && q.y <= L.H, tag + ' on screen, under the ceiling');
        const tau = W_.balTau(P, q.t, {}), b = W_.balAt(P, tau);
        maxErrPar = Math.max(maxErrPar, Math.hypot(b.x - q.x, b.y - q.y));
        const hk = Math.max(0.35, Math.min(1, 2 * Math.abs(P.E.x - P.S.x) / P.L));   // steep flights tilt less
        if (q.t > 0.25 && tau < 0.85 * P.ta && !P.spin) noseErr = Math.max(noseErr, Math.abs(wrap(q.rot - Math.max(-CFG.noseMax, Math.min(CFG.noseMax, hk * Math.atan2(b.vx, -b.vy))))));
        if (prevRot !== null) spun += q.rot - prevRot;
        prevRot = q.rot;
      }
      // the parabola + the smooth correction that follows the bobbing / dipping island (± 3 px bob, the 3 px 'right' dip)
      assert.ok(maxErrPar < 9, tag + ' a true parabola (max ' + maxErrPar.toFixed(2) + ' px off)');
      if (!P.spin) assert.ok(noseErr < 0.45, tag + ' the nose follows the velocity (max ' + noseErr.toFixed(2) + ')');
      if (P.L > CFG.spinMinL) { assert.ok(Math.abs(P.spin) === 1, tag + ' long flights spin'); spins.push(Math.abs(trace.pts[trace.pts.length - 1].rot - trace.pts[0].rot)); }
      const end = trace.pts.slice(-6), endV = end.map(q => q.speed);
      assert.ok(endV[endV.length - 1] < 0.35 * Math.max(...trace.pts.map(q => q.speed)), tag + ' puff-brake: slow touchdown');
      assert.ok(trace.pts.some(q => q.state === 'brake'), tag + ' brake state');
      assert.ok(Math.abs(wrap(trace.pts[trace.pts.length - 1].rot - trace.isle.rot)) < 0.3, tag + ' upright at the dock');
      until(w, x => x.phase !== 'collect', 8);
    }
  }
  console.log(`    ${nFl} flights ${Math.min(...durs).toFixed(2)}–${Math.max(...durs).toFixed(2)} s (mean ${(durs.reduce((a, b) => a + b, 0) / durs.length).toFixed(2)}), ceiling-capped ${ceilingHit}, spins ${spins.length} (turn ${spins.length ? Math.min(...spins).toFixed(1) : '-'} rad min)`);
  assert.ok(spins.every(r => r > 5), 'a long flight turns a full 360°');
});
test('slingshot: plop (a pull ≥ 36 px aimed at nothing: springs back, ripples, soft press, no miss); tap on the rocket = pokeBobo + slingHint (the demo hand pulls); a short held pull = slingHint', () => {
  for (const vp of [VP_IPAD, VP_PORT, VP_LAND]) {
    const w = mkWorld({ seed: 13, vp });
    toPlay(w, 'colors', 1);
    const L = w.layout, c = w.rocketHit(), tag = vp.name;
    // find a pull direction that aims at no island
    let dir = null;
    for (let a = 0; a < 360 && !dir; a += 5) { const p = w._clampPull(Math.cos(a * DEG) * 120, Math.sin(a * DEG) * 120); if (Math.hypot(p.x, p.y) >= 60 && !w._aimFor(p.x, p.y)) dir = p; }
    assert.ok(dir, tag + ' a pull aimed at nothing exists');
    const n0 = w._noProg, evs = [];
    const res = pullTo(w, { x: c.x + dir.x, y: c.y + dir.y }, 6, e => evs.push(e));
    evs.push(...w.drainEvents());
    assert.strictEqual(res, 'plop', tag + ' plop');
    assert.ok(evs.some(e => e.type === 'plop') && !evs.some(e => e.type === 'launch' || e.type === 'wrong'), tag + ' plop event, no launch');
    assert.strictEqual(w.misses, 0); assert.strictEqual(w._noProg, n0 + 1, tag + ' a soft press');
    assert.ok(w.ripples.length > 0, tag + ' a ripple where it pointed');
    for (let i = 0; i < 90; i++) w.update(STEP);
    assert.ok(Math.hypot(w.rocket.x - L.pad.x, w.rocket.y - L.pad.y) < 1 && inPlay(w), tag + ' back in the pouch, still play');
    // a quick tap on the rocket
    w.drainEvents();
    assert.strictEqual(w.pointerDown(c.x, c.y), 'grab');
    assert.strictEqual(w.pointerUp(c.x + 3, c.y), 'pokeBobo');
    let ev = w.drainEvents();
    assert.ok(ev.some(e => e.type === 'pokeBobo' && !e.busy) && ev.some(e => e.type === 'slingHint'), tag + ' poke + slingHint');
    const H = w.hintHand, f = w.pullFor(w._target().id);
    assert.ok(H && H.drag && Math.hypot(H.from.x - c.x, H.from.y - c.y) < 1e-6 && Math.hypot(H.to.x - f.x, H.to.y - f.y) < 1e-6, tag + ' demo hand from the pouch back along the pull');
    let pressMax = 0, atTo = false;
    for (let i = 0; i < 120 * 2; i++) { w.update(STEP); if (w.hintHand) { pressMax = Math.max(pressMax, w.hintHand.press); if (Math.hypot(w.hintHand.x - f.x, w.hintHand.y - f.y) < 2) atTo = true; } }
    assert.ok(pressMax > 0.9 && atTo, tag + ' the hand presses and drags to the pull point');
    assert.strictEqual(w.misses, 0);
    // a short pull held > 0.35 s: no poke, the demo again
    w.hintHand = null; w.drainEvents();
    w.pointerDown(c.x, c.y); w.pointerMove(c.x - 15, c.y + 10);
    for (let i = 0; i < 60; i++) w.update(STEP);
    assert.strictEqual(w.pointerUp(c.x - 15, c.y + 10), 'up');
    ev = w.drainEvents();
    assert.ok(!ev.some(e => e.type === 'pokeBobo') && ev.some(e => e.type === 'slingHint'), tag + ' short held pull → slingHint only');
  }
});
test('slingshot: tap on an island = Bobo\'s judged tap — right → aim (the band pulls itself back in 0.5 s, aimPts, then launch at aimTime); wrong → wobble only (no flight)', () => {
  for (const vp of SHAPES6) {
    const w = mkWorld({ seed: 5, vp });
    toPlay(w, 'colors', 1);
    const t = w._target(), L = w.layout, tag = vp.name;
    const bad = wrongOf(w);
    assert.strictEqual(tapIsle(w, bad.id), 'isle');
    let ev = w.drainEvents();
    assert.ok(ev.some(e => e.type === 'wrong' && e.id === bad.id && !e.landed) && !ev.some(e => e.type === 'launch'), tag + ' wrong tap: wobble only');
    assert.ok(inPlay(w) && bad.wobV !== 0 && w.misses === 1);
    assert.strictEqual(tapIsle(w, t.id), 'isle');
    ev = w.drainEvents();
    const aim = ev.find(e => e.type === 'aim');
    assert.ok(ev.some(e => e.type === 'right' && e.id === t.id) && aim && aim.id === t.id, tag + ' right + aim');
    assert.strictEqual(w.phase, 'aim'); assert.strictEqual(w.rocket.state, 'aim');
    const f = w.pullFor(t.id);
    for (let i = 0; i < 0.5 * 120; i++) w.update(STEP);
    const pulled = Math.hypot(w.rocket.x - L.pad.x - f.px, w.rocket.y - L.pad.y - f.py);
    assert.ok(pulled < 0.25 * Math.hypot(f.px, f.py) + 2, tag + ' the band pulled itself back in 0.5 s (' + pulled.toFixed(1) + ' px off)');
    assert.ok(w.aimPts && w.aimPts.length === 18 && w.sling.aimId === t.id, tag + ' aim arc');
    let launch = null;
    run(w, () => !!launch, 1, e => { if (e.type === 'launch') launch = e; }, STEP);
    assert.ok(launch && launch.tap && Math.abs(w.phaseTime) < 0.02 && w.phase === 'flight', tag + ' launch');
    assert.ok(Math.abs(w.time - w._fl.started) < 0.01);
  }
});
test('slingshot: dock error ≤ 2 px on every shape, also after a resize / rotation mid-flight (early, apex, brake)', () => {
  const pairs = [[VP_IPAD, VIEWPORTS[2]], [VP_LAND, VP_PORT], [VIEWPORTS[4], VIEWPORTS[6]], [VIEWPORTS[7], VIEWPORTS[3]], [VP_PORT, VP_LAND]];
  for (const [a, b] of pairs) for (const at of [0.1, 0.5, 0.85, 1.0]) {
    const w = mkWorld({ seed: 21, vp: a, age: 4 });
    toPlay(w, 'colors', 1);
    let done = false;
    const { dock, trace } = fly(w, { onStep: (x) => { if (!done && x._fl && x._fl.kind === 'flight' && x._fl.t >= Math.min(at, x._fl.plan.T - 0.06)) { done = true; x.setViewport(b.W, b.H, b.ins); } } });
    const L = w.layout, tag = `${a.name} → ${b.name} at ${at}`;
    assert.ok(done, tag + ' resized in flight');
    assert.ok(dock.err <= 2, tag + ' dock err ' + dock.err);
    const lp = w.landPt(trace.isle); assert.ok(Math.hypot(w.rocket.x - lp.x, w.rocket.y - lp.y) < 1e-6);
    for (const q of trace.pts.filter(q => q.W === L.W)) assert.ok(q.x >= -40 && q.x <= L.W + 40 && q.y >= -40 && q.y <= L.H + 40 && fin(q.x, q.y, q.rot), tag + ' on screen');
    for (const tr of w.trail) for (const p of tr.pts) assert.ok(p.x >= 0 && p.x <= L.W && p.y >= L.play.y0 && p.y <= L.H, tag + ' trail inside');
    until(w, inPlay, 8);
    wait(w, 0.5);
    for (const m of w.isles.filter(m => m.state === 'rest' || m.state === 'stone')) assert.ok(m.x > 0 && m.x < L.W && m.y > L.play.y0 && m.y < L.canopyY + 10, tag + ' island on screen');
    assert.ok(Math.hypot(w.rocket.x - L.pad.x, w.rocket.y - L.pad.y) < 1e-6, tag + ' home in the new pouch');
  }
  // resize mid-pull: the pull is dropped (springs back, no event but nothing judged)
  const w = mkWorld({ seed: 22 }); toPlay(w, 'colors', 1);
  const c = w.rocketHit(); w.pointerDown(c.x, c.y); w.pointerMove(c.x - 80, c.y + 40); wait(w, 0.2); w.drainEvents();
  w.setViewport(VP_PORT.W, VP_PORT.H, VP_PORT.ins);
  assert.strictEqual(w.pointerUp(c.x - 80, c.y + 40), null, 'the gesture ended with the resize');
  wait(w, 1);
  assert.ok(!w.drainEvents().some(e => e.type === 'launch' || e.type === 'plop' || e.type === 'wrong') && inPlay(w) && w.rocket.state === 'parked');
});
test('slingshot: a release aimed at a WRONG island — it flies, lands (dip, splash), wobbles, `wrong {landed}`, then bounces home (`bounce`, `pouch`) → play; 2 wrong landings → the hint on return', () => {
  for (const vp of [VP_IPAD, VP_PORT, VP_LAND]) {
    const w = mkWorld({ seed: 25, vp });
    toPlay(w, 'colors', 1);
    const tag = vp.name, L = w.layout;
    for (let k = 1; k <= 2; k++) {
      const bad = wrongOf(w), evs = [];
      assert.strictEqual(pullIsle(w, bad.id, e => evs.push(e)), 'launch');
      run(w, () => inPlay(w), 6, e => evs.push(e), STEP);
      const types = evs.map(e => e.type), wr = evs.find(e => e.type === 'wrong');
      assert.ok(!types.includes('right') && !types.includes('dock'), tag + ' not a right answer');
      assert.ok(wr && wr.landed && wr.id === bad.id && wr.misses === k, tag + ' wrong on landing');
      for (const t2 of ['launch', 'wrong', 'bounce', 'pouch']) assert.ok(types.includes(t2), tag + ' ' + t2);
      assert.ok(types.indexOf('wrong') < types.indexOf('bounce') && types.indexOf('bounce') < types.indexOf('pouch'), tag + ' order');
      assert.ok(inPlay(w) && w.rocket.state !== 'fly' && Math.hypot(w.rocket.x - L.pad.x, w.rocket.y - L.pad.y) < 1e-6, tag + ' back in the pouch, play');
      assert.ok(bad.state === 'rest' && !bad.visited && w.trail.length === 0, tag + ' the wrong island stays; no trail');
      const pe = evs.find(e => e.type === 'pouch');
      assert.ok(pe.err <= 2, tag + ' pouch landing exact');
      if (k === 2) assert.ok(types.includes('hint') && w._target()._glowT > 0, tag + ' 2 misses → the right one glows');
      wait(w, 1.1);
    }
    assert.ok(w.misses === 2 && inPlay(w));
    fly(w);
  }
});
test('collect: dock → the others sink; the flag grows (spring overshoot); the thing flies to stamp j on the map; the island becomes a sandbar (0.6, keeps the flag); the rocket flies home into the pouch (band wobble) while the next islands rise', () => {
  const w = mkWorld({ seed: 31, age: 5 });
  toPlay(w, 'colors', 1);
  const k = w.cur.k, L = w.layout;
  for (let j = 0; j < k; j++) {
    if (j > 0) until(w, inPlay, 10);
    const { id, dock, trace } = fly(w, { tap: j === 1 }), m = w.isleById(id), le = trace.launch;
    assert.strictEqual(w.phase, 'collect');
    assert.strictEqual(m.state, 'docked'); assert.ok(m.dipV > 0, 'the island dips (spring)');
    assert.ok(w.rocket.sqV < 0 && w.rocket.on === id, 'squash on dock');
    assert.ok(w.splashes.length > 0 && w.ripples.length >= 2, 'splash + ripples');
    const others = w.isles.filter(q => q.flight === j && q.id !== id);
    assert.ok(others.every(q => q.state === 'sink') && trace.events.filter(e => e.type === 'sink').length === others.length, 'the others sink');
    const tr = w.trail[j];
    assert.ok(tr && Math.hypot(tr.pts[0].x - le.x, tr.pts[0].y - le.y) < 1e-6 && Math.hypot(tr.pts[tr.pts.length - 1].x - dock.x, tr.pts[tr.pts.length - 1].y - dock.y) < 1e-6, 'trail from the release to the landing');
    let gar = null, flagE = null, homeE = null, pouchT = -1, nextRiseT = -1, flagMax = 0, stoneE = null;
    until(w, x => (j < k - 1 ? inPlay(x) : x.phase === 'finale'), 8, e => {
      if (e.type === 'garland' && e.id === id) gar = e; if (e.type === 'flag') flagE = e; if (e.type === 'home') homeE = w.time; if (e.type === 'stone') stoneE = e;
      if (e.type === 'pouch' && pouchT < 0) pouchT = w.time; if (e.type === 'rise' && nextRiseT < 0) nextRiseT = w.time;
    }, STEP);
    for (let i = 0; i < 30; i++) { w.update(STEP); flagMax = Math.max(flagMax, m.flag); }
    assert.ok(flagE && flagE.id === id && m.flagOn && Math.abs(m.flag - 1) < 0.15, 'flag planted');
    assert.ok(gar && gar.slot === j && w.garland[j].thing === m.thing && Math.hypot(gar.x - L.slots[j].x, gar.y - L.slots[j].y) < 1e-6, 'stamp ' + j + ' on the map');
    assert.ok(stoneE && m.state === 'stone' && Math.abs(m.scale - 0.6) < 1e-9 && m.flag > 0.8, 'a flagged sandbar at scale 0.6');
    assert.ok(homeE && pouchT > homeE, 'the rocket flies home into the pouch');
    assert.ok(Math.hypot(w.rocket.x - L.pad.x, w.rocket.y - L.pad.y) < 1e-6, 'in the pouch');
    if (j < k - 1) {
      assert.ok(nextRiseT > 0 && nextRiseT < pouchT && nextRiseT - homeE >= CFG.homeRiseAt - 0.02, 'the next islands rise while the rocket flies home (' + (nextRiseT - homeE).toFixed(2) + ' s in)');
      assert.strictEqual(w.phase, 'play');
    }
  }
  // the flag springs up with a little overshoot
  const w2 = mkWorld({ seed: 32 }); toPlay(w2, 'colors', 1);
  const { id } = fly(w2), m2 = w2.isleById(id); let fm = 0;
  for (let i = 0; i < 120; i++) { w2.update(STEP); fm = Math.max(fm, m2.flag); }
  assert.ok(fm > 1.02 && fm < 1.3, 'flag overshoot ' + fm.toFixed(3));
});
test('collect: countSel counts the starfish aloud on the island (0.4 s apart); animals show the home badge 1 s', () => {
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
  const w2 = mkWorld({ seed: 34 }); toPlay(w2, 'animals', 1);
  fly(w2); let badge = null;
  until(w2, x => !!x.flyer, 5, e => { if (e.type === 'homeBadge') badge = e; });
  assert.ok(badge && badge.home, 'home badge');
});
test('finale: the trail arcs light up flight by flight (count 1..n), the route draws on to the X (`treasure`), loop-the-loop from the pouch and back (a true circle), fireworks, roundDone; the wave wipe clears it all → the next round rises', () => {
  for (const vp of [VP_IPAD, VP_PORT, VP_LAND]) {
    const w = mkWorld({ seed: 41, vp, age: 5 });
    toPlay(w, 'colors', 1);
    const order = [], seq = [], loopD = [], loopV = [];
    playRound(w, e => { seq.push(e.type); if (e.type === 'count' && e.camp) order.push(e.i); }, 'mix');
    const n = w.garland.length;
    assert.ok(n >= 2 && n === w.cur.k, vp.name + ' stamps ' + n);
    assert.deepStrictEqual(order, Array.from({ length: n }, (_, i) => i + 1), vp.name + ' counted in order');
    const want = ['finale', 'count', 'treasure', 'finaleLift', 'loop', 'homeLand', 'fireworks', 'roundDone'];
    let at = -1; for (const t of want) { const i = seq.indexOf(t, at + 1); assert.ok(i > at, vp.name + ' order: ' + t); at = i; }
    assert.strictEqual(w.state, 'roundDone');
    assert.ok(Math.hypot(w.rocket.x - w.layout.pad.x, w.rocket.y - w.layout.pad.y) < 1e-6, vp.name + ' back in the pouch');
    assert.ok(w.trail.every(t => t.lit > 0.999) && w.finale.x > 0.999, vp.name + ' the whole trail + route lit');
    until(w, x => !!x.wipe, 2);
    assert.deepStrictEqual(w.wipe.dir, w.layout.portrait ? { x: 0, y: 1 } : { x: -1, y: 0 }, vp.name + ' the wave comes from the sea');
    until(w, x => x.state === 'round' && x.phase === 'rise', 4);
    assert.ok(w.trail.length === 0 && w.garland.length === 0 && !w.isles.some(m => m.state === 'stone'), vp.name + ' wiped');
    until(w, inPlay, 6);
    for (let j = 0; j < 6 && w.phase !== 'finale'; j++) { if (inPlay(w)) fly(w); until(w, x => inPlay(x) || x.phase === 'finale', 8); }
    until(w, x => x._fl && x._fl.kind === 'loop', 8, null, STEP);
    const F = w._fl, Pl = F.plan;
    assert.ok(Math.hypot(Pl.P0.x - w.layout.pad.x, Pl.P0.y - w.layout.pad.y) < 1e-6, vp.name + ' the loop starts in the pouch');
    while (w._fl === F) {
      w.update(STEP);
      if (w._fl !== F) break;
      const s = W_.profS(Pl.prof, F.t);
      if (s > Pl.loopS0 + 2 && s < Pl.loopS1 - 2) { loopD.push(Math.hypot(w.rocket.x - Pl.centre.x, w.rocket.y - Pl.centre.y)); loopV.push(w.rocket.speed); }
    }
    assert.ok(loopD.length > 20 && Math.max(...loopD.map(d => Math.abs(d - Pl.r))) < 3, vp.name + ' the loop is a circle');
    assert.ok(Math.max(...loopV) / Math.min(...loopV) < 1.2, vp.name + ' constant-ish loop speed');
  }
});
test('world: soft / hint after 3 soft / assist after 4 (a press in the lagoon or a pull picks the target) / poke outside play / squish', () => {
  const w = mkWorld({ seed: 61 });
  toPlay(w, 'colors', 1);
  const g = seaPoint(w);
  for (let i = 0; i < 2; i++) assert.strictEqual(tap(w, g.x, g.y), 'soft');
  assert.ok(!w.hintHand);
  assert.strictEqual(tap(w, g.x, g.y), 'soft');
  assert.ok(w.drainEvents().some(e => e.type === 'hint' && e.id === w._target().id), '3 soft → hint');
  const w3 = mkWorld({ seed: 63 }); toPlay(w3, 'colors', 1);
  const g3 = seaPoint(w3); let ev = [];
  for (let i = 0; i < CFG.assistAfter; i++) { tap(w3, g3.x, g3.y); ev.push(...w3.drainEvents()); wait(w3, 0.05, e => ev.push(e)); }
  assert.ok(ev.some(e => e.type === 'assistArmed'), 'assist armed');
  const target = w3._target();
  assert.strictEqual(tap(w3, g3.x, g3.y), 'isle');
  ev = w3.drainEvents();
  assert.ok(ev.some(e => e.type === 'assist' && e.id === target.id) && ev.some(e => e.type === 'right' && e.id === target.id));
  // assist + a pull aimed at a wrong island → the target
  until(w3, inPlay, 10);
  const g4 = seaPoint(w3);
  for (let i = 0; i < CFG.assistAfter + 1 && !w3.assistId; i++) { tap(w3, g4.x, g4.y); wait(w3, 1.0); }
  if (w3.assistId) {
    const t2 = w3._target(), bad = wrongOf(w3); w3.drainEvents();
    pullIsle(w3, bad.id); const e2 = w3.drainEvents();
    assert.ok(e2.some(e => e.type === 'right' && e.id === t2.id), 'an assisted pull flies to the target');
  }
  const rd = playRound(w3).find(e => e.type === 'roundDone');
  assert.ok(rd && rd.assisted && rd.stars <= 2, 'assisted ≤ 2★');
  const w5 = mkWorld({ seed: 65 }); toPlay(w5, 'colors', 1); tapIsle(w5, w5._target().id);
  const other = w5.isles.find(m => !m.target && m.state === 'rest');
  until(w5, x => x.phase === 'flight', 2, null);
  const h = w5.isleHit(other.id); assert.strictEqual(tap(w5, h.x, h.y), 'squish'); assert.ok(w5.drainEvents().some(e => e.type === 'squish' && e.early));
  until(w5, x => x.phase === 'collect' && x.rocket.state === 'docked', 3);
  const b5 = w5.boboHit(); assert.strictEqual(w5.pointerDown(b5.cx, b5.cy), 'bobo'); assert.strictEqual(w5.pointerUp(b5.cx, b5.cy), 'pokeBobo');
  assert.ok(w5.drainEvents().some(e => e.type === 'pokeBobo' && e.busy) && w5.misses === 0);
});
test('stars: plops / water taps never cost a star (4 plops arm the assist, the child\'s own correct pulls → 3★, unassisted); an assisted wrong aim is assisted (≤ 2★); a slip (ambiguous wrong release) keeps the star but counts for the hints', () => {
  for (const vp of [VP_IPAD, VP_PORT, VP_LAND]) {
    const w = mkWorld({ seed: 15, vp });
    toPlay(w, 'colors', 1);
    const c = w.rocketHit(), tag = vp.name;
    let dir = null;
    for (let a = 0; a < 360 && !dir; a += 5) { const p = w._clampPull(Math.cos(a * DEG) * 120, Math.sin(a * DEG) * 120); if (Math.hypot(p.x, p.y) >= 50 && !w._aimFor(p.x, p.y, true)) dir = p; }
    assert.ok(dir, tag + ' a pull aimed at nothing');
    const evs = [];
    for (let i = 0; i < 4; i++) { assert.strictEqual(pullTo(w, { x: c.x + dir.x, y: c.y + dir.y }, 6, e => evs.push(e)), 'plop'); evs.push(...w.drainEvents()); wait(w, 0.8, e => evs.push(e)); }
    assert.ok(evs.some(e => e.type === 'assistArmed'), tag + ' 4 plops arm the assist');
    const rd = playRound(w, e => evs.push(e)).find(e => e.type === 'roundDone');
    assert.ok(rd && rd.stars === 3 && !rd.assisted && rd.misses === 0, tag + ' own correct pulls after 4 plops → 3★ ' + JSON.stringify(rd && { s: rd.stars, a: rd.assisted }));
    assert.ok(!evs.some(e => e.type === 'assist'), tag + ' no assist event: the assist changed nothing');
    // assisted for real: armed by soft taps, then a pull aimed at a WRONG island flies to the target → assisted (≤ 2★)
    const w2 = mkWorld({ seed: 16, vp }); toPlay(w2, 'colors', 1);
    const g = seaPoint(w2);
    for (let i = 0; i < CFG.assistAfter; i++) { tap(w2, g.x, g.y); wait(w2, 0.05); }
    assert.ok(w2.assistId, tag + ' armed');
    const t2 = w2._target(), bad = wrongOf(w2); w2.drainEvents();
    pullIsle(w2, bad.id);
    const e2 = w2.drainEvents();
    assert.ok(e2.some(e => e.type === 'assist') && e2.some(e => e.type === 'right' && e.id === t2.id), tag + ' the assist changed the outcome');
    const rd2 = playRound(w2).find(e => e.type === 'roundDone');
    assert.ok(rd2.assisted && rd2.stars <= 2, tag + ' assisted ≤ 2★');
    // a tap ON the target with the assist armed is the child's own answer
    const w3 = mkWorld({ seed: 17, vp }); toPlay(w3, 'colors', 1);
    const g3 = seaPoint(w3);
    for (let i = 0; i < CFG.assistAfter; i++) { tap(w3, g3.x, g3.y); wait(w3, 0.05); }
    w3.drainEvents(); tapIsle(w3, w3._target().id);
    assert.ok(!w3.drainEvents().some(e => e.type === 'assist') && !w3._roundAssisted, tag + ' a tap on the target is not assisted');
  }
  // mercy: a release whose aim was ambiguous (the target < 8° further off than the aimed island) keeps the star, still a miss for hints
  let slips = 0, hard = 0;
  for (let s = 0; s < 40 && (slips < 1 || hard < 1); s++) {
    const w = mkWorld({ seed: 200 + s, vp: VP_LAND }); toPlay(w, 'colors', 1);
    const bad = wrongOf(w), t = w._target(), bb = w._bearing(bad), bt = w._bearing(t);
    const gap = Math.acos(Math.max(-1, Math.min(1, bb.x * bt.x + bb.y * bt.y)));
    // even seeds: pull straight at the wrong island; odd seeds: snap onto it, then drift towards the target so that the target is only
    // 4–8° further off than the held wrong island (an ambiguous release)
    const evs = [], f = w.pullFor(bad.id), c = w.rocketHit();
    if (s % 2 === 0) pullIsle(w, bad.id, e => evs.push(e));
    else {
      w.pointerDown(c.x, c.y);
      for (let i = 1; i <= 6; i++) { w.pointerMove(c.x + (f.x - c.x) * i / 6, c.y + (f.y - c.y) * i / 6); w.update(1 / 60); }
      const th = (gap / DEG - 6) / 2 * DEG, sgn = Math.sign(bb.x * bt.y - bb.y * bt.x), a0 = Math.atan2(f.py, f.px) + sgn * th, len = Math.hypot(f.px, f.py);
      const fx = c.x + Math.cos(a0) * len, fy = c.y + Math.sin(a0) * len;
      w.pointerMove(fx, fy); w.update(1 / 60); w.pointerUp(fx, fy);
    }
    run(w, () => inPlay(w), 6, e => evs.push(e), STEP);
    const wr = evs.find(e => e.type === 'wrong');
    if (!wr) { assert.ok(evs.some(e => e.type === 'right'), 'the magnet pulled the aim onto the target'); continue; }   // aimFavor + aimHold won
    assert.ok(wr.landed && wr.misses === 1, 'a wrong landing is a miss');
    assert.strictEqual(wr.slip, s % 2 === 1, (s % 2 ? 'an ambiguous release is a slip' : 'a clear aim at a wrong island (≥ 12° apart) is no slip') + ' (gap ' + (gap / DEG).toFixed(1) + '°)');
    const rd = playRound(w).find(e => e.type === 'roundDone');
    if (wr.slip) { slips++; assert.ok(rd.stars === 3 && rd.mercy === 1, 'a slip keeps the star'); } else { hard++; assert.ok(rd.stars <= 2, 'a clear wrong aim costs a star'); }
  }
  assert.ok(slips >= 1 && hard >= 1, 'both kinds seen: slips ' + slips + ', clear ' + hard);
});
test('world: idle nudges after 12 s, backing off ×1.5 up to 30 s (also under a resting finger); the 2nd idle hints; hint cooldown; a miss hint ignores it; hint() only in play', () => {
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
  assert.ok(w2._autoHint(false), 'cooldown (5 s) = the glow (5 s)');
  const w6 = mkWorld({ seed: 73 }); toPlay(w6, 'colors', 1);
  w6._autoHint(true); w6.drainEvents(); wait(w6, 3.9);
  const bad6 = wrongOf(w6); tapIsle(w6, bad6.id); wait(w6, 1.3); tapIsle(w6, bad6.id);
  assert.strictEqual(w6.misses, 2); assert.ok(w6.drainEvents().some(e => e.type === 'hint'), '2 misses → hint even inside the cooldown');
  const w7 = mkWorld({ seed: 74 }); toPlay(w7, 'colors', 1);
  const g7 = seaPoint(w7); w7.pointerDown(g7.x, g7.y); w7.drainEvents();
  const id7 = []; run(w7, null, 16, e => { if (e.type === 'idle') id7.push(e); }, 1 / 30);
  assert.ok(id7.length >= 1, 'an idle nudge under a resting finger');
  w7.pointerUp(g7.x, g7.y);
  tapIsle(w2, w2._target().id);
  assert.strictEqual(w2.hint(), null, 'no hint outside play');
});
test('world: Talk time after round 4 (or the 75 s / 72 s chapter limits); re-ask 12 s, glow after the 2nd, Coco answers after the 3rd', () => {
  const w = mkWorld({ seed: 81 });
  w.newSession();
  const b = new CR.Bot(w, { skill: 1, seed: 1 });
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
  assert.ok(w3.cur.short && w3.cur.k === 2 && w3.cur.m === 3, 'a late round is short');
  w3.round = 2; w3.levelStartTime = w3.time - 80; w3._swap();
  assert.strictEqual(w3.state, 'talk'); assert.strictEqual(w3.roundsPerLevel, 3, '75 s limit after ≥ 3 rounds');
});
test('surprises — parrot (on its perch, tap: hop + call), dolphin (2–3 ballistic hops with splashes, peeks clear of every island, tap: a flip), fish school (clear of the islands; tap → they leap into a heart); chapters 0–2 rotate, rainbow = fish', () => {
  const kinds = { toucan: 0, gibbon: 0, fireflies: 0 }, taps = { toucan: 0, gibbon: 0, fireflies: 0 };
  let heart = 0, hops = 0, flips = 0;
  for (const vp of SHAPES6) for (let s = 0; s < 3; s++) {
    const w = mkWorld({ seed: 90 + s, vp, surprise: true }), b = new CR.Bot(w, { skill: 1, seed: s });
    b.step = ((orig) => function (dt) { this._surp = { toucan: false, gibbon: false, fireflies: false }; this._key = this.world.level + ':' + this.world.round; return orig.call(this, dt); })(b.step);
    w.newSession();
    const byLevel = {};
    let lastN = -1;
    for (let i = 0; i < 30 * 480 && w.state !== 'sessionDone'; i++) {
      b.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) { b.onEvent(e); if (kinds[e.type] !== undefined) { kinds[e.type]++; byLevel[w.level] = e.type; } if (/Tap$/.test(e.type)) taps[e.type.replace('Tap', '')]++; }
      const L = w.layout;
      if (w.toucan && w.toucan.state === 'perch') { assert.ok(w.toucan.x === L.perch.x && w.toucan.y === L.perch.y, 'parrot on its perch'); const h = w.toucanHit(); if (h && !w._g && !b.g && taps.toucan < 3) { assert.strictEqual(tap(w, h.x, h.y), 'toucan'); assert.ok(w.toucan.hopT >= 0); } }
      if (w.gibbon) {
        const g = w.gibbon;
        assert.ok(fin(g.x, g.y, g.rot, g.sub) && g.sub >= 0 && g.sub <= 1, 'dolphin pose');
        if ((g.state === 'in' || g.state === 'out') && g.n !== lastN) { hops++; lastN = g.n; }
        if (g.state === 'in') { assert.ok(g.N >= 2 && g.N <= 3, '2–3 hops'); assert.ok(g.y <= g.wl + 1e-6 && g.y >= g.wl - CFG.gibbonHopH - 1e-6, 'a ballistic hop over the lane'); }
        if (g.state === 'peek') {
          const box = { x: g.spot.x - CFG.gibbonW / 2, y: g.spot.y - CFG.gibbonH, w: CFG.gibbonW, h: CFG.gibbonH + 16 };
          for (const m of w.isles) if (m.state === 'rest') assert.ok(!overlap(box, W_.isleFoot(L, m.x, m.y)), vp.name + ' dolphin clear of the islands');
          const h = w.gibbonHit(); if (h && !w._g && !b.g && taps.gibbon < 3) { assert.strictEqual(tap(w, h.x, h.y), 'gibbon'); assert.ok(g.flipT >= 0); flips++; }
        }
      }
      if (w.fireflies && w.fireflies.state === 'swarm') {
        const F = w.fireflies;
        for (const m of w.isles) if (m.state === 'rest') assert.ok(Math.hypot(F.x - m.x, F.y - (m.y - CFG.hitLift * L.itemH)) >= L.hitR + 40 - 6, vp.name + ' fish clear of the islands');
        assert.ok(F.y > L.horizonY && F.y < L.canopyY, 'fish in the sea');
        const h = w.firefliesHit(); if (h && !w._g && !b.g && taps.fireflies < 3) { assert.strictEqual(tap(w, h.x, h.y), 'fireflies'); assert.strictEqual(F.state, 'heart'); heart++; }
      }
    }
    if (byLevel[3]) assert.ok(['fireflies', 'toucan'].includes(byLevel[3]), 'rainbow chapter: fish (the parrot when no free sea spot)');
    for (const lv of [0, 1, 2]) if (byLevel[lv]) assert.ok(['toucan', 'gibbon'].includes(byLevel[lv]), 'chapters 0–2: parrot / dolphin');
  }
  assert.ok(kinds.toucan > 0 && kinds.gibbon > 0 && kinds.fireflies > 0, 'all three surprises seen ' + JSON.stringify(kinds));
  assert.ok(taps.toucan > 0 && taps.gibbon > 0 && taps.fireflies > 0 && heart > 0 && hops > 0 && flips > 0, 'all three tapped ' + JSON.stringify(taps));
});
test('world: CR.COCO_POINTS (= BOBO_POINTS) / ROCKET_POINTS are read at runtime (defaults when missing); rocketBox / rocket.top / centre', () => {
  const keepC = CR.COCO_POINTS, keepB = CR.BOBO_POINTS, keepR = CR.ROCKET_POINTS;
  delete CR.COCO_POINTS; delete CR.BOBO_POINTS; delete CR.ROCKET_POINTS;
  assert.deepStrictEqual(W_.rocketPoints(), { nozzle: [80, 276], seat: [80, 70], nose: [80, 8], com: [80, 170], w: 110, boboScale: 0.8 });
  const L0 = W_.computeLayout(1100, 720, null, {}, 4, null);
  CR.ROCKET_POINTS = { nozzle: [80, 276], seat: [80, 90], nose: [80, 20], com: [80, 170], w: 120, boboScale: 0.6 };
  const L1 = W_.computeLayout(1100, 720, null, {}, 4, null);
  assert.ok(L1.rocketS !== L0.rocketS && Math.abs(L1.boboS - 0.6 * L1.rocketS) < 1e-9, 'scale from ROCKET_POINTS');
  if (keepC) CR.COCO_POINTS = keepC; if (keepB) CR.BOBO_POINTS = keepB; if (keepR) CR.ROCKET_POINTS = keepR; else delete CR.ROCKET_POINTS;
  const w = mkWorld({ seed: 3 }); toPlay(w, 'colors', 1);
  const rb = w.rocketBox(), r = w.rocket, L = w.layout;
  assert.ok(rb.x < r.x && rb.x + rb.w > r.x && rb.y + rb.h >= r.y && Math.abs(rb.y + 8 - r.top) < 1e-6, 'box around the rocket');
  assert.ok(Math.abs(r.cx - L.pouch.x) < 1e-6 && Math.abs(r.cy - L.pouch.y) < 1e-6, 'the centre = the pouch');
  assert.ok(Math.abs(w.bobo.x - (r.x + L.seatDx)) < 1e-6 && Math.abs(w.bobo.y - (r.y - L.seatUp)) < 1e-6, 'Coco sits on the seat');
});
test('world: determinism — the same seed + inputs give the same events (taps + pulls)', () => {
  const runOne = () => {
    const w = mkWorld({ seed: 77, age: 5, surprise: true }), b = new CR.Bot(w, { skill: 0.7, seed: 5 });
    w.newSession();
    const out = [];
    for (let i = 0; i < 60 * 90; i++) { b.step(1 / 60); w.update(1 / 60); for (const e of w.drainEvents()) { b.onEvent(e); out.push(e.type + ':' + (e.x !== undefined ? e.x.toFixed(3) + ',' + e.y.toFixed(3) : '') + ':' + (e.id || '')); } }
    return out;
  };
  const a = runOne(), b = runOne();
  assert.ok(a.length > 150, 'events ' + a.length);
  assert.ok(a.some(s => s.startsWith('grab')) && a.some(s => s.startsWith('aim:')), 'both paths used');
  assert.deepStrictEqual(a, b);
});
test('world: interpolation twins + alpha; Coco frames + lean; sub-steps ≤ 1/120 s; a 1 s frame is capped', () => {
  const w = mkWorld({ seed: 3 });
  toPlay(w, 'colors', 1);
  w.update(1 / 200);
  assert.ok(w.alpha >= 0 && w.alpha < 1);
  for (const m of w.isles) for (const f of ['x', 'y', 'rise', 'dip', 'wob', 'gold', 'alpha', 'rot', 'scale', 'stone', 'thingHop', 'thingS', 'thingA', 'wig', 'active', 'sub', 'flag', 'aim']) assert.ok(fin(m['_p' + f], m[f]), 'isle _p' + f);
  for (const f of ['x', 'y', 'rot', 'lean', 'scarf']) assert.ok(fin(w.bobo['_p' + f]), 'bobo _p' + f);
  for (const f of ['x', 'y', 'rot', 'sx', 'sy', 'thrust', 'hop', 'scarf', 'noseX', 'noseY', 'cx', 'cy']) assert.ok(fin(w.rocket['_p' + f]), 'rocket _p' + f);
  for (const f of ['_ppx', '_ppy', '_ppouchX', '_ppouchY', '_pwob', '_pstretch', '_psnapped']) assert.ok(fin(w.sling[f]), 'sling ' + f);
  pullIsle(w, w._target().id);
  wait(w, 0.4);
  w.update(STEP);
  assert.ok(w.rocket._px !== w.rocket.x || w.rocket._py !== w.rocket.y, 'twins lag one step');
  assert.strictEqual(w.bobo.frame, 'look');
  assert.ok(w.puffs.length > 3 && w.puffs.every(p => fin(p._px, p._py, p.r, p.a)) && w.puffs.some(p => p.kind === 'bubble' || p.kind === 'puff'), 'exhaust puffs + bubbles');
  assert.ok(!w.sling.attached && Math.abs(w.sling.wob) + Math.hypot(w.sling.pouch.x - w.layout.pouch.x, w.sling.pouch.y - w.layout.pouch.y) > 0.01, 'the band twangs after the release');
  assert.ok(Math.abs(w.bobo.lean) <= 0.12 + 1e-9, 'inertial lean bounded');
  w.ripples.forEach(q => assert.ok(fin(q._pr, q._pa)));
  assert.ok(CFG.step <= 1 / 120 + 1e-12);
  const w2 = mkWorld({ seed: 3 }); w2.newSession();
  const t0 = w2.time; w2.update(5); assert.ok(Math.abs(w2.time - t0 - 1) < 0.01);
  w2.update(0); w2.update(NaN); w2.update(-1);
  assert.ok(Math.abs(w2.time - t0 - 1) < 0.01);
});

// =====================================================================================================================  every round completable + bot sessions
test('rounds: every topic × age round is completable both ways (all pulls / all taps), on 3 shapes', () => {
  for (const age of AGES) for (const topic of CR.AGE_POOLS[age]) for (const [vp, how] of [[VP_IPAD, 'pull'], [VP_PORT, 'tap'], [VP_LAND, 'mix']]) {
    const w = mkWorld({ seed: 300 + age * 7 + topic.length, vp, age });
    startTopic(w, topic, 1);
    until(w, inPlay, 20);
    for (let ri = 0; ri < 2; ri++) {
      const ev = playRound(w, null, how), rd = ev.find(e => e.type === 'roundDone');
      assert.ok(rd && rd.stars === 3, `${topic} age ${age} ${vp.name} ${how}: round ${ri} done with 3★`);
      until(w, x => inPlay(x) || x.state === 'talk', 8);
      if (w.state === 'talk') break;
    }
  }
});
function session(o) {
  const w = mkWorld(o), b = new CR.Bot(w, { skill: o.skill === undefined ? 0.8 : o.skill, seed: o.seed + 3, pace: o.pace || 'quick', sling: o.sling });
  w.newSession();
  const S = { evs: [], chapters: [], rounds: [], types: {}, t: 0, dockErr: 0, flights: [], off: 0 };
  let c0 = 0, r0 = 0, sig = '', last = 0;
  const dt = 1 / 30;
  while (w.state !== 'sessionDone' && S.t < 900) {
    b.step(dt); w.update(dt); S.t += dt;
    const L = w.layout;
    for (const e of w.drainEvents()) {
      b.onEvent(e); S.types[e.type] = (S.types[e.type] || 0) + 1;
      if (!NON_POSITIONAL.includes(e.type)) { assert.ok(fin(e.x, e.y), e.type + ' has x, y'); assert.ok(e.x >= 0 && e.x <= L.W && e.y >= 0 && e.y <= L.H, e.type + ' on screen'); }
      if (e.type === 'level') c0 = w.time;
      if (e.type === 'levelDone') S.chapters.push(w.time - c0);
      if (e.type === 'round') r0 = w.time;
      if (e.type === 'roundDone') S.rounds.push({ dur: w.time - r0, stars: e.stars });
      if (e.type === 'dock') { S.dockErr = Math.max(S.dockErr, e.err); S.flights.push(e.time); }
      if (e.type === 'homeLand' || e.type === 'pouch') S.dockErr = Math.max(S.dockErr, e.err);
      assert.ok(DESIGN_EVENTS.includes(e.type), 'unknown event ' + e.type);
    }
    const r = w.rocket, bo = w.bobo;
    assert.ok(fin(bo.x, bo.y, bo.lean, r.x, r.y, r.rot, r.sq, r.thrust, w.sling.px, w.sling.pouch.x) && w.isles.every(m => fin(m.x, m.y, m.dip, m.wob, m.scale, m.rot, m.flag)) && w.puffs.every(p => fin(p.x, p.y)), 'no NaN');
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
test('bot: a full toddler-paced session per age (3–7) on both phone orientations reaches sessionDone, never stuck; ≥ 1★ every round; chapters 45–110 s; ≤ 8 min; docks within 2 px; flights 0.9–1.7 s; no NaN; all on screen', () => {
  const all = {};
  for (const age of AGES) for (const vp of [VP_LAND, VP_PORT]) {
    const S = session({ seed: 40 + age, age, vp, pace: 'toddler', surprise: true, skill: 0.75 });
    assert.strictEqual(S.w.state, 'sessionDone', `age ${age} ${vp.name}`);
    assert.strictEqual(S.chapters.length, 4);
    assert.ok(S.rounds.length >= 8 && S.rounds.every(r => r.stars >= 1 && r.stars <= 3));
    const mean = S.chapters.reduce((a, b) => a + b, 0) / 4;
    assert.ok(mean >= 45 && mean <= 110, `age ${age} chapter mean ${mean.toFixed(1)} s`);
    assert.ok(S.t <= 8 * 60, 'session ' + (S.t / 60).toFixed(2) + ' min');
    assert.ok(S.rounds.every(r => r.dur < 75), 'no stuck round');
    assert.ok(S.dockErr <= 2, 'dock error ' + S.dockErr);
    assert.ok(S.flights.every(f => f >= 0.9 - 1e-6 && f <= 1.72), 'flight durations ' + Math.min(...S.flights).toFixed(2) + '–' + Math.max(...S.flights).toFixed(2));
    assert.strictEqual(S.off, 0, 'off screen frames');
    Object.assign(all, S.types);
    console.log(`    age ${age} ${vp.name.padEnd(34)} session ${(S.t / 60).toFixed(2)} min · chapters ${S.chapters.map(c => c.toFixed(0)).join(' / ')} s · ★ ${S.rounds.map(r => r.stars).join('')} · pulls ${S.bot.stats.pulls} taps ${S.bot.stats.taps}`);
  }
  for (const t of ['session', 'level', 'round', 'rise', 'ask', 'next', 'right', 'aim', 'launch', 'dock', 'sink', 'stone', 'garland', 'finale', 'finaleLift', 'loop', 'homeLand',
    'fireworks', 'roundDone', 'wipe', 'wrong', 'talk', 'talkResult', 'levelDone', 'sessionDone', 'count', 'grab', 'aimChange', 'home', 'pouch', 'flag', 'treasure', 'bounce']) assert.ok(all[t], 'event seen: ' + t);
});
test('bot: quick sessions (skill 1 → 3★ every round, pulls + taps; skill 0.5) on 4 viewports, every age', () => {
  for (const age of AGES) for (const vp of [VP_LAND, VP_PORT, VP_IPAD, VIEWPORTS[7]]) {
    const S = session({ seed: 60 + age, age, vp, skill: 1, surprise: true, sling: 0.5 });
    assert.strictEqual(S.w.state, 'sessionDone');
    assert.ok(S.rounds.every(r => r.stars === 3), 'skill 1 (it watches the arc and corrects a mis-snapped pull) → 3★');
    assert.ok(S.t < 7.5 * 60, 'quick session ' + (S.t / 60).toFixed(2));
    assert.strictEqual(S.off, 0, 'off screen');
    const S2 = session({ seed: 70 + age, age, vp, skill: 0.5, surprise: true });
    assert.strictEqual(S2.w.state, 'sessionDone');
    assert.ok(S2.rounds.every(r => r.stars >= 1) && S2.t <= 8 * 60, '≥ 1★, ≤ 8 min at skill 0.5: ' + (S2.t / 60).toFixed(2));
    assert.ok(S.bot.stats.right > 0 && S2.bot.stats.wrong > 0 && S.bot.stats.pulls > 0 && S.bot.stats.taps > 0);
    assert.ok(S.dockErr <= 2 && S2.dockErr <= 2);
  }
  // a tap-only perfect bot never misses
  const T = session({ seed: 99, age: 4, vp: VP_IPAD, skill: 1, sling: 0 });
  assert.ok(T.rounds.every(r => r.stars === 3), 'tap-only perfect play = 3★');
});
test('integration: with CR.CanopyArt loaded (its parrot perch + dolphin lane), bot sessions finish; surprises use the art anchors', () => {
  if (!fs.existsSync(resolve('canopy_art.js'))) { console.log('    (canopy_art.js not there yet: skipped)'); return; }
  const B2 = load(FILES.concat(['canopy_art.js']));
  const seen = {};
  for (const vp of [VP_IPAD, VP_PORT, VP_LAND]) {
    const w = new B2.World({ seed: 5, age: 4 }); w.setViewport(vp.W, vp.H, vp.ins);
    const L = w.layout, P = B2.CanopyArt.toucanPerch(L), ln = B2.CanopyArt.gibbonLiana(L);
    assert.ok(P && Math.abs(L.perch.x - P.x) < 1e-9 && Math.abs(L.perch.y - P.y) < 1e-9, vp.name + ' perch from CanopyArt');
    assert.ok(ln && Math.abs(L.lane.y - ln.y) < 1e-9, vp.name + ' lane from CanopyArt');
    const b = new B2.Bot(w, { skill: 0.8, seed: 2 }); w.newSession();
    let t = 0;
    while (w.state !== 'sessionDone' && t < 600) {
      b.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) { b.onEvent(e); seen[e.type] = (seen[e.type] || 0) + 1; }
      if (w.toucan && w.toucan.state === 'perch') assert.ok(w.toucan.x === L.perch.x && w.toucan.y === L.perch.y);
    }
    assert.strictEqual(w.state, 'sessionDone', vp.name);
  }
  assert.ok(seen.toucan || seen.gibbon || seen.fireflies, 'surprises came');
});

// =====================================================================================================================  weather
test('weather: lagoon moods (sunny → breezy → rain → rainbow), sky + sea colours, crossfade, rain level + rain rings on the sea, the rainbow fades in over 3 s, particles per mood', () => {
  const sky = [['#A9D8F2', '#E6F4F7'], ['#9CCBE4', '#DCEFF2'], ['#8E9DAE', '#B9C4CE'], ['#A7D5EE', '#F1F0E2']];
  const names = ['sunny', 'breezy', 'rain', 'rainbow'];
  const L = W_.computeLayout(1280, 720, null, {}, 4, null);
  for (let i = 0; i < 4; i++) {
    const wx = new CR.Weather({ width: 1280, height: 720, seed: 3, weather: i, layout: L });
    wx.update(0.5);
    const a = wx.ambient;
    assert.strictEqual(a.skyTop, sky[i][0]); assert.strictEqual(a.skyBottom, sky[i][1]);
    assert.strictEqual(a.mood, names[i]); assert.strictEqual(a.env, names[i]); assert.strictEqual(a.moodIndex, i);
    for (const f of ['skyTop', 'skyMid', 'skyBottom', 'seaNear', 'seaFar', 'tint', 'light', 'sunX', 'sunY', 'sunA', 'dark', 'wind', 'windPx', 'gust', 'rain', 'rainbow', 'mood', 'moodIndex', 'env', 'envFrom', 'envMix',
      'moonA', 'stars', 'night', 'mist']) assert.ok(a[f] !== undefined, 'ambient.' + f);
    assert.ok(/^#[0-9A-F]{6}$/.test(a.seaNear) && /^#[0-9A-F]{6}$/.test(a.seaFar));
    assert.strictEqual(a.rain, i === 2 ? 1 : 0);
    assert.strictEqual(a.sunA > 0.5, i !== 2, 'no sun in the rain');
    for (const p of wx.particles) { assert.ok(CR.Weather.SPRITES.includes(p.sprite), 'sprite ' + p.sprite); for (const f of ['type', 'sprite', 'x', 'y', 'size', 'rot', 'alpha', 'layer', 'kind']) assert.ok(p[f] !== undefined, 'particle.' + f); }
  }
  assert.strictEqual(CR.Weather.SEA[0][0], '#8FD3D1'); assert.strictEqual(CR.Weather.SEA[0][1], '#5FB0BC');
  const ws = new CR.Weather({ width: 1280, height: 720, seed: 3, weather: 0, layout: L });
  ws.update(1);
  assert.ok(ws.particles.some(p => p.kind === 'glint' && p.y >= L.horizonY && p.y <= L.canopyY), 'sunny glints on the sea');
  ws.setWeather(2);
  for (let i = 0; i < 75; i++) ws.update(1 / 60);
  assert.ok(ws.ambient.envMix > 0.2 && ws.ambient.envMix < 0.8 && ws.ambient.envFrom === 'sunny' && ws.ambient.env === 'rain' && ws.ambient.rain > 0.2 && ws.ambient.rain < 0.8);
  for (let i = 0; i < 300; i++) ws.update(1 / 60);
  assert.strictEqual(ws.ambient.rain, 1);
  assert.ok(ws.particles.filter(p => p.kind === 'rain').length > 20 && ws.particles.every(p => p.kind !== 'rain' || p.sy > 1), 'rain streaks');
  assert.ok(ws.rainRipples.length > 0 && ws.rainRipples.length <= CR.Weather.RING_MAX && ws.rainRipples.every(q => q.y >= L.horizonY && q.y <= L.canopyY && fin(q.r, q.a)), 'rain rings on the sea');
  assert.ok(ws.clouds.some(c => c.type === 'cloud_rain' && c.alpha > 0.5), 'rain clouds');
  ws.setWeather(3);
  for (let i = 0; i < 60; i++) ws.update(1 / 60);
  assert.ok(ws.ambient.rainbow > 0.05 && ws.ambient.rainbow < 0.5, 'the rainbow fades in');
  for (let i = 0; i < 180; i++) ws.update(1 / 60);
  assert.ok(ws.ambient.rainbow > 0.99 && ws.ambient.rain === 0);
  assert.ok(ws.particles.some(p => p.sprite === 'bubble'), 'rainbow bubbles');
  const wb = new CR.Weather({ width: 1280, height: 720, seed: 3, weather: 1, layout: L }); for (let i = 0; i < 60; i++) wb.update(1 / 60);
  assert.ok(wb.particles.some(p => p.sprite === 'leaf') && wb.particles.some(p => p.kind === 'spray'), 'breezy leaves + whitecap spray');
  assert.ok(ws.particles.length <= CR.Weather.CAP);
});
test('weather: windSource follows the world (gusts in the breezy chapter only); bursts (bubbles, shells, splash …); wipeParticles ≤ 120 + 60; party; resize with a layout', () => {
  const w = mkWorld({ seed: 5 }); w.newSession(); w.startLevel(1);
  const wx = new CR.Weather({ width: w.layout.W, height: w.layout.H, seed: 1, layout: w.layout, weather: 1 });
  wx.windSource = w;
  let maxW = 0, maxG = 0;
  for (let i = 0; i < 60 * 25; i++) { w.update(1 / 60); wx.update(1 / 60); assert.strictEqual(wx.wind, w.wind); maxW = Math.max(maxW, Math.abs(w.wind)); maxG = Math.max(maxG, w.gust); }
  assert.ok(maxG > 0.9 && maxW > 30 && maxW <= 72, 'breezy gusts ' + maxW.toFixed(1));
  const w0 = mkWorld({ seed: 5 }); w0.newSession();
  let g0 = 0; for (let i = 0; i < 60 * 20; i++) { w0.update(1 / 60); g0 = Math.max(g0, w0.gust, Math.abs(w0.wind) > 8 ? 1 : 0); }
  assert.strictEqual(g0, 0, 'a gentle breeze in the sunny chapter');
  assert.strictEqual(wx.canopyY, w.layout.canopyY); assert.strictEqual(wx.horizonY, w.layout.horizonY);
  for (const k of ['stars', 'sparkle', 'confetti', 'bubbles', 'shells', 'splash', 'leaves', 'petals', 'dots', 'fireflies']) wx.burst(400, 300, { kind: k, n: 30 });
  assert.ok(wx.particles.filter(p => p.kind !== 'sweep').length <= 120);
  wx.burst(400, 600, { kind: 'bubbles', n: 30 });
  assert.ok(wx.particles.filter(p => p.kind === 'bburst').length >= 25, 'bubble burst');
  for (let i = 0; i < 40; i++) wx.update(1 / 60);
  assert.ok(wx.particles.filter(p => p.kind === 'bburst').every(p => p.y < 600), 'the bubbles go up');
  wx.wipeParticles({ x: -1, y: 0 });
  const sw = wx.particles.filter(p => p.kind === 'sweep');
  assert.ok(sw.length > 40 && sw.length <= 60 && sw.filter(p => p.sprite === 'bubble').length > 30 && sw.every(p => p.vx < 0), 'foam sweep ' + sw.length);
  for (let i = 0; i < 130; i++) wx.update(1 / 60);
  assert.strictEqual(wx.particles.filter(p => p.kind === 'sweep').length, 0, 'the sweep leaves');
  wx.setParty(true); for (let i = 0; i < 180; i++) wx.update(1 / 60);
  assert.ok(wx.ambient.party > 0.9 && wx.particles.some(p => /confetti/.test(p.sprite)));
  w.setViewport(720, 1561, null); wx.resize(720, 1561, w.layout);
  assert.strictEqual(wx.canopyY, w.layout.canopyY); assert.strictEqual(wx.width, 720);
  for (let i = 0; i < 60; i++) wx.update(1 / 60);
  wx.particles.forEach(p => assert.ok(fin(p.x, p.y, p.alpha)));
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
