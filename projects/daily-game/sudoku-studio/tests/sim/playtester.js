#!/usr/bin/env node
// Sudoku Studio — independent high-speed playtest (node, no deps). Own solver + own graders + own player models;
// only the generator, nextStep and the score/medal constants come from the game.
//   node tests/sim/playtester.js quality [seedsPerCell=60]   puzzle quality + timing (all sizes x levels)
//   node tests/sim/playtester.js hints   [puzzlesPerCell=6]  follow nextStep on messy grids
//   node tests/sim/playtester.js players [puzzlesPerCell=8] [variant=current|proposed]
//   node tests/sim/playtester.js all
// Writes tests/sim/results/playtest-<mode>.json.
'use strict';
const fs = require('fs');
const path = require('path');
const { load } = require('../unit/load');
const SDK = load(['rng.js', 'sudoku.js']);
const S = SDK.Sudoku;
const RES = path.join(__dirname, 'results');
fs.mkdirSync(RES, { recursive: true });
const q = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const POP = n => { let c = 0; while (n) { n &= n - 1; c++; } return c; };
const low = m => 31 - Math.clz32(m & -m);           // index of lowest set bit

// ---------- scoring, read from main.js so the sim follows the game ----------
const MAIN = fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'main.js'), 'utf8');
const objOf = name => Function('return ' + MAIN.match(new RegExp('const ' + name + ' = (\\{[^}]*\\})'))[1])();
const CURRENT = { DIFF_MULT: objOf('DIFF_MULT'), SEC_PER_CELL: objOf('SEC_PER_CELL'), HINT: 0.05, MISTAKE: 0.03, NEXP: 0.35,
  gold: { mistakes: Infinity }, silver: { mistakes: Infinity }, floorOwn: false };
if (!/base \* 0\.05 \* g\.hints - base \* 0\.03 \* g\.mistakes/.test(MAIN) || !/Math\.pow\(g\.n \/ 9, 0\.35\)/.test(MAIN))
  console.warn('WARNING: score() in main.js changed; update CURRENT in playtester.js');
// proposal (see docs/reports/playtest.md)
const PROPOSED = JSON.parse(process.env.PROPOSED || 'null') || { DIFF_MULT: { easy: 1, medium: 1.6, hard: 2.8, expert: 4 },
  SEC_PER_CELL: { easy: 6, medium: 9, hard: 16, expert: 22 }, HINT: 0.08, MISTAKE: 0.06, NEXP: 0.8,
  gold: { mistakes: 3 }, silver: { mistakes: 10 }, floorOwn: true };
function scoreOf(P, g) {
  const base = g.empty * 10 * P.DIFF_MULT[g.diff], par = g.empty * P.SEC_PER_CELL[g.diff] * Math.pow(g.n / 9, P.NEXP);
  const tf = Math.max(0.5, Math.min(1.5, 1.5 - 0.5 * g.time / par));
  const floor = base * 0.1 * (P.floorOwn ? Math.max(0, g.empty - g.hints) / g.empty : 1);
  const score = Math.max(Math.round(floor), Math.round(base * tf - base * P.HINT * g.hints - base * P.MISTAKE * g.mistakes));
  const medal = g.hints === 0 && g.mistakes === 0 && g.time <= par ? 'platinum'
    : g.hints === 0 && g.mistakes <= P.gold.mistakes && g.time <= par * 1.5 ? 'gold' : g.hints <= 2 && g.mistakes <= P.silver.mistakes ? 'silver' : 'bronze';
  return { score, medal, par };
}

// ---------- geometry (own) ----------
const GEO = {};
function geo(bw, bh) {
  const k = bw + 'x' + bh; if (GEO[k]) return GEO[k];
  const n = bw * bh, cells = n * n, row = [], col = [], box = [], units = [];
  for (let u = 0; u < 3 * n; u++) units.push([]);
  for (let i = 0; i < cells; i++) {
    const r = Math.floor(i / n), c = i % n, b = Math.floor(r / bh) * bh + Math.floor(c / bw);   // n/bw boxes per band = bh
    row.push(r); col.push(c); box.push(b); units[r].push(i); units[n + c].push(i); units[2 * n + b].push(i);
  }
  const peers = [];
  for (let i = 0; i < cells; i++) peers.push([...new Set([...units[row[i]], ...units[n + col[i]], ...units[2 * n + box[i]]])].filter(j => j !== i));
  return (GEO[k] = { bw, bh, n, cells, row, col, box, units, peers, full: (1 << n) - 1 });
}

// ---------- independent exact solver (count up to 2) ----------
function countSolutions(grid, G, limit = 2) {
  const { n, cells, units, peers, full } = G;
  const v = grid.slice();
  let count = 0, nodes = 0;
  function cand(i) { let m = full; for (const p of peers[i]) if (v[p]) m &= ~(1 << (v[p] - 1)); return m; }
  for (let i = 0; i < cells; i++) if (v[i]) { const d = v[i]; v[i] = 0; const ok = cand(i) & (1 << (d - 1)); v[i] = d; if (!ok) return 0; }
  function rec() {
    if (++nodes > 2e6) throw new Error('solver blowup');
    const trail = [];
    // propagate naked + hidden singles
    for (let changed = true; changed;) {
      changed = false;
      let best = -1, bm = 0, bp = 99;
      for (let i = 0; i < cells; i++) if (!v[i]) {
        const m = cand(i), p = POP(m);
        if (!p) { for (const t of trail) v[t] = 0; return; }
        if (p === 1) { v[i] = low(m) + 1; trail.push(i); changed = true; }
        else if (p < bp) { bp = p; best = i; bm = m; }
      }
      if (changed) continue;
      for (const U of units) {
        for (let d = 0; d < n && !changed; d++) {
          let where = -1, cnt = 0, placed = false;
          for (const i of U) { if (v[i] === d + 1) { placed = true; break; } if (!v[i] && (cand(i) >> d & 1)) { cnt++; where = i; } }
          if (placed) continue;
          if (!cnt) { for (const t of trail) v[t] = 0; return; }
          if (cnt === 1) { v[where] = d + 1; trail.push(where); changed = true; }
        }
        if (changed) break;
      }
      if (changed) continue;
      if (best < 0) { count++; for (const t of trail) v[t] = 0; return; }
      for (let m = bm; m && count < limit; m &= m - 1) { v[best] = low(m) + 1; rec(); v[best] = 0; }
      for (const t of trail) v[t] = 0;
      return;
    }
  }
  rec();
  return count;
}

// ---------- independent logical grader ----------
// tier 0 singles, 1 pointing/claiming, 2 naked+hidden pairs, 3 naked+hidden triples, X-wing, swordfish
class Board {
  constructor(grid, G) {
    this.G = G; this.v = grid.slice(); this.c = new Array(G.cells).fill(0); this.bad = false;
    for (let i = 0; i < G.cells; i++) if (!this.v[i]) {
      let m = G.full; for (const p of G.peers[i]) if (this.v[p]) m &= ~(1 << (this.v[p] - 1));
      this.c[i] = m; if (!m) this.bad = true;
    }
  }
  empty() { return this.v.reduce((a, x) => a + (x ? 0 : 1), 0); }
  set(i, d) { this.v[i] = d; this.c[i] = 0; const b = 1 << (d - 1); for (const p of this.G.peers[i]) if (this.c[p] & b) { this.c[p] &= ~b; if (!this.c[p]) this.bad = true; } }
  elim(i, m) { if (this.c[i] & m) { this.c[i] &= ~m; if (!this.c[i]) this.bad = true; return true; } return false; }
  // every currently available single: [{i,d,kind}]
  singles() {
    const { G } = this, out = [], seen = new Set();
    for (let i = 0; i < G.cells; i++) if (!this.v[i] && POP(this.c[i]) === 1) { out.push({ i, d: low(this.c[i]) + 1, kind: 'naked' }); seen.add(i); }
    G.units.forEach((U, u) => {
      for (let d = 0; d < G.n; d++) {
        let w = -1, cnt = 0;
        for (const i of U) if (!this.v[i] && (this.c[i] >> d & 1)) { cnt++; w = i; }
        if (cnt === 1 && !seen.has(w)) { seen.add(w); out.push({ i: w, d: d + 1, kind: 'hidden', u }); }
      }
    });
    return out;
  }
  t1() { // pointing (box -> line) and claiming (line -> box)
    const { G } = this, n = G.n;
    for (let b = 0; b < n; b++) for (let d = 0; d < n; d++) {
      const cs = G.units[2 * n + b].filter(i => !this.v[i] && (this.c[i] >> d & 1)); if (cs.length < 2) continue;
      for (const [arr, off] of [[G.row, 0], [G.col, n]]) if (cs.every(i => arr[i] === arr[cs[0]])) {
        let hit = false; for (const j of G.units[off + arr[cs[0]]]) if (G.box[j] !== b && this.elim(j, 1 << d)) hit = true;
        if (hit) return true;
      }
    }
    for (let u = 0; u < 2 * n; u++) for (let d = 0; d < n; d++) {
      const cs = G.units[u].filter(i => !this.v[i] && (this.c[i] >> d & 1)); if (cs.length < 2) continue;
      if (cs.every(i => G.box[i] === G.box[cs[0]])) {
        let hit = false; for (const j of G.units[2 * n + G.box[cs[0]]]) if (!cs.includes(j) && this.elim(j, 1 << d)) hit = true;
        if (hit) return true;
      }
    }
    return false;
  }
  subset(k) { // naked + hidden subsets of size k
    const { G } = this, n = G.n;
    for (const U of G.units) {
      const E = U.filter(i => !this.v[i]); if (E.length <= k) continue;
      const combos = (arr, k, st = 0, pre = [], out = []) => { if (pre.length === k) { out.push(pre.slice()); return out; } for (let x = st; x < arr.length; x++) { pre.push(arr[x]); combos(arr, k, x + 1, pre, out); pre.pop(); } return out; };
      const small = E.filter(i => POP(this.c[i]) <= k);
      for (const cs of combos(small, k)) {
        const m = cs.reduce((a, i) => a | this.c[i], 0); if (POP(m) !== k) continue;
        let hit = false; for (const j of E) if (!cs.includes(j) && this.elim(j, m)) hit = true;
        if (hit) return true;
      }
      // hidden: k digits confined to the same k cells
      const ds = []; for (let d = 0; d < n; d++) { const w = E.filter(i => this.c[i] >> d & 1); if (w.length >= 2 && w.length <= k) ds.push(d); }
      for (const dd of combos(ds, k)) {
        const cellsU = new Set(); for (const d of dd) for (const i of E) if (this.c[i] >> d & 1) cellsU.add(i);
        if (cellsU.size !== k) continue;
        const keep = dd.reduce((a, d) => a | 1 << d, 0); let hit = false;
        for (const i of cellsU) if (this.c[i] & ~keep) { this.c[i] &= keep; hit = true; }
        if (hit) return true;
      }
    }
    return false;
  }
  fish(k) {
    const { G } = this, n = G.n;
    for (let d = 0; d < n; d++) for (let kind = 0; kind < 2; kind++) {
      const lines = []; for (let l = 0; l < n; l++) { let p = 0; G.units[kind * n + l].forEach((i, x) => { if (!this.v[i] && (this.c[i] >> d & 1)) p |= 1 << x; }); if (POP(p) >= 2 && POP(p) <= k) lines.push([l, p]); }
      const pick = (st, chosen, mask) => {
        if (chosen.length === k) {
          if (POP(mask) !== k) return false;
          let hit = false; for (let x = 0; x < n; x++) if (mask >> x & 1) for (const j of G.units[(1 - kind) * n + x]) {
            const line = kind === 0 ? G.row[j] : G.col[j]; if (!chosen.includes(line) && this.elim(j, 1 << d)) hit = true; }
          return hit;
        }
        for (let a = st; a < lines.length; a++) { const m = mask | lines[a][1]; if (POP(m) > k) continue; chosen.push(lines[a][0]); if (pick(a + 1, chosen, m)) return true; chosen.pop(); }
        return false;
      };
      if (pick(0, [], 0)) return true;
    }
    return false;
  }
  // apply the cheapest elimination up to maxTier; return its tier or -1
  elimStep(maxTier) {
    if (maxTier >= 1 && this.t1()) return 1;
    if (maxTier >= 2 && this.subset(2)) return 2;
    if (maxTier >= 3 && (this.subset(3) || this.fish(2) || this.fish(3))) return 3;
    return -1;
  }
}
function myGrade(puzzle, G, maxTier = 3) {
  const B = new Board(puzzle, G); let top = 0;
  while (!B.bad && B.empty()) {
    const s = B.singles(); if (s.length) { for (const x of s) if (!B.v[x.i] && (B.c[x.i] >> (x.d - 1) & 1)) B.set(x.i, x.d); continue; }
    const t = B.elimStep(maxTier); if (t < 0) return { solved: false, top: Math.max(top, 4) };
    top = Math.max(top, t);
  }
  return { solved: !B.bad && !B.empty(), top };
}

// ---------- 1+2: quality and timing ----------
function sameUpToRelabel(a, b) { const map = {}, inv = {}; for (let i = 0; i < a.length; i++) { if (map[a[i]] === undefined && inv[b[i]] === undefined) { map[a[i]] = b[i]; inv[b[i]] = a[i]; } else if (map[a[i]] !== b[i]) return false; } return true; }
function quality(N) {
  const rows = [];
  for (const [bw, bh] of S.SIZES) {
    const G = geo(bw, bh);
    for (const lvl of S.LEVELS) {
      const r = { size: `${bw}x${bh}`, n: G.n, level: lvl, times: [], givensPct: [], nonUnique: 0, myTier: [0, 0, 0, 0, 0], gameTier: [0, 0, 0, 0, 0],
        symPct: [], emptyBox: 0, fullBox: 0, minBoxGiv: [], maxBoxGiv: [], emptyRowCol: 0, fullRowCol: 0, mismatch: 0, overlapConsec: [], dupPuzzle: 0, relabelSame: 0, guessNeeded: 0, solveErr: 0 };
      let prev = null; const seen = new Set();
      for (let s = 0; s < N; s++) {
        const seed = 77000 + s, t0 = performance.now();
        const P = S.generateSync({ bw, bh, difficulty: lvl, seed });
        r.times.push(performance.now() - t0);
        const p = P.puzzle, giv = p.filter(x => x).length;
        r.givensPct.push(100 * giv / G.cells);
        let c; try { c = countSolutions(p, G); } catch (e) { r.solveErr++; c = -1; }
        if (c !== 1) r.nonUnique++;
        if (p.some((x, i) => x && x !== P.solution[i])) r.nonUnique++;
        const mg = myGrade(p, G); r.myTier[mg.solved ? mg.top : 4]++; if (!mg.solved) r.guessNeeded++;
        let gt = 0; for (const k in P.grade.techniques) gt = Math.max(gt, S.TIER[k]); r.gameTier[gt]++;
        // honest label? (game rules: easy tier 0; medium ≤1; hard ≥1 (n≥8) and ≤2; expert ≥2 (n≥8) and ≤3)
        const li = S.LEVELS.indexOf(lvl), lo = G.n >= 8 ? [0, 0, 1, 2][li] : 0, hi = [0, 1, 2, 3][li], tt = mg.solved ? mg.top : 4;
        if (tt < lo || tt > hi) r.mismatch++;
        let sym = 0; for (let i = 0; i < G.cells; i++) if (p[i] && p[G.cells - 1 - i]) sym++;
        r.symPct.push(100 * sym / giv);
        const bg = G.units.slice(2 * G.n).map(U => U.filter(i => p[i]).length);
        r.minBoxGiv.push(Math.min(...bg)); r.maxBoxGiv.push(Math.max(...bg));
        r.emptyBox += bg.filter(x => x === 0).length; r.fullBox += bg.filter(x => x === G.n).length;
        const lg = G.units.slice(0, 2 * G.n).map(U => U.filter(i => p[i]).length);
        r.emptyRowCol += lg.filter(x => x === 0).length; r.fullRowCol += lg.filter(x => x === G.n).length;
        if (prev) {
          let both = 0, any = 0; for (let i = 0; i < G.cells; i++) { if (p[i] && prev.puzzle[i]) both++; if (p[i] || prev.puzzle[i]) any++; }
          r.overlapConsec.push(100 * both / any);
          if (sameUpToRelabel(P.solution, prev.solution)) r.relabelSame++;
        }
        const key = p.join(','); if (seen.has(key)) r.dupPuzzle++; seen.add(key);
        prev = P;
      }
      const out = { size: r.size, n: r.n, level: lvl, N, p50: q(r.times, 0.5), p95: q(r.times, 0.95), max: Math.max(...r.times),
        givensPct: [Math.min(...r.givensPct), avg(r.givensPct), Math.max(...r.givensPct)], nonUnique: r.nonUnique, solveErr: r.solveErr,
        myTier: r.myTier, gameTier: r.gameTier, mismatch: r.mismatch, guessNeeded: r.guessNeeded, sym: avg(r.symPct),
        minBoxGiv: Math.min(...r.minBoxGiv), maxBoxGiv: Math.max(...r.maxBoxGiv), emptyBoxPerPuzzle: r.emptyBox / N, fullBox: r.fullBox,
        emptyLinePerPuzzle: r.emptyRowCol / N, fullLine: r.fullRowCol, overlapConsec: avg(r.overlapConsec), relabelSame: r.relabelSame, dupPuzzle: r.dupPuzzle };
      rows.push(out);
      process.stderr.write(`${out.size} ${lvl}: p50 ${out.p50.toFixed(1)} p95 ${out.p95.toFixed(1)} max ${out.max.toFixed(0)} ms, nonUnique ${out.nonUnique}, myTier ${out.myTier}, mismatch ${out.mismatch}\n`);
    }
  }
  fs.writeFileSync(path.join(RES, 'playtest-quality.json'), JSON.stringify(rows, null, 1));
  const f = x => x.toFixed(1), f0 = x => x.toFixed(0);
  let md = `| Box | Level | gen p50 / p95 / max ms | iPhone est. p95 (x2.5) | givens % min/avg/max | unique | my tier 0/1/2/3/guess % | label honest | 180° sym % | box givens min–max | empty boxes / puzzle | full boxes | consecutive-seed overlap % | dup |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const o of rows) md += `| ${o.size} | ${o.level} | ${f(o.p50)} / ${f(o.p95)} / ${f0(o.max)} | ${f0(o.p95 * 2.5)} | ${f0(o.givensPct[0])}/${f0(o.givensPct[1])}/${f0(o.givensPct[2])} | ${o.N - o.nonUnique}/${o.N} | ${o.myTier.map(x => f0(100 * x / o.N)).join('/')} | ${o.N - o.mismatch}/${o.N} | ${f0(o.sym)} | ${o.minBoxGiv}–${o.maxBoxGiv} | ${o.emptyBoxPerPuzzle.toFixed(2)} | ${o.fullBox} | ${f0(o.overlapConsec)} | ${o.dupPuzzle} |\n`;
  fs.writeFileSync(path.join(RES, 'playtest-quality.md'), md);
  console.log(md);
}

// ---------- 3: hints ----------
const TEXT_RE = {
  nakedSingle: /^Only (\d+|[A-G]) fits in this cell\.$/, hiddenSingle: /^(\d+|[A-G]) can only go here in this (row|column|box)\.$/,
  fix: /^This (\d+|[A-G]) is wrong; it should be (\d+|[A-G])\.$/, reveal: /^No simple step here, so this cell is revealed: (\d+|[A-G])\.$/,
  after: /^After (a pointing pair|a box-line reduction|a naked pair|a hidden pair|a naked triple|an X-wing), (only (\d+|[A-G]) fits in this cell|(\d+|[A-G]) can only go here in this (row|column|box))\.$/
};
function hints(N) {
  const stats = { calls: 0, wrong: 0, nullWhileUnsolved: 0, badText: 0, reveal: 0, fix: 0, fixWrongCell: 0, singleClaimWrong: 0, afterButSingleExisted: 0,
    afterNotReachable: 0, byTech: {}, loops: 0, maxCallsRatio: 0, ms: [], msBySize: {}, noSolCalls: 0, noSolWrong: 0 };
  const R = SDK.RNG(4242);
  for (const [bw, bh] of S.SIZES) for (const lvl of S.LEVELS) for (let s = 0; s < N; s++) {
    const G = geo(bw, bh), P = S.generateSync({ bw, bh, difficulty: lvl, seed: 9100 + s }), sol = P.solution;
    const grid = P.puzzle.slice(), empties = []; grid.forEach((v, i) => { if (!v) empties.push(i); });
    R.shuffle(empties);
    // partially fill (0–70 % of empties, correct), then add 0–3 player mistakes (non-conflicting where possible)
    const fillK = Math.floor(R.next() * 0.7 * empties.length);
    for (let k = 0; k < fillK; k++) grid[empties[k]] = sol[empties[k]];
    const nMist = s % 4; let mist = 0;
    for (let k = fillK; k < empties.length && mist < nMist; k++) {
      const i = empties[k], cands = []; for (let d = 1; d <= G.n; d++) if (d !== sol[i] && !G.peers[i].some(p => grid[p] === d)) cands.push(d);
      grid[i] = cands.length ? R.pick(cands) : (sol[i] % G.n) + 1; mist++;
    }
    // without solution: a correct partial grid (the game never does this, but nextStep supports it)
    if (nMist === 0) {
      const st = S.nextStep(grid, bw, bh); stats.noSolCalls++;
      if (!st || st.digit !== sol[st.idx] || grid[st.idx]) stats.noSolWrong++;
    }
    const limit = G.cells * 2; let calls = 0;
    while (grid.some((v, i) => v !== sol[i])) {
      if (++calls > limit) { stats.loops++; break; }
      const t0 = performance.now();
      const st = S.nextStep(grid, bw, bh, sol, s % 2 ? 'letters' : 'numbers');
      const dt = performance.now() - t0; stats.ms.push(dt); (stats.msBySize[G.n] = stats.msBySize[G.n] || []).push(dt);
      stats.calls++;
      if (!st) { stats.nullWhileUnsolved++; break; }
      stats.byTech[st.technique] = (stats.byTech[st.technique] || 0) + 1;
      const txt = st.text || '';
      const re = st.technique === 'nakedSingle' || st.technique === 'hiddenSingle' || st.technique === 'fix' || st.technique === 'reveal' ? TEXT_RE[st.technique] : TEXT_RE.after;
      const labOk = (lab, d) => lab === S.digitLabel(d, s % 2 ? 'letters' : 'numbers');
      const m = txt.match(re);
      if (!m) stats.badText++;
      if (st.technique === 'fix') {
        stats.fix++;
        if (!grid[st.idx] || grid[st.idx] === sol[st.idx] || st.digit !== sol[st.idx]) stats.fixWrongCell++;
        if (m && (!labOk(m[1], grid[st.idx]) || !labOk(m[2], sol[st.idx]))) stats.badText++;
        grid[st.idx] = sol[st.idx]; continue;
      }
      if (grid[st.idx] || st.digit !== sol[st.idx]) { stats.wrong++; grid[st.idx] = sol[st.idx]; continue; }
      if (st.technique === 'reveal') stats.reveal++;
      // claim check with own candidates
      const B = new Board(grid, G), singles = B.singles();
      if (st.technique === 'nakedSingle' || st.technique === 'hiddenSingle') {
        const ok = st.technique === 'nakedSingle' ? POP(B.c[st.idx]) === 1
          : (() => { const kind = { row: 0, col: 1, box: 2 }[st.unit.kind], U = G.units[kind * G.n + st.unit.index]; return U.includes(st.idx) && U.filter(i => !grid[i] && (B.c[i] >> (st.digit - 1) & 1)).length === 1; })();
        if (!ok) stats.singleClaimWrong++;
        if (m && !labOk(m[1], st.digit)) stats.badText++;
      } else if (st.technique !== 'reveal') {
        if (singles.length) stats.afterButSingleExisted++;
        // reachable with own techniques up to that tier (+1 slack: our tier-3 set differs)
        const tier = S.TIER[st.technique]; let found = false;
        for (let it = 0; it < 400 && !B.bad; it++) {
          const ss = B.singles(); if (ss.some(x => x.i === st.idx && x.d === st.digit)) { found = true; break; }
          if (B.elimStep(Math.min(3, tier)) < 0) break;
        }
        if (!found) stats.afterNotReachable++;
        if (m && !labOk(m[3] || m[4], st.digit)) stats.badText++;
      }
      grid[st.idx] = st.digit;
    }
    stats.maxCallsRatio = Math.max(stats.maxCallsRatio, calls / Math.max(1, empties.length));
  }
  const out = Object.assign({}, stats, { ms: undefined, p50ms: q(stats.ms, 0.5), p95ms: q(stats.ms, 0.95), maxms: Math.max(...stats.ms),
    msBySize: Object.fromEntries(Object.entries(stats.msBySize).map(([k, v]) => [k, { p95: +q(v, 0.95).toFixed(2), max: +Math.max(...v).toFixed(1) }])) });
  fs.writeFileSync(path.join(RES, 'playtest-hints.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
}

// ---------- 4: player models ----------
/* Time model (independent of the game's bot and par): finding a single costs
 *   k · (empty · n / avail)^0.55 · (n/9)^0.25 seconds  (search space over available hits, plus a slower visual scan on bigger
 *   grids) + a 1.2 s tap; an advanced step costs TECH[tier] · k · (empty·n)^0.55 / 3. Calibrated so 9×9 Easy takes a casual
 *   ≈ 8–10 min and an expert ≈ 3–4 min, and 9×9 Expert takes an expert ≈ 12–15 min (typical app statistics). */
const PLAYERS = {
  beginner: { k: 1.9, maxTier: 0, mistake: 0.06, stuck: 150, hint: 'stuck' },
  casual: { k: 1.2, maxTier: 3, mistake: 0.025, stuck: 0, hint: 'never' },          // honest: slow but solves every step itself
  expert: { k: 0.55, maxTier: 3, mistake: 0.004, stuck: 0, hint: 'never' },
  smartHinter: { k: 1.2, maxTier: 0, mistake: 0.025, stuck: 0, hint: 'stuck' },     // casual who hints anything beyond singles at once
  hintSpammer: { k: 0, maxTier: -1, mistake: 0, stuck: 0, hint: 'always' },        // hint, tap, hint …
  guesser: { k: 0, maxTier: -1, mistake: 0, stuck: 0, hint: 'never', guess: 'smart' }, // "Show" mode: reading order, tries the cell's candidates until not red
  naiveGuesser: { k: 0, maxTier: -1, mistake: 0, stuck: 0, hint: 'never', guess: 'naive' } // "Show" mode: taps 1, 2, 3 … until not red
};
const TECH = [1, 2.2, 4.5, 8];
function playModel(P, model, rng) {
  const G = geo(P.bw, P.bh), n = G.n, sol = P.solution, grid = P.puzzle.slice(), M = PLAYERS[model];
  let time = 0, hints = 0, mistakes = 0;
  const emptyN = () => grid.reduce((a, x) => a + (x ? 0 : 1), 0);
  const scale = Math.pow(n / 9, 0.25);
  if (M.guess) {      // wrong digit turns red (counted), erase, next try
    for (let best = 0; best < G.cells; best++) {
      if (grid[best]) continue;
      const B = new Board(grid, G), ds = [];
      if (M.guess === 'smart') { time += 0.25 * n; for (let d = 0; d < n; d++) if (B.c[best] >> d & 1) ds.push(d + 1); rng.shuffle(ds); }
      else for (let d = 1; d <= n; d++) ds.push(d);
      for (const d of ds) { time += 1.3; if (d === sol[best]) break; mistakes++; time += 0.6; }
      grid[best] = sol[best];
    }
    return { time, hints, mistakes, empty: P.puzzle.filter(x => !x).length };
  }
  while (emptyN()) {
    if (M.hint === 'always') { time += 2.0; hints++; const st = S.nextStep(grid, P.bw, P.bh, sol); grid[st.idx] = st.digit; continue; }
    const B = new Board(grid, G), e = emptyN();
    let s = B.singles(), tier = 0, cost = 0;
    while (!s.length) {      // needs eliminations (the player keeps notes)
      const t = B.elimStep(3); if (t < 0) { tier = 9; break; }
      tier = Math.max(tier, t); cost += TECH[t] * M.k * Math.pow(e * n, 0.55) / 3 * scale; s = B.singles();
    }
    if (tier > M.maxTier) {
      time += M.stuck; hints++;
      const st = S.nextStep(grid, P.bw, P.bh, sol); grid[st.idx] = st.digit; time += 3; continue;
    }
    time += cost + M.k * Math.pow(e * n / s.length, 0.55) * scale * rng.range(0.6, 1.4) + 1.2;
    const pick = rng.pick(s);
    if (rng.next() < M.mistake) { mistakes++; time += 1.2 + 2; }   // wrong digit, turns red, erase, then the right one
    grid[pick.i] = sol[pick.i];
  }
  return { time, hints, mistakes, empty: P.puzzle.filter(x => !x).length };
}
function players(N, variants) {
  const out = {}, R = SDK.RNG(99), RAW = path.join(RES, 'playtest-players-raw.json');
  let res = [];
  if (N === 0) res = JSON.parse(fs.readFileSync(RAW, 'utf8'));     // re-score the last playthroughs only
  else {
    for (const [bw, bh] of S.SIZES) for (const lvl of S.LEVELS) for (let s = 0; s < N; s++) {
      const P = S.generateSync({ bw, bh, difficulty: lvl, seed: 31000 + s });
      for (const m of Object.keys(PLAYERS)) res.push(Object.assign({ size: `${bw}x${bh}`, n: bw * bh, diff: lvl, model: m }, playModel(P, m, R.fork(m + s))));
    }
    fs.writeFileSync(RAW, JSON.stringify(res));
  }
  for (const vname of variants) {
    const V = vname === 'proposed' ? PROPOSED : CURRENT, tab = {};
    for (const r of res) {
      const sc = scoreOf(V, { empty: r.empty, diff: r.diff, n: r.n, time: r.time, hints: r.hints, mistakes: r.mistakes });
      const k = `${r.size}|${r.diff}|${r.model}`;
      (tab[k] = tab[k] || { size: r.size, n: r.n, diff: r.diff, model: r.model, t: [], sc: [], ratio: [], medals: {}, hints: [], mistakes: [] });
      tab[k].t.push(r.time); tab[k].sc.push(sc.score); tab[k].ratio.push(r.time / sc.par); tab[k].hints.push(r.hints); tab[k].mistakes.push(r.mistakes);
      tab[k].medals[sc.medal] = (tab[k].medals[sc.medal] || 0) + 1;
    }
    out[vname] = Object.values(tab).map(x => ({ size: x.size, n: x.n, diff: x.diff, model: x.model, min: avg(x.t) / 60, score: avg(x.sc), perMin: avg(x.sc) / (avg(x.t) / 60),
      tOverPar: avg(x.ratio), medals: x.medals, hints: avg(x.hints), mistakes: avg(x.mistakes) }));
  }
  fs.writeFileSync(path.join(RES, 'playtest-players.json'), JSON.stringify(out, null, 1));
  // summary tables: selected sizes
  for (const vname of variants) {
    const rows = out[vname];
    let md = `\n#### Score model: ${vname}\n\n| Size | Level | ` + Object.keys(PLAYERS).map(m => `${m} min / t÷par / score / medal`).join(' | ') + ' |\n|---|---|' + Object.keys(PLAYERS).map(() => '---|').join('') + '\n';
    for (const sz of ['2x2', '3x2', '4x2', '3x3', '5x2', '4x3', '5x3', '4x4']) for (const d of S.LEVELS) {
      md += `| ${sz} | ${d} | ` + Object.keys(PLAYERS).map(m => { const r = rows.find(x => x.size === sz && x.diff === d && x.model === m); const top = Object.entries(r.medals).sort((a, b) => b[1] - a[1])[0][0]; return `${r.min.toFixed(1)} / ${r.tOverPar.toFixed(2)} / ${r.score.toFixed(0)} / ${top}`; }).join(' | ') + ' |\n';
    }
    // violations
    let v1 = 0, v2 = 0, v3 = 0, cells = 0; const notes = [];
    for (const sz of S.SIZES.map(s => s.join('x'))) {
      for (const d of S.LEVELS) {
        cells++;
        const g = m => rows.find(x => x.size === sz && x.diff === d && x.model === m);
        const honest = Math.max(g('beginner').score, g('casual').score);
        if (g('hintSpammer').score >= g('beginner').score) { v1++; notes.push(`${sz} ${d}: spam ${g('hintSpammer').score.toFixed(0)} >= beginner ${g('beginner').score.toFixed(0)}`); }
        if (g('guesser').score > g('casual').score) { v2++; notes.push(`${sz} ${d}: guesser ${g('guesser').score.toFixed(0)} > casual ${g('casual').score.toFixed(0)} (${g('guesser').mistakes.toFixed(0)} mistakes, medal ${Object.keys(g('guesser').medals)})`); }
        if (g('smartHinter').hints > 0.5 && g('smartHinter').score > g('casual').score) { v3++; notes.push(`${sz} ${d}: smartHinter ${g('smartHinter').score.toFixed(0)} > casual ${g('casual').score.toFixed(0)}`); }
      }
      // per-minute: expert must pay more than easy
      for (const m of ['beginner', 'casual', 'expert']) {
        const e = rows.find(x => x.size === sz && x.diff === 'easy' && x.model === m), x = rows.find(x => x.size === sz && x.diff === 'expert' && x.model === m);
        if (x.perMin <= e.perMin) notes.push(`${sz} ${m}: expert ${x.perMin.toFixed(0)}/min <= easy ${e.perMin.toFixed(0)}/min`);
      }
    }
    const gm = rows.filter(x => x.model === 'guesser'), gmed = {}; gm.forEach(x => { for (const k in x.medals) gmed[k] = (gmed[k] || 0) + x.medals[k]; });
    md += `\nviolations (of ${cells} size×level cells): hintSpammer ≥ beginner ${v1}, guesser > casual ${v2}, smartHinter > casual ${v3}; guesser medals ${JSON.stringify(gmed)}\n\n` + notes.map(x => '- ' + x).join('\n') + '\n';
    for (const m of ['beginner', 'casual', 'expert']) {
      const med = {}; rows.filter(x => x.model === m).forEach(x => { for (const k in x.medals) med[k] = (med[k] || 0) + x.medals[k]; });
      const pm = S.LEVELS.map(d => avg(rows.filter(x => x.model === m && x.diff === d).map(x => x.perMin)).toFixed(0));
      const tp = S.LEVELS.map(d => avg(rows.filter(x => x.model === m && x.diff === d).map(x => x.tOverPar)).toFixed(2));
      const tpN = [4, 6, 8, 9, 10, 12, 15, 16].map(nn => avg(rows.filter(x => x.model === m && x.n === nn).map(x => x.tOverPar)).toFixed(2));
      md += `- ${m}: medals ${JSON.stringify(med)}; score/min E/M/H/X ${pm.join('/')}; time÷par E/M/H/X ${tp.join('/')}; time÷par by n 4/6/8/9/10/12/15/16 ${tpN.join('/')}\n`;
    }
    console.log(md);
    fs.writeFileSync(path.join(RES, `playtest-players-${vname}.md`), md);
  }
}

// ---------- 2b: clean generation timing (run alone, nothing else on the CPU) ----------
function timing(N) {
  let md = `| Box | Easy p50/p95/max | Medium | Hard | Expert | worst × 2.5 (iPhone est.) |\n|---|---|---|---|---|---|\n`;
  for (const [bw, bh] of S.SIZES) {
    const cells = []; let worst = 0;
    for (const lvl of S.LEVELS) {
      const ts = [];
      for (let s = 0; s < N; s++) { const t0 = performance.now(); S.generateSync({ bw, bh, difficulty: lvl, seed: 123000 + s }); ts.push(performance.now() - t0); }
      worst = Math.max(worst, ...ts);
      cells.push(`${q(ts, 0.5).toFixed(1)} / ${q(ts, 0.95).toFixed(1)} / ${Math.max(...ts).toFixed(0)}`);
    }
    md += `| ${bw}×${bh} | ${cells.join(' | ')} | ${(worst * 2.5).toFixed(0)} ms |\n`;
  }
  fs.writeFileSync(path.join(RES, 'playtest-timing.md'), md);
  console.log(md);
}

const mode = process.argv[2] || 'all', N = +process.argv[3];
if (mode === 'timing') timing(N || 200);
if (mode === 'quality' || mode === 'all') quality(N || 60);
if (mode === 'hints' || mode === 'all') hints(N || 6);
if (mode === 'players' || mode === 'all') players(isNaN(N) ? 8 : N, (process.argv[4] || 'current,proposed').split(','));
