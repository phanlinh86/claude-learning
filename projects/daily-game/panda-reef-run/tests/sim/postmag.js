// Suki's Cupcake Reef — are hits right after a magnet pickup more likely? (player models; playtest)
//   node tests/sim/postmag.js [seeds=60] [patch.json]  → per model/diff: hits per minute overall vs in the 2 s after a pickup,
//   split by kind and by time after pickup (0–1.2 s / 1.2–2 s), plus magnets taken %.
'use strict';
const fs = require('fs');
const { loadPatched } = require('./playtest');
const { makePlayer } = require('./players');
const seeds = +(process.argv[2] || 60), patch = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : null;
const SR = loadPatched(patch);
for (const [model, diff] of [['kidSlow', 'easy'], ['kid', 'easy'], ['kid5', 'easy'], ['adult', 'normal'], ['magChaser', 'normal'], ['magChaser', 'hard']]) {
  let T = 0, hits = 0, post = 0, postT = 0, early = 0, late = 0, spawned = 0, taken = 0; const kinds = {};
  for (let s = 1; s <= seeds; s++) {
    const w = new SR.World({ seed: s, difficulty: diff }), pl = makePlayer(model, w, SR, s, {});
    let t = 0, lastMag = -99; const seen = new Set();
    while (w.phase === 'play' && t < 300) {
      pl.step(1 / 60); w.update(1 / 60); t += 1 / 60;
      for (const o of w.objects) if (o.kind === 'magnet' && !seen.has(o.id)) { seen.add(o.id); spawned++; }
      if (t - lastMag < 2) postT += 1 / 60;
      for (const e of w.drainEvents()) {
        if (e.type === 'magnetGet') { lastMag = t; taken++; }
        if (e.type === 'bump') { hits++; const d = t - lastMag; if (d < 2) { post++; kinds[e.kind] = (kinds[e.kind] || 0) + 1; if (d < 1.2) early++; else late++; } }
      }
    }
    T += t;
  }
  console.log(`${model}/${diff}: hits/min ${(60 * hits / T).toFixed(2)} overall, ${(60 * post / Math.max(postT, 1)).toFixed(2)} in the 2 s after a pickup (${post} hits: ${JSON.stringify(kinds)}, <1.2 s ${early}, 1.2–2 s ${late}); magnets taken ${taken}/${spawned} = ${(100 * taken / spawned).toFixed(0)} %`);
}
