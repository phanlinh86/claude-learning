#!/usr/bin/env node
// Independent check (report-only) of 'initial' rounds with the garden animals: no two drums in a round share an initial
// (dog / duck = D in EN; chó / chuột = C in VI), the frog (ếch) never appears in VI initial rounds, each ask has exactly one
// matching drum, and the asked letter is that drum's initial.   node tests/sim/initial_check.js [rounds=20000]
'use strict';
const L = require('./lib'); const TB = L.TB, C = TB.Content;
const N = +(process.argv[2] || 20000);
const ini = (a, lang) => TB.TOY_WORDS[lang][a].normalize('NFD').replace(/[\u0300-\u036f]/g, '').charAt(0).toUpperCase();
const res = {};
for (const lang of ['en', 'vi']) for (const age of [6, 7]) {
  const st = res[lang + age] = { rounds: 0, drums: {}, dupInitial: 0, frogVi: 0, ambiguous: 0, wrongLetter: 0, dPairs: 0, maxDrums: 0 };
  for (let i = 0; i < N; i++) {
    const rng = new TB.RNG(4242 + i * 7 + age);
    const r = C.makeRound('initial', { age, lang, rng, roundIndex: i % 4, level: i % 4 ? 1 : 0, short: i % 9 === 0, usedKeys: [], prevAns: null, prevAnsRun: 0 });
    st.rounds++;
    const an = r.drums.map(d => d.thing.animal);
    st.maxDrums = Math.max(st.maxDrums, an.length);
    an.forEach(a => { st.drums[a] = (st.drums[a] || 0) + 1; });
    const ins = an.map(a => ini(a, lang));
    if (new Set(ins).size !== ins.length) st.dupInitial++;
    if (lang === 'en' && an.includes('dog') && an.includes('duck')) st.dPairs++;
    if (lang === 'vi' && an.includes('dog') && an.includes('mouse')) st.dPairs++;
    if (lang === 'vi' && an.includes('frog')) st.frogVi++;
    for (const s of r.steps) {
      const L0 = s.params ? s.params.letter : null;
      const m = r.drums.filter(d => ini(d.thing.animal, lang) === L0);
      if (m.length !== 1) st.ambiguous++;
      else if (!s.targets.includes(m[0].id)) st.wrongLetter++;
    }
  }
}
console.log(JSON.stringify(res, null, 1));
const bad = Object.values(res).reduce((a, s) => a + s.dupInitial + s.frogVi + s.ambiguous + s.wrongLetter + s.dPairs, 0);
console.log(bad ? 'FAIL ' + bad : 'OK: 0 duplicate initials, 0 dog+duck rounds, 0 frog in VI, every ask has one matching drum');
process.exit(bad ? 1 : 0);
