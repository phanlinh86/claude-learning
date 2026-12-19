#!/usr/bin/env node
// Gizmo's Apple Splash — independent high-speed QA playtest (report-only; never edits game/js).
// Loads rng.js + world.js + bot.js in a node vm (like tests/unit/load.js), plays thousands of rounds with
// bots and human-like player models and watches for stuck states, NaN and paying exploits.
//
//   node tests/sim/qa_playtest.js [--diffs easy,normal] [--players kid35,kid,adult,bot,spam,camper,neverReel] [--n 24] [--min 10] [--suite main|l1|all] [--set '{"k.k": v}'] [--js DIR] [--tag x]
//
// --js points at a scratch copy of game/js (for before/after CONFIG proofs). --set applies CONFIG overrides in the vm.
// Output: tests/sim/results/qa-<suite>[-tag].json and .md
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const players = require('./players');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(__dirname, 'results');
const SIZES = { land: [960, 540], port: [560, 1212] };
const GZ = [1, 0.7, 1.3, 0.5];

function loadPR(jsDir, set) {
  const sb = { console }; sb.window = sb; vm.createContext(sb);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(jsDir, f), 'utf8'), sb, { filename: f });
  for (const k in set || {}) { const ks = k.split('.'); let o = sb.PR.CONFIG; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = set[k]; }
  return sb.PR;
}

// ------------------------------------------------------------------ player models (new ones built on players.js)
/** Kid aged 3–5: very slow looks, holds TOO LONG (releases late: the claw overshoots below the apple),
 *  taps the reel LATE (mean +0.15 s, σ 0.22 s), 20% random "whenever" taps, accidental double taps,
 *  notices only 1 crab in 4, looks away often. */
function makeKid35(PR, w, o) {
  const p = players.make('kid', PR, w, Object.assign({}, o, { profile: {
    react: [0.6, 1.1], motorDelay: 0.35, lead: 0, dead: 16, holdBias: 40, tapSd: 0.22, doubleTap: 0.25,
    ignoreGummy: 0.75, gummyLook: 0.6, idle: 0.08 } }));
  const motor = p.motor;
  p.motor = function () { const b = this.bias; this.bias = b + 28; motor.call(this); this.bias = b; };   // +28 px: holds too long
  p.reel = function () {
    const r = w.reel;
    if (w.hook.holding) w.release();
    if (r.taps !== this.tapsSeen) {
      this.tapsSeen = r.taps;
      if (this.rng.chance(0.2)) this.tapAt = this.t + this.rng.range(0.3, 1.5);                    // "whenever" tap
      else this.tapAt = this.t + players.nextCross(w, this.react()) + 0.15 + this.rng.gauss() * this.o.tapSd;   // late
      if (this.tapAt < this.t + 0.1) this.tapAt = this.t + 0.1;
    }
    if (this.tapAt >= 0 && this.t >= this.tapAt) {
      this.tapAt = -1; this.stats.taps++; w.press(); w.release();
      if (this.rng.chance(this.o.doubleTap)) this.extraTapAt = this.t + this.rng.range(0.08, 0.2);
    }
  };
  return p;
}
/** Plays the claw like an adult but never taps the reel meter. */
function makeNeverReel(PR, w, o) {
  const p = players.make('adult', PR, w, o);
  p.reel = function () { if (w.hook.holding) w.release(); };
  return p;
}
function makePlayer(job, PR, w) {
  const o = Object.assign({ seed: job.seed * 13 + 1 }, job.opts || {});
  if (job.player === 'kid35') return makeKid35(PR, w, o);
  if (job.player === 'neverReel') return makeNeverReel(PR, w, o);
  return players.make(job.player, PR, w, o);
}

// ------------------------------------------------------------------ one round with watchdogs
function bad(v) { return typeof v !== 'number' || !isFinite(v); }
function playRound(PR, job) {
  const [W, H] = SIZES[job.size];
  const w = new PR.World({ seed: job.seed, difficulty: job.diff, width: W, height: H });
  const p = makePlayer(job, PR, w);
  const dt = 1 / 60, maxT = job.maxTime;
  let t = 0, firstPoint = null, nan = null, steps = 0;
  const snapsLv = [], escLv = [], hooksLv = [], issues = {};
  const flag = (k, info) => { if (!issues[k]) issues[k] = { n: 0, first: info }; issues[k].n++; };
  let phaseT = 0, lastPhase = w.phase, dropT = 0, lastCatch = 0, maxItems = 0, maxTosses = 0, lastLevelT = 0;
  const tossAge = new Map(), swimAge = new Map();
  let reelStuck = 0;
  while (t < maxT && w.phase !== 'over' && w.level < (job.maxLevel || 1e9)) {
    p.step(dt); w.update(dt); t += dt; steps++;
    for (const e of w.drainEvents()) {
      if (e.type === 'catch') { lastCatch = t; if (firstPoint === null) firstPoint = t; }
      else if (e.type === 'puff') snapsLv.push(w.level);
      else if (e.type === 'escape') escLv.push(w.level);
      else if (e.type === 'hook') hooksLv.push(w.level);
      else if (e.type === 'levelUp') lastLevelT = t;
    }
    // watchdogs
    if (w.phase !== lastPhase) { lastPhase = w.phase; phaseT = 0; } else phaseT += dt;
    if (w.phase === 'reel' && phaseT > 30) { if (!reelStuck) flag('reel>30s', { t, level: w.level }); reelStuck = 1; }
    if (w.phase === 'snap' && phaseT > 1.5) flag('snap>1.5s', { t });
    if (w.phase === 'roam' && w.hook.drop) { dropT += dt; if (dropT > 3) flag('claw drop>3s', { t, y: w.hook.y }); } else dropT = 0;
    if (w.phase === 'roam' && !w.hook.drop && !w.hook.lost && (w.hook.y < w.layout.minHookY - 0.5 || w.hook.y > w.layout.maxHookY + 0.5)) flag('claw out of range', { t, y: w.hook.y });
    maxItems = Math.max(maxItems, w.items.length); maxTosses = Math.max(maxTosses, w.tosses.length);
    const seenT = new Set();
    for (const ts of w.tosses) { seenT.add(ts.item.id); const a = (tossAge.get(ts.item.id) || 0) + dt; tossAge.set(ts.item.id, a); if (a > 1.2) flag('toss>1.2s', { t, T: ts.T }); }
    for (const k of [...tossAge.keys()]) if (!seenT.has(k)) tossAge.delete(k);
    const seenS = new Set();
    for (const it of w.items) {
      seenS.add(it.id);
      if (it.state === 'swim') { const a = (swimAge.get(it.id) || 0) + dt; swimAge.set(it.id, a); if (a > 90) flag('swimmer>90s', { t, kind: it.kind, x: it.x, vx: it.vxEff }); }
      if (it.state === 'puffed' && it.t > 16.5) flag('puffed crab stays', { t });
      if (it.state === 'escape' && it.t > 3.5) flag('escape apple stays', { t });
    }
    for (const k of [...swimAge.keys()]) if (!seenS.has(k)) swimAge.delete(k);
    if (w.zoneTime > 400 && job.player !== 'neverReel' && job.player !== 'spam') flag('floor>400s', { t, level: w.level });
    if ((steps & 15) === 0 && !nan) {
      const hk = w.hook;
      const vals = [hk.x, hk.y, hk.vy, hk.sway, w.score, w.gravity.value, w.current.value, w.reel.needle, w.taffy.hop];
      for (const it of w.items) vals.push(it.x, it.y, it.r);
      for (const ts of w.tosses) vals.push(ts.x, ts.y);
      if (vals.some(bad)) nan = { t, level: w.level, phase: w.phase };
    }
  }
  if (maxItems > 30) flag('items>30', { maxItems });
  return { label: job.label, player: job.player, diff: job.diff, size: job.size, seed: job.seed, time: t, over: w.phase === 'over',
    level: w.level, score: w.score, flakes: w.totalFlakes, firstPoint, zoneTimes: w.stats.zoneTimes, snapsLv, escLv, hooksLv,
    endPhase: w.phase, endPhaseT: phaseT, sinceCatch: t - lastCatch, nan, issues, maxItems, maxTosses,
    perfect: w.stats.perfect, good: w.stats.good, slip: w.stats.slip };
}

// ------------------------------------------------------------------ jobs
const MODELS = [
  { label: 'kid 3-5', player: 'kid35' },
  { label: 'kid 5-6', player: 'kid' },
  { label: 'casual adult', player: 'adult' },
  { label: 'bot 0.5', player: 'bot', opts: { skill: 0.5 } },
  { label: 'bot 0.75', player: 'bot', opts: { skill: 0.75 } },
  { label: 'bot 1.0', player: 'bot', opts: { skill: 1 } },
  { label: 'spam 8-10 Hz', player: 'spam' },
  { label: 'top camper', player: 'camper', opts: { depth: 0 } },
  { label: 'never reels', player: 'neverReel' },
];
function jobs(suite, a) {
  const J = [];
  if (suite === 'main' || suite === 'all') {
    for (const m of MODELS) for (const diff of ['easy', 'normal', 'hard']) for (const size of ['land', 'port']) {
      const n = m.player === 'neverReel' ? Math.min(4, a.n) : a.n, mt = m.player === 'neverReel' ? 120 : a.min * 60;
      for (let s = 1; s <= n; s++) J.push(Object.assign({}, m, { diff, size, seed: 31000 + s, maxTime: mt, suite: 'main' }));
    }
  }
  if (suite === 'l1' || suite === 'all') {      // first floor only, young kids on Easy (plus Normal for contrast)
    for (const m of MODELS.slice(0, 3)) for (const diff of ['easy', 'normal']) for (const size of ['land', 'port'])
      for (let s = 1; s <= a.n * 5; s++) J.push(Object.assign({}, m, { diff, size, seed: 52000 + s, maxTime: 600, maxLevel: 1, suite: 'l1' }));
  }
  return J;
}

// ------------------------------------------------------------------ stats + tables
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const pct = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const f0 = v => isFinite(v) ? v.toFixed(0) : '–', f1 = v => isFinite(v) ? v.toFixed(1) : '–', f2 = v => isFinite(v) ? v.toFixed(2) : '–';
const ppp = (a, f) => a.length ? `${f(pct(a, 0.1))} / ${f(pct(a, 0.5))} / ${f(pct(a, 0.9))}` : '–';
function group(recs, key) { const g = new Map(); for (const r of recs) { const k = key(r); if (!g.has(k)) g.set(k, []); g.get(k).push(r); } return g; }

/** per floor in the first loop (levels 0..3): times, snaps, share in 45–90 */
function floorStats(rs, lv) {
  const times = rs.filter(r => r.zoneTimes.length > lv).map(r => r.zoneTimes[lv]);
  const reached = rs.filter(r => r.level >= lv);
  const snaps = reached.reduce((s, r) => s + r.snapsLv.filter(x => x === lv).length, 0) / Math.max(1, reached.length);
  const esc = reached.reduce((s, r) => s + r.escLv.filter(x => x === lv).length, 0) / Math.max(1, reached.length);
  const band = times.filter(x => x >= 45 && x <= 90).length / Math.max(1, times.length);
  const cleared = times.length / Math.max(1, reached.length);
  return { times, snaps, esc, band, cleared, reached: reached.length };
}

function mainTables(recs) {
  const L = [];
  L.push('### Survival, score, first point (10 min rounds)\n');
  L.push('| player | diff | size | n | game over | survived min p10/p50/p90 | score p10/p50/p90 | pts/min (mean) | first catch s p10/p50/p90 | floors cleared (mean) | Perfect % |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, rs] of group(recs, r => r.label + '|' + r.diff + '|' + r.size)) {
    const [lab, diff, size] = k.split('|');
    const taps = rs.reduce((s, r) => s + r.perfect + r.good + r.slip, 0);
    L.push(`| ${lab} | ${diff} | ${size} | ${rs.length} | ${f0(100 * rs.filter(r => r.over).length / rs.length)}% | ${ppp(rs.map(r => r.time / 60), f1)} | ${ppp(rs.map(r => r.score), f0)} | ${f0(mean(rs.map(r => r.score / (r.time / 60))))} | ${ppp(rs.map(r => r.firstPoint == null ? Infinity : r.firstPoint), f0)} | ${f1(mean(rs.map(r => r.level)))} | ${f0(100 * rs.reduce((s, r) => s + r.perfect, 0) / Math.max(1, taps))} |`);
  }
  L.push('\n### Floor time per gravity, first loop: s p10/p50/p90 · share in 45–90 s · snaps per floor · escapes per floor\n');
  L.push('| player | diff | size | 1× Dock | 0.7× Loft | 1.3× Terrace | 0.5× Lookout |');
  L.push('|---|---|---|---|---|---|---|');
  for (const [k, rs] of group(recs.filter(r => !['spam', 'camper', 'neverReel'].includes(r.player)), r => r.label + '|' + r.diff + '|' + r.size)) {
    const [lab, diff, size] = k.split('|');
    const cells = [0, 1, 2, 3].map(lv => { const s = floorStats(rs, lv); return s.times.length ? `${ppp(s.times, f0)} · ${f0(100 * s.band)}% · ${f2(s.snaps)} · ${f2(s.esc)}` : '–'; });
    L.push(`| ${lab} | ${diff} | ${size} | ${cells.join(' | ')} |`);
  }
  return L.join('\n');
}
function l1Table(recs) {
  const L = ['| player | diff | size | n | clears floor 1 | floor 1 s p10/p50/p90 | first catch s p10/p50/p90 | lines lost | game over on floor 1 | escapes | slip % of taps |', '|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const [k, rs] of group(recs, r => r.label + '|' + r.diff + '|' + r.size)) {
    const [lab, diff, size] = k.split('|');
    const taps = rs.reduce((s, r) => s + r.perfect + r.good + r.slip, 0), slips = rs.reduce((s, r) => s + r.slip, 0);
    L.push(`| ${lab} | ${diff} | ${size} | ${rs.length} | ${f0(100 * rs.filter(r => r.level >= 1).length / rs.length)}% | ${ppp(rs.filter(r => r.zoneTimes.length).map(r => r.zoneTimes[0]), f0)} | ${ppp(rs.map(r => r.firstPoint == null ? Infinity : r.firstPoint), f0)} | ${f2(mean(rs.map(r => r.snapsLv.length)))} | ${f1(100 * rs.filter(r => r.over).length / rs.length)}% | ${f2(mean(rs.map(r => r.escLv.length)))} | ${f0(100 * slips / Math.max(1, taps))}% |`);
  }
  return L.join('\n');
}
function issuesTable(recs) {
  const agg = {};
  for (const r of recs) for (const k in r.issues) { if (!agg[k]) agg[k] = { rounds: 0, who: new Set(), first: r.issues[k].first }; agg[k].rounds++; agg[k].who.add(r.label + '/' + r.diff); }
  const nan = recs.filter(r => r.nan);
  const L = [`Rounds: ${recs.length}. NaN/Infinity rounds: ${nan.length}${nan.length ? ' (first: ' + JSON.stringify(nan[0].nan) + ')' : ''}. Max items alive: ${Math.max(...recs.map(r => r.maxItems))}. Max tosses in the air: ${Math.max(...recs.map(r => r.maxTosses))}.`];
  if (!Object.keys(agg).length) L.push('No watchdog fired.');
  for (const k in agg) L.push(`- **${k}**: ${agg[k].rounds} rounds (${[...agg[k].who].slice(0, 8).join(', ')}${agg[k].who.size > 8 ? ', …' : ''}); first ${JSON.stringify(agg[k].first)}`);
  return L.join('\n');
}

// ------------------------------------------------------------------ main / workers
if (!isMainThread) {
  const PR = loadPR(workerData.js, workerData.set);
  const out = [];
  for (const j of workerData.jobs) out.push(playRound(PR, j));
  parentPort.postMessage(out);
} else {
  const a = { n: 24, min: 10, suite: 'all', set: {}, js: path.join(ROOT, 'game', 'js'), tag: '' };
  const av = process.argv.slice(2);
  for (let i = 0; i < av.length; i++) {
    const k = av[i];
    if (k === '--n') a.n = +av[++i]; else if (k === '--min') a.min = +av[++i]; else if (k === '--suite') a.suite = av[++i];
    else if (k === '--set') a.set = JSON.parse(av[++i]); else if (k === '--js') a.js = path.resolve(av[++i]); else if (k === '--tag') a.tag = av[++i];
    else if (k === '--diffs') a.diffs = av[++i].split(','); else if (k === '--players') a.players = av[++i].split(',');
  }
  const J = jobs(a.suite, a).filter(j => (!a.diffs || a.diffs.includes(j.diff)) && (!a.players || a.players.includes(j.player)));
  const nW = Math.max(1, Math.min(os.cpus().length, 8));
  const t0 = Date.now();
  // interleave so workers get a similar mix
  const parts = Array.from({ length: nW }, () => []);
  J.forEach((j, i) => parts[i % nW].push(j));
  Promise.all(parts.map(jobs => new Promise((res, rej) => {
    const wk = new Worker(__filename, { workerData: { jobs, js: a.js, set: a.set } });
    wk.on('message', res); wk.on('error', rej);
  }))).then(rs => {
    const recs = [].concat(...rs);
    const sfx = a.tag ? '-' + a.tag : '';
    fs.mkdirSync(OUT, { recursive: true });
    const l1 = recs.filter(r => r.seed >= 52000), mm = recs.filter(r => r.seed < 52000);
    const md = [`# QA playtest${sfx} (${new Date().toISOString().slice(0, 10)}): ${recs.length} rounds in ${((Date.now() - t0) / 1000).toFixed(0)} s`,
      a.js !== path.join(ROOT, 'game', 'js') ? `JS from ${a.js}` : '', Object.keys(a.set).length ? 'CONFIG overrides: `' + JSON.stringify(a.set) + '`' : '',
      '## Watchdogs', issuesTable(recs),
      mm.length ? '## Main\n' + mainTables(mm) : '', l1.length ? '## Floor 1 only\n' + l1Table(l1) : ''].filter(Boolean).join('\n\n');
    fs.writeFileSync(path.join(OUT, `qa-${a.suite}${sfx}.md`), md + '\n');
    fs.writeFileSync(path.join(OUT, `qa-${a.suite}${sfx}.json`), JSON.stringify(recs.map(r => Object.assign({}, r, { hooksLv: undefined }))));
    console.log(md);
  }).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { playRound, loadPR, makePlayer };
