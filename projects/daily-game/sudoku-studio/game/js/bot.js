/* Sudoku Studio — SDK.Bot: a human-like auto-solver used by ?bot=1 and the playtests.
 *
 *   const bot = new SDK.Bot({ skill: 0.5, seed: 7 });
 *   bot.next({ bw, bh, grid, notes, solution })
 *     -> { action: 'place'|'note'|'erase', idx, digit, delay, technique } | null (nothing left to do)
 *
 * It solves with SDK.Sudoku.nextStep (the same logical steps a person would use), sometimes pencils the digit
 * as a note first (lower skill = more notes), and below skill 0.6 occasionally places a wrong digit, which it
 * erases on its next move (to exercise the game's mistake handling). `action: 'note'` means "toggle note
 * `digit` on cell `idx`"; the bot only asks for it when that note is not set yet.
 * `delay` = seconds a person would take: ≈ 1.5–6 s for a 9×9 single at skill 0.5, longer for harder
 * techniques and bigger grids, shorter at high skill. The game divides it by ?speed=N.
 */
(function (SDK) {
  'use strict';
  var M = Math;
  var TECH_SLOW = { nakedSingle: 1, hiddenSingle: 1, fix: 0.8, pointing: 1.35, boxLine: 1.35, nakedPair: 1.6,
    hiddenPair: 1.7, nakedTriple: 2, xWing: 2.1, reveal: 2.3 };

  function Bot(opts) {
    opts = opts || {};
    this.skill = M.max(0, M.min(1, opts.skill === undefined ? 0.5 : +opts.skill || 0));
    this.rng = SDK.RNG(opts.seed === undefined ? 1 : opts.seed);
    this._noted = -1;          // cell whose note we just wrote (so the next move places it)
    this.moves = 0; this.mistakes = 0; this.notesWritten = 0;
  }

  Bot.prototype._think = function (n, tech) {
    var base = 1.5 + 4.5 * (1 - this.skill);                     // skill 0.5 -> 3.75 s mean
    var size = M.pow(n / 9, 0.8);
    return base * size * (TECH_SLOW[tech] || 1) * this.rng.range(0.4, 1.6);
  };

  Bot.prototype.next = function (state) {
    var S = SDK.Sudoku, bw = state.bw, bh = state.bh, grid = state.grid, solution = state.solution;
    var notes = state.notes || [], n = bw * bh, i;
    // 1) erase a wrong digit first (its own deliberate slip, or anything else that is wrong)
    if (solution) {
      for (i = 0; i < grid.length; i++) if (grid[i] && grid[i] !== solution[i]) {
        this.moves++;
        return { action: 'erase', idx: i, digit: 0, delay: this._think(n, 'fix') * 0.5, technique: 'fix' };
      }
    }
    var step = S.nextStep(grid, bw, bh, solution);
    if (!step) return null;
    var idx = step.idx, d = step.digit, bit = 1 << (d - 1);
    // 2) an occasional wrong placement (skill < 0.6), never on the very first move
    if (this.skill < 0.6 && this.moves > 0 && solution && this.rng.next() < (0.6 - this.skill) * 0.3) {
      var cand = S.candidates(grid, bw, bh)[idx] & ~bit, opts = [];
      for (var k = 1; k <= n; k++) if (cand & (1 << (k - 1))) opts.push(k);
      if (!opts.length) for (k = 1; k <= n; k++) if (k !== d) opts.push(k);
      this.moves++; this.mistakes++; this._noted = -1;
      return { action: 'place', idx: idx, digit: this.rng.pick(opts), delay: this._think(n, step.technique), technique: 'slip' };
    }
    // 3) pencil it in first sometimes
    var noteP = 0.15 + 0.6 * (1 - this.skill);
    if (this._noted !== idx && !(notes[idx] & bit) && this.rng.next() < noteP) {
      this._noted = idx; this.moves++; this.notesWritten++;
      return { action: 'note', idx: idx, digit: d, delay: this._think(n, step.technique) * 0.6, technique: step.technique };
    }
    var quick = this._noted === idx;                               // already worked it out for the note
    this._noted = -1; this.moves++;
    return { action: 'place', idx: idx, digit: d, delay: this._think(n, step.technique) * (quick ? 0.35 : 1), technique: step.technique };
  };

  SDK.Bot = Bot;
})(window.SDK = window.SDK || {});
