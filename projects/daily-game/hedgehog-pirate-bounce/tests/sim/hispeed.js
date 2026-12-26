#!/usr/bin/env node
// Pip's Windy Treasure — high-speed playtest with per-biome instrumentation (report-only; never edits game/).
//   node tests/sim/hispeed.js [--n 60] [--cap 600] [--patch baseline|NAME[+NAME]] [--set 'DIFF.easy.windK=0.6,ZONE_WIND.2.max=0.7']
//                             [--models a,b] [--diffs easy,normal,hard] [--out file.json] [--quiet]
// Loads game/js in a node vm (tests/unit/load.js), optionally overrides CONFIG / ZONE_WIND / LAYOUTS at runtime in
// that vm copy, and plays bot skills 0.3/0.35/0.5/0.7/0.9 and human-like models (kid4, kid5, adult, spam, idle) ×
// difficulties × n seeds for up to `cap` simulated seconds each. Prints markdown tables; --out writes the summary.
'use strict';
const fs = require('fs');
const { load } = require('../unit/load');
const { adult: adultModel } = require('./players');

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; }
const N = +arg('n', 60), CAP = +arg('cap', 600), QUIET = process.argv.includes('--quiet');

// ---------------------------------------------------------------- runtime patches (vm copy only)
const PATCHES = {
  baseline: () => {},
  // ---- wind tuning probes (see docs/MECHANICS.md §1) ----
  NOWIND: (C, W) => { for (const z of W.ZONE_WIND) z.max = 1e-9; },             // reference: the same game with no wind
  WIND150: (C, W) => { for (const z of W.ZONE_WIND) z.max *= 1.5; },             // stress: 1.5× every biome's wind
  WIND200: (C, W) => { for (const z of W.ZONE_WIND) z.max *= 2; },
  EASYK06: (C) => { C.DIFF.easy.windK = 0.6; },                                   // DESIGN's first-guess Easy factor
  CLIFF07: (C, W) => { W.ZONE_WIND[2].max = 0.7; },
  FAST: (C, W) => { for (const z of W.ZONE_WIND) z.every = [z.every[0] * 0.6, z.every[1] * 0.6]; },   // changes more often
};
function setPath(obj, path, val) {
  const ks = path.split('.'); let o = obj;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  o[ks[ks.length - 1]] = val;
}
function freshPWT(patch, sets) {
  const PWT = load(), W = PWT.World, C = W.CONFIG;
  patch.split('+').forEach(k => { if (!PATCHES[k]) throw new Error('no patch ' + k); PATCHES[k](C, W, PWT); });
  // generic overrides: CONFIG keys, or ZONE_WIND.i.key / LAYOUTS.i.r (string) at the top level
  for (const kv of (sets || '').split(',').filter(Boolean)) {
    const [k, v] = kv.split('='), val = isNaN(+v) ? v : +v;
    if (k.startsWith('ZONE_WIND.') || k.startsWith('LAYOUTS.')) setPath(W, k, val); else setPath(C, k, val);
  }
  return PWT;
}

// ---------------------------------------------------------------- player models (public input API only)
function eyes() {
  const buf = [];
  return {
    push(t, w) { const b = w.ball; buf.push({ t, x: b ? b.x : null, y: b ? b.y : null, vx: b ? b.vx : 0, vy: b ? b.vy : 0 }); if (buf.length > 300) buf.shift(); },
    at(t) { for (let i = buf.length - 1; i >= 0; i--) if (buf[i].t <= t) return buf[i]; return buf[0]; }
  };
}
/**
 * A young child: sees the ball `delay` s late (uniform in [d0, d1] per look), puts the finger where the ball IS
 * (no prediction), overshoots big jumps, hand noise, refreshes the finger every `refresh` s, small extra jitter, and
 * "looks away" (finger stops) on average every `lapseEvery` s for `lapse` s. Taps serve after `serveT` s
 * (pNoServe: never — the auto-serve does it), taps release after `relT` (pNoRel: waits for the auto-release),
 * chases a falling item while the ball goes up (pChase).
 */
function child(PWT, o) {
  return (w, seed) => {
    const R = new PWT.RNG(seed * 31 + o.salt), E = eyes();
    let t = 0, next = 0, finger = 8, lapseUntil = -1, serveAt = -1, plan = null;
    return dt => {
      t += dt; E.push(t, w);
      const stuck = w.ball && w.ball.stuck;
      if (w.phase === 'serve' || stuck) {
        if (serveAt < 0) serveAt = R.chance(stuck ? o.pNoRel : o.pNoServe) ? 1e9 : t + (stuck ? R.range(o.relT[0], o.relT[1]) : R.range(o.serveT[0], o.serveT[1]));
        if (t >= serveAt) { w.serve(); serveAt = -1; }
      } else serveAt = -1;
      if (t < lapseUntil) return;
      if (R.chance(dt / o.lapseEvery)) { lapseUntil = t + R.range(o.lapse[0], o.lapse[1]); return; }
      if (t < next) return;
      next = t + R.range(o.refresh[0], o.refresh[1]);
      const seen = E.at(t - R.range(o.delay[0], o.delay[1]));
      let goal = seen.x === null ? 8 : seen.x;
      const it = w.gems[0] || w.powerups[0];
      if (seen.vy > 0 && it && !it.pulled) {
        if (Math.abs(plan) !== it.id) plan = R.chance(o.pChase) ? it.id : -it.id;
        if (plan === it.id) goal = it.x;
      }
      const jump = goal - finger;
      finger = goal + o.over * jump * (Math.abs(jump) > 0.6 ? 1 : 0) + o.noise * R.gauss() + (R.chance(0.3) ? o.jit * R.gauss() : 0);
      w.setPaddleTarget(finger);
    };
  };
}
// kid5: reaction 0.35–0.45 s; kid4: 0.42–0.5 s with sloppier hands, more look-aways, slower/missing serves
const KID5 = { salt: 5, delay: [0.35, 0.45], over: 0.3, noise: 0.45, jit: 0.4, refresh: [0.12, 0.3], lapseEvery: 15, lapse: [1, 3],
  serveT: [0.8, 3.0], pNoServe: 0.25, relT: [0.4, 1.2], pNoRel: 0.3, pChase: 0.4 };
const KID4 = { salt: 4, delay: [0.42, 0.5], over: 0.45, noise: 0.6, jit: 0.5, refresh: [0.18, 0.4], lapseEvery: 12, lapse: [1.5, 4],
  serveT: [1.2, 3.5], pNoServe: 0.4, relT: [0.6, 1.6], pNoRel: 0.6, pChase: 0.25 };
// stress row: a very slow / distracted 3–4-year-old (0.7–0.8 s late)
const KID3 = Object.assign({}, KID4, { salt: 3, delay: [0.7, 0.8], noise: 0.7, lapseEvery: 10 });

function botPlayer(PWT, skill) {
  return (w, seed) => { const bot = new PWT.Bot(w, { skill, seed: seed * 7 + 1 }); return dt => bot.step(dt); };
}
/** exploit: serve() every frame and the finger jitters ±1.5 u around where the ball is right now (perfect eyes) */
function spamTrack(PWT) {
  return (w, seed) => {
    const R = new PWT.RNG(seed * 13 + 9);
    return dt => { const b = w.ball; w.setPaddleTarget((b ? b.x : 8) + R.range(-1.5, 1.5)); w.serve(); };
  };
}
/** exploit: serve() every frame, finger mashes anywhere in the middle (±4 u around x 8), no tracking at all */
function spamWild(PWT) {
  return (w, seed) => { const R = new PWT.RNG(seed * 19 + 2); return dt => { w.setPaddleTarget(8 + R.range(-4, 4)); w.serve(); }; };
}
/** exploit: a perfect-eye tracker that never lets go of a held ball (always waits for the auto-release) */
function holdAbuse(PWT) {
  return (w, seed) => { const a = adultModel(PWT)(w, seed); return dt => { if (w.ball && w.ball.stuck) return; a(dt); }; };
}
function idle() { return () => () => {}; }
/** exploit: finger parked at x0 forever, taps serve/release at once */
function parked(x0) { return w => dt => { w.setPaddleTarget(x0); if (w.phase === 'serve' || (w.ball && w.ball.stuck)) w.serve(); }; }
/** exploit: wiggle around the middle (±A u at f Hz), never taps */
function wiggler(A, f) { return w => { let t = 0; return dt => { t += dt; w.setPaddleTarget(8 + A * Math.sin(2 * Math.PI * f * t)); }; }; }
/** exploit: kid4 hands but taps serve()/release on EVERY frame (rapid serve/release mashing) */
function kidSpam(PWT) { return (w, seed) => { const k = child(PWT, KID4)(w, seed); return dt => { k(dt); w.serve(); }; }; }

function models(PWT) {
  const m = {};
  for (const s of [0.3, 0.35, 0.5, 0.7, 0.9]) m['bot' + s] = botPlayer(PWT, s);
  m.kid5 = child(PWT, KID5);
  m.kid4 = child(PWT, KID4);
  m.kid3slow = child(PWT, KID3);
  m.adult = adultModel(PWT);
  m.spamTrack = spamTrack(PWT);
  m.spamWild = spamWild(PWT);
  m.holdAbuse = holdAbuse(PWT);
  m.idle = idle();
  m.park8 = parked(8);
  m.park5 = parked(5);
  m.wiggle = wiggler(2.5, 0.7);
  m.kidSpam = kidSpam(PWT);
  return m;
}

// ---------------------------------------------------------------- one game, per-biome records
const finite = v => typeof v === 'number' && Number.isFinite(v);
function playOne(PWT, M, model, diff, seed, cap) {
  const w = new PWT.World({ seed, difficulty: diff });
  const step = M[model](w, seed), dt = 1 / 60;
  const newRec = () => ({ zone: w.zone, round: w.loop, level: w.level, cleared: false, time: null, playT: 0, lost: 0, net: 0,
    hits: 0, cycles: [], noBlockMax: 0, firstHit: null, windMax: 0, changes: 0, windT: 0 });
  let rec = newRec(); const recs = [rec];
  let t = 0, firstPt = null, firstBlock = null, noBlock = 0, longestNoBlock = 0, nan = 0;
  let lastLaunch = null, ceilRun = 0, maxCeilRun = 0, slowT = 0, maxSlowT = 0, above = 0, maxAbove = 0, stuckT = 0, maxStuckT = 0;
  let holdT = 0, wallRun = 0, maxWallRun = 0, pinT = 0, maxPinT = 0;
  while (w.phase !== 'over' && t < cap) {
    step(dt); w.update(dt); t += dt;
    const b = w.ball;
    if (!finite(w.paddle.x) || !finite(w.score) || (b && !(finite(b.x) && finite(b.y) && finite(b.vx) && finite(b.vy)))) nan++;
    if (w.phase === 'play') {
      rec.playT += dt;
      const ax = Math.abs(w.wind.ax); if (ax > rec.windMax) rec.windMax = ax; if (ax > 1e-6) rec.windT += dt;
      if (b && b.stuck) { holdT += dt; stuckT += dt; if (stuckT > maxStuckT) maxStuckT = stuckT; }
      else {
        stuckT = 0; noBlock += dt;
        if (noBlock > longestNoBlock) longestNoBlock = noBlock;
        if (noBlock > rec.noBlockMax) rec.noBlockMax = noBlock;
        // "resting": a free ball moving slower than 1 u/s for a long time (a ball sitting on a block top)
        if (b && Math.hypot(b.vx, b.vy) < 1) { slowT += dt; if (slowT > maxSlowT) maxSlowT = slowT; } else slowT = 0;
        // "trapped above": the ball's bottom above every live block for a long time (ceiling ↔ block-top rattle)
        let top = -1; for (const k of w.bricks) if (k.alive && k.y + k.h / 2 > top) top = k.y + k.h / 2;
        if (b && top > 0 && b.y - b.r > top) { above += dt; if (above > maxAbove) maxAbove = above; } else above = 0;
        // "pinned": a free ball sitting within 0.02 u of a side wall (the wind pressing it there)
        if (b && (b.x <= b.r + 0.02 || b.x >= w.constructor.CONFIG.FIELD_W - b.r - 0.02)) { pinT += dt; if (pinT > maxPinT) maxPinT = pinT; } else pinT = 0;
      }
    } else { slowT = 0; above = 0; stuckT = 0; pinT = 0; }
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'brick':
          if (firstPt === null) firstPt = t; if (firstBlock === null) firstBlock = t;
          if (rec.firstHit === null) rec.firstHit = w.zoneT;
          rec.hits++; noBlock = 0; wallRun = 0; break;
        case 'gemCatch': if (firstPt === null) firstPt = t; break;
        case 'paddle': case 'stick':
          if (lastLaunch !== null && e.type === 'paddle') rec.cycles.push(t - lastLaunch);
          lastLaunch = e.type === 'paddle' ? t : null; ceilRun = 0; wallRun = 0; break;
        case 'serve': case 'release': lastLaunch = null; break;   // only sail-to-sail cycles count as "flight time"
        case 'net': rec.net++; lastLaunch = null; break;
        case 'ballLost': rec.lost++; noBlock = 0; lastLaunch = null; break;
        case 'wall': if (e.side !== 'top') { wallRun++; if (wallRun > maxWallRun) maxWallRun = wallRun; }
          if (e.side === 'top') { ceilRun++; if (ceilRun > maxCeilRun) maxCeilRun = ceilRun; } break;
        case 'levelClear': rec.cleared = true; rec.time = e.time; noBlock = 0; lastLaunch = null; break;
        case 'levelUp': rec = newRec(); recs.push(rec); break;
        case 'wind': if (!e.start) rec.changes++; break;
      }
    }
  }
  return { model, diff, seed, survived: t, over: w.phase === 'over', capped: w.phase !== 'over', levels: w.level, score: w.score,
    firstPt, firstBlock, longestNoBlock, maxCeilRun, maxWallRun, maxPinT, gemsMissed: w.stats.gemsMissed,
    firstServe: w.stats.serves, maxSlowT, maxAbove, maxStuckT, holdT, nan, recs,
    lost: w.stats.lost, netSaves: w.stats.netSaves, gems: w.stats.gems };
}

// ---------------------------------------------------------------- stats
const q = (a, p) => { a = a.filter(Number.isFinite); if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const f0 = v => Number.isFinite(v) ? v.toFixed(0) : '-';
const f1 = v => Number.isFinite(v) ? v.toFixed(1) : '-';
const f2 = v => Number.isFinite(v) ? v.toFixed(2) : '-';
const pc = v => Number.isFinite(v) ? (100 * v).toFixed(0) + '%' : '-';
const sumOf = (a, f) => a.reduce((s, x) => s + f(x), 0);

function summarize(rs) {
  const all = [].concat(...rs.map(r => r.recs));
  const r1 = all.filter(x => x.round === 0);   // first-round biome visits (the core experience)
  const byZ = [0, 1, 2, 3].map(z => {
    const v = r1.filter(x => x.zone === z), c = v.filter(x => x.cleared);
    const pt = sumOf(v, x => x.playT);
    return { visits: v.length, clearRate: v.length ? c.length / v.length : NaN, t50: q(c.map(x => x.time), 0.5), t10: q(c.map(x => x.time), 0.1), t90: q(c.map(x => x.time), 0.9),
      in45_90: c.length ? c.filter(x => x.time >= 45 && x.time <= 90).length / c.length : NaN,
      lostPerVisit: v.length ? sumOf(v, x => x.lost) / v.length : NaN, lostPerMin: pt ? sumOf(v, x => x.lost) / (pt / 60) : NaN,
      netPerMin: pt ? sumOf(v, x => x.net) / (pt / 60) : NaN, hitsPerMin: pt ? sumOf(v, x => x.hits) / (pt / 60) : NaN,
      cycle50: q([].concat(...v.map(x => x.cycles)), 0.5), noBlock90: q(v.map(x => x.noBlockMax), 0.9), firstHit50: q(v.map(x => x.firstHit), 0.5),
      in45_120: c.length ? c.filter(x => x.time >= 45 && x.time <= 120).length / c.length : NaN,
      windMax: v.length ? Math.max(...v.map(x => x.windMax)) : NaN, changesPerMin: pt ? sumOf(v, x => x.changes) / (pt / 60) : NaN,
      windyFrac: pt ? sumOf(v, x => x.windT) / pt : NaN };
  });
  return {
    n: rs.length, overPct: rs.filter(r => r.over).length / rs.length, cappedPct: rs.filter(r => r.capped).length / rs.length,
    survP10: q(rs.map(r => r.survived), 0.1), survP50: q(rs.map(r => r.survived), 0.5), survP90: q(rs.map(r => r.survived), 0.9),
    lvP10: q(rs.map(r => r.levels), 0.1), lvP50: q(rs.map(r => r.levels), 0.5), lvP90: q(rs.map(r => r.levels), 0.9),
    scoreP10: q(rs.map(r => r.score), 0.1), scoreP50: q(rs.map(r => r.score), 0.5), scoreP90: q(rs.map(r => r.score), 0.9),
    ptsPerMin: sumOf(rs, r => r.score) / (sumOf(rs, r => r.survived) / 60),
    firstPtP50: q(rs.map(r => r.firstPt), 0.5), firstPtP90: q(rs.map(r => r.firstPt), 0.9), noPoint: rs.filter(r => r.firstPt === null).length,
    noBlockP50: q(rs.map(r => r.longestNoBlock), 0.5), noBlockP90: q(rs.map(r => r.longestNoBlock), 0.9), noBlockMax: Math.max(...rs.map(r => r.longestNoBlock)),
    ceilRunMax: Math.max(...rs.map(r => r.maxCeilRun)), wallRunMax: Math.max(...rs.map(r => r.maxWallRun)), pinMax: Math.max(...rs.map(r => r.maxPinT)),
    firstBlockP50: q(rs.map(r => r.firstBlock), 0.5), firstBlockP90: q(rs.map(r => r.firstBlock), 0.9),
    firstBlockIn10: rs.filter(r => r.firstBlock !== null && r.firstBlock <= 10).length / rs.length,
    coinCatch: sumOf(rs, r => r.gems) / Math.max(1, sumOf(rs, r => r.gems + r.gemsMissed)),
    r1All: (() => { const v = [].concat(...rs.map(r => r.recs)).filter(x => x.round === 0); return v.length ? v.filter(x => x.cleared).length / v.length : NaN; })(),
    island1Clear: rs.filter(r => r.recs[0].cleared).length / rs.length, slowMax: Math.max(...rs.map(r => r.maxSlowT)), aboveMax: Math.max(...rs.map(r => r.maxAbove)),
    stuckMax: Math.max(...rs.map(r => r.maxStuckT)), holdFrac: sumOf(rs, r => r.holdT) / sumOf(rs, r => r.survived), nan: sumOf(rs, r => r.nan),
    lostPerMin: sumOf(rs, r => r.lost) / (sumOf(rs, r => r.survived) / 60),
    allIn45_90: (() => { const c = r1.filter(x => x.cleared); return c.length ? c.filter(x => x.time >= 45 && x.time <= 90).length / c.length : NaN; })(),
    allIn45_120: (() => { const c = r1.filter(x => x.cleared); return c.length ? c.filter(x => x.time >= 45 && x.time <= 120).length / c.length : NaN; })(),
    byZ
  };
}

// ---------------------------------------------------------------- main
const patch = arg('patch', 'baseline'), sets = arg('set', '');
const PWT = freshPWT(patch, sets);
const M = models(PWT);
const MODELS = (arg('models', '') || Object.keys(M).join(',')).split(',');
const DIFFS = arg('diffs', 'easy,normal,hard').split(',');
const label = patch + (sets ? '[' + sets + ']' : '');
const log = (...a) => { if (!QUIET) console.log(...a); };
const t0 = Date.now(), results = [];
for (const model of MODELS) for (const diff of DIFFS) {
  const rs = []; for (let s = 1; s <= N; s++) rs.push(playOne(PWT, M, model, diff, s * 1009 + 7, CAP));
  results.push({ model, diff, s: summarize(rs) }); process.stderr.write('.');
}
process.stderr.write(`\n[${label}] ${results.length * N} games, ${((Date.now() - t0) / 1000).toFixed(1)} s wall\n`);

const table = (title, cols) => {
  log('\n### ' + title + ` (${label}, n=${N}, cap ${CAP} s)\n`);
  log('| model | diff | ' + cols.map(c => c[0]).join(' | ') + ' |');
  log('|---|---|' + cols.map(() => '---:').join('|') + '|');
  for (const r of results) log(`| ${r.model} | ${r.diff} | ` + cols.map(c => c[1](r.s)).join(' | ') + ' |');
};
const Z = ['beach', 'jungle', 'cliffs', 'frost'];
table('Survival and score', [
  ['game over', s => pc(s.overPct)], ['surv p10/p50/p90 s', s => `${f0(s.survP10)}/${f0(s.survP50)}/${f0(s.survP90)}`],
  ['biomes cleared p10/p50/p90', s => `${s.lvP10}/${s.lvP50}/${s.lvP90}`],
  ['score p10/p50/p90', s => `${f0(s.scoreP10)}/${f0(s.scoreP50)}/${f0(s.scoreP90)}`], ['pts/min', s => f0(s.ptsPerMin)],
  ['1st crate p50/p90 s · ≤10 s', s => f1(s.firstBlockP50) + '/' + f1(s.firstBlockP90) + ' · ' + pc(s.firstBlockIn10)],
  ['island 1 cleared', s => pc(s.island1Clear)], ['coins caught', s => pc(s.coinCatch)],
  ['1st point p50/p90 s', s => f1(s.firstPtP50) + '/' + f1(s.firstPtP90) + (s.noPoint ? ` (${s.noPoint} none)` : '')],
  ['hearts lost/min', s => f2(s.lostPerMin)]]);
table('Round-1 biome clear rate (cleared / entered)', Z.map((z, i) => [z, s => pc(s.byZ[i].clearRate) + ` (${s.byZ[i].visits})`]));
table('Round-1 biome clear time p50 [p10–p90] s', Z.map((z, i) => [z, s => `${f0(s.byZ[i].t50)} [${f0(s.byZ[i].t10)}–${f0(s.byZ[i].t90)}]`]).concat([['in 45–120 s', s => pc(s.allIn45_120)]]));
table('Round-1 hearts lost per biome visit / per min', Z.map((z, i) => [z, s => `${f2(s.byZ[i].lostPerVisit)} / ${f2(s.byZ[i].lostPerMin)}`]));
table('Round-1 feel: sail-to-sail cycle p50 s · block hits/min · net saves/min', Z.map((z, i) => [z, s => `${f2(s.byZ[i].cycle50)} · ${f0(s.byZ[i].hitsPerMin)} · ${f1(s.byZ[i].netPerMin)}`]));
table('Round-1 wind: max |ax| u/s² · changes/min · time windy', Z.map((z, i) => [z, s => `${f2(s.byZ[i].windMax)} · ${f1(s.byZ[i].changesPerMin)} · ${pc(s.byZ[i].windyFrac)}`]));
table('Stalls and exploits', [
  ['no-block p50/p90/max s', s => `${f1(s.noBlockP50)}/${f1(s.noBlockP90)}/${f1(s.noBlockMax)}`],
  ['ceiling hits in a row max', s => String(s.ceilRunMax)], ['side-wall hits in a row max', s => String(s.wallRunMax)],
  ['pinned to wall max s', s => f2(s.pinMax)], ['slow ball (<1 u/s) max s', s => f2(s.slowMax)],
  ['above all blocks max s', s => f1(s.aboveMax)], ['held max s', s => f2(s.stuckMax)], ['time held', s => pc(s.holdFrac)],
  ['alive at cap', s => pc(s.cappedPct)], ['NaN', s => String(s.nan)]]);

const out = arg('out', '');
if (out) fs.writeFileSync(out, JSON.stringify({ patch: label, N, CAP, results }));
