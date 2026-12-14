#!/usr/bin/env node
// Dango's Lucky Oasis — high-speed headless playtest.
//   node tests/sim/run.js [--tuning shipped|a,b] [--n 200] [--nx 60] [--out tests/sim/results]
// Plays thousands of rounds (bots × difficulties, a 4-year-old, a casual adult, exploit players), using the real
// game/js/{rng,world,bot}.js in a vm with a fake window. Tuning candidates are passed in through
// new POM.World({ config, diff }) — game/ is never modified. Writes <out>/<tuning>.json and prints tables.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
function load() {
  const ctx = { console, Math, Date, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
  return ctx.POM;
}

/* ============================== tunings ==============================
 * 'shipped' = the game as it is in game/js. Candidates (tests/sim/sweep.js, or JSON files) pass
 * config → POM.CONFIG keys and diff[difficulty] → POM.DIFFICULTY[difficulty] keys (merged over the shipped preset). */
const TUNINGS = {
  shipped: { config: {}, diff: { easy: {}, normal: {}, hard: {} } }
};

const DT = 1 / 60;

/* ============================== one round ============================== */
function makePlayer(POM, P, w, model, seed) {
  if (model.startsWith('bot')) return new POM.Bot(w, { skill: +model.slice(3), seed: seed * 7 + 1 });
  if (P.PRESETS[model]) return new P.Human(POM, w, Object.assign({ seed: seed * 13 + 5 }, P.PRESETS[model]));
  return new P.Scripted(POM, w, model, seed * 3 + 1);
}

function playRound(POM, P, job) {
  const tun = TUNINGS[job.tuning];
  const diff = Object.assign({}, tun.diff[job.difficulty] || {}, job.noMelon ? { melonEvery: [1e9, 1e9] } : {});
  const w = new POM.World({ seed: job.seed, difficulty: job.difficulty, config: tun.config, diff });
  const p = makePlayer(POM, P, w, job.model, job.seed);
  const maxZones = job.maxZones || 4, maxT = job.maxT || 900;
  const zones = [];
  let cur = null, t = 0, playT = 0;
  const startZone = () => { cur = { level: w.level, playT: 0, cleared: false, pinches: 0, coins: 0, air: 0, magnets: 0, magCoins: 0, firstCoin: null, melonPop: 0, melon: 0, heartsIn: w.hearts, score0: w.score }; };
  startZone();
  while (t < maxT) {
    p.step(DT); w.update(DT); t += DT;
    if (w.phase === 'playing') { cur.playT += DT; playT += DT; }
    let stop = false;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'coin': cur.coins++; if (e.air) cur.air++; if (e.magnet) cur.magCoins++; if (cur.firstCoin === null) cur.firstCoin = cur.playT; break;
        case 'pinch': cur.pinches++; break;
        case 'magnetOn': cur.magnets++; break;
        case 'melonPop': cur.melonPop++; break;
        case 'melon': cur.melon++; break;
        case 'levelClear': cur.cleared = true; cur.score = w.score - cur.score0; zones.push(cur); if (zones.length >= maxZones) stop = true; break;
        case 'intro': if (e.level > 0) startZone(); break;
        case 'gameOver': cur.score = w.score - cur.score0; zones.push(cur); stop = true; break;
      }
    }
    if (stop) break;
  }
  if (!zones.includes(cur)) { cur.score = w.score - cur.score0; cur.timeout = true; zones.push(cur); }
  return { model: job.model, difficulty: job.difficulty, seed: job.seed, noMelon: !!job.noMelon, over: w.phase === 'over',
    score: w.score, t, playT, cleared: zones.filter(s => s.cleared).length, zones };
}

/* ============================== aggregation ============================== */
function q(a, p) { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; }
function mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; }
function f(x, d) { return isNaN(x) ? '–' : x.toFixed(d === undefined ? 0 : d); }
function pct(x) { return isNaN(x) ? '–' : Math.round(x * 100) + ' %'; }

function aggregate(rounds) {
  const out = {};
  const groups = {};
  for (const r of rounds) { const k = r.model + '|' + r.difficulty + (r.noMelon ? '|nomelon' : ''); (groups[k] = groups[k] || []).push(r); }
  for (const k in groups) {
    const g = groups[k], n = g.length, S = [0, 1, 2, 3].map(i => ({ reached: 0, cleared: 0, times: [], magnets: 0, magCoins: 0, coins: 0, air: 0, pinch: 0, play: 0, first: [] }));
    let melonPop = 0, melon = 0, totalPlay = 0, pinches = 0, coins = 0, air = 0, magnets = 0, magCoins = 0, zonesPlayed = 0;
    for (const r of g) {
      r.zones.forEach((s, i) => {
        if (i > 3) return;
        const A = S[i]; A.reached++; if (s.cleared) { A.cleared++; A.times.push(s.playT); }
        A.magnets += s.magnets; A.magCoins += s.magCoins; A.coins += s.coins; A.air += s.air; A.pinch += s.pinches; A.play += s.playT;
        if (s.firstCoin !== null) A.first.push(s.firstCoin);
        melonPop += s.melonPop; melon += s.melon; totalPlay += s.playT; pinches += s.pinches; coins += s.coins; air += s.air; magnets += s.magnets; magCoins += s.magCoins; zonesPlayed++;
      });
    }
    out[k] = {
      n, model: g[0].model, difficulty: g[0].difficulty, noMelon: g[0].noMelon,
      zones: S.map(A => ({ reached: A.reached, clearRate: A.reached ? A.cleared / A.reached : NaN, absClear: A.cleared / n,
        tMed: q(A.times, 0.5), tP10: q(A.times, 0.1), tP90: q(A.times, 0.9), firstCoinMed: q(A.first, 0.5),
        magnetsPerZone: A.reached ? A.magnets / A.reached : NaN, airShare: A.coins ? A.air / A.coins : NaN,
        pinchPerMin: A.play ? A.pinch / (A.play / 60) : NaN })),
      yearRate: g.filter(r => r.cleared >= 4).length / n,
      score: { p10: q(g.map(r => r.score), 0.1), med: q(g.map(r => r.score), 0.5), p90: q(g.map(r => r.score), 0.9) },
      scorePerMin: mean(g.map(r => r.score / Math.max(1, r.playT / 60))),
      survivalMed: q(g.map(r => r.playT), 0.5),
      overRate: g.filter(r => r.over).length / n,
      pinchPerMin: totalPlay ? pinches / (totalPlay / 60) : NaN,
      magnetsPerZone: zonesPlayed ? magnets / zonesPlayed : NaN,
      magnetShare: coins ? magCoins / coins : NaN,
      airShare: coins ? air / coins : NaN,
      melonPopPerRun: melonPop / n, melonEatenPerRun: melon / n, melonEatRate: melonPop ? melon / melonPop : NaN,
      firstCoinMed: q(g.map(r => r.zones[0] && r.zones[0].firstCoin).filter(x => x !== null && x !== undefined), 0.5)
    };
  }
  return out;
}

function tables(tag, agg) {
  const L = [];
  const keys = Object.keys(agg).filter(k => !k.endsWith('nomelon'));
  const order = ['bot0', 'bot0.4', 'bot0.8', 'bot1', 'kid4', 'adult'];
  const D = ['easy', 'normal', 'hard'];
  L.push('### ' + tag + ' — players × difficulty (one loop = 4 chapters, run stops at game over)');
  L.push('| player | diff | n | palms clear | bazaar | dunes | stars | loop cleared | s/chapter med (pa/ba/du/st) | first coin (s) | bump/min | magnets grabbed/chapter | magnet coins | air catches | score p10/med/p90 | melon eaten/run |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of order) for (const d of D) {
    const a = agg[m + '|' + d]; if (!a) continue;
    const s = a.zones;
    L.push(`| ${m} | ${d} | ${a.n} | ${pct(s[0].clearRate)} | ${pct(s[1].clearRate)} | ${pct(s[2].clearRate)} | ${pct(s[3].clearRate)} | ${pct(a.yearRate)} | ${s.map(x => f(x.tMed)).join(' / ')} | ${f(a.firstCoinMed, 1)} | ${f(a.pinchPerMin, 2)} | ${f(a.magnetsPerZone, 2)} | ${pct(a.magnetShare)} | ${pct(a.airShare)} | ${f(a.score.p10)} / ${f(a.score.med)} / ${f(a.score.p90)} | ${f(a.melonEatenPerRun, 2)} |`);
  }
  L.push('');
  L.push('### ' + tag + ' — chapter length spread for the target players (cleared zones, p10–median–p90 s)');
  L.push('| player | diff | palms | bazaar | dunes | stars |');
  L.push('|---|---|---|---|---|---|');
  for (const [m, d] of [['kid4', 'easy'], ['kid4', 'normal'], ['adult', 'easy'], ['adult', 'normal'], ['adult', 'hard'], ['bot0.8', 'normal'], ['bot1', 'hard']]) {
    const a = agg[m + '|' + d]; if (!a) continue;
    L.push(`| ${m} | ${d} | ${a.zones.map(x => f(x.tP10) + '–' + f(x.tMed) + '–' + f(x.tP90)).join(' | ')} |`);
  }
  L.push('');
  const nm = Object.keys(agg).filter(k => k.endsWith('nomelon'));
  if (nm.length) {
    L.push('### ' + tag + ' — melon usefulness (same seeds with melons switched off)');
    L.push('| player | diff | melon pops/run | eaten/run | eaten % | loop cleared with | without | game-over with | without | palms clear with | without |');
    L.push('|---|---|---|---|---|---|---|---|---|---|---|');
    for (const k of nm) {
      const b = agg[k], a = agg[k.replace('|nomelon', '')]; if (!a) continue;
      L.push(`| ${a.model} | ${a.difficulty} | ${f(a.melonPopPerRun, 2)} | ${f(a.melonEatenPerRun, 2)} | ${pct(a.melonEatRate)} | ${pct(a.yearRate)} | ${pct(b.yearRate)} | ${pct(a.overRate)} | ${pct(b.overRate)} | ${pct(a.zones[0].clearRate)} | ${pct(b.zones[0].clearRate)} |`);
    }
    L.push('');
  }
  const ex = ['idle', 'corner', 'spout', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag'];
  L.push('### ' + tag + ' — exploit / spam players (300 s cap)');
  L.push('| strategy | diff | n | palms clear | zones cleared med | survival med (s) | game over | bump/min | score med | score/min | magnet coins |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of ex) for (const d of D) {
    const a = agg[m + '|' + d]; if (!a) continue;
    L.push(`| ${m} | ${d} | ${a.n} | ${pct(a.zones[0].clearRate)} | ${f(a._zonesMed)} | ${f(a.survivalMed)} | ${pct(a.overRate)} | ${f(a.pinchPerMin, 2)} | ${f(a.score.med)} | ${f(a.scorePerMin)} | ${pct(a.magnetShare)} |`);
  }
  L.push('');
  return L.join('\n');
}

/* ============================== driver ============================== */
function jobsFor(tuning, N, NX) {
  const J = [];
  const D = process.env.DIFFS ? process.env.DIFFS.split(',') : ['easy', 'normal', 'hard'];
  for (const m of ['bot0', 'bot0.4', 'bot0.8', 'bot1', 'kid4', 'adult']) for (const d of D) for (let s = 1; s <= N; s++) J.push({ tuning, model: m, difficulty: d, seed: 1000 + s });
  for (const m of ['kid4', 'adult', 'bot0.4']) for (const d of D) for (let s = 1; s <= N; s++) J.push({ tuning, model: m, difficulty: d, seed: 1000 + s, noMelon: true });
  for (const m of ['idle', 'corner', 'spout', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag']) for (const d of D) for (let s = 1; s <= NX; s++) J.push({ tuning, model: m, difficulty: d, seed: 5000 + s, maxT: 300 });
  return J;
}

if (!isMainThread) {
  const POM = load(), P = require('./players.js');
  parentPort.postMessage(workerData.jobs.map(j => playRound(POM, P, j)));
} else if (require.main === module) {
  const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const which = arg('tuning', 'shipped'), N = +arg('n', 200), NX = +arg('nx', 60);
  const outDir = path.resolve(arg('out', path.join(__dirname, 'results')));
  fs.mkdirSync(outDir, { recursive: true });
  const tunings = which.split(',');
  (async () => {
    let md = '';
    for (const tun of tunings) {
      const jobs = jobsFor(tun, N, NX), W = Math.max(1, os.cpus().length), t0 = Date.now();
      const parts = Array.from({ length: W }, (_, i) => jobs.filter((_, j) => j % W === i));
      const res = (await Promise.all(parts.map(p => new Promise((ok, bad) => {
        const wk = new Worker(__filename, { workerData: { jobs: p } }); wk.on('message', ok); wk.on('error', bad);
      })))).flat();
      const agg = aggregate(res);
      for (const k in agg) {
        const g = res.filter(r => (r.model + '|' + r.difficulty + (r.noMelon ? '|nomelon' : '')) === k);
        agg[k]._zonesMed = q(g.map(r => r.cleared), 0.5);
      }
      const simT = res.reduce((a, r) => a + r.t, 0);
      fs.writeFileSync(path.join(outDir, tun + '.json'), JSON.stringify({ tuning: tun, tuningDef: TUNINGS[tun], N, NX, aggregate: agg, rounds: res.map(r => ({ ...r, zones: r.zones.map(s => ({ c: s.cleared ? 1 : 0, t: +s.playT.toFixed(2), p: s.pinches, n: s.coins, a: s.air, mg: s.magnets, mc: s.magCoins, m: s.melon, sc: s.score })) })) }));
      const tb = tables(tun, agg);
      fs.writeFileSync(path.join(outDir, tun + '.md'), tb);
      md += tb + '\n';
      console.log(tb);
      console.log(`[${tun}] ${res.length} rounds, ${(simT / 3600).toFixed(1)} simulated hours in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
    }
  })().catch(e => { console.error(e); process.exit(1); });
}

module.exports = { TUNINGS, playRound, load };
