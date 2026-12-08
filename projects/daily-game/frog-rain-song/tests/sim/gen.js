// generator stats: kinds per zone, gap distribution, fallbacks
const PRS = require('./load')(['rng.js', 'world.js']);
for (const diff of ['easy', 'normal', 'hard']) {
  let fb = 0; const kinds = [{}, {}, {}, {}], gaps = [[], [], [], []];
  for (let seed = 1; seed <= 5; seed++) {
    const w = new PRS.World({ seed, difficulty: diff, config: { hearts: 1e9, maxHearts: 1e9 } });
    w.hop(); w.frog.onGround = false; // fly forever: park frog
    for (let t = 0; t < 250; t += 1 / 60) { w.frog.y = 200; w.frog.vy = 0; w.update(1 / 60); w.drainEvents(); }
    fb += w.genFallbacks || 0;
  }
  // collect from a fresh long gen record
  const w = new PRS.World({ seed: 9, difficulty: diff });
  w.hop(); const seen = new Set();
  for (let t = 0; t < 250; t += 1 / 60) {
    w.frog.y = 200; w.frog.vy = 0; w.frog.onGround = false; w.update(1 / 60); w.drainEvents();
    for (const P of w.plats) if (!seen.has(P.id)) { seen.add(P.id); if (P.gap !== undefined) { const z = P.lvl % 4; kinds[z][P.kind] = (kinds[z][P.kind] || 0) + 1; gaps[z].push(Math.round(P.gap)); } }
  }
  console.log(diff, 'fallbacks', fb, 'level reached', w.level);
  kinds.forEach((k, z) => { const g = gaps[z].sort((a, b) => a - b); console.log('  zone', z, JSON.stringify(k), 'gap min/med/max', g[0], g[g.length >> 1], g[g.length - 1]); });
}
