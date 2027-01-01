#!/usr/bin/env node
// Nimbi's Toybox Tunes — score-balance playtest (headless; reuses tests/sim/run.js; nothing in game/ is modified).
//
// Adds to run.js: where the score comes from (matches / chords / clear time bonus / perfect bonus), a slow
// 4-year-old, a fastest-possible spam-tapper and two chord farmers, and OFFLINE re-scoring of every clear with
// candidate time-bonus formulas. The score never feeds back into play (the clock does, the points don't), so the
// same games can be re-scored exactly with any clear-bonus formula; clock changes (DIFFICULTY) are re-simulated.
//
//   node tests/sim/balance.js [--runs 200] [--levels 4] [--diffs easy,normal,hard] [--models a,b]
//                             [--try '{"diff":{"easy":{"matchBonus":6}},"config":{}}'] [--json out.json]
'use strict';
const fs = require('fs');
const R = require('./run.js');
const { NTT, MODELS, HUMANS } = R;

const argv = process.argv.slice(2);
function arg(n, d) { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; }
const RUNS = +arg('runs', 200), LEVELS = +arg('levels', 4);
const DIFFS = String(arg('diffs', 'easy,normal,hard')).split(',');

/* ---------------- extra player models ---------------- */
const Human = MODELS['4yo'].make(new NTT.World({}), 1).constructor;
// the requested "slow 4-year-old": ~2.5 s per tap, weak memory (between run.js's 4yo and 4yoWeak)
HUMANS['4yoSlow'] = { tap: [2.3, 2.8], p: 0.30, tau: 15, peekAttn: 0.30, peekCap: 1, misplace: 0.14, distract: 0.20, wrongSeen: 0.15, retap: 0.10 };
MODELS['4yoSlow'] = { label: '4-year-old, slow (2.3–2.8 s/tap, weak memory)', make: (w, s) => new Human(w, HUMANS['4yoSlow'], s) };

// spam as fast as the game allows: every 1/120 s sub-step a random face-down card (no memory)
function SpamMax(w, seed) { this.w = w; this.rng = NTT.RNG(seed); this.taps = 0; this.rejected = 0; }
SpamMax.prototype.step = function () {
  const w = this.w; if (w.phase !== 'playing') return;
  const d = w.cards.filter(c => c.state === 'down'); if (!d.length) return;
  if (w.tap(this.rng.pick(d).id)) this.taps++; else this.rejected++;
};
MODELS.spamMax = { label: 'spam-tapper, max rate (120 taps/s, face-down)', dt: 1 / 120, exact: true, make: (w, s) => new SpamMax(w, s) };

// Chord farmer. Perfect memory of every card it has seen. Two styles:
//  'hoard': explores by flipping two UNSEEN cards (a miss of two never-seen cards is free), never cashes a pair
//           until every card is known (or the clock is low), then fires all pairs in one burst (0.15 s/tap) so that
//           every match after the first is a chord;
//  'burst': plays normally but holds known pairs until it has ≥ 2, then fires them back to back.
function Farmer(w, seed, style) {
  this.w = w; this.rng = NTT.RNG(seed); this.style = style; this.mem = {}; this.level = -1; this.wait = 0;
  this.taps = 0; this.rejected = 0; this.phase = null; this.firing = false;
}
Farmer.prototype.step = function (dt) {
  const w = this.w;
  if (w.level !== this.level) { this.level = w.level; this.mem = {}; this.firing = false; }
  if (w.phase !== this.phase) { this.phase = w.phase; if (w.phase === 'playing') this.wait = 0.8; }
  for (const k of w.cards) {
    if (k.state === 'matched' || k.state === 'gone') { delete this.mem[k.id]; continue; }
    if (k.state === 'up' && k.flip >= 0.5) this.mem[k.id] = k.kind;   // own flips / wrong pair only (the peek is not memorised: conservative)
  }
  if (w.phase !== 'playing') return;
  if (this.wait > 0) { this.wait -= dt; return; }
  if (w._open.length >= 2) { this.wait = 0.02; return; }
  const down = w.cards.filter(k => k.state === 'down');
  if (!down.length) return;
  const known = {}, unknown = [];
  for (const k of down) if (this.mem[k.id] != null) (known[k.kind] = known[k.kind] || []).push(k); else unknown.push(k);
  const pairs = Object.keys(known).sort().filter(kd => known[kd].length >= 2).map(kd => known[kd]);
  let pick = null, fast = false;
  if (w._open.length === 1) {
    const f = w.cards[w._open[0]];
    const tw = down.find(k => k.kind === f.kind && this.mem[k.id] != null);
    if (this.firing || (tw && this.style !== 'hoard')) pick = tw || null;
    if (!pick) pick = unknown.length ? this.rng.pick(unknown) : (tw || this.rng.pick(down));
    fast = this.firing;
  } else {
    const lowClock = w.timeLeft < 4 + 0.5 * down.length;
    const ready = this.style === 'hoard' ? (unknown.length === 0 || lowClock) : (pairs.length >= 2 || unknown.length === 0 || lowClock);
    if (this.style === 'honest') { if (pairs.length) pick = pairs[0][0]; else pick = unknown.length ? this.rng.pick(unknown) : this.rng.pick(down); }
    else if (pairs.length && (ready || this.firing)) { this.firing = true; pick = pairs[0][0]; fast = true; }
    else { this.firing = false; pick = unknown.length ? this.rng.pick(unknown) : this.rng.pick(down); }
  }
  if (w.tap(pick.id)) { this.taps++; this.wait = fast ? 0.15 : this.rng.range(0.6, 0.9); }
  else { this.rejected++; this.wait = 0.03; }
};
MODELS.farmHoard = { label: 'chord farmer (hoard all, then burst)', make: (w, s) => new Farmer(w, s, 'hoard') };
MODELS.farmHonest = { label: 'same memory, no farming (cashes pairs at once, 0.6–0.9 s/tap)', make: (w, s) => new Farmer(w, s, 'honest') };
MODELS.farmBurst = { label: 'chord farmer (hold 2 pairs, burst)', make: (w, s) => new Farmer(w, s, 'burst') };
// a fast, good, honest player for reference: bot skill 0.9 (≈ 0.37 s/tap)
MODELS['bot0.9'] = { label: 'Bot skill 0.9', make: (w, s) => new NTT.Bot(w, { skill: 0.9, seed: s }) };

const DEFAULT_MODELS = ['bot0.2', 'bot0.5', 'bot0.8', 'bot1.0', '4yoSlow', '4yo', '4yoWeak', '6yo', 'adult', 'spamDown', 'spamMax', 'farmHoard', 'farmBurst', 'farmHonest'];
const MODS = String(arg('models', DEFAULT_MODELS.join(','))).split(',');

/* ---------------- candidate clear-bonus formulas (re-scored offline per clear) ---------------- */
// z = { left (timeLeft at clear), limit, pairs, flips (this zone), perfect, diff }
const accOf = z => Math.min(1, z.pairs / Math.max(1, z.flips / 2));
const FORMULAS = {
  'now: 5·⌈left⌉·acc': z => Math.round(5 * Math.ceil(Math.max(0, z.left)) * accOf(z)),
  'cps 1': z => Math.round(1 * Math.ceil(Math.max(0, z.left)) * accOf(z)),
  'cap 30 s': z => Math.round(5 * Math.min(30, Math.ceil(Math.max(0, z.left))) * accOf(z)),
  'cap 20 s': z => Math.round(5 * Math.min(20, Math.ceil(Math.max(0, z.left))) * accOf(z)),
  'cap 3 s/pair': z => Math.round(5 * Math.min(3 * z.pairs, Math.ceil(Math.max(0, z.left))) * accOf(z)),
  'cap 2 s/pair': z => Math.round(5 * Math.min(2 * z.pairs, Math.ceil(Math.max(0, z.left))) * accOf(z)),
  'cap 3 s/pair, acc²': z => Math.round(5 * Math.min(3 * z.pairs, Math.ceil(Math.max(0, z.left))) * accOf(z) ** 2),
  'cap 4 s/pair, acc²': z => Math.round(5 * Math.min(4 * z.pairs, Math.ceil(Math.max(0, z.left))) * accOf(z) ** 2),
  'cps 1, acc²': z => Math.round(1 * Math.ceil(Math.max(0, z.left)) * accOf(z) ** 2),
  // per-difficulty clearPerSecond (DIFFICULTY[d].clearPerSecond): the Easy clock is 3.7× Normal's, so 5/s there is 3.7× the reward
  'cps E1/N3/H5': z => Math.round({ easy: 1, normal: 3, hard: 5 }[z.diff] * Math.ceil(Math.max(0, z.left)) * accOf(z)),
  'cps E1.5/N3/H5': z => Math.round({ easy: 1.5, normal: 3, hard: 5 }[z.diff] * Math.ceil(Math.max(0, z.left)) * accOf(z)),
  'cps E2/N3/H5': z => Math.round({ easy: 2, normal: 3, hard: 5 }[z.diff] * Math.ceil(Math.max(0, z.left)) * accOf(z))
};
const PERFECT = 50;

/* ---------------- one game ---------------- */
function playOne(model, difficulty, seed, values) {
  const M = MODELS[model], exact = !!M.exact, dt = M.dt || 1 / 30;
  const wopts = { seed, difficulty, config: Object.assign({}, exact ? {} : { step: 1 / 60 }, values.config) };
  wopts.diffConfig = values.diff[difficulty];
  const w = new NTT.World(wopts);
  const ag = M.make(w, seed * 7919 + 13);
  const zones = []; let cur = null, playStart = 0;
  while (w.t < 4000) {
    ag.step(dt); w.update(dt);
    let done = false;
    for (const e of w.drainEvents()) {
      if (e.type === 'deal') { cur = zones[e.level] = { diff: difficulty, level: e.level, season: e.season, pairs: w.pairs, limit: w.timeLimit, cleared: false,
        matchPts: 0, chordPts: 0, matches: 0, chords: 0, firstMatch: NaN, time: NaN, left: NaN, flips: 0, perfect: false, tb: 0, pb: 0 }; }
      else if (e.type === 'peekEnd') playStart = w.t;
      else if (e.type === 'flip') cur.flips++;
      else if (e.type === 'match') { cur.matches++; cur.matchPts += w.cfg.pointsPerMatch; if (e.chord) { cur.chords++; cur.chordPts += w.cfg.chordBonus; }
        if (isNaN(cur.firstMatch)) cur.firstMatch = w.t - playStart; }
      else if (e.type === 'levelClear') { cur.cleared = true; cur.time = w.t - playStart; cur.left = w.timeLeft; cur.perfect = e.perfect;
        cur.tb = e.timeBonus; cur.pb = e.perfectBonus; if (e.level + 1 >= LEVELS) done = true; }
      else if (e.type === 'gameOver') { cur.time = w.t - playStart; done = true; }
    }
    if (done) break;
  }
  // sanity: our decomposition must equal the game's score
  const sum = zones.reduce((s, z) => s + z.matchPts + z.chordPts + z.tb + z.pb, 0);
  if (sum !== w.score) throw new Error('score decomposition mismatch ' + sum + ' vs ' + w.score);
  // and the offline formula for the shipped rule must reproduce the game's own clear bonus exactly (proves re-scoring is valid)
  if (!values.config.clearPerSecond) for (const z of zones) if (z.cleared && FORMULAS['now: 5·⌈left⌉·acc'](z) !== z.tb) throw new Error('offline time bonus ≠ game: ' + z.tb);
  return { zones, score: w.score };
}

/* ---------------- aggregate ---------------- */
const mean = a => { const b = a.filter(x => x != null && !isNaN(x)); return b.length ? b.reduce((s, x) => s + x, 0) / b.length : NaN; };
const q = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
function simulate(model, diff, values) {
  const G = []; for (let i = 0; i < RUNS; i++) G.push(playOne(model, diff, 1000 + i, values));
  const per = [0, 1, 2, 3].map(l => {
    const pl = G.map(g => g.zones[l]).filter(Boolean), cl = pl.filter(z => z.cleared);
    return { reach: pl.length / G.length, clear: pl.length ? cl.length / pl.length : NaN, time: mean(cl.map(z => z.time)), tP90: q(cl.map(z => z.time), 0.9),
      first: mean(pl.map(z => z.firstMatch)), leftFrac: mean(cl.map(z => z.left / z.limit)),
      chordShare: pl.reduce((s, z) => s + z.chords, 0) / Math.max(1, pl.reduce((s, z) => s + z.matches, 0)),
      tb: mean(cl.map(z => z.tb)), acc: mean(cl.map(accOf)) };
  });
  // score under each formula
  const sc = {};
  for (const [name, f] of Object.entries(FORMULAS)) {
    const tot = G.map(g => g.zones.reduce((s, z) => s + z.matchPts + z.chordPts + (z.cleared ? f(z) + (z.perfect ? PERFECT : 0) : 0), 0));
    const parts = { match: 0, chord: 0, time: 0, perfect: 0 };
    for (const g of G) for (const z of g.zones) { parts.match += z.matchPts; parts.chord += z.chordPts; if (z.cleared) { parts.time += f(z); parts.perfect += z.perfect ? PERFECT : 0; } }
    const T = parts.match + parts.chord + parts.time + parts.perfect || 1;
    // zone-1 clear bonus alone (what the integrator saw)
    const z1 = G.map(g => g.zones[0]).filter(z => z && z.cleared);
    sc[name] = { p10: q(tot, 0.1), p50: q(tot, 0.5), p90: q(tot, 0.9), mean: mean(tot),
      share: { match: parts.match / T, chord: parts.chord / T, time: parts.time / T, perfect: parts.perfect / T },
      z1tb: mean(z1.map(f)), z1match: mean(z1.map(z => z.matchPts + z.chordPts)) };
  }
  return { model, diff, per, sc, levels: q(G.map(g => g.zones.filter(z => z.cleared).length), 0.5) };
}

/* ---------------- print ---------------- */
const P = x => (x == null || isNaN(x)) ? '–' : Math.round(x * 100) + '%';
const F = (x, d) => (x == null || isNaN(x)) ? '–' : x.toFixed(d || 0);
const lab = m => (MODELS[m] && MODELS[m].label) || m;
function print(res, title) {
  const o = ['### ' + title, ''];
  for (const d of DIFFS) {
    const rows = res.filter(r => r.diff === d);
    o.push('**' + d + '** (' + RUNS + ' games per model, first chest; clear = P(clear | reached))', '',
      '| model | clear Shelf/Blocks/Plush/Treasure | s per zone (cleared) | p90 s | 1st match Shelf s | clock left | acc | chord share | Shelf clear: time bonus vs match pts | score p10/p50/p90 | score share match/chord/time/perfect |',
      '|---|---|---|---|---|---|---|---|---|---|---|');
    for (const r of rows) {
      const s = r.sc['now: 5·⌈left⌉·acc'];
      o.push('| ' + lab(r.model) + ' | ' + r.per.map(p => P(p.clear)).join(' / ') + ' | ' + r.per.map(p => F(p.time)).join(' / ') + ' | ' + r.per.map(p => F(p.tP90)).join(' / ') +
        ' | ' + F(r.per[0].first, 1) + ' | ' + r.per.map(p => P(p.leftFrac)).join(' / ') + ' | ' + r.per.map(p => F(p.acc, 2)).join(' / ') +
        ' | ' + r.per.map(p => P(p.chordShare)).join(' / ') + ' | ' + F(s.z1tb) + ' vs ' + F(s.z1match) +
        ' | ' + [s.p10, s.p50, s.p90].join(' / ') + ' | ' + ['match', 'chord', 'time', 'perfect'].map(k => P(s.share[k])).join(' / ') + ' |');
    }
    o.push('');
  }
  return o.join('\n');
}
function printFormulas(res) {
  const names = Object.keys(FORMULAS), o = ['### Clear-bonus formulas (same games re-scored): score p50 and time-bonus share of the score', ''];
  for (const d of DIFFS) {
    o.push('**' + d + '**', '', '| model | ' + names.map(n => n + ': p50 (time share) [Shelf tb]').join(' | ') + ' |', '|---|' + names.map(() => '---').join('|') + '|');
    for (const r of res.filter(x => x.diff === d)) o.push('| ' + lab(r.model) + ' | ' + names.map(n => r.sc[n].p50 + ' (' + P(r.sc[n].share.time) + ') [' + F(r.sc[n].z1tb) + ']').join(' | ') + ' |');
    o.push('');
  }
  return o.join('\n');
}

module.exports = { simulate, playOne, FORMULAS, MODELS, print, printFormulas };

if (require.main === module) {
  const E = () => ({ easy: {}, normal: {}, hard: {} });
  let values = { diff: E(), config: {} }, title = 'baseline (game/js/world.js as shipped)';
  const tr = arg('try', null);
  if (tr) { const o = JSON.parse(tr); values = { diff: Object.assign(E(), o.diff || {}), config: o.config || {} }; title = 'try ' + tr; }
  const t0 = Date.now(), res = [];
  for (const d of DIFFS) for (const m of MODS) res.push(simulate(m, d, values));
  console.log(print(res, title));
  console.log(printFormulas(res));
  console.log('(' + RUNS + ' games per cell, ' + res.length + ' cells, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  const jp = arg('json', null);
  if (jp) fs.writeFileSync(jp, JSON.stringify({ title, values, runs: RUNS, res }, null, 1));
}
