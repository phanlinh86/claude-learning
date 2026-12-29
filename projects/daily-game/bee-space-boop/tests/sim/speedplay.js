#!/usr/bin/env node
// Hum's Cupcake Moons — high-speed PLAYTESTER sweep (REPORT-ONLY: never edits game/js; written by the playtester).
// Loads rng/world/bot into a node vm (tests/sim/harness.js `load`) and plays thousands of rounds at 1/60 s frames.
//
//   node tests/sim/speedplay.js              → everything (≈ 6–8 min on 2 cores… it is single-threaded; ≈ 5 min)
//   node tests/sim/speedplay.js --quick      → ¼ seeds
//   node tests/sim/speedplay.js --only=grid,humans,exploits,first30,determinism
//
// Sections
//   grid        bot skill 0/0.25/0.5/0.75/1 × easy/normal/hard: score, survival, death causes, s/floor, star coins/floor
//   humans      kid4 (slow, waits for Hum, sometimes taps nappers, late taps on sinking toys), casual adult, spam players
//   exploits    hole spam, keys 1–9 mash, rising-toy tapper, smart spam, flight tapper vs waiter
//   first30     what the first 30 s look like for a 4-year-old on Easy
//   determinism same seed twice, uneven frame times, NaN / stuck checks
//   (the old fork's gravity sections 'floors'/'proposals' were removed; growth timing lives in tests/sim/moons.js)
'use strict';
const H = require('./harness');
const { pct, mean, f0, f1 } = H;

const QUICK = process.argv.includes('--quick');
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = s => !ONLY.length || ONLY.includes(s);
const K = QUICK ? 0.25 : 1;
const n = x => Math.max(12, Math.round(x * K));
const DIFFS = ['easy', 'normal', 'hard'];

// ------------------------------------------------------------------ players
const live = c => c && (c.state === 'rise' || c.state === 'up');
let HumanClass = null;
function Human(w, r, p) { if (!HumanClass) HumanClass = H.MODELS.kid4(w, r).constructor; return new HumanClass(w, r, p); }

/** wraps a Human: late taps on a toy that has just started to duck (a kid noticing too late) → 'empty' taps */
class LateTapper {
  constructor(w, r, p, lateP) {
    this.w = w; this.r = r; this.inner = Human(w, r, p); this.lateP = lateP; this.t = 0; this.q = []; this.seenSink = {};
    this.seen = this.inner.seen;
  }
  step(dt) {
    this.t += dt; this.inner.step(dt); this.seen = this.inner.seen; const w = this.w; if (w.phase !== 'play') return;
    for (let i = 0; i < w.holes.length; i++) {
      const c = w.holes[i].critter;
      if (c && c.state === 'sink' && c.type !== 'sleepy' && !this.seenSink[c.id] && c.h0 > 0.9) {   // an un-booped coin toy ducking
        this.seenSink[c.id] = true;
        if (this.r.chance(this.lateP)) this.q.push({ at: this.t + this.r.range(0.05, 0.45), i });
      }
    }
    for (let k = this.q.length - 1; k >= 0; k--) if (this.t >= this.q[k].at) { const { i } = this.q[k]; this.q.splice(k, 1); w.tapHole(i); }
  }
}
/** taps every toy box in turn as fast as a finger can (hz) — never looks */
class HoleSpam { constructor(w, r, hz) { this.w = w; this.hz = hz; this.acc = 0; this.i = 0; } step(dt) { const w = this.w; if (w.phase !== 'play') return; this.acc += dt; while (this.acc >= 1 / this.hz) { this.acc -= 1 / this.hz; w.tapHole(this.i++ % w.holes.length); } } }
/** keyboard 1–9 mashing: random key at hz (keys above the hole count answer 'none') */
class KeyMash { constructor(w, r, hz) { this.w = w; this.r = r; this.hz = hz; this.acc = 0; } step(dt) { const w = this.w; if (w.phase !== 'play') return; this.acc += dt; while (this.acc >= 1 / this.hz) { this.acc -= 1 / this.hz; w.tapHole(this.r.int(0, 8)); } } }
/** taps a toy the INSTANT it starts rising (h < 0.25 → 'empty'), then keeps tapping it every 1/hz until it answers */
class RiseTapper {
  constructor(w, r, hz) { this.w = w; this.hz = hz; this.acc = 0; this.done = {}; }
  step(dt) {
    const w = this.w; if (w.phase !== 'play') return; this.acc += dt; if (this.acc < 1 / this.hz) return; this.acc = 0;
    for (let i = 0; i < w.holes.length; i++) { const c = w.holes[i].critter; if (live(c) && !this.done[c.id]) { const r = w.tapHole(i); if (r === 'match' || r === 'wrong') this.done[c.id] = 1; } }
  }
}
/** perfect reader: taps every coin toy the frame it becomes tappable (h ≥ 0.25), never a napper, never empty */
class Perfect { constructor(w) { this.w = w; } step() { const w = this.w; if (w.phase !== 'play') return; for (let i = 0; i < w.holes.length; i++) { const c = w.holes[i].critter; if (live(c) && c.h >= w.constructor.CONFIG.HIT_MIN_H && c.type !== 'sleepy') w.tapHole(i); } } }
/** smart spam: Perfect + mashes empty boxes at 10 Hz hoping to pre-catch pops */
class SmartSpam { constructor(w, r) { this.w = w; this.r = r; this.p = new Perfect(w); this.acc = 0; } step(dt) { this.p.step(dt); const w = this.w; if (w.phase !== 'play') return; this.acc += dt; while (this.acc >= 0.1) { this.acc -= 0.1; const f = []; for (let i = 0; i < w.holes.length; i++) if (!w.holes[i].critter) f.push(i); if (f.length) w.tapHole(this.r.pick(f)); } } }
class Idle { step() {} }

const KID4 = H.KID4;                                                       // harness 4-year-old (waits for Hum on 60 % of toys)
const KID4W = Object.assign({}, KID4, { waitPip: 1 });                     // always waits for Hum to land (the brief's "4-year-old")
const ADULT = H.PARENT;                                                    // casual adult
const ADULT_W = Object.assign({}, ADULT, { waitPip: 1 });                  // casual adult who always waits for Hum
const ADULT_F = Object.assign({}, ADULT, { waitPip: 0 });                  // casual adult who taps during flights

const MODELS = {
  kid4: (w, r) => new LateTapper(w, r, KID4, 0.35),
  kid4wait: (w, r) => new LateTapper(w, r, KID4W, 0.35),
  kid4noLate: (w, r) => Human(w, r, KID4),
  kid3: (w, r) => new LateTapper(w, r, H.KID3, 0.45),
  kid5: (w, r) => new LateTapper(w, r, H.KID5, 0.25),
  adult: (w, r) => Human(w, r, ADULT),
  adultWait: (w, r) => Human(w, r, ADULT_W),
  adultFly: (w, r) => Human(w, r, ADULT_F),
  holeSpam: (w, r) => new HoleSpam(w, r, 12),
  holeSpam4: (w, r) => new HoleSpam(w, r, 4),
  keyMash: (w, r) => new KeyMash(w, r, 12),
  riseTap: (w, r) => new RiseTapper(w, r, 15),
  perfect: (w) => new Perfect(w),
  smartSpam: (w, r) => new SmartSpam(w, r),
  idle: () => new Idle(),
};

// ------------------------------------------------------------------ one game
function play(Z, o) {
  const w = new Z.World({ seed: o.seed, difficulty: o.diff, level: o.level || 0 });
  const prng = new Z.RNG('speed-' + o.seed + '-' + (o.level || 0));
  const pl = o.model === 'bot' ? new Z.Bot(w, { skill: o.skill, seed: o.seed * 7 + 1 }) : MODELS[o.model](w, prng);
  const taps = { match: 0, wrong: 0, empty: 0, busy: 0, none: 0 };
  const orig = w.tapHole.bind(w);
  let airMatch = 0;
  w.tapHole = function (i) { const air = !!w._fl && (w.pip.state === 'hop' || w.pip.state === 'return'); const r = orig(i); taps[r] = (taps[r] || 0) + 1; if (r === 'match' && air) airMatch++; return r; };
  const dt = o.dt || 1 / 60, cap = o.cap || 600;
  // per absolute level stats
  const fl = [];
  const F = () => (fl[w.level - (o.level || 0)] = fl[w.level - (o.level || 0)] || { zone: w.zone, t: 0, air: 0, wait: 0, gold: 0, coin: 0, nap: 0, lost: 0, boops: 0, tricks: 0, firstBoop: -1, cleared: false, time: -1 });
  let t = 0, firstBoop = -1, cause = null, lastLoss = null, nan = false, stuck = null, naps = 0, tricks = 0;
  let lastPopT = 0, lastProgress = 0, maxPopGap = 0, hopT = 0, hash = 0, prevFl = null, chainT = 0, maxChain = 0;
  const first30 = { boops: 0, lost: 0, pops: 0, sleep: 0, wrong: 0, naps: 0, firstSleepT: -1, gold: 0 };
  const mix = s => { for (let k = 0; k < s.length; k++) hash = Math.imul(hash ^ s.charCodeAt(k), 16777619) >>> 0; };
  F();
  while (w.phase !== 'over' && t < cap) {
    pl.step(dt);
    // waiting cost: a planned tap held back only because Hum is mid-ollie
    const f = F(); f.t += dt;
    if (w._fl) f.air += dt;
    if (pl.seen && w.pip.state === 'hop' && w.phase === 'play') {
      for (const id in pl.seen) { const m = pl.seen[id]; if (m.plan === 'tap' && m.waits && t >= m.at) { f.wait += dt; break; } }
    }
    w.update(dt); t += dt;
    for (const e of w.drainEvents()) {
      if (o.hash) mix(JSON.stringify(e));
      const g = F();
      switch (e.type) {
        case 'pop':
          if (!w.clearing) maxPopGap = Math.max(maxPopGap, t - lastPopT); lastPopT = t;
          if (e.critterType === 'gold') g.gold++; if (e.critterType !== 'sleepy') g.coin++;
          if (t <= 30) { first30.pops++; if (e.critterType === 'sleepy') { first30.sleep++; if (first30.firstSleepT < 0) first30.firstSleepT = t; } if (e.critterType === 'gold') first30.gold++; }
          break;
        case 'boop': g.boops++; if (g.firstBoop < 0) g.firstBoop = g.t; if (firstBoop < 0) firstBoop = t; lastProgress = t; if (t <= 30) first30.boops++; break;
        case 'buzz': g.tricks += e.n; tricks += e.n; break;        // (field kept as 'tricks' = Big Buzz catches)
        case 'wrong': lastLoss = 'napper'; if (t <= 30) first30.wrong++; break;
        case 'miss': lastLoss = lastLoss || 'missedCoin'; break;
        case 'leafLost': g.lost++; cause = lastLoss || 'missedCoin'; lastLoss = null; if (t <= 30) first30.lost++; break;
        case 'nap': g.nap++; naps++; if (t <= 30) first30.naps++; break;
        case 'levelClear': g.cleared = true; g.time = w.stats.levelTimes[w.stats.levelTimes.length - 1]; break;
        case 'levelUp': lastPopT = t; break;
      }
    }
    const z = w.pip;
    if (!isFinite(z.x) || !isFinite(z.y) || !isFinite(w.score)) nan = true;
    // one flight object longer than 1.5 s = stuck (the longest legal flight is ≈1.0 s: a size-5 return); chains of re-aims are measured apart
    if (w._fl && w._fl === prevFl) hopT += dt; else hopT = 0;
    chainT = w._fl ? chainT + dt : 0; maxChain = Math.max(maxChain, chainT); prevFl = w._fl;
    if (hopT > 1.5 && !stuck) stuck = o.model + ' one flight > 1.5 s';
    if (w.phase === 'play' && !w.clearing && t - lastPopT > 6 && !stuck) stuck = 'no pop for 6 s';
    for (const h of w.holes) if (h.critter && h.critter.t > (h.critter.upFor || 0) + 3 && !stuck) stuck = 'toy stuck in ' + h.critter.state;
    if (o.stopAfter !== undefined && w.level - (o.level || 0) >= o.stopAfter) break;
  }
  return { t, over: w.phase === 'over', cause: w.phase === 'over' ? cause : null, score: w.score, floors: w.level - (o.level || 0), fl, firstBoop, taps, airMatch, naps, tricks, nan, stuck, maxPopGap, first30, hash, boops: w.boops, maxChain };
}

// ------------------------------------------------------------------ aggregation
function many(Z, model, diff, N, extra) {
  const rs = [];
  for (let s = 1; s <= N; s++) rs.push(play(Z, Object.assign({ model, diff, seed: s }, extra || {})));
  return rs;
}
function summary(rs) {
  const S = k => rs.reduce((a, r) => a + r[k], 0);
  const fls = rs.flatMap(r => r.fl.filter(f => f.cleared));
  const byZone = [0, 1, 2, 3].map(z => fls.filter(f => f.zone === z));
  const tap = k => rs.reduce((a, r) => a + (r.taps[k] || 0), 0);
  const tm = S('t') / 60;
  return {
    N: rs.length,
    alive: rs.filter(r => !r.over).length / rs.length,
    surv: [.1, .5, .9].map(q => pct(rs.map(r => r.t), q)),
    score: [.1, .5, .9].map(q => pct(rs.map(r => r.score), q)),
    floors: [.1, .5, .9].map(q => pct(rs.map(r => r.floors), q)),
    firstBoop: [pct(rs.map(r => r.firstBoop).filter(x => x >= 0), .5), pct(rs.map(r => r.firstBoop).filter(x => x >= 0), .9)],
    floorT: byZone.map(a => pct(a.map(f => f.time), .5)),
    floorTAll: [.1, .5, .9].map(q => pct(fls.map(f => f.time), q)),
    goldPerFloor: byZone.map(a => mean(a.map(f => f.gold))),
    goldZero: byZone.map(a => a.filter(f => !f.gold).length / Math.max(1, a.length)),
    causes: { napper: rs.filter(r => r.cause === 'napper').length, missedCoin: rs.filter(r => r.cause === 'missedCoin').length },
    wrongShare: tap('wrong') / Math.max(1, tap('wrong') + tap('match')),
    taps: ['match', 'wrong', 'empty', 'busy', 'none'].map(tap),
    airShare: S('airMatch') / Math.max(1, tap('match')),
    naps: S('naps') / tm, ppm: S('score') / tm,
    tricks: S('tricks'), boops: S('boops'),
    nan: rs.some(r => r.nan), stuck: rs.filter(r => r.stuck).map(r => r.stuck), maxPopGap: Math.max(...rs.map(r => r.maxPopGap))
  };
}
const pc = x => isFinite(x) ? (100 * x).toFixed(0) + '%' : '–';
const out = [];
const log = s => { out.push(s); console.log(s); };
const T0 = Date.now();

// ------------------------------------------------------------------ 1. bot grid
if (want('grid')) {
  const Z = H.load();
  log(`\n## 1. Bot grid — full games from moon 1, 600 s cap, N = ${n(300)} seeds per cell\n`);
  log('| diff | skill | alive @600 s | survival p10/p50/p90 s | score p10/p50/p90 | floors p10/p50/p90 | 1st coin p50 s | s per floor p10/p50/p90 | F1/F2/F3/F4 s p50 | deaths napper/missed | stars per floor F1/F2/F3/F4 | floors with 0 stars |');
  log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const d of DIFFS) for (const sk of [0, 0.25, 0.5, 0.75, 1]) {
    const s = summary(many(Z, 'bot', d, n(300), { skill: sk, cap: 600 }));
    const zeroAll = mean(s.goldZero);
    log(`| ${d} | ${sk} | ${pc(s.alive)} | ${s.surv.map(f0).join('/')} | ${s.score.map(f0).join('/')} | ${s.floors.join('/')} | ${f1(s.firstBoop[0])} | ${s.floorTAll.map(f0).join('/')} | ${s.floorT.map(f0).join('/')} | ${s.causes.napper}/${s.causes.missedCoin} | ${s.goldPerFloor.map(f1).join('/')} | ${pc(zeroAll)} |`);
  }
}

// ------------------------------------------------------------------ 2. humans
if (want('humans')) {
  const Z = H.load();
  log(`\n## 2. Human-like players — full games, 600 s cap, N = ${n(300)}\n`);
  log('| player | diff | alive @600 | survival p10/p50/p90 | score p10/p50/p90 | floors p50 | 1st coin p50/p90 s | s/floor p10/p50/p90 | deaths napper/missed | wrong share | empty taps | naps/min | stars/floor | 0-star floors |');
  log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of ['kid3', 'kid4', 'kid4wait', 'kid4noLate', 'kid5', 'adult']) for (const d of DIFFS) {
    if ((m.startsWith('kid3') || m.startsWith('kid4')) && d === 'hard') continue;
    const s = summary(many(Z, m, d, n(300), { cap: 600 }));
    log(`| ${m} | ${d} | ${pc(s.alive)} | ${s.surv.map(f0).join('/')} | ${s.score.map(f0).join('/')} | ${s.floors[1]} | ${s.firstBoop.map(f1).join('/')} | ${s.floorTAll.map(f0).join('/')} | ${s.causes.napper}/${s.causes.missedCoin} | ${pc(s.wrongShare)} | ${s.taps[2]} | ${f1(s.naps)} | ${f1(mean(s.goldPerFloor))} | ${pc(mean(s.goldZero))} |`);
  }
}

// ------------------------------------------------------------------ 3. exploits
if (want('exploits')) {
  const Z = H.load();
  log(`\n## 3. Exploit / spam players — 600 s cap, N = ${n(120)}\n`);
  log('| player | diff | alive @600 | survival p50 | score p50 | floors p50 | pts/min | taps match/wrong/empty/busy/none | naps/min | deaths napper/missed |');
  log('|---|---|---|---|---|---|---|---|---|---|');
  for (const d of DIFFS) for (const m of ['adult', 'perfect', 'holeSpam', 'holeSpam4', 'keyMash', 'riseTap', 'smartSpam', 'adultFly', 'adultWait', 'idle']) {
    const s = summary(many(Z, m, d, n(120), { cap: 600 }));
    log(`| ${m} | ${d} | ${pc(s.alive)} | ${f0(s.surv[1])} | ${f0(s.score[1])} | ${s.floors[1]} | ${f0(s.ppm)} | ${s.taps.join('/')} | ${f1(s.naps)} | ${s.causes.napper}/${s.causes.missedCoin} |`);
  }
}

// ------------------------------------------------------------------ 5. the first 30 s for a 4-year-old
if (want('first30')) {
  const Z = H.load();
  const N = n(1000);
  log(`\n## 5. The first 30 s (Easy, moon 1), N = ${N}\n`);
  log('| player | coins caught p10/p50/p90 | 1st coin p50/p90 s | pops | napper pops | 1st napper pop p50 s | nappers tapped | hearts lost | naps (mash guard) | star coin seen |');
  log('|---|---|---|---|---|---|---|---|---|---|');
  for (const m of ['kid3', 'kid4', 'kid4wait', 'kid5', 'adult']) {
    const rs = many(Z, m, 'easy', N, { cap: 30 });
    const a = rs.map(r => r.first30);
    log(`| ${m} | ${[.1, .5, .9].map(q => pct(a.map(x => x.boops), q)).join('/')} | ${f1(pct(rs.map(r => r.firstBoop).filter(x => x >= 0), .5))}/${f1(pct(rs.map(r => r.firstBoop).filter(x => x >= 0), .9))} | ${f1(mean(a.map(x => x.pops)))} | ${f1(mean(a.map(x => x.sleep)))} | ${f1(pct(a.map(x => x.firstSleepT).filter(x => x >= 0), .5))} | ${f1(mean(a.map(x => x.wrong)))} | ${f1(mean(a.map(x => x.lost)))} | ${f1(mean(a.map(x => x.naps)))} | ${pc(a.filter(x => x.gold).length / N)} |`);
  }
}

// ------------------------------------------------------------------ 6. determinism / NaN / stuck
if (want('determinism')) {
  const Z = H.load();
  log('\n## 6. Determinism, NaN and stuck states\n');
  let same = 0, diffSeed = 0; const N = n(100);
  for (let s = 1; s <= N; s++) {
    const a = play(Z, { model: 'bot', skill: 0.5, diff: 'normal', seed: s, cap: 300, hash: true });
    const b = play(H.load(), { model: 'bot', skill: 0.5, diff: 'normal', seed: s, cap: 300, hash: true });
    const c = play(Z, { model: 'bot', skill: 0.5, diff: 'normal', seed: s + 100000, cap: 300, hash: true });
    if (a.hash === b.hash && a.score === b.score) same++;
    if (a.hash !== c.hash) diffSeed++;
  }
  // world-only replay with uneven frames: idle player, fixed sub-steps must make dt irrelevant
  let dtSame = 0;
  for (let s = 1; s <= 30; s++) {
    const a = play(Z, { model: 'idle', diff: 'hard', seed: s, cap: 120, hash: true, dt: 1 / 60 });
    const b = play(Z, { model: 'idle', diff: 'hard', seed: s, cap: 120, hash: true, dt: 1 / 30 });
    if (a.hash === b.hash) dtSame++;
  }
  log(`- Same seed + same player, two fresh sandboxes: identical event log in ${same}/${N} replays; a different seed diverges in ${diffSeed}/${N}.`);
  log(`- Idle world at 60 fps vs 30 fps frames (Hard, 120 s): identical event log in ${dtSame}/30 (fixed 1/120 s sub-steps).`);
  // long soak for NaN / stuck across every model
  const all = []; const M = ['bot', 'kid4', 'adult', 'holeSpam', 'keyMash', 'riseTap', 'smartSpam', 'idle'];
  for (const m of M) for (const d of DIFFS) all.push(...many(Z, m, d, n(20), { skill: 1, cap: 1800, level: 0 }));
  const st = all.filter(r => r.stuck).map(r => r.stuck);
  log(`- Soak: ${all.length} games × up to 1800 s (${M.join(', ')} × 3 diffs): NaN ${all.some(r => r.nan) ? 'YES' : 'none'}; stuck ${st.length ? st.join('; ') : 'none'}; longest gap between pops ${f1(Math.max(...all.map(r => r.maxPopGap)))} s; longest unbroken airborne chain (re-aims mid-air) ${f1(Math.max(...all.map(r => r.maxChain)))} s.`);
}

log(`\n_${((Date.now() - T0) / 1000).toFixed(0)} s CPU${QUICK ? ' (--quick)' : ''}_`);
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
require('fs').writeFileSync(require('path').join(__dirname, 'out', 'speedplay' + (ONLY.length ? '-' + ONLY.join('-') : '') + '.md'), out.join('\n'));
