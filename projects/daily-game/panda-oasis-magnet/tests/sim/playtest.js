#!/usr/bin/env node
// Dango's Lucky Oasis — independent high-speed playtest (playtester's harness; complements tests/sim/run.js).
//   node tests/sim/playtest.js [--n 100] [--nx 40] [--tuning shipped|cand.json] [--out tests/sim/results/playtest-<name>.json]
//   SET=main|kid|exploit|magnet (comma list, default all)
// Uses the real game/js/{rng,world,bot}.js in a vm (fake window) and the player models in tests/sim/players.js plus a
// few more defined here (younger/older kids, keyboard "hold one direction" spam). game/ is never modified: tuning
// candidates go in through new POM.World({ config, diff }); a candidate JSON is { name, config, configByDiff: {easy:{…}}, diff: {easy:{…}} }.
// Extra metrics vs run.js: sink rate (coins that faded on the sand), time to first point, longest gap between
// catches, magnet counterfactual (same seeds with magnetEvery = ∞ → how much the magnet speeds a chapter up).
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const vm = require('vm');
// (not require('./run.js'): inside a worker thread that file runs its own worker branch)
const R = { load() {
  const ctx = { console, Math, Date, JSON }; ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', f), 'utf8'), ctx, { filename: f });
  return ctx.POM;
} };
const P = require('./players.js');

const DT = 1 / 60;
const NOMAGNET = { magnetEvery: 1e9 };

/* ---------- extra player models ---------- */
const MORE = {
  // a younger / less focused 4-year-old: slower looks, mostly blind to tumbles, wanders and lets go more
  kid4lazy: Object.assign({}, P.PRESETS.kid4, { name: 'kid4lazy', react: 1.2, noise: 50, ignoreTumbles: 0.75, readShadow: 0.1,
    pickRandom: 0.4, touchOn: [2, 6], touchOff: [2, 6], wanderP: 0.2, wanderTime: [3, 6], slowStart: 3, melonSense: 0 }),
  // a 6-year-old: quicker, still sloppy, notices tumbles more often
  kid6: Object.assign({}, P.PRESETS.kid4, { name: 'kid6', react: 0.5, noise: 25, ignoreTumbles: 0.3, dangerR: 90, avoidW: 1.1,
    readShadow: 0.6, pickRandom: 0.15, touchOn: [5, 12], touchOff: [0.5, 2], wanderP: 0.05, slowStart: 0.8, melonSense: 80 })
};
for (const k in MORE) P.PRESETS[k] = MORE[k];

/* keyboard spam: hold one direction (or a diagonal) for the whole game; 'pingpong' flips at each wall */
function Hold(w, kind) { this.w = w; this.kind = kind; this._d = 1; }
Hold.prototype.step = function () {
  const w = this.w;
  if (w.phase !== 'playing' && w.phase !== 'intro') { w.setAxis(0, 0); return; }
  const A = { holdLeft: [-1, 0], holdUp: [0, -1], holdDown: [0, 1], holdDiag: [0.707, -0.707] }[this.kind];
  if (A) { w.setAxis(A[0], A[1]); return; }
  // pingpong: left-right along the bottom lane (where Dango spawns), flips at the walls
  const T = w.dango;
  if (T.x < 40 + 30) this._d = 1; else if (T.x > 920 - 30) this._d = -1;
  w.setAxis(this._d, 0);
};

function makePlayer(POM, w, model, seed) {
  if (model.startsWith('bot')) return new POM.Bot(w, { skill: +model.slice(3), seed: seed * 7 + 1 });
  if (P.PRESETS[model]) return new P.Human(POM, w, Object.assign({ seed: seed * 13 + 5 }, P.PRESETS[model]));
  if (model.startsWith('hold') || model === 'pingpong') return new Hold(w, model);
  return new P.Scripted(POM, w, model, seed * 3 + 1);
}

/* ---------- one round ---------- */
function play(POM, tun, job) {
  const cfg = Object.assign({}, tun.config || {}, (tun.configByDiff || {})[job.difficulty] || {}, job.noMagnet ? NOMAGNET : {});
  const diff = Object.assign({}, (tun.diff || {})[job.difficulty] || {});
  const w = new POM.World({ seed: job.seed, difficulty: job.difficulty, config: cfg, diff });
  const p = makePlayer(POM, w, job.model, job.seed);
  const maxZones = job.maxZones || 4, maxT = job.maxT || 900;
  const zones = [];
  let cur, t = 0, lastCatch = 0;
  const start = () => { cur = { lv: w.level, t: 0, c: 0, p: 0, n: 0, melt: 0, air: 0, sh: 0, b: 0, /* melt = sunk coins, sh = magnets grabbed, b = magnets missed */ first: null, gap: 0, hp: w.hearts, melon: 0 }; lastCatch = 0; };
  start();
  while (t < maxT) {
    p.step(DT); w.update(DT); t += DT;
    if (w.phase === 'playing') cur.t += DT;
    let stop = false;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'coin': cur.n++; if (e.air) cur.air++; if (cur.first === null) cur.first = cur.t; cur.gap = Math.max(cur.gap, cur.t - lastCatch); lastCatch = cur.t; break;
        case 'fade': cur.melt++; break;
        case 'pinch': cur.p++; break;
        case 'magnetOn': cur.sh++; break;
        case 'magnetGone': cur.b++; break;
        case 'melon': cur.melon++; break;
        case 'levelClear': cur.c = 1; zones.push(cur); if (zones.length >= maxZones) stop = true; break;
        case 'intro': if (e.level > 0) start(); break;
        case 'gameOver': cur.gap = Math.max(cur.gap, cur.t - lastCatch); zones.push(cur); stop = true; break;
      }
    }
    if (stop) break;
  }
  if (!zones.includes(cur)) { cur.gap = Math.max(cur.gap, cur.t - lastCatch); cur.timeout = 1; zones.push(cur); }
  return { m: job.model, d: job.difficulty, s: job.seed, ns: !!job.noMagnet, over: w.phase === 'over' ? 1 : 0, score: w.score, t,
    hearts: w.hearts, maxH: w.maxHearts, cleared: zones.filter(z => z.c).length, zones };
}

/* ---------- jobs ---------- */
const D3 = ['easy', 'normal', 'hard'];
function jobs(sets, N, NX) {
  const J = [];
  if (sets.includes('main')) for (const m of ['bot0', 'bot0.3', 'bot0.6', 'bot0.8', 'bot1', 'kid4', 'kid6', 'kid4lazy', 'adult']) for (const d of D3) for (let s = 1; s <= N; s++) J.push({ model: m, difficulty: d, seed: 2000 + s });
  if (sets.includes('kid')) for (const m of ['kid4lazy', 'kid4', 'kid6']) for (let s = 1; s <= N; s++) {
    J.push({ model: m, difficulty: 'easy', seed: 3000 + s, maxZones: 1, maxT: 400 });
    J.push({ model: m, difficulty: 'easy', seed: 3000 + s, maxZones: 1, maxT: 400, noMagnet: true });
  }
  if (sets.includes('magnet')) for (const [m, d] of [['kid4', 'easy'], ['kid6', 'easy'], ['adult', 'easy'], ['adult', 'normal'], ['adult', 'hard'], ['bot0.3', 'normal'], ['bot0.6', 'normal'], ['bot0.6', 'hard'], ['bot0.8', 'hard']]) for (let s = 1; s <= N; s++) J.push({ model: m, difficulty: d, seed: 2000 + s, noMagnet: true });
  if (sets.includes('exploit')) for (const m of ['idle', 'corner', 'spout', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag', 'holdLeft', 'holdUp', 'holdDown', 'holdDiag', 'pingpong']) for (const d of D3) for (let s = 1; s <= NX; s++) J.push({ model: m, difficulty: d, seed: 5000 + s, maxT: 300 });
  const MF = process.env.MODELS && process.env.MODELS.split(','), DF = process.env.DIFFS && process.env.DIFFS.split(',');
  return J.filter(j => (!MF || MF.includes(j.model)) && (!DF || DF.includes(j.difficulty)));
}

/* ---------- stats ---------- */
const q = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const sum = a => a.reduce((x, y) => x + y, 0);
const f = (x, d) => (x === undefined || isNaN(x)) ? '–' : x.toFixed(d || 0);
const pc = x => isNaN(x) ? '–' : Math.round(x * 100) + ' %';

function summary(g) {
  const n = g.length, Z = [0, 1, 2, 3].map(i => g.map(r => r.zones[i]).filter(Boolean));
  const allZ = g.flatMap(r => r.zones), play = sum(allZ.map(z => z.t)) / 60;
  const caught = sum(allZ.map(z => z.n)), melt = sum(allZ.map(z => z.melt));
  return {
    n, clear: Z.map(zs => zs.length ? zs.filter(z => z.c).length / zs.length : NaN),
    loop: g.filter(r => r.cleared >= 4).length / n, over: g.filter(r => r.over).length / n,
    tMed: Z.map(zs => q(zs.filter(z => z.c).map(z => z.t), 0.5)), tP10: Z.map(zs => q(zs.filter(z => z.c).map(z => z.t), 0.1)), tP90: Z.map(zs => q(zs.filter(z => z.c).map(z => z.t), 0.9)),
    survMed: q(g.map(r => sum(r.zones.map(z => z.t))), 0.5),
    first: q(g.map(r => r.zones[0].first).filter(x => x !== null), 0.5), firstP90: q(g.map(r => r.zones[0].first).filter(x => x !== null), 0.9),
    gapMed: q(allZ.map(z => z.gap), 0.5), gapP90: q(allZ.map(z => z.gap), 0.9),
    score: [q(g.map(r => r.score), 0.1), q(g.map(r => r.score), 0.5), q(g.map(r => r.score), 0.9)],
    pinchMin: sum(allZ.map(z => z.p)) / play, blocksMin: sum(allZ.map(z => z.b)) / play,   // b = magnets missed
    shZone: sum(allZ.map(z => z.sh)) / allZ.length, blocks: sum(allZ.map(z => z.b)) / n, shields: sum(allZ.map(z => z.sh)) / n,
    melt: melt / Math.max(1, melt + caught), meltMin: melt / play, air: sum(allZ.map(z => z.air)) / Math.max(1, caught),
    z0pinch: q(Z[0].map(z => z.p), 0.5), z0pinchFree: Z[0].filter(z => z.p === 0).length / Math.max(1, Z[0].length),
    z0hearts: Z[0].length ? sum(Z[0].map(z => z.p)) / Z[0].length : NaN, scoreMin: sum(g.map(r => r.score)) / play,
    zonesMed: q(g.map(r => r.cleared), 0.5)
  };
}

/* ---------- driver ---------- */
if (!isMainThread) {
  const POM = R.load();
  parentPort.postMessage(workerData.jobs.map(j => { const r = play(POM, workerData.tun, j); r._kid = j.maxZones === 1; return r; }));
} else if (require.main === module) {
  const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const N = +arg('n', 100), NX = +arg('nx', 40), tf = arg('tuning', 'shipped');
  const tun = tf === 'shipped' ? { name: 'shipped', config: {}, diff: {} } : JSON.parse(fs.readFileSync(tf, 'utf8'));
  const sets = (process.env.SET || 'main,kid,magnet,exploit').split(',');
  const out = arg('out', path.join(__dirname, 'results', 'playtest-' + (tun.name || path.basename(tf, '.json')) + '.json'));
  const J = jobs(sets, N, NX), W = Math.max(1, os.cpus().length), t0 = Date.now();
  // interleave long and short jobs across workers
  const parts = Array.from({ length: W }, (_, i) => J.filter((_, j) => j % W === i));
  Promise.all(parts.map(p => new Promise((ok, bad) => { const wk = new Worker(__filename, { workerData: { jobs: p, tun } }); wk.on('message', ok); wk.on('error', bad); })))
    .then(rs => {
      const res = rs.flat();
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify({ tuning: tun, N, NX, sets, rounds: res }));
      const simH = sum(res.map(r => r.t)) / 3600;
      console.log(`${res.length} rounds, ${simH.toFixed(1)} sim-hours in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${out}`);
    }).catch(e => { console.error(e); process.exit(1); });
}

module.exports = { play, summary, q, sum, f, pc, MORE };
