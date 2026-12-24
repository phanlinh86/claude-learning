// Planet-1 splash diagnostics for a parametrised child model.
// node tests/sim/diag.js '<model opts json>' [patch.json] [N]
const fs = require('fs'), path = require('path');
const EAH = require('./load')(['rng.js', 'world.js', 'bot.js']);
const src = fs.readFileSync(path.join(__dirname, 'models.js'), 'utf8');
const human = new Function('module', 'require', src + '\nreturn human;')({ exports: {} }, require);
const o = Object.assign({ jitter: 0.30, bias: 0.05, aware: 0, dbl: 0.15, forget: 0.10, forgetMin: 1, forgetMax: 2.5, save: 'kid', saveP: 0.4, react: [0.5, 0.7] }, JSON.parse(process.argv[2] || '{}'));
const cfg = process.argv[3] ? (JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).easy || {}) : {};
const N = +(process.argv[4] || 60);
let spl = 0, T = 0, clear = 0, plats = 0, short = 0, long = 0, walk = 0;
for (let s = 1; s <= N; s++) {
  const w = new EAH.World({ seed: 1000 + s, difficulty: 'easy', config: cfg }); const rng = new EAH.RNG(s * 7919 + 17);
  const pl = human(w, rng, o); let t = 0, gh = false, last = null;
  while (w.phase !== 'over' && w.level === 0 && t < 70) {
    if (w.frog.onGround) last = w.platById(w.frog.plat);
    pl.step(1 / 60); w.update(1 / 60); t += 1 / 60;
    for (const e of w.drainEvents()) {
      if (e.type === 'hop' && e.n === 1) gh = true;
      if (e.type === 'land') { gh = false; if (e.score) plats++; }
      if (e.type === 'splash' && e.cost) { spl++; const B = last && w.plats.find(P => P.from === last.id); if (!gh) walk++; else if (B && e.x < B.x - B.halfW) short++; else long++; gh = false; }
    }
  }
  T += t; if (w.level >= 1) clear++;
}
console.log(JSON.stringify(o), `| planet1 splashes/min ${(spl / T * 60).toFixed(2)} (walkedOff ${walk}, short ${short}, long ${long}) per platform ${(spl / plats * 100).toFixed(1)}% | cleared ${clear}/${N}`);
