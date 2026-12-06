#!/usr/bin/env node
// Nana's Hay Wagon Puzzle — where a session's time goes (report-only): seconds per session in each world state / phase
// (intro, round:enter, round:play, roundDone:alive, roundDone:turn, talk, levelDone), rounds per session, talk s per chapter.
//   node tests/sim/time_budget.js [--n 40] [--ages 3,4] [--models typical,slow3] [--config '{…}']
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), AGES = get('ages', '3,4').split(',').map(Number), MODELS = get('models', 'typical,slow3').split(','), config = JSON.parse(get('config', '{}'));
const VPS = Object.keys(L.VIEWPORTS), DT = 1 / 30;
const out = [];
for (const model of MODELS) for (const age of AGES) {
  const acc = {}, sess = [], rounds = [];
  for (let i = 0; i < N; i++) {
    const w = L.mkWorld({ age, lang: i % 2 ? 'vi' : 'en', vp: VPS[i % VPS.length], seed: 3300 + i * 29 + age, config });
    const kid = L.makeModel(model, w, age, 3301 + i * 29 + age);
    w.newSession(); let nr = 0;
    for (let t = 0; t < 1800 && w.state !== 'sessionDone'; t += DT) {
      const k = w.state + (w.phase ? ':' + w.phase : '');
      kid.step(DT); w.update(DT);
      acc[k] = (acc[k] || 0) + DT;
      for (const e of w.drainEvents()) { kid.onEvent(e); if (e.type === 'roundDone') nr++; }
    }
    sess.push(w.time); rounds.push(nr);
  }
  const keys = Object.keys(acc).sort();
  out.push(`| ${model} | ${age} | ${(L.mean(sess) / 60).toFixed(2)} (p90 ${(L.pct(sess, 0.9) / 60).toFixed(2)}) | ${L.mean(rounds).toFixed(1)} | ` + keys.map(k => `${k} ${(acc[k] / N).toFixed(1)}`).join(' · ') + ' |');
}
console.log(`# time_budget n=${N} config ${JSON.stringify(config)}\n\n| model | age | session min | rounds | s per session by state:phase |\n|---|---|---|---|---|\n` + out.join('\n'));
