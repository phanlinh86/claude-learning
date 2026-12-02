#!/usr/bin/env node
// Kiko's Volcano Lagoon — high-speed fairness playtest (QA, report-only: game/js is never modified).
//
//   node tests/sim/fairness.js <suite> [N] [maxMin]
//     suites: humans | bots | exploits | arenas | endless | spawn (static spawn-rule probe, no play)
//   VARIANTS=file.json  → {label: {diff: {CONFIG overrides}}}; 'current' is always run too.
//
// Every game is instrumented per step:
//   • boops classified (first matching class wins):
//       chain   the same star was booped < 2 s ago (it settled right in front of Kiko again)
//       flip    the star was Kiko's colour < 1 s ago (a colour change turned it "wrong" under her nose)
//       spawn   the star popped in < 1 s ago
//       wind    Windy Cove only: without the last 0.5 s of wind drift Kiko would have missed it
//       chose   the player model was deliberately steering at that star (kid confusion / plow probe)
//       plain   ordinary steering mistake
//   • colour changes / min, s between changes; pickups gap (s between matching pickups) p50/p90/max
//   • longest stretch with NO pickable matching star on the water; matching-star waiting age (max)
//   • spawns: distance to Kiko (min / p1), wrong-colour spawns within 120 px ahead (±50°)
//   • colour change: stars that turned wrong within 80 px ahead of Kiko (±60°) at the moment of the change
//   • stars inside an avoid circle / outside the arena (steps)
//   • time to first point, s per level per lap, survival, score, boops & minutes by weather
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { load } = require('../unit/load');
const { makePlayer, ARENAS, Kid, Casual } = require('./players');

const TAU = Math.PI * 2;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

// extra arenas (render.js layout maths, touch dive-button avoid circle r = 0.75·B + 20, B = max(84, 70/S))
const AR = Object.assign({}, ARENAS, {
  port1100: { name: 'portrait 560×1100 (iPhone, touch)', a: [28, 92, 532, 1076], avoid: [{ x: 494, y: 1034, r: 98 }] },
  se: { name: 'iPhone SE landscape 960×540 (touch, HUD 80)', a: [28, 92, 932, 516], avoid: [{ x: 895, y: 475, r: 96 }] },
  small: { name: 'synthetic small 300×220 + avoid', a: [0, 0, 300, 220], avoid: [{ x: 260, y: 180, r: 70 }] },
  tiny: { name: 'synthetic tiny 160×120 + avoid', a: [0, 0, 160, 120], avoid: [{ x: 130, y: 95, r: 50 }] }
});


/* Emulates the proposed world.js fix for the "orbit trap" (finger held on a star that lies inside Kiko's
 * turning circle → she circles it forever): while the pointer target is inside the turning circle on its side,
 * swim straight (exactly what VL.Bot already does). Applied from the harness before each update. */
function orbitFix(w, st) {
  const s = w.hero, T = w._target;
  if (st.set && w._dir !== st.h) st.set = false;              // the player took over with setDir
  if (!T || (w._dir !== null && !st.set)) return;
  const R = Math.max(1, s.speed) / w.cfg.turnRate, hx = Math.cos(s.heading), hy = Math.sin(s.heading);
  const dx = T.x - s.x, dy = T.y - s.y, side = hx * dy - hy * dx >= 0 ? 1 : -1;
  const cx = s.x - hy * R * side, cy = s.y + hx * R * side;   // centre of the turning circle toward the target
  const inside = (T.x - cx) * (T.x - cx) + (T.y - cy) * (T.y - cy) < R * R;
  if (inside) { st.h = s.heading; w._dir = s.heading; st.set = true; }
  else if (st.set) { w._dir = null; st.set = false; }
}

function player(VL, w, model, seed) {
  const rng = new VL.RNG(seed * 31 + 7);
  switch (model) {
    // 3–5-year-old (Easy): slow, imprecise, never looks at the parade, often confused about colours
    case 'toddler': return new Kid(w, rng, { delay: [0.6, 1.0], aim: 40, every: [0.3, 0.5], holdEvery: 5, hold: [1.5, 3],
      tailAware: 0, flipOnDanger: 0, randomFlipEvery: 10, confused: 0.3 });
    case 'plow': return new Casual(w, rng, { avoidWrong: false });                       // ignores other colours
    case 'divethru': return new Casual(w, rng, { avoidWrong: false, diveWrong: true });  // ignores + dives under them
    case 'flipcircle': return { step() { const s = w.hero; w.setDir(Math.cos(s.heading + 1.4), Math.sin(s.heading + 1.4)); w.action(); } };
    case 'idle': return { step() { w.setDir(0, 0); w.setTarget(null); } };
  }
  return makePlayer(VL, w, model, seed);
}

function runGame(job) {
  const VL = load(['rng.js', 'world.js', 'bot.js']);
  const cfg = Object.assign({}, VL.DIFFICULTY[job.diff], job.over || {});
  const w = new VL.World({ seed: job.seed, config: cfg });
  const A0 = AR[job.arena || 'land'];
  w.setArena(A0.a[0], A0.a[1], A0.a[2], A0.a[3], A0.avoid);
  const pl = player(VL, w, job.model, job.seed);
  const c = w.cfg, dt = 1 / 60, maxT = job.maxMin * 60, br = c.heroR + c.boopPad;
  const R = {
    t: 0, dead: false, score: 0, cleared: 0, level: 0, bonks: 0, wrongs: 0, flips: 0, notes: 0,
    cls: { chain: 0, flip: 0, spawn: 0, wind: 0, chose: 0, plain: 0 }, byB: [0, 0, 0, 0], minB: [0, 0, 0, 0], bonkB: [0, 0, 0, 0],
    cc: 0, ccGaps: [], pickGaps: [], noMatchMax: 0, matchAgeMax: 0, spawnD: [], spawnAheadWrong: 0, spawns: 0,
    flipAhead: 0, ccEvents: 0, inAvoid: 0, outside: 0, firstPt: null, lapT: [], deathLv: null, settleCorner: 0
  };
  let t = 0, lastCC = -9, prevColor = -1, lastPick = null, lastCCt = null, noMatch = 0;
  const boopAt = new Map(), matchSince = new Map(), born = new Map();
  const WD = 30; const wdx = new Float64Array(WD), wdy = new Float64Array(WD); let wi = 0, wsx = 0, wsy = 0;
  let prevIds = new Set(); const ofs = {};
  while (w.state !== 'dead' && t < maxT && !(job.stopAfter !== undefined && w.levelsCleared >= job.stopAfter)) {
    pl.step(dt);
    if (c._orbitFix) orbitFix(w, ofs);
    w.update(dt); t += dt;
    const s = w.hero, playing = w.state === 'playing';
    // wind displacement ring (last 0.5 s)
    wsx -= wdx[wi]; wsy -= wdy[wi]; wdx[wi] = w.wind.x * dt; wdy[wi] = w.wind.y * dt; wsx += wdx[wi]; wsy += wdy[wi]; wi = (wi + 1) % WD;
    if (playing) {
      R.t += dt; R.minB[w.biome] += dt;
      let m = 0; const ids = new Set();
      const A = w.arena;
      for (const n of w.notes) {
        ids.add(n.id);
        if (!prevIds.has(n.id) && n.state === 'spawn') {        // a new spawn this step
          born.set(n.id, w.time); R.spawns++;
          const dx = n.x - s.x, dy = n.y - s.y, d = Math.hypot(dx, dy);
          R.spawnD.push(d);
          if (n.kind !== w.color && d < 120 && Math.abs(wrap(Math.atan2(dy, dx) - s.heading)) < 0.87) R.spawnAheadWrong++;
        }
        if (n.state === 'loose' || n._g) continue;
        if (n.x < A.x0 || n.x > A.x1 || n.y < A.y0 || n.y > A.y1) R.outside++;
        for (const a of w.avoid) if (Math.hypot(n.x - a.x, n.y - a.y) < a.r) { R.inAvoid++; break; }
        if (n.kind === w.color) {
          if (n.state !== 'boop') m++;
          if (!matchSince.has(n.id)) matchSince.set(n.id, w.time);
          else R.matchAgeMax = Math.max(R.matchAgeMax, w.time - matchSince.get(n.id));
        } else matchSince.delete(n.id);
      }
      prevIds = ids;
      if (m === 0) { noMatch += dt; R.noMatchMax = Math.max(R.noMatchMax, noMatch); } else noMatch = 0;
    } else { noMatch = 0; matchSince.clear(); }
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'color':
          if (e.prev >= 0) {
            R.cc++; if (lastCCt !== null) R.ccGaps.push(w.time - lastCCt);
            lastCC = w.time; prevColor = e.prev;
            for (const n of w.notes) {
              if (n.kind !== e.prev || n.state === 'loose' || n._g) continue;
              const dx = n.x - s.x, dy = n.y - s.y;
              if (Math.hypot(dx, dy) < 80 && Math.abs(wrap(Math.atan2(dy, dx) - s.heading)) < 1.05) R.flipAhead++;
            }
            R.ccEvents++;
          }
          lastCCt = w.time; matchSince.clear();
          break;
        case 'go': lastCCt = w.time; lastPick = w.time; break;
        case 'note':
          if (!e.regrab) {
            if (R.firstPt === null && w.level === 0) R.firstPt = w.levelTime;
            if (lastPick !== null) R.pickGaps.push(w.time - lastPick);
            lastPick = w.time;
          }
          R.notes++;
          break;
        case 'wrong': {
          R.wrongs++; R.byB[w.biome]++;
          const n = w.notes.find(q => q.id === e.id);
          let k = 'plain';
          const lb = boopAt.get(e.id);
          if (lb !== undefined && w.time - lb < 2) k = 'chain';
          else if (w.time - lastCC < 1 && e.kind === prevColor) k = 'flip';
          else if (born.has(e.id) && w.time - born.get(e.id) < 1) k = 'spawn';
          else if (w.biome === c.windBiome && (wsx || wsy)) {
            const cx = s.x - wsx, cy = s.y - wsy;                // where she'd be without 0.5 s of drift
            if (Math.hypot(e.x - cx, e.y - cy) > br + 1) k = 'wind';
          }
          if (k === 'plain' && ((pl.lockId !== undefined && pl.lockId === e.id) || job.model === 'plow' || job.model === 'divethru')) k = 'chose';
          R.cls[k]++;
          boopAt.set(e.id, w.time);
          void n;
          break;
        }
        case 'bonk': R.bonkB[w.biome]++; if (e.hearts <= 0) R.deathLv = w.level; break;
        case 'cleared': R.lapT[e.level] = w.levelTime; break;   // w.level is absolute (lap·4 + weather)
      }
    }
    // a booped star that settles in a corner
    for (const n of w.notes) if (n.state === 'boop' && n.life <= 1 / 60 && n.life > 0) {
      const A = w.arena, mm = c.noteR + 25;
      if ((n.x < A.x0 + mm || n.x > A.x1 - mm) && (n.y < A.y0 + mm || n.y > A.y1 - mm)) R.settleCorner++;
    }
  }
  if (w.state === 'playing' && lastPick !== null) R.openGap = w.time - lastPick;      // a stall still going at the end
  R.maxGap = Math.max(R.openGap || 0, ...R.pickGaps, 0);
  R.stalls = R.pickGaps.filter(g => g > 15).length + ((R.openGap || 0) > 15 ? 1 : 0);
  R.dead = w.state === 'dead'; R.score = w.score; R.cleared = w.levelsCleared; R.level = w.level;
  R.bonks = w.bonks; R.flips = w.flips;
  // keep the payload small
  R.spawnD.sort((a, b) => a - b); R.spawnDmin = R.spawnD[0]; R.spawnDp1 = R.spawnD[Math.floor(R.spawnD.length * 0.01)]; R.spawnD = undefined;
  R.pickGaps.sort((a, b) => a - b);
  return R;
}

/* ---------- static spawn-rule probe: _findSpot over many random states, no play ---------- */
function spawnProbe() {
  const VL = load(['rng.js', 'world.js']);
  const rows = [];
  for (const arena of ['land', 'port1100', 'se', 'small', 'tiny'])
    for (const diff of ['easy', 'normal', 'hard']) {
      const w = new VL.World({ seed: 7, config: VL.DIFFICULTY[diff] });
      const A0 = AR[arena]; w.setArena(A0.a[0], A0.a[1], A0.a[2], A0.a[3], A0.avoid); w.reset();
      const A = w.arena, rng = new VL.RNG(11), c = w.cfg;
      let inAvoid = 0, nearHero = 0, outside = 0, N = 20000, minD = 1e9;
      for (let k = 0; k < N; k++) {
        w.hero.x = rng.range(A.x0 + c.heroR, A.x1 - c.heroR); w.hero.y = rng.range(A.y0 + c.heroR, A.y1 - c.heroR);
        const p = w._findSpot();
        const d = Math.hypot(p.x - w.hero.x, p.y - w.hero.y); minD = Math.min(minD, d);
        if (d < c.heroR + c.boopPad + 20) nearHero++;
        if (p.x < A.x0 || p.x > A.x1 || p.y < A.y0 || p.y > A.y1) outside++;
        for (const a of w.avoid) if (Math.hypot(p.x - a.x, p.y - a.y) < a.r + c.noteR) { inAvoid++; break; }
      }
      rows.push({ arena, diff, N, inAvoid, nearHero, outside, minD });
    }
  let md = '| Arena | Diff | Spots | Under the dive button (centre < r + noteR) | < boop radius + 20 px from Kiko | Outside arena | Min dist to Kiko |\n|---|---|---|---|---|---|---|\n';
  for (const r of rows) md += `| ${r.arena} | ${r.diff} | ${r.N} | ${r.inAvoid} (${(100 * r.inAvoid / r.N).toFixed(2)} %) | ${r.nearHero} | ${r.outside} | ${r.minD.toFixed(0)} |\n`;
  return md;
}

/* ---------- suites ---------- */
function jobsFor(suite, N, maxMin, variants) {
  const J = [];
  const add = (model, diff, arena, extra) => {
    for (const label in variants) {
      if (label !== 'current' && !(diff in (variants[label] || {}))) continue;
      const over = (variants[label] || {})[diff] || {};
      for (let k = 0; k < N; k++) J.push(Object.assign({ model, diff, arena, label, over, seed: (+process.env.SEED0 || 4000) + k * 7919, maxMin }, extra || {}));
    }
  };
  if (suite === 'humans') {
    add('toddler', 'easy', 'land', { stopAfter: 4 }); add('kid', 'easy', 'land', { stopAfter: 4 });
    add('kid', 'normal', 'land', { stopAfter: 4 }); add('kid-sure', 'normal', 'land', { stopAfter: 4 });
    add('casual', 'normal', 'land', { stopAfter: 4 }); add('casual', 'hard', 'land', { stopAfter: 4 });
    add('kid', 'hard', 'land', { stopAfter: 4 });
    add('toddler', 'easy', 'port1100', { stopAfter: 4 }); add('kid', 'normal', 'port1100', { stopAfter: 4 });
  } else if (suite === 'tune') {        // the cells the recommended changes touch (before/after)
    add('toddler', 'easy', 'land', { stopAfter: 4 }); add('kid', 'easy', 'land', { stopAfter: 4 });
    add('kid', 'normal', 'land', { stopAfter: 4 }); add('casual', 'normal', 'land', { stopAfter: 4 }); add('plow', 'normal', 'land', { stopAfter: 4 });
    add('casual', 'hard', 'land', { stopAfter: 4 }); add('plow', 'hard', 'land', { stopAfter: 4 });
  } else if (suite === 'bots') {
    for (const diff of ['easy', 'normal', 'hard']) for (const sk of [0.3, 0.5, 0.7, 1]) add('bot' + sk, diff, 'land', { stopAfter: 8 });
  } else if (suite === 'exploits') {
    for (const diff of ['easy', 'normal', 'hard']) for (const m of ['casual', 'plow', 'divethru', 'spam', 'flipcircle', 'circle', 'wallhug', 'idle']) add(m, diff, 'land', { stopAfter: 4 });
  } else if (suite === 'arenas') {
    for (const arena of ['port1100', 'se', 'small', 'tiny']) { add('kid', 'normal', arena, { stopAfter: 4 }); add('bot1', 'normal', arena, { stopAfter: 4 }); add('toddler', 'easy', arena, { stopAfter: 4 }); }
  } else if (suite === 'endless') {
    for (const diff of ['easy', 'normal', 'hard']) { add('bot1', diff, 'land'); add('casual', diff, 'land'); }
  }
  return J;
}

const P = (a, p) => { a = a.filter(v => v !== undefined && v !== null && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const f = (v, d) => (isFinite(v) ? v.toFixed(d === undefined ? 0 : d) : '–');

function summarize(rs) {
  const mins = rs.reduce((a, r) => a + r.t / 60, 0) || 1e-9, sum = k => rs.reduce((a, r) => a + r[k], 0);
  const cls = {}; for (const k of ['chain', 'flip', 'spawn', 'wind', 'chose', 'plain']) cls[k] = rs.reduce((a, r) => a + r.cls[k], 0);
  const byB = [0, 1, 2, 3].map(b => rs.reduce((a, r) => a + r.byB[b], 0)), minB = [0, 1, 2, 3].map(b => rs.reduce((a, r) => a + r.minB[b], 0) / 60);
  const bonkB = [0, 1, 2, 3].map(b => rs.reduce((a, r) => a + r.bonkB[b], 0));
  const nL = Math.max(...rs.map(r => r.lapT.length), 0);
  return {
    N: rs.length, dead: rs.filter(r => r.dead).length, surv: rs.map(r => r.t / 60), score: rs.map(r => r.score), level: rs.map(r => r.level),
    firstPt: rs.map(r => r.firstPt), lap: Array.from({ length: Math.max(nL, 4) }, (_, z) => rs.map(r => r.lapT[z])),
    lapN: Array.from({ length: Math.max(nL, 4) }, (_, z) => rs.filter(r => r.lapT[z] !== undefined).length),
    bpm: sum('bonks') / mins, wpm: sum('wrongs') / mins, wPer100: 100 * sum('wrongs') / Math.max(1, sum('notes')), fpm: sum('flips') / mins,
    cls, byB, minB, bonkB, ccpm: sum('cc') / mins, ccGap: rs.flatMap(r => r.ccGaps), pickGap: rs.flatMap(r => r.pickGaps),
    noMatchMax: Math.max(...rs.map(r => r.noMatchMax)), matchAge: rs.map(r => r.matchAgeMax),
    spawnDmin: Math.min(...rs.map(r => r.spawnDmin === undefined ? 1e9 : r.spawnDmin)), spawnAheadWrong: sum('spawnAheadWrong'), spawns: sum('spawns'),
    stalls: sum('stalls'), stallGames: rs.filter(r => r.stalls > 0).length, maxGap: rs.map(r => r.maxGap),
    flipAhead: sum('flipAhead'), ccEvents: sum('ccEvents'), inAvoid: sum('inAvoid'), outside: sum('outside'), settleCorner: sum('settleCorner'),
    deathLv: rs.filter(r => r.deathLv !== null).map(r => r.deathLv), mins
  };
}

function report(suite, N, maxMin, jobs, out, wall, vname) {
  const G = new Map();
  jobs.forEach((j, i) => { const k = [j.label, j.model, j.diff, j.arena].join('|'); if (!G.has(k)) G.set(k, []); G.get(k).push(out[i]); });
  const S = {}; for (const [k, rs] of G) S[k] = summarize(rs);
  let md = `# Fairness playtest — suite \`${suite}\`${vname ? ' (variants ' + vname + ')' : ''}, ${N} rounds per cell, cap ${maxMin} min\n\n`;
  md += '### Pace and survival\n\n| Variant | Model | Diff | Arena | Died | Survival min p50 | First point s p50/p90 | Clear L1/L2/L3/L4 | s per level (median) L1/L2/L3/L4 | L1 s p10/p50/p90 | lap 2 s per level | Bonks/min (sun/rain/wind/snow per min) | Score p10/p50/p90 | Max level | Deaths at level (p50) |\n|' + '---|'.repeat(15) + '\n';
  for (const [k, s] of Object.entries(S)) {
    const bB = s.bonkB.map((b, i) => f(b / Math.max(1e-9, s.minB[i]), 2)).join('/');
    md += `| ${k.split('|').join(' | ')} | ${s.dead}/${s.N} | ${f(P(s.surv, 0.5), 1)} | ${f(P(s.firstPt, 0.5), 1)} / ${f(P(s.firstPt, 0.9), 1)} | ${s.lapN.slice(0, 4).map(n => f(100 * n / s.N) + '%').join(' / ')} | ` +
      `${s.lap.slice(0, 4).map(a => f(P(a, 0.5))).join(' / ')} | ${f(P(s.lap[0], 0.1))} / ${f(P(s.lap[0], 0.5))} / ${f(P(s.lap[0], 0.9))} | ${s.lap.slice(4, 8).map(a => f(P(a, 0.5))).join(' / ') || '–'} | ${f(s.bpm, 2)} (${bB}) | ` +
      `${f(P(s.score, 0.1))} / ${f(P(s.score, 0.5))} / ${f(P(s.score, 0.9))} | ${Math.max(...s.level)} | ${f(P(s.deathLv, 0.5))} |\n`;
  }
  md += '\n### Boops and colour\n\n| Variant | Model | Diff | Arena | Boops/min (per 100 stars) | by weather /min sun/rain/wind/snow | chain / flip / spawn / wind / chose / plain | Colour changes/min, gap s p50/p10 | Pickup gap s p50/p90 · worst gap per game p50/p99/max · games with a >15 s stall | Longest no-match s | Match-star age max p50/p99 | Spawn min dist / wrong spawns ahead | Colour flips ahead of Kiko per change | Stars in avoid / outside (steps) | Boops settling in a corner |\n|' + '---|'.repeat(15) + '\n';
  for (const [k, s] of Object.entries(S)) {
    const bw = s.byB.map((b, i) => f(b / Math.max(1e-9, s.minB[i]), 2)).join('/');
    md += `| ${k.split('|').join(' | ')} | ${f(s.wpm, 2)} (${f(s.wPer100, 1)}) | ${bw} | ${['chain', 'flip', 'spawn', 'wind', 'chose', 'plain'].map(x => s.cls[x]).join(' / ')} | ` +
      `${f(s.ccpm, 2)}, ${f(P(s.ccGap, 0.5), 1)} / ${f(P(s.ccGap, 0.1), 1)} | ${f(P(s.pickGap, 0.5), 1)} / ${f(P(s.pickGap, 0.9), 1)} · ${f(P(s.maxGap, 0.5), 0)} / ${f(P(s.maxGap, 0.99), 0)} / ${f(Math.max(...s.maxGap), 0)} · ${s.stallGames}/${s.N} | ${f(s.noMatchMax, 2)} | ` +
      `${f(P(s.matchAge, 0.5), 0)} / ${f(P(s.matchAge, 0.99), 0)} | ${f(s.spawnDmin)} / ${s.spawnAheadWrong} of ${s.spawns} | ${f(s.flipAhead / Math.max(1, s.ccEvents), 3)} | ${s.inAvoid} / ${s.outside} | ${s.settleCorner} |\n`;
  }
  md += `\n(${jobs.length} games, ${(wall / 1000).toFixed(0)} s wall time)\n`;
  const dir = path.join(__dirname, 'results');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `fairness-${suite}${vname ? '-' + vname : ''}.md`), md);
  console.log(md);
}

if (require.main === module && process.argv[2] === '--worker') {
  process.on('message', (m) => { if (m === 'exit') process.exit(0); process.send({ i: m.i, r: runGame(m.job) }); });
} else if (require.main === module) {
  const suite = process.argv[2] || 'humans', N = +process.argv[3] || 40, maxMin = +process.argv[4] || 8;
  if (suite === 'spawn') {
    const md = '# Spawn-rule probe (_findSpot, 20 000 random Kiko positions per row, empty field)\n\n' + spawnProbe();
    fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, 'results', 'fairness-spawn.md'), md); console.log(md); return;
  }
  const vfile = process.env.VARIANTS;
  const variants = Object.assign({ current: {} }, vfile ? JSON.parse(fs.readFileSync(vfile, 'utf8')) : {});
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
module.exports = { runGame, orbitFix };
