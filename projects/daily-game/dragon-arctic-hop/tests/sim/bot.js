const EAH = require('./load')(['rng.js', 'world.js', 'bot.js']);
const diffs = (process.argv[2] || 'easy,normal,hard').split(','), skills = (process.argv[3] || '1,0.85,0.5').split(',').map(Number);
const N = +(process.argv[4] || 4), CAP = +(process.argv[5] || 600);
for (const diff of diffs) for (const skill of skills) {
  const rows = [];
  for (let seed = 1; seed <= N; seed++) {
    const w = new EAH.World({ seed, difficulty: diff }); const bot = new EAH.Bot(w, { skill, seed: seed * 7 + 1 });
    let t = 0; const t0 = Date.now(); const spl = [];
    while (w.phase !== 'over' && t < CAP) { bot.step(1 / 60); w.update(1 / 60); t += 1 / 60; for (const e of w.drainEvents()) if (e.type === 'splash') spl.push(Math.round(t) + ':' + w.zone + w.day.phase[0]); }
    rows.push(`t=${t.toFixed(0)} lvl=${w.level} sc=${w.score} notes=${w.noteCount} night=${w.stats.nightNotes} spl=${w.stats.splashes} dbl=${bot.stats.doubles} ms=${Date.now() - t0} ${spl.slice(0, 6).join(' ')}`);
  }
  console.log(diff, skill); rows.forEach(r => console.log('   ', r));
}
