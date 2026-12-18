#!/usr/bin/env node
// Surprise timing probe (report-only): when does the hedgehog / robin / butterflies appear relative to Tutu's spoken prompts?
// Fake-TTS length as hs_voiceflow (300 ms + 75 ms × chars / 0.9). A surprise "during a prompt" = it appeared while the
// current ask's prompt (first or a later step) would still be spoken. Also: surprises per chapter, appear s after the 1st ask,
// surprise rounds where the round ended before it appeared (lost), chapter / session length.
//   node tests/sim/surprise_probe.js [--n 150] [--ages 3,4] [--models typical,slow3] [--config '{…}']
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const L = require('./lib'); const TB = L.TB;
if (!TB.I18N) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'i18n.js'), 'utf8'), { filename: 'i18n.js' });
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 150), CONFIG = JSON.parse(get('config', '{}'));
const MODELS = get('models', 'typical,slow3').split(','), AGES = get('ages', '3,4').split(',').map(Number);
const VPS = Object.keys(L.VIEWPORTS), speakS = t => (300 + 75 * String(t).length / 0.9) / 1000;
const rows = [];
for (const model of MODELS) for (const age of AGES) {
  const A = { surp: 0, chapters: 0, during: 0, duringFirst: 0, lb: 0, lbDuring: 0, ffDuring: 0, after: [], lost: 0, sRounds: 0, sess: [], kinds: {} };
  for (let i = 0; i < N; i++) {
    const o = { model, age, seed: 5000 + i * 31 + age * 3, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config: CONFIG, proto: {} };
    const w = L.mkWorld(o), d = L.makeModel(model, w, age, o.seed + 1);
    w.newSession();
    let t = 0, promptEnd = 0, firstAsk = 0, stepIdx = 0, sRound = false, seen = false;
    while (w.state !== 'sessionDone' && t < 1800) {
      d.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) {
        if (d.onEvent) d.onEvent(e);
        if (e.type === 'level') A.chapters++;
        if (e.type === 'round') { if (sRound && !seen) A.lost++; sRound = !!e.surprise; seen = false; if (sRound) A.sRounds++; }
        if (e.type === 'ask') {
          const txt = TB.I18N.ask(o.lang, e.promptKey, Object.assign({ child: '' }, e.params || {}), { next: !e.first && e.step > 0 });
          promptEnd = w.time + speakS(txt); stepIdx = e.step; if (e.first) firstAsk = w.time;
        }
        if (e.type === 'lamb' || e.type === 'bird' || e.type === 'fireflies') {
          A.surp++; seen = true; A.kinds[e.type] = (A.kinds[e.type] || 0) + 1; A.after.push(w.time - firstAsk);
          const isFF = e.type === 'fireflies'; if (!isFF) A.lb++;
          if (w.time < promptEnd) { if (isFF) A.ffDuring++; else A.lbDuring++; A.during++; if (stepIdx === 0) A.duringFirst++; }
        }
      }
    }
    A.sess.push(w.time / 60);
  }
  const m = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), p = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))] || 0; };
  rows.push(`| ${model} | ${age} | ${(A.surp / A.chapters).toFixed(2)} | ${JSON.stringify(A.kinds)} | ${m(A.after).toFixed(1)} | ${(A.during / A.surp * 100).toFixed(1)} | ${(A.duringFirst / A.surp * 100).toFixed(1)} | ${(A.lbDuring / Math.max(1, A.lb) * 100).toFixed(1)} / ${(A.ffDuring / Math.max(1, A.surp - A.lb) * 100).toFixed(1)} | ${(A.lost / Math.max(1, A.sRounds) * 100).toFixed(1)} | ${m(A.sess).toFixed(2)} / ${p(A.sess, 0.9).toFixed(2)} |`);
}
const out = `# surprise_probe config ${JSON.stringify(CONFIG)}\n\n| model | age | surprises / chapter | kinds | appear s after 1st ask | during a prompt % | during the 1st prompt % | during a prompt: hedgehog+robin % / butterflies % | surprise rounds lost % | session min mean / p90 |\n|---|---|---|---|---|---|---|---|---|---|\n` + rows.join('\n');
console.log(out);
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'surprise_' + (get('tag', 'base')) + '.md'), out + '\n');
