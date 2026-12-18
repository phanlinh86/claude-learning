#!/usr/bin/env node
// Fen's Kite Kingdom — high-speed playtest harness (QA): pacing, survival, exploits, long-run stability.
//
//   node tests/sim/playtest.js <suite> [N] [maxMin]      suites: pacing | bots | exploits | stability | arenas
//   VARIANTS=file.json node tests/sim/playtest.js pacing N   → compares CONFIG override sets {label: {diff: {...}}}
//
// Reuses the player models of players.js (kid, kid-oblivious, casual, spam, circle, orbit, wallhug, edgedart, bot<S>)
// and adds:
//   toddler    age 3–4: 0.6–1.0 s reaction, ±40° aim, never looks at the kite tail, finger often still for 1.5–3 s,
//              random hop taps every ~10 s.
//   neverturn  no input at all (Fen flies straight, drifts with the wind and bounces off the cloud banks).
//   flipcircle max-rate circle + hop mashing.
//   cornercamp sits in a corner pointing into it (wall slide + bounces) — can it farm anything or get stuck?
// Writes tests/sim/results/playtest-<suite>[-variants].md (+ .json). Report-only: game/ is never modified.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { load } = require('../unit/load');
const { makePlayer, ARENAS } = require('./players');

class Toddler {
  constructor(FK, w, seed) {
    // players.js Kid with toddler parameters: build it via makePlayer('kid') then patch its params
    this.inner = makePlayer(FK, w, 'kid', seed);
    Object.assign(this.inner.p, { delay: [0.6, 1.0], aim: 40, every: [0.3, 0.5], holdEvery: 5, hold: [1.5, 3],
      tailAware: 0, flipOnDanger: 0, randomFlipEvery: 10 });
  }
  get mode() { return this.inner.mode; }
  step(dt) { this.inner.step(dt); }
}
class NeverTurn { constructor(w) { this.w = w; } step() { this.w.setDir(0, 0); this.w.setTarget(null); } }
class FlipCircle {
  constructor(w) { this.w = w; }
  step() { const s = this.w.hero; this.w.setDir(Math.cos(s.heading + 1.4), Math.sin(s.heading + 1.4)); this.w.action(); }
}
class CornerCamp {
  constructor(w) { this.w = w; }
  step() { const A = this.w.arena; this.w.setDir(0, 0); this.w.setTarget(A.x1 - 2, A.y1 - 2); }
}

function player(FK, w, model, seed) {
  if (model === 'toddler') return new Toddler(FK, w, seed);
  if (model === 'neverturn') return new NeverTurn(w);
  if (model === 'flipcircle') return new FlipCircle(w);
  if (model === 'cornercamp') return new CornerCamp(w);
  return makePlayer(FK, w, model, seed);
}

function runGame(job) {
  const FK = load(['rng.js', 'world.js', 'bot.js']);
  const cfg = Object.assign({}, FK.DIFFICULTY[job.diff], job.over || {});
  const w = new FK.World({ seed: job.seed, config: cfg });
  const AR = ARENAS[job.arena || 'land'];
  w.setArena(AR.a[0], AR.a[1], AR.a[2], AR.a[3], AR.avoid);
  const pl = player(FK, w, job.model, job.seed);
  const dt = job.dt || 1 / 60, maxT = job.maxMin * 60;
  let t = 0, playT = 0, firstPt = null, maxTrail = 0, bad = 0, maxFlutter = 0;
  const lapT = [], hearts = [];
  while (w.state !== 'dead' && t < maxT && !(job.stopAfter !== undefined && w.levelsCleared >= job.stopAfter)) {
    pl.step(dt); w.update(dt); t += dt;
    if (w.state === 'playing') playT += dt;
    if (w.trail.length > maxTrail) maxTrail = w.trail.length;
    const s = w.hero;
    if (!isFinite(s.x) || !isFinite(s.y) || !isFinite(w.score) || !isFinite(s.heading)) bad++;
    for (const q of w.trail) { const L = Math.hypot(q.sx, q.sy); if (L > maxFlutter) maxFlutter = L; if (!isFinite(L)) bad++; }
    for (const e of w.drainEvents()) {
      if (e.type === 'note' && firstPt === null && !e.regrab) firstPt = w.levelTime;
      if (e.type === 'cleared') { lapT[e.level] = w.levelTime; hearts[e.level] = w.hearts; }
    }
  }
  return { t: playT, score: w.score, cleared: w.levelsCleared, dead: w.state === 'dead', level: w.level,
    bonks: w.bonks, flips: w.flips, gusts: w.gusts, firstPt, lapT, maxFlutter,
    maxTrail, bad, pathLen: w._pathLen, regrabs: w.regrabs };
}

/* ------------------------------ suites ------------------------------ */
const P = (a, p) => { a = a.filter(v => v !== undefined && v !== null && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const f = (v, d) => (isFinite(v) ? v.toFixed(d === undefined ? 0 : d) : '–');
const d3 = a => `${f(P(a, 0.1))} / ${f(P(a, 0.5))} / ${f(P(a, 0.9))}`;

function jobsFor(suite, N, maxMin, variants) {
  const J = [];
  const add = (model, diff, arena, extra) => {
    for (const label in variants) {
      if (label !== 'current' && !(diff in (variants[label] || {}))) continue;     // a variant only re-runs the diffs it changes
      const over = (variants[label] || {})[diff] || {};
      for (let k = 0; k < N; k++) J.push(Object.assign({ model, diff, arena, label, over, seed: (+process.env.SEED0 || 3000) + k * 7919, maxMin }, extra || {}));
    }
  };
  if (suite === 'pacing') {
    // lap 1 + lap 2 (8 levels) per game
    for (const m of ['toddler', 'kid-oblivious', 'kid', 'casual']) add(m, 'easy', 'land', { stopAfter: 8 });
    for (const m of ['kid-oblivious', 'kid', 'casual']) add(m, 'normal', 'land', { stopAfter: 8 });
    add('casual', 'hard', 'land', { stopAfter: 8 });
    add('kid', 'easy', 'port', { stopAfter: 4 }); add('kid', 'normal', 'ipad', { stopAfter: 4 });
  } else if (suite === 'bots') {
    for (const diff of ['easy', 'normal', 'hard']) for (const sk of [0.3, 0.5, 0.7, 1]) add('bot' + sk, diff, 'land');
  } else if (suite === 'exploits') {
    for (const diff of ['easy', 'normal', 'hard'])
      for (const m of ['neverturn', 'circle', 'flipcircle', 'orbit', 'wallhug', 'edgedart', 'cornercamp', 'spam']) add(m, diff, 'land');
    for (const m of ['wallhug', 'edgedart', 'cornercamp']) add(m, 'normal', 'ipad');
  } else if (suite === 'arenas') {
    for (const arena of ['land', 'ipad', 'port', 'wide']) for (const m of ['bot1', 'casual', 'kid']) add(m, 'normal', arena, { stopAfter: 8 });
    for (const arena of ['ipad', 'port']) add('toddler', 'easy', arena, { stopAfter: 8 });
  } else if (suite === 'stability') {
    for (const diff of ['easy', 'normal', 'hard']) add('bot1', diff, 'land');
    add('bot1', 'normal', 'land', { dt: 16 / 60 });     // one 60 fps frame at ?speed=16
  }
  return J;
}

function summarize(rs) {
  const mins = rs.reduce((a, r) => a + r.t / 60, 0), sum = k => rs.reduce((a, r) => a + r[k], 0);
  return {
    N: rs.length, dead: rs.filter(r => r.dead).length, surv: rs.map(r => r.t / 60), score: rs.map(r => r.score),
    cleared: rs.map(r => r.cleared), firstPt: rs.map(r => r.firstPt),
    lap: [0, 1, 2, 3, 4, 5, 6, 7].map(z => rs.map(r => r.lapT[z])),
    lapN: [0, 1, 2, 3, 4, 5, 6, 7].map(z => rs.filter(r => r.lapT[z] !== undefined).length),
    bpm: sum('bonks') / Math.max(1e-9, mins), fpm: sum('flips') / Math.max(1e-9, mins), gpm: sum('gusts') / Math.max(1e-9, mins),
    maxFlutter: Math.max(...rs.map(r => r.maxFlutter)),
    maxTrail: Math.max(...rs.map(r => r.maxTrail)), bad: sum('bad'), pathLen: Math.max(...rs.map(r => r.pathLen)),
    maxScore: Math.max(...rs.map(r => r.score)), maxLevel: Math.max(...rs.map(r => r.level)), regrabs: sum('regrabs')
  };
}

function report(suite, N, maxMin, jobs, out, wall, vname) {
  const G = new Map();
  jobs.forEach((j, i) => { const k = [j.label, j.model, j.diff, j.arena].join('|'); if (!G.has(k)) G.set(k, []); G.get(k).push(out[i]); });
  const S = {}; for (const [k, rs] of G) S[k] = summarize(rs);
  let md = `# Playtest — suite \`${suite}\`${vname ? ' (variants ' + vname + ')' : ''}, ${N} rounds per cell, cap ${maxMin} min of play\n\n`;
  if (suite === 'pacing' || suite === 'arenas') {
    md += '| Variant | Model | Diff | Arena | Died | First gem s (p50/p90) | Clear moon/mars/saturn/neptune | s per planet lap 1 (median) | Moon s p10/p50/p90 | s per planet lap 2 (median) | Bonks/min | Hops/min | Gusts/min | Score (med) |\n|' + '---|'.repeat(14) + '\n';
    for (const [k, s] of Object.entries(S)) {
      md += `| ${k.split('|').join(' | ')} | ${s.dead}/${s.N} | ${f(P(s.firstPt, 0.5), 1)} / ${f(P(s.firstPt, 0.9), 1)} | ${s.lapN.slice(0, 4).map(n => f(100 * n / s.N) + '%').join(' / ')} | ` +
        `${s.lap.slice(0, 4).map(a => f(P(a, 0.5))).join(' / ')} | ${d3(s.lap[0])} | ${s.lap.slice(4).map(a => f(P(a, 0.5))).join(' / ')} | ${f(s.bpm, 2)} | ${f(s.fpm, 1)} | ${f(s.gpm, 1)} | ${f(P(s.score, 0.5))} |\n`;
    }
  } else {
    md += '| Variant | Model | Diff | Arena | Died ≤ cap | Survival min p10/p50/p90 | Levels p10/p50/p90 | Max level | Bonks/min | Hops/min | Gusts/min | Score p10/p50/p90 | Max score | Max tail | Max flutter px | NaN steps | Path pts |\n|' + '---|'.repeat(17) + '\n';
    for (const [k, s] of Object.entries(S)) {
      md += `| ${k.split('|').join(' | ')} | ${s.dead}/${s.N} | ${d3(s.surv)} | ${d3(s.cleared)} | ${s.maxLevel} | ${f(s.bpm, 2)} | ${f(s.fpm, 1)} | ${f(s.gpm, 1)} | ` +
        `${d3(s.score)} | ${s.maxScore} | ${s.maxTrail} | ${f(s.maxFlutter, 1)} | ${s.bad} | ${s.pathLen} |\n`;
    }
  }
  md += `\n(${jobs.length} games, ${(wall / 1000).toFixed(0)} s wall time)\n`;
  const dir = path.join(__dirname, 'results');
  fs.mkdirSync(dir, { recursive: true });
  const base = `playtest-${suite}${vname ? '-' + vname : ''}`;
  fs.writeFileSync(path.join(dir, base + '.md'), md);
  fs.writeFileSync(path.join(dir, base + '.json'), JSON.stringify(Object.fromEntries(Object.entries(S).map(([k, s]) => [k, {
    N: s.N, dead: s.dead, lapMed: s.lap.map(a => P(a, 0.5)), lapN: s.lapN, firstPt: P(s.firstPt, 0.5), bpm: s.bpm, score: P(s.score, 0.5) }]))));
  console.log(md);
}

if (process.argv[2] === '--worker') {
  process.on('message', (m) => { if (m === 'exit') process.exit(0); process.send({ i: m.i, r: runGame(m.job) }); });
} else {
  const suite = process.argv[2] || 'pacing', N = +process.argv[3] || 30, maxMin = +process.argv[4] || 12;
  const vfile = process.env.VARIANTS;
  const variants = vfile ? JSON.parse(fs.readFileSync(vfile, 'utf8')) : { current: {} };
  const jobs = jobsFor(suite, N, maxMin, variants), out = new Array(jobs.length), t0 = Date.now();
  let next = 0, done = 0;
  const nW = Math.max(1, Math.min(require('os').cpus().length, 4));
  for (let k = 0; k < nW; k++) {
    const ch = fork(__filename, ['--worker']);
    const feed = () => { if (next < jobs.length) { ch.send({ i: next, job: jobs[next] }); next++; } else ch.send('exit'); };
    ch.on('message', (m) => {
      out[m.i] = m.r;
      if (++done % 100 === 0) process.stderr.write(`${done}/${jobs.length}\n`);
      if (done === jobs.length) report(suite, N, maxMin, jobs, out, Date.now() - t0, vfile ? path.basename(vfile, '.json') : '');
      feed();
    });
    feed();
  }
}
module.exports = { runGame };
