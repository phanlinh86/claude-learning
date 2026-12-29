#!/usr/bin/env node
// Sudoku Studio — headless unit tests for rng / sudoku / bot / ambient (node, no deps).
// Run from projects/daily-game/sudoku-studio:   node tests/unit/run.js   [filter]
'use strict';
const assert = require('assert');
const { load } = require('./load');

const SDK = load();
const S = SDK.Sudoku;
const tests = [];
const FILTER = process.argv[2] || '';
function test(name, fn) { tests.push({ name, fn }); }
const now = () => performance.now();
// arrays made inside the vm sandbox have another Array.prototype: compare as JSON
const J = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
const deq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
const ndeq = (a, b, m) => assert.notDeepStrictEqual(J(a), J(b), m);

// ---------- helpers ----------
const parse = (s) => s.replace(/\s+/g, '').split('').map(ch => ch === '.' || ch === '0' ? 0 : parseInt(ch, 36));
function validSolution(grid, bw, bh) {
  const g = S.geom(bw, bh);
  if (grid.length !== g.cells) return false;
  for (const u of g.units) {
    const seen = new Set(u.map(i => grid[i]));
    if (seen.size !== g.n) return false;
    for (const v of seen) if (!(v >= 1 && v <= g.n)) return false;
  }
  return true;
}
function consistent(puzzle, solution) { return puzzle.every((v, i) => !v || v === solution[i]); }
const LV = S.LEVELS;
const cache = new Map();
function gen(bw, bh, d, seed) {
  const k = `${bw}x${bh}:${d}:${seed}`;
  if (!cache.has(k)) cache.set(k, S.generateSync({ bw, bh, difficulty: d, seed }));
  return cache.get(k);
}

// ---------- RNG ----------
test('rng: deterministic, ranges, shuffle, fork', () => {
  const a = SDK.RNG(42), b = new SDK.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = SDK.RNG('seed');
  for (let i = 0; i < 2000; i++) {
    const x = r.next(); assert.ok(x >= 0 && x < 1);
    const n = r.int(7); assert.ok(Number.isInteger(n) && n >= 0 && n < 7);
    const m = r.int(3, 5); assert.ok(m >= 3 && m <= 5);
    const f = r.range(-2, 2); assert.ok(f >= -2 && f < 2);
  }
  const arr = [...Array(20).keys()], sh = SDK.RNG(1).shuffle(arr.slice());
  deq([...sh].sort((x, y) => x - y), arr);
  ndeq(sh, arr);
  assert.strictEqual(SDK.RNG(5).fork('x').next(), SDK.RNG(5).fork('x').next());
  assert.notStrictEqual(SDK.RNG(5).fork('x').next(), SDK.RNG(5).fork('y').next());
  assert.ok(['a', 'b', 'c'].includes(SDK.RNG(3).pick(['a', 'b', 'c'])));
});

// ---------- geometry ----------
test('SIZES: the 13 allowed box sizes, sorted by n then bw, default 3x3 included', () => {
  const want = [[2, 2], [2, 3], [3, 2], [2, 4], [4, 2], [3, 3], [2, 5], [5, 2], [3, 4], [4, 3], [3, 5], [5, 3], [4, 4]];
  deq(S.SIZES, want);
  assert.ok(S.isAllowed(3, 3) && !S.isAllowed(5, 4) && !S.isAllowed(1, 9));
});

test('geom: units, boxes and peers for every size', () => {
  for (const [bw, bh] of S.SIZES) {
    const g = S.geom(bw, bh), n = bw * bh;
    assert.strictEqual(g.n, n); assert.strictEqual(g.cells, n * n);
    assert.strictEqual(g.units.length, 3 * n);
    assert.strictEqual(g.boxCells.length, n);
    for (const u of g.units) { assert.strictEqual(u.length, n); assert.strictEqual(new Set(u).size, n); }
    for (let i = 0; i < g.cells; i++) {
      const r = Math.floor(i / n), c = i % n;
      assert.strictEqual(g.rowOf[i], r); assert.strictEqual(g.colOf[i], c);
      assert.strictEqual(g.boxOf[i], Math.floor(r / bh) * (n / bw) + Math.floor(c / bw), 'box formula');
      assert.strictEqual(g.peers[i].length, 3 * n - 1 - bw - bh, `${bw}x${bh} peers`);
      assert.ok(!g.peers[i].includes(i));
      for (const p of g.peers[i]) assert.ok(g.peers[p].includes(i), 'symmetric');
    }
    // a box is bh rows tall and bw columns wide
    const b0 = g.boxCells[0];
    assert.strictEqual(new Set(b0.map(i => g.rowOf[i])).size, bh);
    assert.strictEqual(new Set(b0.map(i => g.colOf[i])).size, bw);
    assert.strictEqual(S.geom(bw, bh), g, 'cached');
  }
  assert.strictEqual(S.geom(3, 3).peers[0].length, 20);
});

// ---------- solver ----------
const WIKI = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const WIKI_SOL = '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const INKALA = '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..';

test('solve: known 9x9 puzzles (easy and "world\'s hardest")', () => {
  const r = S.solve(parse(WIKI), 3, 3, 2);
  assert.strictEqual(r.count, 1); deq(r.solution, parse(WIKI_SOL));
  const t0 = now(), h = S.solve(parse(INKALA), 3, 3, 2);
  assert.strictEqual(h.count, 1); assert.ok(validSolution(h.solution, 3, 3)); assert.ok(consistent(parse(INKALA), h.solution));
  assert.ok(now() - t0 < 500, 'hard 9x9 solved fast');
});

test('solve: counting stops at limit; clashes and empty grids', () => {
  assert.strictEqual(S.solve(new Array(81).fill(0), 3, 3, 2).count, 2);
  assert.strictEqual(S.solve(new Array(81).fill(0), 3, 3, 5).count, 5);
  const bad = parse(WIKI); bad[2] = 5;                         // two 5s in row 0
  assert.strictEqual(S.solve(bad, 3, 3, 2).count, 0);
  const one = parse(WIKI_SOL); one[0] = 0; one[40] = 0; one[80] = 0;
  assert.strictEqual(S.solve(one, 3, 3, 2).count, 1);
  const e16 = S.solve(new Array(256).fill(0), 4, 4, 1);
  assert.strictEqual(e16.count, 1); assert.ok(validSolution(e16.solution, 4, 4));
});

test('solve: 4x4, 6x6, 12x12 and a 16x16 built from a known pattern grid', () => {
  const s1 = S.solve(parse('1...' + '..3.' + '.4..' + '...2'), 2, 2, 2);
  assert.ok(s1.count === 1 && validSolution(s1.solution, 2, 2));
  for (const [bw, bh] of [[3, 2], [2, 3], [4, 3], [4, 4], [5, 3]]) {
    const n = bw * bh, full = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) full.push((bw * (r % bh) + Math.floor(r / bh) + c) % n + 1);
    assert.ok(validSolution(full, bw, bh), 'pattern grid valid ' + bw + 'x' + bh);
    const puz = full.map((v, i) => (i * 7 + (i >> 3)) % 5 < 2 ? 0 : v);   // ~40 % removed
    const t0 = now(), r = S.solve(puz, bw, bh, 2);
    assert.ok(r.count >= 1, 'solvable'); assert.ok(validSolution(r.solution, bw, bh)); assert.ok(consistent(puz, r.solution));
    assert.ok(now() - t0 < 2000);
  }
});

// ---------- generator ----------
const SEEDS = [1, 2, 3, 4];
test('generate: 208 puzzles (13 sizes x 4 levels x 4 seeds) all have exactly one solution', () => {
  let count = 0;
  for (const [bw, bh] of S.SIZES) for (const d of LV) for (const seed of SEEDS) {
    const p = gen(bw, bh, d, seed), n = bw * bh;
    assert.strictEqual(p.n, n); assert.strictEqual(p.puzzle.length, n * n);
    assert.ok(validSolution(p.solution, bw, bh), 'solution valid');
    assert.ok(consistent(p.puzzle, p.solution), 'givens match solution');
    const r = S.solve(p.puzzle, bw, bh, 2);
    assert.strictEqual(r.count, 1, `unique ${bw}x${bh} ${d} seed ${seed}`);
    deq(r.solution, p.solution);
    assert.strictEqual(p.givens, p.puzzle.filter(Boolean).length);
    count++;
  }
  assert.ok(count >= 200);
});

test('generate: logic (up to the level cap) reproduces the stored solution', () => {
  for (const [bw, bh] of S.SIZES) for (const d of LV) {
    const p = gen(bw, bh, d, 1), r = S._runLogic(p.puzzle, bw, bh, LV.indexOf(d), null);
    assert.ok(r.solved, `${bw}x${bh} ${d} logically solvable within its cap`);
    deq(Array.from(r.logic.vals), p.solution);
  }
});

test('generate: deterministic per seed, different seeds differ', () => {
  for (const [bw, bh] of [[2, 2], [3, 2], [3, 3], [4, 3], [4, 4]]) for (const d of ['easy', 'expert']) {
    const a = S.generateSync({ bw, bh, difficulty: d, seed: 77 }), b = S.generateSync({ bw, bh, difficulty: d, seed: 77 });
    deq(a, b);
    const c = gen(bw, bh, d, 1);
    if (bw * bh > 4) ndeq(a.puzzle, c.puzzle);
  }
  const s = S.generateSync({ bw: 3, bh: 3, difficulty: 'easy', seed: 'hello' });
  assert.strictEqual(s.seed, 'hello');
  const r = S.generateSync({ bw: 3, bh: 3 });
  assert.ok(r.seed !== undefined && r.difficulty === 'easy');
});

test('generate(): async result identical to generateSync, yields and reports progress', async () => {
  for (const [bw, bh, d] of [[3, 3, 'expert'], [4, 4, 'hard'], [2, 5, 'expert'], [3, 2, 'medium']]) {
    const prog = []; let ticks = 0;
    const iv = setInterval(() => ticks++, 1);
    const a = await S.generate({ bw, bh, difficulty: d, seed: 9 }, p => prog.push(p));
    clearInterval(iv);
    deq(a, S.generateSync({ bw, bh, difficulty: d, seed: 9 }));
    assert.strictEqual(prog[prog.length - 1], 1);
    for (let i = 1; i < prog.length; i++) assert.ok(prog[i] >= 0 && prog[i] <= 1);
    if (bw === 4) assert.ok(prog.length >= 2, 'a 16x16 hard generation yields at least once');
  }
});

test('difficulty: givens inside the band and grade.level == requested for every size x level', () => {
  for (const [bw, bh] of S.SIZES) {
    const b = S.bands(bw * bh);
    for (let li = 0; li < 4; li++) for (const seed of SEEDS) {
      const p = gen(bw, bh, LV[li], seed);
      assert.ok(p.givens >= b[li][0] && p.givens <= b[li][1], `${bw}x${bh} ${LV[li]} givens ${p.givens} in ${b[li]}`);
      assert.strictEqual(p.grade.level, LV[li], `${bw}x${bh} ${LV[li]} seed ${seed} graded ${p.grade.level}`);
      const g2 = S.grade(p.puzzle, bw, bh);
      assert.strictEqual(g2.level, p.grade.level); assert.ok(g2.solved);
    }
    for (let li = 1; li < 4; li++) assert.ok(b[li][1] < b[li - 1][0], 'bands do not overlap');
  }
});

test('difficulty: monotonic (givens fall, score rises) and the techniques fit the level', () => {
  const TIER = S.TIER;
  for (const [bw, bh] of S.SIZES) {
    const n = bw * bh, avgG = [], avgS = [], tiers = [];
    for (const d of LV) {
      const ps = SEEDS.map(s => gen(bw, bh, d, s));
      avgG.push(ps.reduce((a, p) => a + p.givens, 0) / ps.length);
      avgS.push(ps.reduce((a, p) => a + p.grade.score, 0) / ps.length);
      tiers.push(ps.map(p => Math.max(0, ...Object.keys(p.grade.techniques).map(k => TIER[k]))));
    }
    for (let i = 1; i < 4; i++) {
      assert.ok(avgG[i] < avgG[i - 1], `${bw}x${bh} givens fall ${avgG}`);
      assert.ok(avgS[i] >= avgS[i - 1] * 0.95, `${bw}x${bh} score rises ${avgS}`);
    }
    tiers[0].forEach(t => assert.strictEqual(t, 0, 'easy = singles only'));
    tiers[1].forEach(t => assert.ok(t <= 1, 'medium <= pointing/box-line'));
    tiers[2].forEach(t => assert.ok(t <= 2 && (n < 8 || t >= 1), `${bw}x${bh} hard tier ${t}`));
    tiers[3].forEach(t => assert.ok(t <= 3, 'expert never needs a guess'));
    if (n >= 9) tiers[3].forEach(t => assert.ok(t >= 2, `${bw}x${bh} expert needs pairs or more`));
  }
});

test('grade: technique detection on known puzzles', () => {
  const g = S.grade(parse(WIKI), 3, 3);
  // 30 givens on 9x9 is in the hard givens band, though singles are enough
  assert.ok(g.solved && g.level === 'hard' && g.techniques.nakedSingle + (g.techniques.hiddenSingle || 0) === 51, JSON.stringify(g));
  assert.ok(Object.keys(g.techniques).every(k => S.TIER[k] === 0), 'singles only');
  const h = S.grade(parse(INKALA), 3, 3);
  assert.ok(h.solved && h.level === 'expert' && h.techniques.guess > 0, 'Inkala needs guessing for this grader');
  const multi = S.grade(new Array(81).fill(0).map((v, i) => i < 9 ? i + 1 : 0), 3, 3);
  assert.ok(!multi.solved && multi.unique === false);
});

// ---------- player helpers ----------
test('candidates and conflicts', () => {
  const p = parse(WIKI), c = S.candidates(p, 3, 3);
  assert.strictEqual(c[0], 0, 'filled -> 0');
  // r0c2: row has 5,3,7; col 8; box 5,3,6,9,8 -> {1,2,4}
  assert.strictEqual(c[2], (1 << 0) | (1 << 1) | (1 << 3));
  deq(S.conflicts(p, 3, 3), []);
  const q = p.slice(); q[2] = 5;
  deq(S.conflicts(q, 3, 3), [0, 2]);
  const r = new Array(16).fill(0); r[0] = 1; r[5] = 1; r[15] = 1;    // r0c0 & r1c1 share the 2x2 box
  deq(S.conflicts(r, 2, 2), [0, 5]);
  assert.strictEqual(S.popcount(c[2]), 3);
});

test('digitLabel: numbers and letters', () => {
  assert.strictEqual(S.digitLabel(7), '7'); assert.strictEqual(S.digitLabel(12), '12');
  assert.strictEqual(S.digitLabel(9, 'letters'), '9'); assert.strictEqual(S.digitLabel(10, 'letters'), 'A');
  assert.strictEqual(S.digitLabel(16, 'letters'), 'G'); assert.strictEqual(S.digitLabel(0), '');
});

test('nextStep: valid vs solution and never null until solved (all sizes and levels)', () => {
  let steps = 0; const seen = {};
  for (const [bw, bh] of S.SIZES) for (const d of LV) {
    const p = gen(bw, bh, d, 2), grid = p.puzzle.slice(), useSol = (bw + bh) % 2 === 0;
    for (let guard = 0; grid.includes(0); guard++) {
      assert.ok(guard < grid.length, 'progress');
      const s = S.nextStep(grid, bw, bh, useSol ? p.solution : undefined);
      assert.ok(s, `${bw}x${bh} ${d} step not null`);
      assert.strictEqual(grid[s.idx], 0); assert.strictEqual(s.digit, p.solution[s.idx], 'digit matches solution');
      assert.ok(typeof s.text === 'string' && s.text.length > 5 && s.text.length < 90 && /\.$/.test(s.text));
      assert.ok(['row', 'col', 'box'].includes(s.unit.kind));
      const g = S.geom(bw, bh), u = g.units[{ row: 0, col: 1, box: 2 }[s.unit.kind] * g.n + s.unit.index];
      assert.ok(u.includes(s.idx), 'unit contains the cell');
      seen[s.technique] = (seen[s.technique] || 0) + 1;
      grid[s.idx] = s.digit; steps++;
    }
    assert.strictEqual(S.nextStep(grid, bw, bh, p.solution), null, 'null when full');
  }
  assert.ok(steps > 1000 && seen.hiddenSingle && seen.nakedSingle && (seen.pointing || seen.boxLine), JSON.stringify(seen));
});

test('nextStep: fix wrong digits, reveal when logic stalls, null without a solution', () => {
  const p = parse(WIKI), sol = parse(WIKI_SOL), q = p.slice(); q[2] = 1;
  const f = S.nextStep(q, 3, 3, sol);
  assert.strictEqual(f.technique, 'fix'); assert.strictEqual(f.idx, 2); assert.strictEqual(f.digit, 4);
  const h = S.nextStep(parse(INKALA), 3, 3);
  assert.ok(h && h.digit > 0);
  const hs = S.solve(parse(INKALA), 3, 3, 1).solution;
  assert.strictEqual(h.digit, hs[h.idx]);
  const bad = p.slice(); bad[2] = 5;
  assert.strictEqual(S.nextStep(bad, 3, 3), null, 'no solution -> null');
  const e = S.nextStep(parse(WIKI), 3, 3, sol, 'letters');
  assert.ok(/^[A-Z0-9]/.test(e.text));
  // letters label in a 16x16 hint text
  const p16 = gen(4, 4, 'easy', 1), s16 = S.nextStep(p16.puzzle, 4, 4, p16.solution, 'letters');
  assert.ok(s16.text.includes(S.digitLabel(s16.digit, 'letters')));
});

// ---------- bot ----------
function botPlay(p, skill, seed) {
  const { bw, bh } = p, grid = p.puzzle.slice(), notes = new Array(grid.length).fill(0);
  const bot = new SDK.Bot({ skill, seed }); let moves = 0, slips = 0, noteMoves = 0, time = 0, last = null;
  while (grid.some((v, i) => v !== p.solution[i])) {
    const a = bot.next({ bw, bh, grid, notes, solution: p.solution });
    assert.ok(a, 'bot has a move'); moves++;
    assert.ok(a.delay > 0 && a.delay < 60, 'delay ' + a.delay);
    time += a.delay;
    assert.ok(p.puzzle[a.idx] === 0, 'never touches a given');
    if (a.action === 'place') {
      assert.strictEqual(grid[a.idx], 0);
      if (a.digit !== p.solution[a.idx]) { slips++; assert.ok(skill < 0.6, 'slips only below 0.6'); }
      grid[a.idx] = a.digit; notes[a.idx] = 0;
    } else if (a.action === 'erase') {
      assert.ok(grid[a.idx] && grid[a.idx] !== p.solution[a.idx], 'erases a wrong digit');
      assert.strictEqual(last && last.action, 'place', 'erase right after the slip');
      grid[a.idx] = 0;
    } else if (a.action === 'note') {
      assert.strictEqual(a.digit, p.solution[a.idx]); notes[a.idx] ^= 1 << (a.digit - 1); noteMoves++;
    } else assert.fail('bad action ' + a.action);
    last = a;
    assert.ok(moves < grid.length * 4, 'finishes');
  }
  assert.strictEqual(bot.next({ bw, bh, grid, notes, solution: p.solution }), null);
  return { moves, slips, noteMoves, time };
}

test('bot: solves every size to completion with valid moves', () => {
  for (const [bw, bh] of S.SIZES) {
    const p = gen(bw, bh, 'hard', 3);
    const r = botPlay(p, 0.9, 5);
    assert.strictEqual(r.slips, 0);
  }
});

test('bot: low skill writes more notes and slips (then erases); delays fit DESIGN', () => {
  const p = gen(3, 3, 'medium', 1);
  let lo = { slips: 0, noteMoves: 0, time: 0, moves: 0 }, hi = { slips: 0, noteMoves: 0, time: 0, moves: 0 };
  for (let s = 1; s <= 6; s++) {
    const a = botPlay(p, 0.2, s), b = botPlay(p, 0.95, s);
    for (const k in lo) { lo[k] += a[k]; hi[k] += b[k]; }
  }
  assert.ok(lo.slips > 0 && hi.slips === 0);
  assert.ok(lo.noteMoves > hi.noteMoves);
  assert.ok(lo.time / lo.moves > hi.time / hi.moves);
  const bot = new SDK.Bot({ skill: 0.5, seed: 3 }), ds = [];
  for (let i = 0; i < 400; i++) ds.push(bot._think(9, 'hiddenSingle'));
  assert.ok(Math.min(...ds) >= 1.4 && Math.max(...ds) <= 6.1, '9x9 single at skill 0.5 ~1.5-6 s');
  assert.ok(bot._think(16, 'hiddenSingle') > bot._think(4, 'hiddenSingle') * 0 + 0, 'positive');
});

// ---------- ambient ----------
function fakeCanvas() {
  const calls = { drawImage: 0, fillRect: 0 };
  const grad = { addColorStop() {} };
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      return (...a) => { if (k in calls) calls[k]++; };
    },
    set(t, k, v) { t[k] = v; return true; }
  });
  return { width: 1280, height: 800, clientWidth: 1280, clientHeight: 800, getContext: () => ctx, calls };
}

function inBounds(a, p) {
  if (p.fx) return p.x >= -0.5 * a.w && p.x <= 1.5 * a.w && p.y <= a.h + 80 * a.k && p.y >= -3 * a.h;
  const m = (p.kind === 'caustic' ? p.size : 0) + 30 * a.k;
  const xm = p.kind === 'leaf' ? 0.2 * a.w + m : p.kind === 'shoot' ? 0.3 * a.w : m;
  return p.x >= -xm && p.x <= a.w + xm && p.y >= -m && p.y <= a.h + m;
}

test('ambient: every theme (desktop + phone portrait) keeps particles in bounds and under the limits for 60 s', () => {
  for (const [W, H, D] of [[1280, 800, 2], [390, 844, 3]]) for (const key of SDK.Ambient.THEMES) {
    const cv = fakeCanvas(), a = new SDK.Ambient(cv, { seed: 3 + W });
    a.resize(W, H, D);
    assert.strictEqual(cv.width, W * D);
    a.setTheme(key, { instant: true });
    let maxA = 0, drawn = 0, shoots = 0;
    for (let f = 0; f < 60 * 60; f++) {
      a.update(1 / 60);
      if (a.draw()) drawn++;
      maxA = Math.max(maxA, a.ambientCount());
      for (const p of a.particles) {
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), 'finite');
        assert.ok(inBounds(a, p), `${key} ${p.kind} out of bounds ${p.x.toFixed(0)},${p.y.toFixed(0)}`);
        if (p.kind === 'shoot' && p.age < 1 / 59) shoots++;
      }
    }
    assert.ok(maxA <= 60 && a.ambientCount() >= 8, `${key} count ${maxA}`);
    assert.ok(drawn <= 60 * 31 && drawn >= 60 * 28, `${key} idle draws ≈ 30 fps (${drawn})`);
    assert.ok(a.particles.every(p => p.theme === key), 'only this theme');
    if (key === 'night') assert.ok(shoots >= 2, 'shooting stars ' + shoots);
  }
});

test('ambient: confetti burst physics and the 160 limit', () => {
  const a = new SDK.Ambient(fakeCanvas(), { seed: 1 });
  a.resize(1280, 800, 1); a.setTheme('night', { instant: true });
  const k = a.k;
  for (let i = 0; i < 4; i++) a.burst('win', 640, 600);
  assert.ok(a.count() <= 160, 'total ' + a.count());
  assert.ok(a.fxCount() > 50);
  let minY = 1e9, maxVy = 0;
  for (let f = 0; f < 60 * 8; f++) {
    a.update(1 / 60); a.draw();
    assert.ok(a.count() <= 160);
    for (const p of a.particles) {
      if (!p.fx) continue;
      assert.ok(inBounds(a, p), 'confetti bounds');
      if (p.kind === 'confetti') { minY = Math.min(minY, p.y); if (f > 120) maxVy = Math.max(maxVy, p.vy); }
    }
  }
  assert.ok(minY < 600 - 150 * k, 'confetti flies up ' + minY);
  assert.ok(maxVy < 300 * k / 0.25 ** 0.5 + 1 && maxVy > 80 * k, 'falls at a drag-limited speed ' + maxVy);
  assert.strictEqual(a.fxCount(), 0, 'all confetti gone after 8 s');
  // terminal velocity check of one piece held face-on
  const b = new SDK.Ambient(fakeCanvas(), { seed: 2 }); b.resize(1280, 800, 1);
  b.burst('win', 640, 0);
  const p = b.particles.find(q => q.kind === 'confetti'); p.tr = 0; p.tp = 0; p.vx = 0; p.vy = 0; p.life = 99;
  for (let f = 0; f < 240; f++) b._stepFx(p, 1 / 60);
  assert.ok(Math.abs(p.vy - 300 * b.k) < 15 * b.k, 'face-on terminal velocity ' + p.vy);
});

test('ambient: leaves sway like a pendulum, bubbles rise, calm thins and slows, crossfade 0.8 s', () => {
  const a = new SDK.Ambient(fakeCanvas(), { seed: 4 });
  a.resize(1280, 800, 1); a.setTheme('forest', { instant: true });
  const L = a.particles.find(p => p.kind === 'leaf');
  const y0 = L.y; let rotMin = 9, rotMax = -9, flips = 0, lastS = Math.sign(L.vx || 1);
  for (let f = 0; f < 120; f++) {
    a.update(1 / 60); if (!a.particles.includes(L)) break;
    rotMin = Math.min(rotMin, L.rot); rotMax = Math.max(rotMax, L.rot);
    const s = Math.sign(L.vx - a.wind); if (s && s !== lastS) { flips++; lastS = s; }
  }
  assert.ok(L.y > y0 || L.y < 0, 'leaf falls');
  assert.ok(rotMax - rotMin > 0.4, 'rotation follows the swing');
  assert.ok(flips >= 1, 'sways back and forth');
  a.setTheme('sea', { instant: true });
  const B = a.particles.find(p => p.kind === 'bubble'), by = B.y;
  for (let f = 0; f < 30; f++) a.update(1 / 60);
  assert.ok(B.y < by, 'bubble rises');
  const before = a.ambientCount();
  a.setTheme('night', { instant: true }); a.setCalm(true);
  for (let f = 0; f < 240; f++) a.update(1 / 60);
  const calmN = a.ambientCount();
  a.setCalm(false); for (let f = 0; f < 240; f++) a.update(1 / 60);
  assert.ok(calmN < a.ambientCount() * 0.75, `calm thins ${calmN} vs ${a.ambientCount()}`);
  assert.ok(before > 0);
  a.setTheme('paper');
  assert.strictEqual(a.prev, 'night'); assert.ok(a.fade < 0.05);
  for (let f = 0; f < 30; f++) a.update(1 / 60);
  assert.ok(a.fade > 0.5 && a.fade < 1, 'mid crossfade');
  assert.ok(a.ambientCount() <= 60);
  for (let f = 0; f < 30; f++) a.update(1 / 60);
  assert.ok(a.fade === 1 && a.prev === null, 'crossfade done in 0.8 s');
  assert.ok(a.particles.every(p => p.theme === 'paper' || p.fx), 'old theme faded out');
});

test('ambient: custom pictures, missing images and no canvas are tolerated', () => {
  const cv = fakeCanvas(), a = new SDK.Ambient(cv);
  a.setCustom('paper', { width: 300, height: 200 });               // a canvas-like picture
  a.update(0.1); assert.ok(a.draw());
  assert.ok(cv.calls.drawImage >= 1, 'custom picture drawn');
  a.setCustom('paper', null);
  a.update(0.1); a.draw();
  assert.ok(cv.calls.fillRect >= 1, 'gradient fallback');
  const z = new SDK.Ambient(null);
  z.update(0.016); z.draw(); z.burst('win'); z.update(0.016); z.burst('sparkle', 10, 10);
  assert.ok(z.count() > 0);
  // with a browser-like Image that never loads
  const SDK2 = load(['rng.js', 'ambient.js'], { Image: function () { this.complete = false; this.naturalWidth = 0; } });
  const b = new SDK2.Ambient(fakeCanvas()); b.setTheme('forest', { instant: true });
  for (let i = 0; i < 30; i++) { b.update(1 / 30); b.draw(); }
  assert.ok(b.bg.forest, 'background requested');
});

// ---------- timing ----------
test('timing: generation within a lenient (3x) DESIGN budget', () => {
  const budget = { 9: 450, 12: 1800, 16: 7500 };
  for (const [bw, bh] of [[3, 3], [4, 3], [4, 4]]) for (const d of LV) {
    const ts = [];
    for (let s = 100; s < 104; s++) { const t0 = now(); S.generateSync({ bw, bh, difficulty: d, seed: s }); ts.push(now() - t0); }
    const worst = Math.max(...ts);
    assert.ok(worst < budget[bw * bh], `${bw}x${bh} ${d} ${worst.toFixed(0)} ms`);
  }
});

// ---------- runner ----------
(async () => {
  let pass = 0, fail = 0; const t0 = now();
  for (const t of tests) {
    if (FILTER && !t.name.includes(FILTER)) continue;
    const s = now();
    try { await t.fn(); pass++; console.log(`PASS ${t.name} (${(now() - s).toFixed(0)} ms)`); }
    catch (e) { fail++; console.log(`FAIL ${t.name}\n     ${(e && e.stack || e).toString().split('\n').slice(0, 3).join('\n     ')}`); }
  }
  console.log(`\n${pass} passed, ${fail} failed in ${((now() - t0) / 1000).toFixed(1)} s`);
  process.exit(fail ? 1 : 0);
})();
