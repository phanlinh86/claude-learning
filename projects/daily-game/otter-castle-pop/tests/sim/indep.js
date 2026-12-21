#!/usr/bin/env node
// Tilly's Firefly Tower — INDEPENDENT HIGH-SPEED PLAYTEST (report-only: never edits game/js).
//
//   node tests/sim/indep.js --set grid|humans|exploits|endless|abmag [--n 40] [--cap 10] [--tag x]
//                           [--ov '{"all":{...},"normal":{...}}'] [--models a,b] [--diffs easy,normal] [--workers 2]
//
// Written separately from players.js / deep.js (own player models, own metrics) so the numbers are a second opinion.
// Every model drives the world only through setTarget / setMove / action and reads only what is on screen.
// Per run it records: survival, score, time to first point and first heart lost (from 'go'), every level's length,
// magnet bubbles spawned / popped / escaped / lost, magnet windows (points, pops, bonks, what happens to the bubbles
// still being pulled when the magnet ends, bubbles pulled for a long time without being popped), per-lap stats for
// the endless loop, and health checks (NaN/Infinity anywhere in the state, item array size, event types seen).
// Writes tests/sim/results/indep_<tag>.json (summary per cell + compact per-run rows).
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { load } = require('../unit/load');
const D = require('./deep');                 // only for clone() + the pumpkin oracle avoidable()
const REACTS = [0.45, 0.8];

/* ------------------------------------------------------------------ human-like models (independent) */
// react [a,b] s: decision → finger; look [a,b] s between looks; noise px finger error per target; pickRandom: chance to
// chase a random visible bubble instead of the nearest; wander /s + wanderDur: zone out (finger lifted or drifting to a
// random spot with wanderMove); dodge: chance to react to a pumpkin ring at all, dodgeLead s before landing they start
// to react; jumpUp: chance to jump at a bubble passing overhead; magJump: chance to jump into a gathered magnet cloud;
// magPref: chance to prefer a magnet bubble; chaseHigh: chance to follow a bubble that is already out of reach.
const MODELS = {
  kid4:   { react: [0.6, 0.9], look: [0.3, 0.5], noise: 40, pickRandom: 0.35, wander: 0.08, wanderDur: [1, 4], wanderMove: 0.5,
            dodge: 0.3, dodgeLead: 1.2, jumpUp: 0, magJump: 0, magPref: 0.3, chaseHigh: 0.5 },
  kid6:   { react: [0.4, 0.6], look: [0.18, 0.3], noise: 22, pickRandom: 0.1, wander: 0.025, wanderDur: [0.5, 2], wanderMove: 0.3,
            dodge: 0.6, dodgeLead: 1.6, jumpUp: 0.15, magJump: 0.1, magPref: 0.6, chaseHigh: 0.3 },
  adult:  { react: [0.22, 0.32], look: [0.08, 0.14], noise: 10, pickRandom: 0, wander: 0.004, wanderDur: [0.3, 0.8], wanderMove: 0,
            dodge: 0.92, dodgeLead: 2.0, jumpUp: 0.7, magJump: 0.5, magPref: 0.95, chaseHigh: 0 },
  // exploits
  spam:     { base: 'adult', spam: true },                       // adult targeting, presses Jump every frame
  camp:     { camp: 'vent', dodge: 0 },                          // sits under the middle cauldron, never moves
  campD:    { camp: 'vent', base: 'adult' },                     // sits under it, only steps aside for pumpkins
  campSpam: { camp: 'vent', base: 'adult', spam: true },         // sits under it and mashes Jump
  edge:     { camp: 'edge', dodge: 0 },                          // parks at the left wall
  edgeD:    { camp: 'edge', base: 'adult' },                     // parks at the wall, dodges
  afk:      { camp: 'none', dodge: 0 }                           // puts the device down
};
function params(name) {
  const m = MODELS[name];
  return m.base ? Object.assign({}, MODELS[m.base], m) : Object.assign({ react: [0.3, 0.3], look: [0.1, 0.1], noise: 0, dodge: 0, dodgeLead: 2 }, m);
}

function Player(w, P, seed, TFT) {
  this.w = w; this.P = P; this.rng = new TFT.RNG(seed);
  this.q = []; this.nextLook = 0; this.zoneOut = -1; this.driftX = null; this.mem = {};
  this.cur = null; this.off = 0; this.tgt = null; this.magJumped = -1;
}
Player.prototype.r = function (a) { return a[0] + (a[1] - a[0]) * this.rng.next(); };
Player.prototype.m = function (it) {
  let o = this.mem[it.id];
  if (!o) o = this.mem[it.id] = { dodge: this.rng.chance(this.P.dodge || 0), up: this.rng.chance(this.P.jumpUp || 0),
    pref: this.rng.chance(this.P.magPref || 0), chase: this.rng.chance(this.P.chaseHigh || 0), rnd: this.rng.next() };
  return o;
};
Player.prototype.campX = function () {
  const w = this.w, c = w.cfg;
  if (this.P.camp === 'edge') return c.xMin;
  if (this.P.camp === 'none') return null;
  let b = null; for (const v of w.vents) if (b === null || Math.abs(v.x - 480) < Math.abs(b - 480)) b = v.x;
  return b;
};
Player.prototype.think = function () {
  const w = this.w, c = w.cfg, s = w.otter, P = this.P, reachY = c.otterRestY - c.bubbleR - c.otterR + 6;
  let tgt = this.tgt, jump = false;
  if (P.camp) tgt = this.campX();
  else {
    const vis = [];
    for (const it of w.items) if (it.kind !== 'pumpkin' && (it.state === 'puff' || it.state === 'rise')) vis.push(it);
    let pick = null, best = 1e9;
    for (const it of vis) {
      const o = this.m(it), low = it.state === 'puff' || it.y > reachY, dx = Math.abs(it.x - s.x);
      let score = dx;
      if (!low) { if (o.up && it.y > 250 && dx < 160) score = dx + 40; else if (o.chase) score = dx + 250; else continue; }
      if (it.kind === 'magnet' && o.pref) score -= 400;
      if (P.pickRandom && o.rnd < P.pickRandom) score = o.rnd * 600;            // "that one!" — not the closest
      if (w.magnet.t > 0 && it.pulled && P.camp === undefined && P.jumpUp === 0) score += 200;   // little kids let them come
      if (score < best) { best = score; pick = it; }
    }
    if (pick) {
      if (pick.id !== this.cur) { this.cur = pick.id; this.off = (this.rng.next() * 2 - 1) * P.noise; }
      tgt = pick.x + this.off;
      const o = this.m(pick);
      if (o.up && pick.state === 'rise' && Math.abs(pick.x - s.x) < 40 && pick.y < c.otterRestY - 90 && pick.y > c.otterRestY - 240) jump = true;
    }
    // jump into the magnet cloud: ≥ 2 pulled bubbles above her
    if (w.magnet.t > 0 && P.magJump && !s.air && this.magJumped !== w.magnets) {
      let n = 0; for (const it of vis) if (it.pulled && it.y < s.y - 70 && Math.abs(it.x - s.x) < 160) n++;
      if (n >= 2) { this.magJumped = w.magnets; if (this.rng.chance(P.magJump)) jump = true; }
    }
  }
  // pumpkins: step out of a ring that is under / ahead of her
  for (const it of w.items) {
    if (it.kind !== 'pumpkin' || it.state !== 'fall' || it.harmless) continue;
    if (!this.m(it).dodge || it.lt - w.time > P.dodgeLead) continue;
    const at = tgt === null ? s.x : tgt, lim = c.pumpkinR + c.otterR + 16;
    if (Math.abs(it.lx - at) < lim || Math.abs(it.lx - s.x) < lim) {
      const side = s.x >= it.lx ? 1 : -1;
      let nx = it.lx + side * (lim + 34);
      if (nx < c.xMin + 4 || nx > c.xMax - 4) nx = it.lx - side * (lim + 34);
      tgt = nx; jump = false;
    }
  }
  this.tgt = tgt;
  return { tgt, jump };
};
Player.prototype.step = function (dt) {
  const w = this.w, t = w.time, P = this.P;
  if (w.state === 'dead') { w.setTarget(null); w.setMove(0); return; }
  if (P.wander && t > this.zoneOut && this.rng.chance(P.wander * dt)) {
    this.zoneOut = t + this.r(P.wanderDur);
    this.driftX = this.rng.chance(P.wanderMove) ? w.cfg.xMin + this.rng.next() * (w.cfg.xMax - w.cfg.xMin) : null;
  }
  if (t >= this.nextLook) {
    this.nextLook = t + this.r(P.look);
    if (t > this.zoneOut) { const d = this.think(); d.at = t + this.r(P.react); this.q.push(d); }
  }
  while (this.q.length && this.q[0].at <= t) { const d = this.q.shift(); w.setTarget(d.tgt); if (d.jump) w.action(); }
  if (t <= this.zoneOut) w.setTarget(this.driftX);
  if (P.spam) w.action();
  w.setMove(0);
};

/* ------------------------------------------------------------------ one game */
const EVENTS = ['start', 'zone', 'go', 'puff', 'emerge', 'pop', 'multup', 'chain', 'escape', 'pumpkinwarn', 'bonk',
  'pumpkinland', 'jump', 'land', 'boxfull', 'cleared', 'heal', 'dead', 'magnet', 'magnetend'];
function finite(o, keys) { for (const k of keys) if (typeof o[k] === 'number' && !isFinite(o[k])) return k; return null; }

function runGame(job) {
  const TFT = load(['rng.js', 'world.js', 'bot.js']);
  const ov = job.ov || {};
  const config = Object.assign({}, TFT.DIFFICULTY[job.diff], ov.all || {}, ov[job.diff] || {});
  const w = new TFT.World({ seed: job.seed, config });
  const pl = job.model.startsWith('bot') ? new TFT.Bot(w, { skill: +job.model.slice(3), seed: job.seed * 17 + 3 })
    : new Player(w, params(job.model), job.seed * 29 + 11, TFT);
  const dt = 1 / 60, maxT = job.cap * 60;
  const R = { model: job.model, diff: job.diff, seed: job.seed, t: 0, dead: false, score: 0, level: 0, go: null,
    firstPop: null, firstBonk: null, levels: [], ev: {}, bad: null, maxItems: 0, maxPumpkins: 0,
    mag: { spawned: 0, popped: 0, escaped: 0, onT: 0, offT: 0, ptsOn: 0, ptsOff: 0, popsOn: 0, popsOff: 0, bonksOn: 0, bonksOff: 0,
      escOn: 0, escOff: 0, endPulled: 0, endPulledEsc: 0, endPulledPop: 0, longPull: 0, maxPull: 0, airPopsOn: 0, tier23On: 0,
      windows: [] } };
  let lv = null, win = null;
  const endWatch = {};       // bubble id → true: was being pulled when the magnet ended
  const pullT = {};          // bubble id → continuous pulled time (s)
  const newLv = () => { lv = { L: w.level, z: w.zone, lap: w.lap, t: null, pops: 0, esc: 0, bonks: 0, sp: 0, pk: 0, magSp: 0, magPop: 0, playT: 0, pts: 0, score0: w.score }; };
  newLv();
  let step = 0;
  const pend = {};           // pumpkin id → { at, snaps[] } (fairness oracle, job.probe)
  R.probed = 0; R.unavoid = [0, 0]; R.unList = [];
  while (w.state !== 'dead' && w.time < maxT) {
    pl.step(dt);
    if (job.probe) for (const id in pend) for (let k = 0; k < REACTS.length; k++) if (!pend[id].snaps[k] && w.time >= pend[id].at + REACTS[k]) pend[id].snaps[k] = D.clone(w);
    const on = w.magnet.t > 0, playing = w.state === 'playing' && !w._boxFull;
    w.update(dt);
    step++;
    if (playing) { lv.playT += dt; if (on) R.mag.onT += dt; else R.mag.offT += dt; }
    // pull-time bookkeeping (parked bubbles)
    if (w.magnet.t > 0) for (const it of w.items) {
      if (it.state === 'rise' && it.pulled) { pullT[it.id] = (pullT[it.id] || 0) + dt; if (pullT[it.id] > R.mag.maxPull) R.mag.maxPull = pullT[it.id]; }
    }
    if (step % 30 === 0) {
      const s = w.otter;
      R.maxItems = Math.max(R.maxItems, w.items.length);
      let pk = 0; for (const it of w.items) if (it.kind === 'pumpkin') pk++;
      R.maxPumpkins = Math.max(R.maxPumpkins, pk);
      if (!R.bad) {
        let k = finite(s, ['x', 'y', 'vx', 'vy', 'tilt', 'spin', 'curl', 'squash', 'wheel']) || finite(s.board, ['x', 'y', 'rot'])
          || finite(w, ['score', 'time', 'hearts', 'box']) || finite(w.magnet, ['t']);
        if (!k) for (const it of w.items) { k = finite(it, ['x', 'y', 'vx', 'vy', 'r', 'alpha', 'rot', 'squish']); if (k) break; }
        if (k) R.bad = 'non-finite ' + k + ' at t=' + w.time.toFixed(1);
        else if (w.hearts < 0 || w.hearts > w.heartsMax || w.box > w.boxTarget || w.score % 10 !== 0) R.bad = 'bad state at t=' + w.time.toFixed(1);
      }
    }
    for (const e of w.drainEvents()) {
      R.ev[e.type] = (R.ev[e.type] || 0) + 1;
      switch (e.type) {
        case 'zone': newLv(); break;
        case 'go': if (R.go === null) R.go = w.time; break;
        case 'puff': lv.sp++; if (e.kind === 'magnet') { R.mag.spawned++; lv.magSp++; } break;
        case 'pumpkinwarn': lv.pk++; if (job.probe) pend[e.id] = { at: w.time, snaps: [] }; break;
        case 'pumpkinland': delete pend[e.id]; break;
        case 'pop':
          if (R.firstPop === null) R.firstPop = +(w.time - R.go).toFixed(2);
          lv.pops++;
          if (e.kind === 'magnet') { R.mag.popped++; lv.magPop++; }
          if (on) { R.mag.ptsOn += e.points; R.mag.popsOn++; if (e.air) R.mag.airPopsOn++; if (e.tier >= 2) R.mag.tier23On++; if (win) { win.pts += e.points; win.pops++; } }
          else { R.mag.ptsOff += e.points; R.mag.popsOff++; }
          if (endWatch[e.id]) { R.mag.endPulledPop++; delete endWatch[e.id]; }
          if (pullT[e.id] > 3) R.mag.longPull++;
          delete pullT[e.id];
          break;
        case 'escape':
          if (e.kind === 'magnet') { R.mag.escaped++; break; }
          lv.esc++; if (on) R.mag.escOn++; else R.mag.escOff++;
          if (endWatch[e.id]) { R.mag.endPulledEsc++; delete endWatch[e.id]; }
          if (pullT[e.id] > 3) R.mag.longPull++;
          delete pullT[e.id];
          break;
        case 'bonk':
          lv.bonks++; if (R.firstBonk === null) R.firstBonk = +(w.time - R.go).toFixed(2);
          if (on) R.mag.bonksOn++; else R.mag.bonksOff++;
          if (win) win.bonks++;
          if (pend[e.id]) {
            R.probed++;
            const ok = REACTS.map((_, k) => pend[e.id].snaps[k] ? D.avoidable(pend[e.id].snaps[k], e.id) : false);
            ok.forEach((v, k) => { if (!v) R.unavoid[k]++; });
            if (!ok[0] || !ok[1]) R.unList.push({ t: +w.time.toFixed(1), L: w.level, air: w.otter.air, ok });
            delete pend[e.id];
          }
          break;
        case 'magnet': win = { L: w.level, pts: 0, pops: 0, bonks: 0, t0: w.time }; break;
        case 'magnetend':
          if (win) { win.dur = +(w.time - win.t0).toFixed(2); R.mag.windows.push(win); win = null; }
          if (w.state === 'playing') for (const it of w.items) if (it.state === 'rise' && it.kind === 'firefly' && pullT[it.id] > 0) { endWatch[it.id] = 1; R.mag.endPulled++; }
          for (const id in pullT) delete pullT[id];
          break;
        case 'cleared': lv.t = +w.levelTime.toFixed(2); lv.pts = w.score - lv.score0; R.levels.push(lv); break;
      }
    }
  }
  R.t = +w.time.toFixed(1); R.dead = w.state === 'dead'; R.score = w.score; R.level = w.level;
  R.bestChain = w.bestChain; R.bestCombo = w.bestCombo; R.jumps = w.jumps; R.pops = w.popsTotal; R.escaped = w.escaped;
  R.bonks = w.bonks; R.airPops = w.airPops; R.skyPops = w.skyPops;
  R.partial = lv.t === null ? { L: lv.L, playT: +lv.playT.toFixed(1), pops: lv.pops, target: w.boxTarget, box: w.box } : null;
  return R;
}

/* ------------------------------------------------------------------ summary */
const q = (a, p) => { a = a.filter(v => v !== null && v !== undefined && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const sum = a => a.reduce((x, y) => x + y, 0);
const mean = a => a.length ? sum(a) / a.length : NaN;
const Q3 = a => [q(a, 0.1), q(a, 0.5), q(a, 0.9)];

function summarize(rs) {
  const S = { n: rs.length }, M = sum(rs.map(r => r.t)) / 60, add = f => sum(rs.map(f));
  S.surv = Q3(rs.map(r => r.t / 60)); S.died = mean(rs.map(r => r.dead ? 1 : 0));
  S.score = Q3(rs.map(r => r.score)); S.scoreMin = add(r => r.score) / M;
  S.firstPop = Q3(rs.map(r => r.firstPop));
  S.firstBonk = Q3(rs.map(r => r.firstBonk)); S.noBonk = mean(rs.map(r => r.firstBonk === null ? 1 : 0));
  S.level = Q3(rs.map(r => r.level));
  S.zone = [0, 1, 2, 3].map(z => Q3(rs.flatMap(r => r.levels.filter(l => l.lap === 0 && l.z === z).map(l => l.t))));
  S.clear = [0, 1, 2, 3].map(z => mean(rs.map(r => r.levels.some(l => l.lap === 0 && l.z === z) ? 1 : 0)));
  S.laps = [];
  for (let L = 0; L < 8; L++) {
    const ls = rs.flatMap(r => r.levels.filter(l => l.lap === L)); if (!ls.length) break;
    const pt = sum(ls.map(l => l.playT)) / 60;
    S.laps.push({ lap: L, n: ls.length, reach: mean(rs.map(r => r.levels.some(l => l.lap === L) || (r.partial && Math.floor(r.partial.L / 4) === L) ? 1 : 0)),
      t: q(ls.map(l => l.t), 0.5), bonkMin: sum(ls.map(l => l.bonks)) / pt, pkMin: sum(ls.map(l => l.pk)) / pt,
      ptsMin: sum(ls.map(l => l.pts)) / pt, popRate: sum(ls.map(l => l.pops)) / Math.max(1, sum(ls.map(l => l.pops + l.esc))),
      magPerLv: sum(ls.map(l => l.magSp)) / ls.length });
  }
  const P = add(r => r.pops);
  S.popRate = P / Math.max(1, P + add(r => r.escaped)); S.bonkMin = add(r => r.bonks) / M; S.jumpMin = add(r => r.jumps) / M;
  S.airShare = add(r => r.airPops) / Math.max(1, P); S.skyMin = add(r => r.skyPops) / M;
  S.chain = q(rs.map(r => r.bestChain), 0.5); S.combo = q(rs.map(r => r.bestCombo), 0.5);
  const g = k => add(r => r.mag[k]);
  const W = rs.flatMap(r => r.mag.windows);
  S.mag = { spawnMin: g('spawned') / M, popMin: g('popped') / M, got: g('popped') / Math.max(1, g('spawned')), escShare: g('escaped') / Math.max(1, g('spawned')),
    lost: (g('spawned') - g('popped') - g('escaped')) / Math.max(1, g('spawned')),
    uptime: g('onT') / Math.max(1e-9, g('onT') + g('offT')),
    ppsOn: g('ptsOn') / Math.max(1e-9, g('onT')), ppsOff: g('ptsOff') / Math.max(1e-9, g('offT')),
    popsOn: g('popsOn') / Math.max(1e-9, g('onT')) * 60, popsOff: g('popsOff') / Math.max(1e-9, g('offT')) * 60,
    escOn: g('escOn') / Math.max(1e-9, g('onT')) * 60, escOff: g('escOff') / Math.max(1e-9, g('offT')) * 60,
    bonkOn: g('bonksOn') / Math.max(1e-9, g('onT')) * 60, bonkOff: g('bonksOff') / Math.max(1e-9, g('offT')) * 60,
    airOn: g('airPopsOn') / Math.max(1, g('popsOn')), t23On: g('tier23On') / Math.max(1, g('popsOn')),
    endPulled: g('endPulled') / Math.max(1, W.length), endEsc: g('endPulledEsc') / Math.max(1, g('endPulled')), endPop: g('endPulledPop') / Math.max(1, g('endPulled')),
    longPull: g('longPull'), maxPull: Math.max(0, ...rs.map(r => r.mag.maxPull)),
    winPts: Q3(W.filter(x => x.dur > 5).map(x => x.pts)), winPops: mean(W.filter(x => x.dur > 5).map(x => x.pops)),
    zeroWin: mean(W.filter(x => x.dur > 5).map(x => x.pops === 0 ? 1 : 0)), noneGot: mean(rs.map(r => r.mag.popped === 0 ? 1 : 0)) };
  S.probed = add(r => r.probed); S.unavoid = [0, 1].map(k => add(r => r.unavoid[k])); S.unList = rs.flatMap(r => r.unList.map(u => Object.assign({ seed: r.seed }, u))).slice(0, 10);
  S.health = { bad: rs.filter(r => r.bad).map(r => r.seed + ':' + r.bad).slice(0, 5), maxItems: Math.max(...rs.map(r => r.maxItems)),
    maxPumpkins: Math.max(...rs.map(r => r.maxPumpkins)), ev: {} };
  for (const e of EVENTS) S.health.ev[e] = add(r => r.ev[e] || 0);
  return S;
}

/* ------------------------------------------------------------------ runner */
function runAll(jobs, workers, done) {
  const out = new Array(jobs.length);
  let next = 0, fin = 0;
  const nW = Math.max(1, Math.min(workers || require('os').cpus().length, 4, jobs.length));
  for (let k = 0; k < nW; k++) {
    const ch = fork(__filename, ['--worker']);
    const feed = () => { if (next < jobs.length) { ch.send({ i: next, job: jobs[next] }); next++; } else ch.send('exit'); };
    ch.on('message', (m) => { out[m.i] = m.r; if (++fin % 100 === 0) process.stderr.write(fin + '/' + jobs.length + '\n'); if (fin === jobs.length) done(out); feed(); });
    feed();
  }
}
const SETS = {
  grid:     { models: ['bot0.3', 'bot0.5', 'bot0.8', 'bot1.0'], diffs: ['easy', 'normal', 'hard'] },
  humans:   { models: ['kid4', 'kid6', 'adult'], diffs: ['easy', 'normal', 'hard'] },
  exploits: { models: ['spam', 'camp', 'campD', 'campSpam', 'edge', 'edgeD', 'afk'], diffs: ['easy', 'normal', 'hard'] },
  endless:  { models: ['bot1.0', 'adult'], diffs: ['easy', 'normal', 'hard'] }
};
if (require.main === module && process.argv[2] === '--worker') {
  process.on('message', (m) => { if (m === 'exit') process.exit(0); process.send({ i: m.i, r: runGame(m.job) }); });
} else if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const set = SETS[arg('set', 'humans')] || {}, N = +arg('n', 40), cap = +arg('cap', 10), tag = arg('tag', arg('set', 'humans'));
  const models = arg('models', (set.models || []).join(',')).split(','), diffs = arg('diffs', (set.diffs || ['normal']).join(',')).split(',');
  const ov = arg('ov', null) ? JSON.parse(arg('ov')) : null, seed0 = +arg('seed0', 5000), probe = +arg('probe', 0);
  const jobs = [];
  for (const model of models) for (const diff of diffs) for (let k = 0; k < N; k++) jobs.push({ model, diff, seed: seed0 + k * 104729, cap, ov, probe });
  const t0 = Date.now();
  runAll(jobs, +arg('workers', 0), (out) => {
    const C = {}, S = {};
    jobs.forEach((j, i) => { const key = j.model + '|' + j.diff; (C[key] = C[key] || []).push(out[i]); });
    for (const k in C) S[k] = summarize(C[k]);
    const rows = out.map(r => ({ m: r.model, d: r.diff, seed: r.seed, t: r.t, dead: r.dead, score: r.score, level: r.level, fp: r.firstPop, fb: r.firstBonk,
      lv: r.levels.map(l => l.t), mag: [r.mag.spawned, r.mag.popped, r.mag.escaped], bad: r.bad }));
    const dir = path.join(__dirname, 'results');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `indep_${tag}.json`), JSON.stringify({ tag, N, cap, ov, runs: jobs.length, secs: (Date.now() - t0) / 1000, summary: S, rows }));
    console.log(`${jobs.length} runs in ${((Date.now() - t0) / 1000).toFixed(0)} s → results/indep_${tag}.json`);
  });
}
module.exports = { runGame, summarize, MODELS, params };
