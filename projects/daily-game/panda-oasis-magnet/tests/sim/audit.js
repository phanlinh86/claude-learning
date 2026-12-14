#!/usr/bin/env node
// Dango's Lucky Oasis — invariant + magnet audit for the high-speed playtest (playtester's harness).
//   node tests/sim/audit.js [--n 60] [--nx 30] [--tuning shipped|cand.json] [--out tests/sim/results/audit-<name>.json]
//   MODELS=a,b DIFFS=easy,normal  (filters)
// Plays full loops with the real game/js/{rng,world,bot}.js in a vm (fake window) and, every frame, checks:
//   magnet item: spawn spot (inside a prop / its pad, under the HUD or the magnet meter, distance from Dango,
//                fallback spot), time to grab, missed; magnet activation: coins pulled per magnet, catch rate
//                inside vs outside the magnet window, pull duration and angle swept (orbiting), coins let go at
//                magnetOff (thrown where? caught later or sunk?)
//   coins:       resting spot inside a prop / under the HUD / outside the play rect, pulled coins over the HUD,
//                sink (fade) rate, coins on the field over time, starvation (no coin on the field for > 8 s)
//   tumbles:     inside a prop, overlapping each other, outside ARENA, stuck (chase/wander, < 3 px/s for > 2 s)
//   Dango:       inside a prop; NaN anywhere
// game/ is never modified. A candidate JSON is { name, config, configByDiff: {easy:{…}}, diff: {easy:{…}} }.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const vm = require('vm');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const P = require('./players.js');

function load() {
  const ctx = { console, Math, Date, JSON }; ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', f), 'utf8'), ctx, { filename: f });
  return ctx.POM;
}
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const DT = 1 / 60;

/* same extra kids as playtest.js (copied: requiring playtest.js inside a worker would run its worker branch) */
const MORE = {
  kid4lazy: Object.assign({}, P.PRESETS.kid4, { name: 'kid4lazy', react: 1.2, noise: 50, ignoreTumbles: 0.75, readShadow: 0.1,
    pickRandom: 0.4, touchOn: [2, 6], touchOff: [2, 6], wanderP: 0.2, wanderTime: [3, 6], slowStart: 3, melonSense: 0 }),
  kid6: Object.assign({}, P.PRESETS.kid4, { name: 'kid6', react: 0.5, noise: 25, ignoreTumbles: 0.3, dangerR: 90, avoidW: 1.1,
    readShadow: 0.6, pickRandom: 0.15, touchOn: [5, 12], touchOff: [0.5, 2], wanderP: 0.05, slowStart: 0.8, melonSense: 80 }),
  // a 4-year-old who does not care about the magnet (does not see it as special)
  kid4blind: Object.assign({}, P.PRESETS.kid4, { name: 'kid4blind', magnetSense: 0 }),
  // an adult who does not go out of their way for the magnet
  adultNoMag: Object.assign({}, P.PRESETS.adult, { name: 'adultNoMag', magnetSense: 0 })
};
for (const k in MORE) P.PRESETS[k] = MORE[k];

/* extra exploit players */
function Camp(POM, w, kind, seed) { this.POM = POM; this.w = w; this.kind = kind; this.inner = kind === 'magnetFarm' ? new P.Human(POM, w, Object.assign({ seed: seed * 13 + 5 }, P.PRESETS.adult)) : null; }
Camp.prototype.step = function (dt) {
  const w = this.w;
  if (w.phase !== 'playing' && w.phase !== 'intro') { w.clearTarget(); if (this.inner) this.inner.step(dt); return; }
  if (this.kind === 'fountainCamp') { w.setTarget(480, 410); return; }            // park on the fountain's front step
  // magnetFarm: an adult that, while the magnet is on, parks on the fountain's front step and lets the coins come
  if (w.magnet.on && !w.magnetItem) { w.setTarget(480, 420); return; }
  this.inner.step(dt);
};

function makePlayer(POM, w, model, seed) {
  if (model.startsWith('bot')) return new POM.Bot(w, { skill: +model.slice(3), seed: seed * 7 + 1 });
  if (P.PRESETS[model]) return new P.Human(POM, w, Object.assign({ seed: seed * 13 + 5 }, P.PRESETS[model]));
  if (model === 'fountainCamp' || model === 'magnetFarm') return new Camp(POM, w, model, seed);
  return new P.Scripted(POM, w, model, seed * 3 + 1);
}

/* ---------------- one audited round ---------------- */
function play(POM, tun, job) {
  const cfg = Object.assign({}, tun.config || {}, (tun.configByDiff || {})[job.difficulty] || {}, job.noMagnet ? { magnetEvery: 1e9 } : {});
  const diff = Object.assign({}, (tun.diff || {})[job.difficulty] || {});
  const w = new POM.World({ seed: job.seed, difficulty: job.difficulty, config: cfg, diff });
  const C = w.cfg, A = POM.ARENA;
  const p = makePlayer(POM, w, job.model, job.seed);
  const maxZones = job.maxZones || 4, maxT = job.maxT || 900;
  const R = {
    m: job.model, d: job.difficulty, s: job.seed, ns: !!job.noMagnet, t: 0, playT: 0, cleared: 0, over: 0, score: 0, chT: [],
    // magnet
    mSpawn: 0, mGrab: 0, mMiss: 0, mGrabT: [], mSpawnD: [], mInProp: 0, mPadViol: 0, mHud: 0, mMeter: 0, mOddDist: 0, mExtend: 0,
    mOnT: 0, coinsOn: 0, coinsOff: 0, pulledPerMag: [], pullDur: [], pullSweep: [], orbit: 0, longPull: 0,
    released: 0, relDist: [], relCaught: 0, relFaded: 0, pulledOverHud: 0, magChapterCarry: 0, mWasted: 0,
    // coins
    spawned: 0, caught: 0, faded: 0, restInProp: 0, restHud: 0, restOut: 0, starveT: 0, starveMax: 0, firstCoin: null,
    // tumbles / dango
    tInProp: 0, tOverlap: 0, tOut: 0, tStuck: 0, tStuckMax: 0, dInProp: 0, nan: 0, pinches: 0
  };
  const pull = new Map();       // coin id → { t0, ang, last }
  const rel = new Map();        // released coin id → true
  const seenRest = new Set();
  let curMag = null, starve = 0, chStart = 0;
  const stuck = new Map();
  const inProp = (x, y, pad) => w.obstacles.some(o => hyp(x - o.cx, y - o.cy) < o.r + pad);
  while (R.t < maxT) {
    p.step(DT); w.update(DT); R.t += DT;
    const playing = w.phase === 'playing';
    if (playing) { R.playT += DT; if (w.magnet.on) R.mOnT += DT; }
    const T = w.dango;
    let stop = false;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'pop': R.spawned++; break;
        case 'blow': R.spawned += e.n; break;
        case 'coin':
          R.caught++; if (R.firstCoin === null) R.firstCoin = R.playT;
          if (w.magnet.on || e.magnet) R.coinsOn++; else R.coinsOff++;
          if (curMag && e.magnet) curMag.n++;
          if (pull.has(e.id)) { const q = pull.get(e.id); R.pullDur.push(R.t - q.t0); R.pullSweep.push(q.ang); pull.delete(e.id); }
          if (rel.has(e.id)) { R.relCaught++; rel.delete(e.id); }
          break;
        case 'fade': R.faded++; if (rel.has(e.id)) { R.relFaded++; rel.delete(e.id); } break;
        case 'pinch': R.pinches++; break;
        case 'magnetSpawn': {
          R.mSpawn++;
          const d = hyp(e.x - T.x, e.y - T.y); R.mSpawnD.push(d);
          if (d < C.magnetSpawnMin * 0.75 - 1 || d > C.magnetSpawnMax * 1.25 + 1) R.mOddDist++;   // fallback spot
          if (inProp(e.x, e.y, 0)) R.mInProp++;
          if (inProp(e.x, e.y, C.magnetObsPad - 0.5)) R.mPadViol++;
          // drawn 40×40 at y − z (hover ≤ 12): top edge ≥ y − 32. HUD band y < 60; magnet meter x 14–220, y 62–80
          if (e.y - 32 < 60) R.mHud++;
          if (e.x - 20 < 220 && e.y - 32 < 80) R.mMeter++;
          w._mSpawnT = R.t; break;
        }
        case 'magnetOn':
          R.mGrab++; R.mGrabT.push(R.t - (w._mSpawnT || R.t));
          if (curMag && w.magnet.left > e.dur - 1e-6 && curMag.on) R.mExtend++;
          if (!curMag) curMag = { n: 0, on: true };
          break;
        case 'magnetOff':
          for (const n of w.coins) if (n.state !== 'pull' && pull.has(n.id)) {
            const q = pull.get(n.id); pull.delete(n.id); R.released++; rel.set(n.id, true);
            R.relDist.push(hyp(n.landX - T.x, n.landY - T.y));
          }
          if (curMag) { R.pulledPerMag.push(curMag.n); if (curMag.n === 0) R.mWasted++; curMag = null; }
          break;
        case 'magnetGone': R.mMiss++; break;
        case 'levelClear': R.cleared++; R.chT.push(R.playT - chStart); if (R.cleared >= maxZones) stop = true; break;
        case 'intro': if (e.level > 0) { chStart = R.playT; pull.clear(); if (w.magnet.on) R.magChapterCarry++; } break;
        case 'gameOver': R.over = 1; stop = true; break;
      }
    }
    if (playing) {
      // coins
      let any = false;
      for (const n of w.coins) {
        if (!isFinite(n.x + n.y + n.z)) R.nan++;
        if (n.state !== 'pull') any = true;
        if (n.state === 'ground' && !seenRest.has(n.id)) {
          seenRest.add(n.id);
          if (inProp(n.x, n.y, -2)) R.restInProp++;                  // more than 2 px inside a collider
          if (n.y < C.coinTop - 0.5) R.restHud++;
          if (n.x < A.x + C.coinEdge - 0.5 || n.x > A.x + A.w - C.coinEdge + 0.5 || n.y > A.y + A.h - C.coinEdge + 0.5) R.restOut++;
        }
        if (n.state === 'pull') {
          any = true;
          let q = pull.get(n.id);
          const a = Math.atan2(n.y - T.y, n.x - T.x);
          if (!q) { q = { t0: R.t, ang: 0, last: a }; pull.set(n.id, q); }
          let da = a - q.last; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
          q.ang += Math.abs(da) * 180 / Math.PI; q.last = a;
          if (q.ang > 360 && !q.flag) { q.flag = 1; R.orbit++; }
          if (R.t - q.t0 > 3 && !q.flag2) { q.flag2 = 1; R.longPull++; }
          if (n.y - n.z - 20 < 60 && !q.hud) { q.hud = 1; R.pulledOverHud++; }
        }
      }
      if (!any) { starve += DT; R.starveMax = Math.max(R.starveMax, starve); } else { if (starve > 8) R.starveT += starve; starve = 0; }
      // tumbles
      for (let i = 0; i < w.tumbles.length; i++) {
        const k = w.tumbles[i];
        if (!isFinite(k.x + k.y)) R.nan++;
        if (k.state !== 'enter' && inProp(k.x, k.y, k.r - 1.5)) R.tInProp++;
        if (k.x < A.x + k.r - 1 || k.x > A.x + A.w - k.r + 1 || k.y < A.y + k.r - 1 || k.y > A.y + A.h - k.r + 1) R.tOut++;
        for (let j = i + 1; j < w.tumbles.length; j++) { const o = w.tumbles[j]; if (hyp(k.x - o.x, k.y - o.y) < k.r + o.r - 2) R.tOverlap++; }
        const sp = hyp(k.vx, k.vy);
        if ((k.state === 'chase' || k.state === 'wander') && sp < 3) {
          const s = (stuck.get(k.id) || 0) + DT; stuck.set(k.id, s);
          if (s > R.tStuckMax) R.tStuckMax = s;
          if (s > 2 && s - DT <= 2) R.tStuck++;
        } else stuck.set(k.id, 0);
      }
      if (inProp(T.x, T.y, T.r - 1.5)) R.dInProp++;
    }
    if (stop) break;
  }
  R.score = w.score; R.loop = R.cleared >= 4 ? 1 : 0;
  R.pullingAtEnd = pull.size;
  return R;
}

/* ---------------- jobs ---------------- */
const D3 = ['easy', 'normal', 'hard'];
function jobs(N, NX) {
  const J = [];
  const main = ['bot0', 'bot0.3', 'bot0.6', 'bot0.8', 'bot1', 'kid4', 'kid4lazy', 'kid4blind', 'kid6', 'adult', 'adultNoMag'];
  for (const m of main) for (const d of D3) for (let s = 1; s <= N; s++) J.push({ model: m, difficulty: d, seed: 7000 + s });
  for (const m of ['kid4', 'kid6', 'adult', 'bot0.6']) for (const d of D3) for (let s = 1; s <= N; s++) J.push({ model: m, difficulty: d, seed: 7000 + s, noMagnet: true });
  for (const m of ['idle', 'corner', 'spout', 'fountainCamp', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag', 'magnetFarm']) for (const d of D3) for (let s = 1; s <= NX; s++) J.push({ model: m, difficulty: d, seed: 8000 + s, maxT: 300 });
  const MF = process.env.MODELS && process.env.MODELS.split(','), DF = process.env.DIFFS && process.env.DIFFS.split(',');
  return J.filter(j => (!MF || MF.includes(j.model)) && (!DF || DF.includes(j.difficulty)));
}

if (!isMainThread) {
  const POM = load();
  parentPort.postMessage(workerData.jobs.map(j => play(POM, workerData.tun, j)));
} else if (require.main === module) {
  const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const N = +arg('n', 60), NX = +arg('nx', 30), tf = arg('tuning', 'shipped');
  const tun = tf === 'shipped' ? { name: 'shipped', config: {}, diff: {} } : JSON.parse(fs.readFileSync(tf, 'utf8'));
  const out = arg('out', path.join(__dirname, 'results', 'audit-' + (tun.name || path.basename(tf, '.json')) + '.json'));
  const J = jobs(N, NX), W = Math.max(1, os.cpus().length), t0 = Date.now();
  const parts = Array.from({ length: W }, (_, i) => J.filter((_, j) => j % W === i));
  Promise.all(parts.map(p => new Promise((ok, bad) => { const wk = new Worker(__filename, { workerData: { jobs: p, tun } }); wk.on('message', ok); wk.on('error', bad); })))
    .then(rs => {
      const res = rs.flat();
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, JSON.stringify({ tuning: tun, N, NX, rounds: res }));
      console.log(`${res.length} rounds, ${(res.reduce((a, r) => a + r.t, 0) / 3600).toFixed(1)} sim-hours in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${out}`);
    }).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { play, load, jobs };
