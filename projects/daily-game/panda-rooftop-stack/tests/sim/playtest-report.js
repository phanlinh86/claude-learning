// Aggregation + markdown tables for tests/sim/playtest.js (report-only).
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const f = L.f, q = L.q;
const ZN = ['moon', 'mars', 'saturn', 'neptune'];

function sum(a, k) { return a.reduce((s, x) => s + (typeof k === 'function' ? k(x) : x[k]), 0); }

/** One row summary from a list of games. */
function agg(games) {
  const n = games.length, lvls = [].concat(...games.map(g => g.levels));
  const done = lvls.filter(l => l.cleared);
  const mins = sum(games, 't') / 60;
  const out = {
    n, over: 100 * games.filter(g => g.over).length / n,
    surv50: q(games.map(g => g.t), 0.5), surv10: q(games.map(g => g.t), 0.1),
    score10: q(games.map(g => g.score), 0.1), score50: q(games.map(g => g.score), 0.5), score90: q(games.map(g => g.score), 0.9),
    score60: q(games.map(g => g.scoreAt[60]).filter(x => x !== null), 0.5),
    firstPt: q(games.map(g => g.firstPt).filter(x => x !== null), 0.5), firstPt90: q(games.map(g => g.firstPt).filter(x => x !== null), 0.9),
    noPoint: 100 * games.filter(g => g.firstPt === null).length / n,
    levels50: q(games.map(g => g.levels.filter(l => l.cleared).length), 0.5),
    moonClear: 100 * games.filter(g => g.levels[0] && g.levels[0].cleared).length / n,
    moonT: q(games.filter(g => g.levels[0] && g.levels[0].cleared).map(g => g.levels[0].t), 0.5),
    moonT90: q(games.filter(g => g.levels[0] && g.levels[0].cleared).map(g => g.levels[0].t), 0.9),
    moonLoss: sum(games.filter(g => g.levels[0]), g => g.levels[0].miss + g.levels[0].topple) / n,
    lvT: q(done.map(l => l.t), 0.5),
    perf: 100 * sum(lvls, 'perfect') / (sum(lvls, 'drops') || 1),
    // magnet
    spawnPerLv: sum(done, 'magSpawn') / (done.length || 1), caughtPerLv: sum(done, 'magCaught') / (done.length || 1),
    zeroSpawnLv: 100 * done.filter(l => l.magSpawn === 0).length / (done.length || 1),
    magPerf: 100 * sum(lvls, 'magPerf') / (sum(lvls, 'magDrops') || 1), plainPerf: 100 * sum(lvls, 'plainPerf') / (sum(lvls, 'plainDrops') || 1),
    magMiss: 100 * sum(lvls, 'magMiss') / (sum(lvls, 'magDrops') || 1), plainMiss: 100 * (sum(lvls, 'miss') - sum(lvls, 'magMiss')) / (sum(lvls, 'plainDrops') || 1),
    magShare: 100 * sum(lvls, 'magDrops') / (sum(lvls, 'drops') || 1),
    goneLife: sum(lvls, 'magGoneLife'), goneTower: sum(lvls, 'magGoneTower'), goneGoal: sum(lvls, 'magGoneGoal'), spawns: sum(lvls, 'magSpawn'),
    blocked: sum(lvls, 'blocked'), maxGap90: q(lvls.map(l => l.maxGap), 0.9), maxGapMax: Math.max(0, ...lvls.map(l => l.maxGap)),
    // magnetic drops: misses inside the pull reach (should be ~0) vs outside
    magMissIn: (() => { const d = [].concat(...games.map(g => g.magDrops)).filter(r => r.out); const i = d.filter(r => r.e <= 1.0); return 100 * i.filter(r => r.out === 'miss').length / (i.length || 1); })(),
    magFar: (() => { const d = [].concat(...games.map(g => g.magDrops)).filter(r => r.out); return 100 * d.filter(r => r.e > 1.8).length / (d.length || 1); })(),
    // cupcakes + hearts (per minute of play)
    applesPerLv: sum(done, 'apples') / (done.length || 1), magApples: 100 * sum(lvls, 'magApples') / (sum(lvls, 'apples') || 1),
    lossPerMin: sum(games, 'heartLoss') / mins, piePerMin: sum(games, 'heartPie') / mins, lvlHeartPerMin: sum(games, 'heartLevel') / mins,
    pieWaste: 100 * sum(games, 'piesWasted') / (sum(games, 'pies') || 1),
    lossPerLv: (sum(lvls, 'miss') + sum(lvls, 'topple')) / (lvls.length || 1)
  };
  // per-planet pacing, loop 1 (levels 0–3) and loop 2 (levels 4–7)
  for (let lp = 0; lp < 2; lp++) for (let z = 0; z < 4; z++) {
    const i = lp * 4 + z, reach = games.filter(g => g.levels[i]), clr = reach.filter(g => g.levels[i].cleared);
    out['T' + i] = q(clr.map(g => g.levels[i].t), 0.5);
    out['C' + i] = reach.length ? 100 * clr.length / reach.length : NaN;
    out['R' + i] = 100 * reach.length / n;
    out['X' + i] = reach.length ? sum(reach, g => g.levels[i].miss + g.levels[i].topple) / reach.length : NaN;
  }
  return out;
}

function tbl(head, rows) {
  return ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|'].concat(rows.map(r => '| ' + r.join(' | ') + ' |')).join('\n');
}

function mainTable(all) {
  const rows = Object.entries(all).map(([k, g]) => { const a = agg(g); return [k, a.n, f(a.over, 0), f(a.surv10, 0) + ' / ' + f(a.surv50, 0), f(a.score10, 0) + ' / ' + f(a.score50, 0) + ' / ' + f(a.score90, 0),
    f(a.firstPt, 1) + ' (' + f(a.firstPt90, 1) + ')', f(a.levels50, 0), f(a.moonClear, 0), f(a.moonT, 0) + ' (' + f(a.moonT90, 0) + ')', f(a.lvT, 0), f(a.perf, 0)]; });
  return tbl(['diff player', 'games', 'game over %', 'survival p10 / p50 s', 'score p10 / p50 / p90', '1st point p50 (p90) s', 'planets cleared p50', 'Moon clear %', 'Moon time p50 (p90) s', 'level time p50 s', 'Perfect %'], rows);
}
function pacingTable(all) {
  const rows = Object.entries(all).map(([k, g]) => { const a = agg(g); const c = [];
    for (let i = 0; i < 8; i++) c.push(isNaN(a['C' + i]) ? '—' : f(a['T' + i], 0) + ' s · ' + f(a['C' + i], 0) + '% · ' + f(a['X' + i], 1));
    return [k].concat(c); });
  return tbl(['diff player'].concat(ZN.map(z => z + ' L1'), ZN.map(z => z + ' L2')), rows);
}
function magnetTable(all) {
  const rows = Object.entries(all).map(([k, g]) => { const a = agg(g);
    return [k, f(a.spawnPerLv, 2), f(a.caughtPerLv, 2), f(a.zeroSpawnLv, 0), f(a.magShare, 0), f(a.magPerf, 0), f(a.plainPerf, 0), f(a.magMiss, 1), f(a.plainMiss, 1), f(a.magMissIn, 1),
      a.goneLife + '/' + a.goneTower + '/' + a.goneGoal + ' of ' + a.spawns, a.blocked, f(a.maxGap90, 0) + ' (' + a.maxGapMax + ')', f(a.magApples, 0)]; });
  return tbl(['diff player', 'spawned / level', 'caught / level', 'levels with 0 spawns %', 'magnetic drops %', 'Perfect % magnetic', 'Perfect % plain', 'miss % magnetic', 'miss % plain', 'miss % magnetic inside reach', 'popped: life / tower / goal', 'blocked spawns', 'max boxes between spawns p90 (max)', 'magnet cupcakes %'], rows);
}
function heartTable(all) {
  const rows = Object.entries(all).map(([k, g]) => { const a = agg(g);
    return [k, f(a.lossPerMin, 2), f(a.piePerMin, 2), f(a.lvlHeartPerMin, 2), f((a.piePerMin + a.lvlHeartPerMin) / (a.lossPerMin || 1e-9), 2), f(a.pieWaste, 0), f(a.applesPerLv, 1), f(a.lossPerLv, 2)]; });
  return tbl(['diff player', 'hearts lost / min', 'cake hearts / min', 'planet hearts / min', 'gain : loss', 'cakes at full hearts %', 'cupcakes / level', 'hearts lost / level'], rows);
}

/** Before/after for chosen keys. */
function compare(base, varr, keys, rowsFilter) {
  const rows = [];
  for (const k of Object.keys(varr)) {
    if (!base[k] || (rowsFilter && !rowsFilter.test(k))) continue;
    const a = agg(base[k]), b = agg(varr[k]);
    rows.push([k].concat(keys.map(([, key, d]) => f(a[key], d) + ' → ' + f(b[key], d))));
  }
  return tbl(['diff player'].concat(keys.map(x => x[0])), rows);
}

function build(OUT) {
  const files = fs.readdirSync(OUT).filter(x => /^playtest-.*\.json$/.test(x) && !/partial/.test(x));
  const lines = [];
  for (const fn of files) {
    const d = JSON.parse(fs.readFileSync(path.join(OUT, fn), 'utf8'));
    lines.push(`## ${d.variant} (${d.seeds} seeds × ${d.time} s)`, '', mainTable(d.rows), '', pacingTable(d.rows), '', magnetTable(d.rows), '', heartTable(d.rows), '');
  }
  fs.writeFileSync(path.join(OUT, 'playtest-tables.md'), lines.join('\n'));
  console.log('wrote results/playtest-tables.md');
}

module.exports = { agg, mainTable, pacingTable, magnetTable, heartTable, compare, build, tbl };
