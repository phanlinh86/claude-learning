#!/usr/bin/env node
// Nimbi's Toybox Tunes — high-speed playtester (reuses tests/sim/run.js; nothing in game/ is modified).
//
//   node tests/sim/playtest.js checks                       exploit + robustness checks (missLock, rapid taps,
//                                                           invalid input, multi-year runs, fast vs exact steps)
//   node tests/sim/playtest.js sets baseline,nochord [--runs 200 --diffs easy --models 4yo,6yo --levels 8]
//                                                           runs value sets, prints tables, saves tests/sim/out/<set>-<tag>.json
//   node tests/sim/playtest.js cmp out/a.json out/b.json "title"     before → after table
//   --def name '{"diff":{"normal":{"time":[60,90,120,150]}},"config":{}}'   adds an ad-hoc value set
// The old day/night / firefly checks are gone (no night in this game); chords are reported instead.
'use strict';
const fs = require('fs');
const path = require('path');
const R = require('./run.js');
const { NTT, SETS, OPT } = R;

const argv = process.argv.slice(2);
function arg(name, def) { const i = argv.indexOf('--' + name); return i >= 0 ? argv[i + 1] : def; }
if (arg('runs')) OPT.runs = +arg('runs');
if (arg('levels')) OPT.levels = +arg('levels');
if (arg('diffs')) OPT.diffs = arg('diffs').split(',');
if (arg('models')) OPT.models = arg('models').split(',');
if (argv.includes('--exact')) OPT.exact = true;
for (let i = 0; i < argv.length; i++) if (argv[i] === '--def') {
  const o = JSON.parse(argv[i + 2]);
  SETS[argv[i + 1]] = { diff: Object.assign({ easy: {}, normal: {}, hard: {} }, o.diff || {}), config: o.config || {} };
}
const outDir = path.join(__dirname, 'out');
fs.mkdirSync(outDir, { recursive: true });
const cmd = argv[0] || 'checks';

/* ================================ checks ================================ */
function checks() {
  const lines = [];
  const say = s => { lines.push(s); console.log(s); };
  let fails = 0;
  const ok = (c, msg) => { say((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
  const toPlaying = w => { let n = 0; while (w.phase !== 'playing' && n++ < 4000) w.update(1 / 60); for (let i = 0; i < 30; i++) w.update(1 / 60); w.drainEvents(); };
  const pairsOf = w => { const m = {}; w.cards.forEach((k, i) => { if (k.state === 'down') (m[k.kind] = m[k.kind] || []).push(i); }); return Object.values(m).filter(a => a.length === 2); };

  // 1. missLock: after a wrong pair, a 3rd tap is refused until missLock s have passed, then it closes the pair
  for (const d of ['easy', 'normal', 'hard']) {
    const w = new NTT.World({ seed: 7, difficulty: d });
    toPlaying(w);
    const P = pairsOf(w), a = P[0][0], b = P[1][0], c3 = P[2][0];
    w.tap(a); w.tap(b);
    let t = 0, firstOk = null;
    for (let i = 0; i < 600 && firstOk === null; i++) {            // spam the 3rd card every sub-step
      w.update(1 / 120); t += 1 / 120;
      if (w._wrong && w.tap(c3)) firstOk = t;
      else if (!w._wrong && w._open.length === 0 && t > 0.3 && w.tap(c3)) firstOk = t;
    }
    const lock = NTT.DIFFICULTY[d].missLock, flip = NTT.CONFIG.flipTime;
    ok(firstOk !== null && firstOk >= flip + lock - 0.02, d + ': missLock holds — 3rd tap first accepted after ' + (firstOk || 0).toFixed(3) + ' s (flip ' + flip + ' + missLock ' + lock + ')');
  }

  // 2. rapid / invalid input in every phase never breaks the state (invariants every sub-step)
  {
    let errs = [], exc = null, n = 0;
    try {
      for (let s = 0; s < 40; s++) {
        const w = new NTT.World({ seed: 500 + s, difficulty: ['easy', 'normal', 'hard'][s % 3] });
        const r = NTT.RNG(s);
        for (let st = 0; st < 120 * 240; st++) {                    // 4 min of game at 1/120 s
          const k = r.next();
          for (let j = 0; j < 3; j++) {                               // 3 inputs per sub-step = 360 taps/s
            const x = r.next();
            if (x < 0.55) w.tap(r.int(-3, w.cards.length + 3));
            else if (x < 0.7) w.tap(NaN);
            else if (x < 0.85) w.tapAt(r.range(-50, 1010), r.range(-50, 590));
            else if (x < 0.93) w.moveCursor(r.int(-1, 1), r.int(-1, 1));
            else w.tapCursor();
            n++;
          }
          if (k < 0.002) w.gotoLevel(r.int(0, 9));                    // level select mid-play
          w.update(k < 0.001 ? 3 : 1 / 120);                         // occasional tab-out
          w.drainEvents();
          const bad = R.checkInvariants(w, w.cfg);
          if (bad.length && errs.length < 5) errs.push('seed ' + (500 + s) + ' L' + w.level + ': ' + bad.join(', '));
          if (w.phase === 'over') w.reset(900 + st);
        }
      }
    } catch (e) { exc = String(e.stack || e).split('\n').slice(0, 3).join(' | '); }
    ok(!exc && !errs.length, 'rapid/invalid input stress: ' + (n / 1e6).toFixed(1) + ' M inputs (taps at 360/s, NaN/out-of-range ids, off-board taps, cursor, gotoLevel, 3 s tab-outs) — ' +
      (exc || (errs.length ? errs.join('; ') : 'no exception, no invariant broken')));
  }

  // 3. multi-loop runs: a perfect bot on Easy for 5 chest loops (20 zones), bot 0.5 on Normal/Hard until game over
  {
    const o = Object.assign({}, OPT, { runs: 20, levels: 20 });
    for (const [m, d] of [['bot1.0', 'easy'], ['bot1.0', 'normal'], ['bot1.0', 'hard'], ['bot0.5', 'normal'], ['spam', 'easy']]) {
      const res = R.simulate(m, d, SETS.baseline, o);
      ok(res.exceptions === 0 && res.errorRuns === 0 && res.stuck === 0, 'long run ' + R.label(m) + ' / ' + d + ' (≤ 20 zones, 20 games): levels p10/50/90 ' + res.levels.join('/') +
        ', errors ' + res.errorRuns + ', stuck ' + res.stuck + ', exceptions ' + res.exceptions + (res.firstErrors ? ' — ' + res.firstErrors[0] : ''));
    }
    const lf = ['easy', 'normal', 'hard'].map(d => { const w = new NTT.World({ difficulty: d }); return d + ' ' + [0, 4, 8, 12, 16, 20].map(l => w.timeLimitFor(l).toFixed(0)).join('/'); });
    say('     Top Shelf clock by chest loop (1…6): ' + lf.join(' · '));
  }

  // 4. fast mode (1/60 s sub-step) vs exact (1/120 s): same balance within noise
  {
    const o1 = Object.assign({}, OPT, { runs: 60, levels: 4, exact: false }), o2 = Object.assign({}, o1, { exact: true });
    for (const [m, d] of [['4yo', 'easy'], ['6yo', 'normal']]) {
      const a = R.simulate(m, d, SETS.baseline, o1), b = R.simulate(m, d, SETS.baseline, o2);
      const ca = a.per.map(p => R.P(p.clearCond)).join('/'), cb = b.per.map(p => R.P(p.clearCond)).join('/');
      const ta = a.per.map(p => R.F(p.time)).join('/'), tb = b.per.map(p => R.F(p.time)).join('/');
      say('INFO fast vs exact ' + R.label(m) + '/' + d + ': clear ' + ca + ' vs ' + cb + ', s/zone ' + ta + ' vs ' + tb + ', chords/zone ' +
        R.F(R.mean(a.per.map(p => p.chords)), 2) + ' vs ' + R.F(R.mean(b.per.map(p => p.chords)), 2));
    }
  }

  // 5. spam can't beat a careful player
  {
    const o = Object.assign({}, OPT, { runs: 100, levels: 8 });
    for (const d of ['easy', 'normal', 'hard']) {
      const sp = R.simulate('spam', d, SETS.baseline, o), sd = R.simulate('spamDown', d, SETS.baseline, o);
      const ad = R.simulate('adult', d, SETS.baseline, o), k6 = R.simulate('6yo', d, SETS.baseline, o);
      const best = Math.max(sp.score[1], sd.score[1]);
      ok(best < ad.score[1], d + ': spam score p50 ' + sp.score[1] + ' / ' + sd.score[1] + ' (levels p50 ' + sp.levels[1] + '/' + sd.levels[1] + ') < casual adult ' + ad.score[1] +
        ' (levels ' + ad.levels[1] + '); 6-year-old ' + k6.score[1] + ' (levels ' + k6.levels[1] + ')' +
        '; spam taps accepted/refused per game ' + R.F(sp.tapsPerGame) + '/' + R.F(sp.rejectedPerGame));
    }
  }
  fs.writeFileSync(path.join(outDir, 'checks.txt'), lines.join('\n') + '\n');
  console.log(fails ? fails + ' check(s) FAILED' : 'all checks passed');
  process.exitCode = fails ? 1 : 0;
}

/* ================================ sets ================================ */
function sets() {
  const names = String(argv[1] || 'baseline').split(',');
  const tag = arg('tag', OPT.diffs.join('_'));
  for (const s of names) {
    if (!SETS[s]) throw new Error('unknown set ' + s);
    const t0 = Date.now();
    const res = R.runAll(SETS[s]);
    console.log(R.table(res, s + ' values'));
    for (const r of res) if (r.firstErrors || r.firstException) console.log('!! ' + r.model + '/' + r.diff + ': ' + (r.firstException || r.firstErrors.join('; ')));
    console.log('(' + s + ': ' + OPT.runs + ' games per cell, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)\n');
    fs.writeFileSync(path.join(outDir, s + '-' + tag + '.json'), JSON.stringify({ set: s, opt: OPT, values: SETS[s], results: res }, null, 1));
  }
}

if (cmd === 'checks') checks();
else if (cmd === 'sets') sets();
else if (cmd === 'cmp') {
  const A = JSON.parse(fs.readFileSync(argv[1], 'utf8')), B = JSON.parse(fs.readFileSync(argv[2], 'utf8'));
  console.log(R.compare(A.results, B.results, argv[3] || (A.set + ' → ' + B.set)));
} else throw new Error('unknown command ' + cmd);
