#!/usr/bin/env node
// Mango's Firefly Match — high-speed playtest harness (headless, no rendering, nothing in game/ is modified).
// Loads rng.js + world.js + bot.js in a vm with a fake window and plays thousands of rounds at max speed.
//
// Player models: MFM.Bot (skill 0.2/0.5/0.8/1.0) and human-like models — a 4-year-old (weak memory,
// 2–2.5 s per tap, sometimes re-taps an already-seen wrong card), a struggling 4-year-old, a 6-year-old,
// a casual adult — plus exploits (spam-tapper: a random face-down card every frame, no memory).
//
// Per season it measures: clear rate, seconds per season, time to first match, % of seasons that reached
// sunset / night, firefly glimpses, glimpse-assisted matches, moonlight-bonus matches, score, and it
// checks world invariants every frame (exceptions, stuck phases, NaN, >2 face-up cards, …).
//
//   node tests/sim/run.js                               baseline (game/js/world.js as shipped)
//   node tests/sim/run.js --noff                        fireflies disabled (config.fireflyMax = 0)
//   node tests/sim/run.js --set proposed                PROPOSED values below
//   node tests/sim/run.js --try '{"diff":{"easy":{"time":[120,180,240,300]}},"config":{}}'
//   options: --runs N (100) --models a,b --diffs easy,normal --levels 8 --json out.json --exact
// High-speed mode: the World sub-step is raised from 1/120 s to 1/60 s (2× fewer steps; rules and timers
// unchanged, events quantised to 17 ms). --exact keeps 1/120 s (the report shows both agree).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
function load() {
  const ctx = { console, Math, Date, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
  return ctx.MFM;
}
const MFM = load();

/* ===================== value sets (overrides through new MFM.World({ diffConfig, config })) ===================== */
const E = () => ({ easy: {}, normal: {}, hard: {} });
const SETS = {
  baseline: { diff: E(), config: {} },
  noff:     { diff: E(), config: { fireflyMax: 0 } },             // counterfactual: no fireflies (no glimpses)
  // the recommendation in docs/reports/playtest.md
  proposed: {
    diff: {
      easy:   {},                                                            // keep: 4-year-old clears 100 % / 100 % / 100 % / 98 %
      normal: { time: [65, 90, 125, 155], loopMul: 0.85, loopMin: 0.7 },    // "P1"
      hard:   { time: [26, 34, 44, 54] }                                     // "H1" (optional: Hard as the adults' mode)
    },
    config: {}
  }
};
SETS.proposedNoff = { diff: SETS.proposed.diff, config: Object.assign({}, SETS.proposed.config, { fireflyMax: 0 }) };

/* ============================== args ============================== */
const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true) : def; }
const OPT = {
  runs: +arg('runs', 100),
  levels: +arg('levels', 8),                     // two full years by default
  exact: !!arg('exact', false),
  diffs: String(arg('diffs', 'easy,normal,hard')).split(','),
  models: null
};
const DT = 1 / 30;                               // outer frame: agent decisions (a human taps ≥ 0.1 s apart anyway)
function fastCfg() { return OPT.exact ? {} : { step: 1 / 60 }; }

/* ============================== human-like models ============================== */
// Memory: a face-up sighting is encoded with probability p (peek sightings with p·peekAttn, at most peekCap
// of them; firefly glimpses with p·glimpseAttn). An encoded memory is lost after an exponential time with
// mean tau s. misplace = recalls the neighbouring card; distract = taps a random card although it knows a
// pair; wrongSeen = taps a card it has already seen that is NOT the twin (a costly miss: the classic
// "I know that one!" of a small child); retap = goes back to a card of the pair that just missed.
const HUMANS = {
  '4yo':     { tap: [2.0, 2.5], p: 0.40, tau: 25, peekAttn: 0.35, peekCap: 2, glimpseAttn: 0.7, misplace: 0.12, distract: 0.15, wrongSeen: 0.12, retap: 0.08 },
  '4yoWeak': { tap: [2.0, 2.8], p: 0.25, tau: 12, peekAttn: 0.30, peekCap: 1, glimpseAttn: 0.5, misplace: 0.15, distract: 0.25, wrongSeen: 0.20, retap: 0.12 },
  '6yo':     { tap: [1.2, 2.0], p: 0.55, tau: 30, peekAttn: 0.50, peekCap: 3, glimpseAttn: 0.8, misplace: 0.08, distract: 0.10, wrongSeen: 0.06, retap: 0.05 },
  'adult':   { tap: [0.8, 1.4], p: 0.75, tau: 60, peekAttn: 0.65, peekCap: 4, glimpseAttn: 0.9, misplace: 0.03, distract: 0.04, wrongSeen: 0.02, retap: 0.01 }
};

function Human(world, prm, seed) {
  this.w = world; this.p = prm; this.rng = MFM.RNG(seed);
  this.mem = {}; this.up = {}; this.gl = {}; this.t = 0; this.wait = 0; this.level = -1; this.phase = null;
  this.lastWrong = []; this.peekN = 0; this.taps = 0; this.rejected = 0;
}
Human.prototype.delay = function () { return this.rng.range(this.p.tap[0], this.p.tap[1]); };
Human.prototype.learn = function (k, pe) {
  if (!this.rng.chance(pe)) return false;
  const life = -Math.log(1 - this.rng.next()) * this.p.tau, old = this.mem[k.id];
  if (!old || old.until < this.t + life) this.mem[k.id] = { kind: k.kind, until: this.t + life };
  return true;
};
Human.prototype.observe = function () {
  const w = this.w, P = this.p;
  for (const k of w.cards) {
    if (k.state === 'matched' || k.state === 'gone') { delete this.mem[k.id]; continue; }
    const up = k.flip >= 0.5;
    if (up && !this.up[k.id]) {
      this.up[k.id] = true;
      if (w.phase === 'peek') { if (this.peekN < P.peekCap && this.learn(k, P.p * P.peekAttn)) this.peekN++; }
      else this.learn(k, P.p);
    } else if (!up) this.up[k.id] = false;
    const g = k.glimpse >= 0.5;
    if (g && !this.gl[k.id]) { this.gl[k.id] = true; this.learn(k, Math.min(1, P.p * P.glimpseAttn + 0.2)); }  // a glowing firefly draws the eye
    else if (!g) this.gl[k.id] = false;
  }
  for (const id in this.mem) if (this.mem[id].until < this.t) delete this.mem[id];
};
Human.prototype.neighbour = function (k) {
  const c = this.w.cards.filter(o => o.state === 'down' && o.id !== k.id && Math.abs(o.col - k.col) + Math.abs(o.row - k.row) === 1);
  return c.length ? this.rng.pick(c) : k;
};
Human.prototype.recall = function (k) { return this.rng.chance(this.p.misplace) ? this.neighbour(k) : k; };
Human.prototype.choose = function () {
  const w = this.w, P = this.p, down = [], known = {}, unknown = [];
  for (const k of w.cards) {
    if (k.state !== 'down') continue;
    down.push(k);
    const m = this.mem[k.id];
    if (m) (known[m.kind] = known[m.kind] || []).push(k); else unknown.push(k);
  }
  if (!down.length) return null;
  const firstKind = w._open.length === 1 ? w.cards[w._open[0]].kind : null;
  // "I know that one!": an already-seen card that is not the twin
  if (this.rng.chance(P.wrongSeen)) {
    const ws = down.filter(k => k.seen && k.kind !== firstKind);
    if (ws.length) return this.rng.pick(ws);
  }
  const retapC = this.lastWrong.map(id => w.cards[id]).filter(k => k && k.state === 'down');
  if (retapC.length && this.rng.chance(P.retap)) return this.rng.pick(retapC);
  const distracted = this.rng.chance(P.distract);
  if (firstKind) {
    if (!distracted && known[firstKind] && known[firstKind].length) return this.recall(known[firstKind][0]);
    return this.rng.pick(distracted || !unknown.length ? down : unknown);
  }
  if (!distracted) for (const kd of Object.keys(known).sort()) if (known[kd].length >= 2) return this.recall(known[kd][0]);
  return this.rng.pick(distracted || !unknown.length ? down : unknown);
};
Human.prototype.step = function (dt) {
  const w = this.w;
  this.t += dt;
  if (w.level !== this.level) { this.level = w.level; this.mem = {}; this.up = {}; this.gl = {}; this.lastWrong = []; this.peekN = 0; }
  if (w.phase !== this.phase) { if (w.phase === 'playing') this.wait = this.delay(); this.phase = w.phase; }
  this.observe();
  if (w.phase !== 'playing') return;
  if (this.wait > 0) { this.wait -= dt; return; }
  if (w._open.length >= 2) { this.wait = 0.05; return; }
  const pick = this.choose();
  if (!pick) { this.wait = 0.1; return; }
  if (w.tap(pick.id)) {
    this.taps++;
    this.wait = this.delay();
    if (w._open.length === 2) {
      const [a, b] = w._open.map(i => w.cards[i]);
      this.lastWrong = a.kind !== b.kind ? [a.id, b.id] : [];
    }
  } else { this.rejected++; this.wait = 0.15; }       // card still closing: a child just taps again a moment later
};

/* ============================== exploit models ============================== */
// spam: every outer frame (30 Hz) taps a random card — any index, including face-up / gone / judged cards — no memory.
// spamDown: same rate, but only face-down cards (the most efficient mindless spam).
function Spam(world, seed, anyCard) { this.w = world; this.rng = MFM.RNG(seed); this.any = anyCard; this.taps = 0; this.rejected = 0; }
Spam.prototype.step = function () {
  const w = this.w;
  if (w.phase !== 'playing') { w.tap(this.rng.int(0, w.cards.length - 1)); return; }   // taps outside 'playing' must be ignored
  let k;
  if (this.any) k = this.rng.int(-1, w.cards.length);                                   // includes out-of-range ids
  else { const d = w.cards.filter(c => c.state === 'down'); if (!d.length) return; k = this.rng.pick(d).id; }
  if (w.tap(k)) this.taps++; else this.rejected++;
};

/* ============================== models ============================== */
const MODELS = {
  'bot0.2':  { label: 'Bot skill 0.2',  make: (w, s) => new MFM.Bot(w, { skill: 0.2, seed: s }) },
  'bot0.5':  { label: 'Bot skill 0.5',  make: (w, s) => new MFM.Bot(w, { skill: 0.5, seed: s }) },
  'bot0.8':  { label: 'Bot skill 0.8',  make: (w, s) => new MFM.Bot(w, { skill: 0.8, seed: s }) },
  'bot1.0':  { label: 'Bot skill 1.0',  make: (w, s) => new MFM.Bot(w, { skill: 1.0, seed: s }) },
  '4yo':     { label: '4-year-old',     make: (w, s) => new Human(w, HUMANS['4yo'], s) },
  '4yoWeak': { label: '4-year-old (struggling)', make: (w, s) => new Human(w, HUMANS['4yoWeak'], s) },
  '6yo':     { label: '6-year-old',     make: (w, s) => new Human(w, HUMANS['6yo'], s) },
  'adult':   { label: 'casual adult',   make: (w, s) => new Human(w, HUMANS.adult, s) },
  'spam':    { label: 'spam-tapper (30 taps/s, any card)', make: (w, s) => new Spam(w, s, true) },
  'spamDown':{ label: 'spam-tapper (30 taps/s, face-down only)', make: (w, s) => new Spam(w, s, false) }
};
OPT.models = String(arg('models', Object.keys(MODELS).join(','))).split(',');

/* ============================== invariants ============================== */
function checkInvariants(w, cfg) {
  const bad = [];
  let up = 0, live = 0;
  for (const k of w.cards) {
    if (k.state === 'up') up++;
    if (k.state === 'down' || k.state === 'up') live++;
    if (!(k.glimpse >= 0 && k.glimpse <= 1)) bad.push('glimpse out of range');
    if (!isFinite(k.flip)) bad.push('flip NaN');
  }
  if (up > 2) bad.push('more than 2 cards face up (' + up + ')');
  if (w._open.length > 2) bad.push('_open > 2');
  if (w._open.length && w._wrong) bad.push('_open and _wrong at once');
  if (w.phase === 'playing' && live !== 2 * w.pairsLeft) bad.push('pairsLeft ≠ live cards / 2');
  if (!(w.timeLeft <= w.timeLimit + 1e-9)) bad.push('timeLeft > timeLimit');
  if (!isFinite(w.score) || !isFinite(w.sun01) || !isFinite(w.dark)) bad.push('NaN score/sky');
  if (!isFinite(w.mango.x) || !isFinite(w.mango.y)) bad.push('Mango NaN');
  let ffOut = 0;
  for (const f of w.fireflies) { if (!isFinite(f.x) || !isFinite(f.y)) bad.push('firefly NaN'); if (f.state !== 'leave') ffOut++; }
  if (ffOut > Math.max(0, cfg.fireflyMax)) bad.push('too many fireflies');
  if (w.fireflies.length > 40) bad.push('firefly leak');
  if (w.flyers.length > 30) bad.push('flyer leak');
  return bad;
}

/* ============================== one game ============================== */
function playOne(model, difficulty, seed, values, opt) {
  opt = opt || OPT;
  const wopts = { seed, difficulty, config: Object.assign({}, opt.exact ? {} : { step: 1 / 60 }, values && values.config) };
  if (values && values.diff) wopts.diffConfig = values.diff[difficulty];
  const w = new MFM.World(wopts);
  const agent = MODELS[model].make(w, seed * 7919 + 13);
  const L = () => ({ cleared: false, over: false, playTime: NaN, firstMatch: NaN, sunset: false, night: false, maxSun: 0,
    glimpses: 0, glAssist: 0, matches: 0, moon: 0, costly: 0, misses: 0, timeLost: 0, left: NaN, leftFrac: NaN, perfect: false });
  const lv = [];
  const r = { lv, score: 0, levels: 0, errors: [], stuck: 0, exception: null, taps: 0, rejected: 0, gameTime: 0 };
  let cur = null, playStart = 0, phase = null, phaseSince = 0, glimpsed = {}, flipped = {};
  const cfg = w.cfg;
  const maxT = opt.maxGameTime || 3600;
  try {
    while (w.t < maxT) {
      agent.step(DT);
      w.update(DT);
      if (w.phase !== phase) { phase = w.phase; phaseSince = w.t; }
      else if (phase !== 'playing' && phase !== 'over' && w.t - phaseSince > 30) { r.stuck++; r.errors.push('stuck in ' + phase); break; }
      const bad = checkInvariants(w, cfg);
      if (bad.length) { for (const b of bad) if (r.errors.length < 10) r.errors.push('L' + w.level + ' t' + w.t.toFixed(2) + ': ' + b); }
      if (cur && w.phase === 'playing' && w.sun01 > cur.maxSun) cur.maxSun = w.sun01;
      let done = false;
      for (const e of w.drainEvents()) {
        switch (e.type) {
          case 'deal': cur = lv[e.level] = L(); glimpsed = {}; flipped = {}; break;
          case 'peekEnd': playStart = w.t; break;
          case 'flip': flipped[e.id] = true; break;
          case 'sunset': cur.sunset = true; break;
          case 'night': cur.night = true; break;
          case 'glimpse': cur.glimpses++; if (!flipped[e.id]) glimpsed[e.id] = true; break;
          case 'match':
            cur.matches++; if (e.night) cur.moon++;
            if (isNaN(cur.firstMatch)) cur.firstMatch = w.t - playStart;
            // a glimpse-assisted match: one of the two cards was first learned from a firefly, not a flip
            if (glimpsed[e.ids[0]] || glimpsed[e.ids[1]]) cur.glAssist++;
            break;
          case 'miss': cur.misses++; if (e.broke) { cur.costly++; cur.timeLost += e.lost; } break;
          case 'levelClear':
            cur.cleared = true; cur.perfect = e.perfect; cur.playTime = w.t - playStart;
            cur.left = w.timeLeft; cur.leftFrac = w.timeLeft / w.timeLimit;
            if (e.level + 1 >= opt.levels) done = true;
            break;
          case 'gameOver': cur.over = true; cur.playTime = w.t - playStart; done = true; break;
        }
        // 'flip' marks a card as flipped by the player AFTER a glimpse could have been learned: glimpsed[] keeps
        // only cards whose glimpse came before their first flip
      }
      if (done) break;
    }
    if (w.t >= maxT) { r.stuck++; r.errors.push('game did not end within ' + maxT + ' s'); }
  } catch (ex) { r.exception = String(ex && ex.stack || ex).split('\n').slice(0, 3).join(' | '); }
  r.score = w.score; r.levels = w.stats.levelsCleared; r.gameTime = w.t;
  r.taps = agent.taps != null ? agent.taps : (agent.stats ? agent.stats.taps : 0);
  r.rejected = agent.rejected || 0;
  r.stats = w.stats;
  return r;
}

/* ============================== aggregate ============================== */
function q(a, p) { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; }
function mean(a) { const b = a.filter(x => !isNaN(x)); return b.length ? b.reduce((x, y) => x + y, 0) / b.length : NaN; }
function simulate(model, diff, values, opt) {
  opt = opt || OPT;
  const R = [];
  for (let i = 0; i < opt.runs; i++) R.push(playOne(model, diff, 1000 + i, values, opt));
  const N = opt.levels;
  const per = [...Array(N).keys()].map(l => {
    const reached = R.filter(r => r.lv[l]), played = reached.map(r => r.lv[l]), cl = played.filter(x => x.cleared);
    return {
      reach: reached.length / R.length,                       // P(game reaches this level)
      clearAbs: cl.length / R.length,                         // P(clear this level from a fresh game)
      clearCond: played.length ? cl.length / played.length : NaN,   // P(clear | reached) = survival of this season
      time: mean(cl.map(x => x.playTime)), timeP90: q(cl.map(x => x.playTime), 0.9),
      firstMatch: mean(played.map(x => x.firstMatch)),
      sunset: played.length ? played.filter(x => x.sunset).length / played.length : NaN,
      night: played.length ? played.filter(x => x.night).length / played.length : NaN,
      maxSun: mean(played.map(x => x.maxSun)),
      glimpses: mean(played.map(x => x.glimpses)),
      glAssist: mean(played.map(x => x.glAssist)),
      moonShare: played.reduce((s, x) => s + x.moon, 0) / Math.max(1, played.reduce((s, x) => s + x.matches, 0)),
      costly: mean(played.map(x => x.costly)),
      leftFrac: mean(cl.map(x => x.leftFrac)),
      perfect: cl.length ? cl.filter(x => x.perfect).length / cl.length : NaN
    };
  });
  const scores = R.map(r => r.score);
  return {
    model, diff, runs: R.length, per,
    score: [q(scores, 0.1), q(scores, 0.5), q(scores, 0.9)], scoreMean: mean(scores),
    levels: [q(R.map(r => r.levels), 0.1), q(R.map(r => r.levels), 0.5), q(R.map(r => r.levels), 0.9)],
    exceptions: R.filter(r => r.exception).length, firstException: (R.find(r => r.exception) || {}).exception || null,
    errorRuns: R.filter(r => r.errors.length).length, firstErrors: (R.find(r => r.errors.length) || {}).errors || null,
    stuck: R.reduce((s, r) => s + r.stuck, 0),
    tapsPerGame: mean(R.map(r => r.taps)), rejectedPerGame: mean(R.map(r => r.rejected))
  };
}

/* ============================== printing ============================== */
const P = x => (x == null || isNaN(x)) ? '–' : Math.round(x * 100) + '%';
const F = (x, d) => (x == null || isNaN(x)) ? '–' : x.toFixed(d == null ? 0 : d);
const SEAS = ['Sp', 'Su', 'Au', 'Wi'];
function label(m) { return MODELS[m] ? MODELS[m].label : m; }
function table(results, title) {
  const out = ['### ' + title, ''];
  const diffs = [...new Set(results.map(r => r.diff))];
  for (const d of diffs) {
    const rows = results.filter(r => r.diff === d);
    out.push('**' + d + '** — ' + rows[0].runs + ' games per model, year 1 seasons Sp/Su/Au/Wi; "clear" = P(clear | reached the season)', '');
    out.push('| model | clear Sp / Su / Au / Wi | Y2 clear Sp / Wi | s per season (cleared) | 1st match Sp | sunset % | night % | glimpses / season | glimpse-assisted matches / season | moon-bonus share of matches | score p10 / p50 / p90 | errors / stuck / exceptions |');
    out.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const r of rows) {
      const y1 = r.per.slice(0, 4);
      out.push('| ' + label(r.model) +
        ' | ' + y1.map(p => P(p.clearCond)).join(' / ') +
        ' | ' + (r.per[4] ? P(r.per[4].clearCond) : '–') + ' / ' + (r.per[7] ? P(r.per[7].clearCond) : '–') +
        ' | ' + y1.map(p => F(p.time)).join(' / ') +
        ' | ' + F(y1[0].firstMatch, 1) + ' s' +
        ' | ' + y1.map(p => P(p.sunset)).join(' / ') +
        ' | ' + y1.map(p => P(p.night)).join(' / ') +
        ' | ' + y1.map(p => F(p.glimpses, 1)).join(' / ') +
        ' | ' + y1.map(p => F(p.glAssist, 1)).join(' / ') +
        ' | ' + y1.map(p => P(p.moonShare)).join(' / ') +
        ' | ' + r.score.join(' / ') +
        ' | ' + r.errorRuns + ' / ' + r.stuck + ' / ' + r.exceptions + ' |');
    }
    out.push('');
  }
  return out.join('\n');
}
function compare(A, B, title, opts) {
  opts = opts || {};
  const out = ['### ' + title, '', '| model / diff | clear Sp | Su | Au | Wi | s per season Sp / Su / Au / Wi | sunset % (avg Y1) | night % (avg Y1) | glimpses / season (avg Y1) | score p50 |',
    '|---|---|---|---|---|---|---|---|---|---|'];
  const avg = (r, k) => mean(r.per.slice(0, 4).map(p => p[k]));
  for (const a of A) {
    const b = B.find(x => x.model === a.model && x.diff === a.diff);
    if (!b) continue;
    const f = i => P(a.per[i].clearCond) + ' → **' + P(b.per[i].clearCond) + '**';
    out.push('| ' + label(a.model) + ' / ' + a.diff + ' | ' + [0, 1, 2, 3].map(f).join(' | ') +
      ' | ' + a.per.slice(0, 4).map(p => F(p.time)).join('/') + ' → **' + b.per.slice(0, 4).map(p => F(p.time)).join('/') + '**' +
      ' | ' + P(avg(a, 'sunset')) + ' → **' + P(avg(b, 'sunset')) + '**' +
      ' | ' + P(avg(a, 'night')) + ' → **' + P(avg(b, 'night')) + '**' +
      ' | ' + F(avg(a, 'glimpses'), 1) + ' → ' + F(avg(b, 'glimpses'), 1) +
      ' | ' + a.score[1] + ' → ' + b.score[1] + ' |');
  }
  return out.join('\n') + '\n';
}

function runAll(values, opt) {
  opt = opt || OPT;
  const res = [];
  for (const d of opt.diffs) for (const m of opt.models) res.push(simulate(m, d, values, opt));
  return res;
}

module.exports = { MFM, MODELS, HUMANS, SETS, OPT, playOne, simulate, runAll, table, compare, checkInvariants, mean, q, P, F, label };

if (require.main === module) {
  const t0 = Date.now();
  let set = String(arg('set', arg('noff', false) ? 'noff' : 'baseline'));
  const tr = arg('try', null);
  if (tr) { const o = JSON.parse(tr); SETS.try = { diff: Object.assign(E(), o.diff || {}), config: o.config || {} }; set = 'try'; }
  if (!(set in SETS)) throw new Error('unknown --set ' + set);
  const res = runAll(SETS[set]);
  console.log(table(res, set + ' values'));
  for (const r of res) if (r.firstErrors || r.firstException) console.log('!! ' + r.model + '/' + r.diff + ': ' + (r.firstException || r.firstErrors.join('; ')));
  console.log('(' + OPT.runs + ' games per cell, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  const jp = arg('json', null);
  if (jp) fs.writeFileSync(jp, JSON.stringify({ set, opt: OPT, values: SETS[set], results: res }, null, 1));
}
