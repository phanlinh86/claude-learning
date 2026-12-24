const EAH = require('./load')(['rng.js', 'world.js', 'bot.js']);
const diff = process.argv[2] || 'normal', seed = +(process.argv[3] || 2), skill = +(process.argv[4] || 1);
const w = new EAH.World({ seed, difficulty: diff }); const bot = new EAH.Bot(w, { skill, seed: seed * 7 + 1 });
let t = 0, hist = [];
while (w.phase !== 'over' && t < 300) {
  bot.step(1 / 60); w.update(1 / 60); t += 1 / 60;
  for (const e of w.drainEvents()) {
    if (e.type === 'note' || e.type === 'heart') continue;
    const near = w.plats.filter(P => Math.abs(P.x - w.frog.x) < 400).map(P => `${P.kind}#${P.id}[${(P.x - P.halfW).toFixed(0)},${(P.x + P.halfW).toFixed(0)}]@${P.top.toFixed(0)}`).join(' ');
    hist.push(`${t.toFixed(2)} ${e.type} ${JSON.stringify(e)} frog x=${w.frog.x.toFixed(0)} y=${w.frog.y.toFixed(0)} vx=${w.frog.vx.toFixed(0)} aimed=${w.frog.aimed} day=${w.day.phase}/${w.day.light.toFixed(2)} vis=${w.day.vis.toFixed(0)} | ${near}`);
    if (e.type === 'splash') { console.log(hist.slice(-6).join('\n')); console.log('----'); }
  }
}
