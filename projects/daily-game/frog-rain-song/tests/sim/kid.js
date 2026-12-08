// naive kid model: no prediction. On a platform, taps when the edge is t_tap s away (t_tap ~ U(lo, hi));
// in the air, double-taps when falling below the take-off height with probability pd. Reports chapter-1 splashes.
const PRS = require('./load')(['rng.js', 'world.js']);
const diff = process.argv[2] || 'easy', lo = +(process.argv[3] || -0.05), hi = +(process.argv[4] || 0.5), pd = +(process.argv[5] || 0.5);
let tot = 0, clean = 0, N = 40, hearts = [];
for (let seed = 1; seed <= N; seed++) {
  const w = new PRS.World({ seed, difficulty: diff }); const r = new PRS.RNG(seed * 31);
  w.hop(); let plat = -1, tap = 0, dd = false, t = 0, spl = 0, y0 = 0;
  while (w.level === 0 && w.phase === 'playing') {
    const p = w.frog;
    if (p.onGround) {
      if (p.plat !== plat) { plat = p.plat; tap = r.range(lo, hi); dd = r.next() < pd; }
      const P = w.platById(p.plat);
      const left = (P.x + P.halfW + w.cfg.footSlack - p.x) / w.scrollSpeed;
      if (left < tap) { w.hop(); y0 = p.y; }
    } else if (p.airHops === 0 && tap < 1e8 && w.cfg.coyote - w.coyoteT >= -tap) { w.hop(); tap = 1e9; y0 = p.y; }
    else if (dd && p.airHops === 1 && p.vy > 0 && p.y > y0 + 25) { w.hop(); dd = false; }
    w.update(1 / 60); t += 1 / 60;
    for (const e of w.drainEvents()) if (e.type === 'splash' && e.cost) spl++;
  }
  tot += spl; if (spl === 0) clean++; hearts.push(w.hearts);
}
console.log(`${diff} tap window [${lo},${hi}] s before the edge: chapter 1 splashes/run ${(tot / N).toFixed(2)}, clean ${clean}/${N}, finished ${hearts.filter(h => h > 0).length}/${N}`);
