#!/usr/bin/env node
// Kiko's Volcano Lagoon — boop-chain probe: Kiko swims at a wrong-colour star (offset 0–18 px from her line,
// the finger far beyond it, like a child who keeps pointing at the same spot). How many times is the SAME star
// booped in the next 3 s, and where does it end up? Report-only.
//   node tests/sim/boopchain.js [N]      VARIANTS=file.json → {label: {diff: overrides}}
'use strict';
const fs = require('fs');
const { load } = require('../unit/load');
const VL = load(['rng.js', 'world.js']);
const N = +process.argv[2] || 300;
const variants = Object.assign({ current: {} }, process.env.VARIANTS ? JSON.parse(fs.readFileSync(process.env.VARIANTS, 'utf8')) : {});
const rows = [];
for (const label in variants) for (const diff of ['easy', 'normal', 'hard']) {
  if (label !== 'current' && !variants[label][diff]) continue;
  for (const lap of [0, 2]) {
    const cfg = Object.assign({}, VL.DIFFICULTY[diff], variants[label][diff] || {}, { notesOnField: 0, matchOnField: 0 });
    const rng = new VL.RNG(5);
    const hist = [0, 0, 0, 0, 0]; let lostS = 0;
    for (let k = 0; k < N; k++) {
      const w = new VL.World({ seed: 11 + k, config: cfg });
      w.setArena(28, 76, 932, 516, []); w.reset(); w.startLevel(4 * lap);
      while (w.state !== 'playing') w.update(1 / 60);
      w.notes.length = 0; w.drainEvents();
      const s = w.hero; s.x = 200; s.y = 296; s.heading = 0; s.turn = 0; s.speed = w._baseSpeed;
      const off = rng.range(-18, 18), kind = (w.color + 1) % 4;
      w.notes.push({ id: 5000, x: 330, y: 296 + off, kind, gold: false, worth: 1, t: 1, state: 'idle', life: 0, vx: 0, vy: 0, z: 0, vz: 0, heading: 0, recolor: 0, fromKind: kind, _px: 330, _py: 296 + off });
      let n = 0, t = 0;
      const t0 = w.time;
      while (t < 3) {
        w.setTarget(900, 296 + off); w.update(1 / 60); t += 1 / 60;
        for (const e of w.drainEvents()) if (e.type === 'wrong') { n++; if (n === 1) {} }
      }
      void t0; hist[Math.min(4, n)]++; lostS += w.time - t0;
    }
    rows.push(`| ${label} | ${diff} | lap ${lap + 1} | ${hist.map(h => (100 * h / N).toFixed(1) + '%').join(' / ')} | ${((hist[2] + hist[3] + hist[4]) / Math.max(1, N - hist[0]) * 100).toFixed(1)} % |`);
  }
}
const md = `# Boop-chain probe (${N} straight runs per row: a wrong star 130 px ahead, ±18 px off the line, the finger beyond it)\n\n| Variant | Diff | Lap | Same-star boops in 3 s: 0 / 1 / 2 / 3 / 4+ | Chains (≥ 2) per first boop |\n|---|---|---|---|---|\n` + rows.join('\n') + '\n';
fs.mkdirSync(__dirname + '/results', { recursive: true });
fs.writeFileSync(__dirname + '/results/boopchain' + (process.env.VARIANTS ? '-variants' : '') + '.md', md);
console.log(md);
