// Long-run health check (report-only): very long games with players that survive (bot 1.0, careless adult) and ones
// that do not (spam, idler), tracking every world array's length, NaN, stalls, stuck rescues, and that the level
// keeps advancing. Unbounded growth shows as a max length that grows with run time.
//   node tests/sim/health.js [minutes=30]
'use strict';
const L = require('./lib');
const P = require('./players');
const MIN = +(process.argv[2] || 30);
const MK = L.makeRF({});
const ARR = ['roofs', 'rails', 'obstacles', 'leaves', 'hazards', 'lamps', 'calm', 'plans', 'events'];
const WHO = {
  'bot 1.0': () => P.botPlayer(MK, 1),
  'bot 0.9': () => P.botPlayer(MK, 0.9),
  'careless adult': s => P.hazardOnly(MK, s),
  'spam 4/s': s => P.spamPlayer(MK, s, 250),
  'never-flip idler': () => P.neverTap()
};
const out = ['| player | diff | seed | game s | phase | levels | max len ' + ARR.join('/') + ' (first half → second half) | NaN | stall frames | longest rescue s | max dt between level-ups s |',
  '|---|---|---|---|---|---|---|---|---|---|---|'];
for (const [name, mk] of Object.entries(WHO)) for (const diff of ['easy', 'normal', 'hard']) for (const seed of [1, 2]) {
  const p = mk(seed), w = new MK.World({ seed, difficulty: diff, width: 960, height: 540 });
  if (p.attach) p.attach(w, seed);
  const T = MIN * 60, dt = 1 / 60; let t = 0, nan = 0, stall = 0, resc = 0, maxResc = 0, lastD = 0, lastLv = 0, maxLvGap = 0, lvs = 0;
  const mx = [ARR.map(() => 0), ARR.map(() => 0)];
  while (t < T) {
    p.step(dt, w, t); w.update(dt); t += dt;
    for (const e of w.drainEvents()) if (e.type === 'levelUp') { lvs++; maxLvGap = Math.max(maxLvGap, t - lastLv); lastLv = t; }
    const half = t < T / 2 ? 0 : 1;
    ARR.forEach((k, i) => { const a = w[k]; if (a && a.length > mx[half][i]) mx[half][i] = a.length; });
    const h = w.hero;
    if (![h.x, h.y, h.vy, w.speed, w.score, w.cam.x, w.mult, w.comboT].every(isFinite)) nan++;
    if (w.phase === 'run' && w.distance <= lastD) stall++;
    lastD = w.distance;
    if (h.state === 'rescue') { resc += dt; maxResc = Math.max(maxResc, resc); } else resc = 0;
    if (w.phase === 'over') break;
  }
  out.push('| ' + [name, diff, seed, t.toFixed(0), w.phase, lvs, mx[0].join('/') + ' → ' + mx[1].join('/'), nan, stall, maxResc.toFixed(2), maxLvGap.toFixed(0)].join(' | ') + ' |');
  process.stderr.write('.');
}
console.log('\nLong-run health, ≤ ' + MIN + ' min of game time per row (960×540, dt 1/60)\n\n' + out.join('\n'));
