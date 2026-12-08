// in real play: how often does the automatic rescue boing (after a splash) land on a platform?
const PRS = require('./load')(['rng.js', 'world.js', 'bot.js']); const { MODELS } = require('./models');
const patch = JSON.parse(require('fs').readFileSync(__dirname + '/patch.json', 'utf8'));
for (const diff of ['easy', 'normal', 'hard']) for (const which of ['before', 'after']) {
  let resc = 0, miss = 0;
  for (let seed = 1; seed <= 60; seed++) for (const m of ['kid4', 'adult12']) {
    const w = new PRS.World({ seed, difficulty: diff, config: which === 'after' ? patch[diff] : {}, hearts: 0 });
    w.cfg.hearts = w.cfg.maxHearts = 1e9; w.hearts = w.maxHearts = 1e9;
    const pl = MODELS[m](w, new PRS.RNG(seed)); let t = 0, pending = false;
    while (t < 120 && w.phase !== 'over') {
      pl.step(1 / 60); w.update(1 / 60); t += 1 / 60;
      for (const e of w.drainEvents()) {
        if (e.type === 'splash') { if (pending) miss++; resc++; pending = true; }
        else if (e.type === 'land') pending = false;
      }
    }
  }
  console.log(diff, which, 'rescues', resc, 'missed (splashed again before landing)', miss, (miss / resc * 100).toFixed(1) + '%');
}
