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
  const n = g.length, play = sum(g.map(r => r.playT)) / 60, on = sum(g.map(r => r.mOnT)) / 60;
  const ch = [0, 1, 2, 3].map(i => g.map(r => r.chT[i]).filter(x => x !== undefined));
  return {
    n, loop: sum(g.map(r => r.loop)) / n, over: sum(g.map(r => r.over)) / n, ch1: g.filter(r => r.cleared >= 1).length / n,
    chMed: ch.map(a => q(a, 0.5)), chAll: g.flatMap(r => r.chT), surv: q(g.map(r => r.playT), 0.5),
    score: [0.1, 0.5, 0.9].map(p => q(g.map(r => r.score), p)), first: q(g.map(r => r.firstCoin), 0.5), firstP90: q(g.map(r => r.firstCoin), 0.9),
    pinchMin: sum(g.map(r => r.pinches)) / play,
    spawnMin: sum(g.map(r => r.mSpawn)) / play, grab: sum(g.map(r => r.mGrab)) / Math.max(1, sum(g.map(r => r.mSpawn))),
    miss: sum(g.map(r => r.mMiss)) / Math.max(1, sum(g.map(r => r.mSpawn))), grabT: q(g.flatMap(r => r.mGrabT), 0.5), grabTP90: q(g.flatMap(r => r.mGrabT), 0.9),
    onShare: on / play, rateOn: sum(g.map(r => r.coinsOn)) / Math.max(1e-9, on), rateOff: sum(g.map(r => r.coinsOff)) / Math.max(1e-9, play - on),
    magShare: sum(g.map(r => r.coinsOn)) / Math.max(1, sum(g.map(r => r.caught))),
    perMag: q(g.flatMap(r => r.pulledPerMag), 0.5), perMagMean: sum(g.flatMap(r => r.pulledPerMag)) / Math.max(1, g.flatMap(r => r.pulledPerMag).length),
    wasted: sum(g.map(r => r.mWasted)) / Math.max(1, sum(g.map(r => r.mGrab))),
    pullDur: q(g.flatMap(r => r.pullDur), 0.5), pullDurMax: Math.max(0, ...g.flatMap(r => r.pullDur)), sweepP99: q(g.flatMap(r => r.pullSweep), 0.99), sweepMax: Math.max(0, ...g.flatMap(r => r.pullSweep)),
    orbit: sum(g.map(r => r.orbit)), longPull: sum(g.map(r => r.longPull)), released: sum(g.map(r => r.released)), relDist: q(g.flatMap(r => r.relDist), 0.5),
    relCaught: sum(g.map(r => r.relCaught)), relFaded: sum(g.map(r => r.relFaded)), overHud: sum(g.map(r => r.pulledOverHud)),
    sink: sum(g.map(r => r.faded)) / Math.max(1, sum(g.map(r => r.faded + r.caught))), sinkMin: sum(g.map(r => r.faded)) / play,
    starveMax: Math.max(0, ...g.map(r => r.starveMax)),
    bad: ['mInProp', 'mPadViol', 'mHud', 'mMeter', 'mOddDist', 'restInProp', 'restHud', 'restOut', 'tInProp', 'tOverlap', 'tOut', 'tStuck', 'dInProp', 'nan'].reduce((o, k) => (o[k] = sum(g.map(r => r[k])), o), {}),
    tStuckMax: Math.max(0, ...g.map(r => r.tStuckMax)), spawnD: [q(g.flatMap(r => r.mSpawnD), 0.1), q(g.flatMap(r => r.mSpawnD), 0.9)]
  };
}
module.exports = { S, groups, q, f, pc, sum };
if (require.main !== module) return;

const D3 = ['easy', 'normal', 'hard'];
if (process.env.COMPARE) {
  const files = process.env.COMPARE.split(',');
  const sets = files.map(p => groups(JSON.parse(fs.readFileSync(p, 'utf8')).rounds));
  const probes = (process.env.PROBES || 'kid4lazy:easy,kid4:easy,kid4blind:easy,kid6:easy,kid4:normal,adult:easy,adult:normal,adult:hard,adultNoMag:normal,bot0.3:normal,bot0.6:normal,bot0.8:normal,bot1:hard,magnetFarm:normal,zigzag:easy,spam:easy,idle:easy,fountainCamp:easy').split(',');
  const L = ['| player | diff | ' + files.map((p, i) => `run ${i + 1}: palms clear · loop · over · s/chapter med · grabbed · missed · coins/magnet · magnet-coin share · sink %`).join(' | ') + ' |', '|---|---|' + files.map(() => '---|').join('')];
  for (const pr of probes) {
    const [m, d] = pr.split(':');
    const cells = sets.map(G => { const g = G[m + '|' + d]; if (!g) return '–'; const a = S(g);
      return `${pc(a.ch1)} · ${pc(a.loop)} · ${pc(a.over)} · ${a.chMed.map(x => f(x)).join('/')} · ${pc(a.grab)} · ${pc(a.miss)} · ${f(a.perMagMean, 1)} · ${pc(a.magShare)} · ${pc(a.sink)}`; });
    L.push(`| ${m} | ${d} | ${cells.join(' | ')} |`);
  }
  console.log(L.join('\n'));
  return;
}

const tag = process.argv[2];
const res = process.argv.slice(3).flatMap(p => JSON.parse(fs.readFileSync(p, 'utf8')).rounds);
const G = groups(res), A = {}; for (const k in G) A[k] = S(G[k]);
const L = [];
const main = ['bot0', 'bot0.3', 'bot0.6', 'bot0.8', 'bot1', 'kid4lazy', 'kid4', 'kid4blind', 'kid6', 'adult', 'adultNoMag'];
L.push(`#### ${tag} — survival, score, chapter time (one loop = 4 chapters)`);
L.push('| player | diff | n | palms cleared | loop | game over | survival med s | s/chapter med pa/ba/du/st | 1st coin med (p90) s | bump/min | sink % | score p10/med/p90 |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const m of main) for (const d of D3) { const a = A[m + '|' + d]; if (!a) continue;
  L.push(`| ${m} | ${d} | ${a.n} | ${pc(a.ch1)} | ${pc(a.loop)} | ${pc(a.over)} | ${f(a.surv)} | ${a.chMed.map(x => f(x)).join(' / ')} | ${f(a.first, 1)} (${f(a.firstP90, 1)}) | ${f(a.pinchMin, 2)} | ${pc(a.sink)} | ${a.score.map(x => f(x)).join(' / ')} |`); }
L.push('');
L.push(`#### ${tag} — the magnet`);
L.push('| player | diff | spawns/min | grabbed | missed | time to grab med (p90) s | magnet on % of play | catch rate on / off (coins/min) | coins pulled per magnet med (mean) | magnets that pulled 0 | coins caught while on |');
L.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const m of main.concat(['magnetFarm'])) for (const d of D3) { const a = A[m + '|' + d]; if (!a) continue;
  L.push(`| ${m} | ${d} | ${f(a.spawnMin, 2)} | ${pc(a.grab)} | ${pc(a.miss)} | ${f(a.grabT, 1)} (${f(a.grabTP90, 1)}) | ${pc(a.onShare)} | ${f(a.rateOn * 60 / 60, 1)} / ${f(a.rateOff, 1)} | ${f(a.perMag)} (${f(a.perMagMean, 1)}) | ${pc(a.wasted)} | ${pc(a.magShare)} |`); }
L.push('');
const ns = Object.keys(A).filter(k => k.endsWith('|ns'));
if (ns.length) {
  L.push(`#### ${tag} — magnet counterfactual (same seeds, magnet off)`);
  L.push('| player | diff | palms cleared with / without | loop with / without | game over with / without | s/chapter med with | without | sink % with / without | score med with / without |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const k of ns) { const b = A[k], a = A[k.replace('|ns', '')]; if (!a) continue; const [m, d] = k.split('|');
    L.push(`| ${m} | ${d} | ${pc(a.ch1)} / ${pc(b.ch1)} | ${pc(a.loop)} / ${pc(b.loop)} | ${pc(a.over)} / ${pc(b.over)} | ${a.chMed.map(x => f(x)).join('/')} | ${b.chMed.map(x => f(x)).join('/')} | ${pc(a.sink)} / ${pc(b.sink)} | ${f(a.score[1])} / ${f(b.score[1])} |`); }
  L.push('');
}
const ex = ['idle', 'corner', 'spout', 'fountainCamp', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag', 'magnetFarm'];
L.push(`#### ${tag} — exploits (300 s cap)`);
L.push('| strategy | diff | n | palms cleared | chapters med | survival med s | game over | bump/min | score med | magnets grabbed / spawned |');
L.push('|---|---|---|---|---|---|---|---|---|---|');
for (const m of ex) for (const d of D3) { const a = A[m + '|' + d]; if (!a) continue; const g = G[m + '|' + d];
  L.push(`| ${m} | ${d} | ${a.n} | ${pc(a.ch1)} | ${f(q(g.map(r => r.cleared), 0.5))} | ${f(a.surv)} | ${pc(a.over)} | ${f(a.pinchMin, 2)} | ${f(a.score[1])} | ${sum(g.map(r => r.mGrab))} / ${sum(g.map(r => r.mSpawn))} |`); }
L.push('');
// invariants over everything
const all = S(res);
L.push(`#### ${tag} — invariants over all ${res.length} rounds (${f(sum(res.map(r => r.playT)) / 3600, 1)} h of play)`);
L.push('| check | count |'); L.push('|---|---|');
const names = { mInProp: 'magnet item spawned inside a prop', mPadViol: 'magnet item inside its prop clearance (34 px)', mHud: 'magnet item drawn under the HUD band', mMeter: 'magnet item under the magnet meter', mOddDist: 'magnet item at a fallback spot (outside 120–400 px)',
  restInProp: 'coin came to rest > 2 px inside a prop', restHud: 'coin rests above coinTop (under HUD)', restOut: 'coin rests outside the play rect', tInProp: 'tumble frames > 1.5 px inside a prop', tOverlap: 'tumble–tumble overlap frames (> 2 px)', tOut: 'tumble frames outside ARENA', tStuck: 'tumble stuck (chase/wander, < 3 px/s for > 2 s)', dInProp: 'Dango frames inside a prop', nan: 'NaN positions' };
for (const k in names) L.push(`| ${names[k]} | ${all.bad[k]} |`);
L.push(`| pulled coins that swept > 360° around Dango (orbit) | ${all.orbit} |`);
L.push(`| pulled coins still pulled after 3 s | ${all.longPull} |`);
L.push(`| pull time med / max s; angle swept p99 / max ° | ${f(all.pullDur, 2)} / ${f(all.pullDurMax, 2)}; ${f(all.sweepP99)} / ${f(all.sweepMax)} |`);
L.push(`| coins let go at magnet-off: n, rest distance med px, then caught / sunk | ${all.released}, ${f(all.relDist)}, ${all.relCaught} / ${all.relFaded} |`);
L.push(`| pulled coins drawn over the HUD band | ${all.overHud} |`);
L.push(`| longest stretch with no coin on the field (s) | ${f(all.starveMax, 1)} |`);
L.push(`| longest tumble standstill (s) | ${f(all.tStuckMax, 1)} |`);
L.push(`| magnet spawn distance from Dango p10–p90 px | ${f(all.spawnD[0])}–${f(all.spawnD[1])} |`);
console.log(L.join('\n'));
