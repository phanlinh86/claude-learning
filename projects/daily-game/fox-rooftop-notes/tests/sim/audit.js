#!/usr/bin/env node
// Juni's Rooftop Serenade — invariant + Hoot audit for the high-speed playtest (playtester's harness).
//   node tests/sim/audit.js [--n 60] [--nx 30] [--tuning shipped|cand.json] [--out tests/sim/results/audit-<name>.json]
//   MODELS=a,b DIFFS=easy,normal  (filters)
// Plays full loops with the real game/js/{rng,world,bot}.js in a vm (fake window) and, every frame, checks:
//   Hoot:   visits, time to the first visit, notes per visit, share of all notes, catch rate while she helps vs
//           not, time chasing one note, give-ups, notes Juni took from her, angle swept round a note (orbiting),
//           speed / acceleration caps, per-step jumps (teleports), drawn position off-stage while helping,
//           idle share (circling with nothing to fetch), claimed notes that faded
//   notes:  resting spot inside a prop / under the HUD / outside the play rect, fade rate, starvation (no note on
//           the field for > 8 s), |rot| > swayMax
//   soots:  inside a prop, overlapping each other, outside ARENA, stuck (chase/wander, < 3 px/s for > 2 s)
//   Juni:   inside a prop; NaN anywhere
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
  return ctx.FRN;
}
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const DT = 1 / 60;

/* same extra kids as playtest.js (copied: requiring playtest.js inside a worker would run its worker branch) */
const MORE = {
  kid4lazy: Object.assign({}, P.PRESETS.kid4, { name: 'kid4lazy', react: 1.2, noise: 50, ignoreSoots: 0.75, readShadow: 0.1,
    pickRandom: 0.4, touchOn: [2, 6], touchOff: [2, 6], wanderP: 0.2, wanderTime: [3, 6], slowStart: 3, cocoaSense: 0 }),
  kid6: Object.assign({}, P.PRESETS.kid4, { name: 'kid6', react: 0.5, noise: 25, ignoreSoots: 0.3, dangerR: 90, avoidW: 1.1,
    readShadow: 0.6, pickRandom: 0.15, touchOn: [5, 12], touchOff: [0.5, 2], wanderP: 0.05, slowStart: 0.8, cocoaSense: 80 }),
  // an adult who races Hoot for every note (ignores her claims)
  adultGreedy: Object.assign({}, P.PRESETS.adult, { name: 'adultGreedy', letHootWork: false })
};
for (const k in MORE) P.PRESETS[k] = MORE[k];

/* extra exploit players */
function Camp(FRN, w, kind, seed) { this.FRN = FRN; this.w = w; this.kind = kind; this.inner = kind === 'hootFarm' ? new P.Human(FRN, w, Object.assign({ seed: seed * 13 + 5 }, P.PRESETS.adult)) : null; }
Camp.prototype.step = function (dt) {
  const w = this.w;
  if (w.phase !== 'playing' && w.phase !== 'intro') { w.clearTarget(); if (this.inner) this.inner.step(dt); return; }
  if (this.kind === 'makerCamp') { w.setTarget(480, 410); return; }               // park on Grammo's front step
  // hootFarm: an adult that, while Hoot helps, parks on Grammo's front step and lets her fetch everything far away
  if (w.hoot.state === 'help' || w.hoot.state === 'enter') { w.setTarget(480, 420); return; }
  this.inner.step(dt);
};

function makePlayer(FRN, w, model, seed) {
  if (model.startsWith('bot')) return new FRN.Bot(w, { skill: +model.slice(3), seed: seed * 7 + 1 });
  if (P.PRESETS[model]) return new P.Human(FRN, w, Object.assign({ seed: seed * 13 + 5 }, P.PRESETS[model]));
  if (model === 'makerCamp' || model === 'hootFarm') return new Camp(FRN, w, model, seed);
  return new P.Scripted(FRN, w, model, seed * 3 + 1);
}

/* ---------------- one audited round ---------------- */
function play(FRN, tun, job) {
  const cfg = Object.assign({}, tun.config || {}, (tun.configByDiff || {})[job.difficulty] || {}, job.noHoot ? { hootCombo: 1e9 } : {});
  const diff = Object.assign({}, (tun.diff || {})[job.difficulty] || {});
  const w = new FRN.World({ seed: job.seed, difficulty: job.difficulty, config: cfg, diff });
  const C = w.cfg, A = FRN.ARENA, H = w.hoot;
  const p = makePlayer(FRN, w, job.model, job.seed);
  const maxZones = job.maxZones || 4, maxT = job.maxT || 900;
  const R = {
    m: job.model, d: job.difficulty, s: job.seed, ns: !!job.noHoot, t: 0, playT: 0, cleared: 0, over: 0, score: 0, chT: [],
    // Hoot
    hIn: 0, hFirst: null, hFirstZ0: 0, hNotes: 0, perVisit: [], helpT: 0, idleT: 0, notesHelp: 0, notesOff: 0,
    chase: [], giveUp: 0, juniTook: 0, claimFaded: 0, sweep: [], orbit: 0, vViol: 0, aViol: 0, jump: 0, offStage: 0,
    // notes
    spawned: 0, caught: 0, faded: 0, restInProp: 0, restHud: 0, restOut: 0, starveT: 0, starveMax: 0, firstNote: null, rotViol: 0,
    // soots / juni
    tInProp: 0, tOverlap: 0, tOut: 0, tStuck: 0, tStuckMax: 0, dInProp: 0, nan: 0, pinches: 0
  };
  const seenRest = new Set();
  let starve = 0, chStart = 0, visit = null, tgt = null, tStart = 0, sw = 0, pa = null, pvx = null, pvy = null;
  const stuck = new Map();
  const inProp = (x, y, pad) => w.obstacles.some(o => hyp(x - o.cx, y - o.cy) < o.r + pad);
  const endTarget = (how) => {
    if (tgt === null) return;
    if (how === 'hoot') R.chase.push(R.t - tStart);
    else if (how === 'juni') R.juniTook++;
    else if (how === 'fade') R.claimFaded++;
    else if (how === 'drop') R.giveUp++;
    R.sweep.push(sw * 180 / Math.PI); if (sw > 2 * Math.PI) R.orbit++;
    tgt = null;
  };
  while (R.t < maxT) {
    p.step(DT); w.update(DT); R.t += DT;
    const playing = w.phase === 'playing';
    const helping = H.state === 'help';
    if (playing) { R.playT += DT; if (helping) { R.helpT += DT; if (H.target === null) R.idleT += DT; } }
    const T = w.juni;
    let stop = false, handled = false;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'pop': R.spawned++; break;
        case 'blow': R.spawned += e.n; break;
        case 'note':
          R.caught++; if (R.firstNote === null) R.firstNote = R.playT;
          if (H.state === 'help' || H.state === 'enter' || e.helper) R.notesHelp++; else R.notesOff++;
          if (e.helper) { R.hNotes++; if (visit) visit.n++; }
          if (tgt !== null && e.id === tgt) { endTarget(e.helper ? 'hoot' : 'juni'); handled = true; }
          break;
        case 'fade': R.faded++; if (tgt !== null && e.id === tgt) { endTarget('fade'); handled = true; } break;
        case 'pinch': R.pinches++; break;
        case 'hootIn': R.hIn++; if (R.hFirst === null) R.hFirst = R.playT; if (w.level === 0) R.hFirstZ0 = 1; visit = { n: 0 }; pvx = null; break;
        case 'hootOut': if (visit) { R.perVisit.push(visit.n); visit = null; } break;
        case 'levelClear': R.cleared++; R.chT.push(R.playT - chStart); if (R.cleared >= maxZones) stop = true; break;
        case 'intro': if (e.level > 0) { chStart = R.playT; tgt = null; } break;
        case 'gameOver': R.over = 1; stop = true; break;
      }
    }
    // Hoot target bookkeeping + flight checks
    if (H.target !== tgt) {
      if (tgt !== null && !handled) endTarget('drop');               // gave up, or let Juni have it
      if (H.target !== null) { tgt = H.target; tStart = R.t; sw = 0; pa = null; }
    }
    if (H.state !== 'off') {
      if (!isFinite(H.x + H.y + H.z)) R.nan++;
      if (pvx !== null && hyp(H.vx - pvx, H.vy - pvy) / C.step > C.hootAccel * 1.001 * Math.ceil(DT / C.step)) R.aViol++;
      pvx = H.vx; pvy = H.vy;
      if (H.state === 'help' && hyp(H.vx, H.vy) > C.hootSpeed + 1e-6) R.vViol++;
      if (hyp(H.x - H.prevX, H.y - H.prevY) > C.hootLeaveSpeed * C.step + 1e-6) R.jump++;
      if (helping && (H.y - H.z < 0 || H.x < 0 || H.x > 960)) R.offStage++;
      if (tgt !== null) {
        const n = w.notes.find(q => q.id === tgt);
        if (n) {
          const px = n.state === 'fly' ? n.landX : n.x, py = n.state === 'fly' ? n.landY : n.y, a = Math.atan2(H.y - py, H.x - px);
          if (pa !== null && hyp(H.x - px, H.y - py) > 30) { let da = a - pa; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; sw += Math.abs(da); }
          pa = a;
        }
      }
    } else pvx = null;
    if (playing) {
      // notes
      let any = false;
      for (const n of w.notes) {
        if (!isFinite(n.x + n.y + n.z + n.rot)) R.nan++;
        if (Math.abs(n.rot) > C.swayMax + 1e-6) R.rotViol++;
        any = true;
        if (n.state === 'ground' && !seenRest.has(n.id)) {
          seenRest.add(n.id);
          if (inProp(n.landX, n.landY, -2)) R.restInProp++;                  // more than 2 px inside a collider
          if (n.landY < C.noteTop - 0.5) R.restHud++;
          if (n.landX < A.x + C.noteEdge - 0.5 || n.landX > A.x + A.w - C.noteEdge + 0.5 || n.landY > A.y + A.h - C.noteEdge + 0.5) R.restOut++;
        }
      }
      if (!any) { starve += DT; R.starveMax = Math.max(R.starveMax, starve); } else { if (starve > 8) R.starveT += starve; starve = 0; }
      // soots
      for (let i = 0; i < w.soots.length; i++) {
        const k = w.soots[i];
        if (!isFinite(k.x + k.y)) R.nan++;
        if (k.state !== 'enter' && inProp(k.x, k.y, k.r - 1.5)) R.tInProp++;
        if (k.x < A.x + k.r - 1 || k.x > A.x + A.w - k.r + 1 || k.y < A.y + k.r - 1 || k.y > A.y + A.h - k.r + 1) R.tOut++;
        for (let j = i + 1; j < w.soots.length; j++) { const o = w.soots[j]; if (hyp(k.x - o.x, k.y - o.y) < k.r + o.r - 2) R.tOverlap++; }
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
  if (visit) R.perVisit.push(visit.n);
  return R;
}

/* ---------------- jobs ---------------- */
const D3 = ['easy', 'normal', 'hard'];
function jobs(N, NX) {
  const J = [];
  const main = ['bot0', 'bot0.3', 'bot0.6', 'bot0.8', 'bot1', 'kid4', 'kid4lazy', 'kid6', 'adult', 'adultGreedy'];
  for (const m of main) for (const d of D3) for (let s = 1; s <= N; s++) J.push({ model: m, difficulty: d, seed: 7000 + s });
  for (const m of ['kid4', 'kid6', 'adult', 'bot0.6']) for (const d of D3) for (let s = 1; s <= N; s++) J.push({ model: m, difficulty: d, seed: 7000 + s, noHoot: true });
  for (const m of ['idle', 'corner', 'spout', 'makerCamp', 'hugRock', 'circleTight', 'circleWide', 'spam', 'jitter', 'zigzag', 'hootFarm']) for (const d of D3) for (let s = 1; s <= NX; s++) J.push({ model: m, difficulty: d, seed: 8000 + s, maxT: 300 });
  const MF = process.env.MODELS && process.env.MODELS.split(','), DF = process.env.DIFFS && process.env.DIFFS.split(',');
  return J.filter(j => (!MF || MF.includes(j.model)) && (!DF || DF.includes(j.difficulty)));
}

if (!isMainThread) {
  const FRN = load();
  parentPort.postMessage(workerData.jobs.map(j => play(FRN, workerData.tun, j)));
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
