// bed share + chosen-kind success per zone for a config override: node tests/sim/variety.js '{"gustScroll":0.12}'
const PRS = require('./load')(['rng.js', 'world.js']);
const over = JSON.parse(process.argv[2] || '{}');
for (const diff of ['easy', 'normal', 'hard']) {
  const share = [];
  for (let z = 0; z < 4; z++) share.push({ n: 0, bed: 0 });
  for (let seed = 1; seed <= 4; seed++) {
    const w = new PRS.World({ seed, difficulty: diff, config: over }); w.hop(); const seen = new Set();
    for (let t = 0; t < 240; t += 1 / 30) {
      w.frog.y = 200; w.frog.vy = 0; w.frog.onGround = false; w.update(1 / 30); w.drainEvents();
      for (const P of w.plats) if (!seen.has(P.id)) { seen.add(P.id); if (P.gap !== undefined && !P.first) { const s = share[P.lvl % 4]; s.n++; if (P.kind === 'bed') s.bed++; } }
    }
  }
  console.log(diff.padEnd(7), share.map(s => (100 * s.bed / s.n).toFixed(0) + '%').join(' '));
}
