#!/usr/bin/env node
// Tutu's Mushroom Band — was the NUMBER of a beat ask heard before the first counted beat cut the prompt? (report-only)
// Reads tests/sim/out/voiceflow_<tag>.json (hs_voiceflow.js --level 2 …). A beat prompt starts with the number phrase
// ("Three times!" / "Ba cái nhé!"); with the fake TTS (300 ms + 75 ms × chars / rate 0.9) that phrase needs
// 300 + 75 × len / 0.9 ms. Number heard = the prompt played at least that long (ended or cut later).
//   node tests/sim/beat_prompt_check.js beat drum
'use strict';
const path = require('path');
const BEAT = /(beat the big pot|gõ nồi to|beat the big drum|gõ trống to)/i;   // kitchen band: "pot" / "nồi" (drum kept for forks)
for (const tag of process.argv.slice(2)) {
  const runs = require(path.join(__dirname, 'out', 'voiceflow_' + tag + '.json'));
  for (const x of runs) {
    let n = 0, heard = 0; const ex = [], cutAt = [];
    for (const u of x.lines) {
      if (!BEAT.test(u.text)) continue;
      const first = u.text.split('!')[0] + '!', need = (300 + 75 * first.length / 0.9) / 1000;
      n++; if (u.how === 'end' || u.d >= need - 0.05) heard++; else ex.push(`${u.d.toFixed(1)} s of ${need.toFixed(1)} s: ${u.text}`);
      if (u.how === 'cut') cutAt.push(u.d);
    }
    console.log(JSON.stringify({ tag, lang: x.lang, beatPrompts: n, numberHeard: heard, cutAfterS: cutAt.map(d => +d.toFixed(1)), missed: ex.slice(0, 6) }));
  }
}
