/* Drizzle's Deep Orchard — DDO.Bot: autopilot for the title demo and high-speed tests (DESIGN §4.4)
 *
 *   var bot = new DDO.Bot(world, { skill: 0.85, seed: 3 });   // skill 0 … 1
 *   bot.step(dt);                                              // call every frame with the same dt as world.update
 *   // opts.kid = true → a "5-year-old" model: mostly random taps next to pieces, sometimes next to a matching one
 *
 * In phase 'aim' the bot picks a cell, "thinks" 0.25–0.6 s while the cursor glides there cell by cell (Drizzle follows),
 * then world.place(c, r). Choosing: every empty cell is scored by simulating the whole resolve instantly on a copy of the
 * board (DDO.World.simulate: rainbow choice, merges, cascades, harvests, crystals) plus a board-shape heuristic
 * (equal pieces side by side, open squares, no trapped pieces, pebbles kept together); the best few are also scored by
 * the best merge the NEXT piece could make afterwards (2-ply lite). Lower skill → softer choice and random taps.
 * Never throws (a failure is stored in bot.error and the bot waits for the next frame).
 */
(function (DDO) {
  'use strict';
  var M = Math;

  var PAIR_W = { 0: 4, 1: 8, 2: 13, 5: 3 };     // value of two equal pieces touching, by code
  var TOP_K = 5;                                  // candidates that get the 2-ply look at the next piece

  function Bot(world, opts) {
    opts = opts || {};
    this.world = world;
    this.skill = M.max(0, M.min(1, opts.skill === undefined ? 0.85 : +opts.skill));
    this.kid = !!opts.kid;
    this.rng = new DDO.RNG(opts.seed === undefined ? 1 : opts.seed);
    this.plan = null; this.t = 0; this.thinkT = 0;
    this.error = null; this.decisions = 0;
  }

  Bot.prototype.step = function (dt) {
    try { this._step(+dt || 0); }
    catch (e) { this.error = String(e && e.stack || e); this.plan = null; }
  };

  Bot.prototype._step = function (dt) {
    var w = this.world;
    if (!w || w.phase !== 'aim' || !w.current) { this.plan = null; return; }
    if (this.plan && !w.isEmpty(this.plan.c, this.plan.r)) this.plan = null;
    if (!this.plan) {
      var p = this.choose();
      if (!p) return;
      var from = w.cursor || { c: M.floor(w.drizzle.x), r: 2 };
      this.plan = { c: p.c, r: p.r, fc: from.c, fr: from.r };
      this.t = 0;
      this.thinkT = this.rng.range(0.25, 0.6) * (this.kid ? 1.6 : 1.2 - 0.3 * this.skill);
      this.decisions++;
    }
    var pl = this.plan;
    this.t += dt;
    var f = M.min(1, this.t / (this.thinkT * 0.7));
    var cc = M.round(pl.fc + (pl.c - pl.fc) * f), cr = M.round(pl.fr + (pl.r - pl.fr) * f);
    if (!w.cursor || w.cursor.c !== cc || w.cursor.r !== cr) w.setCursor(cc, cr);
    if (this.t >= this.thinkT) {
      w.setCursor(pl.c, pl.r);
      w.place(pl.c, pl.r);
      this.plan = null;
    }
  };

  /** the cell to plant in, or null if the board is full */
  Bot.prototype.choose = function () {
    var w = this.world, W = DDO.World, COLS = W.COLS, N = COLS * W.ROWS;
    var codes = w.codes(), empties = [];
    for (var i = 0; i < N; i++) if (codes[i] === -1) empties.push(i);
    if (!empties.length) return null;
    var rng = this.rng;
    if (this.kid) return this._kid(codes, empties);
    if (rng.next() < (1 - this.skill) * 0.5) { var e = rng.pick(empties); return { c: e % COLS, r: (e / COLS) | 0 }; }

    var cur = W.codeOf(w.current), nxt = W.codeOf(w.next), cands = [];
    for (var k = 0; k < empties.length; k++) {
      var j = empties[k], c = j % COLS, r = (j / COLS) | 0;
      var sim = W.simulate(codes, c, r, cur, w.combo);
      var v = sim.apples * 40 + sim.merges * 25 + sim.crystals * 30 + sim.points * 0.02 + this._shape(sim.codes);
      if (!sim.merges && w.dry >= W.CONFIG.DRY_LIMIT - 1 && w.combo > 0) v -= 12;
      // pebbles: keep them out of the plants' way (edges, next to other pebbles)
      if (sim.as === 5 && !sim.merges) v += (c === 0 || c === COLS - 1 ? 3 : 0) + (r === W.ROWS - 1 ? 2 : 0);
      cands.push({ c: c, r: r, v: v, sim: sim });
    }
    cands.sort(function (a, b) { return b.v - a.v || a.r - b.r || a.c - b.c; });
    if (this.skill >= 0.5 && nxt !== -1) {
      var top = M.min(TOP_K, cands.length);
      for (var t = 0; t < top; t++) cands[t].v += 0.6 * this._bestNext(cands[t].sim.codes, nxt, w.combo);
      cands.sort(function (a, b) { return b.v - a.v || a.r - b.r || a.c - b.c; });
    }
    if (this.skill >= 0.98) return cands[0];
    // softmax over the values: temperature grows as skill falls
    var T = 1 + (1 - this.skill) * 40, best = cands[0].v, sum = 0, ws = [];
    for (var q = 0; q < cands.length; q++) { var x = M.exp((cands[q].v - best) / T); ws.push(x); sum += x; }
    var roll = rng.next() * sum;
    for (q = 0; q < cands.length; q++) { roll -= ws[q]; if (roll < 0) return cands[q]; }
    return cands[0];
  };

  /** board shape: equal neighbours, open squares, trapped pieces */
  Bot.prototype._shape = function (g) {
    var W = DDO.World, COLS = W.COLS, ROWS = W.ROWS, N = COLS * ROWS, v = 0, empty = 0;
    for (var i = 0; i < N; i++) {
      var k = g[i];
      if (k === -1) { empty++; continue; }
      var c = i % COLS, same = 0, open = 0;
      if (c < COLS - 1) { if (g[i + 1] === k) v += PAIR_W[k] || 0; }
      if (i < N - COLS) { if (g[i + COLS] === k) v += PAIR_W[k] || 0; }
      if (c > 0) { if (g[i - 1] === k) same++; else if (g[i - 1] === -1) open++; }
      if (c < COLS - 1) { if (g[i + 1] === k) same++; else if (g[i + 1] === -1) open++; }
      if (i >= COLS) { if (g[i - COLS] === k) same++; else if (g[i - COLS] === -1) open++; }
      if (i < N - COLS) { if (g[i + COLS] === k) same++; else if (g[i + COLS] === -1) open++; }
      if (!same && !open) v -= k === 5 ? 1 : 3 * (k + 1);
    }
    v += empty * 2;
    if (empty < 7) v -= (7 - empty) * (7 - empty) * 3;
    return v;
  };

  /** the best immediate merge value the next piece could make on board g */
  Bot.prototype._bestNext = function (g, code, combo) {
    var W = DDO.World, COLS = W.COLS, N = g.length, best = 0;
    for (var i = 0; i < N; i++) {
      if (g[i] !== -1) continue;
      var c = i % COLS, r = (i / COLS) | 0;
      if (code !== 7 && W.groupAt(g, c, r, code).length < W.CONFIG.MERGE_MIN) continue;
      var s = W.simulate(g, c, r, code, combo), v = s.apples * 40 + s.merges * 25 + s.crystals * 30;
      if (v > best) best = v;
    }
    return best;
  };

  /** "5-year-old": 40 % next to a matching piece, 45 % next to any piece, 15 % anywhere */
  Bot.prototype._kid = function (codes, empties) {
    var W = DDO.World, COLS = W.COLS, ROWS = W.ROWS, rng = this.rng, cur = W.codeOf(this.world.current);
    var match = [], adj = [];
    for (var k = 0; k < empties.length; k++) {
      var i = empties[k], c = i % COLS, r = (i / COLS) | 0, nb = [], m = false, a = false;
      if (c > 0) nb.push(i - 1);
      if (c < COLS - 1) nb.push(i + 1);
      if (r > 0) nb.push(i - COLS);
      if (r < ROWS - 1) nb.push(i + COLS);
      for (var q = 0; q < nb.length; q++) {
        var n = codes[nb[q]];
        if (n !== -1) { a = true; if (n === cur || (cur === 7 && n !== 5)) m = true; }
      }
      if (m) match.push(i);
      if (a) adj.push(i);
    }
    var x = rng.next(), pick;
    if (x < 0.4 && match.length) pick = rng.pick(match);
    else if (x < 0.85 && adj.length) pick = rng.pick(adj);
    else pick = rng.pick(empties);
    return { c: pick % COLS, r: (pick / COLS) | 0 };
  };

  DDO.Bot = Bot;
})(window.DDO = window.DDO || {});
