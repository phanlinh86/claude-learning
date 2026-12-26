#!/usr/bin/env node
// Pip's Windy Treasure — compare hispeed.js / windfeel.js --out files side by side (report-only).
//   node tests/sim/cmpwind.js hispeed name=a.json name=b.json …      → per model × diff: key numbers for each variant
//   node tests/sim/cmpwind.js windfeel name=a.json name=b.json …     → per diff × biome (bot0.5 + kid4): wind-felt numbers
'use strict';
const fs = require('fs');
const [mode, ...specs] = process.argv.slice(2);
const V = specs.map(s => { const [n, f] = s.split('='); return { n, d: JSON.parse(fs.readFileSync(f, 'utf8')) }; });
const pc = v => Number.isFinite(v) ? (100 * v).toFixed(0) + '%' : '-';
const f0 = v => Number.isFinite(v) ? v.toFixed(0) : '-', f2 = v => Number.isFinite(v) ? v.toFixed(2) : '-';
if (mode === 'hispeed') {
  console.log('| model | diff | variant | game over | island 1 clear | R1 clear beach/jungle/cliffs/frost | R1 clear p50 s | ♥ lost per visit | net saves/min | coins caught | score p50 |');
  console.log('|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|');
  const keys = V[0].d.results.map(r => r.model + '|' + r.diff);
  for (const k of keys) for (const v of V) {
    const r = v.d.results.find(x => x.model + '|' + x.diff === k); if (!r) continue;
    const s = r.s, Z = s.byZ;
    console.log(`| ${r.model} | ${r.diff} | ${v.n} | ${pc(s.overPct)} | ${pc(s.island1Clear)} | ${Z.map(z => pc(z.clearRate)).join('/')} | ${Z.map(z => f0(z.t50)).join('/')} | ${Z.map(z => f2(z.lostPerVisit)).join('/')} | ${Z.map(z => Number.isFinite(z.netPerMin) ? z.netPerMin.toFixed(1) : '-').join('/')} | ${pc(s.coinCatch)} | ${f0(s.scoreP50)} |`);
  }
} else {
  console.log('| model | diff | biome | variant | landing moved p90 u | > 1 u | > reach (still Pip misses) | first crate changed | coin drift p50/p90 u | dotted-arc lean p90 u |');
  console.log('|---|---|---|---|---:|---:|---:|---:|---:|---:|');
  for (const row of V[0].d.out) for (const v of V) {
    const r = v.d.out.find(x => x.model === row.model && x.diff === row.diff && x.zone === row.zone);
    if (!r || !r.launches || (r.model === 'kid4' && r.diff !== 'easy')) continue;
    console.log(`| ${r.model} | ${r.diff} | ${r.zone} | ${v.n} | ${f2(r.d90)} | ${pc(r.gt1)} | ${pc(r.gtReach)} | ${pc(r.blockChanged)} | ${f2(r.coin50)}/${f2(r.coin90)} | ${f2(r.lean90)} |`);
  }
}
