#!/usr/bin/env node
// Zuzu's Treehouse Beat — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/bee-jungle-beat:   node tests/unit/run.js
'use strict';
const assert = require('assert');
const { load } = require('./load');

const JB = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const J = v => JSON.parse(JSON.stringify(v));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);
const DIFFS = ['easy', 'normal', 'hard'];
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const G = JB.GEOM;

// ---------- helpers ----------
function mk(diff, seed, extra) {
  return new JB.World({ seed: seed || 1, config: Object.assign({}, JB.DIFFICULTY[diff || 'normal'], extra || {}) });
}
function run(w, seconds, each) {
  const n = Math.round(seconds / H);
  for (let i = 0; i < n; i++) { if (each && each(i) === false) return i; w.update(H); }
  return n;
}
function untilPlaying(w) { let k = 0; while (w.state === 'ready' && k++ < 10000) w.update(H); assert.strictEqual(w.state, 'playing'); }
// a playing world whose chart is replaced by the given notes (time in s)
function custom(diff, list, extra) {
  const w = mk(diff, 5, Object.assign({ readyBeats: 0 }, extra));
  w.songTime = 0; w.state = 'playing'; w._nextBeat = 0;
  let id = 1000;
  w.notes = list.map(n => w._launch(Object.assign({ id: id++, lane: 0, kind: 'coin', pitch: 0, chord: false, state: 'live', judge: null, err: 0, tDone: 0, beat: n.time / w.beatLen }, n)));
  w._first = 0; w._nextToss = 0; w._songEnd = 1e9; w.songLen = 1e9;
  w.drainEvents();
  return w;
}
function tapAt(w, lane, t) { return w.tap(lane, t - (w.songTime + w._acc)); }
function playGame(diff, seed, skill, maxS, stopLevels, withWeather) {
  const w = mk(diff, seed);
  const bot = new JB.Bot(w, { skill, seed: seed * 3 + 1 });
  const wx = withWeather ? new JB.Weather({ width: 960, height: 540, seed }) : null;
  let t = 0, ev = [], dt = 1 / 60;
  maxS = maxS || 600;
  while (w.state !== 'dead' && t < maxS && !(stopLevels !== undefined && w.levelsCleared >= stopLevels)) {
    bot.step(dt); w.update(dt);
    const e = w.drainEvents(); for (const x of e) ev.push(x);
    if (wx) {
      for (const x of e) { if (x.type === 'level') wx.setLevel(x.tod); if (x.type === 'hit') wx.burst('sparkle', 200, 300, 6); if (x.type === 'miss') wx.burst('star', 300, 400, 4); }
      wx.update(dt, { beat: w.beat, grav: w.grav, kitX: 500, kitY: 300 });
      const rt = w.songTime + w._acc; for (const n of w.notes) if (n.tLaunch <= rt + 0.1 && n.time + 1.3 > rt) w.notePos(n, rt);   // renderer load
    }
    t += dt;
  }
  return { w, t, bot, ev };
}
function charts(diff, seed, levels) {
  const w = mk(diff, seed), out = [];
  for (const L of levels) { w.startLevel(L); out.push({ L, notes: J(w.notes), songLen: w.songLen, bars: w.bars, beatLen: w.beatLen, cfg: w.cfg, w }); }
  return out;
}
const onGrid = (t, bl) => Math.abs(t / bl * 2 - Math.round(t / bl * 2)) < 1e-6;

// ---------- RNG / tables ----------
test('rng: deterministic, in range, API', () => {
  const a = new JB.RNG(42), b = new JB.RNG(42), c = new JB.RNG('x');
  for (let i = 0; i < 300; i++) { const x = a.next(); assert.strictEqual(x, b.next()); assert.ok(x >= 0 && x < 1); }
  for (const f of ['next', 'range', 'int', 'pick', 'chance', 'gauss', 'fork']) assert.strictEqual(typeof c[f], 'function', f);
  for (let i = 0; i < 300; i++) { const k = c.int(4); assert.ok(k >= 0 && k < 4 && k === (k | 0)); const m = c.int(2, 5); assert.ok(m >= 2 && m <= 5); }
  let s = 0, s2 = 0; for (let i = 0; i < 4000; i++) { const g = c.gauss(); s += g; s2 += g * g; }
  near(s / 4000, 0, 0.08, 'gauss mean'); near(Math.sqrt(s2 / 4000), 1, 0.08, 'gauss sd');
});

test('tables: CONFIG (no helper keys), DIFFICULTY, GEOM, LEVELS (§5.1)', () => {
  const C = JB.CONFIG;
  assert.ok(C.step <= 1 / 120 + 1e-12);
  assert.strictEqual(JB.DIFFICULTY.easy.oneButton, true);
  for (const k of Object.keys(C)) assert.ok(!/helper|pip|gold|approach/i.test(k), 'old fork key ' + k);
  for (const d of DIFFS) for (const k of Object.keys(JB.DIFFICULTY[d])) assert.ok(k in C, d + ' overrides unknown key ' + k);
  const n = mk('normal'), e = mk('easy'), h = mk('hard');
  assert.strictEqual([n.cfg.perfectWin, n.cfg.goodWin, n.cfg.earlyWin].join(), '0.075,0.17,0.34');
  assert.strictEqual([e.cfg.perfectWin, e.cfg.goodWin, e.cfg.earlyWin].join(), '0.1,0.22,0.34');
  assert.strictEqual([h.cfg.perfectWin, h.cfg.goodWin, h.cfg.earlyWin].join(), '0.055,0.09,0.28');
  assert.deepStrictEqual([n.cfg.missCost, e.cfg.missCost, h.cfg.missCost, n.cfg.firstLevelCostMul, n.cfg.emptyCost], [0.07, 0.035, 0.13, 0.57, 0.02]);
  assert.strictEqual(n.cfg.wrongLaneMiss, true); assert.strictEqual(e.cfg.wrongLaneMiss, false);
  assert.deepStrictEqual([n.cfg.chordsFrom, h.cfg.chordsFrom, e.cfg.chordsFrom >= 99], [4, 1, true]);
  assert.deepStrictEqual(J(G), { launch: { x: 0.13, y: 0.40 }, pads: [{ x: 0.42, y: 0.84 }, { x: 0.63, y: 0.84 }, { x: 0.84, y: 0.84 }], padHalfW: 0.075, deckY: 0.97, top: 0.02, zuzuY: 0.62 });
  assert.deepStrictEqual(J(JB.LEVELS.map(L => [L.key, L.name, L.floor, L.bpm, L.gravKind, L.flightBeats])),
    [['roots', 'Root Hollow', 1, 84, 'normal', 2], ['vines', 'Vine Lounge', 2, 92, 'floaty', 3], ['rain', 'Rain Deck', 3, 100, 'heavy', 2], ['moon', 'Moon Lookout', 4, 104, 'floaty', 4]]);
  for (const L of JB.LEVELS) assert.ok(L.grav > 0.5 && L.grav < 3, L.key + ' grav ' + L.grav);
  // the world exposes the §5.1 fields
  for (const f of ['grav', 'gravKind', 'flight', 'flightBeats', 'bpm', 'beatLen', 'songTime', 'beat', 'songLen', 'progress', 'groove', 'combo', 'maxCombo', 'mult', 'score', 'zuzu', 'bongo', 'stats', 'notes']) assert.ok(n[f] !== undefined, 'w.' + f);
  assert.deepStrictEqual(J(Object.keys(n.stats).sort()), ['chords', 'early', 'good', 'miss', 'perfect', 'sun', 'taps']);
  assert.strictEqual(n.kit, n.zuzu, 'kit alias for the fork main.js');
  assert.strictEqual(typeof n.notePos, 'function');
  assert.ok(!('helper' in n), 'Pip removed');
});

// ---------- physics (the twist) ----------
test('physics: gravity per floor visibly differs; flight ≥ 0.75 s and apex in [top, 0.30] on every floor and lap 0–3', () => {
  for (let lap = 0; lap <= 3; lap++) {
    const P = [0, 1, 2, 3].map(i => JB.World.physics(i, lap, mk('normal').cfg));
    for (const p of P) {
      assert.ok(p.flight >= 0.75 - 1e-9, 'lap ' + lap + ' flight ' + p.flight);
      assert.ok(Number.isInteger(p.flightBeats));
      near(p.flight, p.flightBeats * p.beatLen, 1e-12);
      assert.ok(p.apexY >= G.top && p.apexY <= 0.30);
    }
    // ordering: moon (very floaty) < vines (floaty) < roots (normal) < rain (heavy)
    // (lap 0: rain ≥ 10 % heavier than roots; later laps the tempo bump is relatively bigger on the slower floors)
    assert.ok(P[3].grav < P[1].grav * 0.92 && P[1].grav < P[0].grav * 0.92 && P[0].grav * (lap ? 1.02 : 1.1) < P[2].grav, 'lap ' + lap + ' ' + P.map(p => p.grav.toFixed(2)));
    // speed: the heavy floor is the quickest flight, the moon the slowest; floaty apexes are much higher
    assert.ok(P[2].flight < P[0].flight && P[0].flight < P[1].flight && P[1].flight < P[3].flight, 'flight order lap ' + lap);
    assert.ok(P[1].apexY < P[0].apexY - 0.1 && P[3].apexY < P[0].apexY - 0.1 && P[2].apexY > P[0].apexY + 0.05, 'apex order');
    if (lap > 0) assert.ok(P[0].bpm > JB.LEVELS[0].bpm, 'later laps are faster');
  }
  assert.strictEqual(JB.World.physics(0, 9).bpm, 84 + 24, 'lap speed-up capped at +24 BPM');
  // flightBeats grows when a lap would make the flight too short
  const fast = JB.World.physics(2, 20, Object.assign({}, JB.CONFIG, { lapBpmMax: 200 }));
  assert.ok(fast.flightBeats > 2 && fast.flight >= 0.75 && fast.apexY === JB.LEVELS[2].apexY, JSON.stringify(fast));
  // the world uses it
  const w = mk('normal'); w.startLevel(6);
  const p = JB.World.physics(2, 1, w.cfg);
  assert.deepStrictEqual([w.grav, w.flight, w.flightBeats, w.gravKind, w.bpm], [p.grav, p.flight, p.flightBeats, 'heavy', 108]);
});

test('physics: every coin is a true parabola from Bongo\'s hand at tLaunch to the pad centre exactly at time (all floors, laps 0–3)', () => {
  let checked = 0;
  for (const d of ['normal', 'hard']) for (let seed = 1; seed <= 2; seed++) for (let L = 0; L < 16; L++) {
    const w = mk(d, seed); w.startLevel(L);
    const T = w.flight, bl = w.beatLen;
    assert.ok(T >= 0.75 - 1e-9, 'L' + L + ' flight ' + T);
    for (const n of w.notes) {
      near(n.time - n.tLaunch, T, 1e-9);
      assert.ok(onGrid(n.time, bl) && onGrid(n.tLaunch, bl), 'toss and landing on the beat grid');
      const a = w.notePos(n, n.tLaunch), b = w.notePos(n, n.time), pad = G.pads[n.lane];
      near(a.x, G.launch.x, 1e-9); near(a.y, G.launch.y, 1e-9); assert.ok(a.vis);
      near(b.x, pad.x, 1e-9, 'lands on pad x'); near(b.y, pad.y, 1e-9, 'lands on pad y');
      assert.strictEqual(w.notePos(n, n.tLaunch - 0.01).vis, false, 'not visible before the toss');
      // physics: constant vx, constant downward acceleration = grav
      near(n.vx, (pad.x - G.launch.x) / T, 1e-9); near(n.g, w.grav, 1e-12);
      const t1 = n.tLaunch + T * 0.3, dd = 1e-3;
      const y0 = w.notePos(n, t1 - dd).y, y1 = w.notePos(n, t1).y, y2 = w.notePos(n, t1 + dd).y;
      near((y2 - 2 * y1 + y0) / (dd * dd), w.grav, 1e-3, 'y\'\' = grav');
      // apex and clearance of the drums it flies over
      const apexT = -n.vy / n.g, apex = n.y0 + n.vy * apexT + 0.5 * n.g * apexT * apexT;
      assert.ok(apexT > 0 && apexT < T, 'rises first');
      assert.ok(apex >= G.top - 1e-9 && apex <= 0.30 + 1e-9, 'L' + L + ' apex ' + apex);
      near(apex, w.apexY, 1e-9, 'apex the same for every drum');
      for (let k = 0; k < n.lane; k++) for (const ex of [G.pads[k].x - G.padHalfW, G.pads[k].x + G.padHalfW]) {
        const tx = n.tLaunch + (ex - n.x0) / n.vx; assert.ok(w.notePos(n, tx).y < G.pads[k].y - 0.08, 'clears drum ' + k);
      }
      // spin ∝ horizontal travel (rate ∝ vx)
      const m = w.notePos(n, n.tLaunch + T / 2); near(m.rot, w.cfg.spinK * (m.x - G.launch.x), 1e-9);
      checked++;
    }
  }
  assert.ok(checked > 3000, 'checked ' + checked);
});

test('physics: the floors look different (time to apex, apex height) and coins spin slowly', () => {
  const w = mk('normal'), rows = [];
  for (let L = 0; L < 4; L++) { w.startLevel(L); const n = w.notes.find(x => x.lane === 1) || w.notes[0]; rows.push({ apex: w.apexY, tApex: -n.vy / n.g, T: w.flight, spin: w.cfg.spinK * (G.pads[2].x - G.launch.x) / (2 * Math.PI) }); }
  assert.ok(rows[2].tApex < rows[0].tApex && rows[0].tApex < rows[1].tApex && rows[1].tApex < rows[3].tApex, J(rows));
  assert.ok(rows[3].T / rows[2].T > 1.8, 'moon flight ≥ 1.8× rain flight');
  assert.ok(rows[0].spin < 1.5 && rows[0].spin > 0.5, 'about one turn to the far drum');
});

test('toss events: one per coin at tLaunch (on the beat grid), first during the count-in, Bongo toss frame 0.25 s', () => {
  for (const L of [0, 1, 2, 3, 7]) {
    const w = mk('hard', 4); w.startLevel(L); w.drainEvents();
    assert.ok(w.readyBeats >= w.flightBeats + 1 && w.readyBeats >= 4, 'count-in covers the first flight');
    const tossed = {}; let first = null, bongoToss = 0, frames = 0;
    for (let i = 0; i < 120 * 20; i++) {
      w.update(H);
      for (const e of w.drainEvents()) if (e.type === 'toss') {
        assert.ok(!tossed[e.id], 'once'); const n = w._noteById(e.id);
        assert.strictEqual(e.lane, n.lane); assert.strictEqual(e.kind, n.kind);
        assert.ok(w.songTime >= n.tLaunch - 1e-9 && w.songTime < n.tLaunch + H + 1e-9, 'emitted in the step of tLaunch');
        tossed[e.id] = w.songTime; if (first === null) first = w.state;
        assert.strictEqual(w.bongo.frame, 'toss'); assert.ok(w.bongo.tossT < 1e-9);
      }
      frames++; if (w.bongo.frame === 'toss') bongoToss++;
      if (w.state === 'dead') break;
    }
    assert.strictEqual(first, 'ready', 'the first coin flies during the count-in');
    const due = w.notes.filter(n => n.tLaunch <= w.songTime);
    assert.strictEqual(Object.keys(tossed).length, due.length, 'every due coin tossed');
  }
  const w = custom('normal', [{ time: 3, lane: 2 }]); w.bongo.tossT = 99;
  run(w, 3 - w.flight - 0.02); assert.strictEqual(w.bongo.frame, 'idle');
  run(w, 0.05); assert.strictEqual(w.bongo.frame, 'toss');
  run(w, 0.25); assert.strictEqual(w.bongo.frame, 'idle');
});

test('miss bounce: rim bonk, 1–2 deck bounces, roll, fades by 1.2 s, stays in the box, ends on the deck (all floors, laps 0 and 3)', () => {
  for (const L of [0, 1, 2, 3, 12, 13, 14, 15]) for (let seed = 1; seed <= 3; seed++) {
    const w = mk('normal', seed); w.startLevel(L);
    const ns = [0, 1, 2].map(l => w.notes.filter(n => n.lane === l).slice(0, 4)).flat();
    for (const n of ns) {
      n.state = 'miss';
      const b = w._bounceOf(n);
      const fade = w.cfg.missFade;
      assert.ok(b.impacts[0] < fade[1] - 0.05, 'L' + L + ' reaches the deck while visible: ' + b.impacts[0]);
      if (L === 0 || L === 2) assert.ok(b.impacts.filter(t => t < fade[1]).length >= 2, 'roots/rain: 2 deck impacts in 1.2 s ' + b.impacts);
      assert.ok(b.impacts.length >= 2 && b.impacts.length <= w.cfg.deckBounces + 1);
      assert.ok(b.vy0 < 0, 'bonks upward');
      let prev = w.notePos(n, n.time), maxStep = 0, minY = 9, sawDeck = false;
      for (let s = 0.005; s < 1.3; s += 0.005) {
        const p = w.notePos(n, n.time + s);
        if (s >= fade[1]) { assert.strictEqual(p.vis, false); assert.strictEqual(p.alpha, 0); continue; }
        assert.ok(p.vis);
        assert.ok(p.y <= G.deckY + 1e-9 && p.y >= G.top, 'y ' + p.y);
        assert.ok(p.x >= 0.1 && p.x <= 1.0, 'x ' + p.x);
        if (s <= fade[0] - 1e-6) assert.strictEqual(p.alpha, 1); else if (s > fade[0] + 1e-6) assert.ok(p.alpha <= prev.alpha + 1e-12 && p.alpha < 1);
        maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.y - prev.y));
        minY = Math.min(minY, p.y); if (Math.abs(p.y - G.deckY) < 0.01) sawDeck = true;
        prev = p;
      }
      assert.ok(maxStep < 0.02, 'continuous ' + maxStep);
      assert.ok(minY < G.pads[n.lane].y - 0.01, 'pops up off the drum');
      assert.ok(sawDeck, 'reaches the deck'); assert.ok(prev.alpha < 0.03, 'faded out');
      assert.strictEqual(b.end.y, G.deckY, 'rest position on the deck');
      if (b.impacts[b.impacts.length - 1] < fade[0]) {      // already rolling: on the deck, rot ∝ x
        const r = w.notePos(n, n.time + fade[0] + 0.01); near(r.y, G.deckY, 1e-9); near(r.rot, w.cfg.spinK * (r.x - G.launch.x), 1e-9);
      }
    }
  }
  // seeded: same seed + id → same kick; kicks vary between coins; hit coins vanish; an early miss keeps flying to the drum
  const a = mk('normal', 7), b = mk('normal', 7);
  const ka = a.notes.slice(0, 20).map(n => a._bounceOf(n).vx0), kb = b.notes.slice(0, 20).map(n => b._bounceOf(n).vx0);
  assert.deepStrictEqual(ka, kb); assert.ok(new Set(ka.map(v => v.toFixed(4))).size > 10);
  assert.ok(ka.some(v => v < 0) && ka.some(v => v > 0));
  const w = custom('normal', [{ time: 3, lane: 1 }]); run(w, 2.6);
  const e = tapAt(w, 1, 2.75); assert.strictEqual(e.type, 'miss'); assert.strictEqual(e.early, true);
  const n = w.notes[0], mid = w.notePos(n, 2.9);
  assert.ok(mid.vis && mid.y < G.pads[1].y, 'early miss: still flying');
  const land = w.notePos(n, 3); near(land.x, G.pads[1].x, 1e-9); near(land.y, G.pads[1].y, 1e-9);
  const h = custom('normal', [{ time: 3, lane: 0 }]); run(h, 2.95); tapAt(h, 0, 3);
  assert.strictEqual(h.notePos(h.notes[0], 3.01).vis, false, 'caught coin vanishes');
});

test('hit event: coin landing velocity (vx, vy) and chord flag', () => {
  const w = custom('normal', [{ time: 3, lane: 2 }]); run(w, 2.9);
  const e = tapAt(w, 2, 3), n = w.notes[0];
  const dd = 1e-4, p0 = w.notePos(Object.assign({}, n, { state: 'live' }), 3 - dd), p1 = w.notePos(Object.assign({}, n, { state: 'live' }), 3);
  near(e.vx, (p1.x - p0.x) / dd, 1e-3); near(e.vy, (p1.y - p0.y) / dd, 1e-3);
  assert.ok(e.vy > 0, 'coming down'); assert.strictEqual(e.chord, false);
});

// ---------- determinism ----------
test('determinism: same seed + inputs → identical score / events / notes; chart independent of play', () => {
  function go(seed, script) {
    const w = mk('normal', seed); const ev = [];
    for (let i = 0; i < 60 * 70; i++) {
      if (script && i % 23 === 0) w.tap(i % 3);
      if (script && i % 37 === 5) w.tap((i >> 1) % 3, 0.01);
      w.update(1 / 60); for (const e of w.drainEvents()) ev.push(e);
    }
    const pos = w.notes.slice(0, 30).map(n => w.notePos(n, w.songTime));
    return { score: w.score, groove: w.groove, ev: J(ev), notes: J(w.notes), zuzu: J(w.zuzu), bongo: J(w.bongo), st: w.state, stats: J(w.stats), pos: J(pos) };
  }
  const a = go(9, true), b = go(9, true), c = go(10, true);
  assert.deepStrictEqual(a, b);
  assert.notDeepStrictEqual(a.notes.map(n => n.time + n.lane), c.notes.map(n => n.time + n.lane));
  const w1 = mk('normal', 21); w1.startLevel(3);
  const w2 = mk('normal', 21); run(w2, 20, i => { if (i % 50 === 0) w2.tap(i % 3); }); w2.startLevel(3);
  assert.deepStrictEqual(w1.notes.map(n => [n.time, n.lane, n.kind, n.pitch, n.chord, n.tLaunch, n.vy]), w2.notes.map(n => [n.time, n.lane, n.kind, n.pitch, n.chord, n.tLaunch, n.vy]));
  // any dt partition → same state
  function part(dt) { const w = mk('normal', 3); for (let t = 0; t < 30; t += dt) w.update(dt); return [w.songTime.toFixed(6), w.groove, w.stats.miss]; }
  assert.deepStrictEqual(part(1 / 60), part(1 / 30));
});

// ---------- chart ----------
test('chart: sorted, minGap (chords exempt), ½-beat grid, 3 drums, sparse start, 55–75 s, ta-da — all diffs × 8 levels × 6 seeds', () => {
  for (const d of DIFFS) for (let seed = 1; seed <= 6; seed++) for (const c of charts(d, seed, [0, 1, 2, 3, 4, 5, 6, 7])) {
    const N = c.notes, bl = c.beatLen, tag = d + ' s' + seed + ' L' + c.L;
    assert.ok(N.length > 10, tag);
    const lanes = new Set();
    for (let i = 0; i < N.length; i++) {
      const n = N[i];
      assert.ok(Math.abs(n.beat * 2 - Math.round(n.beat * 2)) < 1e-9, tag + ' grid ' + n.beat);
      near(n.time, n.beat * bl, 1e-9, tag);
      assert.ok([0, 1, 2].includes(n.lane)); lanes.add(n.lane);
      assert.ok(['coin', 'sun'].includes(n.kind), n.kind);
      assert.ok(n.pitch >= 0 && n.pitch <= 7);
      assert.strictEqual(n.state, 'live');
      for (const f of ['tLaunch', 'x0', 'y0', 'vx', 'vy']) assert.ok(isFinite(n[f]), f);
      if (i) {
        const gap = n.time - N[i - 1].time;
        assert.ok(gap > 1e-9 || (n.chord && N[i - 1].chord && n.lane > N[i - 1].lane), tag + ' sorted / chord');
        if (gap > 1e-9) assert.ok(gap >= c.cfg.minGap - 1e-9, tag + ' minGap ' + gap);
      }
    }
    assert.strictEqual(lanes.size, 3, tag + ' all three drums');
    assert.ok(c.songLen >= 55 && c.songLen <= 75, tag + ' songLen ' + c.songLen);
    assert.strictEqual(N[0].beat, 0, tag + ' starts on beat 0');
    const last = N[N.length - 1];
    assert.strictEqual(last.beat, (c.bars - 1) * 4, tag + ' ta-da on the last downbeat');
    assert.strictEqual(N.filter(n => n.beat >= (c.bars - 1) * 4).length, 1, tag + ' last bar single coin');
    near(c.songLen, last.time + bl, 1e-9);
    const bar = b => N.filter(n => Math.floor(n.beat / 4) === b).length;
    assert.strictEqual(bar(0), 1, tag + ' bar 0');
    assert.ok(bar(1) <= 3, tag + ' bar 1');
    if (c.L === 0) assert.strictEqual(bar(1), 2, tag + ' level 1 bar 1 = two coins');
    if (d === 'easy') assert.ok(N.every(n => n.beat % 1 === 0), tag + ' easy: quarters only');
    if (d === 'normal' && c.L === 0) assert.ok(N.every(n => n.beat % 1 === 0), tag + ' normal floor 1: quarters only');
  }
});

test('chart: floor 1 (Normal/Easy) moves only to a neighbouring drum; no fast (< ¾ beat) drum changes on Normal/Easy', () => {
  let jumps = 0, wide = 0, checked = 0;
  for (const d of ['normal', 'easy']) for (let seed = 1; seed <= 40; seed++) for (const L of [0, 1, 3, 7]) {
    const w = mk(d, seed); w.startLevel(L);
    const ns = w.notes.filter((n, i, a) => !(n.chord && i > 0 && a[i - 1].chord && a[i - 1].time === n.time));
    for (let i = 1; i < ns.length; i++) {
      const gap = ns[i].time - ns[i - 1].time, dl = Math.abs(ns[i].lane - ns[i - 1].lane);
      if (gap < w.beatLen * 0.75 && dl) jumps++;
      if (L === 0 && dl > 1) wide++;
      checked++;
    }
  }
  assert.ok(checked > 3000); assert.strictEqual(jumps, 0, 'fast cross-drum jumps'); assert.strictEqual(wide, 0, 'floor 1 left↔right jumps');
});

test('chart: chords only from the second climb on Normal, floor 2 on Hard, never on Easy; two coins, different drums, room around them', () => {
  const count = { normal: [], hard: [], easy: [] };
  for (const d of DIFFS) for (let L = 0; L < 8; L++) {
    let ch = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = mk(d, seed); w.startLevel(L);
      const N = w.notes;
      for (let i = 0; i < N.length; i++) {
        if (!N[i].chord) continue;
        const same = N.filter(m => Math.abs(m.time - N[i].time) < 1e-9);
        assert.strictEqual(same.length, 2, 'a chord is exactly two coins'); assert.ok(same.every(m => m.chord));
        assert.notStrictEqual(same[0].lane, same[1].lane);
        assert.ok(N[i].beat % 1 === 0, 'on a quarter');
        const others = N.filter(m => !same.includes(m)).map(m => Math.abs(m.time - N[i].time));
        assert.ok(Math.min(...others) >= w.beatLen - 1e-9, 'one beat of room around a chord');
        ch++;
      }
    }
    count[d][L] = ch / 2;
  }
  assert.ok(count.easy.every(c => c === 0), 'easy: none ' + count.easy);
  assert.ok(count.normal.slice(0, 4).every(c => c === 0), 'normal first climb: none ' + count.normal);
  if (count.normal.length > 4) assert.ok(count.normal[4] > 3, 'normal second climb has chords ' + count.normal);
  assert.ok(count.hard[0] === 0 && count.hard[1] > 3, 'hard from floor 2 ' + count.hard);
});

test('chart: density ramps per level and per difficulty; sun coins ≈ 5 %', () => {
  const avg = {}; let sun = 0, coins = 0;
  for (const d of DIFFS) {
    avg[d] = [0, 0, 0, 0];
    for (let seed = 1; seed <= 10; seed++) charts(d, seed, [0, 1, 2, 3]).forEach(c => {
      avg[d][c.L] += c.notes.length / c.bars / 10;
      for (const n of c.notes) { if (n.kind === 'sun') sun++; coins++; }
    });
    for (let L = 1; L < 4; L++) assert.ok(avg[d][L] > avg[d][L - 1] - 0.15, d + ' density by level ' + avg[d]);
    assert.ok(avg[d][3] > avg[d][0] + 0.4, d + ' moon denser than roots');
  }
  for (let L = 0; L < 4; L++) assert.ok(avg.easy[L] <= avg.normal[L] + 0.05 && avg.normal[L] < avg.hard[L], 'by difficulty ' + L);
  assert.ok(avg.normal[0] < 2.4, 'floor 1 normal sparse: ' + avg.normal[0].toFixed(2) + ' coins/bar');
  const g = sun / coins; assert.ok(g > 0.025 && g < 0.08, 'sun ' + g);
});

// ---------- judging ----------
test('judging: perfect / good / early / empty / miss at exact offsets (normal, hard, easy)', () => {
  for (const d of DIFFS) {
    const W = mk(d).cfg;
    const cases = [
      [0, 'hit', 'perfect'], [W.perfectWin - 0.002, 'hit', 'perfect'], [-(W.perfectWin - 0.002), 'hit', 'perfect'],
      [W.perfectWin + 0.003, 'hit', 'good'], [-(W.goodWin - 0.003), 'hit', 'good'], [W.goodWin - 0.003, 'hit', 'good'],
      [-(W.goodWin + 0.01), 'miss', 'early'], [-(W.earlyWin - 0.005), 'miss', 'early'], [-(W.earlyWin + 0.02), 'empty', null]
    ];
    for (const [off, type, judge] of cases) {
      const w = custom(d, [{ time: 2, lane: 2 }]); w.level = 1;
      run(w, 1.5);
      const e = tapAt(w, 2, 2 + off);
      assert.strictEqual(e.type, type, d + ' off ' + off);
      if (type === 'hit') { assert.strictEqual(e.judge, judge, d + ' off ' + off); near(e.err, off, 1e-9); assert.strictEqual(w.notes[0].state, 'hit'); }
      if (judge === 'early') { assert.strictEqual(e.early, true); assert.strictEqual(w.notes[0].state, 'miss'); assert.strictEqual(w.stats.early, 1); }
      if (type === 'empty') assert.strictEqual(w.notes[0].state, 'live');
    }
    const w = custom(d, [{ time: 2, lane: 0 }]);
    run(w, 2 + W.goodWin - 0.01);
    assert.strictEqual(w.notes[0].state, 'live');
    run(w, 0.03);
    assert.strictEqual(w.notes[0].state, 'miss');
    assert.ok(w.drainEvents().some(e => e.type === 'miss' && e.early === false));
  }
});

test('judging: wrong drum, earliest coin first, one-button, timing offset, empty-tap cost on Normal floor 1', () => {
  for (const [right, wrong] of [[0, 1], [0, 2], [2, 0], [1, 2]]) {
    const w = custom('normal', [{ time: 2, lane: right }]); w.level = 1;
    run(w, 1.9); const g = w.groove;
    const e = tapAt(w, wrong, 2.05); assert.strictEqual(e.type, 'miss', 'wrong drum ' + wrong); assert.strictEqual(w.notes[0].state, 'miss'); assert.ok(w.groove < g);
  }
  // wrong drum with the other coin outside goodWin → empty, no penalty on floor 2
  let w = custom('normal', [{ time: 2, lane: 0 }]); w.level = 1; run(w, 1.5); let g = w.groove;
  assert.strictEqual(tapAt(w, 1, 1.6).type, 'empty'); assert.strictEqual(w.groove, g); assert.strictEqual(w.notes[0].state, 'live');
  // wrongLaneMiss off → empty
  w = custom('normal', [{ time: 2, lane: 0 }], { wrongLaneMiss: false }); w.level = 1; run(w, 1.9); g = w.groove;
  assert.strictEqual(tapAt(w, 2, 2).type, 'empty'); assert.strictEqual(w.groove, g);
  // Normal floor 1 only: an empty tap costs emptyCost × firstLevelCostMul
  w = custom('normal', [{ time: 2, lane: 0 }]); run(w, 1.5); g = w.groove;
  assert.strictEqual(tapAt(w, 1, 1.6).type, 'empty'); near(g - w.groove, 0.02 * 0.57, 1e-9, 'floor-1 empty tap cost');
  for (const d of ['easy', 'hard']) { w = custom(d, [{ time: 2, lane: 0 }]); run(w, 1.5); g = w.groove; tapAt(w, 1, 1.0); assert.strictEqual(w.groove, g, d + ': empty tap free'); }
  // two coins in the window on the same drum → the earliest
  w = custom('normal', [{ time: 2, lane: 0 }, { time: 2.25, lane: 0 }]);
  run(w, 1.9); let e = tapAt(w, 0, 2.12);
  assert.strictEqual(e.id, w.notes[0].id); assert.strictEqual(e.judge, 'good');
  // lane −1 judges any drum; Zuzu flies to the coin's drum
  w = custom('normal', [{ time: 2, lane: 2 }]);
  run(w, 1.9); e = tapAt(w, -1, 2.01); assert.strictEqual(e.judge, 'perfect'); assert.strictEqual(w.zuzu.lane, 2);
  // easy: every tap is lane −1 (one button), Zuzu goes to the judged coin's drum
  w = custom('easy', [{ time: 2, lane: 0 }]);
  run(w, 1.9); e = tapAt(w, 2, 2.0); assert.strictEqual(e.type, 'hit'); assert.strictEqual(w.zuzu.lane, 0);
  assert.ok(w.drainEvents().some(x => x.type === 'tap' && x.lane === -1));
  // timing offset
  w = custom('normal', [{ time: 2, lane: 1 }]); run(w, 1.9);
  const now = w.songTime + w._acc;
  e = w.tap(1, 2 - now); assert.strictEqual(e.judge, 'perfect'); near(e.err, 0, 1e-9);
  // tap(3) is clamped to drum 2; ignored when dead
  w = custom('normal', [{ time: 2, lane: 2 }]); run(w, 1.95); assert.strictEqual(tapAt(w, 7, 2).type, 'hit');
  w._die(); assert.strictEqual(w.tap(0), null);
});

test('chords: two taps catch both (stats.chords), one tap misses the partner, a middle-drum tap is a wrong-drum miss', () => {
  const pair = () => custom('normal', [{ time: 2, lane: 0, chord: true }, { time: 2, lane: 2, chord: true }]);
  let w = pair(); w.level = 2; run(w, 1.95);
  const a = tapAt(w, 0, 2.0), b = tapAt(w, 2, 2.01);
  assert.strictEqual(a.type, 'hit'); assert.strictEqual(b.type, 'hit'); assert.ok(a.chord && b.chord);
  assert.strictEqual(w.stats.chords, 1); assert.strictEqual(w.combo, 2);
  w = pair(); w.level = 2; run(w, 1.95); tapAt(w, 2, 2.0); run(w, 0.3);
  assert.deepStrictEqual(w.notes.map(n => n.state), ['miss', 'hit']); assert.strictEqual(w.stats.chords, 0);
  w = pair(); w.level = 2; run(w, 1.95); assert.strictEqual(tapAt(w, 1, 2.0).type, 'miss');
  // the bot plays chords as two taps
  const r = playGame('hard', 5, 1, 300, 3);
  assert.ok(r.w.stats.chords >= 3 && r.w.stats.miss === 0, JSON.stringify(r.w.stats));
});

// ---------- groove / combo / score ----------
test('buzz meter, combo, multiplier, score rules (sun ×3)', () => {
  const times = []; for (let i = 0; i < 45; i++) times.push({ time: 1 + i * 0.5, lane: i % 3, kind: i === 12 ? 'sun' : 'coin' });
  const w = custom('normal', times); w.level = 1;
  w.groove = 0.3;
  let ev = [], mults = [];
  for (let i = 0; i < 45; i++) {
    run(w, (1 + i * 0.5) - w.songTime - 0.02);
    tapAt(w, i % 3, 1 + i * 0.5 + (i === 3 ? 0.1 : 0));
    for (const e of w.drainEvents()) { ev.push(e); if (e.type === 'multup') mults.push([w.combo, e.mult]); }
  }
  assert.deepStrictEqual(mults, [[10, 2], [20, 3], [30, 4]], 'mult every 10, max 4');
  assert.strictEqual(w.mult, 4); assert.strictEqual(w.combo, 45); assert.strictEqual(w.maxCombo, 45);
  const hits = ev.filter(e => e.type === 'hit');
  assert.strictEqual(hits[0].points, 100); assert.strictEqual(hits[3].judge, 'good'); assert.strictEqual(hits[3].points, 50);
  assert.strictEqual(hits[12].kind, 'sun'); assert.strictEqual(hits[12].points, 100 * 2 * 3); assert.strictEqual(w.stats.sun, 1);
  assert.strictEqual(hits[40].points, 400);
  assert.strictEqual(w.score, hits.reduce((s, h) => s + h.points, 0));
  assert.strictEqual(w.groove, 1, 'capped at 1');
  w.notes.push(w._launch({ id: 9999, lane: 0, kind: 'coin', pitch: 0, state: 'live', judge: null, err: 0, tDone: 0, time: w.songTime + 1, beat: 0 }));
  run(w, 1.5);
  assert.ok(w.drainEvents().some(e => e.type === 'combobreak' && e.combo === 45), 'combobreak when combo ≥ 5');
  assert.strictEqual(w.combo, 0); assert.strictEqual(w.mult, 1);
  const a = custom('normal', [{ time: 1 }, { time: 2 }, { time: 3 }]); a.level = 0; a.groove = 0.27;
  run(a, 1.5); near(a.groove, 0.27 - 0.07 * 0.57, 1e-9, 'floor 1 half cost');
  assert.ok(a.drainEvents().some(e => e.type === 'groovelow'));
  const b = custom('normal', [{ time: 1 }]); b.level = 2; b.groove = 0.5; run(b, 1.5); near(b.groove, 0.43, 1e-9);
  const h = custom('hard', [{ time: 1 }]); h.level = 2; h.groove = 0.5; run(h, 1.5); near(h.groove, 0.37, 1e-9);
  const e = custom('easy', [{ time: 1 }]); e.level = 2; e.groove = 0.5; run(e, 1.5); near(e.groove, 0.465, 1e-9);
});

test('dead: buzz meter 0 → dead once, Zuzu sleepy; normal with no taps dies on floor 1', () => {
  const w = mk('normal', 3); let deads = 0, t = 0;
  while (w.state !== 'dead' && t < 80) { w.update(1 / 60); t += 1 / 60; deads += w.drainEvents().filter(e => e.type === 'dead').length; }
  assert.strictEqual(w.state, 'dead'); assert.strictEqual(w.level, 0); assert.strictEqual(deads, 1);
  run(w, 3); assert.strictEqual(w.drainEvents().filter(e => e.type === 'dead').length, 0);
  assert.strictEqual(w.zuzu.frame, 'sleepy'); assert.ok(w.deadT > 2.9);
  const v = mk('normal', 4); untilPlaying(v); v.drainEvents(); v._die(); v._die();
  assert.strictEqual(v.state, 'dead'); assert.strictEqual(v.groove, 0);
  assert.strictEqual(v.drainEvents().filter(e => e.type === 'dead').length, 1);
});

test('easy: no taps for the whole floor 1 → still awake, cleared, buzz ≥ 0.05', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const w = mk('easy', seed); let t = 0, min = 1;
    while (w.levelsCleared < 1 && w.state !== 'dead' && t < 120) { w.update(1 / 30); t += 1 / 30; min = Math.min(min, w.groove); w.drainEvents(); }
    assert.notStrictEqual(w.state, 'dead', 'seed ' + seed);
    assert.strictEqual(w.levelsCleared, 1);
    assert.ok(min >= 0.05 - 1e-9, 'floor ' + min);
  }
});

// ---------- flow ----------
test('flow: count-in 3-2-1-Go, beat events, level event fields, cleared → auto next floor, laps faster', () => {
  const w = mk('normal', 8); const ev = w.drainEvents();
  assert.strictEqual(ev.map(e => e.type).join(), 'start,level');
  const lv0 = ev[1];
  assert.deepStrictEqual([lv0.level, lv0.tod, lv0.name, lv0.bpm, lv0.lap, lv0.gravKind, lv0.flightBeats], [0, 0, 'Root Hollow', 84, 0, 'normal', 2]);
  near(lv0.grav, w.grav, 1e-12);
  assert.strictEqual(w.state, 'ready'); near(w.songTime, -4 * 60 / 84, 1e-9);
  const counts = [], beats = []; let goState = null;
  run(w, 3.8, () => { for (const e of w.drainEvents()) { if (e.type === 'count') { counts.push(e.n); if (e.n === 0) goState = w.state; } if (e.type === 'beat') beats.push([e.beat, e.down]); } });
  assert.deepStrictEqual(counts, [3, 2, 1, 0]);
  assert.strictEqual(goState, 'playing');
  assert.deepStrictEqual(beats.slice(0, 6), [[-4, true], [-3, false], [-2, false], [-1, false], [0, true], [1, false]]);
  const bot = new JB.Bot(w, { skill: 1 }); let cl = null, lv = null, sd = 0, tClear = 0, happyInClear = false;
  for (let i = 0; i < 120 * 90 && !lv; i++) {
    bot.step(H); w.update(H);
    if (w.state === 'cleared' && w.zuzu.frame === 'happy') happyInClear = true;
    for (const e of w.drainEvents()) { if (e.type === 'cleared') { cl = e; tClear = w.time; } if (e.type === 'songdone') sd++; if (e.type === 'level' && cl) lv = e; }
  }
  assert.ok(cl && lv && sd === 1);
  assert.strictEqual(cl.bonus, 1000, 'full meter bonus'); assert.ok(happyInClear, 'Zuzu happy while cleared');
  near(w.time - tClear, 2.6, 0.02, 'cleared lasts 2.6 s');
  assert.deepStrictEqual([lv.level, lv.tod, lv.name, lv.bpm, lv.lap, lv.gravKind, lv.flightBeats], [1, 1, 'Vine Lounge', 92, 0, 'floaty', 3]);
  assert.strictEqual(w.state, 'ready');
  w.startLevel(3); assert.strictEqual(w.readyBeats, 5, 'moon: 4-beat flight → 5-beat count-in'); near(w.songTime, -5 * w.beatLen, 1e-9);
  w.startLevel(5); assert.deepStrictEqual([w.bpm, w.lap, w.tod], [100, 1, 1]);
  const p1 = playGame('normal', 3, 1, 900, 5); assert.strictEqual(p1.w.level, 4);
  const bonusLap1 = p1.ev.filter(e => e.type === 'cleared').pop(); assert.strictEqual(bonusLap1.bonus, 2000, 'lap factor 2');
});

// ---------- bots ----------
test('bot skill 1 clears 8 floors with all perfects (easy / normal / hard)', () => {
  for (const d of DIFFS) {
    const r = playGame(d, 11, 1, 900, 8);
    assert.strictEqual(r.w.levelsCleared, 8, d);
    const s = r.w.stats;
    assert.strictEqual(s.miss + s.good, 0, d + ' ' + JSON.stringify(s));
    assert.ok(s.perfect > 300, d);
    assert.strictEqual(r.w.mult, 4);
  }
});

test('spam bot (all three drums every 50 ms) does badly: dies on floor 1 normal / hard; poor on easy', () => {
  for (const d of ['normal', 'hard']) {
    const w = mk(d, 12); let t = 0, k = 0;
    while (w.state !== 'dead' && t < 120) { if (k++ % 3 === 0) { w.tap(0); w.tap(1); w.tap(2); } w.update(1 / 60); t += 1 / 60; w.drainEvents(); }
    assert.strictEqual(w.state, 'dead', d);
    assert.strictEqual(w.level, 0, d);
    assert.ok(w.stats.early + w.stats.miss > w.stats.perfect, d + ' ' + JSON.stringify(w.stats));
  }
  const e = mk('easy', 12); let t = 0, k = 0;
  while (e.levelsCleared < 1 && e.state !== 'dead' && t < 120) { if (k++ % 3 === 0) e.tap(0); e.update(1 / 60); t += 1 / 60; e.drainEvents(); }
  assert.ok(e.stats.early > e.stats.perfect, 'easy spam ' + JSON.stringify(e.stats));
});

test('kid-like bots: skill 0.5 clears Normal floor 1; lower skill → lower score; easy forgiving; skill 0.85 survives 4 floors normal', () => {
  let wins = 0; const sc = {};
  for (let seed = 1; seed <= 6; seed++) { const r = playGame('normal', seed, 0.5, 200, 1); if (r.w.levelsCleared >= 1) wins++; }
  assert.strictEqual(wins, 6, 'skill 0.5 normal floor 1 wins');
  for (const sk of [0.2, 0.6, 0.95]) { sc[sk] = 0; for (let seed = 1; seed <= 3; seed++) sc[sk] += playGame('normal', seed, sk, 200, 1).w.stats.perfect; }
  assert.ok(sc[0.2] < sc[0.6] && sc[0.6] < sc[0.95], JSON.stringify(sc));
  let ewins = 0; for (let seed = 1; seed <= 4; seed++) if (playGame('easy', seed, 0.15, 400, 2).w.levelsCleared >= 2) ewins++;
  assert.ok(ewins >= 3, 'easy skill 0.15 clears 2 floors: ' + ewins + '/4');
  let n4 = 0; for (let seed = 1; seed <= 3; seed++) if (playGame('normal', seed, 0.85, 600, 4).w.levelsCleared >= 4) n4++;
  assert.ok(n4 >= 2, 'skill 0.85 tower ' + n4 + '/3');
});

// ---------- Zuzu & Bongo ----------
test('Zuzu: spring between drums with a slight overshoot, quick, bounded; _ppos; frames tap → happy (perfect streak) → idle', () => {
  for (const [from, to] of [[1, 2], [1, 0], [0, 2]]) {
    const v = custom('normal', []); v.zuzu.lane = v.zuzu.pos = v.zuzu._ppos = from; v.zuzu.vel = 0;
    v.tap(to);
    let peak = from, t90 = -1, settle = -1, maxStep = 0;
    const dir = Math.sign(to - from), dist = Math.abs(to - from);
    for (let i = 0; i < 60; i++) {
      const p0 = v.zuzu.pos; v.update(H);
      assert.strictEqual(v.zuzu._ppos, p0);
      maxStep = Math.max(maxStep, Math.abs(v.zuzu.pos - p0));
      const prog = (v.zuzu.pos - from) * dir;
      if (prog * dir * dir > (to - from) * dir * 0 && (v.zuzu.pos - from) * dir > (peak - from) * dir) peak = v.zuzu.pos;
      if (t90 < 0 && prog >= 0.9 * dist) t90 = (i + 1) * H;
      if (Math.abs(v.zuzu.pos - to) > 0.02 * dist) settle = (i + 1) * H;
    }
    const over = (peak - to) * dir / dist;
    assert.ok(over > 0.02 && over < 0.12, 'slight overshoot ' + over);
    assert.ok(t90 > 0.03 && t90 <= 0.09, 'reaches 90 % in ' + t90);
    assert.ok(settle <= 0.16, 'settles in ' + settle);
    assert.ok(maxStep < 0.3 * dist, 'max step ' + maxStep);
    near(v.zuzu.pos, to, 1e-4);
  }
  const v = custom('normal', []);
  for (let i = 0; i < 600; i++) { if (i % 3 === 0) v.tap([0, 2, 1][i % 3 === 0 ? (i / 3) % 3 : 0]); v.update(H); assert.ok(v.zuzu.pos >= -0.25 && v.zuzu.pos <= 2.25); }
  // frames: 3 perfects in a row → happy (tap shows first)
  const f = custom('normal', [{ time: 1, lane: 0 }, { time: 1.6, lane: 1 }, { time: 2.2, lane: 2 }]);
  for (const n of f.notes) { run(f, n.time - f.songTime - 0.01); tapAt(f, n.lane, n.time); }
  f.update(H); assert.strictEqual(f.zuzu.frame, 'tap', 'tap shows first even on a perfect');
  run(f, 0.1); assert.strictEqual(f.zuzu.frame, 'happy');
  run(f, 0.6); assert.strictEqual(f.zuzu.frame, 'idle');
  f.tap(1); f.update(H); assert.strictEqual(f.zuzu.frame, 'tap');
  run(f, 0.2); assert.strictEqual(f.zuzu.frame, 'idle');
  // one perfect is not a streak
  const g = custom('normal', [{ time: 1, lane: 0 }]); run(g, 0.99); tapAt(g, 0, 1); run(g, 0.2); assert.strictEqual(g.zuzu.frame, 'idle');
  // a miss sets oops
  const m = custom('normal', [{ time: 1, lane: 0 }]); run(m, 1.3); assert.ok(m.zuzu.oops > 0);
});

// ---------- weather ----------
test('weather: bounded (< 160) for all floors, landscape + portrait sizes, hand-overs and burst spam; valid fields', () => {
  const sizes = [[960, 540], [1280, 540], [560, 1600], [720, 1600], [960, 960], [320, 480]];
  for (const [W, Hh] of sizes) {
    const wx = new JB.Weather({ width: W, height: Hh, seed: 3 });
    wx.resize(W, Hh, { deckY: Hh * 0.8 });
    let max = 0;
    for (let L = 0; L < 8; L++) {
      wx.setLevel(L % 4, { instant: L === 0 });
      const grav = JB.LEVELS[L % 4].grav;
      for (let i = 0; i < 60 * 6; i++) {
        if (i % 7 === 0) wx.burst(['sparkle', 'feather', 'confetti', 'star', 'note', 'dot', 'drop', 'splash', 'mote'][i % 9], W / 2, Hh / 2, 12);
        if (i === 100) wx.resize(Hh, W);
        if (i === 200) wx.resize(W, Hh, { deckY: Hh * 0.85 });
        wx.update(1 / 60, { beat: i / 50, grav, kitX: W * 0.6, kitY: Hh * 0.6 });
        max = Math.max(max, wx.particles.length);
        if (i % 60 === 0) for (const p of wx.particles) {
          assert.ok(isFinite(p.x) && isFinite(p.y) && p.size > 0 && p.alpha >= 0 && p.alpha <= 1 && isFinite(p.rot), JSON.stringify(p));
          assert.ok(p.layer === 'back' || p.layer === 'front');
          assert.ok(JB.Weather.SPRITES.includes(p.sprite), p.sprite);
        }
      }
      const amb = wx.particles.filter(p => !p.fx).length;
      assert.ok(amb > 8, W + 'x' + Hh + ' L' + L + ' has ambient particles: ' + amb);
    }
    assert.ok(max < 160, W + 'x' + Hh + ' max ' + max);
  }
  const wx = new JB.Weather({ seed: 1 });
  near(wx.deckY, 540 * 0.9, 1e-9, 'default deck line');
  wx.resize(960, 540, { deckY: 500 }); assert.strictEqual(wx.deckY, 500);
  wx.resize(960, 1080); near(wx.deckY, 1000, 1e-9, 'deck line scales with height');
  wx.resize(960, 540);
  wx.setLevel(3, { instant: true }); wx.update(0.1);
  assert.strictEqual(wx.ambient.glow, 1); assert.ok(/rgba/.test(wx.ambient.tint));
  wx.setLevel(0); for (let i = 0; i < 200; i++) wx.update(1 / 60);
  assert.strictEqual(wx.ambient.glow, 0); assert.strictEqual(wx.ambient.shafts.length, 3);
  assert.ok(wx.particles.filter(p => !p.fx && p.sprite === 'star').length === 0, 'moon stars faded out');
});

test('weather: deterministic for any dt partition; pulse swells particles', () => {
  function go(dt) { const wx = new JB.Weather({ seed: 9 }); wx.setLevel(2, { instant: true }); for (let i = 0, n = Math.round(5 / dt); i < n; i++) wx.update(dt, { grav: 1.6 }); return J(wx.particles); }
  const a = go(1 / 60), c = go(1 / 120);
  assert.deepStrictEqual(a, c);
  const wx = new JB.Weather({ seed: 2 }); wx.setLevel(3, { instant: true }); wx.update(1 / 60);
  const s0 = wx.particles.map(p => p.size); wx.pulse(); wx.update(1 / 60);
  const s1 = wx.particles.map(p => p.size); let bigger = 0;
  for (let i = 0; i < s0.length; i++) if (s1[i] > s0[i] * 1.05) bigger++;
  assert.ok(bigger > s0.length * 0.6, 'pulse: ' + bigger + '/' + s0.length);
});

test('weather: per-floor physics (leaves tumble, butterflies flap, rain in 2 layers + splashes on the deck, fireflies blink, stars twinkle)', () => {
  const kinds = { 0: ['mote', 'leaf'], 1: ['butterfly', 'drift'], 2: ['drop'], 3: ['star', 'firefly'] };
  for (const [W, Hh] of [[960, 540], [560, 1600]]) for (let L = 0; L < 4; L++) {
    const wx = new JB.Weather({ width: W, height: Hh, seed: 5 + L }); wx.setLevel(L, { instant: true });
    const deck = wx.deckY;
    for (const k of kinds[L]) assert.ok(wx.particles.some(p => p.kind === k), 'floor ' + L + ' has ' + k);
    const track = {}; wx.particles.forEach((p, i) => { p._id = i; track[i] = { p, y0: p.y, x0: p.x, rots: [], sxs: [], as: [], ys: [] }; });
    const steps = L === 2 ? 20 : 240;
    let splashes = 0, splashY = [];
    for (let i = 0; i < steps * (L === 2 ? 12 : 1); i++) {
      wx.update(1 / 60, { grav: JB.LEVELS[L].grav });
      for (const p of wx.particles) {
        if (p.kind === 'splash') { splashes++; splashY.push(p.y); }
        if (i < steps && track[p._id] && track[p._id].p === p) { const t = track[p._id]; t.rots.push(p.rot); if (p.sx !== undefined) t.sxs.push(p.sx); t.as.push(p.alpha); t.ys.push(p.y); t.y1 = p.y; t.x1 = p.x; }
      }
    }
    const alive = Object.values(track).filter(t => t.p.fade === 1 && t.y1 !== undefined);
    const of = k => alive.filter(t => t.p.kind === k);
    const spread = a => Math.max(...a) - Math.min(...a);
    if (L === 0) { const lv = of('leaf'); assert.ok(lv.length); for (const t of lv) { if (!wx.particles.includes(t.p)) continue; assert.ok(t.y1 > t.y0 + 20, 'leaf falls'); assert.ok(spread(t.rots) > 0.6, 'leaf tumbles'); } }
    if (L === 1) for (const t of of('butterfly')) {
      assert.ok(t.sxs.every(s => s >= 0.2 && s <= 1) && spread(t.sxs) > 0.6, 'flaps');
      assert.ok(Math.hypot(t.x1 - t.x0, t.y1 - t.y0) > 30, 'flies');
    }
    if (L === 2) {
      const dr = of('drop').filter(t => t.ys.length >= 10 && t.ys.every((y, j) => !j || y > t.ys[j - 1]));
      const back = dr.filter(t => t.p.layer === 'back'), front = dr.filter(t => t.p.layer === 'front');
      assert.ok(back.length > 3 && front.length > 1, 'two depth layers ' + back.length + '/' + front.length);
      const sp = t => (t.ys[9] - t.ys[0]) / (9 / 60);
      assert.ok(mean(back.map(sp)) > 250, 'drops fall fast ' + mean(back.map(sp)));
      assert.ok(mean(front.map(sp)) > mean(back.map(sp)) * 1.15, 'near drops fall faster (parallax)');
      for (const t of dr) assert.ok(t.p.rot < 0 && t.p.rot > -0.3, 'lean with the wind ' + t.p.rot);
      assert.ok(splashes > 10, 'splashes ' + splashes);
      assert.ok(splashY.every(y => y <= deck + 9 && y >= deck - Math.max(8, 0.06 * Hh) - 1), 'splashes on the deck line');
      assert.ok(wx.particles.filter(p => p.kind === 'splash').length <= 14);
    }
    if (L === 3) {
      for (const t of of('firefly')) assert.ok(spread(t.as) > 0.3, 'firefly blinks');
      for (const t of of('star')) assert.ok(spread(t.as) > 0.05 && Math.abs(t.y1 - t.y0) < 4, 'star twinkles in place');
    }
  }
  // heavier gravity → raindrops accelerate faster from the same start
  function accel(grav) { const wx = new JB.Weather({ seed: 4 }); wx.setLevel(2, { instant: true }); const p = wx.particles.find(q => q.kind === 'drop'); const v0 = p.vy; wx.update(1 / 60, { grav }); return p.vy - v0; }
  assert.ok(accel(2.4) > accel(0.8) * 1.5, 'grav drives the rain');
});

// ---------- performance ----------
test('performance: 10 minutes of play (bot + weather + notePos) simulate in < 2 s', () => {
  const t0 = Date.now();
  const r = playGame('hard', 21, 0.97, 600, undefined, true);
  const ms = Date.now() - t0;
  assert.ok(r.t >= 599 || r.w.state === 'dead', 't ' + r.t);
  assert.ok(ms < 2000, ms + ' ms');
  console.log('      (10 min sim: ' + ms + ' ms, floors cleared ' + r.w.levelsCleared + ', score ' + r.w.score + ')');
});

// ---------- run ----------
let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('PASS  ' + t.name); }
  catch (e) { fail++; console.log('FAIL  ' + t.name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 8).join('\n      ') : e)); }
}
console.log('\n' + (tests.length - fail) + '/' + tests.length + ' passed');
process.exit(fail ? 1 : 0);
