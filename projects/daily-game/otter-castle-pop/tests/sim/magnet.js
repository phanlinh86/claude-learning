#!/usr/bin/env node
// Tilly's Firefly Tower — MAGNET VALUE SIM (report-only: never edits game/js).
//
//   node tests/sim/magnet.js [--n 12] [--models kid6,bot0.3,bot0.8,bot1.0] [--diff normal] [--secs 240] [--after 2]
//                            [--set magnetSink=0.15,magnetAccel=520] [--workers 2]
//
// Paired counterfactual: every time the magnet switches on (a magnet bubble popped), the world AND the player are
// deep-cloned. Branch A plays on with the magnet; branch B is the same moment with the magnet switched off. Both run
// for magnetDur + `after` s with the same player logic and the same random state, and we compare points, pops,
// air pops, tier-2/3 pops and escapes. "Value" = points/s with the magnet ÷ points/s without.
// `--set` overrides CONFIG keys (tuning experiments). Prints a markdown table.
'use strict';
const path = require('path');
const { fork } = require('child_process');
const { load } = require('../unit/load');
const D = require('./deep');
const P = require('./players');

function makePlayer(TFT, w, model, seed) {
  if (model.startsWith('bot')) return new P.BotP(TFT, w, +model.slice(3), seed * 13 + 5);
  return new P.Human(w, D.HUMANS[model], seed * 31 + 7, TFT);
}

function branch(pair, magnetOn, secs) {
  const c = D.clone(pair), w = c.w, pl = c.pl;
  if (!magnetOn) { w.magnet.t = 0; for (const it of w.items) it.pulled = false; }
  const r = { pts: 0, pops: 0, air: 0, high: 0, esc: 0, bonks: 0, chainMax: 0 };
  const s0 = w.score, lv = w.level;
  for (let n = 0; n < Math.round(secs * 60); n++) {
    pl.step(1 / 60); w.update(1 / 60);
    for (const e of w.drainEvents()) {
      if (e.type === 'pop' && e.kind === 'firefly') { r.pops++; if (e.air) r.air++; if (e.tier >= 2) r.high++; r.chainMax = Math.max(r.chainMax, e.chain); }
      else if (e.type === 'escape' && e.kind === 'firefly') r.esc++;
      else if (e.type === 'bonk') r.bonks++;
    }
    if (w.state !== 'playing' || w.level !== lv) break;      // stop at the clear: the jar bonus is not the magnet's
  }
  r.pts = w.score - s0;
  return r;
}

function runJob(job) {
  const TFT = load(['rng.js', 'world.js', 'bot.js']);
  const config = Object.assign({}, TFT.DIFFICULTY[job.diff], job.set || {});
  const w = new TFT.World({ seed: job.seed, config });
  const pl = makePlayer(TFT, w, job.model, job.seed);
  const out = [];
  let tMag = 0, tAll = 0;
  while (w.time < job.secs && w.state !== 'dead') {
    pl.step(1 / 60);
    w.update(1 / 60);
    const playing = w.state === 'playing' && !w._boxFull;
    if (playing) { tAll += 1 / 60; if (w.magnet.t > 0) tMag += 1 / 60; }
    for (const e of w.drainEvents()) {
      if (e.type === 'magnet') {
        const pair = { w, pl }, dur = w.magnet.dur + job.after;
        out.push({ on: branch(pair, true, dur), off: branch(pair, false, dur), dur });
      }
    }
  }
  return { pairs: out, tMag, tAll, magnets: w.magnets, t: w.time };
}

function summarize(rs) {
  const pairs = rs.flatMap(r => r.pairs), sum = (k, s) => pairs.reduce((a, p) => a + p[s][k], 0);
  const n = pairs.length;
  const S = { n, magnetsPerMin: rs.reduce((a, r) => a + r.magnets, 0) / (rs.reduce((a, r) => a + r.t, 0) / 60),
    uptime: rs.reduce((a, r) => a + r.tMag, 0) / Math.max(1e-9, rs.reduce((a, r) => a + r.tAll, 0)) };
  for (const s of ['on', 'off']) S[s] = { pts: sum('pts', s) / n, pops: sum('pops', s) / n, air: sum('air', s) / n, high: sum('high', s) / n, esc: sum('esc', s) / n, bonks: sum('bonks', s) / n };
  S.value = S.on.pts / Math.max(1e-9, S.off.pts);
  S.better = pairs.filter(p => p.on.pts > p.off.pts).length / Math.max(1, n);
  return S;
}

function runAll(jobs, workers, done) {
  const out = new Array(jobs.length);
  let next = 0, fin = 0;
  const nW = Math.max(1, Math.min(workers || require('os').cpus().length, 4, jobs.length));
  for (let k = 0; k < nW; k++) {
    const ch = fork(__filename, ['--worker']);
    const feed = () => { if (next < jobs.length) { ch.send({ i: next, job: jobs[next] }); next++; } else ch.send('exit'); };
    ch.on('message', (m) => { out[m.i] = m.r; if (++fin === jobs.length) done(out); feed(); });
    feed();
  }
}

if (require.main === module && process.argv[2] === '--worker') {
  process.on('message', (m) => { if (m === 'exit') process.exit(0); process.send({ i: m.i, r: runJob(m.job) }); });
} else if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const models = arg('models', 'kid6,bot0.3,bot0.8,bot1.0').split(','), diff = arg('diff', 'normal');
  const N = +arg('n', 12), secs = +arg('secs', 240), after = +arg('after', 2);
  const set = {};
  for (const kv of (arg('set', '') || '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); set[k] = +v; }
  const jobs = [];
  for (const model of models) for (let k = 0; k < N; k++) jobs.push({ model, diff, seed: 2000 + k * 7919, secs, after, set });
  const t0 = Date.now();
  runAll(jobs, +arg('workers', 0), (out) => {
    const f = (v, d) => isFinite(v) ? v.toFixed(d === undefined ? 1 : d) : '–';
    let md = `# Magnet value — ${diff}, ${N} games × ${secs} s per model${Object.keys(set).length ? ', set ' + JSON.stringify(set) : ''}\n\n`;
    md += 'Per magnet (magnetDur + ' + after + ' s window), with vs without (same moment, cloned world + player).\n\n';
    md += '| Model | Magnets | per min | Uptime | Points on / off | Value | Better in | Pops on / off | Air pops on / off | Tier 2+3 on / off | Escapes on / off | Bonks on / off |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n';
    for (const m of models) {
      const S = summarize(out.filter((r, i) => jobs[i].model === m));
      md += `| ${m} | ${S.n} | ${f(S.magnetsPerMin, 2)} | ${f(100 * S.uptime, 0)}% | ${f(S.on.pts, 0)} / ${f(S.off.pts, 0)} | **×${f(S.value, 2)}** | ${f(100 * S.better, 0)}% | ${f(S.on.pops)} / ${f(S.off.pops)} | ${f(S.on.air)} / ${f(S.off.air)} | ${f(S.on.high)} / ${f(S.off.high)} | ${f(S.on.esc)} / ${f(S.off.esc)} | ${f(S.on.bonks, 2)} / ${f(S.off.bonks, 2)} |\n`;
    }
    md += `\n${jobs.length} games in ${((Date.now() - t0) / 1000).toFixed(0)} s.\n`;
    console.log(md);
  });
}

module.exports = { runJob, summarize };
