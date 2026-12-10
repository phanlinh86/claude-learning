#!/usr/bin/env node
// Bao's Comet Nursery — high-speed playtest #2 (report only; never edits game/). Writes JSON + prints markdown.
//   node tests/sim/hispeed.js [--n=60] [--max=1500] [--suite=main|hop|patch|stress|feel] [--patch=none,NAME] [--workers=2]
//     [--players=bot0.3,bot0.5,…] [--diffs=easy,normal,hard] [--json=FILE]
// Player models
//   botS      PSM.Bot skill S at a human tempo (pace 2 s between drops)
//   kid4      a 4-year-old: 2–3 s between drops, slow (0.3–0.7 s reaction), x random-ish (middle pull), 35 % same spot again
//   casual    PSM.Bot skill 0.65, pace 2.5 s (a casual adult/older kid not optimising)
//   spamC / spamW / spamAlt   drop the moment the next egg appears: centre / left wall / alternating walls
// Hop check: for every lighter gravity shift (HOP_DG) it records how high resting eggs rise, which eggs cross the
// danger line only because of the hop, their `over` timer, and warn/rescue/game over in the 3 s after — then re-runs the
// SAME game with HOP_VY = 0 (identical until the first lighter shift) to get the exact counterfactual.
'use strict';
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const path = require('path');
const fs = require('fs');

const PATCHES = {
  none: {},
  hop0: { CONFIG: { HOP_VY: 0 } },
  hop12: { CONFIG: { HOP_VY: 1.2 } },
  flat: { LEVELS: [1, 1, 1, 1] },
  goalsA: { GOALS: [130, 380, 720] },
  goalsB: { GOALS: [140, 380, 700] },
  goalsC: { GOALS: [150, 380, 700] },
  goalsD: { GOALS: [140, 400, 750] },
  goalsE: { GOALS: [150, 400, 700] },
  goalsF: { GOALS: [150, 400, 700], GOAL_LOOP: 450 },
  cd10: { CONFIG: { DROP_COOLDOWN: 1.0 } },
  // only the 2nd lighter shift (level ≥ 3, Breeze → Comet) differs → games are identical until then (exact pairing)
  L3hop0: { L3: { hop: 0 } },
  L3hop12: { L3: { hop: 1.2 } },
  L3skip: { L3: { skipTop: 8.8 } },                 // proposed: no hop when the pile top is above DANGER_Y − 1
  L3grace: { L3: { grace: 1 } },                    // proposed alt: danger timer frozen while a lighter shift eases in
  skip: { SKIP: 8.8 },                              // the proposal at every shift
  skipGoalsE: { SKIP: 8.8, GOALS: [150, 400, 700] },
  hopSafe: { HOPSAFE: 1 },                          // hop only eggs whose top is < DANGER_Y − 0.4
  hopSafe12: { HOPSAFE: 1, CONFIG: { HOP_VY: 1.2 } },
};

function applyPatch(PSM, p) {
  const W = PSM.World;
  if (p.CONFIG) Object.assign(W.CONFIG, p.CONFIG);
  if (p.DIFF) for (const d in p.DIFF) Object.assign(W.DIFF[d], p.DIFF[d]);
  if (p.LEVELS) p.LEVELS.forEach((v, i) => { W.LEVELS[i].g = v; });
  if (p.GOAL_LOOP != null) {
    // GOAL_LOOP is a closure var in world.js: re-implement _setLevel with the new loop step (same formula as goalOf)
    const G = W.GOALS, L = p.GOAL_LOOP;
    const goalOf = (lv, f) => Math.round((lv < G.length ? G[lv] : G[G.length - 1] + L * (lv - G.length + 1)) * f / 5) * 5;
    W.prototype._setLevel = function (i) {
      this.level = Math.max(0, i); this.zone = this.level < 4 ? this.level : 3; this.loop = Math.max(0, this.level - 3);
      this.levelStart = this.level > 0 ? goalOf(this.level - 1, this.diff.goal) : 0; this.levelGoal = goalOf(this.level, this.diff.goal);
    };
  }
  if (p.GOALS) {
    for (let i = 0; i < p.GOALS.length; i++) W.GOALS[i] = p.GOALS[i];     // goalOf() reads the GOALS array by reference
  }
  if (p.L3 || p.SKIP) {
    const orig = W.prototype._shiftGravity, C = W.CONFIG, base = C.HOP_VY;
    W.prototype._shiftGravity = function (gK, instant) {
      let v = base;
      const L = p.L3 && this.level >= 3 ? p.L3 : null, skipTop = p.SKIP || (L && L.skipTop);
      if (L && L.hop != null) v = L.hop;
      if (skipTop) { let top = 0; for (const e of this.eggs) if (!e.falling) top = Math.max(top, e.y + e.r); if (top > skipTop) v = 0; }
      C.HOP_VY = v; const r = orig.call(this, gK, instant); C.HOP_VY = base;
      return r;
    };
    if (p.L3 && p.L3.grace) {
      const od = W.prototype._stepDanger;
      W.prototype._stepDanger = function (h) {
        const g = this.grav; if (this.level >= 3 && g.t < g.dur && g.target < g.from) h = 0;
        return od.call(this, h);
      };
    }
  }
  if (p.HOPSAFE) {
    // proposed world.js change: skip the hop for eggs already near the line (same code shape as the real one)
    const orig = W.prototype._shiftGravity;
    W.prototype._shiftGravity = function (gK, instant) {
      const C = W.CONFIG, saved = C.HOP_VY, near = [];
      for (const e of this.eggs) if (!e.falling && e.touch && e.y + e.r > C.DANGER_Y - 0.4) near.push([e, e.vy]);
      const r = orig.call(this, gK, instant);
      if (r && this.grav.from - gK > C.HOP_DG) for (const [e, vy] of near) e.vy = vy;   // undo for near-line eggs
      C.HOP_VY = saved;
      return r;
    };
  }
}

// ---------------- controllers ----------------
function makeCtl(PSM, w, spec, seed) {
  const rng = new PSM.RNG(seed * 7919 + 13), C = PSM.World.CONFIG, K = PSM.World.KINDS;
  const heldR = () => K[(w.held || w.next) - 1].r;
  if (spec.type === 'bot') {
    const bot = new PSM.Bot(w, { skill: spec.skill, seed: seed * 31 + 7, pace: spec.pace == null ? 2 : spec.pace });
    return { step: h => bot.step(h) };
  }
  if (spec.type === 'kid4') {
    let since = 0, gap = rng.range(2, 3), phase = 'wait', react = 0, tx = 4.5, lastX = 4.5, waitT = 0;
    return {
      step(h) {
        since += h;
        if (phase === 'wait') {
          if (since >= gap && w.canDrop) { phase = 'react'; react = rng.range(0.3, 0.7); }
        } else if (phase === 'react') {
          react -= h;
          if (react <= 0) {
            const r = heldR(), lo = r, hi = C.NEST_W - r;
            if (rng.chance(0.35)) tx = lastX;                                   // same spot again
            else if (rng.chance(0.5)) tx = lo + (hi - lo) * (rng.next() + rng.next()) / 2;
            else tx = rng.range(lo, hi);
            tx = Math.max(lo, Math.min(hi, tx)); w.moveTo(tx); phase = 'move'; waitT = 0;
          }
        } else {
          waitT += h;
          const m = w.bao;
          if (Math.abs(m.x - m.tx) < 0.1 || waitT > 1.5) {
            if (w.drop()) { lastX = tx; since = 0; gap = rng.range(2, 3); phase = 'wait'; }
            else { phase = 'wait'; since = gap - 0.5; lastX = rng.range(1, 8); }   // refused: try elsewhere soon
          }
        }
      }
    };
  }
  if (spec.type === 'spam') {
    let flip = 0;
    return {
      step() {
        if (!w.canDrop) return;
        const r = heldR();
        const tx = spec.mode === 'C' ? 4.5 : spec.mode === 'W' ? r : (flip ? C.NEST_W - r : r);
        w.moveTo(tx);
        if (spec.mode === 'Alt' && Math.abs(w.bao.x - tx) > 0.05) return;   // must arrive at the wall first
        if (w.drop()) flip ^= 1;
      }
    };
  }
  throw new Error('spec ' + spec.type);
}

const SPECS = {
  'bot0.3': { type: 'bot', skill: 0.3 }, 'bot0.5': { type: 'bot', skill: 0.5 }, 'bot0.8': { type: 'bot', skill: 0.8 }, 'bot1': { type: 'bot', skill: 1 },
  kid4: { type: 'kid4' }, casual: { type: 'bot', skill: 0.65, pace: 2.5 },
  spamC: { type: 'spam', mode: 'C' }, spamW: { type: 'spam', mode: 'W' }, spamAlt: { type: 'spam', mode: 'Alt' },
};

// ---------------- one game ----------------
// frame: 'f60' = ctl + update(1/60) (what ?speed=16 does: 16 × 1/60 slices per frame), 'chunk' = ctl + update(0.25) (worst case)
function play(PSM, spec, diff, seed, maxT, opts) {
  opts = opts || {};
  const w = new PSM.World({ seed, difficulty: diff });
  const ctl = makeCtl(PSM, w, spec, seed);
  const C = PSM.World.CONFIG, H = opts.frame === 'chunk' ? 0.25 : 1 / 60;
  const r = { lv: [0], firstMergeT: null, firstMergeDrop: null, warns: 0, rescues: [], gameOverT: null, bad: 0, maxSpeed: 0, maxOverlap: 0,
    hops: [], fall: { f: [], n: [], h: [] }, bounce: { f: [], n: [], h: [] }, pack: { f: [], n: [], h: [] }, maxTop: 0 };
  const dropT = new Map(), landInfo = new Map();
  let hop = null, frame = 0, lastPack = 0;
  const band = g => g < 0.8 ? 'f' : g > 1.1 ? 'h' : 'n';
  while (w.phase === 'play' && w.time < maxT) {
    ctl.step(H);
    w.update(H);
    const evs = w.drainEvents();
    for (const e of evs) {
      if (e.type === 'drop') { const egg = w.eggs[w.eggs.length - 1]; dropT.set(egg.id, { t: w.time, g: w.grav.g }); }
      else if (e.type === 'land') {
        const d = dropT.get(e.id);
        if (d) { const dist = C.HOLD_Y - e.y; if (dist > 2) r.fall[band(d.g)].push((w.time - d.t) * Math.sqrt(6 / dist)); landInfo.set(e.id, { t: w.time, y: e.y, maxY: e.y, g: d.g }); dropT.delete(e.id); }
      } else if (e.type === 'merge' || e.type === 'hatch') { if (r.firstMergeT === null) { r.firstMergeT = w.time; r.firstMergeDrop = w.drops; } }
      else if (e.type === 'levelUp') r.lv.push(w.time);
      else if (e.type === 'warnOn') { r.warns++; if (hop && w.time - hop.t < 3) hop.warn = true; }
      else if (e.type === 'rescue') { r.rescues.push({ t: w.time, drops: w.drops }); if (hop && w.time - hop.t < 3) hop.rescue = true; }
      else if (e.type === 'gameOver') { r.gameOverT = w.time; if (hop && w.time - hop.t < 3) hop.over = true; }
      else if (e.type === 'gravity' && e.from - e.to > C.HOP_DG) {
        if (hop) r.hops.push(hop);
        const pre = new Map(); let preTop = 0, preOver = 0;
        for (const q of w.eggs) if (!q.falling) { pre.set(q.id, { y: q.y, top: q.y + q.r }); preTop = Math.max(preTop, q.y + q.r); preOver = Math.max(preOver, q.over); }
        hop = { t: w.time, level: e.level, from: e.from, to: e.to, pre, preTop, preOver, preDanger: w.danger, rise: 0, maxTop: preTop,
          crossed: 0, crossOver: 0, warn: false, rescue: false, over: false, n: pre.size, topAfter: null };
      }
    }
    // bounce height after landing (0.6 s window)
    for (const [id, li] of landInfo) {
      if (w.time - li.t > 0.6) { r.bounce[band(li.g)].push(li.maxY - li.y); landInfo.delete(id); continue; }
      const q = w.eggs.find(z => z.id === id); if (!q) { landInfo.delete(id); continue; }
      if (q.y > li.maxY) li.maxY = q.y;
    }
    // hop window (2.5 s)
    if (hop) {
      const dt = w.time - hop.t;
      for (const q of w.eggs) {
        const p = hop.pre.get(q.id); if (!p) continue;
        const rise = q.y - p.y; if (dt < 1.0 && rise > hop.rise) hop.rise = rise;
        const top = q.y + q.r; if (dt < 1.0 && top > hop.maxTop) hop.maxTop = top;
        if (dt < 1.0 && p.top <= C.DANGER_Y && top > C.DANGER_Y) { if (!p.crossed) { p.crossed = true; hop.crossed++; } }
        if (p.crossed && q.over > hop.crossOver) hop.crossOver = q.over;
      }
      if (dt >= 2.5) { let tp = 0; for (const q of w.eggs) if (!q.falling && hop.pre.has(q.id)) tp = Math.max(tp, q.y + q.r); hop.topAfter = tp; r.hops.push(hop); hop = null; }
    }
    // physics sanity
    if (++frame % 3 === 0 || H > 0.1) {
      const eg = w.eggs, n = eg.length;
      let falling = false;
      for (let i = 0; i < n; i++) {
        const a = eg[i];
        if (!(a.x >= a.r - 1e-6 && a.x <= C.NEST_W - a.r + 1e-6 && a.y >= a.r - 1e-6) || a.x !== a.x || a.y !== a.y || a.vx !== a.vx) r.bad++;
        const sp = Math.hypot(a.vx, a.vy); if (sp > r.maxSpeed) r.maxSpeed = sp;
        if (a.falling) falling = true; else if (a.y + a.r > r.maxTop) r.maxTop = a.y + a.r;
        for (let j = i + 1; j < n; j++) {
          const b = eg[j];
          if (a.born > 0.5 && b.born > 0.5 && !a.falling && !b.falling) { const ov = a.r + b.r - Math.hypot(b.x - a.x, b.y - a.y); if (ov > r.maxOverlap) r.maxOverlap = ov; }
        }
      }
      // packing: Σ egg area / (9 × pile top), sampled every ≥ 1 s while nothing falls and ≥ 12 eggs
      if (!falling && n >= 12 && w.time - lastPack > 1 && w.grav.t >= w.grav.dur) {
        lastPack = w.time; let A = 0, top = 0; for (const a of eg) { A += Math.PI * a.r * a.r; top = Math.max(top, a.y + a.r); }
        r.pack[band(w.grav.g)].push(A / (C.NEST_W * top));
      }
    }
  }
  if (hop) { hop.topAfter = hop.maxTop; r.hops.push(hop); }
  for (const hp of r.hops) delete hp.pre;
  const levels = []; for (let i = 1; i < r.lv.length; i++) levels.push(r.lv[i] - r.lv[i - 1]);
  return { t: w.time, over: w.phase === 'over', drops: w.drops, score: w.score, level: w.level, maxKind: w.maxKind, hatches: w.stats.hatches,
    levels, firstMergeT: r.firstMergeT, firstMergeDrop: r.firstMergeDrop, warns: r.warns, rescues: r.rescues, gameOverT: r.gameOverT,
    bad: r.bad, maxSpeed: r.maxSpeed, maxOverlap: r.maxOverlap, maxTop: r.maxTop, hops: r.hops, fall: r.fall, bounce: r.bounce, pack: r.pack };
}

// forced hop test: fill the pod at 1 g (or 1.3 g) with no level-ups until the settled top is in [lo, hi), then shift lighter
function forcedHop(PSM, seed, fromG, toG, lo, hi) {
  const w = new PSM.World({ seed, difficulty: 'normal' }), C = PSM.World.CONFIG;
  w.levelGoal = 1e9; w.setGravity(fromG, true); w.drainEvents();
  const bot = new PSM.Bot(w, { skill: 0.3, seed, pace: 1 }), H = 1 / 60;
  const settledTop = () => { let t = 0; for (const e of w.eggs) t = Math.max(t, e.y + e.r); return t; };
  let checked = -1;
  while (w.phase === 'play' && w.time < 900) {
    bot.step(H); w.update(H); w.drainEvents();
    if (w.drops > 10 && w.drops !== checked && !w.eggs.some(e => e.falling) && w.cooldown === 0) {
      checked = w.drops;
      // let it settle 2 s without dropping
      for (let i = 0; i < 120; i++) w.update(H);
      w.drainEvents();
      const top = settledTop();
      if (w.danger === 0 && top >= lo && top < hi && w.eggs.every(e => e.over === 0)) break;
      if (top >= hi) return null;
    }
  }
  if (w.phase !== 'play') return null;
  const pre = new Map(w.eggs.map(e => [e.id, e.y])), top0 = settledTop();
  w.setGravity(toG, false);
  let rise = 0, maxTop = top0, maxOver = 0, warn = false, rescue = false, crossed = 0, airT = 0;
  for (let i = 0; i < 240; i++) {                 // 4 s, no drops
    w.update(H);
    let up = false;
    for (const e of w.eggs) { const y0 = pre.get(e.id); if (y0 == null) continue; rise = Math.max(rise, e.y - y0); if (e.y - y0 > 0.005) up = true; maxTop = Math.max(maxTop, e.y + e.r); maxOver = Math.max(maxOver, e.over); }
    if (up) airT = (i + 1) / 60;
    for (const e of w.drainEvents()) { if (e.type === 'warnOn') warn = true; if (e.type === 'rescue' || e.type === 'gameOver') rescue = true; }
  }
  let top1 = settledTop();
  return { top0, rise, maxTop, top1, maxOver, warn, rescue, airT, n: w.eggs.length };
}

// ---------------- job runner ----------------
function runJob(job) {
  const { load } = require(path.join(__dirname, '..', 'unit', 'load'));
  const PSM = load(['rng.js', 'world.js', 'bot.js']);
  applyPatch(PSM, PATCHES[job.patch || 'none']);
  const out = [];
  if (job.forced) {
    for (let s = 0; s < job.n; s++) out.push(forcedHop(PSM, job.seed0 + s, job.fromG, job.toG, job.lo, job.hi));
    return out;
  }
  for (let s = 0; s < job.n; s++) out.push(play(PSM, SPECS[job.player], job.diff, job.seed0 + s, job.max, { frame: job.frame }));
  return out;
}
if (!isMainThread) { parentPort.postMessage(runJob(workerData)); return; }

// ---------------- main ----------------
const arg = (k, d) => { const a = process.argv.find(s => s.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const N = +arg('n', 60), MAX = +arg('max', 1500), SUITE = arg('suite', 'main'), WORKERS = +arg('workers', 2);
const PATCH_LIST = arg('patch', 'none').split(',');
const PAIR_LEVEL = +arg('pair', 1);
const out = s => process.stdout.write(s + '\n');
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN;
const q = (a, p) => { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const f = (v, d) => (v == null || isNaN(v)) ? '—' : v.toFixed(d || 0);

function runPool(jobs) {
  return new Promise(res => {
    const results = new Array(jobs.length); let next = 0, done = 0;
    const launch = () => {
      if (next >= jobs.length) return;
      const i = next++, wk = new Worker(__filename, { workerData: jobs[i] });
      wk.on('message', m => { results[i] = m; }); wk.on('error', e => { console.error(e); results[i] = []; });
      wk.on('exit', () => { done++; if (done === jobs.length) res(results); else launch(); });
    };
    for (let k = 0; k < Math.min(WORKERS, jobs.length); k++) launch();
  });
}
const chunk = (base, n) => { const per = Math.max(1, Math.ceil(n / 6)), js = []; for (let s = 0; s < n; s += per) js.push(Object.assign({}, base, { n: Math.min(per, n - s), seed0: base.seed0 + s })); return js; };

(async () => {
  const t0 = Date.now();
  const rows = [];
  let players, diffs;
  if (SUITE === 'main') { players = arg('players', 'bot0.3,bot0.5,bot0.8,bot1,kid4,casual,spamC,spamW,spamAlt').split(','); diffs = arg('diffs', 'easy,normal,hard').split(','); }
  else if (SUITE === 'patch' || SUITE === 'hop' || SUITE === 'stress' || SUITE === 'feel') { players = arg('players', 'kid4,casual,bot0.5,bot1').split(','); diffs = arg('diffs', 'easy,normal').split(','); }
  const frame = SUITE === 'stress' ? 'chunk' : 'f60';
  if (SUITE !== 'forced') for (const p of players) for (const d of diffs) for (const pt of PATCH_LIST) rows.push({ player: p, diff: d, patch: pt });
  const jobs = [], idx = [];
  rows.forEach((row, ri) => { for (const j of chunk({ player: row.player, diff: row.diff, patch: row.patch, seed0: 1000, max: MAX, frame }, N)) { jobs.push(j); idx.push(ri); } });
  const forcedRows = [];
  if (SUITE === 'forced') {
    for (const pt of PATCH_LIST) for (const [fromG, toG] of [[1, 0.6], [1.3, 0.45], [1, 0.45]]) for (const [lo, hi] of [[8.6, 9.2], [9.2, 9.6], [9.6, 9.8]]) {
      const ri = forcedRows.length; forcedRows.push({ patch: pt, fromG, toG, lo, hi });
      for (const j of chunk({ forced: true, patch: pt, fromG, toG, lo, hi, seed0: 7000 }, N)) { jobs.push(j); idx.push(-1 - ri); }
    }
  }
  const res = await runPool(jobs);
  const per = rows.map(() => []), fper = forcedRows.map(() => []);
  res.forEach((r, i) => { if (idx[i] >= 0) per[idx[i]].push(...r); else fper[-1 - idx[i]].push(...r); });
  const jsonFile = arg('json', '');
  if (jsonFile) fs.writeFileSync(jsonFile, JSON.stringify({ rows, per: per.map(rs => rs.map(r => { const c = Object.assign({}, r); delete c.fall; delete c.bounce; delete c.pack; return c; })), forcedRows, fper }));

  if (rows.length) {
    out(`Bao's Comet Nursery hi-speed playtest — ${N} games per row, cap ${MAX} s, frame ${frame === 'chunk' ? 'update(0.25) chunks' : '1/60 s'}\n`);
    out('| player | diff | patch | survive s p10/p50/p90 | score p10/p50/p90 | pts/min p50 | 1st merge s (drop#) p50 | s per level Su/Me/Br p50 | Su/Me/Br in 45–90 s % | reached Me/Br/Co/loop % | rescues/game | game over by rescue-less trip % | warns/game |');
    out('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    rows.forEach((row, i) => {
      const rs = per[i], n = rs.length;
      const t = rs.map(r => r.t), sc = rs.map(r => r.score);
      const ppm = rs.map(r => r.score / (r.t / 60));
      const fm = rs.filter(r => r.firstMergeT != null);
      const lvp = [0, 1, 2].map(k => q(rs.filter(r => r.levels.length > k).map(r => r.levels[k]), 0.5));
      const inWin = [0, 1, 2].map(k => { const a = rs.filter(r => r.levels.length > k).map(r => r.levels[k]); return a.length ? 100 * a.filter(v => v >= 45 && v <= 90).length / a.length : NaN; });
      const reach = [1, 2, 3, 4].map(z => 100 * rs.filter(r => r.level >= z).length / n);
      const capped = rs.filter(r => !r.over).length;
      out(`| ${row.player} | ${row.diff} | ${row.patch} | ${f(q(t, .1))} / ${f(q(t, .5))} / ${f(q(t, .9))}${capped ? ` (${capped} capped)` : ''} | ${f(q(sc, .1))} / ${f(q(sc, .5))} / ${f(q(sc, .9))} | ${f(q(ppm, .5))} | ` +
        `${f(q(fm.map(r => r.firstMergeT), .5), 1)} (${f(q(fm.map(r => r.firstMergeDrop), .5))}) | ${lvp.map(v => f(v)).join(' / ')} | ${inWin.map(v => f(v)).join(' / ')} | ${reach.map(v => f(v)).join(' / ')} | ` +
        `${f(mean(rs.map(r => r.rescues.length)), 2)} | ${f(100 * rs.filter(r => r.over).length / n)} | ${f(mean(rs.map(r => r.warns)), 1)} |`);
    });
    // hop table
    out('\n| player | diff | patch | lighter shifts | resting eggs lifted p50 | rise u p50/max | eggs crossing line by hop (shifts %) | max `over` of a hop-crossed egg s | warn ≤3 s after (pre-shift danger 0) | rescue/game over ≤3 s after | top before→after 2.5 s p50 |');
    out('|---|---|---|---|---|---|---|---|---|---|---|');
    rows.forEach((row, i) => {
      const H = [].concat(...per[i].map(r => r.hops));
      if (!H.length) { out(`| ${row.player} | ${row.diff} | ${row.patch} | 0 | | | | | | | |`); return; }
      const cl = H.filter(h => h.preDanger === 0);
      out(`| ${row.player} | ${row.diff} | ${row.patch} | ${H.length} | ${f(q(H.map(h => h.n), .5))} | ${f(q(H.map(h => h.rise), .5), 3)} / ${f(Math.max(...H.map(h => h.rise)), 3)} | ` +
        `${f(100 * H.filter(h => h.crossed).length / H.length, 1)} % | ${f(Math.max(0, ...H.map(h => h.crossOver)), 2)} | ${cl.filter(h => h.warn).length} of ${cl.length} | ${H.filter(h => h.rescue || h.over).length} | ` +
        `${f(q(H.map(h => h.preTop), .5), 2)} → ${f(q(H.map(h => h.topAfter), .5), 2)} |`);
    });
    // physics sanity
    out('\n| player | diff | patch | bad (NaN/out of pod) | max speed u/s | max settled overlap u | max pile top u | games top > wall 11.2 |');
    out('|---|---|---|---|---|---|---|---|');
    rows.forEach((row, i) => {
      const rs = per[i];
      out(`| ${row.player} | ${row.diff} | ${row.patch} | ${rs.reduce((s, r) => s + r.bad, 0)} | ${f(Math.max(...rs.map(r => r.maxSpeed)), 1)} | ${f(Math.max(...rs.map(r => r.maxOverlap)), 3)} | ${f(Math.max(...rs.map(r => r.maxTop)), 2)} | ${rs.filter(r => r.maxTop > 11.2).length} |`);
    });
    // feel by gravity band
    out('\n| player | diff | patch | fall time for a 6 u drop s floaty / 1 g / heavy (p50) | bounce u floaty / 1 g / heavy (p50 · p90) | packing Σarea/(9·top) floaty / 1 g / heavy |');
    out('|---|---|---|---|---|---|');
    rows.forEach((row, i) => {
      const rs = per[i], B = ['f', 'n', 'h'];
      const cat = k => B.map(b => [].concat(...rs.map(r => r[k][b])));
      const fa = cat('fall'), bo = cat('bounce'), pk = cat('pack');
      out(`| ${row.player} | ${row.diff} | ${row.patch} | ${fa.map(a => f(q(a, .5), 2)).join(' / ')} | ${bo.map(a => f(q(a, .5), 3) + ' · ' + f(q(a, .9), 2)).join(' / ')} | ${pk.map(a => f(mean(a), 3)).join(' / ')} |`);
    });
  }
  // paired: same player/diff/seed with patch none vs another → first lighter shift (identical history until then)
  const base = rows.findIndex(r => r.patch === 'none');
  if (base >= 0 && PATCH_LIST.length > 1) {
    out(`\nPaired lighter shift into level ${PAIR_LEVEL} (${PAIR_LEVEL === 1 ? 'Sunny 1 g → Meteor' : 'Breeze → Comet'}; identical game until the shift when only that shift is patched) — none vs patch`);
    out('| player | diff | patch | games with the shift | hop-crossed games none / patch | warn ≤3 s none / patch | rescue/over ≤3 s none / patch | max top in 1 s p50 none / patch | game score p50 none / patch | rescues/game none / patch |');
    out('|---|---|---|---|---|---|---|---|---|---|');
    rows.forEach((row, i) => {
      if (row.patch === 'none') return;
      const j = rows.findIndex(r => r.patch === 'none' && r.player === row.player && r.diff === row.diff); if (j < 0) return;
      const A = per[j], B = per[i], pa = [], pb = [];
      const pick = r => r.hops.find(h => h.level === PAIR_LEVEL);
      for (let k = 0; k < Math.min(A.length, B.length); k++) { const ha = pick(A[k]), hb = pick(B[k]); if (ha && hb) { pa.push(ha); pb.push(hb); } }
      const c = (a, fn) => a.filter(fn).length;
      out(`| ${row.player} | ${row.diff} | ${row.patch} | ${pa.length} | ${c(pa, h => h.crossed)} / ${c(pb, h => h.crossed)} | ${c(pa, h => h.warn)} / ${c(pb, h => h.warn)} | ${c(pa, h => h.rescue || h.over)} / ${c(pb, h => h.rescue || h.over)} | ` +
        `${f(q(pa.map(h => h.maxTop), .5), 2)} / ${f(q(pb.map(h => h.maxTop), .5), 2)} | ${f(q(A.map(r => r.score), .5))} / ${f(q(B.map(r => r.score), .5))} | ${f(mean(A.map(r => r.rescues.length)), 2)} / ${f(mean(B.map(r => r.rescues.length)), 2)} |`);
    });
  }
  if (forcedRows.length) {
    out('\nForced hop test (Normal, pod filled at fromG with no level-ups, settled 2 s with danger 0, then shift lighter; 4 s watched, no drops)');
    out('| patch | shift | settled top band u | piles | rise u p50 / max | max top u | piles with an egg over the line | max `over` s | warn | rescue/over | settled top change after 4 s u p50 / max |');
    out('|---|---|---|---|---|---|---|---|---|---|---|');
    forcedRows.forEach((fr, i) => {
      const a = fper[i].filter(Boolean);
      if (!a.length) { out(`| ${fr.patch} | ${fr.fromG}→${fr.toG} | ${fr.lo}–${fr.hi} | 0 |||||||`); return; }
      out(`| ${fr.patch} | ${fr.fromG}→${fr.toG} | ${fr.lo}–${fr.hi} | ${a.length} | ${f(q(a.map(x => x.rise), .5), 3)} / ${f(Math.max(...a.map(x => x.rise)), 3)} | ${f(Math.max(...a.map(x => x.maxTop)), 2)} | ` +
        `${a.filter(x => x.maxTop > 9.8).length} | ${f(Math.max(...a.map(x => x.maxOver)), 2)} | ${a.filter(x => x.warn).length} | ${a.filter(x => x.rescue).length} | ${f(q(a.map(x => x.top1 - x.top0), .5), 3)} / ${f(Math.max(...a.map(x => x.top1 - x.top0)), 3)} |`);
    });
  }
  out(`\n(${((Date.now() - t0) / 1000).toFixed(1)} s, ${jobs.length} jobs)`);
})();
