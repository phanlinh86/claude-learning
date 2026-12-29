/* Sudoku Studio — SDK.Sudoku: pure sudoku logic (no DOM), deterministic for a seed.
 *
 * Grid model (DESIGN §2): box width bw (columns per box) × box height bh (rows per box), side n = bw·bh,
 * digits 1…n, cells i = r·n + c, box b = floor(r/bh)·(n/bw) + floor(c/bw). 0 = empty.
 * Candidates / notes are bitmasks: bit d−1 = digit d.
 *
 *   geom(bw,bh)                  cached geometry (units, peers, …)
 *   solve(grid,bw,bh,limit=2)    exact solver: bitmask + naked/hidden-single propagation + MRV backtracking,
 *                                counts solutions up to `limit` → { count, solution|null }
 *   generateSync(opts) / generate(opts,onProgress)   unique puzzle for { bw, bh, difficulty, seed }
 *   grade(puzzle,bw,bh)          human-style logical grade
 *   candidates / conflicts / nextStep / digitLabel
 *
 * Generation is driven by a deterministic WORK budget (attempt counts, solver node limits), never by the
 * clock, so generate() and generateSync() give the identical puzzle for a seed on any machine.
 */
(function (SDK) {
  'use strict';
  var M = Math, clz = Math.clz32;

  // ---------- bit helpers ----------
  var POP = new Uint8Array(1 << 16);
  for (var pi = 1; pi < POP.length; pi++) POP[pi] = POP[pi >> 1] + (pi & 1);
  function pop(m) { return POP[m & 0xffff] + POP[m >>> 16]; }
  function bitDigit(bit) { return 32 - clz(bit); }          // single-bit mask -> digit (bit d-1 -> d)
  function bitIndex(bit) { return 31 - clz(bit); }

  var LEVELS = ['easy', 'medium', 'hard', 'expert'];
  // technique -> tier (0 singles, 1 intersections, 2 pairs, 3 triples/fish, 4 guess) and grading cost
  var TECHNIQUES = ['nakedSingle', 'hiddenSingle', 'pointing', 'boxLine', 'nakedPair', 'hiddenPair',
    'nakedTriple', 'xWing', 'guess'];
  var TIER = { nakedSingle: 0, hiddenSingle: 0, pointing: 1, boxLine: 1, nakedPair: 2, hiddenPair: 2,
    nakedTriple: 3, xWing: 3, guess: 4, reveal: 4, fix: 0 };
  var COST = { nakedSingle: 1, hiddenSingle: 1, pointing: 6, boxLine: 6, nakedPair: 12, hiddenPair: 16,
    nakedTriple: 24, xWing: 30, guess: 60 };
  var TIER_BASE = [0, 20, 45, 80, 120];
  var TECH_NAME = { pointing: 'a pointing pair', boxLine: 'a box-line reduction', nakedPair: 'a naked pair',
    hiddenPair: 'a hidden pair', nakedTriple: 'a naked triple', xWing: 'an X-wing' };

  // ---------- sizes ----------
  var SIZES = [];
  for (var w = 2; w <= 5; w++) for (var h = 2; h <= 5; h++) if (w * h <= 16) SIZES.push([w, h]);
  SIZES.sort(function (a, b) { return (a[0] * a[1] - b[0] * b[1]) || (a[0] - b[0]); });
  function isAllowed(bw, bh) {
    for (var i = 0; i < SIZES.length; i++) if (SIZES[i][0] === bw && SIZES[i][1] === bh) return true;
    return false;
  }

  // ---------- geometry ----------
  var GEOM = {};
  function geom(bw, bh) {
    bw = bw | 0; bh = bh | 0;
    var key = bw + 'x' + bh;
    if (GEOM[key]) return GEOM[key];
    var n = bw * bh;
    if (bw < 1 || bh < 1 || n < 1 || n > 16) throw new Error('Sudoku: bad box size ' + key);
    var cells = n * n, rowOf = [], colOf = [], boxOf = [], i, r, c, u;
    var units = [], boxCells = [];
    for (u = 0; u < 3 * n; u++) units.push([]);
    for (i = 0; i < cells; i++) {
      r = (i / n) | 0; c = i % n;
      var b = ((r / bh) | 0) * (n / bw) + ((c / bw) | 0);
      rowOf.push(r); colOf.push(c); boxOf.push(b);
      units[r].push(i); units[n + c].push(i); units[2 * n + b].push(i);
    }
    for (u = 0; u < n; u++) boxCells.push(units[2 * n + u]);
    var peers = [], P = 3 * n - 1 - bw - bh;
    var peersFlat = new Int16Array(cells * P), unitsFlat = new Int16Array(3 * n * n);
    for (u = 0; u < 3 * n; u++) for (var k = 0; k < n; k++) unitsFlat[u * n + k] = units[u][k];
    for (i = 0; i < cells; i++) {
      var seen = {}, list = [];
      [units[rowOf[i]], units[n + colOf[i]], units[2 * n + boxOf[i]]].forEach(function (un) {
        for (var k = 0; k < un.length; k++) { var j = un[k]; if (j !== i && !seen[j]) { seen[j] = 1; list.push(j); } }
      });
      list.sort(function (a, b) { return a - b; });
      peers.push(list);
      for (k = 0; k < P; k++) peersFlat[i * P + k] = list[k];
    }
    var G = {
      bw: bw, bh: bh, n: n, cells: cells, rowOf: rowOf, colOf: colOf, boxOf: boxOf, units: units, peers: peers,
      boxCells: boxCells, full: (1 << n) - 1,
      // internals (typed, for speed)
      _P: P, _peers: peersFlat, _units: unitsFlat,
      _R: Int8Array.from(rowOf), _C: Int8Array.from(colOf), _B: Int8Array.from(boxOf)
    };
    GEOM[key] = G;
    return G;
  }

  // ---------- exact solver ----------
  /* Depth-first search with constraint propagation (naked + hidden singles) and MRV branching.
   * opts: { limit, rng (random digit order, used to build full grids), nodeLimit } */
  function solveCore(grid, g, opts) {
    var n = g.n, cells = g.cells, full = g.full, R = g._R, C = g._C, B = g._B, U = g._units;
    var limit = opts.limit || 2, rng = opts.rng || null, nodeLimit = opts.nodeLimit || Infinity;
    var vals = new Int8Array(cells), ru = new Int32Array(n), cu = new Int32Array(n), bu = new Int32Array(n);
    var res = { count: 0, solution: null, nodes: 0, aborted: false };
    for (var i = 0; i < cells; i++) {
      var v = grid[i] | 0;
      if (!v) continue;
      if (v < 0 || v > n) return res;
      var bit = 1 << (v - 1);
      if ((ru[R[i]] | cu[C[i]] | bu[B[i]]) & bit) return res;          // clashing givens: no solution
      vals[i] = v; ru[R[i]] |= bit; cu[C[i]] |= bit; bu[B[i]] |= bit;
    }
    var digits = new Int8Array(n);

    function rec(vals, ru, cu, bu) {
      if (++res.nodes > nodeLimit) { res.aborted = true; return; }
      var i, m, best, bestPc, progress, empty, u, k, bit;
      for (;;) {
        best = -1; bestPc = 99; progress = false; empty = 0;
        for (i = 0; i < cells; i++) {
          if (vals[i]) continue;
          empty++;
          m = full & ~(ru[R[i]] | cu[C[i]] | bu[B[i]]);
          if (!m) return;
          var pc = POP[m];
          if (pc === 1) {
            vals[i] = bitDigit(m); ru[R[i]] |= m; cu[C[i]] |= m; bu[B[i]] |= m; progress = true;
          } else if (pc < bestPc) { bestPc = pc; best = i; }
        }
        if (!empty) {
          res.count++;
          if (!res.solution) res.solution = Array.from(vals);
          return;
        }
        if (progress) continue;
        // hidden singles
        for (u = 0; u < 3 * n; u++) {
          var once = 0, twice = 0, placed = u < n ? ru[u] : u < 2 * n ? cu[u - n] : bu[u - 2 * n];
          var base = u * n;
          for (k = 0; k < n; k++) {
            i = U[base + k];
            if (vals[i]) continue;
            m = full & ~(ru[R[i]] | cu[C[i]] | bu[B[i]]);
            twice |= once & m; once |= m;
          }
          if ((once | placed) !== full) return;                          // some digit has nowhere to go
          var hid = once & ~twice;
          while (hid) {
            bit = hid & -hid; hid ^= bit;
            var done = false;
            for (k = 0; k < n; k++) {
              i = U[base + k];
              if (vals[i]) continue;
              m = full & ~(ru[R[i]] | cu[C[i]] | bu[B[i]]);
              if (m & bit) { vals[i] = bitDigit(bit); ru[R[i]] |= bit; cu[C[i]] |= bit; bu[B[i]] |= bit; done = true; break; }
            }
            if (!done) return;
            progress = true;
          }
        }
        if (!progress) break;
      }
      // branch on the most constrained cell
      i = best;
      m = full & ~(ru[R[i]] | cu[C[i]] | bu[B[i]]);
      var nd = 0;
      while (m) { bit = m & -m; m ^= bit; digits[nd++] = bitDigit(bit); }
      var order = Array.prototype.slice.call(digits, 0, nd);
      if (rng) rng.shuffle(order);
      for (k = 0; k < nd; k++) {
        var d = order[k], b2 = 1 << (d - 1);
        var v2 = vals.slice(), r2 = ru.slice(), c2 = cu.slice(), x2 = bu.slice();
        v2[i] = d; r2[R[i]] |= b2; c2[C[i]] |= b2; x2[B[i]] |= b2;
        rec(v2, r2, c2, x2);
        if (res.count >= limit || res.aborted) return;
      }
    }
    rec(vals, ru, cu, bu);
    return res;
  }

  function solve(grid, bw, bh, limit) {
    var g = geom(bw, bh);
    var r = solveCore(grid, g, { limit: limit || 2 });
    return { count: r.count, solution: r.solution };
  }

  // ---------- logical solver (grader / hints) ----------
  function Logic(g, grid) {
    var n = g.n, cells = g.cells, full = g.full, R = g._R, C = g._C, B = g._B;
    this.g = g; this.vals = new Int8Array(cells); this.cand = new Int32Array(cells);
    this.bad = false; this.empty = 0;
    var ru = new Int32Array(n), cu = new Int32Array(n), bu = new Int32Array(n), i, v, bit;
    for (i = 0; i < cells; i++) {
      v = grid[i] | 0;
      if (!v) { this.empty++; continue; }
      if (v < 0 || v > n) { this.bad = true; continue; }
      bit = 1 << (v - 1);
      if ((ru[R[i]] | cu[C[i]] | bu[B[i]]) & bit) this.bad = true;
      this.vals[i] = v; ru[R[i]] |= bit; cu[C[i]] |= bit; bu[B[i]] |= bit;
    }
    for (i = 0; i < cells; i++) {
      if (this.vals[i]) continue;
      var m = full & ~(ru[R[i]] | cu[C[i]] | bu[B[i]]);
      this.cand[i] = m;
      if (!m) this.bad = true;
    }
  }
  Logic.prototype.place = function (i, d) {
    var g = this.g, P = g._P, PE = g._peers, bit = 1 << (d - 1), cand = this.cand, vals = this.vals;
    vals[i] = d; cand[i] = 0; this.empty--;
    for (var k = i * P, e = k + P; k < e; k++) {
      var p = PE[k];
      if (cand[p] & bit) { cand[p] &= ~bit; if (!cand[p]) this.bad = true; }
      else if (vals[p] === d) this.bad = true;
    }
  };
  // eliminate `mask` from cell i; returns true if something changed
  Logic.prototype.elim = function (i, mask) {
    var c = this.cand[i];
    if (!(c & mask)) return false;
    c &= ~mask; this.cand[i] = c;
    if (!c) this.bad = true;
    return true;
  };

  /* One sweep of singles. find=true: return the easiest single without placing it
   * (hidden single in a box, then in a row/column, then a naked single). */
  Logic.prototype.findSingle = function () {
    var g = this.g, n = g.n, U = g._units, vals = this.vals, cand = this.cand, full = g.full;
    var order = [2, 0, 1];                                     // boxes, rows, cols
    for (var oi = 0; oi < 3; oi++) {
      var kind = order[oi];
      for (var x = 0; x < n; x++) {
        var u = kind * n + x, base = u * n, once = 0, twice = 0, placed = 0, k, i, m;
        for (k = 0; k < n; k++) {
          i = U[base + k];
          if (vals[i]) { placed |= 1 << (vals[i] - 1); continue; }
          m = cand[i]; twice |= once & m; once |= m;
        }
        var hid = once & ~twice & ~placed;
        if (hid) {
          var bit = hid & -hid;
          for (k = 0; k < n; k++) { i = U[base + k]; if (!vals[i] && (cand[i] & bit)) return { idx: i, digit: bitDigit(bit), technique: 'hiddenSingle', u: u }; }
        }
        if ((once | placed) !== full) { this.bad = true; return null; }
      }
    }
    for (var j = 0; j < g.cells; j++) {
      if (!vals[j] && POP[cand[j]] === 1) return { idx: j, digit: bitDigit(cand[j]), technique: 'nakedSingle', u: 2 * n + g._B[j] };
    }
    return null;
  };

  // Batch singles for grading; returns number placed (counts added to tech)
  Logic.prototype.singles = function (tech) {
    var g = this.g, n = g.n, U = g._units, vals = this.vals, cand = this.cand, full = g.full, placedN = 0, i, k;
    for (i = 0; i < g.cells; i++) {
      if (!vals[i] && POP[cand[i]] === 1) { this.place(i, bitDigit(cand[i])); tech.nakedSingle++; placedN++; if (this.bad) return placedN; }
    }
    if (placedN) return placedN;
    for (var u = 0; u < 3 * n; u++) {
      var base = u * n, once = 0, twice = 0, placed = 0, m;
      for (k = 0; k < n; k++) {
        i = U[base + k];
        if (vals[i]) { placed |= 1 << (vals[i] - 1); continue; }
        m = cand[i]; twice |= once & m; once |= m;
      }
      if ((once | placed) !== full) { this.bad = true; return placedN; }
      var hid = once & ~twice & ~placed;
      while (hid) {
        var bit = hid & -hid; hid ^= bit;
        for (k = 0; k < n; k++) {
          i = U[base + k];
          if (!vals[i] && (cand[i] & bit)) { this.place(i, bitDigit(bit)); tech.hiddenSingle++; placedN++; break; }
        }
        if (this.bad) return placedN;
      }
    }
    return placedN;
  };

  // --- elimination techniques: each returns the number of successful instances (stops after one if `one`)
  Logic.prototype.pointing = function (one) {
    var g = this.g, n = g.n, U = g._units, R = g._R, C = g._C, B = g._B, cand = this.cand, hits = 0;
    var rows = new Int32Array(n), cols = new Int32Array(n), k, i, m, bit, d, j;
    for (var b = 0; b < n; b++) {
      var base = (2 * n + b) * n;
      rows.fill(0); cols.fill(0);
      for (k = 0; k < n; k++) {
        i = U[base + k]; m = cand[i];
        while (m) { bit = m & -m; m ^= bit; d = bitIndex(bit); rows[d] |= 1 << R[i]; cols[d] |= 1 << C[i]; }
      }
      for (d = 0; d < n; d++) {
        bit = 1 << d;
        var hit = false;
        if (rows[d] && POP[rows[d]] === 1) {
          var rb = U.subarray(bitIndex(rows[d]) * n, bitIndex(rows[d]) * n + n);
          for (j = 0; j < n; j++) if (B[rb[j]] !== b && this.elim(rb[j], bit)) hit = true;
        }
        if (cols[d] && POP[cols[d]] === 1) {
          var cb = (n + bitIndex(cols[d])) * n;
          for (j = 0; j < n; j++) if (B[U[cb + j]] !== b && this.elim(U[cb + j], bit)) hit = true;
        }
        if (hit) { hits++; if (one || this.bad) return hits; }
      }
    }
    return hits;
  };
  Logic.prototype.boxLine = function (one) {
    var g = this.g, n = g.n, U = g._units, R = g._R, C = g._C, B = g._B, cand = this.cand, hits = 0;
    var boxes = new Int32Array(n), k, i, m, bit, d, j;
    for (var u = 0; u < 2 * n; u++) {
      var base = u * n, isRow = u < n, line = isRow ? u : u - n;
      boxes.fill(0);
      for (k = 0; k < n; k++) {
        i = U[base + k]; m = cand[i];
        while (m) { bit = m & -m; m ^= bit; d = bitIndex(bit); boxes[d] |= 1 << B[i]; }
      }
      for (d = 0; d < n; d++) {
        if (!boxes[d] || POP[boxes[d]] !== 1) continue;
        var bb = (2 * n + bitIndex(boxes[d])) * n, hit = false;
        bit = 1 << d;
        for (j = 0; j < n; j++) {
          var c = U[bb + j];
          if ((isRow ? R[c] : C[c]) !== line && this.elim(c, bit)) hit = true;
        }
        if (hit) { hits++; if (one || this.bad) return hits; }
      }
    }
    return hits;
  };
  Logic.prototype.nakedPair = function (one) {
    var g = this.g, n = g.n, U = g._units, cand = this.cand, hits = 0, list = [];
    for (var u = 0; u < 3 * n; u++) {
      var base = u * n, k, a, b;
      list.length = 0;
      for (k = 0; k < n; k++) { var i = U[base + k]; if (cand[i] && POP[cand[i]] === 2) list.push(i); }
      for (a = 0; a < list.length; a++) for (b = a + 1; b < list.length; b++) {
        var m = cand[list[a]];
        if (m !== cand[list[b]] || POP[m] !== 2) continue;
        var hit = false;
        for (k = 0; k < n; k++) { var c = U[base + k]; if (c !== list[a] && c !== list[b] && this.elim(c, m)) hit = true; }
        if (hit) { hits++; if (one || this.bad) return hits; }
      }
    }
    return hits;
  };
  Logic.prototype.hiddenPair = function (one) {
    var g = this.g, n = g.n, U = g._units, cand = this.cand, hits = 0, pos = new Int32Array(n), two = [];
    for (var u = 0; u < 3 * n; u++) {
      var base = u * n, k, d, i;
      pos.fill(0);
      for (k = 0; k < n; k++) { i = U[base + k]; var m = cand[i]; while (m) { var bit = m & -m; m ^= bit; pos[bitIndex(bit)] |= 1 << k; } }
      two.length = 0;
      for (d = 0; d < n; d++) if (pos[d] && POP[pos[d]] === 2) two.push(d);
      for (var a = 0; a < two.length; a++) for (var b = a + 1; b < two.length; b++) {
        if (pos[two[a]] !== pos[two[b]]) continue;
        var keep = (1 << two[a]) | (1 << two[b]), p = pos[two[a]], hit = false;
        while (p) {
          var pb = p & -p; p ^= pb;
          i = U[base + bitIndex(pb)];
          if (cand[i] & ~keep) { cand[i] &= keep; hit = true; }
        }
        if (hit) { hits++; if (one) return hits; }
      }
    }
    return hits;
  };
  Logic.prototype.nakedTriple = function (one) {
    var g = this.g, n = g.n, U = g._units, cand = this.cand, hits = 0, list = [];
    for (var u = 0; u < 3 * n; u++) {
      var base = u * n, k;
      list.length = 0;
      for (k = 0; k < n; k++) { var i = U[base + k], pc = POP[cand[i]]; if (pc === 2 || pc === 3) list.push(i); }
      var L = list.length;
      for (var a = 0; a < L; a++) for (var b = a + 1; b < L; b++) {
        var ab = cand[list[a]] | cand[list[b]];
        if (POP[ab] > 3) continue;
        for (var c = b + 1; c < L; c++) {
          var m = ab | cand[list[c]];
          if (POP[m] !== 3) continue;
          var hit = false;
          for (k = 0; k < n; k++) {
            var x = U[base + k];
            if (x !== list[a] && x !== list[b] && x !== list[c] && this.elim(x, m)) hit = true;
          }
          if (hit) { hits++; if (one || this.bad) return hits; }
        }
      }
    }
    return hits;
  };
  Logic.prototype.xWing = function (one) {
    var g = this.g, n = g.n, U = g._units, cand = this.cand, hits = 0, pos = new Int32Array(n);
    for (var d = 0; d < n; d++) {
      var bit = 1 << d;
      for (var kind = 0; kind < 2; kind++) {               // 0: base rows / cover cols, 1: base cols / cover rows
        for (var l = 0; l < n; l++) {
          var base = (kind * n + l) * n, p = 0;
          for (var k = 0; k < n; k++) if (cand[U[base + k]] & bit) p |= 1 << k;
          pos[l] = p;
        }
        for (var a = 0; a < n; a++) {
          if (POP[pos[a]] !== 2) continue;
          for (var b = a + 1; b < n; b++) {
            if (pos[b] !== pos[a]) continue;
            var cover = pos[a], hit = false;
            while (cover) {
              var cb = cover & -cover; cover ^= cb;
              var cu = ((1 - kind) * n + bitIndex(cb)) * n;    // the perpendicular unit
              for (var j = 0; j < n; j++) {
                if (j === a || j === b) continue;               // cell j of the cover line lies on base line j
                if (this.elim(U[cu + j], bit)) hit = true;
              }
            }
            if (hit) { hits++; if (one || this.bad) return hits; }
          }
        }
      }
    }
    return hits;
  };
  var ELIMS = [['pointing', 1], ['boxLine', 1], ['nakedPair', 2], ['hiddenPair', 2], ['nakedTriple', 3], ['xWing', 3]];

  function newTech() { var t = {}; for (var i = 0; i < TECHNIQUES.length; i++) t[TECHNIQUES[i]] = 0; return t; }

  /* Run the logical solver. maxTier 0…4 (4 = guesses allowed, needs `solution`).
   * Returns { solved, bad, tech, maxTier } */
  function runLogic(g, grid, maxTier, solution) {
    var L = new Logic(g, grid), tech = newTech(), top = -1;
    if (L.bad) return { solved: false, bad: true, tech: tech, maxTier: top, logic: L };
    while (L.empty > 0 && !L.bad) {
      if (L.singles(tech)) { if (top < 0) top = 0; continue; }
      if (L.bad) break;
      var got = false;
      for (var e = 0; e < ELIMS.length && ELIMS[e][1] <= maxTier; e++) {
        var h = L[ELIMS[e][0]](false);
        if (h) { tech[ELIMS[e][0]] += h; if (ELIMS[e][1] > top) top = ELIMS[e][1]; got = true; break; }
      }
      if (got) continue;
      if (maxTier >= 4 && solution) {
        var best = -1, bp = 99;
        for (var i = 0; i < g.cells; i++) if (!L.vals[i] && POP[L.cand[i]] < bp) { bp = POP[L.cand[i]]; best = i; }
        if (best < 0 || !(L.cand[best] & (1 << (solution[best] - 1)))) { L.bad = true; break; }
        L.place(best, solution[best]); tech.guess++; top = 4;
        continue;
      }
      break;
    }
    return { solved: L.empty === 0 && !L.bad, bad: L.bad, tech: tech, maxTier: top, logic: L };
  }

  // ---------- difficulty bands (givens counts) ----------
  /* Givens [lo, hi] per level (easy, medium, hard, expert) for each grid side n. Tuned by measurement
   * (docs/MECHANICS.md): seeded greedy digging bottoms out at ≈ 25 % givens on 4×4–9×9 grids but ≈ 32–37 % on
   * 12×12–16×16, so the bands of the big grids are compressed toward that floor. Small grids (n ≤ 6) can't
   * need advanced techniques, so their four levels differ by givens only. */
  var BANDS = {
    4: [[9, 10], [7, 8], [6, 6], [4, 5]],            // 16 cells
    6: [[19, 21], [15, 17], [12, 14], [9, 11]],      // 36
    8: [[32, 36], [26, 29], [21, 24], [19, 20]],     // 64
    9: [[41, 45], [33, 37], [26, 30], [23, 25]],     // 81  (design: 40–45 / 32–37 / 26–31 / 22–25)
    10: [[50, 56], [41, 47], [36, 40], [32, 35]],    // 100
    12: [[72, 80], [60, 68], [52, 58], [46, 50]],    // 144
    15: [[113, 126], [99, 110], [88, 96], [81, 86]], // 225
    16: [[128, 143], [113, 125], [100, 110], [92, 97]] // 256
  };
  var BAND_OVERRIDE = {};                                      // tuning hook (tests/sim): n -> table like BANDS
  function bands(n) {
    var t = BAND_OVERRIDE[n] || BANDS[n], out = [], li;
    if (!t) {                                                  // any other n: fractions of the 9×9 table
      var cells = n * n;
      t = [[0.50, 0.56], [0.40, 0.46], [0.32, 0.38], [0.28, 0.31]].map(function (f) {
        return [M.ceil(f[0] * cells), M.max(M.ceil(f[0] * cells), M.floor(f[1] * cells))];
      });
    }
    for (li = 0; li < 4; li++) out.push([t[li][0], t[li][1]]);
    return out;
  }
  function givensLevel(n, givens) {
    var b = bands(n);
    if (givens >= b[0][0]) return 0;
    if (givens >= b[1][0]) return 1;
    if (givens >= b[2][0]) return 2;
    return 3;
  }
  function techLevel(top) { return top <= 0 ? 0 : top >= 3 ? 3 : top; }

  function gradeWith(g, grid, solution) {
    var givens = 0, i;
    for (i = 0; i < g.cells; i++) if (grid[i]) givens++;
    var r = runLogic(g, grid, 3, null), unique = true;
    if (!r.solved && !r.bad) {
      var s = solution ? { count: 1, solution: solution } : solveCore(grid, g, { limit: 2 });
      unique = s.count === 1;
      if (unique) r = runLogic(g, grid, 4, s.solution);
    }
    // score (9×9 scale): empty cells + a base for the hardest technique + a capped bonus for repeated use
    var score = (g.cells - givens) * 81 / g.cells, extra = 0, t;
    for (t in r.tech) if (TIER[t] > 0) extra += r.tech[t] * COST[t];
    score += TIER_BASE[M.max(0, r.maxTier)] + M.min(20, extra * 0.5);
    var lvl = M.max(techLevel(r.maxTier), givensLevel(g.n, givens));
    var techniques = {};
    for (t in r.tech) if (r.tech[t]) techniques[t] = r.tech[t];
    return { level: LEVELS[lvl], score: M.round(score * 10) / 10, solved: r.solved && unique,
      unique: unique, techniques: techniques, givens: givens, maxTier: r.maxTier };
  }
  function grade(puzzle, bw, bh) { return gradeWith(geom(bw, bh), puzzle, null); }

  // ---------- generator ----------
  function levelIndex(d) { var i = LEVELS.indexOf(String(d || 'easy').toLowerCase()); return i < 0 ? 0 : i; }
  function techCap(n, li) { return li; }                  // generated puzzles never need a guess
  // preferred minimum technique tier per level (only where the grid is big enough to need it)
  function techWant(n, li) {
    if (n < 8) return 0;
    return li === 2 ? 1 : li === 3 ? 2 : 0;          // hard needs ≥ pointing/box-line, expert ≥ pairs
  }
  // deterministic work budget: attempts per (n, level); only hard/expert ever need more than one
  function attemptsFor(n, li) {
    if (li < 2) return 4;
    return n <= 6 ? 10 : n === 8 ? 60 : n === 9 ? 50 : n === 10 ? 30 : n === 12 ? 12 : 6;
  }

  function fullGrid(g, rng) {
    var empty = new Array(g.cells).fill(0);
    for (var t = 0; t < 50; t++) {
      var r = solveCore(empty, g, { limit: 1, rng: rng.fork('fill' + t), nodeLimit: 20000 });
      if (r.count) return r.solution;
    }
    throw new Error('Sudoku: could not fill grid');
  }

  /* Remove cells (symmetric pairs first, then single cells) while the puzzle stays unique and within the
   * technique cap; stop at `target` givens. Yields a progress number in 0..1 after every trial. */
  /* Remove cells (symmetric pairs first, then single cells, in a seeded random order) while the puzzle stays
   * solvable by logic using techniques up to tier `cap` (which also proves the solution is unique: every
   * deduction is forced). Stops at `target` givens (0 = dig until nothing more can go).
   * Yields a progress number in 0..1 after every trial. Returns the puzzle. */
  function* digHoles(g, solution, target, cap, rng, want, band) {
    var cells = g.cells, puzzle = solution.slice(), givens = cells, i, k, r;
    var snap = null;                       // last state inside `band` that needed a technique of tier >= want
    function accept(dg) {
      givens -= dg;
      if (want > 0 && band && givens >= band[0] && givens <= band[1] && r.maxTier >= want) snap = puzzle.slice();
    }
    var pairs = [];
    for (i = 0; i < cells; i++) if (i <= cells - 1 - i) pairs.push(i);
    rng.shuffle(pairs);
    var total = pairs.length + cells, done = 0;
    for (k = 0; k < pairs.length && givens > target; k++, done++) {
      var a = pairs[k], b = cells - 1 - a, two = a !== b;
      if (two && givens - 2 < target) continue;
      puzzle[a] = 0; if (two) puzzle[b] = 0;
      r = runLogic(g, puzzle, cap, null);
      if (r.solved) accept(two ? 2 : 1);
      else { puzzle[a] = solution[a]; puzzle[b] = solution[b]; }
      yield done / total;
    }
    if (givens > target) {
      var singles = [];
      for (i = 0; i < cells; i++) if (puzzle[i]) singles.push(i);
      rng.shuffle(singles);
      for (k = 0; k < singles.length && givens > target; k++, done++) {
        var c = singles[k];
        puzzle[c] = 0;
        r = runLogic(g, puzzle, cap, null);
        if (r.solved) accept(1); else puzzle[c] = solution[c];
        if (k % 2 === 0) yield done / total;
      }
    }
    return { puzzle: puzzle, snap: snap };
  }

  /* Give back cells (seeded random order) until `target` givens, keeping the hardest technique needed
   * at tier >= want (a cell whose return would make the puzzle easier is skipped). */
  function* refill(g, puzzle, solution, target, want, rng) {
    var empty = [], i, givens = 0;
    for (i = 0; i < g.cells; i++) { if (puzzle[i]) givens++; else empty.push(i); }
    rng.shuffle(empty);
    for (var k = 0; k < empty.length && givens < target; k++) {
      var c = empty[k];
      puzzle[c] = solution[c];
      if (want > 0) {
        var r = runLogic(g, puzzle, 3, null);
        if (r.maxTier < want) { puzzle[c] = 0; if (k % 2 === 0) yield 0.9; continue; }
      }
      givens++;
      if (k % 2 === 0) yield 0.9;
    }
    return puzzle;
  }

  function* genCore(opts) {
    var bw = opts.bw | 0 || 3, bh = opts.bh | 0 || 3;
    var g = geom(bw, bh), n = g.n, li = levelIndex(opts.difficulty);
    var seed = opts.seed === undefined || opts.seed === null ? ((Date.now() ^ (M.random() * 4294967296)) >>> 0) : opts.seed;
    var rng = SDK.RNG(seed).fork(bw + 'x' + bh + ':' + LEVELS[li]);
    var band = bands(n)[li], cap = techCap(n, li), want = techWant(n, li), tries = attemptsFor(n, li);
    var best = null, bestQ = -1;
    for (var a = 0; a < tries; a++) {
      var ar = rng.fork('attempt' + a);
      var solution = fullGrid(g, ar.fork('grid'));
      var target = ar.int(band[0], band[1]), st, it;
      // easy/medium: dig straight to the target. hard/expert: dig as far as the cap allows, then give
      // cells back while the puzzle still needs the level's techniques.
      it = digHoles(g, solution, want > 0 ? 0 : target, cap, ar.fork('dig'), want, band);
      while (!(st = it.next()).done) yield (a + 0.8 * st.value) / tries;
      var puzzle = st.value.snap || st.value.puzzle;
      if (want > 0 && !st.value.snap) {
        it = refill(g, puzzle, solution, target, want, ar.fork('refill'));
        while (!(st = it.next()).done) yield (a + st.value) / tries;
        puzzle = st.value;
      }
      var gr = gradeWith(g, puzzle, solution);
      // quality: right level, inside the band, wanted technique; ties -> the higher score
      var q = (gr.level === LEVELS[li] ? 4 : 0) + (gr.givens <= band[1] && gr.givens >= band[0] ? 2 : 0) + (gr.maxTier >= want ? 1 : 0);
      if (opts._debug) opts._debug(a, gr, target);
      if (q > bestQ || (q === bestQ && gr.score > best.grade.score)) { best = { puzzle: puzzle, solution: solution, grade: gr, attempt: a }; bestQ = q; }
      if (q === 7) break;
    }
    var givens = 0;
    for (var i = 0; i < g.cells; i++) if (best.puzzle[i]) givens++;
    return { bw: bw, bh: bh, n: n, difficulty: LEVELS[li], seed: seed, puzzle: best.puzzle, solution: best.solution,
      givens: givens, grade: { level: best.grade.level, score: best.grade.score, techniques: best.grade.techniques },
      attempts: best.attempt + 1 };
  }

  function generateSync(opts) {
    var it = genCore(opts || {}), st;
    while (!(st = it.next()).done) { /* run to completion */ }
    return st.value;
  }

  function generate(opts, onProgress) {
    var it = genCore(opts || {});
    var now = (typeof performance !== 'undefined' && performance.now) ? function () { return performance.now(); } : function () { return Date.now(); };
    return new Promise(function (resolve, reject) {
      function slice() {
        try {
          var t0 = now(), st;
          for (;;) {
            st = it.next();
            if (st.done) { if (onProgress) onProgress(1); resolve(st.value); return; }
            if (now() - t0 >= 12) break;
          }
          if (onProgress) onProgress(M.min(0.99, st.value));
          setTimeout(slice, 0);
        } catch (e) { reject(e); }
      }
      setTimeout(slice, 0);
    });
  }

  // ---------- player helpers ----------
  function candidates(grid, bw, bh) {
    var g = geom(bw, bh), n = g.n, R = g._R, C = g._C, B = g._B, out = new Array(g.cells), i;
    var ru = new Int32Array(n), cu = new Int32Array(n), bu = new Int32Array(n);
    for (i = 0; i < g.cells; i++) if (grid[i]) { var bit = 1 << (grid[i] - 1); ru[R[i]] |= bit; cu[C[i]] |= bit; bu[B[i]] |= bit; }
    for (i = 0; i < g.cells; i++) out[i] = grid[i] ? 0 : g.full & ~(ru[R[i]] | cu[C[i]] | bu[B[i]]);
    return out;
  }

  function conflicts(grid, bw, bh) {
    var g = geom(bw, bh), out = [];
    for (var i = 0; i < g.cells; i++) {
      var v = grid[i];
      if (!v) continue;
      var ps = g.peers[i];
      for (var k = 0; k < ps.length; k++) if (grid[ps[k]] === v) { out.push(i); break; }
    }
    return out;
  }

  function digitLabel(d, mode) {
    d = d | 0;
    if (d <= 0) return '';
    if (mode === 'letters' && d > 9) return String.fromCharCode(55 + d);    // 10 -> 'A' … 16 -> 'G'
    return String(d);
  }

  var UNIT_WORD = { row: 'row', col: 'column', box: 'box' };
  function unitOf(g, u) {
    var n = g.n;
    return u < n ? { kind: 'row', index: u } : u < 2 * n ? { kind: 'col', index: u - n } : { kind: 'box', index: u - 2 * n };
  }

  /* The easiest logical placement now. Eliminations are applied internally (only as many as needed).
   * With a `solution`, a wrong entry is reported first as technique 'fix'. Falls back to 'reveal'. */
  function nextStep(grid, bw, bh, solution, mode) {
    var g = geom(bw, bh), i, lab = function (d) { return digitLabel(d, mode); };
    if (solution) {
      for (i = 0; i < g.cells; i++) if (grid[i] && grid[i] !== solution[i]) {
        return { idx: i, digit: solution[i], technique: 'fix', unit: { kind: 'box', index: g.boxOf[i] },
          text: 'This ' + lab(grid[i]) + ' is wrong; it should be ' + lab(solution[i]) + '.' };
      }
    }
    var L = new Logic(g, grid), used = null, usedTier = 0, s = null;
    if (L.empty === 0) return null;
    if (!L.bad) {
      for (var guard = 0; guard < 4 * g.cells * g.n && !L.bad; guard++) {
        s = L.findSingle();
        if (s || L.bad) break;
        var got = false;
        for (var e = 0; e < ELIMS.length; e++) {
          if (L[ELIMS[e][0]](true)) { if (ELIMS[e][1] >= usedTier) { usedTier = ELIMS[e][1]; used = ELIMS[e][0]; } got = true; break; }
        }
        if (!got) break;
      }
    }
    if (s && !L.bad && (!solution || solution[s.idx] === s.digit)) {
      var unit = unitOf(g, s.u), d = lab(s.digit), text;
      if (s.technique === 'nakedSingle') text = 'only ' + d + ' fits in this cell.';
      else text = d + ' can only go here in this ' + UNIT_WORD[unit.kind] + '.';
      if (used) text = 'After ' + TECH_NAME[used] + ', ' + text;
      else text = text.charAt(0).toUpperCase() + text.slice(1);
      return { idx: s.idx, digit: s.digit, technique: used || s.technique, unit: unit, text: text };
    }
    // reveal: the solution digit of the most constrained empty cell
    var sol = solution;
    if (!sol) { var r = solveCore(grid, g, { limit: 1 }); if (!r.count) return null; sol = r.solution; }
    var cand = candidates(grid, bw, bh), best = -1, bp = 99;
    for (i = 0; i < g.cells; i++) if (!grid[i] && POP[cand[i]] < bp) { bp = POP[cand[i]]; best = i; }
    if (best < 0) return null;
    return { idx: best, digit: sol[best], technique: 'reveal', unit: { kind: 'box', index: g.boxOf[best] },
      text: 'No simple step here, so this cell is revealed: ' + lab(sol[best]) + '.' };
  }

  SDK.Sudoku = {
    SIZES: SIZES, LEVELS: LEVELS, TECHNIQUES: TECHNIQUES, TIER: TIER,
    isAllowed: isAllowed, geom: geom, solve: solve, generateSync: generateSync, generate: generate,
    grade: grade, candidates: candidates, conflicts: conflicts, nextStep: nextStep, digitLabel: digitLabel,
    bands: bands, popcount: pop,
    _runLogic: function (grid, bw, bh, maxTier, solution) { return runLogic(geom(bw, bh), grid, maxTier, solution); },
    _solveCore: solveCore, _BAND_OVERRIDE: BAND_OVERRIDE
  };
})(window.SDK = window.SDK || {});
