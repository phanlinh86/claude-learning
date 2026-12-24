// Re-create the e2e soak headlessly: diff=hard, skill=0.3, bot seed 11, world seed 11 + game index.
// node tests/sim/soak.js [diff] [skill] [games]
const EAH = require('./load')(['rng.js', 'world.js', 'bot.js']);
const diff = process.argv[2] || 'hard', skill = +(process.argv[3] || 0.3), G = +(process.argv[4] || 20);
let tot = 0, cleared = 0, onL1 = 0;
for (let g = 0; g < G; g++) {
  const w = new EAH.World({ seed: 11 + g, difficulty: diff }); const bot = new EAH.Bot(w, { skill, seed: 11 });
  let t = 0, tL1 = -1;
  while (w.phase !== 'over' && t < 900) { bot.step(1 / 60); w.update(1 / 60); t += 1 / 60; if (w.level >= 1 && tL1 < 0) tL1 = t; }
  tot += t; if (w.level >= 1) { cleared++; onL1 += t - tL1; }
  console.log(`game ${g} seed ${11 + g}: died at ${t.toFixed(0)} s, level ${w.level}${tL1 > 0 ? `, ${(t - tL1).toFixed(0)} s past planet 1` : ''}`);
}
console.log(`${diff} skill ${skill}: ${cleared}/${G} games cleared planet 1; mean game ${(tot / G).toFixed(0)} s; game-time on planet ≥2 ${(onL1 / tot * 100).toFixed(0)} % (a 5 s poll at speed 16 samples every 80 game-s)`);
