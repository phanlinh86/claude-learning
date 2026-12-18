#!/usr/bin/env node
// Fen's Kite Kingdom — deep high-speed playtest (QA, report-only: never edits game/).
//
//   node tests/sim/deep.js [suite] [N] [maxMin]
//     suite: base     every player model × easy/normal/hard + exploit probes (default)
//            hard     Hard-mode variants (config overrides) for the adult / kid / bot models
//            fair     wind-fairness probe: same seeds with the wind on / off (windPush 0) for kid & finger on Normal
//   VARIANTS=file.json overrides the `hard` variant set ({label: {diff: {...overrides}}}).
//   Writes tests/sim/results/deep-<suite>.md (+ .json).
//
// Player models (only setTarget / setDir / action, like a real finger):
//   toddler  3–5 y: 0.6–1.0 s reaction, ±40° aim, never looks at the tail, finger still for 1.5–3 s every ~5 s,
//            random hop taps every ~10 s (players.js Kid with toddler parameters).
//   kid      6 y (players.js Kid): 350–600 ms, ±25°, notices the tail 35 % of the time.
//   casual   adult planner (players.js Casual).  spam = casual + hop every frame.
//   finger   "finger-follow" touch player: the finger sits ON the nearest gem and follows it as it drifts (±8 px
//            tremble, re-placed every 60–120 ms), 0.3 s to switch to the next gem, ignores the tail, hop tap every ~15 s.
//   bot<S>   FK.Bot skill S.   Probes: wallhug, edgedart, circle, hopcircle, cornercamp.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { load } = require('../unit/load');
const { makePlayer, ARENAS } = require('./players');

class Finger {
  constructor(FK, w, seed) {
    this.w = w; this.r = new FK.RNG(seed * 17 + 3); this.t = 0; this.next = 0; this.tid = -1; this.switchAt = 0;
    this.fx = null; this.fy = null; this.mode = 'chase';
  }
  step(dt) {
    const w = this.w, s = w.hero, r = this.r;
    this.t += dt;
    if (w.state === 'dead') return;
    if (r.chance(dt / 15)) w.action();
    if (this.t < this.next) return;
    this.next = this.t + r.range(0.06, 0.12);
    let cur = w.notes.find(n => n.id === this.tid && (n.state !== 'loose' || n.life > 0.3));
    if (!cur) {
      let bd = 1e9, best = null;
      for (const n of w.notes) {
        if (n.state === 'loose' && (n.t < w.cfg.looseMinAge || n.life < 0.3)) continue;
        const d = Math.hypot(n.x - s.x, n.y - s.y); if (d < bd) { bd = d; best = n; }
      }
      if (!best) return;
      this.tid = best.id; this.switchAt = this.t + 0.3; cur = best;
    }
    if (this.t < this.switchAt) { if (this.fx !== null) w.setTarget(this.fx, this.fy); return; }
    this.fx = cur.x + r.range(-8, 8); this.fy = cur.y + r.range(-8, 8);
    w.setDir(0, 0); w.setTarget(this.fx, this.fy);
  }
}
class HopCircle {
  constructor(w) { this.w = w; }
  step() { const s = this.w.hero; this.w.setDir(Math.cos(s.heading + 1.4), Math.sin(s.heading + 1.4)); this.w.action(); }
}
class CornerCamp {
  constructor(w) { this.w = w; }
  step() { const A = this.w.arena; this.w.setDir(0, 0); this.w.setTarget(A.x1 - 2, A.y1 - 2); }
}
const TODDLER = { delay: [0.6, 1.0], aim: 40, every: [0.3, 0.5], holdEvery: 5, hold: [1.5, 3], tailAware: 0, flipOnDanger: 0, randomFlipEvery: 10 };

function player(FK, w, model, seed) {
  if (model === 'toddler') return makePlayer(FK, w, 'kid', seed, TODDLER);
  if (model === 'finger') return new Finger(FK, w, seed);
  if (model === 'hopcircle') return new HopCircle(w);
  if (model === 'cornercamp') return new CornerCamp(w);
  return makePlayer(FK, w, model, seed);
}

function wallDist(w, x, y) {
  const A = w.arena, r = w.cfg.heroR;
  const d = [x - (A.x0 + r), (A.x1 - r) - x, y - (A.y0 + r), (A.y1 - r) - y];
  let k = 0; for (let i = 1; i < 4; i++) if (d[i] < d[k]) k = i;
  return { side: k, dist: d[k] };
}
function gemBankDist(w, n) { const A = w.arena; return Math.min(n.x - A.x0, A.x1 - n.x, n.y - A.y0, A.y1 - n.y); }

function runGame(job) {
  const FK = load(['rng.js', 'world.js', 'bot.js']);
  const cfg = Object.assign({}, FK.DIFFICULTY[job.diff], job.over || {});
  const w = new FK.World({ seed: job.seed, config: cfg });
  const AR = ARENAS[job.arena || 'land'];
  w.setArena(AR.a[0], AR.a[1], AR.a[2], AR.a[3], AR.avoid);
  const pl = player(FK, w, job.model, job.seed);
  const dt = 1 / 60, maxT = job.maxMin * 60, c = w.cfg;
  let t = 0, playT = 0, edgeT = 0, lastGust = -99, lastBounce = -99, gustWin = 0;
  let pinT = 0, maxPin = 0, pinRef = null, drought = 0, maxDrought = 0, lastPick = 0;
  let orbitId = -1, orbitT = 0, maxOrbit = 0, stillT = 0, maxStill = 0, stillRef = null;
  const levels = [];           // {lv, planet, lap, t, first, bonks}
  let L = null;
  const tags = { gust: 0, bounce: 0, edge: 0, hop: 0 };
  const deathLv = [];
  const gems = new Map();      // id → {born, bornBank, minBank}
  const gemAge = [], gemAgeByPlanet = [[], [], [], []], catchBank = [], spawnBank = [];
  let gemNearBankCatch = 0, gemCatches = 0, uncaughtOld = 0;
  const startL = () => { L = { lv: w.level, planet: w.biome, lap: w.lap, t: null, first: null, bonks: 0 }; levels.push(L); };
  startL();
  while (w.state !== 'dead' && t < maxT && !(job.stopAfter !== undefined && w.levelsCleared >= job.stopAfter)) {
    pl.step(dt); w.update(dt); t += dt;
    const s = w.hero;
    if (w.state === 'playing') {
      playT += dt;
      if (w.inEdgeZone(s.x, s.y)) edgeT += dt;
      if (w.time - lastGust < 2.5) gustWin += dt;
      drought = w.levelTime - lastPick; if (drought > maxDrought) maxDrought = drought;
      // orbit probe: the same idle gem stays within 90 px of Fen without being caught
      let nb = null, nd = 1e9;
      for (const n of w.notes) { if (n.state === 'loose') continue; const d = Math.hypot(n.x - s.x, n.y - s.y); if (d < nd) { nd = d; nb = n; } }
      if (nb && nd < 90) { if (nb.id === orbitId) { orbitT += dt; if (orbitT > maxOrbit) maxOrbit = orbitT; } else { orbitId = nb.id; orbitT = 0; } }
      else { orbitId = -1; orbitT = 0; }
      // still probe: Fen stays inside a 60 px circle (any reason)
      if (!stillRef) stillRef = { x: s.x, y: s.y };
      if (Math.hypot(s.x - stillRef.x, s.y - stillRef.y) < 60) { stillT += dt; if (stillT > maxStill) maxStill = stillT; } else { stillRef = { x: s.x, y: s.y }; stillT = 0; }
      // pinned on a bank with the wind blowing into it
      const wi = wallDist(w, s.x, s.y), into = [-w.wind.x, w.wind.x, -w.wind.y, w.wind.y][wi.side];
      if (wi.dist < 4 && into > 5) {
        if (!pinRef) pinRef = { x: s.x, y: s.y };
        if (Math.hypot(s.x - pinRef.x, s.y - pinRef.y) < 40) { pinT += dt; if (pinT > maxPin) maxPin = pinT; } else { pinRef = { x: s.x, y: s.y }; pinT = 0; }
      } else { pinRef = null; pinT = 0; }
      for (const n of w.notes) {
        if (n.state === 'loose') continue;
        let g = gems.get(n.id);
        if (!g) { g = { born: w.levelTime, bornBank: gemBankDist(w, n), minBank: 1e9, planet: w.biome }; gems.set(n.id, g); spawnBank.push(g.bornBank); }
        const b = gemBankDist(w, n); if (b < g.minBank) g.minBank = b;
      }
    }
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'go': lastPick = 0; orbitId = -1; stillRef = null; break;
        case 'biome': if (L && L.lv !== w.level) startL(); break;
        case 'gust': lastGust = w.time; break;
        case 'bounce': lastBounce = w.time; break;
        case 'note':
          if (!e.regrab) {
            if (L.first === null) L.first = w.levelTime;
            lastPick = w.levelTime;
            // which gem? the nearest tracked one that vanished
            for (const [id, g] of gems) if (!w.notes.some(n => n.id === id)) {
              const age = w.levelTime - g.born; gemAge.push(age); gemAgeByPlanet[g.planet].push(age);
              const b = Math.min(e.x - w.arena.x0, w.arena.x1 - e.x, e.y - w.arena.y0, w.arena.y1 - e.y);
              catchBank.push(b); gemCatches++; if (b < c.spawnEdge + 15) gemNearBankCatch++;
              gems.delete(id);
            }
          } else lastPick = w.levelTime;
          break;
        case 'cleared':
          L.t = w.levelTime;
          for (const [, g] of gems) if (w.levelTime - g.born > 20) uncaughtOld++;
          gems.clear();
          break;
        case 'bonk':
          L.bonks++;
          if (w.time - lastGust < 2.5) tags.gust++;
          if (w.time - lastBounce < 0.7) tags.bounce++;
          if (wallDist(w, s.x, s.y).dist < c.edgeSafe + 40) tags.edge++;
          if (e.hearts <= 0) deathLv.push(w.level);
          break;
      }
    }
  }
  return { t: playT, score: w.score, cleared: w.levelsCleared, dead: w.state === 'dead', bonks: w.bonks, flips: w.flips,
    gusts: w.gusts, notes: w.notesTotal, regrabs: w.regrabs, edge: edgeT, gustWin, maxPin, maxDrought, maxOrbit, maxStill,
    levels, tags, deathLv, gemAge, gemAgeByPlanet, catchBank, spawnBank, gemNearBankCatch, gemCatches, uncaughtOld,
    level: w.level };
}

/* ------------------------------ suites ------------------------------ */
const HARD_VARIANTS = {
  current: {},
  W30: { hard: { windPush: 30 } },
  G04: { hard: { bounceGrace: 0.4 } },
  W30_G04: { hard: { windPush: 30, bounceGrace: 0.4 } },
  W30_G04_heal: { hard: { windPush: 30, bounceGrace: 0.4, healOnClear: 1 } },
  bonk16: { hard: { bonkR: 16 } }
};
function jobsFor(suite, N, maxMin) {
  const J = [];
  const add = (model, diff, label, over, n, extra) => {
    for (let k = 0; k < (n || N); k++) J.push(Object.assign({ model, diff, arena: 'land', label: label || 'current', over: over || {}, seed: 4000 + k * 7919, maxMin }, extra || {}));
  };
  if (suite === 'base') {
    for (const m of ['toddler', 'kid', 'finger', 'casual', 'spam', 'bot0.4', 'bot0.7', 'bot1']) add(m, 'easy');
    for (const m of ['toddler', 'kid', 'finger', 'casual', 'spam', 'bot0.4', 'bot0.7', 'bot1']) add(m, 'normal');
    for (const m of ['kid', 'finger', 'casual', 'spam', 'bot0.4', 'bot0.7', 'bot1']) add(m, 'hard');
    const NP = Math.max(6, N >> 2);
    for (const d of ['easy', 'normal', 'hard']) for (const m of ['wallhug', 'edgedart', 'circle', 'hopcircle', 'cornercamp']) add(m, d, 'current', {}, NP);
    add('toddler', 'easy', 'current', {}, N >> 1, { arena: 'port' }); add('kid', 'normal', 'current', {}, N >> 1, { arena: 'ipad' });
  } else if (suite === 'hard') {
    const V = process.env.VARIANTS ? JSON.parse(fs.readFileSync(process.env.VARIANTS, 'utf8')) : HARD_VARIANTS;
    for (const label in V) for (const m of (process.env.MODELS || 'casual,spam,kid,finger,bot0.7,bot1').split(',')) add(m, 'hard', label, (V[label] || {}).hard || {});
  } else if (suite === 'fair') {
    for (const m of ['kid', 'finger', 'casual']) { add(m, 'normal', 'wind'); add(m, 'normal', 'nowind', { windPush: 0 }); }
    for (const m of ['casual', 'kid']) { add(m, 'hard', 'wind'); add(m, 'hard', 'nowind', { windPush: 0 }); }
    add('toddler', 'easy', 'wind'); add('toddler', 'easy', 'nowind', { windPush: 0 });
  }
  return J;
}

/* ------------------------------ report ------------------------------ */
const P = (a, p) => { a = a.filter(v => v !== undefined && v !== null && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const f = (v, d) => (isFinite(v) ? v.toFixed(d === undefined ? 0 : d) : '–');
const d3 = (a, d) => `${f(P(a, 0.1), d)} / ${f(P(a, 0.5), d)} / ${f(P(a, 0.9), d)}`;

function summarize(rs) {
  const mins = rs.reduce((a, r) => a + r.t / 60, 0) || 1e-9, sum = k => rs.reduce((a, r) => a + r[k], 0);
  const lv = rs.flatMap(r => r.levels);
  const lap1 = [0, 1, 2, 3].map(p => lv.filter(l => l.lap === 0 && l.planet === p));
  const lap2 = [0, 1, 2, 3].map(p => lv.filter(l => l.lap === 1 && l.planet === p));
  const tags = { gust: 0, bounce: 0, edge: 0 };
  rs.forEach(r => { for (const k in tags) tags[k] += r.tags[k]; });
  const bonks = sum('bonks'), gw = sum('gustWin'), pt = sum('t');
  return {
    N: rs.length, dead: rs.filter(r => r.dead).length, surv: rs.map(r => r.t / 60), score: rs.map(r => r.score),
    cleared: rs.map(r => r.cleared), lap1N: lap1.map(a => a.filter(l => l.t !== null).length),
    lap1T: lap1.map(a => a.map(l => l.t)), lap2T: lap2.map(a => a.map(l => l.t)),
    first: lv.filter(l => l.lv === 0).map(l => l.first), firstAll: lv.map(l => l.first),
    bpm: bonks / mins, fpm: sum('flips') / mins, bonks, gustBonk: tags.gust, gustExpo: gw / Math.max(1e-9, pt),
    bounceBonk: tags.bounce, edgeBonk: tags.edge, edgeFrac: sum('edge') / Math.max(1e-9, pt),
    maxPin: Math.max(...rs.map(r => r.maxPin)), maxDrought: rs.map(r => r.maxDrought), maxOrbit: Math.max(...rs.map(r => r.maxOrbit)),
    orbit: rs.map(r => r.maxOrbit), maxStill: Math.max(...rs.map(r => r.maxStill)),
    gemAge: rs.flatMap(r => r.gemAge), gemAgeP: [0, 1, 2, 3].map(p => rs.flatMap(r => r.gemAgeByPlanet[p])),
    nearBank: sum('gemNearBankCatch') / Math.max(1, sum('gemCatches')),
    spawnBank: rs.flatMap(r => r.spawnBank), catchBank: rs.flatMap(r => r.catchBank), uncaughtOld: sum('uncaughtOld'),
    deathLv: rs.flatMap(r => r.deathLv), mins
  };
}

function report(suite, N, maxMin, jobs, out, wall) {
  const G = new Map();
  jobs.forEach((j, i) => { const k = [j.label, j.model, j.diff, j.arena].join('|'); if (!G.has(k)) G.set(k, []); G.get(k).push(out[i]); });
  const S = {}; for (const [k, rs] of G) S[k] = summarize(rs);
  let md = `# Deep playtest — suite \`${suite}\`, ${N} rounds per cell (probes fewer), cap ${maxMin} min of play, dt 1/60, landscape 960×540 unless noted\n\n`;
  md += '## Survival, score, pacing\n\n| Variant | Model | Diff | Arena | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Levels p10/p50/p90 | First gem s (level 1) p50/p90 | Clear lap-1 planets (moon/mars/saturn/neptune) | s per planet lap 1 (median) | s per planet lap 2 (median) | Deaths by level |\n|' + '---|'.repeat(13) + '\n';
  for (const [k, s] of Object.entries(S)) {
    const lv = {}; s.deathLv.forEach(l => { lv[l] = (lv[l] || 0) + 1; });
    md += `| ${k.split('|').join(' | ')} | ${s.dead}/${s.N} | ${d3(s.surv, 1)} | ${d3(s.score)} | ${d3(s.cleared)} | ${f(P(s.first, 0.5), 1)} / ${f(P(s.first, 0.9), 1)} | ` +
      `${s.lap1N.map(n => f(100 * n / s.N) + '%').join(' / ')} | ${s.lap1T.map(a => f(P(a, 0.5))).join(' / ')} | ${s.lap2T.map(a => f(P(a, 0.5))).join(' / ')} | ` +
      `${Object.entries(lv).map(([l, n]) => `L${+l + 1}:${n}`).join(' ') || '–'} |\n`;
  }
  md += '\n## Bonks, wind fairness, stuck states, exploits\n\n`after-gust` = bonks ≤ 2.5 s after a gust; `expected` = share of play time that lies in such a window (what pure chance gives). ' +
    '`after-bounce` = ≤ 0.7 s after a cloud-bank bounce. Orbit = longest time the same idle gem stayed within 90 px uncaught. Still = longest time Fen stayed inside a 60 px circle. Pinned = on a bank with the wind into it, < 40 px moved.\n\n';
  md += '| Variant | Model | Diff | Arena | Bonks/min | Hops/min | Bonks | after-gust (expected) | after-bounce | near bank | Time in edge strip | Longest drought s (p50/max) | Orbit s p90/max | Still s max | Pinned s max |\n|' + '---|'.repeat(15) + '\n';
  for (const [k, s] of Object.entries(S)) {
    md += `| ${k.split('|').join(' | ')} | ${f(s.bpm, 2)} | ${f(s.fpm, 1)} | ${s.bonks} | ${s.bonks ? f(100 * s.gustBonk / s.bonks) + '%' : '–'} (${f(100 * s.gustExpo)}%) | ` +
      `${s.bonks ? f(100 * s.bounceBonk / s.bonks) + '%' : '–'} | ${s.bonks ? f(100 * s.edgeBonk / s.bonks) + '%' : '–'} | ${f(100 * s.edgeFrac)}% | ${f(P(s.maxDrought, 0.5), 1)} / ${f(Math.max(...s.maxDrought), 1)} | ` +
      `${f(P(s.orbit, 0.9), 1)} / ${f(s.maxOrbit, 1)} | ${f(s.maxStill, 1)} | ${f(s.maxPin, 2)} |\n`;
  }
  md += '\n## Gem fairness under wind drift\n\nAge = s from spawn to catch. Bank px = gem distance to the nearest cloud bank at spawn / at catch (spawnEdge 40). `old` = gems still uncaught > 20 s when the level was cleared.\n\n';
  md += '| Variant | Model | Diff | Arena | Gem age s p50/p90/max | Age p50 by planet moon/mars/saturn/neptune | Age p90 by planet | Bank px at spawn p10/p50 | Bank px at catch p10/p50 | Caught < 55 px from a bank | old |\n|' + '---|'.repeat(11) + '\n';
  for (const [k, s] of Object.entries(S)) {
    if (!s.gemAge.length) continue;
    md += `| ${k.split('|').join(' | ')} | ${f(P(s.gemAge, 0.5), 1)} / ${f(P(s.gemAge, 0.9), 1)} / ${f(Math.max(...s.gemAge), 1)} | ${s.gemAgeP.map(a => f(P(a, 0.5), 1)).join(' / ')} | ` +
      `${s.gemAgeP.map(a => f(P(a, 0.9), 1)).join(' / ')} | ${f(P(s.spawnBank, 0.1))} / ${f(P(s.spawnBank, 0.5))} | ${f(P(s.catchBank, 0.1))} / ${f(P(s.catchBank, 0.5))} | ${f(100 * s.nearBank)}% | ${s.uncaughtOld} |\n`;
  }
  md += `\n(${jobs.length} games, ${(wall / 1000).toFixed(0)} s wall time)\n`;
  const dir = path.join(__dirname, 'results');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `deep-${suite}.md`), md);
  fs.writeFileSync(path.join(dir, `deep-${suite}.json`), JSON.stringify(Object.fromEntries(Object.entries(S).map(([k, s]) => [k, {
    N: s.N, dead: s.dead, surv50: P(s.surv, 0.5), score50: P(s.score, 0.5), lap1Med: s.lap1T.map(a => P(a, 0.5)), lap1N: s.lap1N,
    first50: P(s.first, 0.5), bpm: s.bpm, gustBonk: s.gustBonk, bonks: s.bonks, gustExpo: s.gustExpo }]))));
  console.log(md);
}

if (process.argv[2] === '--worker') {
  process.on('message', (m) => { if (m === 'exit') process.exit(0); process.send({ i: m.i, r: runGame(m.job) }); });
} else if (require.main === module) {
  const suite = process.argv[2] || 'base', N = +process.argv[3] || 40, maxMin = +process.argv[4] || 8;
  const jobs = jobsFor(suite, N, maxMin), out = new Array(jobs.length), t0 = Date.now();
  let next = 0, done = 0;
  const nW = Math.max(1, Math.min(require('os').cpus().length, 4));
  for (let k = 0; k < nW; k++) {
    const ch = fork(__filename, ['--worker']);
    const feed = () => { if (next < jobs.length) { ch.send({ i: next, job: jobs[next] }); next++; } else ch.send('exit'); };
    ch.on('message', (m) => {
      out[m.i] = m.r;
      if (++done % 100 === 0) process.stderr.write(`${done}/${jobs.length} ${((Date.now() - t0) / 1000).toFixed(0)}s\n`);
      if (done === jobs.length) report(suite, N, maxMin, jobs, out, Date.now() - t0);
      feed();
    });
    feed();
  }
}
module.exports = { runGame };
