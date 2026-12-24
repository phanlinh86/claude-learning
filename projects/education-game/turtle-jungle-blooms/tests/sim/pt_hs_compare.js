#!/usr/bin/env node
// Compare pt_hs runs (same seeds): session mean / p90 / max, share over 8 min, chapter mean / p90, rounds/chapter, 3★, mismatches.
//   node tests/sim/pt_hs_compare.js hs_ctl hs_guard330 hs_lim65 [--drivers typical,slow3] [--ages 3,4]
'use strict';
const path = require('path');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const names = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const runs = names.map(n => require(path.join(__dirname, 'out', 'pt_' + n + '.json')));
const drivers = get('drivers', [...new Set(runs[0].sessions.map(s => s.driver))].join(',')).split(','), ages = get('ages', '3,4,5').split(',').map(Number);
let md = '| driver | age | ' + names.map(n => `${n}: session mean/p90/max · >8 min · chapter mean/p90 · rds/ch · 3★ · mm/rd`).join(' | ') + ' |\n|---|---|' + names.map(() => '---|').join('') + '\n';
for (const d of drivers) for (const a of ages) {
  const cells = runs.map(R => {
    const S = R.sessions.filter(s => s.driver === d && s.age === a && s.done); if (!S.length) return '–';
    const ses = S.map(s => s.ses), ch = [], rpc = []; let r3 = 0, nr = 0, mm = 0;
    for (const s of S) { for (const c of s.chapters) if (c.end !== null) { ch.push(c.end - c.start); rpc.push(c.rounds); } for (const r of s.rounds) if (r.end !== null) { nr++; if (r.stars === 3) r3++; mm += r.mm; } }
    return `${mean(ses).toFixed(0)}/${pct(ses, 0.9).toFixed(0)}/${Math.max(...ses).toFixed(0)} · ${(100 * ses.filter(x => x > 480).length / ses.length).toFixed(0)}% · ${mean(ch).toFixed(0)}/${pct(ch, 0.9).toFixed(0)} · ${mean(rpc).toFixed(2)} · ${(100 * r3 / nr).toFixed(0)}% · ${(mm / nr).toFixed(2)}`;
  });
  md += `| ${d} | ${a} | ${cells.join(' | ')} |\n`;
}
console.log(md);
