// summarise playtest json: node tests/sim/summ.js out/before.json [out/after.json]
'use strict';
const fs = require('fs');
const q = (a, p) => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * (b.length - 1) + 0.5))]; };
function rows(file) {
  const { byG } = JSON.parse(fs.readFileSync(file, 'utf8')); const out = {};
  for (const g in byG) {
    const R = byG[g], n = R.length;
    const surv = R.map(r => r.t), sc = R.map(r => r.score), fp = R.filter(r => r.firstPt >= 0).map(r => r.firstPt);
    const ch = {}; for (const r of R) ch[r.level + 1] = (ch[r.level + 1] || 0) + 1;
    const spm = []; for (let L = 0; L < 8; L++) { let s = 0, t = 0; for (const r of R) { s += r.splByLvl[L] || 0; t += r.timeByLvl[L] || 0; } spm.push(t > 30 ? (s / t * 60).toFixed(2) : '-'); }
    const totT = R.reduce((a, r) => a + r.t, 0) / 60;
    const day = {}; for (const k of ['day', 'dusk', 'night', 'dawn']) { let s = 0, t = 0; for (const r of R) { s += r.dayS[k]; t += r.dayT[k]; } day[k] = t > 10 ? (s / t * 60).toFixed(2) : '-'; }
    out[g] = { n, survMed: q(surv, .5), survP10: q(surv, .1), survP90: q(surv, .9), lost: R.filter(r => r.over).length / n,
      scMed: q(sc, .5), scP10: q(sc, .1), scP90: q(sc, .9), fpMed: q(fp, .5),
      ch1: R.filter(r => r.level >= 1).length / n, ch3: R.filter(r => r.level >= 2).length / n, chMed: q(R.map(r => r.level + 1), .5), chDist: ch,
      splPerMin: spm, heartsPerMin: (R.reduce((a, r) => a + r.hearts, 0) / totT).toFixed(2), splTotPerMin: (R.reduce((a, r) => a + r.splashes, 0) / totT).toFixed(2),
      maxFree: Math.max(...R.map(r => r.maxFreeChain)), day, unfair: [].concat(...R.map(r => r.unfair)).slice(0, 6) };
  }
  return out;
}
module.exports = rows;
if (require.main === module) {
  const A = rows(process.argv[2]), B = process.argv[3] ? rows(process.argv[3]) : null;
  const pct = x => (x * 100).toFixed(0) + '%';
  for (const g of Object.keys(A)) {
    const f = (r) => `n${r.n} surv ${r.survMed.toFixed(0)} [${r.survP10.toFixed(0)}-${r.survP90.toFixed(0)}] lost ${pct(r.lost)} | score ${r.scMed} [${r.scP10}-${r.scP90}] | 1stpt ${r.fpMed} | ch1clr ${pct(r.ch1)} ch3 ${pct(r.ch3)} chMed ${r.chMed} | spl/min by ch ${r.splPerMin.slice(0, 6).join(' ')} | hearts/min ${r.heartsPerMin} spl/min ${r.splTotPerMin} | spl/min by phase ${JSON.stringify(r.day)} freeChain ${r.maxFree}${r.unfair.length ? ' UNFAIR ' + JSON.stringify(r.unfair) : ''}`;
    console.log(g.padEnd(16), f(A[g])); if (B && B[g]) console.log(''.padEnd(16), f(B[g]));
  }
}
