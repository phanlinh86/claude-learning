#!/usr/bin/env node
// Tilly's Firefly Tower — markdown tables from tests/sim/results/indep_<tag>.json
//   node tests/sim/indep_report.js <tag> [<tag> …]        → stdout + results/indep_<tag>.md
//   node tests/sim/indep_report.js --cmp <before> <after>  → before/after table of the shared cells
'use strict';
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'results');
const f = (v, d) => (v === null || v === undefined || !isFinite(v)) ? '–' : v.toFixed(d || 0);
const p = v => isFinite(v) ? (100 * v).toFixed(0) + '%' : '–';
const L = tag => JSON.parse(fs.readFileSync(path.join(dir, `indep_${tag}.json`), 'utf8'));

function report(tag) {
  const J = L(tag), S = J.summary, keys = Object.keys(S);
  let md = `# Independent playtest — ${tag} — ${J.N} games per cell, ${J.cap} min cap${J.ov ? ', overrides ' + JSON.stringify(J.ov) : ''}\n\n`;
  md += '## Survival, score, firsts\n\n| Model | Diff | Survival min p10/med/p90 | Died | Score p10/med/p90 | Score/min | Level med | 1st point s (med) | 1st heart lost s p10/med | No bonk | Bonks/min |\n|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const k of keys) { const s = S[k], [m, d] = k.split('|');
    md += `| ${m} | ${d} | ${s.surv.map(v => f(v, 1)).join(' / ')} | ${p(s.died)} | ${s.score.map(v => f(v)).join(' / ')} | ${f(s.scoreMin)} | ${f(s.level[1])} | ${f(s.firstPop[1], 1)} | ${f(s.firstBonk[0])} / ${f(s.firstBonk[1])} | ${p(s.noBonk)} | ${f(s.bonkMin, 2)} |\n`; }
  md += '\n## Level pacing, loop 1 — median s (p90), clear rate; s include the 1.4 s "ready"\n\n| Model | Diff | Cellar | Banquet | Clock | Belfry |\n|---|---|---|---|---|---|\n';
  for (const k of keys) { const s = S[k], [m, d] = k.split('|');
    md += `| ${m} | ${d} | ${s.zone.map((z, i) => `${f(z[1])} (${f(z[2])}) ${p(s.clear[i])}`).join(' | ')} |\n`; }
  md += '\n## Laps (endless loop): reach / median level s / pumpkins per min / bonks per min / points per min / pop rate\n\n| Model | Diff | ' + [0, 1, 2, 3, 4, 5].map(l => 'Lap ' + (l + 1)).join(' | ') + ' |\n|---|---|' + '---|'.repeat(6) + '\n';
  for (const k of keys) { const s = S[k], [m, d] = k.split('|');
    md += `| ${m} | ${d} | ` + [0, 1, 2, 3, 4, 5].map(l => { const x = s.laps[l]; return x ? `${p(x.reach)} · ${f(x.t)} s · ${f(x.pkMin, 1)} · ${f(x.bonkMin, 2)} · ${f(x.ptsMin)} · ${p(x.popRate)}` : '–'; }).join(' | ') + ' |\n'; }
  md += '\n## Play style\n\n| Model | Diff | Pop rate | Jumps/min | Air pops | Sky pops/min | Best chain | Best streak |\n|---|---|---|---|---|---|---|---|\n';
  for (const k of keys) { const s = S[k], [m, d] = k.split('|');
    md += `| ${m} | ${d} | ${p(s.popRate)} | ${f(s.jumpMin, 1)} | ${p(s.airShare)} | ${f(s.skyMin, 2)} | ${f(s.chain)} | ${f(s.combo)} |\n`; }
  md += '\n## Magnet\n\n| Model | Diff | Spawned/min | Popped/min | Got it | Escaped | Lost at clear | Uptime | pts/s on / off | pops/min on / off | escapes/min on / off | bonks/min on / off | Air / tier2+ pops on | Pts per window p10/med/p90 | Empty windows | Still pulled at end → escaped / popped | Pulled > 3 s | Max pull s |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const k of keys) { const s = S[k], g = s.mag, [m, d] = k.split('|');
    md += `| ${m} | ${d} | ${f(g.spawnMin, 2)} | ${f(g.popMin, 2)} | ${p(g.got)} | ${p(g.escShare)} | ${p(g.lost)} | ${p(g.uptime)} | ${f(g.ppsOn, 1)} / ${f(g.ppsOff, 1)} | ${f(g.popsOn, 1)} / ${f(g.popsOff, 1)} | ${f(g.escOn, 2)} / ${f(g.escOff, 2)} | ${f(g.bonkOn, 2)} / ${f(g.bonkOff, 2)} | ${p(g.airOn)} / ${p(g.t23On)} | ${g.winPts.map(v => f(v)).join(' / ')} | ${p(g.zeroWin)} | ${f(g.endPulled, 2)} → ${p(g.endEsc)} / ${p(g.endPop)} | ${g.longPull} | ${f(g.maxPull, 1)} |\n`; }
  md += '\n## Health + fairness\n\n| Model | Diff | Bonks probed | Unavoidable @0.45 s / @0.8 s | Max items | Max pumpkins alive | Bad state |\n|---|---|---|---|---|---|---|\n';
  const ev = {};
  for (const k of keys) { const s = S[k], [m, d] = k.split('|');
    for (const e in s.health.ev) ev[e] = (ev[e] || 0) + s.health.ev[e];
    md += `| ${m} | ${d} | ${s.probed} | ${s.unavoid[0]} / ${s.unavoid[1]} | ${s.health.maxItems} | ${s.health.maxPumpkins} | ${s.health.bad.length ? s.health.bad.join('; ') : 'none'} |\n`; }
  md += '\nEvent counts (all cells): ' + Object.keys(ev).map(e => `${e} ${ev[e]}`).join(', ') + '\n';
  const never = Object.keys(ev).filter(e => !ev[e]);
  md += never.length ? `\n**Never fired:** ${never.join(', ')}\n` : '\nEvery event type fired.\n';
  const un = keys.flatMap(k => S[k].unList.map(u => k + ' ' + JSON.stringify(u)));
  if (un.length) md += '\nUnavoidable-bonk samples:\n\n' + un.slice(0, 12).map(u => '- ' + u).join('\n') + '\n';
  md += `\n${J.runs} runs in ${f(J.secs)} s.\n`;
  fs.writeFileSync(path.join(dir, `indep_${tag}.md`), md);
  return md;
}

function cmp(a, b) {
  const A = L(a).summary, B = L(b).summary;
  let md = `# Before (${a}) → after (${b})\n\n| Model | Diff | Died | Survival med min | Score med | Score/min | Bonks/min | 1st heart lost med s | Cellar / Banquet / Clock / Belfry med s | Clear loop 1 | Magnet got / uptime | pts/s on / off |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const k of Object.keys(A)) { if (!B[k]) continue; const x = A[k], y = B[k], [m, d] = k.split('|');
    const ar = (u, v, fn) => `${fn(u)} → ${fn(v)}`;
    md += `| ${m} | ${d} | ${ar(x.died, y.died, p)} | ${ar(x.surv[1], y.surv[1], v => f(v, 1))} | ${ar(x.score[1], y.score[1], f)} | ${ar(x.scoreMin, y.scoreMin, f)} | ${ar(x.bonkMin, y.bonkMin, v => f(v, 2))} | ${ar(x.firstBonk[1], y.firstBonk[1], f)} | ${x.zone.map(z => f(z[1])).join('/')} → ${y.zone.map(z => f(z[1])).join('/')} | ${ar(x.clear[3], y.clear[3], p)} | ${p(x.mag.got)}/${p(x.mag.uptime)} → ${p(y.mag.got)}/${p(y.mag.uptime)} | ${f(x.mag.ppsOn, 1)}/${f(x.mag.ppsOff, 1)} → ${f(y.mag.ppsOn, 1)}/${f(y.mag.ppsOff, 1)} |\n`; }
  fs.writeFileSync(path.join(dir, `indep_cmp_${a}_vs_${b}.md`), md);
  return md;
}

if (process.argv[2] === '--cmp') console.log(cmp(process.argv[3], process.argv[4]));
else for (const t of process.argv.slice(2)) console.log(report(t));
