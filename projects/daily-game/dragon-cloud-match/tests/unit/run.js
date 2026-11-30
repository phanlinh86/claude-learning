#!/usr/bin/env node
// Sora's Sky Nest — unit tests for rng.js, world.js, weather.js, bot.js (no DOM).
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
  return ctx.SSN;
}
const SSN = load();
const C = SSN.CONFIG;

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
const DT = 1 / 60;
function world(o) { return new SSN.World(Object.assign({ seed: 42, difficulty: 'easy' }, o || {})); }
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

/* ================================ RNG ================================ */
test('rng: deterministic, ranges, shuffle is a permutation', () => {
  const a = SSN.RNG(7), b = new SSN.RNG(7);
  for (let i = 0; i < 100; i++) eq(a.next(), b.next());
  const r = SSN.RNG(3);
  for (let i = 0; i < 2000; i++) {
    const x = r.next(); ok(x >= 0 && x < 1);
    const n = r.int(2, 5); ok(n >= 2 && n <= 5 && n === Math.floor(n));
    const f = r.range(-3, 4); ok(f >= -3 && f < 4);
  }
  const arr = [1, 2, 3, 4, 5, 6, 7, 8], s = r.shuffle(arr);
  ok(s === arr, 'in place'); eq(arr.slice().sort().join(), '1,2,3,4,5,6,7,8');
  ok(['a', 'b'].indexOf(r.pick(['a', 'b'])) >= 0);
  eq(typeof r.chance(0.5), 'boolean');
});

/* ================================ World ================================ */
test('determinism: same seed → same deck and same event stream', () => {
  function play(seed) {
    const w = world({ seed, difficulty: 'normal' }), bot = new SSN.Bot(w, { skill: 0.7, seed: 5 });
    const deck = w.cards.map(k => k.kind).join();
    const ev = [];
    for (let i = 0; i < 60 * 90; i++) { bot.step(DT); w.update(DT); ev.push(...w.drainEvents()); }
    return { deck, ev: JSON.stringify(ev), score: w.score, cx: w.sora.x };
  }
  const a = play(11), b = play(11), c = play(12);
  eq(a.deck, b.deck, 'deck'); ok(a.ev === b.ev, 'event streams differ'); eq(a.score, b.score); eq(a.cx, b.cx);
  ok(a.ev.length > 1000, 'events happened');
  ok(a.deck !== c.deck, 'different seed → different deck');
});

test('deck: exactly 2 of each kind, pairs = cols*rows/2, custom gem', () => {
  for (let lv = 0; lv < 8; lv++) {
    const w = world({ seed: 100 + lv, level: lv, customEgg: lv % 2 === 1 });
    const L = SSN.LEVELS[lv % 4];
    eq(w.cards.length, L.cols * L.rows); eq(w.pairs, L.cols * L.rows / 2); eq(w.pairsLeft, w.pairs);
    const n = {}; w.cards.forEach(k => n[k.kind] = (n[k.kind] || 0) + 1);
    eq(Object.keys(n).length, w.pairs, 'distinct kinds');
    Object.keys(n).forEach(k => { eq(n[k], 2, k); ok(k === 'custom' || SSN.EGGS.indexOf(k) >= 0, k); });
    eq(!!n.custom, lv % 2 === 1, 'custom pair');
    eq(w.season, lv % 4); eq(w.loop, Math.floor(lv / 4));
  }
});

test('layout: cards inside BOARD, no overlaps, gap ≥ 12, aspect 0.8–1.0, h ≤ 124', () => {
  const B = C.BOARD;
  for (let s = 0; s < 4; s++) {
    const w = world({ level: s }), cs = w.cards;
    for (const k of cs) {
      ok(k.x >= B.x && k.y >= B.y && k.x + k.w <= B.x + B.w && k.y + k.h <= B.y + B.h, 'inside board ' + JSON.stringify([k.x, k.y, k.w, k.h]));
      const a = k.w / k.h; ok(a >= 0.8 - 1e-9 && a <= 1.0 + 1e-9, 'aspect ' + a);
      ok(k.h <= 124, 'max h');
      near(k.cx, k.x + k.w / 2, 1e-9); near(k.cy, k.y + k.h / 2, 1e-9);
    }
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
      ok(Math.max(gx, gy) >= 12 - 1e-9, 'overlap/gap ' + i + ',' + j);
    }
    // centred in the board (±1 px rounding)
    const minX = Math.min(...cs.map(k => k.x)), maxX = Math.max(...cs.map(k => k.x + k.w));
    near((minX + maxX) / 2, B.x + B.w / 2, 1);
    eq(w.cardAt(cs[3].cx, cs[3].cy), 3); eq(w.cardAt(5, 5), -1);
  }
});

test('deal: slides in from the right, small overshoot, column stagger, ~1 s, then peek', () => {
  const w = world({ level: 3 });
  const k0 = w.cards[0], kLast = w.cards[5];               // col 0 and col 5 of row 0
  ok(k0.dealX > 600, 'starts off the right edge');
  ok(k0.dealT < kLast.dealT, 'left column first');
  let minX = 0, prev = k0.dealX, maxJump = 0;
  const t = runUntil(w, x => x.phase !== 'deal', 3, 1 / 120);
  // re-run with sampling for the curve
  const w2 = world({ level: 3 }); const c = w2.cards[0];
  for (let i = 0; i < 240; i++) { w2.update(1 / 120); minX = Math.min(minX, c.dealX); maxJump = Math.max(maxJump, Math.abs(c.dealX - prev)); prev = c.dealX; }
  ok(minX < -C.dealOvershoot * 0.95 && minX >= -C.dealOvershoot - 1e-6, 'overshoot ' + minX);
  eq(c.dealX, 0); eq(c.dealT, 0);
  ok(t >= 0.8 && t <= 1.15, 'deal time ' + t);
  ok(maxJump < 70, 'no teleport: ' + maxJump);   // ≤ 8400 px/s: a fast slide, never a jump
  const ev = w.drainEvents().map(e => e.type);
  eq(ev[0], 'deal'); ok(ev.indexOf('peekStart') > 0);
});

test('flip timing: eased flip ≈ flipTime with a small lift', () => {
  const w = world(); toPlaying(w);
  ok(w.tap(0));
  const ev = w.drainEvents(); eq(ev[0].type, 'flip'); eq(ev[0].id, 0); near(ev[0].x, w.cards[0].cx, 1e-9);
  const k = w.cards[0]; let t = 0, quarter = null, maxLift = 0;
  while (k.flip < 1) { w.update(1 / 120); t += 1 / 120; if (quarter === null && t >= C.flipTime / 4) quarter = k.flip; maxLift = Math.max(maxLift, k.lift); }
  near(t, C.flipTime, 1 / 120 + 1e-9, 'flip time');
  ok(quarter < 0.15, 'ease-in (slow start) ' + quarter);
  near(maxLift, C.flipLift, 0.2, 'lift');
  eq(k.lift < 1e-9, true, 'no lift at rest');
  eq(k.state, 'up');
});

test('match → 10 points, 2 eggs, flyers, matched → gone after popTime, timeBonus', () => {
  const w = world(); toPlaying(w);
  const [a, b] = pairIdx(w, 1)[0];
  const tl = w.timeLeft;
  tapPair(w, a, b);
  const ev = w.drainEvents(), m = ev.find(e => e.type === 'match');
  ok(m, 'match event'); eq(m.score, 10); eq(m.brave, false); eq(m.eggs, 2); eq(w.score, 10); eq(m.kind, w.cards[a].kind);
  ok(!('mult' in m), 'no multiplier any more');
  eq(JSON.stringify(m.ids), JSON.stringify([a, b]));
  { const tb = ev.find(e => e.type === 'timeBonus'); ok(!tb || (tb.s > 0 && tb.s <= SSN.DIFFICULTY.easy.matchBonus + 1e-9), 'timeBonus reports only the seconds really gained (clock is capped)'); }
  near(w.timeLeft, Math.min(w.timeLimit, tl - (C.flipTime + 0.05) + SSN.DIFFICULTY.easy.matchBonus), 0.1, 'time refuel');
  eq(w.cards[a].state, 'matched'); eq(w.pairsLeft, w.pairs - 1);
  eq(w.eggs, 2); near(w.shield01, 0.2, 1e-9);
  run(w, C.popTime);
  eq(w.cards[a].state, 'gone'); eq(w.cards[b].state, 'gone');
  eq(w.stats.matches, 1);
  ok(!ev.some(e => e.type === 'comboUp' || e.type === 'comboDown'), 'no combo events');
});

test('streak is stats-only: grows with matches, any miss resets it, score stays flat', () => {
  const w = world({ level: 1 }); toPlaying(w);
  for (const [a, b] of pairIdx(w, 3)) tapPair(w, a, b);
  w.drainEvents(); eq(w.streak, 3); eq(w.score, 30); eq(w.stats.bestStreak, 3);
  const [a, b] = wrongPair(w, true);
  tapPair(w, a, b);
  const m = w.drainEvents().find(e => e.type === 'miss');
  ok(m && m.broke === false && m.lost === 0, 'uncostly miss');
  eq(w.streak, 0, 'reset on any miss'); eq(w.stats.bestStreak, 3);
  ok(!('mult' in w.getState()) && !('combo01' in w.getState()), 'mult/combo01 removed');
  ok(!('multMax' in C), 'multMax removed');
  for (const d of ['easy', 'normal', 'hard']) ok(!('missPenalty' in SSN.DIFFICULTY[d]), 'missPenalty removed ' + d);
});

/* --- shield helpers --- */
function giveShield(w) {                         // match 5 pairs (10 eggs) on a level with ≥ 6 pairs
  for (const [a, b] of pairIdx(w, 5)) tapPair(w, a, b);
}
function costlyMiss(w) {                         // a seen card + a fresh card of another kind
  const [a, b] = wrongPair(w, true);
  tapPair(w, a, b); run(w, 1.2);                 // uncostly first look, flips back
  w.drainEvents();
  const fresh = w.cards.findIndex(k => k.state === 'down' && !k.seen && k.kind !== w.cards[a].kind);
  ok(fresh >= 0, 'fresh card');
  const tl = w.timeLeft;
  ok(w.tap(a)); ok(w.tap(fresh));
  const el = runUntil(w, x => x._wrong !== null, 1, 1 / 120);
  return { tl: tl - el, ev: w.drainEvents() };      // tl = where the clock would be without the miss
}

test('shield: appears at 10 eggs (5th pair), shield01 meter, brave bonus, scale springs in with overshoot', () => {
  const w = world({ level: 1 }); toPlaying(w);
  const ps = pairIdx(w, 6);
  for (let i = 0; i < 4; i++) tapPair(w, ps[i][0], ps[i][1]);
  let ev = w.drainEvents();
  eq(w.eggs, 8); near(w.shield01, 0.8, 1e-9); eq(w.shield, false); eq(w.shieldScale, 0);
  ok(!ev.some(e => e.type === 'shieldUp'));
  ok(w.tap(ps[4][0])); ok(w.tap(ps[4][1]));
  runUntil(w, x => x.shield, 1, 1 / 120);
  ev = w.drainEvents();
  const up = ev.find(e => e.type === 'shieldUp');
  ok(up, 'shieldUp'); near(up.x, w.sora.x, 30); ok(isFinite(up.y));
  const m = ev.find(e => e.type === 'match'); eq(m.brave, false, '5th match itself is not brave'); eq(m.eggs, 10);
  eq(w.eggs, 10); eq(w.shield01, 0, 'meter empties'); eq(w.stats.shields, 1); ok(w.shieldT < 0.02);
  // scale: 0 → overshoot (≤ 1.2) → settles at 1
  let maxS = 0, t = 0, prev = w.shieldScale, maxJump = 0;
  while (t < 1.5) { w.update(1 / 120); t += 1 / 120; maxS = Math.max(maxS, w.shieldScale); maxJump = Math.max(maxJump, Math.abs(w.shieldScale - prev)); prev = w.shieldScale; }
  ok(maxS > 1.05 && maxS <= 1.2 + 1e-9, 'overshoot ' + maxS);
  near(w.shieldScale, 1, 0.01, 'settles'); ok(maxJump < 0.1, 'smooth growth ' + maxJump);
  ok(w.shieldT >= 1.5 && w.shieldT < 1.6, 'shieldT counts since shieldUp ' + w.shieldT);
  // brave bonus on the next match
  tapPair(w, ps[5][0], ps[5][1]);
  const m2 = w.drainEvents().find(e => e.type === 'match');
  eq(m2.score, C.pointsPerMatch + C.braveBonus); eq(m2.brave, true);
  eq(w.score, 50 + 15);
});

test('shield: a 10-egg mark while already shielded gives +shieldSpare s instead', () => {
  const w = world({ level: 3, difficulty: 'normal' }); toPlaying(w);
  const ps = pairIdx(w, 10);
  for (let i = 0; i < 9; i++) tapPair(w, ps[i][0], ps[i][1]);
  w.drainEvents(); eq(w.shield, true); eq(w.stats.shields, 1);
  w.timeLeft = 20;
  ok(w.tap(ps[9][0])); ok(w.tap(ps[9][1]));
  const ev = []; runUntil(w, x => { ev.push(...x.drainEvents()); return ev.some(e => e.type === 'match'); }, 1, 1 / 120);
  const sp = ev.find(e => e.type === 'shieldSpare');
  ok(sp, 'shieldSpare'); eq(sp.s, C.shieldSpare); eq(C.shieldSpare, 3);
  ok(!ev.some(e => e.type === 'shieldUp'), 'no second shieldUp');
  near(w.timeLeft, 20 - C.flipTime + SSN.DIFFICULTY.normal.matchBonus + 3, 0.05, 'time');
  eq(w.stats.shields, 1); eq(w.shield, true); eq(w.eggs, 20);
});

test('shield: a costly miss pops it, loses no time, keeps the level perfect; bubble shrinks fast; rim wobbles', () => {
  const w = world({ level: 1 }); toPlaying(w);
  giveShield(w); run(w, 1); w.drainEvents();
  eq(w.shield, true); near(w.shieldScale, 1, 0.02);
  const { tl, ev } = costlyMiss(w);
  const blk = ev.find(e => e.type === 'shieldBlock'), m = ev.find(e => e.type === 'miss');
  ok(blk, 'shieldBlock'); ok(isFinite(blk.x) && isFinite(blk.y));
  ok(m && m.broke === false && m.lost === 0 && m.blocked === true, JSON.stringify(m));
  eq(w.shield, false); eq(w.stats.blocks, 1); eq(w.stats.brokenMisses, 0); eq(w.stats.timeLost, 0);
  near(tl - w.timeLeft, 0, 0.02, 'no time lost');
  ok(w.sora.state !== 'oops', 'Sora is not startled: the bubble took it');
  let maxWob = 0; const t0 = w.shieldT;
  runUntil(w, x => { maxWob = Math.max(maxWob, Math.abs(x.shieldWob)); return x.shieldScale === 0; }, C.shieldPopTime + 0.05, 1 / 120);
  ok(maxWob > 0.5 && maxWob <= C.shieldWobMax + 1e-9, 'kicked wobble ' + maxWob);
  ok(w.shieldT - t0 <= C.shieldPopTime + 0.02, 'pop is quick');
  // the level stays perfect
  run(w, 1.2);
  const lc = []; for (const [a, b] of pairIdx(w)) { tapPair(w, a, b); lc.push(...w.drainEvents()); }
  const clr = lc.find(e => e.type === 'levelClear'); ok(clr && clr.perfect === true, 'still perfect');
});

test('no shield: a costly miss loses missTime (easy 1.5, normal 2, hard 3) and breaks perfect; never below 0.5 s', () => {
  const want = { easy: 1.5, normal: 2, hard: 3 };
  for (const d of ['easy', 'normal', 'hard']) {
    eq(SSN.DIFFICULTY[d].missTime, want[d], d + ' missTime');
    const w = world({ level: 2, difficulty: d }); toPlaying(w);
    for (const [a, b] of pairIdx(w, 2)) tapPair(w, a, b);
    eq(w.streak, 2); w.timeLeft = Math.min(w.timeLimit, 15);
    const { tl, ev } = costlyMiss(w);
    const m = ev.find(e => e.type === 'miss');
    ok(m && m.broke === true, d + ' broke'); eq(m.lost, want[d], d + ' lost');
    near(tl - w.timeLeft, want[d], 0.02, d + ' clock');
    eq(w.streak, 0); eq(w.stats.brokenMisses, 1); eq(w.stats.timeLost, want[d]);
    eq(w.sora.state, 'oops'); ok(w._broken, 'not perfect');
    ok(!ev.some(e => e.type === 'shieldBlock'));
  }
  // floor: a miss alone never takes the clock below 0.5 s
  const w = world({ difficulty: 'hard', level: 1 }); toPlaying(w);
  const [a, b] = wrongPair(w, true); tapPair(w, a, b); run(w, 0.7); w.drainEvents();
  const fresh = w.cards.findIndex(k => k.state === 'down' && !k.seen && k.kind !== w.cards[a].kind);
  w.timeLeft = 1.4; ok(w.tap(a)); ok(w.tap(fresh));
  const ev = []; runUntil(w, x => { ev.push(...x.drainEvents()); return x._wrong !== null; }, 1, 1 / 120);
  const m = ev.find(e => e.type === 'miss');
  ok(m.lost > 0 && m.lost < 3, 'partial loss ' + m.lost);
  ok(w.timeLeft > 0.45 && w.timeLeft <= 0.5, 'floor ' + w.timeLeft); eq(w.phase, 'playing');
  eq(ev.filter(e => e.type === 'tick').length <= 1, true, 'one tick per step at most');
});

test('uncostly miss (both cards new) loses nothing and keeps the shield', () => {
  const w = world({ level: 1 }); toPlaying(w);
  giveShield(w); w.drainEvents();
  const tl = w.timeLeft;
  const [a, b] = wrongPair(w, true); tapPair(w, a, b);
  const ev = w.drainEvents(), m = ev.find(e => e.type === 'miss');
  ok(m && m.broke === false && m.lost === 0 && !m.blocked);
  eq(w.shield, true); eq(w.stats.blocks, 0); eq(w.stats.timeLost, 0);
  ok(tl - w.timeLeft < C.flipTime + 0.1, 'only the clock ran');
});

test('shield carries over to the next level and is cleared by reset()', () => {
  const w = world({ level: 0 }); toPlaying(w);
  clearLevel(w); w.drainEvents();
  eq(w.shield, true, 'earned on spring (6 pairs = 12 eggs)'); eq(w.eggs, 12);
  runUntil(w, x => x.phase === 'deal', 5);
  eq(w.level, 1); eq(w.shield, true, 'carried over'); eq(w.eggs, 12);
  toPlaying(w); near(w.shieldScale, 1, 0.02);
  w.reset();
  eq(w.shield, false); eq(w.eggs, 0); eq(w.shield01, 0); eq(w.shieldScale, 0); eq(w.shieldWob, 0);
  eq(w.stats.shields, 0); eq(w.stats.blocks, 0); eq(w.stats.timeLost, 0);
});

test('wrong pair: wiggle is a damped sine (±wiggleAmp px), flips back after missDelay', () => {
  const w = world(); toPlaying(w);
  const [a, b] = wrongPair(w, true);
  ok(w.tap(a)); ok(w.tap(b));
  runUntil(w, x => x.cards[a].wiggleT > 0, 1, 1 / 120);
  let maxW = 0, signs = 0, prevS = 0, t = 0, early = 0, late = 0;
  while (w.cards[a].wiggleT > 0) {
    w.update(1 / 120); t += 1 / 120;
    const x = w.cards[a].wiggleX; maxW = Math.max(maxW, Math.abs(x));
    if (t < 0.1) early = Math.max(early, Math.abs(x)); if (t > 0.3) late = Math.max(late, Math.abs(x));
    const s = Math.sign(x); if (s && prevS && s !== prevS) signs++; if (s) prevS = s;
  }
  ok(maxW <= C.wiggleAmp + 1e-9 && maxW > C.wiggleAmp * 0.5, 'amplitude ' + maxW);
  ok(signs >= 4, 'oscillates ' + signs);
  ok(late < early * 0.4, 'decays');
  eq(w.cards[a].wiggleX, 0);
  eq(w.cards[a].state, 'up', 'still visible after the wiggle');
  run(w, SSN.DIFFICULTY.easy.missDelay - C.wiggleTime + 0.02);
  eq(w.cards[a].state, 'down');
  ok(w.drainEvents().find(e => e.type === 'flipBack'));
});

test('3rd tap closes a wrong pair immediately (after missLock) and still counts', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w);
  const [a, b] = wrongPair(w, true);
  tapPair(w, a, b); w.drainEvents();
  eq(w.cards[a].state, 'up');
  const c = w.cards.findIndex((k, i) => k.state === 'down' && i !== a && i !== b);
  ok(!w.tap(c), 'mashing a 3rd card during missLock is ignored');
  run(w, SSN.DIFFICULTY.normal.missLock + 0.05);
  eq(w.cards[a].state, 'up');
  ok(w.tap(c), '3rd tap accepted');
  eq(w.cards[a].state, 'down'); eq(w.cards[b].state, 'down'); eq(w.cards[c].state, 'up');
  eq(w.cards[a].wiggleT, 0);
  const ev = w.drainEvents().map(e => e.type);
  ok(ev.indexOf('flipBack') >= 0 && ev.indexOf('flip') > ev.indexOf('flipBack'), ev.join());
  ok(w.tap(a), 'a card still flipping back can be tapped: it turns back up');
  eq(w.cards[a].state, 'up');
});

test('taps ignored outside playing (deal, peek, clear, over) and on bad cards', () => {
  const w = world();
  eq(w.phase, 'deal'); ok(!w.tap(0)); ok(!w.tapAt(w.cards[0].cx, w.cards[0].cy));
  runUntil(w, x => x.phase === 'peek', 3); ok(!w.tap(0));
  runUntil(w, x => x.phase === 'playing', 10);
  ok(w.tap(0), 'a tap right on "Go!" works (the closing card turns back up)');
  run(w, 2.5);
  ok(!w.tap(-1)); ok(!w.tap(999));
  ok(!w.tap(0), 'same card twice');
  w.tap(1); ok(!w.tap(2), 'pair being judged');
  run(w, 1.5);
  clearLevel(w); run(w, 0.4);
  eq(w.phase, 'clear'); ok(!w.tap(0));
  const w2 = world(); toPlaying(w2); w2.timeLeft = 0.05; run(w2, 0.1);
  eq(w2.phase, 'over'); ok(!w2.tap(0)); eq(w2.stats.flips, 0);
});

test('timer only counts down in playing', () => {
  const w = world();
  runUntil(w, x => x.phase === 'playing', 10);
  eq(w.timeLeft, w.timeLimit, 'full during deal + peek');
  run(w, 3);
  near(w.timeLeft, w.timeLimit - 3, 0.02);
  clearLevel(w); const tl = w.timeLeft; run(w, 1);
  eq(w.phase, 'clear'); eq(w.timeLeft, tl, 'frozen in clear');
});

test('time-out → over + gameOver event, hurry once, ticks 5…1', () => {
  const w = world(); toPlaying(w);
  const ev = [];
  runUntil(w, x => { ev.push(...x.drainEvents()); return x.phase === 'over'; }, 200);
  ev.push(...w.drainEvents());
  const types = ev.map(e => e.type);
  eq(types.filter(t => t === 'hurry').length, 1);
  eq(ev.filter(e => e.type === 'tick').map(e => e.s).join(), '5,4,3,2,1');
  const go = ev.find(e => e.type === 'gameOver'); ok(go); eq(go.score, w.score);
  eq(w.timeLeft, 0);
  run(w, 2);
  eq(w.puffle.state, 'sleep'); eq(w.sora.state, 'sleep'); ok(w.sora.flap < 0.05, 'wings at rest');
  near(w.sora.x, C.soraSleep.x, 3); near(w.sora.y, C.soraSleep.y, 3);
});

test('clear bonus (5 × ceil(timeLeft)) + perfect bonus (+50)', () => {
  const w = world(); toPlaying(w);
  let ev = [];
  for (const [a, b] of pairIdx(w)) { tapPair(w, a, b); ev.push(...w.drainEvents()); }
  const tl = w.timeLeft, before = 10 * 5 + 15;           // 6th match is brave (shield from the 5th)
  const lc = ev.find(e => e.type === 'levelClear');
  ok(lc && lc.perfect === true); eq(lc.level, 0);
  eq(lc.bonus, 5 * Math.ceil(tl) + 50);
  eq(w.score, before + lc.bonus);
  eq(w.stats.perfectLevels, 1); eq(w.stats.levelsCleared, 1);
  // not perfect after a broken miss
  const w2 = world(); toPlaying(w2);
  const [a, b] = wrongPair(w2, true); tapPair(w2, a, b); run(w2, 1.2);
  tapPair(w2, a, w2.cards.findIndex(k => k.state === 'down' && k.kind !== w2.cards[a].kind && k.id !== a)); run(w2, 1.2);
  ev = [];
  for (const [x, y] of pairIdx(w2)) { tapPair(w2, x, y); ev.push(...w2.drainEvents()); }
  const lc2 = ev.find(e => e.type === 'levelClear');
  ok(lc2 && lc2.perfect === false); const acc = Math.min(1, w2.pairs / (w2.stats.flips / 2)); ok(acc < 1, 'misses lower accuracy'); eq(lc2.bonus, Math.round(5 * Math.ceil(w2.timeLeft) * acc));
});

test('level progression: spring → winter, then next year with the loop factor', () => {
  const w = world({ difficulty: 'normal' });
  const seen = [];
  for (let lv = 0; lv < 5; lv++) {
    toPlaying(w);
    seen.push([w.level, w.season, w.cols, w.rows, Math.round(w.timeLimit * 1000) / 1000]);
    if (lv === 4) break;
    clearLevel(w); const ev = [];
    runUntil(w, x => { ev.push(...x.drainEvents()); return x.phase === 'deal'; }, 5);
    ev.push(...w.drainEvents());
    const up = ev.find(e => e.type === 'levelUp'); ok(up, 'levelUp'); eq(up.level, lv + 1); eq(up.season, (lv + 1) % 4);
    ok(ev.find(e => e.type === 'deal' && e.level === lv + 1));
  }
  const T = SSN.DIFFICULTY.normal.time;
  eq(JSON.stringify(seen.map(s => s.slice(0, 4))), JSON.stringify([[0, 0, 4, 3], [1, 1, 4, 4], [2, 2, 5, 4], [3, 3, 6, 4], [4, 0, 4, 3]]));
  near(seen[3][4], T[3], 1e-9); near(seen[4][4], T[0] * SSN.DIFFICULTY.normal.loopMul, 1e-3);
  eq(w.loop, 1);
  near(w.loopFactor(8), SSN.DIFFICULTY.normal.loopMin, 1e-9); near(w.loopFactor(40), SSN.DIFFICULTY.normal.loopMin, 1e-9);
  const w2 = world({ level: 12 }); near(w2.timeLimit, SSN.DIFFICULTY.easy.time[0] * Math.max(0.75, Math.pow(0.9, 3)), 1e-9);
  w2.gotoLevel(3); eq(w2.season, 3); eq(w2.phase, 'deal');
});

test('flyers: ballistic arc with a gentle wobble (|rot| ≤ 0.35), apex above start and below the HUD, land in the NEST at t = T', () => {
  for (const lv of [0, 3]) {
    const w = world({ level: lv }); toPlaying(w);
    const pairs = pairIdx(w);
    // pick the top-row and the bottom-row pair if possible
    for (const [a, b] of [pairs[0], pairs[pairs.length - 1]]) {
      w.flyers.length = 0;
      tapPair(w, a, b); w.drainEvents();
      run(w, 0, 1); runUntil(w, x => x.flyers.length >= 1, 1, 1 / 120);
      const f = w.flyers[0];
      const y0 = f.y0, x0 = f.x0;
      near(x0, w.cards[a].cx, 1e-9); near(y0, w.cards[a].cy, 1e-9);
      let minY = Infinity, t = f.t, maxErr = 0, landed = null, steps = 0, maxRot = 0, signs = new Set(), maxDRot = 0, pr = f.rot;
      while (w.flyers.indexOf(f) >= 0) {
        w.update(1 / 120); t += 1 / 120; steps++;
        if (w.flyers.indexOf(f) >= 0) {
          minY = Math.min(minY, f.y);
          const ex = x0 + f.vx0 * f.t, ey = y0 + f.vy0 * f.t + 0.5 * C.flyG * f.t * f.t;
          maxErr = Math.max(maxErr, Math.hypot(f.x - ex, f.y - ey));
          ok(Math.abs(f.prevX + f.vx0 / 120 - f.x) < 1e-6, 'prevX stored each step');
          maxRot = Math.max(maxRot, Math.abs(f.rot)); if (Math.abs(f.rot) > 0.05) signs.add(Math.sign(f.rot));
          maxDRot = Math.max(maxDRot, Math.abs(f.rot - pr)); pr = f.rot;
        } else landed = w.drainEvents().find(e => e.type === 'eggLand');
        ok(steps < 400, 'lands');
      }
      ok(maxErr < 1e-6, 'follows the parabola');
      near(f.x, C.NEST.x, 1); near(f.y, C.NEST.y, 1);
      near(f.t, f.T, 1e-9); near(t, f.T, 1 / 120 + 1e-9, 'flight time');
      ok(f.T >= 0.6 && f.T <= 1.3, 'T ' + f.T);
      ok(minY < y0 - 5, 'apex above start ' + minY + ' vs ' + y0);
      ok(maxRot <= 0.35 + 1e-9 && maxRot > 0.1, 'wobble amplitude ' + maxRot);
      eq(signs.size, 2, 'wobbles both ways (not a spin)');
      ok(maxDRot < 0.05, 'smooth wobble ' + maxDRot);
      ok(minY >= C.flyApexMinY - 1e-6, 'apex never into the HUD ' + minY);
      ok(landed && landed.kind === w.cards[a].kind, 'eggLand');
      eq(w.puffle.state, 'eat');
      runUntil(w, x => x.flyers.length === 0, 2);
      run(w, C.puffleEatTime + 0.05);
    }
    eq(w.puffle.eaten, 4);
  }
  // twin is staggered
  const w = world(); toPlaying(w);
  const [a, b] = pairIdx(w, 1)[0]; tapPair(w, a, b);
  runUntil(w, x => x.flyers.length === 2, 1);
  ok(w.flyers[0].t - w.flyers[1].t > C.flyStagger * 0.8, 'stagger');
});

test('sora: spring flight to the tapped card, HOME after idle, no teleport, no jitter at rest', () => {
  const w = world({ level: 3 }); toPlaying(w);
  run(w, 3);
  const m = w.sora;
  near(m.x, C.HOME.x, 2); near(m.y, C.HOME.y, C.soraBobAmp + 2);
  const i = 5, k = w.cards[i];                                // far right, top row
  ok(w.tap(i));
  let t = 0, maxStep = 0, px = m.x, py = m.y;
  w.update(1 / 120);
  near(m.tx, k.cx < 540 ? k.x + k.w + 6 : k.x - 6, 1e-9, 'target x = gutter corner beside the card'); ok(m.tx >= k.x + k.w || m.tx <= k.x || m.ty < k.y + 2, 'target beside the card, not over its gem');
  while (Math.hypot(m.x - m.tx, m.y - m.ty) > 4) {
    w.update(1 / 120); t += 1 / 120;
    maxStep = Math.max(maxStep, Math.hypot(m.x - px, m.y - py)); px = m.x; py = m.y;
    ok(t < 2, 'reaches the card');
  }
  ok(t > 0.4 && t < 1.8, 'travel time ' + t.toFixed(2));
  ok(maxStep <= C.soraMaxSpeed / 120 + 1e-6, 'no teleport ' + maxStep);
  // returns HOME after the idle time
  run(w, C.soraIdle + 2);
  near(m.x, C.HOME.x, 3); near(m.y, C.HOME.y, C.soraBobAmp + 3);
  // at rest: smooth bob only (2nd difference small, no high-frequency jitter)
  let p2 = null, p1 = null, maxAcc = 0, minY = 1e9, maxY = -1e9;
  for (let s = 0; s < 240; s++) {
    w.update(1 / 120);
    if (p2 !== null) maxAcc = Math.max(maxAcc, Math.abs(m.y - 2 * p1 + p2) * 120 * 120);
    p2 = p1; p1 = m.y; minY = Math.min(minY, m.y); maxY = Math.max(maxY, m.y);
  }
  const bobAcc = C.soraBobAmp * Math.pow(2 * Math.PI * C.soraBobFreq, 2);
  ok(maxAcc < bobAcc * 2, 'no jitter: acc ' + maxAcc.toFixed(1) + ' vs bob ' + bobAcc.toFixed(1));
  ok(maxY - minY > C.soraBobAmp, 'gentle bob ' + (maxY - minY));
  ok(Math.abs(m.rot) < 0.02, 'level at rest');
});

test('sora: happy loop on a match, banking bounded (|rot| ≤ 0.35) over long bot play', () => {
  const w = world({ difficulty: 'normal' }); toPlaying(w);
  run(w, 3);
  const [a, b] = pairIdx(w, 1)[0]; tapPair(w, a, b);
  eq(w.sora.state, 'happy');
  let minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9; const y0 = w.sora.y;
  for (let s = 0; s < 100; s++) { w.update(1 / 120); const m = w.sora; minY = Math.min(minY, m.y); maxY = Math.max(maxY, m.y); minX = Math.min(minX, m.x); maxX = Math.max(maxX, m.x); }
  ok(maxY - minY > C.soraLoopR && maxX - minX > C.soraLoopR, 'traces a loop ' + [maxX - minX, maxY - minY]);
  ok(minY < y0 - C.soraLoopR || maxY > y0 + C.soraLoopR, 'loops');
  run(w, 1); eq(w.sora.state, 'fly');
  const w2 = world({ seed: 9, difficulty: 'normal' }), bot = new SSN.Bot(w2, { skill: 0.6, seed: 2 });
  let maxRot = 0, banked = 0;
  for (let i = 0; i < 60 * 300; i++) { bot.step(DT); w2.update(DT); const r = Math.abs(w2.sora.rot); maxRot = Math.max(maxRot, r); if (r > 0.1) banked++; if (w2.phase === 'over') w2.reset(); }
  ok(maxRot <= C.soraRotMax + 1e-9, 'rot ' + maxRot);
  ok(banked > 100, 'it does bank when flying');
});

test('puffle: eat on eggLand, happy on clear, sleep on over', () => {
  const w = world(); toPlaying(w);
  clearLevel(w);
  eq(w.phase, 'clear');
  runUntil(w, x => x.flyers.length === 0 && x._pendingFly.length === 0, 3);
  run(w, C.puffleEatTime + 0.05);
  eq(w.puffle.state, 'happy'); eq(w.puffle.eaten, 12);
  runUntil(w, x => x.phase === 'deal', 4); eq(w.puffle.state, 'idle');
  toPlaying(w); w.timeLeft = 0.01; run(w, 0.05); eq(w.puffle.state, 'sleep');
});

test('sora wings: wingPh advances at 2π(wingHzIdle + wingHzBoost·flap); faster on a long trip; stops asleep', () => {
  const w = world({ level: 3 }); toPlaying(w);
  run(w, 3);
  const m = w.sora;
  ok(m.flap >= 0 && m.flap <= 0.35, 'calm hover flap ' + m.flap);
  // hover rate
  let p0 = m.wingPh, f0 = 0, n = 0;
  for (let i = 0; i < 120; i++) { w.update(1 / 120); f0 += m.flap; n++; }
  let d = m.wingPh - p0; if (d < 0) d += 2 * Math.PI * 1000;
  const hoverHz = d / (2 * Math.PI);
  near(hoverHz, C.wingHzIdle + C.wingHzBoost * f0 / n, 0.05, 'hover wingbeat');
  ok(hoverHz >= 3 && hoverHz < 4.5, 'hover ≈ 3 Hz: ' + hoverHz);
  // long trip: tap the far-right card
  ok(w.tap(5));
  let maxFlap = 0, ph = m.wingPh, tripHz = 0, sinFlips = 0, ps = Math.sign(Math.sin(m.wingPh));
  for (let i = 0; i < 60; i++) {
    w.update(1 / 120); maxFlap = Math.max(maxFlap, m.flap);
    ok(m.flap >= 0 && m.flap <= 1, 'flap range');
    const s = Math.sign(Math.sin(m.wingPh)); if (s && s !== ps) { sinFlips++; ps = s; }
  }
  d = m.wingPh - ph; if (d < 0) d += 2 * Math.PI * 1000; tripHz = d / (2 * Math.PI) / 0.5;
  ok(maxFlap > 0.6, 'works hard on a long trip ' + maxFlap);
  ok(tripHz > hoverHz + 1.5, 'faster wingbeat ' + tripHz.toFixed(2) + ' vs ' + hoverHz.toFixed(2));
  ok(sinFlips >= 4, 'frames alternate (dragon_0 / dragon_1) ' + sinFlips);
  // asleep: wings stop
  w.timeLeft = 0.01; run(w, 3);
  eq(m.state, 'sleep'); const phS = m.wingPh; run(w, 1); near(m.wingPh, phS, 1e-9, 'wings folded');
  ok(m.y + 36 <= C.FLOOR_Y + 2 && m.y + 36 >= C.FLOOR_Y - 8, 'rests on the cloud floor');
});

test('puffle squash: kicked by each landing egg, bounded ±0.12, settles; no NaN', () => {
  const w = world(); toPlaying(w);
  let maxS = 0, minS = 0, landings = 0;
  const obs = x => { maxS = Math.max(maxS, x.puffle.squash); minS = Math.min(minS, x.puffle.squash); landings += x.drainEvents().filter(e => e.type === 'eggLand').length; };
  for (const [a, b] of pairIdx(w)) { ok(w.tap(a)); ok(w.tap(b)); run(w, 0.3, 1 / 120, obs); }
  run(w, 1.5, 1 / 120, obs);
  eq(landings, 12);
  ok(maxS > 0.04, 'visible jiggle ' + maxS); ok(minS < -0.01, 'rebounds ' + minS);
  ok(maxS <= C.puffleSquashMax + 1e-9 && minS >= -C.puffleSquashMax - 1e-9, 'bounded');
  run(w, 2);
  ok(Math.abs(w.puffle.squash) < 0.003, 'settles ' + w.puffle.squash);
  // single egg: peak ≈ 0.07
  const w2 = world(); toPlaying(w2); w2.puffle.squashV += C.puffleSquashKick;
  let pk = 0; run(w2, 0.5, 1 / 120, x => { pk = Math.max(pk, x.puffle.squash); });
  ok(pk > 0.05 && pk < 0.09, 'single-egg peak ' + pk);
});

test('shield wobble: bounded, driven by Sora turning, decays at rest', () => {
  const w = world({ level: 3, difficulty: 'normal', seed: 5 }); toPlaying(w);
  const bot = new SSN.Bot(w, { skill: 0.9, seed: 3 });
  let maxW = 0, active = 0;
  for (let i = 0; i < 60 * 40; i++) {
    bot.step(DT); w.update(DT);
    if (w.shield) { maxW = Math.max(maxW, Math.abs(w.shieldWob)); if (Math.abs(w.shieldWob) > 0.3) active++; }
    ok(isFinite(w.shieldWob) && isFinite(w.shieldScale), 'finite');
    ok(w.shieldScale >= 0 && w.shieldScale <= 1.2 + 1e-9, 'scale range');
    if (w.phase !== 'playing' && w.phase !== 'peek' && w.phase !== 'deal') break;
  }
  ok(maxW <= C.shieldWobMax + 1e-9, 'bounded ' + maxW);
  ok(active > 10, 'wobbles while Sora flies ' + active);
  bot.enabled = false; run(w, 4);
  ok(Math.abs(w.shieldWob) < 0.3, 'calms at rest ' + w.shieldWob);
});

test('keyboard cursor and tapAt', () => {
  const w = world(); toPlaying(w);
  w.moveCursor(1, 0); eq(w.cursorOn, true); eq(w.cursor, 0, 'first press only shows');
  w.moveCursor(1, 0); eq(w.cursor, 1); w.moveCursor(0, 1); eq(w.cursor, 5);
  w.moveCursor(9, 9); eq(w.cursor, 11); w.moveCursor(-9, -9); eq(w.cursor, 0);
  ok(w.tapCursor()); eq(w.cards[0].state, 'up');
  const k = w.cards[1];
  ok(w.tapAt(k.x + k.w - 1, k.y + 1)); eq(w.cursorOn, false);
  ok(!w.tapAt(20, 20));
});

test('fixed step: alpha in [0,1), prevX/prevRot stored, update(0) harmless, big dt capped', () => {
  const w = world();
  w.update(0.0123); ok(w.alpha >= 0 && w.alpha < 1);
  near(w.alpha, (0.0123 % C.step) / C.step, 1e-6);
  w.update(0); w.update(NaN); w.update(-1);
  const t0 = w.t; w.update(100); ok(w.t - t0 <= C.maxSteps * C.step + 1e-9, 'big dt capped');
  const s = w.getState();
  ['t', 'level', 'season', 'loop', 'phaseT', 'peekT', 'timeLeft', 'timeLimit', 'score', 'streak', 'eggs', 'shield', 'shield01', 'shieldT', 'shieldScale', 'shieldWob', 'pairs', 'pairsLeft', 'cols', 'rows', 'cursor', 'cursorOn']
    .forEach(f => ok(f in s, 'state.' + f));
  ['id', 'kind', 'col', 'row', 'x', 'y', 'w', 'h', 'state', 'flip', 'seen', 'wiggleT', 'popT', 'dealT', 'dealX'].forEach(f => ok(f in s.cards[0], 'card.' + f));
  ok(typeof C.wingBob === 'number' && C.wingBob > 0, 'CONFIG.wingBob');
  ['x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'rot', 'prevRot', 'flap', 'wingPh', 'state', 'stateT'].forEach(f => ok(f in s.sora, 'sora.' + f));
  ok(!('flame' in s.sora), 'flame removed');
  ['state', 'stateT', 'eaten', 'squash'].forEach(f => ok(f in s.puffle, 'puffle.' + f));
  ['flips', 'matches', 'misses', 'brokenMisses', 'shields', 'blocks', 'levelsCleared', 'perfectLevels', 'bestStreak', 'timeBonus', 'timeLost'].forEach(f => ok(f in s.stats, 'stats.' + f));
});

test('easy spring peek ≈ 2.5 s, missDelay ≈ 1.0 s; peek grows with board size', () => {
  const w = world();
  near(w.peekT, 2.5, 1e-9); eq(SSN.DIFFICULTY.easy.missDelay, 1.0);
  const w3 = world({ level: 3 }); ok(w3.peekT > w.peekT);
  // real peek: from peekStart to peekEnd
  let a = null, b = null, t = 0;
  while (b === null) { w.update(1 / 120); t += 1 / 120; w.drainEvents().forEach(e => { if (e.type === 'peekStart') a = t; if (e.type === 'peekEnd') b = t; }); }
  near(b - a, 2.5 + C.flipTime, 0.02);
});

/* ================================ Weather ================================ */
test('weather: particle fields valid, count bounded over 10 minutes per season (with bursts incl. bubbles + steam)', () => {
  const sprites = new Set(['blossom', 'sunmote', 'butterfly', 'leaf', 'snowflake', 'steam', 'sparkle', 'spark', 'confetti', 'bubble']);
  const layers = new Set(['outside', 'room', 'front']);
  for (let s = 0; s < 4; s++) {
    const wx = new SSN.Weather({ width: 960, height: 540, seed: 3 + s });
    wx.setLevel(s, { instant: true });
    wx.setVents([{ x: 300, y: 88 }, { x: 760, y: 88 }]);
    let max = 0, min = 1e9, kinds = new Set();
    const dt = 1 / 30;
    for (let i = 0; i < 600 * 30; i++) {
      if (i % 90 === 0) wx.burst('sparkle', 500, 250, 12);
      if (i % 90 === 45) wx.burst('spark', 400, 200, 14);
      if (i % 900 === 0) wx.burst('confetti', 480, 300, 90);
      if (i % 60 === 30) wx.burst('bubble', 120, 200);
      wx.update(dt);
      max = Math.max(max, wx.particles.length);
      if (i > 300) min = Math.min(min, wx.particles.filter(p => p.layer !== 'front').length);
      if (i % 300 === 0) for (const p of wx.particles) {
        ok(sprites.has(p.sprite), 'sprite ' + p.sprite); ok(layers.has(p.layer), 'layer ' + p.layer);
        ok(isFinite(p.x) && isFinite(p.y) && p.size > 0 && isFinite(p.rot) && p.alpha >= 0 && p.alpha <= 1, 'fields ' + JSON.stringify(p));
        ok(Math.abs(p.flipX) >= 0.2 - 1e-9 && Math.abs(p.flipX) <= 1 + 1e-9, 'flipX ' + p.flipX);
        if (p.sprite === 'confetti') ok(typeof p.color === 'string');
        kinds.add(p.sprite);
      }
    }
    ok(max <= 260, 'cap ' + max);
    ok(min >= 20, 'ambience never empties ' + min);
    const want = [['blossom'], ['sunmote', 'butterfly'], ['leaf'], ['snowflake']][s];
    want.concat(['steam', 'bubble']).forEach(k => ok(kinds.has(k), 'season ' + s + ' has ' + k));
  }
});

test('weather: season change fades the old season out and the new one in; deterministic', () => {
  const a = new SSN.Weather({ seed: 8 }), b = new SSN.Weather({ seed: 8 });
  for (const wx of [a, b]) { wx.setLevel(0, { instant: true }); for (let i = 0; i < 60; i++) wx.update(1 / 60); wx.setLevel(3); }
  ok(a.particles.some(p => p.sprite === 'blossom'), 'old season still there right after the change');
  for (const wx of [a, b]) for (let i = 0; i < 60 * 4; i++) wx.update(1 / 60);
  ok(!a.particles.some(p => p.sprite === 'blossom'), 'blossoms gone');
  ok(a.particles.filter(p => p.sprite === 'snowflake').length > 40, 'snow in');
  eq(JSON.stringify(a.particles.map(p => [p.x, p.y])), JSON.stringify(b.particles.map(p => [p.x, p.y])));
  const snow = a.particles.filter(p => p.sprite === 'snowflake');
  const small = snow.filter(p => p.size < 7), big = snow.filter(p => p.size > 12);
  ok(small.length && big.length, '3 depth layers');
  ok(Math.max(...small.map(p => p.vy)) < Math.min(...big.map(p => p.vy)), 'parallax: far snow is slower');
});

test('weather: bubble burst = 8–12 tiny bubbles that rise (buoyancy + drag), sway and fade in ≈ 1.2 s', () => {
  const wx = new SSN.Weather({ seed: 4 }); wx.setVents([]);
  const base = wx.particles.length;
  wx.burst('bubble', 400, 300);
  const bub = wx.particles.filter(p => p.sprite === 'bubble');
  ok(bub.length >= 8 && bub.length <= 12, 'count ' + bub.length);
  wx.burst('bubble', 400, 300, 50); ok(wx.particles.filter(p => p.sprite === 'bubble').length - bub.length <= 12, 'n clamped to 12');
  bub.forEach(p => { eq(p.layer, 'front'); ok(p.size >= 6 && p.size <= 14); });
  const y0 = bub.map(p => p.y);
  for (let i = 0; i < 48; i++) wx.update(1 / 60);       // 0.8 s
  const alive = bub.filter(p => wx.particles.indexOf(p) >= 0);
  ok(alive.length === bub.length, 'still there at 0.8 s');
  ok(alive.every((p, i) => p.y < y0[i] - 20), 'all rose');
  ok(alive.every(p => p.vy < 0 && p.vy > -140), 'terminal rise speed');
  ok(alive.every(p => p.alpha < 1 && p.alpha > 0), 'fading');
  for (let i = 0; i < 40; i++) wx.update(1 / 60);       // 1.47 s
  eq(wx.particles.filter(p => p.sprite === 'bubble').length, 0, 'gone by ≈ 1.4 s');
  ok(wx.particles.length >= base - 5, 'ambience untouched');
});

test('weather: steam() = a soft cloudlet that rises slowly, drifts right, grows and fades', () => {
  const wx = new SSN.Weather({ seed: 6 }); wx.setVents([]);
  wx.steam(300, 250);
  const ps = wx.particles.filter(p => p.sprite === 'steam');
  ok(ps.length >= 2 && ps.length <= 3, 'puffs ' + ps.length);
  ps.forEach(p => eq(p.layer, 'room'));
  const x0 = ps.map(p => p.x), y0 = ps.map(p => p.y), s0 = ps.map(p => p.size);
  let maxA = 0;
  for (let i = 0; i < 120; i++) { wx.update(1 / 60); ps.forEach(p => { maxA = Math.max(maxA, p.alpha); }); }   // 2 s
  ps.forEach((p, i) => {
    ok(wx.particles.indexOf(p) >= 0, 'alive at 2 s');
    ok(p.y < y0[i] - 15 && p.y > y0[i] - 70, 'slow rise ' + (y0[i] - p.y));
    ok(p.x > x0[i] + 10, 'drifts right'); ok(p.size > s0[i] * 1.2, 'grows');
  });
  ok(maxA > 0.4 && maxA <= 0.7 + 1e-9, 'soft alpha ' + maxA);
  for (let i = 0; i < 180; i++) wx.update(1 / 60);
  eq(wx.particles.filter(p => p.sprite === 'steam').length, 0, 'faded out');
});

/* ================================ Bot ================================ */
function botGame(o) {
  const w = world({ seed: o.seed, difficulty: o.diff }), bot = new SSN.Bot(w, { skill: o.skill, seed: o.seed * 7 + 1 });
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

test('bot skill 1 clears the 4 seasons on normal', () => {
  const times = [];
  for (let seed = 1; seed <= 10; seed++) {
    const w = botGame({ seed, diff: 'normal', skill: 1, secs: 600, levels: 4 });
    eq(w.stats.levelsCleared, 4, 'seed ' + seed + ' phase ' + w.phase + ' level ' + w.level);
    times.push(w.t);
  }
  console.log('     skill 1 normal: year cleared in ' + Math.min(...times).toFixed(0) + '–' + Math.max(...times).toFixed(0) + ' s');
});

test('bot skill 0.3 clears Spring on easy most of the time', () => {
  let ok1 = 0; const t = [];
  for (let seed = 1; seed <= 30; seed++) {
    const w = botGame({ seed, diff: 'easy', skill: 0.3, secs: 300, levels: 1 });
    if (w.stats.levelsCleared >= 1) { ok1++; t.push(w.t - 3.9); }
  }
  console.log('     skill 0.3 easy spring: ' + ok1 + '/30 cleared, ~' + (t.reduce((a, b) => a + b, 0) / t.length).toFixed(0) + ' s of play');
  ok(ok1 >= 24, 'cleared ' + ok1 + '/30');
});

test('typical young player (skill 0.3, ~2 s/tap) spends ~45–90 s on spring and clears the easy year', () => {
  const per = [0, 0, 0, 0], n = [0, 0, 0, 0]; let lost = 0;
  for (let seed = 1; seed <= 8; seed++) {
    // a 4–6-year-old: ≈ 2 s per tap, poor memory (skill 0.3 ≈ 2.0–2.4 attempts per pair, see MECHANICS.md)
    const w = world({ seed, difficulty: 'easy' }), bot = new SSN.Bot(w, { skill: 0.3, seed });
    bot.delay = function () { return 2.0 * this.rng.range(0.75, 1.25); };
    let lv = 0, start = null;
    for (let i = 0; i < 1200 * 30 && lv < 4 && w.phase !== 'over'; i++) {
      bot.step(1 / 30); w.update(1 / 30);
      if (w.phase === 'playing' && start === null) start = w.t;
      if (w.phase === 'clear' && start !== null) { per[lv] += w.t - start; n[lv]++; lv++; start = null; }
    }
    if (lv < 4) lost++;
  }
  const avg = per.map((s, i) => s / n[i]);
  console.log('     2 s/tap kid, easy, s per level: ' + avg.map(x => x.toFixed(0)).join(' / '));
  ok(avg[0] >= 40 && avg[0] <= 90, 'spring ' + avg[0]);
  eq(n[0], 8, 'every kid clears spring');
  ok(lost <= 1, 'kids that ran out of time in the year: ' + lost);
});

test('performance: 10 simulated minutes (world + bot + weather) in ~2 s', () => {
  const w = world({ difficulty: 'normal' }), bot = new SSN.Bot(w, { skill: 0.8, seed: 3 });
  const wx = new SSN.Weather({ seed: 1 });
  const t0 = Date.now();
  for (let i = 0; i < 600 * 60; i++) {
    bot.step(DT); w.update(DT); wx.update(DT);
    for (const e of w.drainEvents()) { if (e.type === 'match') wx.burst('sparkle', e.x, e.y, 10); if (e.type === 'levelClear') wx.burst('confetti', 480, 300, 80); if (e.type === 'deal') wx.setLevel(e.season); }
    if (w.phase === 'over') w.reset();
  }
  const ms = Date.now() - t0;
  console.log('     10 min simulated in ' + ms + ' ms (levels cleared: ' + w.stats.levelsCleared + ')');
  ok(ms < 4000, 'too slow: ' + ms + ' ms');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
