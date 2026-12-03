#!/usr/bin/env node
// Bloop's Reef Reel — high-speed playtest focused on the twist (Inky at combo 5), report-only.
// World + player models in node vm workers, no browser. Run from projects/daily-game/sub-reef-reel:
//   node tests/sim/inky.js [--n 40] [--min 10] [--js <dir with rng.js/world.js/bot.js>] [--set '{"helperTime":15}']
//                          [--only 'kid 5-6,easy'] [--tag name] [--models core|all|kids]
// --js points at a scratch copy of game/js (to test CONFIG edits without touching the game);
// --set applies CONFIG overrides inside the vm. Output: tests/sim/results/inky[-tag].json (+ .md tables).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const players = require('./players');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(__dirname, 'results');

function loadPR(jsDir, set) {
  const sb = { console }; sb.window = sb; vm.createContext(sb);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(jsDir, f), 'utf8'), sb, { filename: f });
  for (const k in set || {}) { const ks = k.split('.'); let o = sb.PR.CONFIG; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = set[k]; }
  return sb.PR;
}

// ------------------------------------------------------------------ player models
const KID4 = { react: [0.5, 0.9], motorDelay: 0.28, lead: 0.02, dead: 14, holdBias: 45, tapSd: 0.17,
  doubleTap: 0.22, ignoreGummy: 0.7, gummyLook: 0.7, idle: 0.06 };

function makeHesitantKid(PR, w, opts, profile) {
  const p = players.make('kid', PR, w, Object.assign({}, opts, { profile }));
  p.reel = function () {
    const r = w.reel;
    if (w.hook.holding) w.release();
    if (r.taps !== this.tapsSeen) {
      this.tapsSeen = r.taps;
      if (this.rng.chance(0.10)) { this.tapAt = this.t + this.rng.range(0.08, 0.2); return; }   // panic tap
      let from = this.react();
      if (this.rng.chance(0.35)) from += 1 / Math.max(0.1, r.speed);                           // hovers one pass
      this.tapAt = this.t + players.nextCross(w, from) + this.rng.gauss() * this.o.tapSd;
      if (this.tapAt < this.t + 0.06) this.tapAt = this.t + 0.06;
    }
    if (this.tapAt >= 0 && this.t >= this.tapAt) {
      this.tapAt = -1; this.stats.taps++; w.press(); w.release();
      if (this.rng.chance(this.o.doubleTap)) this.extraTapAt = this.t + this.rng.range(0.08, 0.18);
    }
  };
  return p;
}
function makeRhythm(PR, w, opts) {
  const p = players.make('adult', PR, w, opts); let next = 0;
  p.reel = function () { if (w.hook.holding) w.release(); if (this.t >= next) { next = this.t + 1 / opts.hz; w.press(); w.release(); } };
  return p;
}
/** adult who has learned that Inky makes puffers harmless: stops dodging while Inky helps. */
function makeGreedy(PR, w, opts) {
  const p = players.make('adult', PR, w, opts), avoid = p.avoid.bind(p);
  p.avoid = function (y) { return w.helping() && w.helper.time > 1.5 ? y : avoid(y); };
  return p;
}
function makePlayer(job, PR, w) {
  const o = Object.assign({ seed: job.seed * 7 + 3 }, job.opts || {});
  switch (job.player) {
    case 'kid4': return makeHesitantKid(PR, w, o, KID4);
    case 'kidHesitant': return makeHesitantKid(PR, w, o, { react: [0.45, 0.85], tapSd: 0.16, holdBias: 38, idle: 0.05 });
    case 'rhythm': return makeRhythm(PR, w, o);
    case 'greedy': return makeGreedy(PR, w, o);
    default: return players.make(job.player, PR, w, o);
  }
}

// ------------------------------------------------------------------ one round
function playRound(PR, job) {
  const w = new PR.World({ seed: job.seed, difficulty: job.diff, width: 960, height: 540 });
  const p = makePlayer(job, PR, w);
  const dt = 1 / 60, maxT = job.maxTime;
  const R = { label: job.label, diff: job.diff, seed: job.seed, time: 0, over: false, level: 0, score: 0, zoneTimes: [],
    firstCatch: null, firstInky: null, catches: 0, catchesInky: 0, snaps: 0, escapes: 0, goldSpawn: 0, goldCatch: 0,
    visits: 0, leaveTime: 0, leaveBreak: 0, visitLen: [], gaps: [], longestRun: 0,
    roam: 0, roamInky: 0, puffT: 0, puffInkyT: 0, saves: 0, inkyT: 0, inkyL1: 0, l1T: 0, maxCombo: 0, bonus: 0, perfectPts: 0 };
  let t = 0, arriveAt = -1, leftAt = -1, runStart = -1, lastLeaveReason = '';
  const saved = new Set();
  while (t < maxT && w.phase !== 'over' && w.level < (job.maxLevel || 1e9)) {
    p.step(dt); w.update(dt); t += dt;
    const helping = w.helping();
    if (helping) { R.inkyT += dt; if (w.level === 0) R.inkyL1 += dt; }
    if (w.level === 0) R.l1T += dt;
    if (w.phase === 'roam') {
      R.roam += dt; if (helping) R.roamInky += dt;
      let puff = false; const hk = w.hook;
      for (const it of w.items) {
        if (it.kind !== 'gummy' || it.state !== 'swim' || it.leaving) continue;
        puff = true;
        if (helping && !hk.lost && !hk.drop && hk.y >= w.layout.waterTop && w.invuln <= 0 && !(w._safeT > 0)) {
          const rr = it.r + hk.r; if ((it.x - hk.x) ** 2 + (it.y - hk.y) ** 2 <= rr * rr && !saved.has(it.id)) { saved.add(it.id); R.saves++; }
        }
      }
      if (puff) { R.puffT += dt; if (helping) R.puffInkyT += dt; }
    }
    for (const e of w.drainEvents()) {
      if (e.type === 'catch') { R.catches++; if (e.bonus) R.catchesInky++; if (R.firstCatch === null) R.firstCatch = t; if (e.item && e.item.type === 'gold') R.goldCatch++; }
      else if (e.type === 'golden') R.goldSpawn++;
      else if (e.type === 'escape') R.escapes++;
      else if (e.type === 'snap') R.snaps++;
      else if (e.type === 'helperArrive') {
        R.visits++; if (R.firstInky === null) R.firstInky = t;
        if (leftAt >= 0) R.gaps.push(t - leftAt);
        // a visit that starts < 1.5 s after the last ended continues the same "protected run"
        if (runStart < 0 || leftAt < 0 || t - leftAt > 1.5) runStart = t;
        arriveAt = t;
      } else if (e.type === 'helperLeave') {
        if (e.reason === 'time') R.leaveTime++; else if (e.reason === 'break') R.leaveBreak++;
        R.visitLen.push(t - arriveAt); leftAt = t; lastLeaveReason = e.reason;
        R.longestRun = Math.max(R.longestRun, t - runStart);
      }
    }
  }
  if (w.helping()) { R.visitLen.push(t - arriveAt); R.longestRun = Math.max(R.longestRun, t - runStart); }
  Object.assign(R, { time: t, over: w.phase === 'over', level: w.level, score: w.score, zoneTimes: w.stats.zoneTimes,
    maxCombo: w.stats.maxCombo, bonus: w.stats.helperBonus, perfectPts: w.stats.perfect * PR.CONFIG.perfectBonus });
  for (const k of ['visitLen', 'gaps']) R[k] = R[k].map(x => Math.round(x * 10) / 10);
  return R;
}

// ------------------------------------------------------------------ models / jobs
const MODELS = {
  'bot 1.00': { player: 'bot', opts: { skill: 1 } }, 'bot 0.75': { player: 'bot', opts: { skill: 0.75 } },
  'bot 0.50': { player: 'bot', opts: { skill: 0.5 } }, 'bot 0.30': { player: 'bot', opts: { skill: 0.3 } },
  'kid 4': { player: 'kid4' }, 'kid hesitant': { player: 'kidHesitant' }, 'kid 5-6': { player: 'kid' },
  'casual adult': { player: 'adult' }, 'greedy adult': { player: 'greedy' },
  'mash 8-10 Hz': { player: 'spam' }, 'mash reel only': { player: 'spamReel' }, 'kid mash reel': { player: 'kidMash' },
  'rhythm 2.5 Hz': { player: 'rhythm', opts: { hz: 2.5 } },
  'hold forever': { player: 'camper', opts: { depth: 1 } }, 'hatch camper': { player: 'camper', opts: { depth: 0 } },
  'camper 0.10': { player: 'camper', opts: { depth: 0.1 } },
};
const SETS = {
  core: ['bot 1.00', 'bot 0.75', 'bot 0.50', 'bot 0.30', 'kid 4', 'kid hesitant', 'kid 5-6', 'casual adult', 'greedy adult'],
  kids: ['kid 4', 'kid hesitant', 'kid 5-6', 'casual adult', 'greedy adult', 'bot 0.50'],
};
SETS.all = SETS.core.concat(['mash 8-10 Hz', 'mash reel only', 'kid mash reel', 'rhythm 2.5 Hz', 'hold forever', 'hatch camper', 'camper 0.10']);

function jobs(a) {
  const J = [];
  for (const label of SETS[a.models]) for (const diff of ['easy', 'normal', 'hard']) {
    if (a.only && !a.only.some(o => o === label || o === diff || o === diff + ':' + label)) continue;
    for (let s = 1; s <= a.n; s++) J.push(Object.assign({ label, diff, seed: 11000 + s, maxTime: a.min * 60, maxLevel: a.maxLevel }, MODELS[label]));
  }
  return J;
}

// ------------------------------------------------------------------ aggregate
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const pct = (a, q) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
const sum = (rs, k) => rs.reduce((s, r) => s + r[k], 0);
const r1 = v => isFinite(v) ? Math.round(v * 10) / 10 : null, r3 = v => isFinite(v) ? Math.round(v * 1000) / 1000 : null;

function summarize(rs) {
  const mins = sum(rs, 'time') / 60, zt = [].concat(...rs.map(r => r.zoneTimes)), vl = [].concat(...rs.map(r => r.visitLen)), gaps = [].concat(...rs.map(r => r.gaps));
  const q = a => [r1(pct(a, 0.1)), r1(pct(a, 0.5)), r1(pct(a, 0.9))];
  const visits = sum(rs, 'visits');
  return {
    n: rs.length, gameOver: r3(rs.filter(r => r.over).length / rs.length),
    survivedMin: q(rs.map(r => r.time / 60)), score: q(rs.map(r => r.score)), floors: r1(mean(rs.map(r => r.level))),
    firstCatch: q(rs.map(r => r.firstCatch == null ? Infinity : r.firstCatch)),
    floorS: q(zt), floorL1: q(rs.filter(r => r.zoneTimes.length).map(r => r.zoneTimes[0])), floorInBand: r3(zt.filter(x => x >= 45 && x <= 90).length / Math.max(1, zt.length)),
    l1Clear: r3(rs.filter(r => r.zoneTimes.length).length / rs.length),
    snapsPerFloor: r3(sum(rs, 'snaps') / rs.reduce((s, r) => s + r.level + 1, 0)), escapesPerFloor: r3(sum(rs, 'escapes') / rs.reduce((s, r) => s + r.level + 1, 0)),
    shellsPerMin: r1(sum(rs, 'catches') / mins),
    goldPerMin: r3(sum(rs, 'goldSpawn') / mins), goldCaught: r3(sum(rs, 'goldCatch') / Math.max(1, sum(rs, 'goldSpawn'))),
    goldPerGame: r1(sum(rs, 'goldCatch') / rs.length),
    inkyGames: r3(rs.filter(r => r.visits > 0).length / rs.length), inkyGamesL1: r3(rs.filter(r => r.inkyL1 > 0).length / rs.length),
    visitsPer10: r1(10 * visits / mins), firstInky: q(rs.map(r => r.firstInky == null ? Infinity : r.firstInky)),
    inkyShare: r3(sum(rs, 'inkyT') / sum(rs, 'time')), inkyShareL1: r3(sum(rs, 'inkyL1') / Math.max(1, sum(rs, 'l1T'))),
    leaveByTime: r3(sum(rs, 'leaveTime') / Math.max(1, sum(rs, 'leaveTime') + sum(rs, 'leaveBreak'))),
    visitLen: q(vl), gapAfterVisit: q(gaps), longestRunP50: r1(pct(rs.map(r => r.longestRun), 0.5)), longestRunP90: r1(pct(rs.map(r => r.longestRun), 0.9)),
    // puffer exposure: share of roaming time with a live puffer on screen AND no Inky
    puffExposed: r3((sum(rs, 'puffT') - sum(rs, 'puffInkyT')) / Math.max(1, sum(rs, 'roam'))),
    puffCoveredByInky: r3(sum(rs, 'puffInkyT') / Math.max(1e-9, sum(rs, 'puffT'))),
    savesPerGame: r1(sum(rs, 'saves') / rs.length), snapsPerGame: r1(sum(rs, 'snaps') / rs.length),
    bonusShare: r3(sum(rs, 'bonus') / Math.max(1, sum(rs, 'score'))), shellsWithInky: r3(sum(rs, 'catchesInky') / Math.max(1, sum(rs, 'catches'))),
    maxCombo: q(rs.map(r => r.maxCombo)),
  };
}

function table(S) {
  const L = [];
  const f = v => v == null ? '–' : Array.isArray(v) ? v.map(x => x == null ? '–' : (x === Infinity ? '∞' : x)).join(' / ') : v;
  const P = v => v == null ? '–' : Math.round(v * 100) + '%';
  L.push('| player | diff | game over | survived min p10/50/90 | score p10/50/90 | floors | floor s p10/50/90 | floors in 45–90 s | first shell s p10/50/90 | shells/min | snaps/floor | gold/min | gold caught |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const k in S) { const s = S[k], [pl, d] = k.split('|');
    L.push(`| ${pl} | ${d} | ${P(s.gameOver)} | ${f(s.survivedMin)} | ${f(s.score)} | ${s.floors} | ${f(s.floorS)} | ${P(s.floorInBand)} | ${f(s.firstCatch)} | ${s.shellsPerMin} | ${s.snapsPerFloor} | ${s.goldPerMin} | ${P(s.goldCaught)} |`); }
  L.push('', '| player | diff | games w/ Inky | Inky in L1 | visits/10 min | first Inky s p10/50/90 | Inky on screen | in L1 | visit s p10/50/90 | leaves by timeout | gap s p10/50/90 | longest run s p50/p90 | puffer-exposed roam | puffer time covered by Inky | saves/game | snaps/game | Inky bonus % score |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const k in S) { const s = S[k], [pl, d] = k.split('|');
    L.push(`| ${pl} | ${d} | ${P(s.inkyGames)} | ${P(s.inkyGamesL1)} | ${s.visitsPer10} | ${f(s.firstInky)} | ${P(s.inkyShare)} | ${P(s.inkyShareL1)} | ${f(s.visitLen)} | ${P(s.leaveByTime)} | ${f(s.gapAfterVisit)} | ${s.longestRunP50} / ${s.longestRunP90} | ${P(s.puffExposed)} | ${P(s.puffCoveredByInky)} | ${s.savesPerGame} | ${s.snapsPerGame} | ${P(s.bonusShare)} |`); }
  return L.join('\n');
}

function runJobs(J, jsDir, set) {
  const nW = Math.max(1, Math.min(os.cpus().length, 8)), chunks = Array.from({ length: nW }, () => []);
  J.forEach((j, i) => chunks[i % nW].push(j));
  return Promise.all(chunks.map(ch => new Promise((res, rej) => {
    const wk = new Worker(__filename, { workerData: { jobs: ch, jsDir, set } }); wk.on('message', res); wk.on('error', rej);
  }))).then(p => [].concat(...p));
}

if (!isMainThread) {
  const PR = loadPR(workerData.jsDir, workerData.set);
  parentPort.postMessage(workerData.jobs.map(j => playRound(PR, j)));
} else main();

async function main() {
  const a = { n: 40, min: 10, jsDir: path.join(ROOT, 'game', 'js'), set: null, tag: '', models: 'all', only: null, maxLevel: 0 };
  for (let i = 2; i < process.argv.length; i++) {
    const k = process.argv[i], v = () => process.argv[++i];
    if (k === '--n') a.n = +v(); else if (k === '--min') a.min = +v(); else if (k === '--js') a.jsDir = path.resolve(v());
    else if (k === '--set') a.set = JSON.parse(v()); else if (k === '--tag') a.tag = '-' + v();
    else if (k === '--models') a.models = v(); else if (k === '--only') a.only = v().split(',');
    else if (k === '--max-level') a.maxLevel = +v();
  }
  const t0 = Date.now(), J = jobs(a), recs = await runJobs(J, a.jsDir, a.set);
  const S = {};
  const g = new Map(); for (const r of recs) { const k = r.label + '|' + r.diff; if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  for (const [k, rs] of g) S[k] = summarize(rs);
  const hdr = `## inky playtest${a.tag}: ${a.n} rounds per cell, ≤ ${a.min} min, landscape 960×540` +
    `\n\njs: \`${path.relative(ROOT, a.jsDir) || a.jsDir}\`${a.set ? '  CONFIG overrides: `' + JSON.stringify(a.set) + '`' : ''}\n\n`;
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, `inky${a.tag}.json`), JSON.stringify({ args: { n: a.n, min: a.min, js: a.jsDir, set: a.set, models: a.models }, cells: S }, null, 1));
  fs.writeFileSync(path.join(OUT, `inky${a.tag}.md`), hdr + table(S) + '\n');
  console.log(hdr + table(S));
  console.log(`\n${recs.length} rounds in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
