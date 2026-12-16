#!/usr/bin/env node
// Mango's Firefly Match — high-speed playtester add-on (reuses tests/sim/run.js; nothing in game/ is modified).
// Adds two exploit models (in-order sweepers) and named value sets (baseline, noShield, proposals),
// runs them and writes JSON to tests/sim/out/<set>-<diffs>.json for the --compare tables.
//
//   node tests/sim/playtest.js --sets baseline,noShield --runs 200 --diffs easy
//   node tests/sim/playtest.js --cmp out/a.json out/b.json "title"
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('./run.js');
const { MFM, MODELS } = R;

/* ---------- extra exploit models ---------- */
// 'sweep': flips face-down cards strictly in reading order (cyclic pointer), no memory, ~0.2 s per tap.
// 'sweepMem': same in-order sweep, but takes a known twin when the second card is visible (perfect memory
//   of what it has seen) — the "flip everything once, then clean up" strategy a clever kid/adult uses.
function Sweep(world, seed, mem, gap) {
  this.w = world; this.rng = MFM.RNG(seed); this.wait = 0; this.ptr = -1; this.mem = mem; this.gap = gap || [0.15, 0.25];
  this.known = {}; this.level = -1;
}
Sweep.prototype.step = function (dt) {
  const w = this.w;
  if (w.level !== this.level) { this.level = w.level; this.ptr = -1; this.known = {}; }
  if (this.mem) for (const k of w.cards) if (k.flip >= 0.5 && k.state === 'up') this.known[k.id] = k.kind;
  if (w.phase !== 'playing') return;
  if (this.wait > 0) { this.wait -= dt; return; }
  if (w._open.length >= 2) { this.wait = 0.02; return; }
  const ok = k => k.state === 'down' && !(k.flip >= 0.05 && k._ft !== 0) && !(k.wiggleT > 0);
  let pick = null;
  if (this.mem) {
    const down = w.cards.filter(ok);
    if (w._open.length === 1) {
      const kind = w.cards[w._open[0]].kind;
      pick = down.find(k => this.known[k.id] === kind) || null;
    } else {
      const byKind = {};
      for (const k of down) if (this.known[k.id]) (byKind[this.known[k.id]] = byKind[this.known[k.id]] || []).push(k);
      for (const kd in byKind) if (byKind[kd].length >= 2) { pick = byKind[kd][0]; break; }
    }
    if (pick && w.tap(pick.id)) { this.wait = this.rng.range(this.gap[0], this.gap[1]); return; }
    pick = null;
  }
  const n = w.cards.length;
  // next card in reading order; with memory prefer cards it has not seen yet
  for (let j = 1; j <= n && !pick; j++) { const k = w.cards[(this.ptr + j) % n]; if (ok(k) && !(this.mem && this.known[k.id])) pick = k; }
  for (let j = 1; j <= n && !pick; j++) { const k = w.cards[(this.ptr + j) % n]; if (ok(k)) pick = k; }
  if (!pick) { this.wait = 0.02; return; }
  if (w.tap(pick.id)) { this.ptr = pick.id; this.wait = this.rng.range(this.gap[0], this.gap[1]); }
  else this.wait = 0.03;
};
MODELS.sweep = { label: 'sweeper (in order, no memory)', make: (w, s) => new Sweep(w, s, false) };
MODELS.sweepMem = { label: 'sweeper (in order, then remembers)', make: (w, s) => new Sweep(w, s, true) };

/* ---------- value sets ---------- */
const E = { easy: {}, normal: {}, hard: {} };
const SETS = {
  baseline: { diff: E, config: {} },
  noShield: { diff: E, config: { shieldEvery: 1e9 } },              // counterfactual: the twist switched off
  noBrave:  { diff: E, config: { braveBonus: 0 } }
};
// proposals are added from --try-set name='{"diff":{...},"config":{...}}'
const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; }
for (let i = 0; i < argv.length; i++) if (argv[i] === '--def') {
  const [name, json] = [argv[i + 1], argv[i + 2]];
  const o = JSON.parse(json);
  SETS[name] = { diff: Object.assign({ easy: {}, normal: {}, hard: {} }, o.diff || {}), config: o.config || {} };
}

if (arg('cmp', null)) {
  const i = argv.indexOf('--cmp');
  const A = JSON.parse(fs.readFileSync(argv[i + 1], 'utf8')), B = JSON.parse(fs.readFileSync(argv[i + 2], 'utf8'));
  console.log(R.compare(A.results, B.results, argv[i + 3] || (A.set + ' → ' + B.set)));
  process.exit(0);
}

const sets = String(arg('sets', 'baseline')).split(',');
const diffs = String(arg('diffs', 'easy,normal,hard')).split(',');
const models = String(arg('models', Object.keys(MODELS).join(','))).split(',');
const tag = arg('tag', diffs.join('_'));
const outDir = path.join(__dirname, 'out');
fs.mkdirSync(outDir, { recursive: true });
for (const s of sets) {
  const t0 = Date.now(), res = [];
  for (const d of diffs) for (const m of models) res.push(R.simulate(m, d, SETS[s]));
  console.log(R.table(res, s + ' values') + '\n' + R.distTable(res, s));
  console.log('(' + s + ': ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  fs.writeFileSync(path.join(outDir, s + '-' + tag + '.json'),
    JSON.stringify({ set: s, values: SETS[s], results: res }, (k, v) => v === Infinity ? 'Infinity' : v, 1));
}
