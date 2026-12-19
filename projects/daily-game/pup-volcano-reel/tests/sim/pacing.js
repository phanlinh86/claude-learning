#!/usr/bin/env node
// Gizmo's Apple Splash — headless pacing sim (world + bot / player models), numbers for docs/MECHANICS.md.
// Run from the project folder:  node tests/sim/pacing.js [seeds=12] [minutes=10] [--set '{"clawGravityK":0.4}'] [--tag x]
// Prints and saves tests/sim/results/pacing[-tag].json: per difficulty × player, floor seconds for each gravity
// of the first loop (1×, 0.7×, 1.3×, 0.5×) and overall stats.
'use strict';
const fs = require('fs');
const path = require('path');
const { load } = require('../unit/load');
const players = require('./players');
const argv = process.argv.slice(2);
let set = null, tag = '';
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--set') { set = JSON.parse(argv[i + 1]); argv.splice(i, 2); i--; }
  else if (argv[i] === '--tag') { tag = '-' + argv[i + 1]; argv.splice(i, 2); i--; }
}
const PR = load(['rng.js', 'world.js', 'bot.js']);
for (const k in set || {}) { const ks = k.split('.'); let o = PR.CONFIG; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = set[k]; }
const SEEDS = +argv[0] || 12, MIN = +argv[1] || 10, G = PR.CONFIG.gravityZone;
const MODELS = [['bot 0.50', 'bot', { skill: 0.5 }], ['bot 0.75', 'bot', { skill: 0.75 }], ['bot 0.95', 'bot', { skill: 0.95 }], ['kid 5-6', 'kid', {}], ['casual adult', 'adult', {}]];
const med = a => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const rows = [], json = { seeds: SEEDS, minutes: MIN, set, gravityZone: G, cells: {} };
for (const diff of ['easy', 'normal', 'hard']) for (const [label, kind, opts] of MODELS) {
  let t = 0, zones = 0, flakes = 0, snaps = 0, esc = 0, over = 0;
  const byZone = [[], [], [], []], later = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const w = new PR.World({ seed, difficulty: diff, width: 960, height: 540 });
    const p = players.make(kind, PR, w, Object.assign({ seed: seed * 7 }, opts));
    let s = 0; const dt = 1 / 60;
    while (s < MIN * 60 && w.phase !== 'over') { p.step(dt); w.update(dt); w.drainEvents(); s += dt; }
    t += s; zones += w.level; flakes += w.totalFlakes; snaps += w.stats.snaps; esc += w.stats.escapes; over += w.phase === 'over' ? 1 : 0;
    w.stats.zoneTimes.forEach((z, i) => (i < 4 ? byZone[i] : later).push(z));
  }
  const row = { diff, player: label };
  byZone.forEach((a, z) => { row[G[z] + '× s'] = a.length ? med(a).toFixed(0) + (a.length < SEEDS ? '*' : '') : '–'; });
  Object.assign(row, { 'L5+ s': later.length ? med(later).toFixed(0) : '–', floors: (zones / SEEDS).toFixed(1), 'apples/min': (flakes / (t / 60)).toFixed(1),
    'snaps/floor': (snaps / Math.max(1, zones + SEEDS)).toFixed(2), 'esc/floor': (esc / Math.max(1, zones + SEEDS)).toFixed(2), over: over + '/' + SEEDS });
  rows.push(row);
  json.cells[diff + '|' + label] = { byGravity: Object.fromEntries(byZone.map((a, z) => [G[z], { n: a.length, median: med(a), all: a }])), laterMedian: med(later),
    floors: zones / SEEDS, applesPerMin: flakes / (t / 60), snapsPerFloor: snaps / Math.max(1, zones + SEEDS), escPerFloor: esc / Math.max(1, zones + SEEDS), gameOvers: over };
}
console.table(rows);
console.log('* = not every seed reached that floor within ' + MIN + ' min');
fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'results', 'pacing' + tag + '.json'), JSON.stringify(json, null, 1));
