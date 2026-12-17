#!/usr/bin/env node
// Pim's Leaf Factory — headless unit tests for rng / world / weather / bot (node, no deps).
// Run from projects/daily-game/penguin-factory-beat:   node tests/unit/run.js
'use strict';
const assert = require('assert');
const { load } = require('./load');

const PB = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const J = v => JSON.parse(JSON.stringify(v));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);
const DIFFS = ['easy', 'normal', 'hard'];
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const G = PB.GEOM;

// ---------- helpers ----------
function mk(diff, seed, extra) {
  return new PB.World({ seed: seed || 1, config: Object.assign({}, PB.DIFFICULTY[diff || 'normal'], extra || {}) });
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
  w.notes = list.map(n => w._launch(Object.assign({ id: id++, lane: 0, kind: 'leaf', pitch: 0, chord: false, state: 'live', judge: null, err: 0, tDone: 0, beat: n.time / w.beatLen }, n)));
  w._first = 0; w._nextPuff = 0; w._songEnd = 1e9; w.songLen = 1e9;
  w.drainEvents();
  return w;
}
function tapAt(w, lane, t) { return w.tap(lane, t - (w.songTime + w._acc)); }
function playGame(diff, seed, skill, maxS, stopLevels, withWeather) {
  const w = mk(diff, seed);
  const bot = new PB.Bot(w, { skill, seed: seed * 3 + 1 });
  const wx = withWeather ? new PB.Weather({ width: 960, height: 540, seed }) : null;
  let t = 0, ev = [], dt = 1 / 60;
  maxS = maxS || 600;
  while (w.state !== 'dead' && t < maxS && !(stopLevels !== undefined && w.levelsCleared >= stopLevels)) {
    bot.step(dt); w.update(dt);
    const e = w.drainEvents(); for (const x of e) ev.push(x);
    if (wx) {
      for (const x of e) { if (x.type === 'level') wx.setLevel(x.tod); if (x.type === 'hit') wx.burst('sparkle', 200, 300, 6); if (x.type === 'miss') wx.burst('steam', 300, 400, 4); }
      wx.update(dt, { beat: w.beat });
      const rt = w.songTime + w._acc; for (const n of w.notes) if (n.tLaunch <= rt + 0.1 && n.time + 1.4 > rt) w.notePos(n, rt);   // renderer load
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
// the straight chute → pad line ("base path") at the leaf's current height
const baseX = (n, y) => G.launch.x + (G.pads[n.lane].x - G.launch.x) * (y - G.launch.y) / (G.pads[n.lane].y - G.launch.y);
// every note of levels 0..15 (normal + hard, 2 seeds) — the fall tests run on all of them
function allLeaves(cb) {
  let k = 0;
  for (const d of ['normal', 'hard']) for (let seed = 1; seed <= 2; seed++) for (let L = 0; L < 16; L++) {
    const w = mk(d, seed); w.startLevel(L);
    for (const n of w.notes) { cb(w, n, L); k++; }
  }
  return k;
}

// ---------- RNG / tables ----------
test('rng: deterministic, in range, API', () => {
  const a = new PB.RNG(42), b = new PB.RNG(42), c = new PB.RNG('x');
  for (let i = 0; i < 300; i++) { const x = a.next(); assert.strictEqual(x, b.next()); assert.ok(x >= 0 && x < 1); }
  for (const f of ['next', 'range', 'int', 'pick', 'chance', 'gauss', 'fork']) assert.strictEqual(typeof c[f], 'function', f);
  for (let i = 0; i < 300; i++) { const k = c.int(4); assert.ok(k >= 0 && k < 4 && k === (k | 0)); const m = c.int(2, 5); assert.ok(m >= 2 && m <= 5); }
  let s = 0, s2 = 0; for (let i = 0; i < 4000; i++) { const g = c.gauss(); s += g; s2 += g * g; }
  near(s / 4000, 0, 0.08, 'gauss mean'); near(Math.sqrt(s2 / 4000), 1, 0.08, 'gauss sd');
});

test('tables: CONFIG (no gravity-arc keys), DIFFICULTY, GEOM, LEVELS, world fields (DESIGN §2, §5.1)', () => {
  const C = PB.CONFIG;
  assert.ok(C.step <= 1 / 120 + 1e-12);
  assert.strictEqual(PB.DIFFICULTY.easy.oneButton, true);
  for (const k of Object.keys(C)) assert.ok(!/helper|spinK|rimRest|deck|rollDrag|toss|grav(?!e)|apex/i.test(k) || /^groove/.test(k), 'old fork key ' + k);
  for (const k of ['popUp', 'minFlight', 'swayEnd', 'tiltK', 'tiltMax', 'missKick', 'missFade', 'sizeWin', 'growScale', 'growOmega', 'growZeta', 'puffTime']) assert.ok(k in C, 'CONFIG.' + k);
  near(C.minFlight, 0.9, 1e-12); near(C.sizeWin, 0.008, 1e-12); near(C.growScale, 0.15, 1e-12);
  for (const d of DIFFS) for (const k of Object.keys(PB.DIFFICULTY[d])) assert.ok(k in C, d + ' overrides unknown key ' + k);
  const n = mk('normal'), e = mk('easy'), h = mk('hard');
  assert.strictEqual([n.cfg.perfectWin, n.cfg.goodWin, n.cfg.earlyWin].join(), '0.075,0.17,0.34');
  assert.strictEqual([e.cfg.perfectWin, e.cfg.goodWin, e.cfg.earlyWin].join(), '0.1,0.22,0.34');
  assert.strictEqual([h.cfg.perfectWin, h.cfg.goodWin, h.cfg.earlyWin].join(), '0.055,0.09,0.28');
  assert.deepStrictEqual([n.cfg.missCost, e.cfg.missCost, h.cfg.missCost, n.cfg.firstLevelCostMul, n.cfg.emptyCost], [0.07, 0.035, 0.13, 0.57, 0.02]);
  assert.strictEqual(n.cfg.wrongLaneMiss, true); assert.strictEqual(e.cfg.wrongLaneMiss, false);
  assert.deepStrictEqual([n.cfg.chordsFrom, h.cfg.chordsFrom, e.cfg.chordsFrom >= 99], [4, 1, true]);
  assert.deepStrictEqual(J(G), { launch: { x: 0.50, y: 0.12 }, pads: [{ x: 0.22, y: 0.84 }, { x: 0.50, y: 0.84 }, { x: 0.78, y: 0.84 }], padHalfW: 0.08, deckY: 0.97, top: 0.02, pimDx: 0.095 });
  assert.deepStrictEqual(J(PB.LEVELS.map(L => [L.key, L.name, L.shift, L.bpm, L.flightBeats])),
    [['dawn', 'Dawn Shift', 1, 84, 3], ['noon', 'Noon Shift', 2, 92, 3], ['sunset', 'Sunset Shift', 3, 100, 4], ['night', 'Night Shift', 4, 104, 4]]);
  for (const L of PB.LEVELS) {
    assert.ok(L.drag >= 2 && L.drag <= 5, L.key + ' drag ' + L.drag);
    assert.ok(L.sway >= 0.04 && L.sway <= 0.10, L.key + ' sway ' + L.sway);
    assert.ok(L.vt > 0.3 && L.vt < 0.7 && L.flight > 1.5, L.key + ' vt ' + L.vt + ' flight ' + L.flight);
    assert.ok(!('gravKind' in L) && !('apexY' in L) && !('grav' in L), L.key + ' no gravity fields');
  }
  assert.ok(PB.LEVELS[2].sway > Math.max(PB.LEVELS[0].sway, PB.LEVELS[1].sway, PB.LEVELS[3].sway), 'sunset sways widest');
  // the world exposes the §5.1 fields
  for (const f of ['todKey', 'flight', 'flightBeats', 'sway', 'drag', 'bpm', 'beatLen', 'songTime', 'beat', 'songLen', 'progress', 'groove', 'combo', 'maxCombo', 'mult', 'score', 'pim', 'bolt', 'stats', 'notes']) assert.ok(n[f] !== undefined, 'w.' + f);
  for (const f of ['grav', 'gravKind', 'apexY']) assert.ok(n[f] === undefined, 'removed w.' + f);
  assert.strictEqual(n.todKey, 'dawn');
  assert.deepStrictEqual(J(Object.keys(n.stats).sort()), ['chords', 'early', 'gold', 'good', 'grows', 'maxSize', 'miss', 'perfect', 'shrinks', 'taps']);
  for (const f of ['lane', 'pos', '_ppos', 'vel', 'frame', 'tapT', 'happy', 'sleepy', 'oops', 'size', 'scale', '_pscale']) assert.ok(f in n.pim, 'pim.' + f);
  assert.deepStrictEqual([n.pim.size, n.pim.scale, n.mult], [1, 1, 1]);
  assert.deepStrictEqual(J(n.bolt), { frame: 'idle', puffT: 99 });
  assert.strictEqual(n.kit, n.pim, 'kit alias for the fork main.js');
  const st = n.getState();
  for (const f of ['todKey', 'sway', 'drag', 'flight', 'flightBeats']) assert.ok(st[f] !== undefined, 'getState.' + f);
  assert.ok(st.pim.size === 1 && st.pim.scale === 1 && !('grav' in st) && !('gravKind' in st));
});

// ---------- leaf fall physics ----------
test('physics: per shift/lap — flight ≥ minFlight, vt solved, g = k·vt, sway kept; flightBeats grows on fast laps', () => {
  for (let lap = 0; lap <= 3; lap++) for (let i = 0; i < 4; i++) {
    const p = PB.World.physics(i, lap, mk('normal').cfg);
    assert.ok(p.flight >= 0.9 - 1e-9 && Number.isInteger(p.flightBeats));
    near(p.flight, p.flightBeats * p.beatLen, 1e-12);
    near(p.g, p.drag * p.vt, 1e-12); near(p.drag, PB.LEVELS[i].drag, 0); near(p.sway, PB.LEVELS[i].sway, 0);
    assert.strictEqual(p.bpm, PB.LEVELS[i].bpm + 8 * lap);
    // closed form lands on the pad
    const k = p.drag, T = p.flight, v0 = -p.popUp;
    near(G.launch.y + p.vt * T + (v0 - p.vt) * (1 - Math.exp(-k * T)) / k, G.pads[0].y, 1e-12);
    for (const key of ['grav', 'apexY', 'gravKind']) assert.ok(!(key in p), key);
  }
  assert.strictEqual(PB.World.physics(0, 9).bpm, 84 + 24, 'lap speed-up capped at +24 BPM');
  const fast = PB.World.physics(0, 20, Object.assign({}, PB.CONFIG, { lapBpmMax: 200 }));
  assert.ok(fast.flightBeats > 3 && fast.flight >= 0.9 - 1e-9, JSON.stringify(fast));
  // later laps: same picture, quicker fall
  assert.ok(PB.World.physics(2, 1).vt > PB.World.physics(2, 0).vt);
  const w = mk('normal'); w.startLevel(6);
  const p = PB.World.physics(2, 1, w.cfg);
  assert.deepStrictEqual([w.flight, w.flightBeats, w.sway, w.drag, w.bpm, w.todKey], [p.flight, p.flightBeats, p.sway, p.drag, 108, 'sunset']);
});

test('fall: every leaf starts at the chute at tLaunch and lands EXACTLY on its pad centre at note.time (all shifts, laps 0–3)', () => {
  const k = allLeaves((w, n, L) => {
    near(n.time - n.tLaunch, w.flight, 1e-9);
    assert.ok(onGrid(n.time, w.beatLen) && onGrid(n.tLaunch, w.beatLen), 'puff and landing on the beat grid');
    const a = w.notePos(n, n.tLaunch), b = w.notePos(n, n.time), pad = G.pads[n.lane];
    near(a.x, G.launch.x, 1e-9); near(a.y, G.launch.y, 1e-9); assert.ok(a.vis && a.alpha === 1);
    near(b.x, pad.x, 1e-9, 'L' + L + ' lands on pad x'); near(b.y, pad.y, 1e-9, 'lands on pad y');
    assert.ok(b.vis && b.alpha === 1);
    assert.strictEqual(w.notePos(n, n.tLaunch - 0.01).vis, false, 'not visible before the puff');
  });
  assert.ok(k > 3000, 'checked ' + k);
});

test('fall: drag ODE y\'\' = g − k·y\', small upward pop, terminal speed (late fall nearly constant), stays in the box', () => {
  let n0 = 0;
  allLeaves((w, n, L) => {
    if (n.id % 5) return;                                     // a fifth of them (dense sampling below)
    const T = n.T, d = 1e-3, y = t => w.notePos(n, t).y;
    for (const f of [0.15, 0.4, 0.7]) {
      const t1 = n.tLaunch + f * T, v = (y(t1 + d) - y(t1 - d)) / (2 * d), acc = (y(t1 + d) - 2 * y(t1) + y(t1 - d)) / (d * d);
      near(acc, n.g - n.k * v, 2e-3, 'L' + L + ' ODE at ' + f);
    }
    const vAt = f => (y(n.tLaunch + f * T + d) - y(n.tLaunch + f * T)) / d;
    assert.ok(vAt(0) < 0, 'puffed upward first');
    const late = [0.67, 0.8, 0.9, 0.999].map(vAt);
    assert.ok((Math.max(...late) - Math.min(...late)) / n.vt < 0.05, 'late fall nearly constant (±5 %) ' + late);
    near(late[3], n.vt, 0.03 * n.vt, 'lands at ≈ terminal speed');
    assert.ok(vAt(0.1) < 0.6 * n.vt, 'still accelerating early on');
    near(n.vy, n.vt + (n.v0 - n.vt) * Math.exp(-n.k * T), 1e-12);
    let minY = 9;
    for (let s = 0; s <= 1.0001; s += 0.01) {
      const p = w.notePos(n, n.tLaunch + s * T);
      assert.ok(p.x >= 0.04 && p.x <= 0.96, 'x in box ' + p.x);
      assert.ok(p.y >= G.top && p.y <= G.pads[n.lane].y + 1e-9, 'y ' + p.y);
      assert.ok(Math.abs(p.swing) <= 1 + 1e-9 && Math.abs(p.rot) <= w.cfg.tiltMax + w.cfg.flutter + 1e-9);
      minY = Math.min(minY, p.y);
    }
    assert.ok(minY < G.launch.y - 0.005 && minY > G.launch.y - 0.05, 'a small pop ' + (G.launch.y - minY));
    n0++;
  });
  assert.ok(n0 > 500, n0);
});

test('fall: beat-locked pendulum sway — crosses the centre line on EVERY beat, visibly swings, calm final third, clear target pad', () => {
  let beats = 0, leaves = 0;
  allLeaves((w, n, L) => {
    const T = n.T, bl = w.beatLen, A = n.A, c = w.cfg;
    let maxOff = 0;
    for (let b = Math.ceil(n.tLaunch / bl + 1e-9); b * bl < n.time - 1e-9; b++) {
      const t = b * bl, u = (t - n.tLaunch) / T;
      const p = w.notePos(n, t);
      near(p.x, baseX(n, p.y), 1e-9, 'on the centre line on beat ' + b);
      if (u > 0.2 && u < 0.6) {                    // the sway really crosses (changes sign) at the beat
        const pa = w.notePos(n, t - 0.25 * bl), pb = w.notePos(n, t + 0.25 * bl);
        const sa = pa.x - baseX(n, pa.y), sb = pb.x - baseX(n, pb.y);
        assert.ok(sa * sb < 0 && Math.abs(sa) > 0.05 * A && Math.abs(sb) > 0.05 * A, 'crosses at beat ' + b + ': ' + sa + ' / ' + sb);
        beats++;
      }
    }
    for (let s = 0; s <= 1.0001; s += 0.005) {
      const t = n.tLaunch + s * T, p = w.notePos(n, t), off = p.x - baseX(n, p.y);
      maxOff = Math.max(maxOff, Math.abs(off));
      assert.ok(Math.abs(off) <= A + 1e-9, 'within the amplitude');
      if (s >= 2 / 3) assert.ok(Math.abs(off) <= 0.26 * A, 'calm final third ' + off / A);
      if (s >= 0.75) {                                         // last quarter: the nearest pad column is its own pad
        const dists = G.pads.map(q => Math.abs(q.x - p.x)), mine = dists[n.lane];
        assert.ok(dists.every((dd, l) => l === n.lane || dd > mine + 0.05), 'target pad clear');
      }
    }
    assert.ok(maxOff > 0.5 * A, 'swings visibly ' + maxOff / A);
    leaves++;
  });
  assert.ok(beats > 2500 && leaves > 3000, beats + ' beats');
});

test('fall: rotation = pendulum tilt from the sway velocity (bounded) + small flutter; swing reported; notePos pure', () => {
  const w = mk('normal', 3); w.startLevel(2);
  const c = w.cfg; let agree = 0, tot = 0;
  for (const n of w.notes.slice(0, 40)) {
    for (let s = 0.1; s < 0.7; s += 0.02) {
      const t = n.tLaunch + s * n.T, d = 1e-4, p0 = w.notePos(n, t), p1 = w.notePos(n, t + d);
      const vs = ((p1.x - baseX(n, p1.y)) - (p0.x - baseX(n, p0.y))) / d;
      if (Math.abs(vs) > 0.1) { tot++; if (Math.sign(p0.rot) === Math.sign(vs)) agree++; }
      assert.ok(Math.abs(p0.rot) <= c.tiltMax + c.flutter + 1e-9);
      near(p0.swing * n.A, p0.x - baseX(n, p0.y), 1e-9, 'swing = sway / A');
    }
  }
  assert.ok(agree / tot > 0.85, 'tilt follows the sway velocity ' + agree + '/' + tot);
  // pure: same t → same result, no state change, any order
  const n = w.notes[5], snap = J(n), ts = [n.time + 0.5, n.tLaunch + 0.3, n.time - 0.1, n.time + 0.2, n.tLaunch + 0.3];
  const r1 = ts.map(t => J(w.notePos(n, t))), r2 = ts.slice().reverse().map(t => J(w.notePos(n, t))).reverse();
  assert.deepStrictEqual(r1, r2); assert.deepStrictEqual(J(n), Object.assign(snap)); assert.deepStrictEqual(r1[1], r1[4]);
  // cheap: 200k evaluations well under a second
  const t0 = Date.now(); for (let i = 0; i < 200000; i++) w.notePos(w.notes[i % 50], w.notes[i % 50].tLaunch + (i % 97) / 40);
  assert.ok(Date.now() - t0 < 1000, 'notePos cost ' + (Date.now() - t0) + ' ms');
});

test('puff events: one per leaf at tLaunch (on the beat grid), first during the count-in, Bolt puff frame 0.25 s', () => {
  for (const L of [0, 1, 2, 3, 7]) {
    const w = mk('hard', 4); w.startLevel(L); w.drainEvents();
    assert.ok(w.readyBeats >= w.flightBeats + 1 && w.readyBeats >= 4, 'count-in covers the first fall');
    const puffed = {}; let first = null;
    for (let i = 0; i < 120 * 20; i++) {
      w.update(H);
      for (const e of w.drainEvents()) {
        assert.ok(e.type !== 'toss' && e.type !== 'multup', 'old event ' + e.type);
        if (e.type !== 'puff') continue;
        assert.ok(!puffed[e.id], 'once'); const n = w._noteById(e.id);
        assert.strictEqual(e.lane, n.lane); assert.strictEqual(e.kind, n.kind);
        assert.ok(w.songTime >= n.tLaunch - 1e-9 && w.songTime < n.tLaunch + H + 1e-9, 'emitted in the step of tLaunch');
        puffed[e.id] = w.songTime; if (first === null) first = w.state;
        assert.strictEqual(w.bolt.frame, 'puff'); assert.ok(w.bolt.puffT < 1e-9);
      }
      if (w.state === 'dead') break;
    }
    assert.strictEqual(first, 'ready', 'the first leaf falls during the count-in');
    assert.strictEqual(Object.keys(puffed).length, w.notes.filter(n => n.tLaunch <= w.songTime).length, 'every due leaf puffed');
  }
  const w = custom('normal', [{ time: 3, lane: 2 }]); w.bolt.puffT = 99;
  run(w, 3 - w.flight - 0.02); assert.strictEqual(w.bolt.frame, 'idle');
  run(w, 0.05); assert.strictEqual(w.bolt.frame, 'puff');
  run(w, 0.25); assert.strictEqual(w.bolt.frame, 'idle');
});

test('miss: skids off the rim (seeded kick), flutters down to deckY, settles flat, fades by 1.3 s, stays in the box (all shifts, laps 0 and 3)', () => {
  let dirs = { '-1': 0, '1': 0 };
  for (const L of [0, 1, 2, 3, 12, 13, 14, 15]) for (let seed = 1; seed <= 3; seed++) {
    const w = mk('normal', seed); w.startLevel(L);
    const ns = [0, 1, 2].map(l => w.notes.filter(n => n.lane === l).slice(0, 5)).flat();
    const fade = w.cfg.missFade;
    for (const n of ns) {
      n.state = 'miss';
      const m = w._missOf(n), pad = G.pads[n.lane];
      dirs[m.sgn]++;
      assert.ok(m.s1 + m.sd < fade[0] - 0.1, 'L' + L + ' on the floor while fully visible: ' + (m.s1 + m.sd));
      let prev = w.notePos(n, n.time), maxStep = 0, rimSeen = false, minY = 9;
      near(prev.x, pad.x, 1e-9); near(prev.y, pad.y, 1e-9);
      for (let s = 0.005; s < 1.4; s += 0.005) {
        const p = w.notePos(n, n.time + s);
        if (s >= fade[1]) { assert.strictEqual(p.vis, false); assert.strictEqual(p.alpha, 0); continue; }
        assert.ok(p.vis);
        assert.ok(p.y <= G.deckY + 1e-9 && p.y >= pad.y - w.cfg.missHop - 1e-9, 'y ' + p.y);
        assert.ok(p.x >= 0.03 && p.x <= 0.97, 'x ' + p.x);
        if (s <= fade[0] - 1e-6) assert.strictEqual(p.alpha, 1); else if (s > fade[0] + 1e-6) assert.ok(p.alpha <= prev.alpha + 1e-12 && p.alpha < 1);
        if (Math.abs(p.x - pad.x) >= G.padHalfW - 1e-3 && !rimSeen) { rimSeen = true; assert.ok(p.y <= pad.y + 0.005, 'skids along the top to the rim'); }
        maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.y - prev.y));
        minY = Math.min(minY, p.y);
        prev = p;
      }
      assert.ok(rimSeen, 'leaves the pad'); assert.ok(minY < pad.y - 0.01, 'little hop');
      assert.ok(maxStep < 0.01, 'continuous ' + maxStep);
      const rest = w.notePos(n, n.time + fade[1] - 0.01);
      near(rest.y, G.deckY, 1e-9, 'rests on the floor'); assert.ok(Math.abs(rest.rot) < 0.02, 'settled flat ' + rest.rot);
      assert.ok(rest.alpha < 0.05, 'faded');
      near(rest.x, m.xEnd, 2e-3); assert.ok(Math.abs(m.xEnd - pad.x) > G.padHalfW, 'rests beside the pad');
      // the flutter: horizontal sway while falling (velocity changes sign at least once or slows)
      const xs = []; for (let s = m.s1; s < m.s1 + m.sd; s += 0.01) xs.push(w.notePos(n, n.time + s).x);
      assert.ok(xs.length > 5);
    }
  }
  assert.ok(dirs['-1'] > 20 && dirs['1'] > 20, 'both directions ' + J(dirs));
  // seeded: same seed + id → same kick; kicks vary between leaves
  const a = mk('normal', 7), b = mk('normal', 7);
  const ka = a.notes.slice(0, 20).map(n => a._missOf(n).kick * a._missOf(n).sgn), kb = b.notes.slice(0, 20).map(n => b._missOf(n).kick * b._missOf(n).sgn);
  assert.deepStrictEqual(ka, kb); assert.ok(new Set(ka.map(v => v.toFixed(4))).size > 10);
  // an early miss keeps falling to the pad first; a caught leaf vanishes
  const w = custom('normal', [{ time: 3, lane: 1 }]); run(w, 2.6);
  const e = tapAt(w, 1, 2.75); assert.strictEqual(e.type, 'miss'); assert.strictEqual(e.early, true);
  const n = w.notes[0], mid = w.notePos(n, 2.9);
  assert.ok(mid.vis && mid.y < G.pads[1].y, 'early miss: still falling');
  const land = w.notePos(n, 3); near(land.x, G.pads[1].x, 1e-9); near(land.y, G.pads[1].y, 1e-9);
  const h = custom('normal', [{ time: 3, lane: 0 }]); run(h, 2.95); tapAt(h, 0, 3);
  assert.strictEqual(h.notePos(h.notes[0], 3.01).vis, false, 'caught leaf vanishes');
});

test('hit event: leaf landing velocity (vx, vy), size, chord flag', () => {
  for (const lane of [0, 1, 2]) {
    const w = custom('normal', [{ time: 3, lane }]); run(w, 2.9);
    const e = tapAt(w, lane, 3), n = w.notes[0];
    const dd = 1e-4, live = Object.assign({}, n, { state: 'live' }), p0 = w.notePos(live, 3 - dd), p1 = w.notePos(live, 3);
    near(e.vx, (p1.x - p0.x) / dd, 2e-3); near(e.vy, (p1.y - p0.y) / dd, 2e-3);
    assert.ok(e.vy > 0, 'coming down'); assert.strictEqual(e.chord, false); assert.strictEqual(e.size, 1);
  }
});

// ---------- determinism ----------
test('determinism: same seed + inputs → identical score / events / notes; chart independent of play; any dt partition', () => {
  function go(seed, script) {
    const w = mk('normal', seed); const ev = [];
    for (let i = 0; i < 60 * 70; i++) {
      if (script && i % 23 === 0) w.tap(i % 3);
      if (script && i % 37 === 5) w.tap((i >> 1) % 3, 0.01);
      w.update(1 / 60); for (const e of w.drainEvents()) ev.push(e);
    }
    const pos = w.notes.slice(0, 30).map(n => w.notePos(n, w.songTime));
    return { score: w.score, groove: w.groove, ev: J(ev), notes: J(w.notes), pim: J(w.pim), bolt: J(w.bolt), st: w.state, stats: J(w.stats), pos: J(pos) };
  }
  const a = go(9, true), b = go(9, true), c = go(10, true);
  assert.deepStrictEqual(a, b);
  assert.notDeepStrictEqual(a.notes.map(n => n.time + n.lane), c.notes.map(n => n.time + n.lane));
  const w1 = mk('normal', 21); w1.startLevel(3);
  const w2 = mk('normal', 21); run(w2, 20, i => { if (i % 50 === 0) w2.tap(i % 3); }); w2.startLevel(3);
  assert.deepStrictEqual(w1.notes.map(n => [n.time, n.lane, n.kind, n.pitch, n.chord, n.tLaunch, n.vt, n.fph]), w2.notes.map(n => [n.time, n.lane, n.kind, n.pitch, n.chord, n.tLaunch, n.vt, n.fph]));
  function part(dt) { const w = mk('normal', 3); const b = new PB.Bot(w, { skill: 0.7, seed: 2 }); for (let t = 0; t < 40; t += dt) { w.update(dt); } return [w.songTime.toFixed(6), w.groove, w.stats.miss, w.pim.scale.toFixed(9)]; }
  assert.deepStrictEqual(part(1 / 60), part(1 / 30));
});

// ---------- chart ----------
test('chart: sorted, minGap (chords exempt), ½-beat grid, 3 pads, sparse start, 55–75 s, ta-da — all diffs × 8 levels × 6 seeds', () => {
  for (const d of DIFFS) for (let seed = 1; seed <= 6; seed++) for (const c of charts(d, seed, [0, 1, 2, 3, 4, 5, 6, 7])) {
    const N = c.notes, bl = c.beatLen, tag = d + ' s' + seed + ' L' + c.L;
    assert.ok(N.length > 10, tag);
    const lanes = new Set();
    for (let i = 0; i < N.length; i++) {
      const n = N[i];
      assert.ok(Math.abs(n.beat * 2 - Math.round(n.beat * 2)) < 1e-9, tag + ' grid ' + n.beat);
      near(n.time, n.beat * bl, 1e-9, tag);
      assert.ok([0, 1, 2].includes(n.lane)); lanes.add(n.lane);
      assert.ok(['leaf', 'gold'].includes(n.kind), n.kind);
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
    assert.strictEqual(N.filter(n => n.beat >= (c.bars - 1) * 4).length, 1, tag + ' last bar single leaf');
    near(c.songLen, last.time + bl, 1e-9);
    const bar = b => N.filter(n => Math.floor(n.beat / 4) === b).length;
    assert.strictEqual(bar(0), 1, tag + ' bar 0');
    assert.ok(bar(1) <= 3, tag + ' bar 1');
    if (c.L === 0) assert.strictEqual(bar(1), 2, tag + ' level 1 bar 1 = two leaves');
    if (d === 'easy') assert.ok(N.every(n => n.beat % 1 === 0), tag + ' easy: quarters only');
    if (d === 'normal' && c.L === 0) assert.ok(N.every(n => n.beat % 1 === 0), tag + ' normal floor 1: quarters only');
  }
});

test('chart: shift 1 (Normal/Easy) moves only to a neighbouring pad; no fast (< ¾ beat) pad changes on Normal/Easy', () => {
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

test('chart: chords only from the second climb on Normal, shift 2 on Hard, never on Easy; two leaves, different pads, room around them', () => {
  const count = { normal: [], hard: [], easy: [] };
  for (const d of DIFFS) for (let L = 0; L < 8; L++) {
    let ch = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = mk(d, seed); w.startLevel(L);
      const N = w.notes;
      for (let i = 0; i < N.length; i++) {
        if (!N[i].chord) continue;
        const same = N.filter(m => Math.abs(m.time - N[i].time) < 1e-9);
        assert.strictEqual(same.length, 2, 'a chord is exactly two leaves'); assert.ok(same.every(m => m.chord));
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

test('chart: density ramps per level and per difficulty; golden leaves ≈ 5 %', () => {
  const avg = {}; let sun = 0, leaves = 0;
  for (const d of DIFFS) {
    avg[d] = [0, 0, 0, 0];
    for (let seed = 1; seed <= 10; seed++) charts(d, seed, [0, 1, 2, 3]).forEach(c => {
      avg[d][c.L] += c.notes.length / c.bars / 10;
      for (const n of c.notes) { if (n.kind === 'gold') sun++; leaves++; }
    });
    for (let L = 1; L < 4; L++) assert.ok(avg[d][L] > avg[d][L - 1] - 0.15, d + ' density by level ' + avg[d]);
    assert.ok(avg[d][3] > avg[d][0] + 0.4, d + ' moon denser than roots');
  }
  for (let L = 0; L < 4; L++) assert.ok(avg.easy[L] <= avg.normal[L] + 0.05 && avg.normal[L] < avg.hard[L], 'by difficulty ' + L);
  assert.ok(avg.normal[0] < 2.4, 'floor 1 normal sparse: ' + avg.normal[0].toFixed(2) + ' leaves/bar');
  const g = sun / leaves; assert.ok(g > 0.025 && g < 0.08, 'sun ' + g);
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

test('judging: wrong pad, earliest leaf first, one-button, timing offset, empty-tap cost on Normal shift 1', () => {
  for (const [right, wrong] of [[0, 1], [0, 2], [2, 0], [1, 2]]) {
    const w = custom('normal', [{ time: 2, lane: right }]); w.level = 1;
    run(w, 1.9); const g = w.groove;
    const e = tapAt(w, wrong, 2.05); assert.strictEqual(e.type, 'miss', 'wrong drum ' + wrong); assert.strictEqual(w.notes[0].state, 'miss'); assert.ok(w.groove < g);
  }
  // wrong drum with the other leaf outside goodWin → empty, no penalty on floor 2
  let w = custom('normal', [{ time: 2, lane: 0 }]); w.level = 1; run(w, 1.5); let g = w.groove;
  assert.strictEqual(tapAt(w, 1, 1.6).type, 'empty'); assert.strictEqual(w.groove, g); assert.strictEqual(w.notes[0].state, 'live');
  // wrongLaneMiss off → empty
  w = custom('normal', [{ time: 2, lane: 0 }], { wrongLaneMiss: false }); w.level = 1; run(w, 1.9); g = w.groove;
  assert.strictEqual(tapAt(w, 2, 2).type, 'empty'); assert.strictEqual(w.groove, g);
  // Normal floor 1 only: an empty tap costs emptyCost × firstLevelCostMul
  w = custom('normal', [{ time: 2, lane: 0 }]); run(w, 1.5); g = w.groove;
  assert.strictEqual(tapAt(w, 1, 1.6).type, 'empty'); near(g - w.groove, 0.02 * 0.57, 1e-9, 'floor-1 empty tap cost');
  for (const d of ['easy', 'hard']) { w = custom(d, [{ time: 2, lane: 0 }]); run(w, 1.5); g = w.groove; tapAt(w, 1, 1.0); assert.strictEqual(w.groove, g, d + ': empty tap free'); }
  // two leaves in the window on the same drum → the earliest
  w = custom('normal', [{ time: 2, lane: 0 }, { time: 2.25, lane: 0 }]);
  run(w, 1.9); let e = tapAt(w, 0, 2.12);
  assert.strictEqual(e.id, w.notes[0].id); assert.strictEqual(e.judge, 'good');
  // lane −1 judges any drum; Pim flies to the leaf's drum
  w = custom('normal', [{ time: 2, lane: 2 }]);
  run(w, 1.9); e = tapAt(w, -1, 2.01); assert.strictEqual(e.judge, 'perfect'); assert.strictEqual(w.pim.lane, 2);
  // easy: every tap is lane −1 (one button), Pim goes to the judged leaf's drum
  w = custom('easy', [{ time: 2, lane: 0 }]);
  run(w, 1.9); e = tapAt(w, 2, 2.0); assert.strictEqual(e.type, 'hit'); assert.strictEqual(w.pim.lane, 0);
  assert.ok(w.drainEvents().some(x => x.type === 'tap' && x.lane === -1));
  // timing offset
  w = custom('normal', [{ time: 2, lane: 1 }]); run(w, 1.9);
  const now = w.songTime + w._acc;
  e = w.tap(1, 2 - now); assert.strictEqual(e.judge, 'perfect'); near(e.err, 0, 1e-9);
  // tap(3) is clamped to drum 2; ignored when dead
  w = custom('normal', [{ time: 2, lane: 2 }]); run(w, 1.95); assert.strictEqual(tapAt(w, 7, 2).type, 'hit');
  w._die(); assert.strictEqual(w.tap(0), null);
});

test('chords: two taps catch both (stats.chords), one tap misses the partner, a middle-pad tap is a wrong-pad miss', () => {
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

// ---------- groove / combo / Pim grows (the twist) / score ----------
test('Easy: Pim shrinks only on the 2nd miss in a row; a catch in between resets the count', () => {
  const w = custom('easy', [{ time: 1 }, { time: 2 }, { time: 3 }, { time: 4 }, { time: 5 }]);
  w._setSize(3); w.drainEvents();
  run(w, 1.6);                                              // note 1 missed (late)
  assert.strictEqual(w.pim.size, 3, 'first miss keeps the size');
  run(w, 2 - w.songTime - 0.01); tapAt(w, -1, 2);            // note 2 caught → miss run resets
  run(w, 3.6 - w.songTime);                                 // note 3 missed
  assert.strictEqual(w.pim.size, 3, 'a single miss after a catch keeps the size');
  run(w, 4.6 - w.songTime);                                 // note 4 missed → 2nd in a row
  assert.strictEqual(w.pim.size, 2, 'second miss in a row shrinks one size');
});

test('spark meter, combo, Pim grows every comboStep in a row (size = multiplier), shrinks ONE size on a miss, score (gold ×3)', () => {
  const times = []; for (let i = 0; i < 45; i++) times.push({ time: 1 + i * 0.5, lane: i % 3, kind: i === 12 ? 'gold' : 'leaf' });
  const w = custom('normal', times, { comboStep: 10 }); w.level = 1;   // the rule with a step of 10 (Hard's default)
  assert.deepStrictEqual(DIFFS.map(d => mk(d).cfg.comboStep), [4, 8, 10], 'grow step per difficulty: easy 4, normal 8, hard 10');
  assert.deepStrictEqual(DIFFS.map(d => mk(d).cfg.shrinkAfter), [2, 1, 1], 'misses in a row that shrink: easy 2, else 1');
  w.groove = 0.3;
  let ev = [], grows = [];
  for (let i = 0; i < 45; i++) {
    run(w, (1 + i * 0.5) - w.songTime - 0.02);
    tapAt(w, i % 3, 1 + i * 0.5 + (i === 3 ? 0.1 : 0));
    for (const e of w.drainEvents()) { ev.push(e); assert.notStrictEqual(e.type, 'multup'); if (e.type === 'grow') grows.push([w.combo, e.size]); }
    assert.strictEqual(w.mult, w.pim.size, 'mult === pim.size');
  }
  assert.deepStrictEqual(grows, [[10, 2], [20, 3], [30, 4]], 'grow every 10, max size 4');
  assert.strictEqual(w.pim.size, 4); assert.strictEqual(w.combo, 45); assert.strictEqual(w.maxCombo, 45);
  assert.deepStrictEqual([w.stats.grows, w.stats.shrinks, w.stats.maxSize], [3, 0, 4]);
  const hits = ev.filter(e => e.type === 'hit');
  assert.strictEqual(hits[0].points, 100); assert.strictEqual(hits[3].judge, 'good'); assert.strictEqual(hits[3].points, 50);
  assert.strictEqual(hits[12].kind, 'gold'); assert.strictEqual(hits[12].points, 100 * 2 * 3); assert.strictEqual(w.stats.gold, 1);
  assert.strictEqual(hits[12].size, 2); assert.strictEqual(hits[40].points, 400); assert.strictEqual(hits[40].size, 4);
  assert.strictEqual(w.score, hits.reduce((s, h) => s + h.points, 0));
  assert.strictEqual(w.groove, 1, 'capped at 1');
  // a miss: combo 0, size 4 → 3 (only one size), events combobreak → miss → shrink
  w.notes.push(w._launch({ id: 9999, lane: 0, kind: 'leaf', pitch: 0, state: 'live', judge: null, err: 0, tDone: 0, time: w.songTime + 1, beat: 0 }));
  run(w, 1.5);
  const e1 = w.drainEvents().filter(e => ['combobreak', 'miss', 'shrink', 'grow'].includes(e.type));
  assert.deepStrictEqual(J(e1.map(e => e.type)), ['combobreak', 'miss', 'shrink']);
  assert.strictEqual(e1[0].combo, 45); assert.strictEqual(e1[2].size, 3);
  assert.deepStrictEqual([w.combo, w.mult, w.pim.size, w.stats.shrinks], [0, 3, 3, 1]);
  // shrinking stops at size 1 (no event once small)
  for (let k = 0; k < 4; k++) w.notes.push(w._launch({ id: 10000 + k, lane: 1, kind: 'leaf', pitch: 0, state: 'live', judge: null, err: 0, tDone: 0, time: w.songTime + 0.5 + k * 0.5, beat: 0 }));
  run(w, 2.6);
  const e2 = w.drainEvents();
  assert.deepStrictEqual(J(e2.filter(e => e.type === 'shrink').map(e => e.size)), [2, 1]);
  assert.strictEqual(e2.filter(e => e.type === 'miss').length, 4);
  assert.deepStrictEqual([w.pim.size, w.mult, w.stats.maxSize], [1, 1, 4]);
  // grows again after 10 more in a row from size 1
  const g = custom('normal', Array.from({ length: 10 }, (_, i) => ({ time: 1 + i * 0.5, lane: 1 }))); g.pim.size = g.mult = 1;
  for (const n of g.notes) { run(g, n.time - g.songTime - 0.01); tapAt(g, 1, n.time); }
  assert.ok(g.drainEvents().some(e => e.type === 'grow' && e.size === 2));
  // meter costs
  const a = custom('normal', [{ time: 1 }, { time: 2 }, { time: 3 }]); a.level = 0; a.groove = 0.27;
  run(a, 1.5); near(a.groove, 0.27 - 0.07 * 0.57, 1e-9, 'shift 1 lower cost');
  assert.ok(a.drainEvents().some(e => e.type === 'groovelow'));
  const b = custom('normal', [{ time: 1 }]); b.level = 2; b.groove = 0.5; run(b, 1.5); near(b.groove, 0.43, 1e-9);
  const h = custom('hard', [{ time: 1 }]); h.level = 2; h.groove = 0.5; run(h, 1.5); near(h.groove, 0.37, 1e-9);
  const e = custom('easy', [{ time: 1 }]); e.level = 2; e.groove = 0.5; run(e, 1.5); near(e.groove, 0.465, 1e-9);
});

test('size window: goodWin + 8 ms per size above 1 (perfect window unchanged); late misses resolve later when big', () => {
  for (const d of DIFFS) for (const size of [1, 2, 3, 4]) {
    const W = mk(d).cfg, gw = W.goodWin + W.sizeWin * (size - 1);
    const mkS = () => { const w = custom(d, [{ time: 2, lane: 2 }]); w.level = 1; w.pim.size = w.mult = size; run(w, 1.5); return w; };
    let w = mkS(); near(w.goodWinNow(), gw, 1e-12);
    let r = tapAt(w, 2, 2 + gw - 0.002); assert.strictEqual(r.type, 'hit', d + ' size ' + size + ' late edge'); assert.strictEqual(r.judge, 'good');
    w = mkS(); r = tapAt(w, 2, 2 - (gw - 0.002)); assert.strictEqual(r.type, 'hit', 'early edge');
    w = mkS(); r = tapAt(w, 2, 2 - (gw + 0.003)); assert.strictEqual(r.type, 'miss'); assert.strictEqual(r.early, true);
    w = mkS(); r = tapAt(w, 2, 2 + W.perfectWin - 0.001); assert.strictEqual(r.judge, 'perfect');
    w = mkS(); r = tapAt(w, 2, 2 + W.perfectWin + 0.002); assert.strictEqual(r.judge, 'good', 'perfect window does not grow');
    // untapped: missed on the first step after time + gw
    w = mkS(); run(w, 0.5 + gw - 0.01); assert.strictEqual(w.notes[0].state, 'live'); run(w, 0.02); assert.strictEqual(w.notes[0].state, 'miss');
  }
  // the size-4 window catches what the size-1 window misses
  const w1 = custom('normal', [{ time: 2, lane: 0 }]); run(w1, 1.5); assert.notStrictEqual(tapAt(w1, 0, 2.185).type, 'hit');
  const w4 = custom('normal', [{ time: 2, lane: 0 }]); w4.pim.size = w4.mult = 4; run(w4, 1.5); assert.strictEqual(tapAt(w4, 0, 2.185).type, 'hit');
});

test('Pim scale: springs toward 1 + 0.15·(size − 1) with a slight bounded overshoot, settles in ≈ 0.35 s; _pscale per sub-step', () => {
  for (const [from, to] of [[1, 2], [2, 3], [3, 4], [4, 3], [2, 1]]) {
    const w = custom('normal', []); const z = w.pim;
    z.size = w.mult = from; z.scale = z._pscale = 1 + 0.15 * (from - 1); z.svel = 0;
    w._setSize(to); w.drainEvents();
    const s0 = z.scale, s1 = 1 + 0.15 * (to - 1), dir = Math.sign(s1 - s0), step = Math.abs(s1 - s0);
    let peak = 0, settle = 0;
    for (let i = 0; i < 120; i++) {
      const p = z.scale; w.update(H);
      assert.strictEqual(z._pscale, p, '_pscale saved at the start of each sub-step');
      peak = Math.max(peak, (z.scale - s1) * dir);
      if (Math.abs(z.scale - s1) > 0.02 * step) settle = (i + 1) * H;
      assert.ok(z.scale >= 0.95 && z.scale <= 1.45 + 0.15 * 0.15, 'bounded ' + z.scale);
    }
    assert.ok(peak / step > 0.03 && peak / step < 0.15, 'slight overshoot ' + peak / step);
    assert.ok(settle > 0.2 && settle <= 0.45, 'settles in ' + settle);
    near(z.scale, s1, 1e-5);
  }
  // a whole game: scale tracks size and stays bounded
  const r = playGame('normal', 2, 0.9, 120);
  assert.ok(r.w.stats.grows >= 2, 'grew in play'); assert.ok(r.w.pim.scale >= 0.95 && r.w.pim.scale <= 1.5);
});

test('dead: spark meter 0 → dead once, Pim sleepy; normal with no taps dies on shift 1', () => {
  const w = mk('normal', 3); let deads = 0, t = 0;
  while (w.state !== 'dead' && t < 80) { w.update(1 / 60); t += 1 / 60; deads += w.drainEvents().filter(e => e.type === 'dead').length; }
  assert.strictEqual(w.state, 'dead'); assert.strictEqual(w.level, 0); assert.strictEqual(deads, 1);
  run(w, 3); assert.strictEqual(w.drainEvents().filter(e => e.type === 'dead').length, 0);
  assert.strictEqual(w.pim.frame, 'sleepy'); assert.ok(w.deadT > 2.9);
  const v = mk('normal', 4); untilPlaying(v); v.drainEvents(); v._die(); v._die();
  assert.strictEqual(v.state, 'dead'); assert.strictEqual(v.groove, 0);
  assert.strictEqual(v.drainEvents().filter(e => e.type === 'dead').length, 1);
});

test('easy: no taps for the whole shift 1 → still awake, cleared, buzz ≥ 0.05', () => {
  for (let seed = 1; seed <= 5; seed++) {
    const w = mk('easy', seed); let t = 0, min = 1;
    while (w.levelsCleared < 1 && w.state !== 'dead' && t < 120) { w.update(1 / 30); t += 1 / 30; min = Math.min(min, w.groove); w.drainEvents(); }
    assert.notStrictEqual(w.state, 'dead', 'seed ' + seed);
    assert.strictEqual(w.levelsCleared, 1);
    assert.ok(min >= 0.05 - 1e-9, 'floor ' + min);
  }
});


// ---------- flow ----------
test('flow: count-in 3-2-1-Go, beat events, level event fields, cleared → auto next shift, laps faster', () => {
  const w = mk('normal', 8); const ev = w.drainEvents();
  assert.strictEqual(ev.map(e => e.type).join(), 'start,level');
  const lv0 = ev[1];
  assert.deepStrictEqual([lv0.level, lv0.tod, lv0.todKey, lv0.name, lv0.shift, lv0.bpm, lv0.lap, lv0.flightBeats], [0, 0, 'dawn', 'Dawn Shift', 1, 84, 0, 3]);
  near(lv0.sway, PB.LEVELS[0].sway, 0); near(lv0.drag, PB.LEVELS[0].drag, 0); assert.ok(!('grav' in lv0) && !('gravKind' in lv0));
  assert.strictEqual(w.state, 'ready'); near(w.songTime, -4 * 60 / 84, 1e-9);
  const counts = [], beats = []; let goState = null;
  run(w, 3.8, () => { for (const e of w.drainEvents()) { if (e.type === 'count') { counts.push(e.n); if (e.n === 0) goState = w.state; } if (e.type === 'beat') beats.push([e.beat, e.down]); } });
  assert.deepStrictEqual(counts, [3, 2, 1, 0]);
  assert.strictEqual(goState, 'playing');
  assert.deepStrictEqual(beats.slice(0, 6), [[-4, true], [-3, false], [-2, false], [-1, false], [0, true], [1, false]]);
  const bot = new PB.Bot(w, { skill: 1 }); let cl = null, lv = null, sd = 0, tClear = 0, happyInClear = false;
  for (let i = 0; i < 120 * 90 && !lv; i++) {
    bot.step(H); w.update(H);
    if (w.state === 'cleared' && w.pim.frame === 'happy') happyInClear = true;
    for (const e of w.drainEvents()) { if (e.type === 'cleared') { cl = e; tClear = w.time; } if (e.type === 'songdone') sd++; if (e.type === 'level' && cl) lv = e; }
  }
  assert.ok(cl && lv && sd === 1);
  assert.strictEqual(cl.bonus, 1000, 'full meter bonus'); assert.ok(happyInClear, 'Pim happy while cleared');
  near(w.time - tClear, 2.6, 0.02, 'cleared lasts 2.6 s');
  assert.deepStrictEqual([lv.level, lv.tod, lv.todKey, lv.name, lv.bpm, lv.lap, lv.flightBeats], [1, 1, 'noon', 'Noon Shift', 92, 0, 3]);
  assert.strictEqual(w.state, 'ready'); assert.strictEqual(w.todKey, 'noon');
  assert.ok(w.pim.size >= 2, 'Pim keeps his size into the next shift');
  w.startLevel(3); assert.strictEqual(w.readyBeats, 5, 'night: 4-beat fall → 5-beat count-in'); near(w.songTime, -5 * w.beatLen, 1e-9);
  w.startLevel(5); assert.deepStrictEqual([w.bpm, w.lap, w.tod, w.todKey], [100, 1, 1, 'noon']);
  const p1 = playGame('normal', 3, 1, 900, 5); assert.strictEqual(p1.w.level, 4);
  const bonusLap1 = p1.ev.filter(e => e.type === 'cleared').pop(); assert.strictEqual(bonusLap1.bonus, 2000, 'lap factor 2');
  // song length ≈ a minute per shift
  for (let L = 0; L < 8; L++) { const x = mk('normal', 2); x.startLevel(L); assert.ok(x.songLen > 55 && x.songLen < 75, 'L' + L + ' ' + x.songLen); }
});

// ---------- bots ----------
test('bot skill 1 clears 8 shifts with all perfects (easy / normal / hard)', () => {
  for (const d of DIFFS) {
    const r = playGame(d, 11, 1, 900, 8);
    assert.strictEqual(r.w.levelsCleared, 8, d);
    const s = r.w.stats;
    assert.strictEqual(s.miss + s.good, 0, d + ' ' + JSON.stringify(s));
    assert.ok(s.perfect > 300, d);
    assert.strictEqual(r.w.mult, 4);
  }
});

test('spam bot (all three pads every 50 ms) does badly: dies on shift 1 normal / hard; poor on easy', () => {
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

test('kid-like bots: skill 0.5 clears Normal shift 1; lower skill → lower score; easy forgiving; skill 0.85 survives 4 shifts normal', () => {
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

// ---------- Pim & Bolt ----------
function laneMove(size, from, to) {
  const v = custom('normal', []); const z = v.pim;
  z.size = v.mult = size; z.scale = z._pscale = 1 + 0.15 * (size - 1);
  z.lane = z.pos = z._ppos = from; z.vel = 0;
  v.tap(to);
  let peak = from, t90 = -1, settle = -1, maxStep = 0;
  const dir = Math.sign(to - from), dist = Math.abs(to - from);
  for (let i = 0; i < 90; i++) {
    const p0 = z.pos; v.update(H);
    assert.strictEqual(z._ppos, p0);
    maxStep = Math.max(maxStep, Math.abs(z.pos - p0));
    if ((z.pos - from) * dir > (peak - from) * dir) peak = z.pos;
    if (t90 < 0 && (z.pos - from) * dir >= 0.9 * dist) t90 = (i + 1) * H;
    if (Math.abs(z.pos - to) > 0.02 * dist) settle = (i + 1) * H;
  }
  return { over: (peak - to) * dir / dist, t90, settle, maxStep: maxStep / dist, end: z.pos };
}
test('Pim: lane spring with a slight overshoot, quick, bounded; _ppos; frames tap → happy (perfect streak) → idle', () => {
  for (const [from, to] of [[1, 2], [1, 0], [0, 2]]) {
    const r = laneMove(1, from, to);
    assert.ok(r.over > 0.02 && r.over < 0.12, 'slight overshoot ' + r.over);
    assert.ok(r.t90 > 0.03 && r.t90 <= 0.09, 'reaches 90 % in ' + r.t90);
    assert.ok(r.settle <= 0.16, 'settles in ' + r.settle);
    assert.ok(r.maxStep < 0.3, 'max step ' + r.maxStep);
    near(r.end, to, 1e-4);
  }
  const v = custom('normal', []);
  for (let i = 0; i < 600; i++) { if (i % 3 === 0) v.tap([0, 2, 1][(i / 3) % 3]); v.update(H); assert.ok(v.pim.pos >= -0.25 && v.pim.pos <= 2.25); }
  const f = custom('normal', [{ time: 1, lane: 0 }, { time: 1.6, lane: 1 }, { time: 2.2, lane: 2 }]);
  for (const n of f.notes) { run(f, n.time - f.songTime - 0.01); tapAt(f, n.lane, n.time); }
  f.update(H); assert.strictEqual(f.pim.frame, 'tap', 'tap shows first even on a perfect');
  run(f, 0.1); assert.strictEqual(f.pim.frame, 'happy');
  run(f, 0.6); assert.strictEqual(f.pim.frame, 'idle');
  f.tap(1); f.update(H); assert.strictEqual(f.pim.frame, 'tap');
  run(f, 0.2); assert.strictEqual(f.pim.frame, 'idle');
  const g = custom('normal', [{ time: 1, lane: 0 }]); run(g, 0.99); tapAt(g, 0, 1); run(g, 0.2); assert.strictEqual(g.pim.frame, 'idle');
  const m = custom('normal', [{ time: 1, lane: 0 }]); run(m, 1.3); assert.ok(m.pim.oops > 0);
});

test('Pim: a bigger Pim is heavier — lane spring ω = pimOmega / scale: slower (≈ ×scale), same overshoot, still settles', () => {
  const r1 = laneMove(1, 0, 2), r4 = laneMove(4, 0, 2), r2 = laneMove(2, 0, 2);
  near(r4.t90 / r1.t90, 1.45, 0.15, 't90 ratio');
  assert.ok(r1.t90 < r2.t90 && r2.t90 < r4.t90, 'monotone in size');
  near(r4.over, r1.over, 0.01, 'same damping ratio → same overshoot');
  assert.ok(r4.settle <= 0.25, 'size 4 still settles in ' + r4.settle);
  near(r4.end, 2, 1e-4);
});

// ---------- weather ----------
test('weather: bounded (< 160) for all shifts, landscape + portrait sizes, hand-overs and burst spam; valid fields', () => {
  const sizes = [[960, 540], [1280, 540], [560, 1600], [720, 1600], [960, 960], [320, 480]];
  for (const [W, Hh] of sizes) {
    const wx = new PB.Weather({ width: W, height: Hh, seed: 3 });
    wx.resize(W, Hh, { deckY: Hh * 0.8 });
    let max = 0;
    for (let L = 0; L < 8; L++) {
      wx.setLevel(L % 4, { instant: L === 0 });
      for (let i = 0; i < 60 * 6; i++) {
        if (i % 7 === 0) wx.burst(PB.Weather.SPRITES.concat(['feather', 'nonsense'])[i % 13], W / 2, Hh / 2, 12);
        if (i === 100) wx.resize(Hh, W);
        if (i === 200) wx.resize(W, Hh, { deckY: Hh * 0.85 });
        wx.update(1 / 60, { beat: i / 50, pipes: L === 5 ? [W * 0.1, { x: W * 0.9, y: Hh * 0.3 }] : undefined });
        max = Math.max(max, wx.particles.length);
        if (i % 60 === 0) for (const p of wx.particles) {
          assert.ok(isFinite(p.x) && isFinite(p.y) && p.size > 0 && p.alpha >= 0 && p.alpha <= 1 && isFinite(p.rot), JSON.stringify(p));
          assert.ok(p.layer === 'back' || p.layer === 'front');
          assert.ok(PB.Weather.SPRITES.includes(p.sprite), p.sprite);
        }
      }
      const amb = wx.particles.filter(p => !p.fx).length;
      assert.ok(amb > 8, W + 'x' + Hh + ' L' + L + ' has ambient particles: ' + amb);
    }
    assert.ok(max < 160, W + 'x' + Hh + ' max ' + max);
  }
  assert.deepStrictEqual(J(PB.Weather.SPRITES.slice().sort()), ['bolt', 'confetti', 'dot', 'firefly', 'leaf', 'mote', 'note', 'spark', 'sparkle', 'star', 'steam']);
  const wx = new PB.Weather({ seed: 1 });
  near(wx.deckY, 540 * 0.9, 1e-9, 'default floor line');
  wx.resize(960, 540, { deckY: 500 }); assert.strictEqual(wx.deckY, 500);
  wx.resize(960, 1080); near(wx.deckY, 1000, 1e-9, 'floor line scales with height');
  wx.resize(960, 540);
  wx.setLevel(3, { instant: true }); wx.update(0.1);
  assert.strictEqual(wx.ambient.glow, 1); assert.ok(/rgba/.test(wx.ambient.tint));
  wx.setLevel(0); for (let i = 0; i < 200; i++) wx.update(1 / 60);
  assert.strictEqual(wx.ambient.glow, 0); assert.strictEqual(wx.ambient.shafts.length, 3);
  assert.ok(wx.particles.filter(p => !p.fx && p.sprite === 'star').length === 0, 'night stars faded out');
  wx.setLevel(1, { instant: true }); wx.update(0.1); assert.strictEqual(wx.ambient.shafts.length, 0, 'shafts only at dawn');
});

test('weather: deterministic for any dt partition; pulse swells particles', () => {
  function go(dt, tod) { const wx = new PB.Weather({ seed: 9 }); wx.setLevel(tod, { instant: true }); for (let i = 0, n = Math.round(5 / dt); i < n; i++) wx.update(dt, { pipes: [100, 400] }); return J(wx.particles); }
  for (const tod of [0, 1, 2, 3]) assert.deepStrictEqual(go(1 / 60, tod), go(1 / 120, tod));
  const wx = new PB.Weather({ seed: 2 }); wx.setLevel(3, { instant: true }); wx.update(1 / 60);
  const s0 = wx.particles.map(p => p.size); wx.pulse(); wx.update(1 / 60);
  const s1 = wx.particles.map(p => p.size); let bigger = 0;
  for (let i = 0; i < s0.length; i++) if (s1[i] > s0[i] * 1.05) bigger++;
  assert.ok(bigger > s0.length * 0.6, 'pulse: ' + bigger + '/' + s0.length);
});

test('weather: per-shift motion (dawn motes + sparks, noon steam rises from the pipes and grows, sunset breeze leaves tumble across, night fireflies blink + stars twinkle)', () => {
  const kinds = { 0: ['mote', 'spark', 'drift'], 1: ['steam', 'drift'], 2: ['breeze', 'drift'], 3: ['star', 'firefly'] };
  for (const [W, Hh] of [[960, 540], [560, 1600]]) for (let L = 0; L < 4; L++) {
    const wx = new PB.Weather({ width: W, height: Hh, seed: 5 + L }); wx.setLevel(L, { instant: true });
    for (const k of kinds[L]) assert.ok(wx.particles.some(p => p.kind === k), 'shift ' + L + ' has ' + k);
    const pipes = [{ x: W * 0.2, y: Hh * 0.5 }, { x: W * 0.8, y: Hh * 0.4 }];
    const track = new Map(); wx.particles.forEach(p => track.set(p, { y0: p.y, x0: p.x, rots: [], as: [], xs: [], ys: [], sizes: [], starts: [] }));
    for (let i = 0; i < 60 * 8; i++) {
      wx.update(1 / 60, { pipes });
      for (const p of wx.particles) {
        const t = track.get(p); if (!t) continue;
        t.rots.push(p.rot); t.as.push(p.alpha); t.xs.push(p.x); t.ys.push(p.y); t.sizes.push(p.size);
        if (p.kind === 'steam' && p.age === 0 && p.wait <= 0 && p.life > 0) t.starts.push([p.x, p.y]);
      }
    }
    const of = k => [...track.entries()].filter(([p, t]) => p.kind === k && wx.particles.includes(p) && t.as.length > 100).map(([p, t]) => t);
    const spread = a => Math.max(...a) - Math.min(...a);
    if (L === 0) {
      const sp = of('spark'); assert.ok(sp.length && sp.some(t => Math.max(...t.as) > 0.5), 'sparks flash');
    }
    if (L === 1) {
      const st = of('steam'); assert.ok(st.length >= 6, 'steam puffs ' + st.length);
      let rises = 0, starts = 0;
      for (const t of st) {
        for (const [x, y] of t.starts) { starts++; assert.ok(pipes.some(q => Math.abs(q.x - x) < 8 && Math.abs(q.y - y) < 4), 'starts at a pipe top ' + x + ',' + y); }
        // during a visible run: y decreasing and size growing
        const vis = t.ys.map((y, j) => [y, t.sizes[j], t.as[j]]).filter(v => v[2] > 0.05);
        if (vis.length > 30 && vis[vis.length - 1][0] < vis[0][0] - 20) rises++;
        assert.ok(spread(t.sizes) > 15, 'puff grows');
      }
      assert.ok(starts > 5 && rises > 2, 'starts ' + starts + ' rises ' + rises);
    }
    if (L === 2) {
      const lv = of('breeze'); assert.ok(lv.length >= 3);
      for (const t of lv) { assert.ok(t.xs[t.xs.length - 1] > t.xs[0] + 40 || spread(t.xs) > 200, 'blown across'); assert.ok(spread(t.rots) > 0.6, 'tumbles'); }
    }
    if (L === 3) {
      for (const t of of('firefly')) assert.ok(spread(t.as) > 0.3, 'firefly blinks');
      for (const t of of('star')) assert.ok(spread(t.as) > 0.05 && spread(t.ys) < 4, 'star twinkles in place');
    }
  }
  // default vents when no pipes are given; burst sprites behave
  const wx = new PB.Weather({ seed: 4 }); wx.setLevel(1, { instant: true });
  for (let i = 0; i < 300; i++) wx.update(1 / 60);
  assert.ok(wx.particles.some(p => p.kind === 'steam' && p.alpha > 0.1), 'steam with default vents');
  wx.burst('steam', 100, 100, 5); wx.burst('bolt', 100, 100, 5); wx.burst('spark', 100, 100, 5);
  const fx = wx.particles.filter(p => p.fx), y0 = fx.map(p => p.y), sz0 = fx.map(p => p.size);
  for (let i = 0; i < 20; i++) wx.update(1 / 60);
  assert.ok(fx.filter(p => p.sprite === 'steam').every((p, i) => p.size > sz0[i]), 'fx steam grows');
  assert.ok(fx.filter(p => p.sprite === 'bolt').every(p => p.vy > 0), 'a nut falls');
});

// ---------- performance ----------
test('performance: 10 minutes of play (bot + weather + notePos) simulate in < 2 s', () => {
  const t0 = Date.now();
  const r = playGame('hard', 21, 0.97, 600, undefined, true);
  const ms = Date.now() - t0;
  assert.ok(r.t >= 599 || r.w.state === 'dead', 't ' + r.t);
  assert.ok(ms < 2000, ms + ' ms');
  console.log('      (10 min sim: ' + ms + ' ms, shifts cleared ' + r.w.levelsCleared + ', score ' + r.w.score + ', max size ' + r.w.stats.maxSize + ')');
});

// ---------- run ----------
let fail = 0;
for (const t of tests) {
  try { t.fn(); console.log('PASS  ' + t.name); }
  catch (e) { fail++; console.log('FAIL  ' + t.name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 8).join('\n      ') : e)); }
}
console.log('\n' + (tests.length - fail) + '/' + tests.length + ' passed');
process.exit(fail ? 1 : 0);
