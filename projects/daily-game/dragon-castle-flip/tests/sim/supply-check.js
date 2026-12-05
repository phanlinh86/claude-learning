// Static check of the supply rule (no player): generate long tracks (every difficulty, 2 loops = 8 chapters) and
// measure the longest stretch without a firefly, in seconds of travel at the target speed, ignoring calm stretches
// (safe start, chapter doors: the lantern timer is frozen there). Before vs after the proposal.
//   node tests/sim/supply-check.js [seeds=40]
'use strict';
const L = require('./lib');
const TP = require('./twist-patch');
const N = +(process.argv[2] || 40);
const builds = { before: L.makeRF({}), after: L.makeRF({ worldSrc: TP.patchedSource() }) };
const rows = [];
for (const [name, SF] of Object.entries(builds)) for (const diff of ['easy', 'normal', 'hard']) {
  let worst = 0, over = 0, n = 0, perMin = 0, mins = 0; const gaps = [];
  for (let seed = 1; seed <= N; seed++) {
    const w = new SF.World({ seed, difficulty: diff, width: 960, height: 540 });
    const xs = [];
    const end = () => w.plans.length > 8 ? w.plans[8].startX : Infinity;
    let guard = 0;
    while (w.gen.frontier < end() && guard++ < 4000) { w.cam.x = w.gen.frontier - w.layout.width; w._generate(); }
    for (const f of w.leaves) xs.push(f.baseX);
    const ux = [...new Set(xs)].sort((a, b) => a - b).filter(x => x < end());
    for (let i = 1; i < ux.length; i++) {
      const a = ux[i - 1], b = ux[i];
      let calm = false; for (const c of w.calm) if (c.x1 > a && c.x0 < b) calm = true;
      if (calm) continue;
      const t = (b - a) / w.speedTarget(a);
      gaps.push(t); n++; worst = Math.max(worst, t); if (t > 0.5 * w.comboWindow) over++;
    }
    const secs = (end() - w.plans[0].startX) / w.speedTarget(w.plans[0].startX + 1);   // rough
    perMin += ux.length; mins += secs / 60;
  }
  gaps.sort((a, b) => a - b);
  rows.push('| ' + name + ' | ' + diff + ' | ' + SF.World.CONFIG.combo.window[diff] + ' | ' + (perMin / mins).toFixed(0) + ' | ' + gaps[Math.floor(0.5 * gaps.length)].toFixed(2) + ' / ' + gaps[Math.floor(0.99 * gaps.length)].toFixed(2) + ' | ' + worst.toFixed(2) + ' | ' + (100 * over / n).toFixed(2) + ' |');
}
console.log('Supply check: ' + N + ' seeds × 8 chapters per row (track only, no player)\n');
console.log('| build | diff | window s | fireflies / min (approx.) | gap p50 / p99 s | longest gap s | gaps > ½ window % |\n|---|---|---|---|---|---|---|\n' + rows.join('\n'));
