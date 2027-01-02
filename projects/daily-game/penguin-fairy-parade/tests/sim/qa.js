#!/usr/bin/env node
// Tuck's Egg Parade — QA high-speed playtest (report-only: never edits game/).
//
//   node tests/sim/qa.js <suite> [N] [maxMin]
//     suites: bots     TE.Bot skill 0.3 / 0.5 / 0.8 / 1 × easy / normal / hard
//             humans   age4 / kid6 / casual / spam / circler / nogold / goldonly × easy / normal / hard (+ iPad / portrait)
//             endless  bot1 / bot0.8 / casual × normal / hard, long games (what happens after chapter 4)
//             variants VARIANTS=file.json: {label: {diff: {...CONFIG overrides}}} re-run of the pacing-critical cells
//   Writes tests/sim/results/qa-<suite>.md + .json.
//
// Player models (only setTarget / setDir / action, like a real finger or keyboard):
//   age4      4-year-old: 0.7–1.2 s reaction, ±45° aim re-rolled every 0.6–1.2 s plus a ±20° finger wobble (wobbly
//             steering), never looks at the parade, finger still for 1.5–3 s every ~5 s, a hop tap about once a minute.
//   kid6      6-year-old (players.js Kid): 350–600 ms, ±25°, notices the parade 35 % of the time, rare hops.
//   casual    casual adult (players.js Casual): 200 ms, ±6°, picks by travel time, short look-ahead, hops 50 % on danger.
//   spam      casual + hop pressed every frame (exploit probe).
//   circler   holds a direction 90° off forever (max-rate circle) — an AFK / "just circle" probe.
//   nogold    casual who never goes for the golden egg (catches it only by accident).
//   goldonly  only chases the golden egg (walks to Lumi's warning spot, then chases it); otherwise the finger rests
//             on a slow loop around the middle.
//   bot<S>    TE.Bot skill S.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { load } = require('../unit/load');
const { makePlayer, ARENAS, Casual } = require('./players');

const TAU = Math.PI * 2;

/* A world view for a player that only "sees" some eggs (everything else is the real world). */
function filteredWorld(w, keep) {
  return new Proxy(w, {
    get(t, p) {
      if (p === 'notes') return t.notes.filter(keep);
      const v = t[p];
      return typeof v === 'function' ? v.bind(t) : v;
    }
  });
}

class Age4 {
  constructor(TE, w, seed) {
    this.w = w; this.r = new TE.RNG(seed * 37 + 11);
    this.inner = makePlayer(TE, w, 'kid', seed, { delay: [0.7, 1.2], aim: 45, every: [0.35, 0.6], holdEvery: 5, hold: [1.5, 3],
      tailAware: 0, flipOnDanger: 0, randomFlipEvery: 60, lockFor: 4 });
    this.ph = this.r.range(0, TAU);
  }
  get mode() { return this.inner.mode; }
  step(dt) {
    this.inner.step(dt);
    // wobbly finger: the target drifts on a slow sine around where the kid meant
    this.ph += dt * 2.1;
    const w = this.w, t = w._target;
    if (t && this.inner.mode === 'chase') {
      const s = w.hero, dx = t.x - s.x, dy = t.y - s.y, d = Math.hypot(dx, dy);
      if (d > 1) {
        const a = Math.atan2(dy, dx) + 0.35 * Math.sin(this.ph) * dt * 4;
        t.x = s.x + Math.cos(a) * d; t.y = s.y + Math.sin(a) * d;
      }
    }
  }
}

class GoldOnly {
  constructor(TE, w, seed) {
    this.w = w;
    this.chaser = new Casual(filteredWorld(w, n => !!n._g && n.state !== 'hide'), new TE.RNG(seed * 41 + 3));
  }
  step(dt) {
    const w = this.w;
    if (w.state === 'dead') return;
    if (w.goldNow() && w.goldNow().state !== 'hide') { this.chaser.step(dt); return; }
    this.chaser.t += dt; this.chaser.q.length = 0;
    if (w.goldWarn) { w.setDir(0, 0); w.setTarget(w.goldWarn.x, w.goldWarn.y); return; }
    const A = w.arena, cx = (A.x0 + A.x1) / 2, cy = (A.y0 + A.y1) / 2, s = w.hero;
    const Rx = 0.25 * (A.x1 - A.x0), Ry = 0.25 * (A.y1 - A.y0);
    const a = Math.atan2((s.y - cy) / Ry, (s.x - cx) / Rx) + 0.7;
    w.setDir(0, 0); w.setTarget(cx + Math.cos(a) * Rx, cy + Math.sin(a) * Ry);
  }
}

function player(TE, w, model, seed) {
  switch (model) {
    case 'age4': return new Age4(TE, w, seed);
    case 'kid6': return makePlayer(TE, w, 'kid', seed);
    case 'circler': return makePlayer(TE, w, 'circle', seed);
    case 'nogold': return new Casual(filteredWorld(w, n => !n._g), new TE.RNG(seed * 31 + 7));
    case 'goldonly': return new GoldOnly(TE, w, seed);
  }
  return makePlayer(TE, w, model, seed);
}

/* ------------------------------ one game ------------------------------ */
function runGame(job) {
  const TE = load(['rng.js', 'world.js', 'bot.js']);
  const cfg = Object.assign({}, TE.DIFFICULTY[job.diff], job.over || {});
  const w = new TE.World({ seed: job.seed, config: cfg });
  const AR = ARENAS[job.arena || 'land'];
  w.setArena(AR.a[0], AR.a[1], AR.a[2], AR.a[3], AR.avoid);
  const pl = player(TE, w, job.model, job.seed);
  const dt = 1 / 60, maxT = job.maxMin * 60, c = w.cfg, A = w.arena;
  let t = 0, playT = 0, bad = 0;
  const chap = [];                       // per level: {lv, lap, ch, t, first, bonks, hatch, turn}
  let L = null, tSongDone = null;
  const golds = [];                      // per golden egg
  let G = null;                          // the live golden egg record
  const lapPlay = [], lapBonks = [];
  const newL = () => { L = { lv: w.level, lap: w.lap, ch: w.biome, t: null, first: null, bonks: 0, hatch: 0, turn: null, play: 0 }; chap.push(L); };
  newL();
  const wallD = (x, y) => [x - A.x0, A.x1 - x, y - A.y0, A.y1 - y];
  while (w.state !== 'dead' && t < maxT && !(job.stopAfter !== undefined && w.levelsCleared >= job.stopAfter)) {
    pl.step(dt); w.update(dt); t += dt;
    const s = w.hero;
    if (!isFinite(s.x) || !isFinite(s.y) || !isFinite(w.score)) bad++;
    if (w.state === 'playing') {
      playT += dt; L.play += dt;
      lapPlay[w.lap] = (lapPlay[w.lap] || 0) + dt;
    }
    const g = w.goldNow();
    if (G && g && g.id === G.id) {
      const d = Math.hypot(g.x - s.x, g.y - s.y); if (d < G.minD) G.minD = d;
      const wd = wallD(g.x, g.y).sort((a, b) => a - b);
      if (g.state === 'flee') {
        G.flee += dt;
        if (wd[1] < 70) { G.cornerRun += dt; if (G.cornerRun > G.maxCorner) G.maxCorner = G.cornerRun; G.corner += dt; } else G.cornerRun = 0;
        const sp = Math.hypot(g.x - G.px, g.y - G.py) / dt;
        if (sp < 4) { G.stallRun += dt; if (G.stallRun > G.maxStall) G.maxStall = G.stallRun; } else G.stallRun = 0;
        if (d < 170) G.nearT += dt;
      }
      if (g.x < A.x0 + c.goldR - 0.5 || g.x > A.x1 - c.goldR + 0.5 || g.y < A.y0 + c.goldR - 0.5 || g.y > A.y1 - c.goldR + 0.5) G.oob++;
      for (const av of w.avoid) if (Math.hypot(g.x - av.x, g.y - av.y) < av.r) G.inAvoid++;
      G.px = g.x; G.py = g.y;
    }
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'biome': if (L.lv !== w.level) newL(); break;
        case 'go': if (L.lv === w.level && tSongDone !== null && chap.length > 1) { chap[chap.length - 2].turn = w.time - tSongDone; tSongDone = null; } break;
        case 'note':
          if (!e.regrab && L.first === null) L.first = w.levelTime;
          if (e.gold && G && !e.regrab && G.caught === false) { G.caught = true; G.tCatch = w.time - G.t0; }
          break;
        case 'goldspawn': {
          const gg = w.goldNow();
          const wd = wallD(e.x, e.y);
          let inAv = false; for (const av of w.avoid) if (Math.hypot(e.x - av.x, e.y - av.y) < av.r) inAv = true;
          G = { id: gg ? gg.id : e.id, t0: w.time, lv: w.level, lap: w.lap, d0: Math.hypot(e.x - s.x, e.y - s.y), edge0: Math.min(...wd), spawnAvoid: inAv,
            caught: false, tCatch: null, minD: 1e9, corner: 0, cornerRun: 0, maxCorner: 0, stallRun: 0, maxStall: 0, oob: 0, inAvoid: 0, flee: 0, nearT: 0,
            px: e.x, py: e.y, cancelled: false };
          golds.push(G);
          break;
        }
        case 'bonk': L.bonks++; lapBonks[w.lap] = (lapBonks[w.lap] || 0) + 1; break;
        case 'songdone': tSongDone = w.time; if (G && !G.caught && w.goldNow()) G.cancelled = true; break;
        case 'hatch': L.hatch = e.eggs.length; break;
        case 'cleared': L.t = w.levelTime; break;
      }
    }
    if (G && !w.goldNow() && !G.done) G.done = true;
  }
  for (const q of golds) { delete q.px; delete q.py; delete q.cornerRun; delete q.stallRun; delete q.done; }
  return { t: playT, score: w.score, cleared: w.levelsCleared, dead: w.state === 'dead', level: w.level, lap: w.lap,
    bonks: w.bonks, flips: w.flips, notes: w.notesTotal, regrabs: w.regrabs, golds: w.golds, goldMissed: w.goldMissed,
    chap, gold: golds, lapPlay, lapBonks, bad };
}

/* ------------------------------ suites ------------------------------ */
function jobsFor(suite, N, maxMin, variants) {
  const J = [];
  const add = (model, diff, arena, extra, label, over, n) => {
    for (let k = 0; k < (n || N); k++) J.push(Object.assign({ model, diff, arena, label: label || 'current', over: over || {}, seed: 4000 + k * 7919, maxMin }, extra || {}));
  };
  if (suite === 'bots') {
    for (const diff of ['easy', 'normal', 'hard']) for (const sk of [0.3, 0.5, 0.8, 1]) add('bot' + sk, diff, 'land');
  } else if (suite === 'humans') {
    for (const diff of ['easy', 'normal', 'hard'])
      for (const m of ['age4', 'kid6', 'casual', 'spam', 'circler', 'nogold', 'goldonly']) add(m, diff, 'land');
    for (const arena of ['ipad', 'port']) { add('age4', 'easy', arena); add('kid6', 'normal', arena); add('goldonly', 'normal', arena); }
  } else if (suite === 'endless') {
    for (const diff of ['normal', 'hard']) for (const m of ['bot1', 'bot0.8', 'casual']) add(m, diff, 'land');
  } else if (suite === 'variants') {
    for (const label in variants) for (const diff in variants[label]) {
      const over = variants[label][diff];
      const models = process.env.MODELS ? process.env.MODELS.split(',') :
        (diff === 'easy' ? ['age4', 'kid6', 'casual', 'goldonly'] : diff === 'normal' ? ['age4', 'kid6', 'casual', 'goldonly', 'bot0.5'] : ['kid6', 'casual', 'bot1']);
      for (const m of models) add(m, diff, 'land', { stopAfter: +process.env.STOP || undefined }, label, over);
    }
  }
  return J;
}

/* ------------------------------ report ------------------------------ */
const P = (a, p) => { a = a.filter(v => v !== undefined && v !== null && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const f = (v, d) => (isFinite(v) ? v.toFixed(d === undefined ? 0 : d) : '–');
const d3 = (a, d) => `${f(P(a, 0.1), d)} / ${f(P(a, 0.5), d)} / ${f(P(a, 0.9), d)}`;

function summarize(rs) {
  const mins = rs.reduce((a, r) => a + r.t / 60, 0), sum = k => rs.reduce((a, r) => a + r[k], 0);
  const ch = rs.flatMap(r => r.chap), gs = rs.flatMap(r => r.gold.filter(g => !g.cancelled));
  const lap0 = [0, 1, 2, 3].map(b => ch.filter(x => x.lap === 0 && x.ch === b));
  const lap0Clear = [0, 1, 2, 3].map(b => rs.filter(r => r.chap.some(x => x.lap === 0 && x.ch === b && x.t !== null)).length);
  const maxLap = Math.max(...rs.map(r => r.lap));
  const laps = [];
  for (let lp = 0; lp <= Math.min(maxLap, 5); lp++) {
    const cl = ch.filter(x => x.lap === lp);
    const reached = rs.filter(r => r.lap >= lp).length;
    const pt = rs.reduce((a, r) => a + (r.lapPlay[lp] || 0), 0), bk = rs.reduce((a, r) => a + (r.lapBonks[lp] || 0), 0);
    laps.push({ lp, reached, done: rs.filter(r => r.chap.filter(x => x.lap === lp && x.t !== null).length === 4).length,
      t: cl.filter(x => x.t !== null).map(x => x.t), bpm: pt > 0 ? bk / (pt / 60) : NaN,
      deaths: rs.filter(r => r.dead && r.lap === lp).length });
  }
  const caught = gs.filter(g => g.caught);
  return {
    N: rs.length, dead: rs.filter(r => r.dead).length, mins,
    surv: rs.map(r => r.t / 60), score: rs.map(r => r.score), spm: rs.map(r => r.score / Math.max(1e-9, r.t / 60)), cleared: rs.map(r => r.cleared),
    first1: lap0[0].map(x => x.first), firstAll: ch.map(x => x.first),
    lap0t: lap0.map(a => a.filter(x => x.t !== null).map(x => x.t)), lap0Clear,
    bpm: sum('bonks') / mins, fpm: sum('flips') / mins, bad: sum('bad'),
    gSpawn: gs.length, gCaught: caught.length, gpm: caught.length / mins, tCatch: caught.map(g => g.tCatch),
    gMaxCorner: Math.max(0, ...gs.map(g => g.maxCorner)), gCornerFrac: gs.reduce((a, g) => a + g.corner, 0) / Math.max(1e-9, gs.reduce((a, g) => a + g.flee, 0)),
    gCorner2: gs.filter(g => g.maxCorner > 2).length, gMaxStall: Math.max(0, ...gs.map(g => g.maxStall)),
    gOob: gs.reduce((a, g) => a + g.oob, 0), gAvoid: gs.reduce((a, g) => a + g.inAvoid + (g.spawnAvoid ? 1 : 0), 0),
    gD0: gs.map(g => g.d0), gEdge0min: Math.min(1e9, ...gs.map(g => g.edge0)), gNear: gs.map(g => g.nearT),
    gChased: gs.filter(g => g.minD < 60).length,
    turn: ch.map(x => x.turn).filter(v => v !== null), hatch: ch.filter(x => x.t !== null).map(x => x.hatch),
    laps
  };
}

function report(suite, N, maxMin, jobs, out, wall) {
  const groups = new Map();
  jobs.forEach((j, i) => { const k = [j.label, j.model, j.diff, j.arena].join('|'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(out[i]); });
  const S = {};
  for (const [k, rs] of groups) S[k] = summarize(rs);
  const lab = k => { const [l, m, d, a] = k.split('|'); return (l !== 'current' || suite === 'variants' ? l + ' | ' : '') + `${m} | ${d} | ${a}`; };
  const hasLab = suite === 'variants';
  let md = `# QA playtest — suite \`${suite}\`, ${N} rounds per cell, ${maxMin} min cap, dt 1/60\n\n`;
  md += `${jobs.length} games, ${f(Object.values(S).reduce((a, s) => a + s.mins, 0))} simulated play minutes, ${(wall / 1000).toFixed(0)} s wall.\n\n`;
  const H = (hasLab ? '| Variant ' : '') + '| Model | Diff | Arena ';
  const sep = n => '|' + '---|'.repeat(n + (hasLab ? 4 : 3)) + '\n';
  md += '## Survival, score, pacing\n\n' + H + '| N | Died | Survival min p10/p50/p90 | Score p10/p50/p90 | Score/min (med) | Chapters cleared (med) | Clear ch 1/2/3/4 (book 1) | s per chapter, book 1 (med) ring/brook/hollow/glade | Ch-1 s p10/p50/p90 | 1st egg ch 1 s (med / p90) | Bonks/min | Hops/min |\n' + sep(12);
  for (const [k, s] of Object.entries(S)) {
    md += `| ${lab(k)} | ${s.N} | ${s.dead} | ${d3(s.surv, 1)} | ${d3(s.score)} | ${f(P(s.spm, 0.5))} | ${f(P(s.cleared, 0.5))} | ` +
      s.lap0Clear.map(n => f(100 * n / s.N) + '%').join(' / ') + ' | ' + s.lap0t.map(a => f(P(a, 0.5))).join(' / ') + ` | ${d3(s.lap0t[0])} | ` +
      `${f(P(s.first1, 0.5), 1)} / ${f(P(s.first1, 0.9), 1)} | ${f(s.bpm, 2)} | ${f(s.fpm, 1)} |\n`;
  }
  md += '\n## Golden egg\n\nCaught % = caught / spawned (eggs cancelled by a chapter end are left out). Chase s = spawn → catch. "Corner" = within 70 px of two bushes while rolling. "Near s" = time per egg with Tuck within 170 px (the fear radius).\n\n' +
    H + '| Spawned | Caught % | Caught/min | Chase s p10/p50/p90 | Chased to < 60 px | Spawn dist px p10/p50 | Min spawn-to-bush px | Near s (med) | Corner share | Longest corner stay s | Eggs > 2 s in a corner | Longest stall s | Outside / in avoid |\n' + sep(13);
  for (const [k, s] of Object.entries(S)) {
    md += `| ${lab(k)} | ${s.gSpawn} | ${f(100 * s.gCaught / Math.max(1, s.gSpawn))}% | ${f(s.gpm, 2)} | ${d3(s.tCatch, 1)} | ${f(100 * s.gChased / Math.max(1, s.gSpawn))}% | ` +
      `${f(P(s.gD0, 0.1))} / ${f(P(s.gD0, 0.5))} | ${f(s.gEdge0min)} | ${f(P(s.gNear, 0.5), 1)} | ${f(100 * s.gCornerFrac, 1)}% | ${f(s.gMaxCorner, 1)} | ${s.gCorner2} | ${f(s.gMaxStall, 2)} | ${s.gOob} / ${s.gAvoid} |\n`;
  }
  md += '\n## Chapter end (hatch + page turn) and endless books\n\nPage turn = songdone → next `go` (clearTime + readyTime). Book n = lap n−1 (book 2 starts after chapter 4).\n\n' +
    H + '| Page turn s (min / max) | Chicks per hatch p10/p50/p90 | ' + [1, 2, 3, 4, 5].map(b => `Book ${b}: reached / finished / died / s per ch (med) / bonks/min`).join(' | ') + ' |\n' + sep(7);
  for (const [k, s] of Object.entries(S)) {
    md += `| ${lab(k)} | ${f(Math.min(...s.turn), 2)} / ${f(Math.max(...s.turn), 2)} | ${d3(s.hatch)} | ` +
      [0, 1, 2, 3, 4].map(lp => { const L = s.laps[lp]; return L ? `${L.reached} / ${L.done} / ${L.deaths} / ${f(P(L.t, 0.5))} / ${f(L.bpm, 2)}` : '–'; }).join(' | ') + ' |\n';
  }
  const bad = Object.values(S).reduce((a, s) => a + s.bad, 0);
  md += `\nNon-finite states: ${bad}.\n`;
  const dir = path.join(__dirname, 'results');
  fs.mkdirSync(dir, { recursive: true });
  const name = `qa-${suite}${process.env.TAG ? '-' + process.env.TAG : ''}`;
  fs.writeFileSync(path.join(dir, name + '.md'), md);
  const js = {};
  for (const [k, s] of Object.entries(S)) js[k] = { N: s.N, dead: s.dead, survMed: P(s.surv, 0.5), scoreMed: P(s.score, 0.5), spm: P(s.spm, 0.5),
    lap0Clear: s.lap0Clear, lap0Med: s.lap0t.map(a => P(a, 0.5)), ch1: [P(s.lap0t[0], 0.1), P(s.lap0t[0], 0.5), P(s.lap0t[0], 0.9)], first1: P(s.first1, 0.5),
    bpm: s.bpm, fpm: s.fpm, gSpawn: s.gSpawn, gCaught: s.gCaught, tCatchMed: P(s.tCatch, 0.5), gMaxCorner: s.gMaxCorner, gMaxStall: s.gMaxStall,
    laps: s.laps.map(L => ({ lp: L.lp, reached: L.reached, done: L.done, deaths: L.deaths, tMed: P(L.t, 0.5), bpm: L.bpm })) };
  fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(js, null, 1));
  console.log(md);
}

if (require.main === module && process.argv[2] === '--worker') {
  process.on('message', (m) => { if (m === 'exit') process.exit(0); process.send({ i: m.i, r: runGame(m.job) }); });
} else if (require.main === module) {
  const suite = process.argv[2] || 'humans', N = +process.argv[3] || 40, maxMin = +process.argv[4] || 8;
  const variants = process.env.VARIANTS ? JSON.parse(fs.readFileSync(process.env.VARIANTS, 'utf8')) : {};
  const jobs = jobsFor(suite, N, maxMin, variants), out = new Array(jobs.length), t0 = Date.now();
  if (!jobs.length) { console.error('no jobs'); process.exit(1); }
  let next = 0, done = 0;
  const nW = Math.max(1, Math.min(require('os').cpus().length, 4));
  for (let k = 0; k < nW; k++) {
    const ch = fork(__filename, ['--worker']);
    const feed = () => { if (next < jobs.length) { ch.send({ i: next, job: jobs[next] }); next++; } else ch.send('exit'); };
    ch.on('message', (m) => {
      out[m.i] = m.r;
      if (++done % 100 === 0) process.stderr.write(`${done}/${jobs.length}\n`);
      if (done === jobs.length) report(suite, N, maxMin, jobs, out, Date.now() - t0);
      feed();
    });
    feed();
  }
}
module.exports = { runGame, player };
