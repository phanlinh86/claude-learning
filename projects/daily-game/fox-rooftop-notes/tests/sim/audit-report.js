#!/usr/bin/env node
// Tables from tests/sim/audit.js result files.
//   node tests/sim/audit-report.js <tag> results/audit-x.json [more.json …]   → markdown on stdout
//   COMPARE=a.json,b.json node tests/sim/audit-report.js   → before/after headline table for target players
'use strict';
const fs = require('fs');
const q = (a, p) => { a = a.filter(x => x !== null && x !== undefined && !isNaN(x)); if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const sum = a => a.reduce((x, y) => x + y, 0);
const f = (x, d) => (x === undefined || isNaN(x)) ? '–' : x.toFixed(d || 0);
const pc = x => isNaN(x) ? '–' : Math.round(x * 100) + ' %';

function groups(res) { const G = {}; for (const r of res) { const k = r.m + '|' + r.d + (r.ns ? '|ns' : ''); (G[k] = G[k] || []).push(r); } return G; }
function S(g) {
  const n = g.length, play = sum(g.map(r => r.playT)) / 60, help = sum(g.map(r => r.helpT)) / 60;
  const ch = [0, 1, 2, 3].map(i => g.map(r => r.chT[i]).filter(x => x !== undefined));
  const sweeps = g.flatMap(r => r.sweep), chases = g.flatMap(r => r.chase), visits = g.flatMap(r => r.perVisit);
  return {
    n, loop: sum(g.map(r => r.loop)) / n, over: sum(g.map(r => r.over)) / n, ch1: g.filter(r => r.cleared >= 1).length / n,
    chMed: ch.map(a => q(a, 0.5)), chAll: g.flatMap(r => r.chT), surv: q(g.map(r => r.playT), 0.5),
    score: [0.1, 0.5, 0.9].map(p => q(g.map(r => r.score), p)), first: q(g.map(r => r.firstNote), 0.5), firstP90: q(g.map(r => r.firstNote), 0.9),
    pinchMin: sum(g.map(r => r.pinches)) / play,
    hInMin: sum(g.map(r => r.hIn)) / play, hFirst: q(g.map(r => r.hFirst), 0.5), hFirstP90: q(g.map(r => r.hFirst), 0.9),
    hZ0: sum(g.map(r => r.hFirstZ0)) / n, helpShare: help / play, idleShare: sum(g.map(r => r.idleT)) / Math.max(1e-9, sum(g.map(r => r.helpT))),
    perVisit: q(visits, 0.5), perVisitMean: sum(visits) / Math.max(1, visits.length), zeroVisits: visits.filter(x => x === 0).length / Math.max(1, visits.length),
    hootShare: sum(g.map(r => r.hNotes)) / Math.max(1, sum(g.map(r => r.caught))),
    rateHelp: sum(g.map(r => r.notesHelp)) / Math.max(1e-9, help), rateOff: sum(g.map(r => r.notesOff)) / Math.max(1e-9, play - help),
    chase: q(chases, 0.5), chaseP99: q(chases, 0.99), chaseMax: Math.max(0, ...chases), sweepP99: q(sweeps, 0.99), sweepMax: Math.max(0, ...sweeps),
    orbit: sum(g.map(r => r.orbit)), giveUp: sum(g.map(r => r.giveUp)), juniTook: sum(g.map(r => r.juniTook)), claimFaded: sum(g.map(r => r.claimFaded)),
    sink: sum(g.map(r => r.faded)) / Math.max(1, sum(g.map(r => r.faded + r.caught))), sinkMin: sum(g.map(r => r.faded)) / play,
    starveMax: Math.max(0, ...g.map(r => r.starveMax)),
    bad: ['vViol', 'aViol', 'jump', 'offStage', 'rotViol', 'restInProp', 'restHud', 'restOut', 'tInProp', 'tOverlap', 'tOut', 'tStuck', 'dInProp', 'nan'].reduce((o, k) => (o[k] = sum(g.map(r => r[k] || 0)), o), {}),
    tStuckMax: Math.max(0, ...g.map(r => r.tStuckMax))
  };
}
module.exports = { S, groups, q, f, pc, sum };
if (require.main !== module) return;

const D3 = ['easy', 'normal', 'hard'];
if (process.env.COMPARE) {
  const files = process.env.COMPARE.split(',');
  const sets = files.map(p => groups(JSON.parse(fs.readFileSync(p, 'utf8')).rounds));
  const probes = (process.env.PROBES || 'kid4lazy:easy,kid4:easy,kid6:easy,kid4:normal,adult:easy,adult:normal,adult:hard,adultGreedy:normal,bot0.3:normal,bot0.6:normal,bot0.8:normal,bot1:hard,hootFarm:normal,zigzag:easy,spam:easy,idle:easy,makerCamp:easy').split(',');
  const L = ['| player | diff | ' + files.map((p, i) => `run ${i + 1}: spring clear · loop · over · s/season med · Hoot in season 1 · notes/visit · Hoot-note share · fade %`).join(' | ') + ' |', '|---|---|' + files.map(() => '---|').join('')];
  for (const pr of probes) {
    const [m, d] = pr.split(':');
    const cells = sets.map(G => { const g = G[m + '|' + d]; if (!g) return '–'; const a = S(g);
      return `${pc(a.ch1)} · ${pc(a.loop)} · ${pc(a.over)} · ${a.chMed.map(x => f(x)).join('/')} · ${pc(a.hZ0)} · ${f(a.perVisitMean, 1)} · ${pc(a.hootShare)} · ${pc(a.sink)}`; });
    L.push(`| ${m} | ${d} | ${cells.join(' | ')} |`);
  }
  console.log(L.join('\n'));
  return;
}

const tag = process.argv[2];
const res = process.argv.slice(3).flatMap(p => JSON.parse(fs.readFileSync(p, 'utf8')).rounds);
const G = groups(res), A = {}; for (const k in G) A[k] = S(G[k]);
const L = [];
const main = ['bot0', 'bot0.3', 'bot0.6', 'bot0.8', 'bot1', 'kid4lazy', 'kid4', 'kid6', 'adult', 'adultGreedy'];
L.push(`#### ${tag} — survival, score, season time (one loop = 4 seasons)`);
L.push('| player | diff | n | spring cleared | loop | game over | survival med s | s/season med sp/su/au/wi | 1st note med (p90) s | bump/min | fade % | score p10/med/p90 |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const m of main) for (const d of D3) { const a = A[m + '|' + d]; if (!a) continue;
  L.push(`| ${m} | ${d} | ${a.n} | ${pc(a.ch1)} | ${pc(a.loop)} | ${pc(a.over)} | ${f(a.surv)} | ${a.chMed.map(x => f(x)).join(' / ')} | ${f(a.first, 1)} (${f(a.firstP90, 1)}) | ${f(a.pinchMin, 2)} | ${pc(a.sink)} | ${a.score.map(x => f(x)).join(' / ')} |`); }
L.push('');
L.push(`#### ${tag} — Hoot the owl`);
L.push('| player | diff | visits/min | first visit med (p90) s | came in season 1 | helping % of play | idle while helping | notes per visit med (mean) | visits with 0 notes | Hoot-note share | catch rate helping / not (notes/min) | chase med / p99 / max s | gave up | Juni took her note | claimed note faded |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const m of main.concat(['hootFarm'])) for (const d of D3) { const a = A[m + '|' + d]; if (!a) continue;
  L.push(`| ${m} | ${d} | ${f(a.hInMin, 2)} | ${f(a.hFirst, 0)} (${f(a.hFirstP90, 0)}) | ${pc(a.hZ0)} | ${pc(a.helpShare)} | ${pc(a.idleShare)} | ${f(a.perVisit)} (${f(a.perVisitMean, 1)}) | ${pc(a.zeroVisits)} | ${pc(a.hootShare)} | ${f(a.rateHelp, 1)} / ${f(a.rateOff, 1)} | ${f(a.chase, 2)} / ${f(a.chaseP99, 2)} / ${f(a.chaseMax, 2)} | ${a.giveUp} | ${a.juniTook} | ${a.claimFaded} |`); }
L.push('');
const ns = Object.keys(A).filter(k => k.endsWith('|ns'));
if (ns.length) {
  L.push(`#### ${tag} — Hoot counterfactual (same seeds, Hoot off)`);
  L.push('| player | diff | spring cleared with / without | loop with / without | game over with / without | s/season med with | without | fade % with / without | score med with / without |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const k of ns) { const b = A[k], a = A[k.replace('|ns', '')]; if (!a) continue; const [m, d] = k.split('|');
    L.push(`| ${m} | ${d} | ${pc(a.ch1)} / ${pc(b.ch1)} | ${pc(a.loop)} / ${pc(b.loop)} | ${pc(a.over)} / ${pc(b.over)} | ${a.chMed.map(x => f(x)).join('/')} | ${b.chMed.map(x => f(x)).join('/')} | ${pc(a.sink)} / ${pc(b.sink)} | ${f(a.score[1])} / ${f(b.score[1])} |`); }
  L.push('');
}
const ex = ['idle', 'corner', 'spout', 'makerCamp', 'hugRock', 'circleTight', 'circleWide', 'spam', 'jitter', 'zigzag', 'hootFarm'];
L.push(`#### ${tag} — exploits (300 s cap)`);
L.push('| strategy | diff | n | spring cleared | seasons med | survival med s | game over | bump/min | score med | Hoot visits / notes |');
L.push('|---|---|---|---|---|---|---|---|---|---|');
for (const m of ex) for (const d of D3) { const a = A[m + '|' + d]; if (!a) continue; const g = G[m + '|' + d];
  L.push(`| ${m} | ${d} | ${a.n} | ${pc(a.ch1)} | ${f(q(g.map(r => r.cleared), 0.5))} | ${f(a.surv)} | ${pc(a.over)} | ${f(a.pinchMin, 2)} | ${f(a.score[1])} | ${sum(g.map(r => r.hIn))} / ${sum(g.map(r => r.hNotes))} |`); }
L.push('');
// invariants over everything
const all = S(res);
L.push(`#### ${tag} — invariants over all ${res.length} rounds (${f(sum(res.map(r => r.playT)) / 3600, 1)} h of play)`);
L.push('| check | count |'); L.push('|---|---|');
const names = { vViol: 'Hoot faster than hootSpeed while helping (frames)', aViol: 'Hoot acceleration over hootAccel (frames)', jump: 'Hoot per-step jumps (teleports)', offStage: 'Hoot drawn off-stage while helping (frames)', rotViol: 'note |rot| > swayMax (frames)',
  restInProp: 'note came to rest > 2 px inside a prop', restHud: 'note rests above noteTop (under HUD)', restOut: 'note rests outside the play rect', tInProp: 'soot frames > 1.5 px inside a prop', tOverlap: 'soot–soot overlap frames (> 2 px)', tOut: 'soot frames outside ARENA', tStuck: 'soot stuck (chase/wander, < 3 px/s for > 2 s)', dInProp: 'Juni frames inside a prop', nan: 'NaN positions' };
for (const k in names) L.push(`| ${names[k]} | ${all.bad[k]} |`);
L.push(`| Hoot targets swept > 360° round the note (orbit) | ${all.orbit} |`);
L.push(`| Hoot chase time med / p99 / max s; angle swept p99 / max ° | ${f(all.chase, 2)} / ${f(all.chaseP99, 2)} / ${f(all.chaseMax, 2)}; ${f(all.sweepP99)} / ${f(all.sweepMax)} |`);
L.push(`| longest stretch with no note on the field (s) | ${f(all.starveMax, 1)} |`);
L.push(`| longest soot standstill (s) | ${f(all.tStuckMax, 1)} |`);
console.log(L.join('\n'));
