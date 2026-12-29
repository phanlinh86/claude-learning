#!/usr/bin/env node
// Sudoku Studio — headless bot playthroughs: the bot solves generated puzzles at several skills, every move is
// validated, and the simulated human solve time (sum of the bot's delays) is reported per size x level.
//   node tests/sim/botsim.js [puzzlesPerCell=5]
'use strict';
const { load } = require('../unit/load');
const SDK = load(['rng.js', 'sudoku.js', 'bot.js']);
const S = SDK.Sudoku;
const N = +process.argv[2] || 5;
const SKILLS = [0.2, 0.5, 0.9];
let bad = 0;

function play(p, skill, seed) {
  const { bw, bh } = p, grid = p.puzzle.slice(), notes = new Array(grid.length).fill(0);
  const bot = new SDK.Bot({ skill, seed }); let t = 0, moves = 0, slips = 0;
  const hints = {};
  for (;;) {
    const a = bot.next({ bw, bh, grid, notes, solution: p.solution });
    if (!a) break;
    if (++moves > grid.length * 5) { bad++; break; }
    t += a.delay;
    hints[a.technique] = (hints[a.technique] || 0) + 1;
    if (p.puzzle[a.idx]) { bad++; console.log('touched a given'); break; }
    if (a.action === 'place') { if (grid[a.idx]) bad++; grid[a.idx] = a.digit; if (a.digit !== p.solution[a.idx]) slips++; }
    else if (a.action === 'erase') grid[a.idx] = 0;
    else notes[a.idx] ^= 1 << (a.digit - 1);
  }
  if (grid.some((v, i) => v !== p.solution[i])) { bad++; console.log('unsolved', bw, bh); }
  return { t, moves, slips, hints };
}

console.log(`| Box | Level | ${SKILLS.map(s => `skill ${s} (min)`).join(' | ')} | slips @0.2 |\n|---|---|${SKILLS.map(() => '---|').join('')}---|`);
for (const [bw, bh] of S.SIZES) for (const d of S.LEVELS) {
  const tot = SKILLS.map(() => 0); let slips = 0;
  for (let s = 1; s <= N; s++) {
    const p = S.generateSync({ bw, bh, difficulty: d, seed: 500 + s });
    SKILLS.forEach((k, i) => { const r = play(p, k, s); tot[i] += r.t; if (i === 0) slips += r.slips; });
  }
  console.log(`| ${bw}×${bh} | ${d} | ${tot.map(x => (x / N / 60).toFixed(1)).join(' | ')} | ${(slips / N).toFixed(1)} |`);
}
console.log(bad ? `\nFAIL ${bad} invalid playthroughs` : '\nPASS all playthroughs valid');
process.exit(bad ? 1 : 0);
