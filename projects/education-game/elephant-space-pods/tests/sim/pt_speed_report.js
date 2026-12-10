#!/usr/bin/env node
// Summarises tests/sim/out/speed_<name>.json (from pt_speed.js): per driver × age table + extras.
//   node tests/sim/pt_speed_report.js base [--drivers typical,slow3]
'use strict';
const fs = require('fs');
const path = require('path');
const { mean, pct, f1, f0, fp } = require('./lib');
const name = process.argv[2] || 'base';
const args = process.argv.slice(3), gi = args.indexOf('--drivers');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'speed_' + name + '.json'), 'utf8'));
const S = D.sessions, flat = (a) => [].concat(...a), sum = (a) => a.reduce((s, x) => s + (x || 0), 0);
const drivers = gi >= 0 ? args[gi + 1].split(',') : [...new Set(S.map(s => s.driver))];
const ages = [...new Set(S.map(s => s.age))].sort();
console.log(`## ${name} ${JSON.stringify(D.config)} — ${S.length} sessions`);
console.log('driver age n | done | session mean/p90/max | ch1 mean | chapter mean p10–p90 | round | mm/rd | hint rds | hints str/idle/oth per ses | idles/ses | 3/2/1★ | talk% | sur% | peek | misShow | 1st tap | stuck/slow/NaN/err');
for (const d of drivers) for (const a of ages) {
  const G = S.filter(s => s.driver === d && s.age === a); if (!G.length) continue;
  const done = G.filter(s => s.done), ses = done.map(s => s.sessionTime);
  const ch = flat(G.map(s => s.chapters.filter(c => c.dur !== null).map(c => c.dur)));
  const ch1 = G.map(s => s.chapters[0]).filter(c => c && c.dur !== null).map(c => c.dur);
  const R = flat(G.map(s => s.rounds.filter(r => r.dur !== null)));
  const X = G.map(s => s.x), talk = flat(X.map(x => x.talk));
  const hs = (k) => (sum(X.map(x => x.hintSrc[k])) / G.length).toFixed(1);
  console.log([d, a, G.length, done.length + '/' + G.length, `${f0(mean(ses))}/${f0(pct(ses, .9))}/${f0(Math.max(...ses))}`, f0(mean(ch1)),
    `${f0(mean(ch))} ${f0(pct(ch, .1))}–${f0(pct(ch, .9))}`, f1(mean(R.map(r => r.dur))), f1(mean(R.map(r => r.wrong))),
    fp(R.filter(r => r.hints > 0).length / R.length), `${hs('streak')}/${hs('idle')}/${hs('other')}`, f1(mean(G.map(s => s.idles))),
    `${fp(R.filter(r => r.stars === 3).length / R.length)}/${fp(R.filter(r => r.stars === 2).length / R.length)}/${fp(R.filter(r => r.stars === 1).length / R.length)}`,
    fp(mean(talk)), fp(sum(X.map(x => x.surpriseRounds)) / sum(X.map(x => x.rounds))), f1(mean(flat(X.map(x => x.peek)))),
    f1(mean(flat(X.map(x => x.misShow)))), f1(mean(flat(X.map(x => x.firstTap)))),
    `${sum(G.map(s => s.stuck))}/${sum(G.map(s => s.slow))}/${sum(G.map(s => s.invariant))}/${sum(G.map(s => s.errors.length))}`].join(' | '));
}
// per-round time of chapter 1 vs others for typical
for (const d of ['typical', 'slow3']) for (const a of ages) {
  const G = S.filter(s => s.driver === d && s.age === a); if (!G.length) continue;
  const byL = [0, 1, 2, 3].map(l => flat(G.map(s => s.rounds.filter(r => r.l === l && r.dur !== null))));
  console.log(`${d} ${a} per chapter: ` + byL.map((R, l) => `ch${l + 1} ${G[0].chapters[l] ? '' : ''}${f1(mean(R.map(r => r.dur)))} s/rd n${f1(mean(R.map(r => r.n)))} mm${f1(mean(R.map(r => r.wrong)))} 3★${fp(R.filter(r => r.stars === 3).length / R.length)}`).join(' · ') +
    ' · rounds/ch ' + f1(mean(flat(G.map(s => s.chapters.map(c => c.rounds))))) + ' · topics ' + [...new Set(G.map(s => s.chapters[0] && s.chapters[0].topic))].join(','));
}
