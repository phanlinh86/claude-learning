#!/usr/bin/env node
// Nimbi's Toybox Tunes — unit tests for rng.js, world.js, weather.js, bot.js (no DOM).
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
  return ctx.NTT;
}
const NTT = load();
const C = NTT.CONFIG;
const D = NTT.DIFFICULTY;
const Z = NTT.ZONES;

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
function world(o) { return new NTT.World(Object.assign({ seed: 42, difficulty: 'easy' }, o || {})); }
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
function waitNotes(w) { runUntil(w, x => x.notesInAir() === 0, 4, ST); }
function clearLevel(w) { for (const [a, b] of pairIdx(w)) { tapPair(w, a, b); if (w.phase === 'playing') waitNotes(w); } }
function collect(w, secs, dt, onStep) { const ev = []; run(w, secs, dt, x => { ev.push(...x.drainEvents()); if (onStep) onStep(x); }); return ev; }

/* ================================ RNG ================================ */
test('rng: deterministic, ranges, shuffle is a permutation', () => {
  const a = NTT.RNG(7), b = new NTT.RNG(7);
  for (let i = 0; i < 100; i++) eq(a.next(), b.next());
  const r = NTT.RNG(3);
  for (let i = 0; i < 2000; i++) {
    const x = r.next(); ok(x >= 0 && x < 1);
    const n = r.int(2, 5); ok(n >= 2 && n <= 5 && n === Math.floor(n));
    const f = r.range(-3, 4); ok(f >= -3 && f < 4);
  }
  const arr = [1, 2, 3, 4, 5, 6, 7, 8], s = r.shuffle(arr);
  ok(s === arr, 'in place'); eq(arr.slice().sort().join(), '1,2,3,4,5,6,7,8');
});

/* ================================ World: engine ================================ */
test('determinism: same seed + same taps → same state and event stream (all 4 zones, chords, deal)', () => {
  function play(seed) {
    const w = world({ seed, difficulty: 'normal' }), bot = new NTT.Bot(w, { skill: 0.9, seed: 5 });
    const deck = w.cards.map(k => k.kind).join(), ev = [];
    for (let i = 0; i < 60 * 150; i++) { bot.step(DT); w.update(DT); ev.push(...w.drainEvents()); if (w.phase === 'over') break; }
    return { deck, ev: JSON.stringify(ev), state: JSON.stringify([w.score, w.level, w.phase, w.grav, w.mango, w.flyers, w.stats, w.cards.map(k => [k.state, k.seen, k.dealY, k.dealRot])]) };
  }
  const a = play(11), b = play(11), c = play(12);
  eq(a.deck, b.deck, 'deck'); ok(a.ev === b.ev, 'event streams differ'); ok(a.state === b.state, 'state differs');
  ok(a.ev.length > 2000, 'events happened');
  ok(/"chord"/.test(a.ev) && /"cardLand"/.test(a.ev) && /"gravity"/.test(a.ev), 'chords, card landings and gravity events happened');
  ok(/"label":"moon"/.test(a.ev), 'the run reached the Treasure Bottom');
  ok(a.deck !== c.deck, 'different seed → different deck');
});

test('deck: exactly 2 of each kind, pairs = cols*rows/2, custom note; glimpse is a constant 0', () => {
  for (let lv = 0; lv < 8; lv++) {
    const w = world({ seed: 100 + lv, level: lv, customEgg: lv % 2 === 1 });
    const L = NTT.LEVELS[lv % 4];
    eq(w.cards.length, L.cols * L.rows); eq(w.pairs, L.cols * L.rows / 2); eq(w.pairsLeft, w.pairs);
    const n = {}; w.cards.forEach(k => n[k.kind] = (n[k.kind] || 0) + 1);
    eq(Object.keys(n).length, w.pairs, 'distinct kinds');
    Object.keys(n).forEach(k => { eq(n[k], 2, k); ok(k === 'custom' || NTT.EGGS.indexOf(k) >= 0, k); });
    eq(!!n.custom, lv % 2 === 1, 'custom pair');
    eq(w.season, lv % 4); eq(w.loop, Math.floor(lv / 4));
    run(w, 6);
    ok(w.cards.every(k => k.glimpse === 0), 'glimpse always 0');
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

/* ================================ Zones + gravity ================================ */
test('zones: NTT.ZONES per DESIGN; w.grav / gravLabel / zone; gravity event right after deal at every level load', () => {
  eq(JSON.stringify(Z.map(z => [z.key, z.name, z.grav, z.label])), JSON.stringify([
    ['shelf', 'Top Shelf', 1, 'normal'], ['blocks', 'Block Bin', 0.7, 'floaty'], ['plush', 'Plushie Pile', 1.3, 'heavy'], ['treasure', 'Treasure Bottom', 0.5, 'moon']]));
  for (let lv = 0; lv < 8; lv++) {
    const w = world({ level: lv }), z = Z[lv % 4];
    eq(w.grav, z.grav); eq(w.gravLabel, z.label); eq(w.zone, z.key);
    const s = w.getState(); eq(s.grav, z.grav); eq(s.gravLabel, z.label); eq(s.zone, z.key);
    const ev = w.drainEvents();
    eq(ev[0].type, 'deal'); eq(ev[1].type, 'gravity');
    eq(ev[1].g, z.grav); eq(ev[1].label, z.label); eq(ev[1].zone, z.key);
  }
  const w = world(); w.drainEvents(); w.gotoLevel(3);
  const g = w.drainEvents().filter(e => e.type === 'gravity'); eq(g.length, 1); eq(g[0].label, 'moon');
});

/* ================================ Deal: falling cards ================================ */
test('deal: cards fall from above the screen under dealG·grav (y\'\' exact), bottom row first, ≤ 2 bounces, settle to exactly 0, cardLand once each', () => {
  for (let z = 0; z < 4; z++) {
    const w = world({ level: z }), g = C.dealG * Z[z].grav;
    w.drainEvents();
    for (const k of w.cards) {
      ok(k.y + k.dealY + k.h <= -C.dealAbove + 1e-9, 'starts above the screen');
      eq(k.dealX, 0); eq(k.dealRot !== 0, true, 'tilted while falling');
      ok(Math.abs(k.dealRot) <= C.dealTilt[1] + 1e-9);
    }
    const bottomLeft = w.cards.find(k => k.row === w.rows - 1 && k.col === 0), topLeft = w.cards.find(k => k.row === 0 && k.col === 0);
    ok(bottomLeft.dealT < topLeft.dealT, 'bottom row first');
    const hist = w.cards.map(() => []), lands = {}, bounces = w.cards.map(() => 0), wasUp = w.cards.map(() => false);
    let t = 0, peekAt = null, maxD2 = 0;
    while (w.phase === 'deal' || t < 0.1) {
      const before = w.cards.map(k => k.dealY);
      w.update(ST); t += ST;
      w.cards.forEach((k, i) => {
        eq(k.prevDealY, before[i], 'prevDealY saved');
        const h = hist[i]; h.push(k.dealY);
        // free-flight y'' (no impact in the 3-sample window, card moving)
        if (h.length >= 3 && k.dealState === 'fall') {
          const a = h[h.length - 3], b = h[h.length - 2], c = h[h.length - 1];
          if (a < 0 && b < 0 && c < 0 && a !== b) maxD2 = Math.max(maxD2, Math.abs((c - 2 * b + a) / (ST * ST) - g));
        }
        ok(k.dealY <= 1e-9, 'never below its slot');
        const up = k.dealV < 0;
        if (up && !wasUp[i]) bounces[i]++;
        wasUp[i] = up;
      });
      for (const e of w.drainEvents()) {
        if (e.type === 'cardLand') { lands[e.id] = (lands[e.id] || 0) + 1; ok(e.v > 300, 'impact speed ' + e.v); near(e.x, w.cards[e.id].cx, 1e-9); near(e.y, w.cards[e.id].y + w.cards[e.id].h, 1e-9); }
        if (e.type === 'peekStart') peekAt = t;
      }
      ok(t < 3, 'deal ends');
    }
    ok(maxD2 < 1e-3 * g, 'zone ' + z + ': y\'\' = dealG·grav ' + maxD2);
    eq(Object.keys(lands).length, w.cards.length, 'every card landed'); ok(Object.values(lands).every(n => n === 1), 'cardLand once per card');
    ok(bounces.every(b => b >= 1 && b <= C.dealBounces), 'bounces ' + bounces.join());
    ok(w.cards.every(k => k.dealY === 0 && k.dealRot === 0 && k.dealState === 'done'), 'all settled exactly');
    ok(peekAt !== null && peekAt <= 1.6, 'zone ' + z + ': deal ' + peekAt.toFixed(3) + ' s ≤ 1.6 s');
    // first bounce is visible but small
    const bl = hist[w.cards.indexOf(bottomLeft)]; let firstHit = bl.findIndex(y => y === 0), peak = 0;
    for (let i = firstHit; i < bl.length && (i === firstHit || bl[i] !== 0); i++) peak = Math.min(peak, bl[i]);
    ok(-peak > 15 && -peak < 80, 'first bounce height ' + (-peak).toFixed(1));
    // after settle: nothing moves, the drawn rects sit on their slots and never overlap
    run(w, 1, ST, x => x.cards.forEach(k => { eq(k.dealY, 0); eq(k.dealRot, 0); }));
    const cs = w.cards;
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const a = cs[i], b = cs[j];
      const ay = a.y + a.dealY, by = b.y + b.dealY;
      ok(a.x + a.w <= b.x || b.x + b.w <= a.x || ay + a.h <= by || by + b.h <= ay, 'overlap after settle ' + i + ',' + j);
    }
  }
});

test('deal: gravity shapes the deal — moon slowest, heavy fastest; taps refused while cards fall', () => {
  const dur = [0, 1, 2, 3].map(z => { const w = world({ level: z + 4 }); return runUntil(w, x => x.phase !== 'deal', 3, ST); });
  ok(dur[3] > dur[2], 'moon 6×4 slower than heavy 5×4 ' + dur.map(d => d.toFixed(2)).join('/'));
  // same board, different gravity (w.grav set by hand before the deal starts)
  const t1 = runUntil(world({ level: 0 }), x => x.phase !== 'deal', 3, ST);
  const slow = world({ level: 0 }); slow.grav = 0.5;
  const t2 = runUntil(slow, x => x.phase !== 'deal', 3, ST);
  const fast = world({ level: 0 }); fast.grav = 1.3;
  const t3 = runUntil(fast, x => x.phase !== 'deal', 3, ST);
  ok(t2 > t1 && t1 > t3, 'lower gravity → slower deal ' + [t2, t1, t3].map(d => d.toFixed(2)).join(' > '));
  const w = world(); run(w, 0.3); eq(w.phase, 'deal'); ok(!w.tap(0)); ok(!w.tapAt(w.cards[0].cx, w.cards[0].cy));
});

test('flip timing: eased flip ≈ flipTime with a small lift', () => {
  const w = world(); toPlaying(w);
  ok(w.tap(0));
  const ev = w.drainEvents(); eq(ev[0].type, 'flip'); eq(ev[0].id, 0);
  const k = w.cards[0]; let t = 0, maxLift = 0;
  while (k.flip < 1) { w.update(ST); t += ST; maxLift = Math.max(maxLift, k.lift); }
  near(t, C.flipTime, ST + 1e-9, 'flip time'); near(maxLift, C.flipLift, 0.2, 'lift');
});

test('match → 10 points, 2 notes, chord:false when nothing is flying, flyers, matched → gone, timeBonus', () => {
  const w = world(); toPlaying(w);
  const [a, b] = pairIdx(w, 1)[0];
  tapPair(w, a, b);
  const ev = w.drainEvents(), m = ev.find(e => e.type === 'match');
  ok(m, 'match event'); eq(m.score, 10); eq(m.chord, false); eq(m.apples, 2); eq(w.apples, 2); eq(w.score, 10); eq(m.kind, w.cards[a].kind);
  ok(!ev.some(e => e.type === 'chord'), 'no chord event');
  eq(JSON.stringify(m.ids), JSON.stringify([a, b])); ok(isFinite(m.x) && isFinite(m.y));
  const tb = ev.find(e => e.type === 'timeBonus'); ok(!tb || (tb.s > 0 && tb.s <= D.easy.matchBonus + 1e-9), 'timeBonus = seconds really gained');
  eq(w.cards[a].state, 'matched'); eq(w.pairsLeft, w.pairs - 1);
  run(w, C.popTime);
  eq(w.cards[a].state, 'gone'); eq(w.stats.matches, 1); eq(w.stats.chords, 0);
  ok(!['sunset', 'night', 'sunrise', 'glimpse'].some(t => ev.some(e => e.type === t)), 'no day/night events');
});

test('chord bonus: a match while an earlier note flies → +5 points, +chordTime s, match.chord, chord {x,y,n}, streak n, stats.chords', () => {
  eq(C.chordBonus, 5); eq(C.chordTime, 0.5);
  const w = world({ level: 3, difficulty: 'normal' }); toPlaying(w);
  const P = pairIdx(w);
  w.setTimeLeft(30);
  tapPair(w, P[0][0], P[0][1]); w.drainEvents();
  ok(w.notesInAir() > 0, 'first notes in the air');
  let tl = w.timeLeft;
  ok(w.tap(P[1][0])); ok(w.tap(P[1][1]));
  let ev = []; runUntil(w, x => { ev.push(...x.drainEvents()); return ev.some(e => e.type === 'match'); }, 1, ST);
  const el1 = C.flipTime;
  const m = ev.find(e => e.type === 'match'), ch = ev.find(e => e.type === 'chord');
  eq(m.chord, true); eq(m.score, 15); eq(w.score, 25);
  ok(ch && ch.n === 1 && isFinite(ch.x) && isFinite(ch.y), 'chord event n=1'); near(ch.x, m.x, 1e-9); near(ch.y, m.y, 1e-9);
  near(w.timeLeft - (tl - el1), D.normal.matchBonus + C.chordTime, 0.03, 'chordTime added on top of matchBonus');
  eq(w.stats.chords, 1);
  // a second chord in a row → n = 2
  tapPair(w, P[2][0], P[2][1]); ev = w.drainEvents();
  eq(ev.find(e => e.type === 'chord').n, 2); eq(w.stats.chords, 2); eq(w.chordStreak, 2);
  // wait until every note is in Tinka → the next match is a plain match and the chord streak resets
  waitNotes(w); w.drainEvents();
  tapPair(w, P[3][0], P[3][1]); ev = w.drainEvents();
  eq(ev.find(e => e.type === 'match').chord, false); ok(!ev.some(e => e.type === 'chord')); eq(w.chordStreak, 0);
  eq(w.score, 10 + 15 + 15 + 10);
});

test('chord: floaty zones make chords easier (notes stay up longer)', () => {
  const T = z => { const w = world({ level: z }); toPlaying(w); const [a, b] = pairIdx(w, 1)[0]; tapPair(w, a, b); runUntil(w, x => x.flyers.length > 0, 1, ST); return w.flyers[0].T; };
  const t = [0, 1, 2, 3].map(T);
  ok(t[3] > t[1] && t[1] > t[0] && t[0] > t[2], 'flight time moon > floaty > normal > heavy: ' + t.map(x => x.toFixed(2)).join('/'));
});

test('streak is stats-only; an uncostly miss loses nothing', () => {
  const w = world({ level: 1 }); toPlaying(w);
  for (const [a, b] of pairIdx(w, 3)) { tapPair(w, a, b); waitNotes(w); }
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

test('costly miss loses missTime (easy 0.5, normal 2, hard 3), breaks perfect, Nimbi oops; never below 0.5 s', () => {
  const want = { easy: 0.5, normal: 2, hard: 3 };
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
  runUntil(w, x => x.phase === 'playing', 10, ST);
  eq(w.timeLeft, w.timeLimit, 'full during deal + peek');
  run(w, 3); near(w.timeLeft, w.timeLimit - 3, 0.02);
  w.setTimeLeft(1e6); eq(w.timeLeft, w.timeLimit); w.setTimeLeft(-5); eq(w.timeLeft, 0); w.setTimeLeft(50); eq(w.timeLeft, 50);
  w.setTimeLeft(40, true); eq(w.timeLeft, 40, 'the old "instant" argument is harmless');
  clearLevel(w); const tl = w.timeLeft; run(w, 1);
  eq(w.phase, 'clear'); eq(w.timeLeft, tl, 'frozen in clear');
});

test('time-out → over + gameOver, hurry once, ticks 5…1; Nimbi hops HOME and sleeps, Tinka sleeps', () => {
  const w = world(); toPlaying(w);
  w.setTimeLeft(14);
  ok(w.tap(w.cards.length - 1), 'send Nimbi far away first');
  const ev = [];
  runUntil(w, x => { ev.push(...x.drainEvents()); return x.phase === 'over'; }, 30);
  ev.push(...w.drainEvents());
  eq(ev.filter(e => e.type === 'hurry').length, 1);
  eq(ev.filter(e => e.type === 'tick').map(e => e.s).join(), '5,4,3,2,1');
  const go = ev.find(e => e.type === 'gameOver'); ok(go); eq(go.score, w.score); eq(w.timeLeft, 0);
  run(w, 2.5);
  eq(w.lulu.state, 'sleep'); eq(w.mango.state, 'sleep'); eq(w.mango.hop, null);
  eq(w.mango.x, C.HOME.x); eq(w.mango.y, C.HOME.y);
});

test('clear bonus (5 × ceil(timeLeft)) + perfect bonus (+50); not perfect after a costly miss', () => {
  const w = world(); toPlaying(w);
  let ev = [];
  for (const [a, b] of pairIdx(w)) { tapPair(w, a, b); ev.push(...w.drainEvents()); if (w.phase === 'playing') { waitNotes(w); ev.push(...w.drainEvents()); } }
  const lc = ev.find(e => e.type === 'levelClear');
  ok(lc && lc.perfect === true); eq(lc.level, 0);
  eq(lc.bonus, NTT.DIFFICULTY.easy.clearPerSecond * Math.ceil(w.timeLeft) + 50); eq(w.score, 60 + lc.bonus);
  eq(w.stats.perfectLevels, 1); eq(w.stats.levelsCleared, 1); eq(w.stats.chords, 0);
  const w2 = world(); toPlaying(w2);
  costlyMiss(w2); run(w2, 1.2); ev = [];
  for (const [x, y] of pairIdx(w2)) { tapPair(w2, x, y); ev.push(...w2.drainEvents()); }
  const lc2 = ev.find(e => e.type === 'levelClear'); ok(lc2 && lc2.perfect === false);
});

test('level change through all 4 zones and the loop: board sizes, gravity, loop factor', () => {
  const w = world({ difficulty: 'normal' });
  const seen = [];
  for (let lv = 0; lv < 9; lv++) {
    toPlaying(w);
    seen.push([w.level, w.season, w.cols, w.rows, w.grav, w.gravLabel]);
    if (lv === 8) break;
    clearLevel(w); const ev = [];
    runUntil(w, x => { ev.push(...x.drainEvents()); return x.phase === 'deal'; }, 5);
    ev.push(...w.drainEvents());
    const up = ev.find(e => e.type === 'levelUp'); ok(up, 'levelUp'); eq(up.level, lv + 1);
    const gr = ev.find(e => e.type === 'gravity'); ok(gr && gr.g === Z[(lv + 1) % 4].grav, 'gravity event on level up');
  }
  eq(JSON.stringify(seen.slice(0, 5)), JSON.stringify([[0, 0, 4, 3, 1, 'normal'], [1, 1, 4, 4, 0.7, 'floaty'], [2, 2, 5, 4, 1.3, 'heavy'], [3, 3, 6, 4, 0.5, 'moon'], [4, 0, 4, 3, 1, 'normal']]));
  eq(seen[8][0], 8); eq(seen[8][4], 1);
  near(w.timeLimit, D.normal.time[0] * Math.pow(D.normal.loopMul, 2), 1e-6);
  near(w.loopFactor(40), D.normal.loopMin, 1e-9);
});

/* ================================ Flyers + Tinka ================================ */
test('flyers: exact ballistic arc (y\'\' = flyG·grav) into the BASKET at t = T in every zone, spin + wobble, apex below the HUD; appleLand; Tinka eats', () => {
  for (const lv of [0, 1, 2, 3]) {
    const w = world({ level: lv }); toPlaying(w);
    const g = C.flyG * Z[lv].grav;
    const pairs = pairIdx(w);
    for (const [a, b] of [pairs[0], pairs[pairs.length - 1]]) {
      tapPair(w, a, b); w.drainEvents();
      runUntil(w, x => x.flyers.length >= 1, 1, ST);
      const f = w.flyers[0], x0 = f.x0, y0 = f.y0;
      near(f.g, g, 1e-9, 'flyer gravity');
      near(x0, w.cards[a].cx, 1e-9); near(y0, w.cards[a].cy, 1e-9);
      let minY = Infinity, maxErr = 0, landed = null, steps = 0, maxDRot = 0, pr = f.rot, rot0 = f.rot, ys = [];
      while (w.flyers.indexOf(f) >= 0) {
        w.update(ST); steps++;
        if (w.flyers.indexOf(f) >= 0) {
          minY = Math.min(minY, f.y); ys.push(f.y);
          maxErr = Math.max(maxErr, Math.hypot(f.x - (x0 + f.vx0 * f.t), f.y - (y0 + f.vy0 * f.t + 0.5 * g * f.t * f.t)));
          maxDRot = Math.max(maxDRot, Math.abs(f.rot - pr)); pr = f.rot;
          ok(Math.abs(f.prevX + f.vx0 * ST - f.x) < 1e-6, 'prevX stored each step');
        } else landed = w.drainEvents().find(e => e.type === 'appleLand');
        ok(steps < 400, 'lands');
      }
      let maxD2 = 0; for (let j = 2; j < ys.length; j++) maxD2 = Math.max(maxD2, Math.abs((ys[j] - 2 * ys[j - 1] + ys[j - 2]) / (ST * ST) - g));
      ok(maxD2 < 1e-3 * g, 'y\'\' = flyG·grav ' + maxD2);
      ok(maxErr < 1e-6, 'follows the parabola');
      near(f.x, C.BASKET.x, 1e-9); near(f.y, C.BASKET.y, 1e-9); near(f.t, f.T, 1e-9);
      ok(f.T >= 0.4 && f.T <= 1.7, 'T ' + f.T);
      ok(minY < y0 - 5 && minY >= C.flyApexMinY - 1e-6, 'apex above start, below the HUD');
      ok(Math.abs(f.rot - rot0) > 0.6, 'it really spins ' + (f.rot - rot0));
      ok(Math.sign(f.spin) === Math.sign(C.BASKET.x - x0), 'tumbles the way it travels');
      ok(maxDRot < 0.06, 'smooth spin ' + maxDRot);
      ok(landed && landed.kind === w.cards[a].kind, 'appleLand');
      eq(w.lulu.state, 'eat');
      runUntil(w, x => x.flyers.length === 0 && x._pendingFly.length === 0, 3); run(w, C.luluEatTime + 0.05);
    }
    eq(w.lulu.eaten, 4);
  }
});

test('tinka: eat on appleLand, happy on clear, idle next level, sleep on over; squash kicked, bounded, settles', () => {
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

/* ================================ Nimbi ================================ */
function hopPoints(w) {
  const pts = [[C.HOME.x, C.HOME.y]];
  for (const k of w.cards) { pts.push([k.cx - C.hopSideFrac * k.w, k.y + k.h + C.hopSitDY]); pts.push([k.cx + C.hopSideFrac * k.w, k.y + k.h + C.hopSitDY]); }
  return pts;
}

test('nimbi: hopArc per zone — lands exactly at T, apex ≥ hopRiseMin above both ends, never in the HUD; T bounds per zone', () => {
  const stats = [];
  for (let z = 0; z < 4; z++) {
    const G = Z[z].grav, g = C.hopG * G, w = world({ level: z }), pts = hopPoints(w);
    let n = 0, tMin = 9, tMax = 0, hSum = 0;
    for (const [fx, fy] of pts) for (const [tx, ty] of pts) {
      if (fx === tx && fy === ty) continue;
      const a = NTT._hopArc(C, fx, fy, tx, ty, 0, G);
      near(a.g, g, 1e-9);
      near(fx + a.vx * a.T, tx, 1e-9); near(fy + a.vy0 * a.T + 0.5 * g * a.T * a.T, ty, 1e-6, 'lands on ty');
      ok(a.vy0 < 0, 'takes off upward'); ok(a.vy0 + g * a.T > 0, 'comes down onto the target');
      ok(a.apexY <= Math.min(fy, ty) - Math.min(C.hopRiseMin / Math.sqrt(G), Math.min(fy, ty) - C.hopApexMinY) + 1e-6, 'apex above both ends');
      ok(a.apexY >= C.hopApexMinY - 1e-6, 'apex below the HUD ' + a.apexY);
      tMin = Math.min(tMin, a.T); tMax = Math.max(tMax, a.T); hSum += Math.min(fy, ty) - a.apexY;
      n++;
    }
    ok(n > 200);
    const f = Math.pow(G, -C.hopTimeExp);
    ok(tMin >= C.hopMin * f - 1e-9, 'zone ' + z + ' T min ' + tMin);
    ok(tMax <= Math.min(C.hopTMax, C.hopMax * f) + 1e-9 && tMax <= 0.85 + 1e-9, 'zone ' + z + ' T max ' + tMax);
    stats.push({ tMin, tMax, h: hSum / n });
  }
  // same hop in every zone: floaty/moon slower + higher, heavy quicker + lower
  const one = Z.map(z => NTT._hopArc(C, 300, 300, 500, 300, 0, z.grav));
  ok(one[3].T > one[1].T && one[1].T > one[0].T && one[0].T > one[2].T, 'T moon > floaty > normal > heavy ' + one.map(a => a.T.toFixed(3)).join('/'));
  const rise = one.map(a => 300 - a.apexY);
  ok(rise[3] > rise[1] && rise[1] > rise[0] && rise[0] > rise[2], 'rise moon > floaty > normal > heavy ' + rise.map(r => r.toFixed(1)).join('/'));
  console.log('     hop T min/max per zone: ' + stats.map(s => s.tMin.toFixed(2) + '–' + s.tMax.toFixed(2)).join(' · '));
  const h = NTT._hopArc(C, 300, 300, 300, 300, C.happyH, 1);
  near(h.apexY, 300 - C.happyH, 1e-6, 'joy hop height');
});

test('nimbi: hops onto the tapped card in every zone, y\'\' = hopG·grav, lands exactly at t = T; cloud squash + tilt', () => {
  for (let z = 0; z < 4; z++) {
    const w = world({ level: z }); toPlaying(w); run(w, 1);
    const m = w.mango, g = C.hopG * Z[z].grav;
    eq(m.x, C.HOME.x); eq(m.y, C.HOME.y); eq(m.state, 'sit');
    const i = w.cards.findIndex(k => k.row === 1 && k.col === w.cols - 1), k = w.cards[i];
    ok(w.tap(i));
    const hopEv = w.drainEvents().find(e => e.type === 'hop');
    const h = m.hop;
    ok(h && hopEv, 'hop started'); near(h.g, g, 1e-9);
    near(h.tx, k.cx - k.w * C.hopSideFrac, 1e-9, 'left side: he comes from the left'); near(h.ty, k.y + k.h + C.hopSitDY, 1e-9);
    eq(hopEv.tx, h.tx); eq(hopEv.x, C.HOME.x); eq(m.dir, 1); eq(m.state, 'hop');
    let t = 0, maxErr = 0, minY = Infinity, ys = [], sawStretch = false, rotUp = 0, rotDown = 0, landEv = null;
    while (m.hop) {
      w.update(ST); t += ST;
      if (m.hop) {
        maxErr = Math.max(maxErr, Math.hypot(m.x - (h.fx + m.vx * h.t), m.y - (h.fy + h.vy0 * h.t + 0.5 * g * h.t * h.t)));
        ys.push(m.y); minY = Math.min(minY, m.y);
        if (m.squash < -0.03) sawStretch = true;
        if (m.vy < -200) rotUp = Math.min(rotUp, m.rot); if (m.vy > 200) rotDown = Math.max(rotDown, m.rot);
        ok(Math.abs(m.rot) <= C.hopRotMax + 1e-9);
        ok(m.y >= C.hopApexMinY - 1e-6, 'never in the HUD');
      }
      for (const e of w.drainEvents()) if (e.type === 'land') landEv = e;
      ok(t < 1.2, 'lands');
    }
    near(t, h.T, ST + 1e-9, 'flight time = T'); eq(m.x, h.tx); eq(m.y, h.ty);
    ok(maxErr < 1e-6, 'exact parabola ' + maxErr);
    let maxD2 = 0; for (let j = 2; j < ys.length; j++) maxD2 = Math.max(maxD2, Math.abs((ys[j] - 2 * ys[j - 1] + ys[j - 2]) / (ST * ST) - g));
    ok(maxD2 < 1e-3 * g, 'zone ' + z + ': y\'\' = hopG·grav ' + maxD2);
    ok(minY < Math.min(h.fy, h.ty) - C.hopRiseMin + 1, 'apex above both ends');
    ok(h.T <= 0.85 + 1e-9, 'T ' + h.T);
    ok(sawStretch, 'stretches on take-off'); ok(rotUp < -0.05 && rotDown > 0.05, 'nose up rising, down falling ' + rotUp + ' ' + rotDown);
    ok(landEv && landEv.v > 250, 'land event with speed ' + (landEv && landEv.v)); near(landEv.x, h.tx, 1e-9);
    let maxSq = 0; run(w, 0.3, ST, x => { maxSq = Math.max(maxSq, x.mango.squash); });
    ok(maxSq > 0.08 && maxSq <= C.squashMax + 1e-9, 'squashes on landing ' + maxSq);
    run(w, 1.5); ok(Math.abs(m.squash) < 0.01 && Math.abs(m.rot) < 0.01, 'settles');
    const j = w.cards.findIndex((c, q) => q !== i && c.state === 'down' && c.col === 0);
    ok(w.tap(j)); near(m.hop.tx, w.cards[j].cx + w.cards[j].w * C.hopSideFrac, 1e-9); eq(m.dir, -1);
  }
});

test('nimbi: a cloud is softer than the frog — lower squash frequency, more damping, more squash for the same landing', () => {
  ok(C.squashK < 320 && C.squashZeta > 0.3 && C.landGain > 0.0045 && C.squashMax > 0.25, 'cloud spring constants');
  function peak(K, Z0, gain, v) {            // landing impulse response of the squash spring (no clamp)
    let s = 0, sv = gain * v, mx = 0, cross = 0, prev = 0; const cd = 2 * Z0 * Math.sqrt(K);
    for (let i = 0; i < 240; i++) { sv += (-K * s - cd * sv) * ST; s += sv * ST; mx = Math.max(mx, s); if (prev > 0 && s <= 0) cross++; prev = s; }
    return { mx, cross };
  }
  const cloud = peak(C.squashK, C.squashZeta, C.landGain, 700), frog = peak(320, 0.3, 0.0045, 700);
  ok(cloud.mx > frog.mx * 1.2, 'more squash ' + cloud.mx.toFixed(3) + ' vs frog ' + frog.mx.toFixed(3));
  ok(cloud.mx < C.squashMax, 'a 700 px/s landing stays under the clamp');
  ok(Math.sqrt(C.squashK) < Math.sqrt(320), 'slower wobble');
});

test('nimbi: a new tap mid-hop starts a new arc from the current position and lands on the new card', () => {
  const w = world({ level: 3 }); toPlaying(w); run(w, 1);
  const m = w.mango;
  ok(w.tap(23));                                       // bottom-right
  run(w, 0.12, ST);
  ok(m.hop, 'still airborne');
  const x = m.x, y = m.y, side = x < w.cards[0].cx ? -1 : 1;
  ok(w.tap(0));                                        // top-left (second card of the pair)
  const h = m.hop;
  eq(h.fx, x); eq(h.fy, y);
  runUntil(w, () => !m.hop, 1.2, ST);
  near(m.x, w.cards[0].cx + side * w.cards[0].w * C.hopSideFrac, 1e-9); near(m.y, w.cards[0].y + w.cards[0].h + C.hopSitDY, 1e-9);
  eq(w.stats.hops, 2);
  // fast retargets in moon gravity (apex clamped at the HUD line) never climb into the HUD
  const w2 = world({ level: 3, seed: 5 }); toPlaying(w2); run(w2, 1);
  const top = w2.cards.filter(k => k.row === 0).map(k => w2.cards.indexOf(k));
  let minY = 1e9, n = 0;
  for (let r = 0; r < 40; r++) {
    const i = top[r % top.length];
    if (w2.cards[i].state === 'down' && w2._open.length < 2 && !w2._wrong) { if (w2.tap(i)) n++; }
    run(w2, 0.06 + (r % 3) * 0.05, ST, x => { minY = Math.min(minY, x.mango.y); });
    if (w2._open.length === 2 || w2._wrong) run(w2, 1.1, ST, x => { minY = Math.min(minY, x.mango.y); });
  }
  ok(n >= 10, 'taps ' + n); ok(minY >= C.hopApexMinY - 1e-6, 'never above the HUD line: ' + minY);
});

test('nimbi: happy joy-hop on a match (≈ happyH·grav^−0.2), home after homeIdle, happy hops through the clear', () => {
  for (const z of [0, 3]) {
    const w = world({ level: z }); toPlaying(w); run(w, 1);
    const m = w.mango;
    const [a, b] = pairIdx(w, 1)[0];
    ok(w.tap(a)); ok(w.tap(b));
    runUntil(w, () => m.state === 'happy' && m.hop, 1.5, ST);
    const hy = m.hop.fy; let minY = 1e9;
    runUntil(w, () => { minY = Math.min(minY, m.y); return !m.hop; }, 1, ST);
    near(hy - minY, C.happyH * Math.pow(Z[z].grav, 1 - 2 * C.hopTimeExp), 1.5, 'joy hop height');
    eq(m.state, 'happy');
    runUntil(w, () => m.state === 'sit', 1, ST);
    ok(Math.hypot(m.x - C.HOME.x, m.y - C.HOME.y) > 20, 'stays by the card for a while');
    run(w, C.homeIdle + 1.2);
    eq(m.x, C.HOME.x); eq(m.y, C.HOME.y); eq(m.state, 'sit');
    clearLevel(w); w.drainEvents();
    const ev = collect(w, 2, ST);
    ok(ev.filter(e => e.type === 'hop').length >= 2, 'celebration hops'); eq(m.state, 'happy');
  }
});

/* ================================ Engine details ================================ */
test('fixed step: alpha in [0,1), prev* stored, update(0) harmless, big dt capped; getState contract (no day/night)', () => {
  const w = world();
  w.update(0.0123); ok(w.alpha >= 0 && w.alpha < 1);
  near(w.alpha, (0.0123 % C.step) / C.step, 1e-6);
  w.update(0); w.update(NaN); w.update(-1);
  const t0 = w.t; w.update(100); ok(w.t - t0 <= C.maxSteps * C.step + 1e-9, 'big dt capped');
  const s = w.getState();
  ['t', 'phase', 'level', 'season', 'loop', 'zone', 'grav', 'gravLabel', 'timeLeft', 'timeLimit', 'score', 'streak', 'apples', 'flyers', 'pairs', 'pairsLeft', 'cols', 'rows', 'cursor', 'cursorOn', 'alpha', 'mango', 'lulu', 'cards', 'stats']
    .forEach(f => ok(f in s, 'state.' + f));
  eq(typeof s.flyers, 'number', 'flyers = count');
  ['sun01', 'dark', 'tod', 'fireflies', 'sunTarget'].forEach(f => ok(!(f in s) && !(f in w), 'removed: ' + f));
  ['moonBonus', 'nightMax', 'fireflyMax', 'glimpseIn', 'sunResp', 'dealSlide'].forEach(f => ok(!(f in C), 'CONFIG removed: ' + f));
  ['easy', 'normal', 'hard'].forEach(d => ok(!('fireflyEvery' in D[d]) && !('glimpseHold' in D[d]), 'DIFFICULTY removed firefly fields'));
  ['x', 'y', 'prevX', 'prevY', 'vx', 'vy', 'rot', 'prevRot', 'squash', 'prevSquash', 'dir', 'state', 'stateT', 'hop'].forEach(f => ok(f in s.mango, 'mango.' + f));
  ['state', 'stateT', 'eaten', 'squash', 'prevSquash'].forEach(f => ok(f in s.lulu, 'lulu.' + f));
  eq(JSON.stringify(Object.keys(s.stats).sort()), JSON.stringify(['bestStreak', 'brokenMisses', 'chords', 'flips', 'hops', 'levelsCleared', 'matches', 'misses', 'perfectLevels', 'timeBonus', 'timeLost'].sort()));
  ['id', 'kind', 'x', 'y', 'w', 'h', 'cx', 'cy', 'state', 'flip', 'seen', 'glimpse', 'lift', 'wiggleX', 'wiggleRot', 'pop', 'dealX', 'dealY', 'prevDealY', 'dealRot'].forEach(f => ok(f in s.cards[0], 'card.' + f));
  ['LULU', 'BASKET', 'HOME', 'BOARD'].forEach(f => ok(C[f], 'CONFIG.' + f));
  eq(C.BASKET.x, 92); eq(C.BASKET.y, 372);
  const w2 = world({ level: 3 }); toPlaying(w2); ok(w2.tap(23));
  for (let i = 0; i < 10; i++) { const x = w2.mango.x, y = w2.mango.y, r = w2.mango.rot; w2.update(ST); eq(w2.mango.prevX, x); eq(w2.mango.prevY, y); eq(w2.mango.prevRot, r); }
});

test('easy shelf peek ≈ 2.5 s; peek grows with board size', () => {
  const w = world();
  near(w.peekT, 2.5, 1e-9); ok(world({ level: 3 }).peekT > w.peekT);
  let a = null, b = null, t = 0;
  while (b === null) { w.update(ST); t += ST; w.drainEvents().forEach(e => { if (e.type === 'peekStart') a = t; if (e.type === 'peekEnd') b = t; }); }
  near(b - a, 2.5 + C.flipTime, 0.02);
});

/* ================================ Weather ================================ */
const SPRITES = new Set(['mote', 'block', 'feather', 'fluff', 'star', 'note', 'sparkle', 'spark', 'confetti']);
test('weather: valid fields, count ≤ 260 over 10 simulated minutes in every zone (all bursts + puffs), ambience never empties', () => {
  const layers = new Set(['outside', 'room', 'front']);
  const want = [['mote'], ['block', 'mote'], ['feather', 'fluff'], ['star']];
  for (let s = 0; s < 4; s++) {
    const wx = new NTT.Weather({ width: 960, height: 540, seed: 3 + s });
    wx.setLevel(s, { instant: true }); wx.setGravity(Z[s].grav);
    let max = 0, min = 1e9; const kinds = new Set();
    const dt = 1 / 30;
    for (let i = 0; i < 600 * 30; i++) {
      if (i % 90 === 0) wx.burst('sparkle', 500, 250, 12);
      if (i % 90 === 45) wx.burst('spark', 400, 200, 14);
      if (i % 900 === 0) wx.burst('confetti', 480, 300, 90);
      if (i % 120 === 30) wx.burst('dust', 300, 478);
      if (i % 120 === 90) wx.burst('notes', 92, 372);
      if (i % 60 === 10) wx.puff(400, 300);
      if (i % 1800 === 5) for (let c = 0; c < 24; c++) wx.puff(200 + c * 25, 300);   // a whole deal landing at once
      wx.update(dt);
      max = Math.max(max, wx.particles.length);
      if (i > 300) min = Math.min(min, wx.particles.filter(p => p.ambient).length);
      if (i % 150 === 0) for (const p of wx.particles) {
        ok(SPRITES.has(p.sprite), 'sprite ' + p.sprite); ok(layers.has(p.layer), 'layer ' + p.layer);
        ok(isFinite(p.x) && isFinite(p.y) && p.size > 0 && isFinite(p.rot) && p.alpha >= 0 && p.alpha <= 1, 'fields ' + JSON.stringify(p));
        ok(Math.abs(p.flipX) >= 0.2 - 1e-9 && Math.abs(p.flipX) <= 1 + 1e-9, 'flipX ' + p.flipX);
        if (p.sprite === 'confetti') ok(typeof p.color === 'string');
      }
      for (const p of wx.particles) kinds.add(p.sprite);
    }
    ok(max <= 260, 'cap ' + max);
    ok(min >= [25, 5, 15, 25][s], 'zone ' + s + ' ambience never empties ' + min);
    want[s].concat(['confetti', 'sparkle', 'spark', 'note', 'fluff', 'mote']).forEach(k => ok(kinds.has(k), 'zone ' + s + ' has ' + k));
  }
});

test('weather: blocks tumble (spin), bounce once on y≈478 with restitution, then lie flat and fade; gravity-scaled', () => {
  function watch(G) {
    const wx = new NTT.Weather({ seed: 21 }); wx.setLevel(1, { instant: true }); wx.setGravity(G);
    let b = null, t = 0;
    while (!b) { wx.update(1 / 120); t += 1 / 120; b = wx.particles.find(p => p.sprite === 'block' && p.layer === 'room'); ok(t < 15, 'a block came'); }
    const y0 = b.y; let hits = [], vPrev = b.vy, peak = null, spun = 0, r0 = b.rot, fallT = 0, rest = null;
    while (wx.particles.indexOf(b) >= 0) {
      const vy = b.vy, y = b.y; wx.update(1 / 120);
      if (b.hits === 0) fallT += 1 / 120;
      if (vy > 0 && b.vy < 0) hits.push({ vIn: vy, vOut: -b.vy, y: b.y });
      if (hits.length === 1 && b.hits === 1 && b.vy >= 0 && peak === null && vy < 0) peak = y;
      if (b.hits === 0) spun = Math.abs(b.rot - r0);
      if (b.hits >= 2 && rest === null) rest = { y: b.y };
      ok(b.y <= 478 - b.size / 2 + 1e-9, 'never through the floor');
      vPrev = vy;
    }
    return { hits, peak, spun, fallT, rest, y0, size: b.size };
  }
  const a = watch(0.7), h = watch(1.3);
  eq(a.hits.length, 1, 'one bounce');
  near(a.hits[0].vOut / a.hits[0].vIn, 0.35, 0.03, 'restitution');
  near(a.hits[0].y, 478 - a.size / 2, 1e-9, 'bounces on the floor line');
  ok(a.peak !== null && a.peak < 478 - a.size / 2 - 3, 'a visible hop');
  ok(a.spun > 1, 'tumbles ' + a.spun); ok(a.rest, 'comes to rest');
  ok(a.fallT > h.fallT * 1.15, 'lower gravity → slower fall ' + a.fallT.toFixed(2) + ' vs ' + h.fallT.toFixed(2));
});

test('weather: feathers swing like a pendulum (rot = −φ, swoop), ω = √(g·G/L); lower gravity = slower fall', () => {
  const wx = new NTT.Weather({ seed: 4 }); wx.setLevel(2, { instant: true }); wx.setGravity(1.3);
  const f = wx.particles.find(p => p.sprite === 'feather' && p.y < 150);
  let signs = new Set(), maxErr = 0, py = f.py, th0 = f.th;
  for (let i = 0; i < 240; i++) {
    wx.update(1 / 60);
    if (wx.particles.indexOf(f) < 0 || f.py < py) break;
    py = f.py;
    const phi = Math.asin(Math.max(-1, Math.min(1, (f.x - f.px) / f.L)));
    maxErr = Math.max(maxErr, Math.abs(f.rot - (-phi)));
    near(f.y - f.py, f.L * Math.cos(phi), 1e-6, 'bob on the arc (swoops up at the ends)');
    if (Math.abs(phi) > 0.2) signs.add(Math.sign(phi));
  }
  ok(maxErr < 1e-6, 'rot = −φ ' + maxErr); eq(signs.size, 2, 'swings both ways');
  const w2 = new NTT.Weather({ seed: 4 }); w2.setLevel(2, { instant: true }); w2.setGravity(1.3);
  const g = w2.particles.find(p => p.sprite === 'feather'); const t0 = g.th; w2.update(0.05);
  near((g.th - t0) / 0.05, Math.sqrt(140 * 1.3 / g.L), 1e-9, 'ω = √(g·G/L)');
  const speed = G => { const x = new NTT.Weather({ seed: 9 }); x.setLevel(2, { instant: true }); x.setGravity(G); for (let i = 0; i < 300; i++) x.update(1 / 60); const fs = x.particles.filter(p => p.sprite === 'feather'); return fs.reduce((s, p) => s + p.vy, 0) / fs.length; };
  ok(speed(0.5) < speed(1.3) * 0.75, 'moon feathers fall slower');
});

test('weather: shelf motes drift almost weightless and twinkle; treasure stars twinkle in place and tiny stars drift down slowly', () => {
  const wx = new NTT.Weather({ seed: 12 }); wx.setLevel(0, { instant: true });
  const m = wx.particles.find(p => p.sprite === 'mote' && p.layer === 'outside'), y0 = m.y; let amin = 1, amax = 0;
  for (let i = 0; i < 600; i++) { wx.update(1 / 60); if (wx.particles.indexOf(m) < 0) break; amin = Math.min(amin, m.alpha); amax = Math.max(amax, m.alpha); }
  ok(Math.abs(m.y - y0) < 120, 'slow drift ' + (m.y - y0)); ok(amax - amin > 0.15, 'twinkles');
  const tx = new NTT.Weather({ seed: 13 }); tx.setLevel('treasure', { instant: true }); tx.setGravity(0.5);
  const st = tx.particles.find(p => p.kind === 'twinkle'), sx = st.x, sy = st.y; let lo = 1, hi = 0;
  const dr = tx.particles.find(p => p.kind === 'drift' && p.layer === 'room' && p.y < 300), dy0 = dr.y;
  for (let i = 0; i < 300; i++) { tx.update(1 / 60); lo = Math.min(lo, st.alpha); hi = Math.max(hi, st.alpha); }
  eq(st.x, sx); eq(st.y, sy); ok(st.layer === 'outside'); ok(hi - lo > 0.3, 'twinkle ' + lo + '…' + hi);
  const v = (dr.y - dy0) / 5; ok(v > 2 && v < 10, 'moon drift ' + v.toFixed(1) + ' px/s');
});

test('weather: zone change fades old out / new in; deterministic; puff spreads, grows, fades; notes rise; dust settles', () => {
  const a = new NTT.Weather({ seed: 8 }), b = new NTT.Weather({ seed: 8 });
  for (const wx of [a, b]) { wx.setLevel(0, { instant: true }); for (let i = 0; i < 60; i++) wx.update(1 / 60); wx.setLevel(3); }
  ok(a.particles.some(p => p.sprite === 'mote'), 'old zone still there right after the change');
  for (const wx of [a, b]) for (let i = 0; i < 60 * 6; i++) wx.update(1 / 60);
  ok(!a.particles.some(p => p.sprite === 'mote'), 'shelf motes gone');
  ok(a.particles.filter(p => p.sprite === 'star').length >= 30, 'stars in');
  eq(JSON.stringify(a.particles.map(p => [p.x, p.y, p.alpha])), JSON.stringify(b.particles.map(p => [p.x, p.y, p.alpha])));
  const wx = new NTT.Weather({ seed: 6 }); wx.setLevel(3, { instant: true });
  const n0 = wx.particles.length; wx.puff(300, 250);
  const ps = wx.particles.slice(n0); eq(ps.length, 3); ok(ps.every(p => p.sprite === 'fluff' && p.layer === 'front'));
  const x0 = ps.map(p => p.x), s0 = ps.map(p => p.size);
  for (let i = 0; i < 18; i++) wx.update(1 / 60);
  ok(ps.some(p => p.x < 290) && ps.some(p => p.x > 310), 'spreads both ways');
  ps.forEach((p, i) => { ok(p.size > s0[i] * 1.1, 'grows'); ok(Math.abs(p.x - x0[i]) < 40, 'short'); });
  for (let i = 0; i < 60; i++) wx.update(1 / 60);
  ok(ps.every(p => wx.particles.indexOf(p) < 0), 'puff gone');
  wx.burst('notes', 92, 372, 5); const ns = wx.particles.filter(p => p.sprite === 'note'); eq(ns.length, 5);
  for (let i = 0; i < 60; i++) wx.update(1 / 60);
  ns.forEach(p => { if (wx.particles.indexOf(p) >= 0) ok(p.y < 360, 'notes rise ' + p.y); });
  wx.burst('dust', 400, 470, 8); const ds = wx.particles.filter(p => p.fx === 'dust'); eq(ds.length, 8);
  for (let i = 0; i < 30; i++) wx.update(1 / 60);
  ds.forEach(p => ok(Math.abs(p.y - 470) < 20, 'dust stays low'));
});

test('weather: bursts fall faster in heavy gravity (spark, confetti)', () => {
  const drop = G => { const wx = new NTT.Weather({ seed: 1 }); wx.setLevel(0, { instant: true }); wx.setGravity(G); const n0 = wx.particles.length; wx.burst('spark', 400, 200, 14); const ps = wx.particles.slice(n0); for (let i = 0; i < 30; i++) wx.update(1 / 60); return ps.reduce((s, p) => s + p.y, 0) / ps.length; };
  ok(drop(1.3) > drop(0.5) + 10, 'heavy sparks drop more');
  const conf = G => { const wx = new NTT.Weather({ seed: 1 }); wx.setLevel(0, { instant: true }); wx.setGravity(G); const n0 = wx.particles.length; wx.burst('confetti', 480, 300, 40); const ps = wx.particles.slice(n0); for (let i = 0; i < 120; i++) wx.update(1 / 60); return ps.reduce((s, p) => s + p.vy, 0) / ps.length; };
  ok(conf(1.3) > conf(0.5), 'heavy confetti flutters down faster');
});

/* ================================ Bot ================================ */
function botGame(o) {
  const w = world({ seed: o.seed, difficulty: o.diff }), bot = new NTT.Bot(w, { skill: o.skill, seed: o.seed * 7 + 1 });
  const dt = 1 / 30;
  for (let i = 0; i < o.secs / dt; i++) {
    bot.step(dt); w.update(dt);
    if (w.phase === 'over' || w.stats.levelsCleared >= o.levels) break;
  }
  return w;
}

test('bot (skill 0.8) clears level 1 on every difficulty; it learns only from face-up cards', () => {
  for (const diff of ['easy', 'normal', 'hard']) for (let seed = 1; seed <= 5; seed++) {
    const w = botGame({ seed, diff, skill: 0.8, secs: 120, levels: 1 });
    eq(w.stats.levelsCleared, 1, diff + ' seed ' + seed);
  }
  ok(!/glimpse/.test(fs.readFileSync(path.join(JS, 'bot.js'), 'utf8')), 'no glimpse logic left in bot.js');
});

test('young player (skill 0.3, ~2 s per tap) comfortably clears Easy Top Shelf; skill 1 clears the Normal chest', () => {
  let cleared = 0; const t = [];
  for (let seed = 1; seed <= 20; seed++) {
    const w = world({ seed, difficulty: 'easy' }), bot = new NTT.Bot(w, { skill: 0.3, seed });
    bot.delay = function () { return 2.0 * this.rng.range(0.75, 1.25); };
    let start = null;
    for (let i = 0; i < 300 * 30 && w.phase !== 'over' && w.stats.levelsCleared < 1; i++) { bot.step(1 / 30); w.update(1 / 30); if (w.phase === 'playing' && start === null) start = w.t; }
    if (w.stats.levelsCleared >= 1) { cleared++; t.push((w.t - start) / w.timeLimit); }
  }
  console.log('     2 s/tap kid, easy shelf: ' + cleared + '/20 cleared, using ' + Math.round(100 * Math.max(...t)) + ' % of the clock at most');
  eq(cleared, 20); ok(Math.max(...t) < 0.8, 'comfortable');
  for (let seed = 1; seed <= 4; seed++) eq(botGame({ seed, diff: 'normal', skill: 1, secs: 600, levels: 4 }).stats.levelsCleared, 4, 'seed ' + seed);
});

test('performance: 10 simulated minutes (world + bot + weather, all zones) in ~2 s; particles bounded', () => {
  const w = world({ difficulty: 'normal' }), bot = new NTT.Bot(w, { skill: 0.8, seed: 3 });
  const wx = new NTT.Weather({ seed: 1 });
  const t0 = Date.now(); let maxP = 0, zones = new Set(), chords = 0;
  for (let i = 0; i < 600 * 60; i++) {
    bot.step(DT); w.update(DT); wx.update(DT);
    for (const e of w.drainEvents()) {
      if (e.type === 'match') wx.burst('sparkle', e.x, e.y, 10);
      if (e.type === 'chord') { chords++; wx.burst('notes', e.x, e.y, 5); }
      if (e.type === 'levelClear') wx.burst('confetti', 480, 300, 80);
      if (e.type === 'appleLand') wx.burst('notes', C.BASKET.x, C.BASKET.y, 3);
      if (e.type === 'land') wx.burst('dust', e.x, e.y + 30, 4);
      if (e.type === 'cardLand') wx.puff(e.x, e.y);
      if (e.type === 'deal') wx.setLevel(e.season);
      if (e.type === 'gravity') { wx.setGravity(e.g); zones.add(e.zone); }
    }
    maxP = Math.max(maxP, wx.particles.length);
    ok(isFinite(w.mango.x) && isFinite(w.mango.y));
    if (w.phase === 'over') w.reset(w.seed + 1);
  }
  const ms = Date.now() - t0;
  console.log('     10 min simulated in ' + ms + ' ms (levels cleared: ' + w.stats.levelsCleared + ', zones ' + zones.size + ', chords ' + chords + ', max particles ' + maxP + ')');
  eq(zones.size, 4, 'all zones visited'); ok(maxP <= 260);
  ok(ms < 4000, 'too slow: ' + ms + ' ms');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
