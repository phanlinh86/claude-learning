#!/usr/bin/env node
// Mango's Firefly Match — unit tests for rng.js, world.js, weather.js, bot.js (no DOM).
// Run: node tests/unit/run.js     (prints PASS/FAIL per test, exits 1 on any failure)
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
function load() {
  const ctx = { console, Math, Date, JSON };
  ctx.window = ctx;                                   // window === global, like a browser
  vm.createContext(ctx);
  for (const f of ['rng.js', 'world.js', 'weather.js', 'bot.js']) {
    vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
  }
  return ctx.MFM;
}
const MFM = load();
const C = MFM.CONFIG;
const D = MFM.DIFFICULTY;

/* ---------------- tiny harness ---------------- */
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('PASS ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e)); }
}
function ok(c, msg) { if (!c) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected equal') + ': got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b)); }
function near(a, b, tol, msg) { if (!(Math.abs(a - b) <= tol)) throw new Error((msg || 'expected near') + ': got ' + a + ', want ' + b + ' ±' + tol); }

/* ---------------- helpers ---------------- */
const DT = 1 / 60, ST = C.step;
function world(o) { return new MFM.World(Object.assign({ seed: 42, difficulty: 'easy' }, o || {})); }
function run(w, secs, dt, onStep) { dt = dt || DT; const n = Math.round(secs / dt); for (let i = 0; i < n; i++) { w.update(dt); if (onStep) onStep(w); } }
function runUntil(w, pred, maxT, dt) { dt = dt || DT; let t = 0; while (!pred(w)) { w.update(dt); t += dt; if (t > maxT) throw new Error('timeout waiting'); } return t; }
function toPlaying(w) { runUntil(w, x => x.phase === 'playing', 30); run(w, 0.3); w.drainEvents(); }   // + let the peek cards flip down
function byKind(w) { const m = {}; w.cards.forEach((k, i) => { if (k.state === 'down') (m[k.kind] = m[k.kind] || []).push(i); }); return m; }
function pairIdx(w, n) { const m = byKind(w); return Object.keys(m).sort().filter(k => m[k].length === 2).map(k => m[k]).slice(0, n || 99); }
function wrongPair(w, avoidSeen) {
  const d = w.cards.map((k, i) => i).filter(i => w.cards[i].state === 'down' && (!avoidSeen || !w.cards[i].seen));
  for (const a of d) for (const b of d) if (a !== b && w.cards[a].kind !== w.cards[b].kind) return [a, b];
  throw new Error('no wrong pair');
}
function tapPair(w, a, b) { ok(w.tap(a), 'tap a'); ok(w.tap(b), 'tap b'); run(w, C.flipTime + 0.05); }
function clearLevel(w) { for (const [a, b] of pairIdx(w)) tapPair(w, a, b); }
function night(w) { w.setTimeLeft(w.timeLimit * 0.2, true); }          // sun01 0.8 → dark ≈ 0.59
function collect(w, secs, dt, onStep) { const ev = []; run(w, secs, dt, x => { ev.push(...x.drainEvents()); if (onStep) onStep(x); }); return ev; }

/* ================================ RNG ================================ */
test('rng: deterministic, ranges, shuffle is a permutation', () => {
  const a = MFM.RNG(7), b = new MFM.RNG(7);
  for (let i = 0; i < 100; i++) eq(a.next(), b.next());
  const r = MFM.RNG(3);
  for (let i = 0; i < 2000; i++) {
    const x = r.next(); ok(x >= 0 && x < 1);
    const n = r.int(2, 5); ok(n >= 2 && n <= 5 && n === Math.floor(n));
    const f = r.range(-3, 4); ok(f >= -3 && f < 4);
  }
  const arr = [1, 2, 3, 4, 5, 6, 7, 8], s = r.shuffle(arr);
  ok(s === arr, 'in place'); eq(arr.slice().sort().join(), '1,2,3,4,5,6,7,8');
});

/* ================================ World: engine ================================ */
test('determinism: same seed + same taps → same state and event stream (incl. night + fireflies)', () => {
  function play(seed) {
    const w = world({ seed, difficulty: 'normal', level: 3 }), bot = new MFM.Bot(w, { skill: 0.4, seed: 5 });
    bot.delay = function () { return 1.6 * this.rng.range(0.8, 1.2); };
    const deck = w.cards.map(k => k.kind).join(), ev = [];
    for (let i = 0; i < 60 * 120; i++) {
      if (i === 60 * 20) w.setTimeLeft(w.timeLimit * 0.25);     // same "tap" in both runs: jump to dusk
      bot.step(DT); w.update(DT); ev.push(...w.drainEvents());
    }
    const st = w.getState();
    return { deck, ev: JSON.stringify(ev), state: JSON.stringify([st.score, st.sun01, st.dark, st.level, st.phase, w.mango, w.fireflies, w.cards.map(k => [k.state, k.seen, k.glimpse])]) };
  }
  const a = play(11), b = play(11), c = play(12);
  eq(a.deck, b.deck, 'deck'); ok(a.ev === b.ev, 'event streams differ'); ok(a.state === b.state, 'state differs');
  ok(a.ev.length > 2000, 'events happened');
  ok(/"glimpse"/.test(a.ev) && /"night"/.test(a.ev), 'the run reached night with fireflies');
  ok(a.deck !== c.deck, 'different seed → different deck');
});

test('deck: exactly 2 of each kind, pairs = cols*rows/2, custom apple', () => {
  for (let lv = 0; lv < 8; lv++) {
    const w = world({ seed: 100 + lv, level: lv, customEgg: lv % 2 === 1 });
    const L = MFM.LEVELS[lv % 4];
    eq(w.cards.length, L.cols * L.rows); eq(w.pairs, L.cols * L.rows / 2); eq(w.pairsLeft, w.pairs);
    const n = {}; w.cards.forEach(k => n[k.kind] = (n[k.kind] || 0) + 1);
    eq(Object.keys(n).length, w.pairs, 'distinct kinds');
    Object.keys(n).forEach(k => { eq(n[k], 2, k); ok(k === 'custom' || MFM.EGGS.indexOf(k) >= 0, k); });
    eq(!!n.custom, lv % 2 === 1, 'custom pair');
    eq(w.season, lv % 4); eq(w.loop, Math.floor(lv / 4));
    ok(w.cards.every(k => k.glimpse === 0), 'glimpse always present, 0 by default');
  }
});

test('layout: cards inside BOARD, no overlaps, gap ≥ 12, aspect 0.8–1.0, h ≤ 124; cardAt', () => {
  const B = C.BOARD;
  for (let s = 0; s < 4; s++) {
    const w = world({ level: s }), cs = w.cards;
    for (const k of cs) {
      ok(k.x >= B.x && k.y >= B.y && k.x + k.w <= B.x + B.w && k.y + k.h <= B.y + B.h, 'inside board');
      const a = k.w / k.h; ok(a >= 0.8 - 1e-9 && a <= 1.0 + 1e-9, 'aspect ' + a);
      ok(k.h <= 124, 'max h');
    }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
      ok(Math.max(gx, gy) >= 12 - 1e-9, 'overlap/gap ' + i + ',' + j);
    }
    eq(w.cardAt(cs[3].cx, cs[3].cy), 3); eq(w.cardAt(5, 5), -1);
    eq(JSON.stringify(w.layoutFor(w.cols, w.rows)), JSON.stringify(w.layout));
  }
});

test('deal: slides in from the right, small overshoot, ~1 s, then peek', () => {
  const w = world({ level: 3 }), c = w.cards[0];
  ok(c.dealX > 600 && c.dealT < w.cards[5].dealT, 'starts off-screen, left column first');
  let minX = 0;
  const t = runUntil(w, x => { minX = Math.min(minX, c.dealX); return x.phase !== 'deal'; }, 3, 1 / 120);
  ok(minX < -C.dealOvershoot * 0.95 && minX >= -C.dealOvershoot - 1e-6, 'overshoot ' + minX);
  eq(c.dealX, 0); ok(t >= 0.8 && t <= 1.15, 'deal time ' + t);
  const ev = w.drainEvents().map(e => e.type); eq(ev[0], 'deal'); ok(ev.indexOf('peekStart') > 0);
});

test('flip timing: eased flip ≈ flipTime with a small lift', () => {
  const w = world(); toPlaying(w);
  ok(w.tap(0));
  const ev = w.drainEvents(); eq(ev[0].type, 'flip'); eq(ev[0].id, 0);
  const k = w.cards[0]; let t = 0, maxLift = 0;
  while (k.flip < 1) { w.update(ST); t += ST; maxLift = Math.max(maxLift, k.lift); }
  near(t, C.flipTime, ST + 1e-9, 'flip time'); near(maxLift, C.flipLift, 0.2, 'lift');
});

test('match → 10 points, 2 apples, night:false by day, flyers, matched → gone, timeBonus', () => {
  const w = world(); toPlaying(w);
  const [a, b] = pairIdx(w, 1)[0];
  tapPair(w, a, b);
  const ev = w.drainEvents(), m = ev.find(e => e.type === 'match');
  ok(m, 'match event'); eq(m.score, 10); eq(m.night, false); eq(m.apples, 2); eq(w.apples, 2); eq(w.score, 10); eq(m.kind, w.cards[a].kind);
  eq(JSON.stringify(m.ids), JSON.stringify([a, b])); ok(isFinite(m.x) && isFinite(m.y));
  const tb = ev.find(e => e.type === 'timeBonus'); ok(!tb || (tb.s > 0 && tb.s <= D.easy.matchBonus + 1e-9), 'timeBonus = seconds really gained');
  eq(w.cards[a].state, 'matched'); eq(w.pairsLeft, w.pairs - 1);
  run(w, C.popTime);
  eq(w.cards[a].state, 'gone'); eq(w.stats.matches, 1); eq(w.stats.nightMatches, 0);
  ok(!['shieldUp', 'shieldBlock', 'shieldSpare', 'eggLand'].some(t => ev.some(e => e.type === t)), 'no shield / egg events');
});

test('streak is stats-only; an uncostly miss loses nothing', () => {
  const w = world({ level: 1 }); toPlaying(w);
  for (const [a, b] of pairIdx(w, 3)) tapPair(w, a, b);
  w.drainEvents(); eq(w.streak, 3); eq(w.score, 30); eq(w.stats.bestStreak, 3);
  const tl = w.timeLeft;
  const [a, b] = wrongPair(w, true); tapPair(w, a, b);
  const m = w.drainEvents().find(e => e.type === 'miss');
  ok(m && m.broke === false && m.lost === 0, 'uncostly miss');
  eq(w.streak, 0); eq(w.stats.timeLost, 0); ok(tl - w.timeLeft < C.flipTime + 0.1, 'only the clock ran');
});

function costlyMiss(w) {                         // a seen card + a fresh card of another kind
  const [a, b] = wrongPair(w, true);
  tapPair(w, a, b); run(w, 1.2); w.drainEvents();
  const fresh = w.cards.findIndex(k => k.state === 'down' && !k.seen && k.kind !== w.cards[a].kind);
  ok(fresh >= 0, 'fresh card');
  const tl = w.timeLeft;
  ok(w.tap(a)); ok(w.tap(fresh));
  const el = runUntil(w, x => x._wrong !== null, 1, ST);
  return { tl: tl - el, ev: w.drainEvents() };
}

test('costly miss loses missTime (easy 1.5, normal 2, hard 3), breaks perfect, Mango oops; never below 0.5 s', () => {
  const want = { easy: 1.5, normal: 2, hard: 3 };
  for (const d of ['easy', 'normal', 'hard']) {
    eq(D[d].missTime, want[d], d + ' missTime');
    const w = world({ level: 2, difficulty: d }); toPlaying(w);
    w.setTimeLeft(Math.min(w.timeLimit, 15));
    const { tl, ev } = costlyMiss(w);
    const m = ev.find(e => e.type === 'miss');
    ok(m && m.broke === true, d + ' broke'); eq(m.lost, want[d], d + ' lost');
    near(tl - w.timeLeft, want[d], 0.02, d + ' clock');
    eq(w.stats.brokenMisses, 1); ok(w._broken, 'not perfect');
    runUntil(w, x => x.mango.state === 'oops', 1.5, ST);
    ok(w.mango.hop && w.mango.hop.kind === 'oops', 'a startled hop');
  }
  const w = world({ difficulty: 'hard', level: 1 }); toPlaying(w);
  const [a, b] = wrongPair(w, true); tapPair(w, a, b); run(w, 0.7); w.drainEvents();
  const fresh = w.cards.findIndex(k => k.state === 'down' && !k.seen && k.kind !== w.cards[a].kind);
  w.setTimeLeft(1.4); ok(w.tap(a)); ok(w.tap(fresh));
  runUntil(w, x => x._wrong !== null, 1, ST);
  ok(w.timeLeft > 0.45 && w.timeLeft <= 0.5, 'floor ' + w.timeLeft); eq(w.phase, 'playing');
});

test('wrong pair: wiggle is a damped sine (±wiggleAmp px), flips back after missDelay; 3rd tap after missLock', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w);
  const [a, b] = wrongPair(w, true);
  ok(w.tap(a)); ok(w.tap(b));
  runUntil(w, x => x.cards[a].wiggleT > 0, 1, ST);
  let maxW = 0, signs = 0, prevS = 0;
  const c = w.cards.findIndex((k, i) => k.state === 'down' && i !== a && i !== b);
  ok(!w.tap(c), 'mashing a 3rd card during missLock is ignored');
  while (w.cards[a].wiggleT > 0) {
    w.update(ST); const x = w.cards[a].wiggleX; maxW = Math.max(maxW, Math.abs(x));
    const s = Math.sign(x); if (s && prevS && s !== prevS) signs++; if (s) prevS = s;
  }
  ok(maxW <= C.wiggleAmp + 1e-9 && maxW > C.wiggleAmp * 0.5, 'amplitude ' + maxW); ok(signs >= 4, 'oscillates');
  run(w, D.normal.missLock - C.wiggleTime + 0.05);
  eq(w.cards[a].state, 'up');
  ok(w.tap(c), '3rd tap accepted'); eq(w.cards[a].state, 'down'); eq(w.cards[c].state, 'up');
  ok(w.drainEvents().some(e => e.type === 'flipBack'));
});

test('taps ignored outside playing (deal, peek, clear, over) and on bad cards; cursor + tapAt', () => {
  const w = world();
  eq(w.phase, 'deal'); ok(!w.tap(0)); ok(!w.tapAt(w.cards[0].cx, w.cards[0].cy));
  runUntil(w, x => x.phase === 'peek', 3); ok(!w.tap(0));
  runUntil(w, x => x.phase === 'playing', 10);
  ok(w.tap(0), 'a tap right on "Go!" works');
  run(w, 2.5);
  ok(!w.tap(-1)); ok(!w.tap(999)); ok(!w.tap(0), 'same card twice');
  w.tap(1); ok(!w.tap(2), 'pair being judged');
  run(w, 1.5); clearLevel(w); run(w, 0.4);
  eq(w.phase, 'clear'); ok(!w.tap(0));
  const w2 = world(); toPlaying(w2);
  w2.moveCursor(1, 0); eq(w2.cursor, 0, 'first press only shows'); w2.moveCursor(1, 0); eq(w2.cursor, 1); w2.moveCursor(0, 1); eq(w2.cursor, 5);
  ok(w2.tapCursor()); eq(w2.cards[5].state, 'up');
  const k = w2.cards[1]; ok(w2.tapAt(k.x + k.w - 1, k.y + 1)); eq(w2.cursorOn, false); ok(!w2.tapAt(20, 20));
});

test('timer only counts down in playing; setTimeLeft clamps 0..timeLimit', () => {
  const w = world();
  runUntil(w, x => x.phase === 'playing', 10);
  eq(w.timeLeft, w.timeLimit, 'full during deal + peek');
  run(w, 3); near(w.timeLeft, w.timeLimit - 3, 0.02);
  w.setTimeLeft(1e6); eq(w.timeLeft, w.timeLimit); w.setTimeLeft(-5); eq(w.timeLeft, 0); w.setTimeLeft(50); eq(w.timeLeft, 50);
  clearLevel(w); const tl = w.timeLeft; run(w, 1);
  eq(w.phase, 'clear'); eq(w.timeLeft, tl, 'frozen in clear');
});

test('time-out → over + gameOver, hurry once, ticks 5…1; Mango hops HOME and sleeps, Lulu sleeps', () => {
  const w = world(); toPlaying(w);
  w.setTimeLeft(14);
  ok(w.tap(w.cards.length - 1), 'send Mango far away first');
  const ev = [];
  runUntil(w, x => { ev.push(...x.drainEvents()); return x.phase === 'over'; }, 30);
  ev.push(...w.drainEvents());
  eq(ev.filter(e => e.type === 'hurry').length, 1);
  eq(ev.filter(e => e.type === 'tick').map(e => e.s).join(), '5,4,3,2,1');
  const go = ev.find(e => e.type === 'gameOver'); ok(go); eq(go.score, w.score); eq(w.timeLeft, 0);
  run(w, 2.5);
  eq(w.lulu.state, 'sleep'); eq(w.mango.state, 'sleep'); eq(w.mango.hop, null);
  eq(w.mango.x, C.HOME.x); eq(w.mango.y, C.HOME.y);
  near(w.sun01, 1, 0.02, 'deep night'); eq(w.tod, 'night');
});

test('clear bonus (5 × ceil(timeLeft)) + perfect bonus (+50); not perfect after a costly miss', () => {
  const w = world(); toPlaying(w);
  let ev = [];
  for (const [a, b] of pairIdx(w)) { tapPair(w, a, b); ev.push(...w.drainEvents()); }
  const lc = ev.find(e => e.type === 'levelClear');
  ok(lc && lc.perfect === true); eq(lc.level, 0);
  eq(lc.bonus, 5 * Math.ceil(w.timeLeft) + 50); eq(w.score, 60 + lc.bonus);
  eq(w.stats.perfectLevels, 1); eq(w.stats.levelsCleared, 1);
  const w2 = world(); toPlaying(w2);
  costlyMiss(w2); run(w2, 1.2); ev = [];
  for (const [x, y] of pairIdx(w2)) { tapPair(w2, x, y); ev.push(...w2.drainEvents()); }
  const lc2 = ev.find(e => e.type === 'levelClear'); ok(lc2 && lc2.perfect === false);
});

test('level clear → next level (spring → winter → next year with the loop factor)', () => {
  const w = world({ difficulty: 'normal' });
  const seen = [];
  for (let lv = 0; lv < 5; lv++) {
    toPlaying(w);
    seen.push([w.level, w.season, w.cols, w.rows]);
    if (lv === 4) break;
    clearLevel(w); const ev = [];
    runUntil(w, x => { ev.push(...x.drainEvents()); return x.phase === 'deal'; }, 5);
    const up = ev.find(e => e.type === 'levelUp'); ok(up, 'levelUp'); eq(up.level, lv + 1);
  }
  eq(JSON.stringify(seen), JSON.stringify([[0, 0, 4, 3], [1, 1, 4, 4], [2, 2, 5, 4], [3, 3, 6, 4], [4, 0, 4, 3]]));
  near(w.timeLimit, D.normal.time[0] * D.normal.loopMul, 1e-6);
  near(w.loopFactor(40), D.normal.loopMin, 1e-9);
});

/* ================================ Flyers + Lulu ================================ */
test('flyers: exact ballistic arc into the BASKET at t = T, real spin + wobble, apex below the HUD; appleLand; Lulu eats', () => {
  for (const lv of [0, 3]) {
    const w = world({ level: lv }); toPlaying(w);
    const pairs = pairIdx(w);
    for (const [a, b] of [pairs[0], pairs[pairs.length - 1]]) {
      tapPair(w, a, b); w.drainEvents();
      runUntil(w, x => x.flyers.length >= 1, 1, ST);
      const f = w.flyers[0], x0 = f.x0, y0 = f.y0;
      near(x0, w.cards[a].cx, 1e-9); near(y0, w.cards[a].cy, 1e-9);
      let minY = Infinity, maxErr = 0, landed = null, steps = 0, maxDRot = 0, pr = f.rot, rot0 = f.rot;
      while (w.flyers.indexOf(f) >= 0) {
        w.update(ST); steps++;
        if (w.flyers.indexOf(f) >= 0) {
          minY = Math.min(minY, f.y);
          maxErr = Math.max(maxErr, Math.hypot(f.x - (x0 + f.vx0 * f.t), f.y - (y0 + f.vy0 * f.t + 0.5 * C.flyG * f.t * f.t)));
          maxDRot = Math.max(maxDRot, Math.abs(f.rot - pr)); pr = f.rot;
          ok(Math.abs(f.prevX + f.vx0 * ST - f.x) < 1e-6, 'prevX stored each step');
        } else landed = w.drainEvents().find(e => e.type === 'appleLand');
        ok(steps < 400, 'lands');
      }
      ok(maxErr < 1e-6, 'follows the parabola');
      near(f.x, C.BASKET.x, 1e-9); near(f.y, C.BASKET.y, 1e-9); near(f.t, f.T, 1e-9);
      ok(f.T >= 0.6 && f.T <= 1.3, 'T ' + f.T);
      ok(minY < y0 - 5 && minY >= C.flyApexMinY - 1e-6, 'apex above start, below the HUD');
      ok(Math.abs(f.rot - rot0) > 0.8, 'it really spins ' + (f.rot - rot0));
      ok(Math.sign(f.spin) === Math.sign(C.BASKET.x - x0), 'tumbles the way it travels');
      ok(maxDRot < 0.06, 'smooth spin ' + maxDRot);
      ok(landed && landed.kind === w.cards[a].kind, 'appleLand');
      eq(w.lulu.state, 'eat');
      runUntil(w, x => x.flyers.length === 0, 2); run(w, C.luluEatTime + 0.05);
    }
    eq(w.lulu.eaten, 4);
  }
});

test('lulu: eat on appleLand, happy on clear, idle next level, sleep on over; squash kicked, bounded, settles', () => {
  const w = world(); toPlaying(w);
  let maxS = 0, minS = 0;
  for (const [a, b] of pairIdx(w)) { ok(w.tap(a)); ok(w.tap(b)); run(w, 0.3, ST, x => { maxS = Math.max(maxS, x.lulu.squash); minS = Math.min(minS, x.lulu.squash); }); }
  eq(w.phase, 'clear');
  runUntil(w, x => x.flyers.length === 0 && x._pendingFly.length === 0, 3);
  run(w, C.luluEatTime + 0.05);
  eq(w.lulu.state, 'happy'); eq(w.lulu.eaten, 12);
  ok(maxS > 0.04 && maxS <= C.luluSquashMax + 1e-9 && minS >= -C.luluSquashMax - 1e-9, 'bounded jiggle ' + maxS);
  ok('prevSquash' in w.lulu);
  runUntil(w, x => x.phase === 'deal', 4); eq(w.lulu.state, 'idle');
  run(w, 2); ok(Math.abs(w.lulu.squash) < 0.003, 'settles');
  toPlaying(w); w.setTimeLeft(0.01); run(w, 0.05); eq(w.lulu.state, 'sleep');
});

/* ================================ Mango ================================ */
test('mango: hopArc lands exactly at T, apex above both ends (≥ hopRiseMin), never into the HUD from the ground', () => {
  const g = C.hopG;
  const ys = [155, 222, 300, 458], xs = [120, 300, 600, 880];
  let n = 0;
  for (const fx of xs) for (const fy of ys) for (const tx of xs) for (const ty of ys) {
    if (fx === tx && fy === ty) continue;
    const a = MFM._hopArc(C, fx, fy, tx, ty);
    near(fx + a.vx * a.T, tx, 1e-9); near(fy + a.vy0 * a.T + 0.5 * g * a.T * a.T, ty, 1e-6, 'lands on ty');
    ok(a.vy0 < 0, 'takes off upward'); ok(a.vy0 + g * a.T > 0, 'comes down onto the target');
    ok(a.apexY <= Math.min(fy, ty) - C.hopRiseMin + 1e-6, 'apex above both ends');
    ok(a.apexY >= C.hopApexMinY - 1e-6, 'apex below the HUD ' + a.apexY);
    ok(a.T > 0.15 && a.T <= C.hopMax + 0.05, 'T ' + a.T);
    n++;
  }
  ok(n > 200);
  const h = MFM._hopArc(C, 300, 300, 300, 300, C.happyH);
  near(h.apexY, 300 - C.happyH, 1e-6, 'joy hop height');
});

test('mango: hops onto the tapped card (side he came from), true gravity arc, lands exactly on target at t = T; squash + tilt', () => {
  const w = world({ level: 3 }); toPlaying(w); run(w, 1);
  const m = w.mango;
  eq(m.x, C.HOME.x); eq(m.y, C.HOME.y); eq(m.state, 'sit');
  const i = 11, k = w.cards[i];                                       // far right card, row 1
  ok(w.tap(i));
  const hopEv = w.drainEvents().find(e => e.type === 'hop');
  const h = m.hop;
  ok(h && hopEv, 'hop started');
  near(h.tx, k.cx - k.w * C.hopSideFrac, 1e-9, 'left side: he comes from the left'); near(h.ty, k.y + k.h + C.hopSitDY, 1e-9);
  eq(hopEv.tx, h.tx); eq(hopEv.x, C.HOME.x); eq(m.dir, 1); eq(m.state, 'hop');
  let t = 0, maxErr = 0, minY = Infinity, ys = [], sawStretch = false, rotUp = 0, rotDown = 0, landEv = null;
  while (m.hop) {
    w.update(ST); t += ST;
    if (m.hop) {
      maxErr = Math.max(maxErr, Math.hypot(m.x - (h.fx + m.vx * h.t), m.y - (h.fy + h.vy0 * h.t + 0.5 * C.hopG * h.t * h.t)));
      ys.push(m.y); minY = Math.min(minY, m.y);
      if (m.squash < -0.03) sawStretch = true;
      if (m.vy < -200) rotUp = Math.min(rotUp, m.rot); if (m.vy > 200) rotDown = Math.max(rotDown, m.rot);
      ok(Math.abs(m.rot) <= C.hopRotMax + 1e-9);
    }
    for (const e of w.drainEvents()) if (e.type === 'land') landEv = e;
    ok(t < 1, 'lands');
  }
  near(t, h.T, ST + 1e-9, 'flight time = T'); eq(m.x, h.tx); eq(m.y, h.ty);
  ok(maxErr < 1e-6, 'exact parabola ' + maxErr);
  let maxD2 = 0; for (let j = 2; j < ys.length; j++) maxD2 = Math.max(maxD2, Math.abs((ys[j] - 2 * ys[j - 1] + ys[j - 2]) / (ST * ST) - C.hopG));
  ok(maxD2 < 1e-3 * C.hopG, 'gravity-consistent: y\'\' = g ' + maxD2);
  ok(minY < Math.min(h.fy, h.ty) - C.hopRiseMin + 1, 'apex above both ends');
  ok(h.T >= C.hopMin - 0.05 && h.T <= C.hopMax + 0.05, 'T ' + h.T);
  ok(sawStretch, 'stretches on take-off'); ok(rotUp < -0.05 && rotDown > 0.05, 'nose up rising, down falling ' + rotUp + ' ' + rotDown);
  ok(landEv && landEv.v > 300, 'land event with speed'); near(landEv.x, h.tx, 1e-9);
  let maxSq = 0; run(w, 0.2, ST, x => { maxSq = Math.max(maxSq, x.mango.squash); });
  ok(maxSq > 0.08 && maxSq <= C.squashMax + 1e-9, 'squashes on landing ' + maxSq);
  run(w, 1.5); ok(Math.abs(m.squash) < 0.01 && Math.abs(m.rot) < 0.01, 'settles');
  // coming from the right side → sits right of the apple, faces left
  const j = w.cards.findIndex((c, q) => q !== i && c.state === 'down' && c.col === 0);
  ok(w.tap(j)); near(m.hop.tx, w.cards[j].cx + w.cards[j].w * C.hopSideFrac, 1e-9); eq(m.dir, -1);
});

test('mango: a new tap mid-hop starts a new arc from the current position and lands on the new card', () => {
  const w = world({ level: 3 }); toPlaying(w); run(w, 1);
  const m = w.mango;
  ok(w.tap(23));                                       // bottom-right
  run(w, 0.12, ST);
  ok(m.hop, 'still airborne');
  const x = m.x, y = m.y, side = x < w.cards[0].cx ? -1 : 1;
  ok(w.tap(0));                                        // top-left (second card of the pair)
  const h = m.hop;
  eq(h.fx, x); eq(h.fy, y);
  runUntil(w, () => !m.hop, 1, ST);
  near(m.x, w.cards[0].cx + side * w.cards[0].w * C.hopSideFrac, 1e-9); near(m.y, w.cards[0].y + w.cards[0].h + C.hopSitDY, 1e-9);
  eq(w.stats.hops, 2);
});

test('mango: happy joy-hop on a match (≈ happyH), home after homeIdle, happy hops through the clear', () => {
  const w = world(); toPlaying(w); run(w, 1);
  const m = w.mango;
  const [a, b] = pairIdx(w, 1)[0];
  ok(w.tap(a)); ok(w.tap(b));
  runUntil(w, () => m.state === 'happy' && m.hop, 1.5, ST);
  const hy = m.hop.fy; let minY = 1e9;
  runUntil(w, () => { minY = Math.min(minY, m.y); return !m.hop; }, 1, ST);
  near(hy - minY, C.happyH, 1.5, 'joy hop height');
  eq(m.state, 'happy');
  runUntil(w, () => m.state === 'sit', 1, ST);
  ok(Math.hypot(m.x - C.HOME.x, m.y - C.HOME.y) > 20, 'stays by the card for a while');
  run(w, C.homeIdle + 1);
  eq(m.x, C.HOME.x); eq(m.y, C.HOME.y); eq(m.state, 'sit');
  clearLevel(w); w.drainEvents();
  let joy = 0; const ev = collect(w, 2, ST);
  joy = ev.filter(e => e.type === 'hop').length;
  ok(joy >= 2, 'celebration hops ' + joy); eq(m.state, 'happy');
});

/* ================================ Day / night ================================ */
test('sky: morning during deal/peek; sun01 follows the timer; a time bonus makes the sun rise (sunrise event)', () => {
  const w = world();
  runUntil(w, x => x.phase === 'playing', 10, ST);
  eq(w.sun01, 0); eq(w.dark, 0); eq(w.tod, 'morning');
  w.setTimeLeft(w.timeLimit * 0.5);
  run(w, 4);
  near(w.sun01, 1 - w.timeLeft / w.timeLimit, 0.012, 'follows the target');
  w.setTimeLeft(w.timeLimit * 0.4, true);
  near(w.sun01, 0.6, 1e-9, 'instant');
  const s0 = w.sun01;
  const [a, b] = pairIdx(w, 1)[0];
  ok(w.tap(a)); ok(w.tap(b));
  const ev = collect(w, 1.2, ST);
  const sr = ev.find(e => e.type === 'sunrise');
  ok(sr && sr.s > 0 && sr.d01 >= C.sunriseMin, 'sunrise ' + JSON.stringify(sr));
  ok(w.sun01 < s0 - 0.02, 'the sun visibly climbed back ' + s0 + ' → ' + w.sun01);
  // smooth: no jump in one step
  let maxD = 0, p = w.sun01; run(w, 1, ST, x => { maxD = Math.max(maxD, Math.abs(x.sun01 - p)); p = x.sun01; });
  ok(maxD < 0.002, 'smooth ' + maxD);
});

test('sky: dark = nightMax·smoothstep(duskStart, nightFull, sun01); tod thresholds 0.3/0.55/0.8', () => {
  const w = world(); toPlaying(w);
  const pts = [[0, 0, 'morning'], [0.29, 0, 'morning'], [0.31, 0, 'afternoon'], [0.45, 0, 'afternoon'], [0.56, null, 'sunset'], [0.65, 0.31, 'sunset'], [0.81, null, 'night'], [0.85, 0.62, 'night'], [1, 0.62, 'night']];
  for (const [s, d, tod] of pts) {
    w.setTimeLeft(w.timeLimit * (1 - s), true);
    near(w.sun01, s, 1e-9);
    const u = Math.min(1, Math.max(0, (s - 0.45) / 0.4)), want = 0.62 * u * u * (3 - 2 * u);
    near(w.dark, want, 1e-9, 'dark at ' + s); if (d !== null) near(w.dark, d, 0.01, 'dark ' + s);
    eq(w.tod, tod, 'tod at ' + s);
    ok(w.dark <= C.nightMax + 1e-12);
  }
  eq(C.nightMax, 0.62); eq(C.moonDark, 0.3); eq(C.fireflyDark, 0.22);
});

test('sky: sunset + night fire once per level (not again after a time bonus), again on the next level', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w);
  w.setTimeLeft(w.timeLimit * 0.5, true);
  let ev = collect(w, w.timeLimit * 0.4, 1 / 30);
  eq(ev.filter(e => e.type === 'sunset').length, 1, 'sunset once'); eq(ev.filter(e => e.type === 'night').length, 1, 'night once');
  ok(ev.findIndex(e => e.type === 'sunset') < ev.findIndex(e => e.type === 'night'));
  w.setTimeLeft(w.timeLimit * 0.5, true);
  ev = collect(w, w.timeLimit * 0.4, 1 / 30);
  eq(ev.filter(e => e.type === 'sunset' || e.type === 'night').length, 0, 'not again this level');
  w.setTimeLeft(w.timeLimit); clearLevel(w);
  runUntil(w, x => x.phase === 'deal', 5); toPlaying(w);
  near(w.sun01, 0, 0.01, 'fresh morning');
  w.setTimeLeft(w.timeLimit * 0.5, true);
  ev = collect(w, w.timeLimit * 0.4, 1 / 30);
  eq(ev.filter(e => e.type === 'sunset').length, 1); eq(ev.filter(e => e.type === 'night').length, 1);
});

test('moonlight bonus: a match at dark ≥ 0.3 scores 15 and says night:true', () => {
  const w = world({ level: 1 }); toPlaying(w);
  night(w); ok(w.dark >= C.moonDark);
  const [a, b] = pairIdx(w, 1)[0]; tapPair(w, a, b);
  const m = w.drainEvents().find(e => e.type === 'match');
  eq(m.score, C.pointsPerMatch + C.moonBonus); eq(m.night, true); eq(w.score, 15); eq(w.stats.nightMatches, 1);
  eq(C.moonBonus, 5);
});

/* ================================ Fireflies ================================ */
function firstRest(w, maxT) { let f = null; runUntil(w, x => (f = x.fireflies.find(q => q.state === 'rest')), maxT || 15, ST); return f; }

test('fireflies: none by day, come at night from outside the board, land on a face-down card top-centre', () => {
  const w = world(); toPlaying(w);
  run(w, 20); eq(w.fireflies.length, 0, 'none in daylight'); eq(w.getState().fireflies, 0);
  night(w);
  let spawn = null;
  runUntil(w, x => { if (!spawn && x.fireflies.length) spawn = { x: x.fireflies[0].x, y: x.fireflies[0].y }; return x.fireflies.length > 0; }, D.easy.fireflyEvery * 1.3 + 0.1, ST);
  const B = C.BOARD;
  ok(spawn.x < B.x || spawn.x > B.x + B.w || spawn.y < B.y, 'enters from outside the board ' + JSON.stringify(spawn));
  const f = w.fireflies[0], k = w.cards[f.card];
  eq(f.state, 'come'); eq(k.state, 'down');
  ['id', 'x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'card', 'state', 't', 'ph'].forEach(q => ok(q in f, 'firefly.' + q));
  let maxSp = 0, maxStep = 0, px = f.x, py = f.y;
  runUntil(w, () => { maxSp = Math.max(maxSp, Math.hypot(f.vx, f.vy)); maxStep = Math.max(maxStep, Math.hypot(f.x - px, f.y - py)); px = f.x; py = f.y; return f.state === 'rest'; }, 10, ST);
  ok(maxSp <= C.fireflySpeed + C.fireflyWander + 1, 'speed ' + maxSp); ok(maxStep < 3, 'no teleport');
  near(f.x, k.cx, 1e-9); ok(Math.abs(f.y - (k.y + k.h * C.fireflyLandDY)) <= C.fireflyBob + 1e-9, 'top-centre');
  ok(w.getState().fireflies >= 1);
  let n = 0; run(w, 12, ST, x => { n = Math.max(n, x.fireflies.filter(q => q.state !== 'leave').length); });
  ok(n >= 2 && n <= C.fireflyMax, 'several, ≤ fireflyMax: ' + n);
});

test('fireflies: glimpse rises over glimpseIn, holds glimpseHold, card.seen at ≥ 0.5 + glimpse event, fades, firefly leaves', () => {
  const w = world({ level: 2 }); toPlaying(w); night(w);
  const f = firstRest(w); const k = w.cards[f.card];
  w.drainEvents();
  let t = 0, gEv = null, seenAt = null, maxG = 0, fullT = 0;
  while (f.state === 'rest') {
    w.update(ST); t += ST; maxG = Math.max(maxG, k.glimpse);
    if (k.glimpse >= 0.999) fullT += ST;
    if (seenAt === null && k.seen) seenAt = { t, g: k.glimpse };
    for (const e of w.drainEvents()) if (e.type === 'glimpse' && e.id === k.id) gEv = { e, t };
    ok(t < 5);
  }
  near(t, C.glimpseIn + D.easy.glimpseHold + C.glimpseOut, 2 * ST, 'rest time');
  near(fullT, D.easy.glimpseHold, 3 * ST, 'hold');
  ok(maxG > 0.99); ok(gEv && gEv.e.x === k.cx, 'glimpse event'); ok(seenAt && seenAt.g >= 0.5, 'seen when glimpse ≥ 0.5');
  near(gEv.t, C.glimpseIn * 0.5, 2 * ST, 'at glimpse 0.5');
  eq(k.seen, true); ok(w.stats.glimpses >= 1);
  eq(f.state, 'leave'); eq(f.card, -1); ok(k.glimpse < 0.05, 'faded');
  runUntil(w, x => x.fireflies.indexOf(f) < 0, 8, ST);
  eq(D.easy.glimpseHold, 1.8); eq(D.normal.glimpseHold, 1.4); eq(D.hard.glimpseHold, 1.0);
  eq(D.easy.fireflyEvery, 2.5); eq(D.normal.fireflyEvery, 4); eq(D.hard.fireflyEvery, 6);
});

test('fireflies: tapping the card it rests on sends it away at once and the glimpse fades; a glimpsed card counts as seen', () => {
  const w = world({ level: 1 }); toPlaying(w); night(w);
  const f = firstRest(w); const i = f.card, k = w.cards[i];
  run(w, 0.5, ST); ok(k.glimpse > 0.9 && k.seen);
  ok(w.tap(i));
  eq(f.state, 'leave'); eq(f.card, -1);
  run(w, C.glimpseOut + 0.02, ST); eq(k.glimpse, 0);
  eq(k._wasSeen, true, 'a glimpse is real information: a wrong pair with it is costly');
});

test('fireflies: never target a face-up / matched / taken card; leave when day returns', () => {
  const w = world({ level: 3, seed: 7 }), bot = new MFM.Bot(w, { skill: 0.5, seed: 1 });
  toPlaying(w);
  let checks = 0, spawned = new Set();
  for (let i = 0; i < 120 * 60; i++) {
    if (w.phase === 'playing' && w.sun01 < 0.75) w.setTimeLeft(w.timeLimit * 0.2, true);
    bot.step(ST); w.update(ST);
    const taken = {};
    for (const f of w.fireflies) {
      spawned.add(f.id);
      if (f.state === 'leave') { eq(f.card, -1); continue; }
      const k = w.cards[f.card];
      ok(k.state === 'down', 'targets a face-down card, got ' + k.state);
      ok(w._open.indexOf(f.card) < 0, 'not an open card');
      ok(!taken[f.card], 'one firefly per card'); taken[f.card] = true;
      checks++;
    }
    if (w.phase !== 'playing') break;
  }
  ok(checks > 1000 && spawned.size >= 5, 'enough coverage ' + checks + ' / ' + spawned.size);
  // day returns
  const w2 = world({ level: 1 }); toPlaying(w2); night(w2); firstRest(w2);
  w2.setTimeLeft(w2.timeLimit, true);
  run(w2, ST, ST);
  ok(w2.fireflies.every(f => f.state === 'leave'), 'all leave in daylight');
  run(w2, 8); eq(w2.fireflies.length, 0, 'gone');
});

test('fireflies: prefer an unseen card whose twin is seen (≈ fireflyHelpful)', () => {
  let helpful = 0, possible = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const w = world({ level: 3, seed }); toPlaying(w);
    // see one card of each of 6 kinds (wrong pairs), so helpful targets exist
    for (let n = 0; n < 3; n++) { const [a, b] = wrongPair(w, true); tapPair(w, a, b); run(w, 1.1); }
    w.drainEvents();
    const before = w.cards.map(k => k.seen);
    const f = w._spawnFirefly(); if (!f) continue;
    const k = w.cards[f.card], seenKinds = new Set(w.cards.filter((c, i) => before[i] && c.state === 'down').map(c => c.kind));
    possible++; if (!before[f.card] && seenKinds.has(k.kind)) helpful++;
  }
  const r = helpful / possible;
  ok(r > 0.5 && r < 0.95, 'helpful share ' + r.toFixed(2));
});

/* ================================ Engine details ================================ */
test('fixed step: alpha in [0,1), prev* stored, update(0) harmless, big dt capped; getState contract', () => {
  const w = world();
  w.update(0.0123); ok(w.alpha >= 0 && w.alpha < 1);
  near(w.alpha, (0.0123 % C.step) / C.step, 1e-6);
  w.update(0); w.update(NaN); w.update(-1);
  const t0 = w.t; w.update(100); ok(w.t - t0 <= C.maxSteps * C.step + 1e-9, 'big dt capped');
  const s = w.getState();
  ['t', 'phase', 'level', 'season', 'loop', 'timeLeft', 'timeLimit', 'score', 'streak', 'apples', 'sun01', 'dark', 'tod', 'fireflies', 'pairs', 'pairsLeft', 'cols', 'rows', 'cursor', 'cursorOn', 'alpha', 'mango', 'lulu', 'flyers', 'cards', 'stats']
    .forEach(f => ok(f in s, 'state.' + f));
  eq(typeof s.fireflies, 'number');
  ['shield', 'eggs', 'sora', 'puffle', 'shield01'].forEach(f => ok(!(f in s), 'removed: ' + f));
  ['x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'rot', 'prevRot', 'squash', 'prevSquash', 'dir', 'state', 'stateT', 'hop'].forEach(f => ok(f in s.mango, 'mango.' + f));
  ['state', 'stateT', 'eaten', 'squash', 'prevSquash'].forEach(f => ok(f in s.lulu, 'lulu.' + f));
  ['flips', 'matches', 'misses', 'brokenMisses', 'glimpses', 'nightMatches', 'hops', 'levelsCleared', 'perfectLevels', 'bestStreak', 'timeBonus', 'timeLost'].forEach(f => ok(f in s.stats, 'stats.' + f));
  ['id', 'kind', 'x', 'y', 'w', 'h', 'cx', 'cy', 'state', 'flip', 'seen', 'glimpse', 'lift', 'wiggleX', 'pop', 'dealX'].forEach(f => ok(f in s.cards[0], 'card.' + f));
  ['LULU', 'BASKET', 'HOME', 'BOARD'].forEach(f => ok(C[f], 'CONFIG.' + f)); ok(!C.NEST && !C.PUFFLE, 'NEST/PUFFLE removed');
  // prev saved at the start of each sub-step (mango)
  const w2 = world({ level: 3 }); toPlaying(w2); ok(w2.tap(23));
  for (let i = 0; i < 10; i++) { const x = w2.mango.x, y = w2.mango.y, r = w2.mango.rot; w2.update(ST); eq(w2.mango.prevX, x); eq(w2.mango.prevY, y); eq(w2.mango.prevRot, r); }
});

test('easy spring peek ≈ 2.5 s; peek grows with board size', () => {
  const w = world();
  near(w.peekT, 2.5, 1e-9); ok(world({ level: 3 }).peekT > w.peekT);
  let a = null, b = null, t = 0;
  while (b === null) { w.update(ST); t += ST; w.drainEvents().forEach(e => { if (e.type === 'peekStart') a = t; if (e.type === 'peekEnd') b = t; }); }
  near(b - a, 2.5 + C.flipTime, 0.02);
});

/* ================================ Weather ================================ */
const SPRITES = new Set(['petal', 'butterfly', 'raindrop', 'splash', 'leaf', 'mist', 'firefly', 'sparkle', 'spark', 'confetti']);
test('weather: valid fields, count ≤ 260 over 10 minutes in every season (bursts, steam, night fireflies), ambience never empties', () => {
  const layers = new Set(['outside', 'room', 'front']);
  for (let s = 0; s < 4; s++) {
    const wx = new MFM.Weather({ width: 960, height: 540, seed: 3 + s });
    wx.setLevel(s, { instant: true });
    let max = 0, min = 1e9; const kinds = new Set();
    const dt = 1 / 30;
    for (let i = 0; i < 600 * 30; i++) {
      wx.setDark(0.62 * (0.5 + 0.5 * Math.sin(i / 3000)));
      if (i % 90 === 0) wx.burst('sparkle', 500, 250, 12);
      if (i % 90 === 45) wx.burst('spark', 400, 200, 14);
      if (i % 900 === 0) wx.burst('confetti', 480, 300, 90);
      if (i % 120 === 30) wx.burst('splash', 300, 478);
      if (i % 120 === 90) wx.burst('leafpuff', 120, 300);
      if (i % 60 === 10) wx.steam(200, 300);
      wx.update(dt);
      max = Math.max(max, wx.particles.length);
      if (i > 300) min = Math.min(min, wx.particles.filter(p => p.layer !== 'front' && p.sprite !== 'firefly' && p.sprite !== 'mist' || (p.sprite === 'mist' && p.ambient)).length);
      if (i % 150 === 0) for (const p of wx.particles) {
        ok(SPRITES.has(p.sprite), 'sprite ' + p.sprite); ok(layers.has(p.layer), 'layer ' + p.layer);
        ok(isFinite(p.x) && isFinite(p.y) && p.size > 0 && isFinite(p.rot) && p.alpha >= 0 && p.alpha <= 1, 'fields ' + JSON.stringify(p));
        ok(Math.abs(p.flipX) >= 0.2 - 1e-9 && Math.abs(p.flipX) <= 1 + 1e-9, 'flipX ' + p.flipX);
        if (p.sprite === 'confetti') ok(typeof p.color === 'string');
        kinds.add(p.sprite);
      }
    }
    ok(max <= 260, 'cap ' + max);
    ok(min >= [20, 40, 15, 8][s], 'ambience never empties ' + min);
    const want = [['petal', 'butterfly'], ['raindrop', 'splash'], ['leaf'], ['mist', 'sparkle']][s];
    want.concat(['firefly', 'confetti']).forEach(k => ok(kinds.has(k), 'season ' + s + ' has ' + k));
  }
});

test('weather: ambient fireflies — none in daylight, appear and blink with setDark, fade when day returns', () => {
  const wx = new MFM.Weather({ seed: 9 }); wx.setLevel(2, { instant: true });
  wx.setDark(0); for (let i = 0; i < 300; i++) wx.update(1 / 60);
  eq(wx.particles.filter(p => p.sprite === 'firefly').length, 0, 'daylight');
  wx.setDark(0.62); const alphas = [];
  for (let i = 0; i < 600; i++) { wx.update(1 / 60); const f = wx.particles.find(p => p.sprite === 'firefly'); if (f && i > 300) alphas.push(f.alpha); }
  const ff = wx.particles.filter(p => p.sprite === 'firefly');
  eq(ff.length, MFM.Weather.FIREFLIES.reduce((a, F) => a + F.max, 0), 'full count at night');
  ok(ff.some(p => p.layer === 'outside') && ff.some(p => p.layer === 'room'));
  ok(Math.max(...alphas) > 0.6 && Math.min(...alphas) < 0.3, 'slow blink ' + Math.min(...alphas) + '…' + Math.max(...alphas));
  wx.setDark(0.3); for (let i = 0; i < 240; i++) wx.update(1 / 60);
  const mid = wx.particles.filter(p => p.sprite === 'firefly').length; ok(mid > 0 && mid < ff.length, 'scales with dark ' + mid);
  wx.setDark(0); for (let i = 0; i < 180; i++) wx.update(1 / 60);
  eq(wx.particles.filter(p => p.sprite === 'firefly').length, 0, 'gone by day');
});

test('weather: petals/leaves swing like a pendulum (rot = −φ, swoop), rain lies along its velocity in 2 depth layers + splashes on the stream', () => {
  const wx = new MFM.Weather({ seed: 4 }); wx.setLevel(2, { instant: true });
  const leaf = wx.particles.find(p => p.sprite === 'leaf' && p.y < 100);
  let signs = new Set(), maxErr = 0, py = leaf.py;
  for (let i = 0; i < 240; i++) {
    wx.update(1 / 60);
    if (wx.particles.indexOf(leaf) < 0 || leaf.py < py) break;      // recycled at the top
    py = leaf.py;
    const phi = Math.asin(Math.max(-1, Math.min(1, (leaf.x - leaf.px) / leaf.L)));
    maxErr = Math.max(maxErr, Math.abs(leaf.rot - (0.3 - phi)));
    near(leaf.y - leaf.py, leaf.L * Math.cos(phi), 1e-6, 'bob on the arc (swoops up at the ends)');
    if (Math.abs(phi) > 0.2) signs.add(Math.sign(phi));
  }
  ok(maxErr < 1e-6, 'rot = −φ ' + maxErr); eq(signs.size, 2, 'swings both ways');
  near(leaf.w, Math.sqrt(140 / leaf.L), 1e-9, 'ω = √(g/L)');
  // rain
  const rx = new MFM.Weather({ seed: 5 }); rx.setLevel(1, { instant: true });
  const far = rx.particles.filter(p => p.sprite === 'raindrop' && p.layer === 'outside');
  const nearL = rx.particles.filter(p => p.sprite === 'raindrop' && p.layer === 'room');
  ok(far.length >= 50 && nearL.length >= 20, 'two layers');
  ok(Math.max(...far.map(p => p.vy)) < Math.min(...nearL.map(p => p.vy)), 'far rain is slower');
  ok(Math.max(...far.map(p => p.size)) < Math.min(...nearL.map(p => p.size)), 'far rain is smaller');
  const d = nearL.find(p => p.y < 200), x0 = d.x, y0 = d.y;
  rx.update(1 / 60);
  near(d.rot, Math.atan2(-(d.x - x0), d.y - y0), 1e-6, 'rotated along its velocity');
  ok(Math.abs(d.rot) > 0.02 && Math.abs(d.rot) < 0.4, 'slanted by the wind ' + d.rot);
  let splashes = 0;
  for (let i = 0; i < 120; i++) { rx.update(1 / 60); rx.particles.forEach(p => { if (p.sprite === 'splash') { splashes++; ok(p.y >= 476 && p.y <= 484, 'on the stream ' + p.y); } }); }
  ok(splashes > 20, 'splashes ' + splashes);
});

test('weather: season change fades old out / new in; deterministic; mist drifts; steam = mist puff that rises, grows, fades', () => {
  const a = new MFM.Weather({ seed: 8 }), b = new MFM.Weather({ seed: 8 });
  for (const wx of [a, b]) { wx.setLevel(0, { instant: true }); for (let i = 0; i < 60; i++) wx.update(1 / 60); wx.setLevel(3); }
  ok(a.particles.some(p => p.sprite === 'petal'), 'old season still there right after the change');
  for (const wx of [a, b]) for (let i = 0; i < 60 * 6; i++) wx.update(1 / 60);
  ok(!a.particles.some(p => p.sprite === 'petal' || p.sprite === 'butterfly'), 'spring gone');
  ok(a.particles.filter(p => p.sprite === 'mist').length >= 12, 'mist in');
  eq(JSON.stringify(a.particles.map(p => [p.x, p.y, p.alpha])), JSON.stringify(b.particles.map(p => [p.x, p.y, p.alpha])));
  const m = a.particles.find(p => p.sprite === 'mist' && p.x > 0 && p.x < 700), mx = m.x;
  for (let i = 0; i < 120; i++) a.update(1 / 60);
  ok(m.x > mx + 8 && m.x < mx + 40, 'drifts slowly ' + (m.x - mx)); ok(m.alpha <= 0.4);
  const wx = new MFM.Weather({ seed: 6 }); wx.setLevel(1, { instant: true });
  wx.steam(300, 250);
  const ps = wx.particles.filter(p => p.sprite === 'mist' && !p.ambient);
  ok(ps.length >= 2 && ps.length <= 3, 'puffs ' + ps.length);
  const y0 = ps.map(p => p.y), s0 = ps.map(p => p.size);
  for (let i = 0; i < 90; i++) wx.update(1 / 60);
  ps.forEach((p, i) => { ok(wx.particles.indexOf(p) >= 0); ok(p.y < y0[i] - 10, 'rises'); ok(p.size > s0[i] * 1.2, 'grows'); ok(p.alpha <= 0.5); });
  for (let i = 0; i < 180; i++) wx.update(1 / 60);
  eq(wx.particles.filter(p => p.sprite === 'mist' && !p.ambient).length, 0, 'faded out');
});

test('weather: splash droplets fly up and fall back (gravity), leafpuff settles into a slow flutter', () => {
  const wx = new MFM.Weather({ seed: 2 }); wx.setLevel(3, { instant: true });
  wx.burst('splash', 400, 470, 10);
  const drops = wx.particles.filter(p => p.sprite === 'raindrop'); eq(drops.length, 10);
  ok(wx.particles.some(p => p.sprite === 'splash'), 'crown');
  let minY = 1e9; for (let i = 0; i < 24; i++) { wx.update(1 / 60); drops.forEach(p => { minY = Math.min(minY, p.y); }); }
  ok(minY < 455, 'thrown up ' + minY);
  for (let i = 0; i < 60; i++) wx.update(1 / 60);
  eq(wx.particles.filter(p => p.sprite === 'raindrop').length, 0, 'short-lived');
  wx.burst('leafpuff', 300, 300, 8);
  const lv = wx.particles.filter(p => p.sprite === 'leaf'); eq(lv.length, 8);
  for (let i = 0; i < 54; i++) wx.update(1 / 60);
  lv.forEach(p => { if (wx.particles.indexOf(p) >= 0) ok(p.vy > 0 && p.vy < 70, 'slow flutter ' + p.vy); });
});

/* ================================ Bot ================================ */
function botGame(o) {
  const w = world({ seed: o.seed, difficulty: o.diff }), bot = new MFM.Bot(w, { skill: o.skill, seed: o.seed * 7 + 1 });
  const dt = 1 / 30;
  for (let i = 0; i < o.secs / dt; i++) {
    bot.step(dt); w.update(dt);
    if (w.phase === 'over' || w.stats.levelsCleared >= o.levels) break;
  }
  return w;
}

test('bot (skill 0.8) clears level 1 on every difficulty', () => {
  for (const diff of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 5; seed++) {
    const w = botGame({ seed, diff, skill: 0.8, secs: 120, levels: 1 });
    eq(w.stats.levelsCleared, 1, diff + ' seed ' + seed);
  }
});

test('bot learns from a firefly glimpse', () => {
  const w = world({ level: 3 }), bot = new MFM.Bot(w, { skill: 1, seed: 1 });
  bot.enabled = true; toPlaying(w); bot.step(DT);
  bot.mem = {};
  night(w);
  const f = firstRest(w);
  const id = w.cards[f.card].id;
  runUntil(w, x => x.cards[f.card].glimpse >= 0.5, 1, ST);
  bot._observe(ST);
  ok(bot.mem[id] && bot.mem[id].kind === w.cards[id].kind, 'remembered the glimpsed apple');
});

test('young player (skill 0.3, ~2 s per tap) comfortably clears Easy level 1; skill 1 clears the Normal year', () => {
  let cleared = 0; const t = [];
  for (let seed = 1; seed <= 20; seed++) {
    const w = world({ seed, difficulty: 'easy' }), bot = new MFM.Bot(w, { skill: 0.3, seed });
    bot.delay = function () { return 2.0 * this.rng.range(0.75, 1.25); };
    let start = null;
    for (let i = 0; i < 300 * 30 && w.phase !== 'over' && w.stats.levelsCleared < 1; i++) { bot.step(1 / 30); w.update(1 / 30); if (w.phase === 'playing' && start === null) start = w.t; }
    if (w.stats.levelsCleared >= 1) { cleared++; t.push((w.t - start) / w.timeLimit); }
  }
  console.log('     2 s/tap kid, easy spring: ' + cleared + '/20 cleared, using ' + Math.round(100 * Math.max(...t)) + ' % of the clock at most');
  eq(cleared, 20); ok(Math.max(...t) < 0.8, 'comfortable');
  for (let seed = 1; seed <= 4; seed++) eq(botGame({ seed, diff: 'normal', skill: 1, secs: 600, levels: 4 }).stats.levelsCleared, 4, 'seed ' + seed);
});

test('performance: 10 simulated minutes (world + bot + weather, night included) in ~2 s without errors', () => {
  const w = world({ difficulty: 'normal' }), bot = new MFM.Bot(w, { skill: 0.3, seed: 3 });
  bot.delay = function () { return 2.0 * this.rng.range(0.75, 1.25); };     // a young player: nights happen
  const wx = new MFM.Weather({ seed: 1 });
  const t0 = Date.now(); let glimpses = 0, maxP = 0;
  for (let i = 0; i < 600 * 60; i++) {
    bot.step(DT); w.update(DT); wx.setDark(w.dark); wx.update(DT);
    for (const e of w.drainEvents()) {
      if (e.type === 'match') wx.burst('sparkle', e.x, e.y, 10);
      if (e.type === 'levelClear') wx.burst('confetti', 480, 300, 80);
      if (e.type === 'appleLand') wx.burst('leafpuff', C.BASKET.x, C.BASKET.y, 6);
      if (e.type === 'land') wx.steam(e.x, e.y);
      if (e.type === 'deal') wx.setLevel(e.season);
      if (e.type === 'glimpse') glimpses++;
    }
    maxP = Math.max(maxP, wx.particles.length);
    ok(isFinite(w.mango.x) && isFinite(w.mango.y) && isFinite(w.sun01));
    if (w.phase === 'over') w.reset();
  }
  const ms = Date.now() - t0;
  console.log('     10 min simulated in ' + ms + ' ms (levels cleared: ' + w.stats.levelsCleared + ', glimpses: ' + glimpses + ', max particles ' + maxP + ')');
  ok(glimpses > 0, 'nights happened'); ok(maxP <= 260);
  ok(ms < 4000, 'too slow: ' + ms + ' ms');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
