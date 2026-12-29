#!/usr/bin/env node
// Hum's Cupcake Moons — high-speed playtest of the GROWTH twist (REPORT-ONLY: never edits game/js; playtester's file).
// Loads rng/world/bot into a node vm via tests/sim/harness.js `load(patch)` (deep-merges a CONFIG patch at runtime) and
// plays thousands of full games (600 s cap, 1/60 s frames). Rule patches that have no CONFIG key yet are simulated by
// overriding World.prototype methods inside the sandbox (see RULES below) — the shipped game/js is untouched.
//
//   node tests/sim/growplay.js                       → section 'main' with the shipped CONFIG
//   node tests/sim/growplay.js --only=main,locked,ablate,variants   (--quick = ¼ seeds)
//   node tests/sim/growplay.js --only=variants --v=base,rec          → named variants side by side
//
// Sections
//   moon1     Easy moon 1 only (stop at the clear) for kid3/kid4/kid4home/spam4
//   main      every player model × difficulty: survival, score, first point, moon pacing, moon-1 clear, size 3/5 timing,
//             Big Buzz + twin share, misses per size, shrinks, exploits
//   locked    Hum's size locked at 1…5 (no growth/shrink): does a bigger, slower Hum cause misses? (punishment test)
//   ablate    Big Buzz / twins / slow-down switched off one at a time
//   variants  proposed CONFIG changes vs base, every model that matters
'use strict';
const H = require('./harness');
const { pct, mean, f0, f1 } = H;

const QUICK = process.argv.includes('--quick');
const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').slice(k.length + 3);
const ONLY = arg('only').split(',').filter(Boolean);
const want = s => !ONLY.length ? s === 'main' : ONLY.includes(s);
const K = QUICK ? 0.25 : 1;
const nOf = x => Math.max(12, Math.round(x * K));
const live = c => c && (c.state === 'rise' || c.state === 'up');

// ------------------------------------------------------------------ player models
/** a human: notices a critter (gaze + reaction), decides once (focus / napper misread), one finger (gap), pauses;
 *  `waitPip` = share of critters whose tap is held while Hum is in one of `waitStates` (kids watch the bee);
 *  `lateP` = chance to tap an un-booped cupcake holder that has just started to duck (a late tap → 'empty') */
class Human {
  constructor(w, r, p) {
    this.w = w; this.r = r; this.p = p; this.t = 0; this.seen = {}; this.gaze = { x: 480, y: 400 };
    this.pauseUntil = 0; this.nextTapT = 0; this.lastPopId = 0; this.q = []; this.seenSink = {};
    this.waitStates = p.waitStates || { hop: 1 };
  }
  rr(a) { return this.r.range(a[0], a[1]); }
  step(dt) {
    const w = this.w, p = this.p; this.t += dt;
    if (w.phase !== 'play') return;
    // late taps on a holder that is already ducking (queued; fire even while "paused" is irrelevant: they are reflexes)
    if (p.lateP) for (let i = 0; i < w.holes.length; i++) {
      const c = w.holes[i].critter;
      if (c && c.state === 'sink' && c.type !== 'sleepy' && !this.seenSink[c.id] && c.h0 > 0.9) {
        this.seenSink[c.id] = 1; if (this.r.chance(p.lateP)) this.q.push({ at: this.t + this.r.range(0.05, 0.45), i });
      }
    }
    for (let k = this.q.length - 1; k >= 0; k--) if (this.t >= this.q[k].at) { const i = this.q[k].i; this.q.splice(k, 1); w.tapHole(i); }
    if (this.t < this.pauseUntil) { this.seen = {}; return; }
    if (p.pauseRate && this.r.chance(p.pauseRate * dt)) { this.pauseUntil = this.t + this.rr(p.pauseDur); this.seen = {}; return; }
    let best = -1, bestAt = Infinity; const alive = {};
    for (let i = 0; i < w.holes.length; i++) {
      const h = w.holes[i], c = h.critter;
      if (!live(c) || c.h < 0.25) continue;
      alive[c.id] = true;
      let m = this.seen[c.id];
      if (!m) {
        if (c.id > this.lastPopId) { this.lastPopId = c.id; if (this.r.chance(p.gazeJump || 0)) this.gaze = { x: h.x, y: h.y }; }
        const near = Math.hypot(h.x - this.gaze.x, h.y - this.gaze.y) <= p.gazeR;
        const eye = c.type === 'gold' ? (p.goldEye || 1) : 1;
        m = this.seen[c.id] = { at: this.t + (this.rr(p.react) + (near ? 0 : this.rr(p.farExtra))) * eye, near, plan: 'wait' };
      }
      if (m.plan === 'wait' && this.t >= m.at) {
        if (c.type !== 'sleepy') { if (this.r.chance(p.focus)) m.plan = 'tap'; else m.at = this.t + this.rr(p.react); }
        else m.plan = this.r.chance(m.near ? p.impulse : p.farImpulse) ? 'tap' : 'skip';
      }
      if (m.plan === 'tap' && m.at < bestAt) {
        if (m.waits === undefined) m.waits = this.r.chance(p.waitPip || 0);
        if (m.waits && this.waitStates[w.pip.state]) continue;
        bestAt = m.at; best = i;
      }
    }
    for (const id in this.seen) if (!alive[id]) delete this.seen[id];
    if (best >= 0 && this.t >= this.nextTapT) {
      const c = w.holes[best].critter, r = w.tapHole(best);
      if (r === 'busy') { this.nextTapT = this.t + this.rr(p.gap); return; }
      this.seen[c.id].plan = 'done';
      this.gaze = { x: w.holes[best].x, y: w.holes[best].y };
      this.nextTapT = this.t + this.rr(p.gap);
    }
  }
}
// harness kid/parent parameters + late taps; a 6-year-old added (between KID5 and the parent)
const KID3 = Object.assign({}, H.KID3, { lateP: 0.45 });
const KID4 = Object.assign({}, H.KID4, { lateP: 0.35 });
const KID6 = Object.assign({}, H.KID5, {
  react: [0.6, 1.0], farExtra: [0.25, 0.55], focus: 0.92, impulse: 0.22, farImpulse: 0.05,
  pauseRate: 1 / 45, pauseDur: [2, 3], gap: [0.4, 0.7], waitPip: 0.35, lateP: 0.2
});
const ADULT = Object.assign({}, H.PARENT, { lateP: 0.05 });
// "tap only when Hum is home": an adult reader who never taps while she is away (flying out, munching, flying back)
const HOME = Object.assign({}, H.PARENT, { waitPip: 1, waitStates: { hop: 1, boop: 1, return: 1, dizzy: 1 } });
const KID4HOME = Object.assign({}, KID4, { waitPip: 1, waitStates: { hop: 1, boop: 1, return: 1, dizzy: 1 } });

class Spam { constructor(w, r, hz) { this.w = w; this.hz = hz; this.acc = 0; this.i = 0; } step(dt) { const w = this.w; if (w.phase !== 'play') return; this.acc += dt; while (this.acc >= 1 / this.hz) { this.acc -= 1 / this.hz; w.tapHole(this.i++ % w.holes.length); } } }
class KeyMash { constructor(w, r, hz) { this.w = w; this.r = r; this.hz = hz; this.acc = 0; } step(dt) { const w = this.w; if (w.phase !== 'play') return; this.acc += dt; while (this.acc >= 1 / this.hz) { this.acc -= 1 / this.hz; w.tapHole(this.r.int(0, 8)); } } }
/** hammers craters that look empty (or are just rising) hoping to catch the next pop early */
class EmptyTap { constructor(w, r, hz) { this.w = w; this.r = r; this.hz = hz; this.acc = 0; } step(dt) { const w = this.w; if (w.phase !== 'play') return; this.acc += dt; while (this.acc >= 1 / this.hz) { this.acc -= 1 / this.hz; const f = []; for (let i = 0; i < w.holes.length; i++) { const c = w.holes[i].critter; if (!c || (c.state === 'rise' && c.h < 0.25)) f.push(i); } if (f.length) w.tapHole(this.r.pick(f)); } } }
/** reads perfectly AND taps everything awake that holds a cupcake the instant it is tappable (upper bound) */
class Perfect { constructor(w) { this.w = w; } step() { const w = this.w; if (w.phase !== 'play') return; for (let i = 0; i < w.holes.length; i++) { const c = w.holes[i].critter; if (live(c) && c.h >= 0.25 && c.type !== 'sleepy') w.tapHole(i); } } }
class BotP { constructor(w, r, Z, skill, seed) { this.b = new Z.Bot(w, { skill, seed }); } step(dt) { this.b.step(dt); } }

const MODELS = {
  kid3: (w, r) => new Human(w, r, KID3),
  kid4: (w, r) => new Human(w, r, KID4),
  kid6: (w, r) => new Human(w, r, KID6),
  adult: (w, r) => new Human(w, r, ADULT),
  homeOnly: (w, r) => new Human(w, r, HOME),
  kid4home: (w, r) => new Human(w, r, KID4HOME),
  spam10: (w, r) => new Spam(w, r, 10),       // taps every crater in turn, 10 taps/s, never looks
  spam4: (w, r) => new Spam(w, r, 4),         // a slower toddler drum (4 taps/s)
  keyMash: (w, r) => new KeyMash(w, r, 12),   // keys 1–9 at random, 12 /s
  emptyTap: (w, r) => new EmptyTap(w, r, 6),  // pre-taps empty craters 6 /s
  perfect: (w) => new Perfect(w),
};

// ------------------------------------------------------------------ rule patches with no CONFIG key yet
// Each is { config: {...CONFIG patch}, proto: (Z) => void } — proto overrides run inside the sandbox only.
function protoShrink(Z, mode) {
  const P = Z.World.prototype;
  P._shrink = function () {
    const z = this.pip, ez = this.difficulty === 'easy';
    // mode 'keepGrowEasy': on Easy a napper boop costs a size but keeps the meter; 'halfGrow': keep half (all diffs)
    // mode 'noSizeEasy': on Easy the meter empties but she keeps her size
    if (mode === 'keepGrowEasy' && ez) { /* keep z.grow */ }
    else if (mode === 'halfGrow') z.grow = Math.floor(z.grow / 2);
    else z.grow = 0;
    if (z.size > 1 && !(mode === 'noSizeEasy' && ez)) { z.size--; this._ev({ type: 'shrink', size: z.size }); }
    if (z.grow >= this.growEvery) z.grow = this.growEvery - 1;
    this.mult = z.size;
  };
}
/** moon goal per difficulty and per moon: goal = min(max, base[diff] + step·level) (new keys: DIFFICULTY.<d>.goal,
 *  LEVEL_GOAL_STEP, LEVEL_GOAL_MAX — simulated by wrapping _enterLevel) */
function protoGoal(Z, base, step, max) {
  const P = Z.World.prototype, orig = P._enterLevel;
  P._enterLevel = function (level, emit) {
    orig.call(this, level, emit);
    const b = base[this.difficulty] || Z.World.CONFIG.LEVEL_GOAL;
    this.levelGoal = Math.min(max, b + step * this.level);
  };
}
/** Easy-only heart refill every n cupcakes (new key DIFFICULTY.easy.leafEvery; simulated by swapping LEAF_EVERY per world) */
function protoLeafEasy(Z, n) {
  const P = Z.World.prototype, orig = P._catch, C = Z.World.CONFIG;
  P._catch = function (i, c, buzz) {
    const keep = C.LEAF_EVERY; if (this.difficulty === 'easy') C.LEAF_EVERY = n;
    try { return orig.call(this, i, c, buzz); } finally { C.LEAF_EVERY = keep; }
  };
}
function variant(name) {
  const V = {
    base: {},
    noBuzz: { config: { BUZZ_R: [0, 0, 0, 0, 0], TWIN_P: [0, 0, 0, 0, 0] } },
    noTwin: { config: { TWIN_P: [0, 0, 0, 0, 0] } },
    noSlow: { config: { SIZE_SLOW: 0 } },
    slow12: { config: { SIZE_SLOW: 0.12 } },
    mash2: { config: { MASH_N: 2 } },
    nap25: { config: { MASH_NAP: 2.5 } },
    keepGrowEasy: { proto: Z => protoShrink(Z, 'keepGrowEasy') },
    noSizeEasy: { proto: Z => protoShrink(Z, 'noSizeEasy') },
    halfGrow: { proto: Z => protoShrink(Z, 'halfGrow') },
    easyG5: { config: { DIFFICULTY: { easy: { growEvery: 5 } } } },
    goal12: { config: { LEVEL_GOAL: 12 } },
    goal18: { config: { LEVEL_GOAL: 18 } },
    goal20: { config: { LEVEL_GOAL: 20 } },
    ramp2: { proto: Z => protoGoal(Z, { easy: 15, normal: 15, hard: 15 }, 2, 25) },
    ramp3: { proto: Z => protoGoal(Z, { easy: 15, normal: 15, hard: 15 }, 3, 30) },
    ramp3n: { proto: Z => protoGoal(Z, { easy: 15, normal: 18, hard: 20 }, 3, 30) },
    ramp2n: { proto: Z => protoGoal(Z, { easy: 15, normal: 18, hard: 20 }, 2, 28) },
    ramp4n: { proto: Z => protoGoal(Z, { easy: 15, normal: 18, hard: 20 }, 4, 32) },
    easyFly80: { config: { DIFFICULTY: { easy: { fireflyP: 0.8 } } } },
    easyStreak4: { config: { DIFFICULTY: { easy: { maxStreak: 4 } } } },
    leaf10: { config: { LEAF_EVERY: 10 } },
    easyLeaf8: { proto: Z => protoLeafEasy(Z, 8) },
  };
  // composite: names joined with '+'
  const parts = name.split('+'), out = { config: {}, protos: [] };
  for (const p of parts) { const v = V[p]; if (!v) throw new Error('unknown variant ' + p); deep(out.config, v.config || {}); if (v.proto) out.protos.push(v.proto); }
  return out;
}
function deep(d, s) { for (const k of Object.keys(s)) { const v = s[k]; if (v && typeof v === 'object' && !Array.isArray(v)) { d[k] = d[k] || {}; deep(d[k], v); } else d[k] = v; } return d; }
const ZC = {};
function Zof(name) { if (ZC[name]) return ZC[name]; const v = variant(name); const Z = H.load(v.config); v.protos.forEach(f => f(Z)); return (ZC[name] = Z); }

// ------------------------------------------------------------------ one game
function play(Z, o) {
  const w = new Z.World({ seed: o.seed, difficulty: o.diff });
  const r = new Z.RNG('grow-' + o.seed + '-' + o.model);
  const pl = o.model === 'bot' ? new BotP(w, r, Z, o.skill, o.seed * 7 + 1) : MODELS[o.model](w, r);
  if (o.lock) { w.debugSetSize(o.lock); w.growEvery = 1e9; w._shrink = function () { this.pip.grow = 0; }; }
  const taps = { match: 0, wrong: 0, empty: 0, busy: 0, none: 0 };
  const orig = w.tapHole.bind(w);
  w.tapHole = function (i) { const x = orig(i); taps[x] = (taps[x] || 0) + 1; return x; };
  const dt = 1 / 60, cap = o.cap || 600;
  let t = 0, firstBoop = -1, buzzCatch = 0, buzzPts = 0, multPts = 0, twinPops = 0, twinCaught = 0, shrinks = 0, naps = 0;
  let buzzRings = 0, buzzRingsHit = 0, bigLost = 0;   // bigLost = shrinks from size ≥ 3
  const sizeT = [0, 0, 0, 0, 0, 0], holderPops = [0, 0, 0, 0, 0, 0], misses = [0, 0, 0, 0, 0, 0], boopsAt = [0, 0, 0, 0, 0, 0];
  const twins = {}, sizeAt = {};
  while (w.phase !== 'over' && t < cap) {
    pl.step(dt); w.update(dt); t += dt;
    if (o.stopAt !== undefined && w.level >= o.stopAt) break;
    if (w.phase === 'play' && !w.clearing) sizeT[w.pip.size] += dt;
    for (const e of w.drainEvents()) {
      const sz = w.pip.size;
      switch (e.type) {
        case 'pop': if (e.critterType !== 'sleepy') holderPops[sz]++; if (e.twin) { twinPops++; const c = w.holes[e.hole].critter; if (c) twins[c.id] = 1; } break;
        case 'miss': misses[sz]++; break;
        case 'boop': {
          if (firstBoop < 0) firstBoop = t;
          boopsAt[e.mult]++;
          multPts += e.points - e.points / e.mult;
          if (e.buzz) { buzzCatch++; buzzPts += e.points; }
          const c = w.holes[e.hole] && w.holes[e.hole].critter; if (c && twins[c.id]) { twinCaught++; delete twins[c.id]; }
          break;
        }
        case 'buzz': buzzRings++; if (e.n > 0) buzzRingsHit++; break;
        case 'shrink': shrinks++; if (e.size >= 2) bigLost++; break;
        case 'nap': naps++; break;
        case 'grow': if (!sizeAt[e.size]) sizeAt[e.size] = { t, moon: w.level + Math.min(1, w.levelBoops / w.levelGoal) }; break;
      }
    }
  }
  return { t, over: w.phase === 'over', score: w.score, level: w.level, lt: w.stats.levelTimes.slice(), firstBoop, taps,
    buzzCatch, buzzPts, multPts, twinPops, twinCaught, shrinks, bigLost, naps, sizeT, holderPops, misses, boopsAt, sizeAt,
    buzzRings, buzzRingsHit, maxSize: w.stats.maxSize, wrong: w.stats.wrong, boops: w.boops };
}

function cell(Zn, model, diff, N, extra) {
  const Z = Zof(Zn), rs = [];
  for (let s = 1; s <= N; s++) rs.push(play(Z, Object.assign({ model, diff, seed: 5000 + s }, extra || {})));
  const sum = k => rs.reduce((a, x) => a + x[k], 0);
  const at = k => rs.filter(x => x.sizeAt[k]);
  const arr = k => { const a = [0, 0, 0, 0, 0, 0]; rs.forEach(x => x[k].forEach((v, i) => a[i] += v)); return a; };
  const hp = arr('holderPops'), ms = arr('misses'), st = arr('sizeT'), bt = arr('boopsAt');
  const moon = i => rs.filter(x => x.lt.length > i).map(x => x.lt[i]);
  const totPts = sum('score');
  return {
    N, rs,
    over: rs.filter(x => x.over).length / N,
    surv: [pct(rs.map(x => x.t), 0.1), pct(rs.map(x => x.t), 0.5)],
    score: [pct(rs.map(x => x.score), 0.1), pct(rs.map(x => x.score), 0.5), pct(rs.map(x => x.score), 0.9)],
    first: pct(rs.filter(x => x.firstBoop >= 0).map(x => x.firstBoop), 0.5), noPoint: rs.filter(x => x.firstBoop < 0).length / N,
    m1: rs.filter(x => x.lt.length >= 1).length / N,
    moons: pct(rs.map(x => x.lt.length), 0.5),
    mt: [0, 1, 2, 3].map(i => pct(moon(i), 0.5)), mtAll: [].concat(...rs.map(x => x.lt)),
    r3: at(3).length / N, t3: pct(at(3).map(x => x.sizeAt[3].t), 0.5), mo3: pct(at(3).map(x => x.sizeAt[3].moon), 0.5),
    r5: at(5).length / N, t5: pct(at(5).map(x => x.sizeAt[5].t), 0.5), mo5: pct(at(5).map(x => x.sizeAt[5].moon), 0.5),
    buzz: sum('buzzCatch') / N, buzzShare: sum('buzzPts') / Math.max(1, totPts), multShare: sum('multPts') / Math.max(1, totPts),
    twin: sum('twinPops') / N, twinCaught: sum('twinCaught') / Math.max(1, sum('twinPops')),
    ringHit: sum('buzzRingsHit') / Math.max(1, sum('buzzRings')),
    missRate: [1, 2, 3, 4, 5].map(s => hp[s] > 50 ? ms[s] / hp[s] : NaN), sizeShare: [1, 2, 3, 4, 5].map(s => st[s] / Math.max(1e-9, st.reduce((a, b) => a + b, 0))),
    boopsPerMin: [1, 2, 3, 4, 5].map(s => st[s] > 60 ? 60 * bt[s] / st[s] : NaN),
    shrinks: sum('shrinks') / N, bigLost: sum('bigLost') / N, naps: sum('naps') / N, wrong: sum('wrong') / N,
    empty: rs.reduce((a, x) => a + x.taps.empty, 0) / N, endScore: mean(rs.map(x => x.score)),
  };
}
const pc = x => isFinite(x) ? (100 * x).toFixed(0) + '%' : '–';
const lab = (m, sk) => m === 'bot' ? 'bot ' + sk : m;

// ------------------------------------------------------------------ sections
const DIFFS = ['easy', 'normal', 'hard'];
const MAIN = [
  ['bot', 0.2], ['bot', 0.5], ['bot', 0.8], ['bot', 1.0],
  ['kid3'], ['kid4'], ['kid6'], ['adult'], ['homeOnly'], ['kid4home'],
  ['spam10'], ['spam4'], ['keyMash'], ['emptyTap'], ['perfect'],
];
const T0 = Date.now();
function header(cols) { console.log('| ' + cols.join(' | ') + ' |'); console.log('|' + cols.map(() => '---').join('|') + '|'); }

if (want('main')) {
  const N = nOf(200);
  console.log(`\n## main — shipped CONFIG, full games from moon 1, 600 s cap, N = ${N} per row`);
  for (const d of DIFFS) {
    console.log(`\n### ${d}\n`);
    header(['player', 'game over', 'survival p10/p50 s', 'score p10/p50/p90', '1st point p50 s', 'moon 1 cleared', 'moons p50', 'moon 1/2/3/4 p50 s', 'size 3: reached / s / @moon', 'size 5: reached / s / @moon', 'Big Buzz catches/game (pts share)', 'mult pts share', 'twins/game (caught)', 'miss % of holders @size 1/3/5', 'napper taps / shrinks (from ≥3) /game', 'empty taps / naps /game']);
    for (const [m, sk] of MAIN) {
      const c = cell('base', m, d, N, { skill: sk });
      console.log(`| ${lab(m, sk)} | ${pc(c.over)} | ${f0(c.surv[0])} / ${f0(c.surv[1])} | ${f0(c.score[0])} / ${f0(c.score[1])} / ${f0(c.score[2])} | ${f1(c.first)}${c.noPoint ? ' (' + pc(c.noPoint) + ' none)' : ''} | ${pc(c.m1)} | ${c.moons} | ${c.mt.map(f0).join(' / ')} | ${pc(c.r3)} / ${f0(c.t3)} / ${f1(c.mo3)} | ${pc(c.r5)} / ${f0(c.t5)} / ${f1(c.mo5)} | ${f1(c.buzz)} (${pc(c.buzzShare)}) | ${pc(c.multShare)} | ${f1(c.twin)} (${pc(c.twinCaught)}) | ${[0, 2, 4].map(i => pc(c.missRate[i])).join(' / ')} | ${f1(c.wrong)} / ${f1(c.shrinks)} (${f1(c.bigLost)}) | ${f0(c.empty)} / ${f1(c.naps)} |`);
    }
  }
}

if (want('locked')) {
  const N = nOf(120);
  console.log(`\n## locked — Hum's size fixed for the whole game (no growth, no shrink), N = ${N}: cupcakes/min and miss % of cupcake holders`);
  console.log('(isolates "bigger = slower": up time grows × slowOf(size) with her flights, so a fair rule shows flat miss %)\n');
  header(['diff', 'player', 'size 1', 'size 2', 'size 3', 'size 4', 'size 5', 'size 5, noSlow', 'size 5, slow 0.12']);
  for (const d of ['easy', 'normal']) for (const [m, sk] of [['kid4'], ['kid4home'], ['homeOnly'], ['adult'], ['bot', 0.5]]) {
    if (d === 'normal' && (m === 'kid4' || m === 'kid4home')) continue;
    const cs = [1, 2, 3, 4, 5].map(s => cell('base', m, d, N, { skill: sk, lock: s }));
    const ns = cell('noSlow', m, d, N, { skill: sk, lock: 5 }), s12 = cell('slow12', m, d, N, { skill: sk, lock: 5 });
    const fmt = c => { const tot = c.rs.reduce((a, x) => a + x.boops, 0), tt = c.rs.reduce((a, x) => a + x.t, 0); const hp = c.rs.reduce((a, x) => a + x.holderPops.reduce((p, q) => p + q, 0), 0), ms = c.rs.reduce((a, x) => a + x.misses.reduce((p, q) => p + q, 0), 0); return `${f1(60 * tot / tt)} /min, miss ${pc(ms / hp)}`; };
    console.log(`| ${d} | ${lab(m, sk)} | ${cs.map(fmt).join(' | ')} | ${fmt(ns)} | ${fmt(s12)} |`);
  }
}

function compare(names, rows, N, title) {
  console.log(`\n## ${title} — N = ${N} per row\n`);
  header(['diff', 'player', 'variant', 'game over', 'survival p50', 'score p50', 'moon 1 cleared', 'moon 1 p50 s', 'all-moon p50 s', 'moons p50', 'size 3 reached / s', 'size 5 reached / s', 'Big Buzz /game', 'napper taps / shrinks', 'time at size ≥3', 'naps']);
  for (const [d, m, sk] of rows) for (const n of names) {
    const c = cell(n, m, d, N, { skill: sk });
    const big = c.sizeShare[2] + c.sizeShare[3] + c.sizeShare[4];
    console.log(`| ${d} | ${lab(m, sk)} | ${n} | ${pc(c.over)} | ${f0(c.surv[1])} | ${f0(c.score[1])} | ${pc(c.m1)} | ${f0(c.mt[0])} | ${f0(pct(c.mtAll, 0.5))} | ${c.moons} | ${pc(c.r3)} / ${f0(c.t3)} | ${pc(c.r5)} / ${f0(c.t5)} | ${f1(c.buzz)} | ${f1(c.wrong)} / ${f1(c.shrinks)} | ${pc(big)} | ${f1(c.naps)} |`);
  }
}
const ROWS = [
  ['easy', 'kid3'], ['easy', 'kid4'], ['easy', 'kid4home'], ['easy', 'kid6'], ['easy', 'adult'], ['easy', 'spam10'], ['easy', 'keyMash'],
  ['normal', 'kid6'], ['normal', 'adult'], ['normal', 'homeOnly'], ['normal', 'bot', 0.5], ['normal', 'bot', 0.8], ['normal', 'spam10'],
  ['hard', 'adult'], ['hard', 'bot', 0.8], ['hard', 'spam10'],
];
if (want('ablate')) compare(['base', 'noTwin', 'noBuzz', 'noSlow'], ROWS.filter(r => !/spam|Mash/.test(r[1])), nOf(150), 'ablate — what Big Buzz, twins and the slow-down are worth');
if (want('moon1')) {   // Easy moon 1 only (stop at the clear): the youngest players
  const N = nOf(600), names = (arg('v') || 'base').split(',');
  console.log(`\n## moon1 — Easy, play until moon 1 is cleared or game over, N = ${N}\n`);
  header(['player', 'variant', 'moon 1 cleared', 'moon 1 p50 / p90 s', 'napper taps', 'size 3 reached in moon 1']);
  for (const m of ['kid3', 'kid4', 'kid4home', 'spam4']) for (const n of names) {
    const Z = Zof(n), rs = [];
    for (let s = 1; s <= N; s++) { rs.push(play(Z, { model: m, diff: 'easy', seed: 7000 + s, stopAt: 1 })); }
    const cl = rs.filter(x => x.lt.length >= 1);
    console.log(`| ${m} | ${n} | ${pc(cl.length / N)} | ${f0(pct(cl.map(x => x.lt[0]), 0.5))} / ${f0(pct(cl.map(x => x.lt[0]), 0.9))} | ${f1(mean(rs.map(x => x.wrong)))} | ${pc(rs.filter(x => x.sizeAt[3]).length / N)} |`);
  }
}
if (want('variants')) {
  const names = (arg('v') || 'base,rec').split(',');
  compare(names, ROWS, nOf(200), 'variants — proposed changes vs base');
}
// the recommended bundle is 'ramp3+keepGrowEasy' (see docs/reports/playtest.md)
console.log(`\n_${((Date.now() - T0) / 1000).toFixed(0)} s CPU_`);
module.exports = { play, cell, MODELS, variant };
