#!/usr/bin/env node
// Tobi's Chalk Dots — content statistics (report-only): per age × topic, over many generated chapters (4 rounds each, the way
// the world calls makeRound): validity, dots per round, decoys per step, relaxed decoy placements, templates used + repeats
// inside a chapter, the asked values, make time.   node tests/sim/content_stats.js [chapters=200]
'use strict';
const L = require('./lib'); const TC = L.TC, C = TC.Content;
const N = +(process.argv[2] || 200);
const out = ['| age | topic | mode | rounds | invalid | dots (rounds 1–3) min–max · mean | decoys / step | relaxed band / segment % | templates (most used %) | repeat in a chapter | asked values | ms / round |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|'];
let bad = 0;
for (const age of [3, 4, 5, 6, 7]) for (const topic of C.TOPICS) {
  const st = { n: 0, invalid: 0, N: [], dec: [], band: 0, seg: 0, steps: 0, tpl: {}, rep: 0, vals: {}, ms: 0, mode: '' };
  for (let c = 0; c < N; c++) {
    const rng = new TC.RNG(9000 + c * 13 + age), prev = [];
    for (let ri = 0; ri < 4; ri++) {
      const t0 = process.hrtime.bigint();
      const r = C.makeRound(topic, { age, lang: c % 2 ? 'vi' : 'en', rng, roundIndex: ri, prevPics: prev.slice(), short: ri === 3 && c % 5 === 0 });
      st.ms += Number(process.hrtime.bigint() - t0) / 1e6;
      st.n++; st.mode = r.mode;
      if (C.validate(r)) { st.invalid++; bad++; }
      if (ri > 0) st.N.push(r.N);
      st.tpl[r.templateId] = (st.tpl[r.templateId] || 0) + 1;
      if (prev.includes(r.templateId)) st.rep++;
      r.steps.forEach(s => {
        st.steps++; st.dec.push(s.decoys.length);
        if (s.relaxed === 'band') st.band++; if (s.relaxed === 'segment') st.seg++;
        const v = String(s.nameValue); st.vals[v] = (st.vals[v] || 0) + 1;
      });
      prev.push(r.templateId);
    }
  }
  const top = Object.entries(st.tpl).sort((a, b) => b[1] - a[1]);
  const vals = Object.keys(st.vals).length > 12 ? Object.keys(st.vals).length + ' values' : Object.keys(st.vals).sort().join(' ');
  out.push(`| ${age} | ${topic} | ${st.mode} | ${st.n} | ${st.invalid} | ${Math.min(...st.N)}–${Math.max(...st.N)} · ${L.f1(L.mean(st.N))} | ${L.mean(st.dec).toFixed(2)} | ${(st.band / st.steps * 100).toFixed(1)} / ${(st.seg / st.steps * 100).toFixed(1)} | ${top.length} (${top[0][0]} ${(top[0][1] / st.n * 100).toFixed(0)}) | ${st.rep} | ${vals} | ${(st.ms / st.n).toFixed(2)} |`);
}
console.log(out.join('\n'));
console.log(bad ? `\n${bad} INVALID rounds` : '\nall rounds valid');
process.exit(bad ? 1 : 0);
